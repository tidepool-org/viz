/*
 * == BSD2 LICENSE ==
 * Copyright (c) 2017, Tidepool Project
 *
 * This program is free software; you can redistribute it and/or modify it under
 * the terms of the associated License, which is identical to the BSD 2-Clause
 * License as published by the Open Source Initiative at opensource.org.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS
 * FOR A PARTICULAR PURPOSE. See the License for more details.
 *
 * You should have received a copy of the License along with this program; if
 * not, you can obtain one from Tidepool Project at tidepool.org.
 * == BSD2 LICENSE ==
 */

/* eslint-disable lodash/prefer-lodash-method */

import _ from 'lodash';
import i18next from 'i18next';
import { range } from 'd3-array';
import { scaleLinear } from 'd3-scale';
import moment from 'moment-timezone';

import PrintView from './PrintView';

import { calculateBasalPath, getBasalSequencePaths } from '../render/basal';
import getBolusPaths from '../render/bolus';
import { getBasalPathGroups, getBasalPathGroupType } from '../../utils/basal';
import { getPumpVocabulary, manufacturerKey } from '../../utils/device';
import { formatDatum, getStatDefinition, statFormats } from '../../utils/stat';
import {
  classifyBgValue,
  getOutOfRangeThreshold,
} from '../../utils/bloodglucose';
import {
  getBolusFromInsulinEvent,
  getCarbs,
  getDelivered,
  getExtendedPercentage,
  getMaxDuration,
  getMaxValue,
  getNormalPercentage,
  getWizardFromInsulinEvent,
  isOverride,
  isUnderride,
} from '../../utils/bolus';
import {
  formatLocalizedFromUTC,
  formatDuration,
  getOffset,
} from '../../utils/datetime';
import {
  formatBgValue,
  formatDecimalNumber,
  formatPercentage,
  removeTrailingZeroes,
} from '../../utils/format';

import {
  ALARM,
  AUTOMATED_DELIVERY,
  DIY_LOOP,
  EVENT_HEALTH,
  EVENT_NOTES,
  EVENT_PHYSICAL_ACTIVITY,
  MMOLL_UNITS,
  MS_IN_MIN,
  PHYSICAL_ACTIVITY,
  PREPRANDIAL,
  SCHEDULED_DELIVERY,
  SITE_CHANGE,
  SITE_CHANGE_CANNULA,
  SITE_CHANGE_RESERVOIR,
  SITE_CHANGE_TUBING,
  SLEEP,
  TIDEPOOL_LOOP,
  TWIIST_LOOP,
} from '../../utils/constants';

import { getSiteChangeSource, getSiteChangeSourceLabel } from '../../utils/basics/data';

import {
  processBasalRange,
  processBgRange,
  processBolusRange,
  processBasalSequencesForDate,
} from '../../utils/print/data';

import colors from '../../colors';

const t = i18next.t.bind(i18next);

const eventImages = {
  [ALARM]: 'images/alarm.png',
  [EVENT_HEALTH]: 'images/event-health.png',
  [EVENT_PHYSICAL_ACTIVITY]: 'images/event-physical_activity.png',
  [EVENT_NOTES]: 'images/event-notes.png',
};

// Site-change sprites. Loop uses the loop-tubing variant, twiist the
// twiist-cassette variant; manufacturer variants keyed `<manufacturer>_<subtype>`.
const siteChangeImages = {
  [SITE_CHANGE_CANNULA]: 'images/sitechange-cannula.png',
  [SITE_CHANGE_RESERVOIR]: 'images/sitechange-reservoir.png',
  [SITE_CHANGE_TUBING]: 'images/sitechange-tubing.png',
  [`${manufacturerKey(TIDEPOOL_LOOP)}_${SITE_CHANGE_TUBING}`]: 'images/sitechange-loop-tubing.png',
  [`${manufacturerKey(DIY_LOOP)}_${SITE_CHANGE_TUBING}`]: 'images/sitechange-loop-tubing.png',
  [`${manufacturerKey(TWIIST_LOOP)}_${SITE_CHANGE_RESERVOIR}`]: 'images/sitechange-twiist-cassette.png',
};

// Resolve a deviceEvent to a SITE_CHANGE_* subtype. Daily data records site
// changes as subType `reservoirChange` or `prime` (+ `primeTarget`); also
// tolerate the already-keyed subTypes and boolean `tags`.
function getSiteChangeSubType(d) {
  if (d.subType === SITE_CHANGE_RESERVOIR) return SITE_CHANGE_RESERVOIR;
  if (d.subType === 'prime' && d.primeTarget === 'cannula') return SITE_CHANGE_CANNULA;
  if (d.subType === 'prime' && d.primeTarget === 'tubing') return SITE_CHANGE_TUBING;
  if (_.includes([SITE_CHANGE_CANNULA, SITE_CHANGE_TUBING, SITE_CHANGE_RESERVOIR], d.subType)) return d.subType;
  if (_.get(d, 'tags.reservoirChange')) return SITE_CHANGE_RESERVOIR;
  if (_.get(d, 'tags.cannulaPrime')) return SITE_CHANGE_CANNULA;
  if (_.get(d, 'tags.tubingPrime')) return SITE_CHANGE_TUBING;
  return null;
}

// Loop/twiist fall back to the base icon when no variant exists.
function getSiteChangeImage(subType, manufacturer) {
  return siteChangeImages[`${manufacturerKey(manufacturer)}_${subType}`] || siteChangeImages[subType];
}

const SITE_CHANGE_DEDUP_WINDOW_MS = 5 * MS_IN_MIN;

// Site changes within 5 minutes of one another count as the same change; keep only
// the first (sorted by time), so at most one icon prints per 5-minute window.
function dedupeSiteChangesWithinWindow(siteChanges) {
  const sorted = _.sortBy(siteChanges, 'normalTime');
  return _.reduce(sorted, (kept, d) => {
    const last = _.last(kept);
    if (!last || (d.normalTime - last.normalTime) >= SITE_CHANGE_DEDUP_WINDOW_MS) kept.push(d);
    return kept;
  }, []);
}

class DailyPrintView extends PrintView {
  constructor(doc, data, opts) {
    super(doc, data, opts);

    this.isAutomatedBasalDevice = _.get(this, 'latestPumpUpload.isAutomatedBasalDevice', false);
    this.isAutomatedBolusDevice = _.get(this, 'latestPumpUpload.isAutomatedBolusDevice', false);

    this.hasCarbExchanges = _.some(
      _.get(data, 'data.current.data.wizard', []),
      { type: 'wizard', carbUnits: 'exchanges' }
    );

    this.hasAlarms = _.some(
      _.get(data, 'data.current.data.deviceEvent', []),
      d => !!d.tags?.alarm
    );

    // The site-change subtype the clinician selected (defaulted per manufacturer),
    // so the daily charts show the matching site-change icon.
    this.siteChangeSource = getSiteChangeSource(this.patient, this.manufacturer);

    const deviceLabels = getPumpVocabulary(this.manufacturer);

    this.basalGroupLabels = {
      automated: deviceLabels[AUTOMATED_DELIVERY],
      manual: deviceLabels[SCHEDULED_DELIVERY],
    };

    this.pumpSettingsOverrideLabels = {
      [SLEEP]: deviceLabels[SLEEP],
      [PHYSICAL_ACTIVITY]: deviceLabels[PHYSICAL_ACTIVITY],
      [PREPRANDIAL]: deviceLabels[PREPRANDIAL],
    };

    this.bgAxisFontSize = 5;
    this.carbsFontSize = 5.5;
    this.eventFontSize = 7.5;

    this.summaryHeaderFontSize = opts.summaryHeaderFontSize;

    this.chartsPerPage = opts.chartsPerPage;
    this.numDays = this.endpoints.activeDays;

    // render options
    this.bolusWidth = 3;
    this.carbRadius = 4.25;
    this.eventRadius = 5.5;
    this.cbgRadius = 1;
    this.markerRadius = 4.25;
    this.extendedLineThickness = 0.75;
    this.interruptedLineThickness = 0.5;
    this.smbgRadius = 3;
    this.triangleHeight = 1.25;

    this.legendItems = this.getLegendItems();

    const undelivered = '#B2B2B2';

    this.colors = _.assign(this.colors, {
      axes: '#858585',
      bolus: {
        automated: '#B2B2B2',
        delivered: 'black',
        other: 'black',
        extendedPath: 'black',
        extendedExpectationPath: undelivered,
        extendedTriangle: 'black',
        extendedTriangleInterrupted: undelivered,
        interrupted: 'white',
        overrideTriangle: 'white',
        programmed: 'black',
        undelivered,
        underride: undelivered,
        underrideTriangle: 'white',
      },
      pattern: {
        other: '#BFBFBF',
      },
      carbs: '#F8D48E',
      carbsDeleted: colors.gray05,
      carbsStrikeText: '#454545',
      carbsStrikeLine: '#ADADAD',
      carbExchanges: '#FFB686',
      lightDividers: '#D8D8D8',
    });

    this.rightEdge = this.margins.left + this.width;
    this.bottomEdge = this.margins.top + this.height;

    this.gapBtwnSummaryAndChartAsPercentage = 0.04;
    this.chartArea = {
      bottomEdge: opts.margins.top + opts.height,
      leftEdge: opts.margins.left +
        (opts.summaryWidthAsPercentage + this.gapBtwnSummaryAndChartAsPercentage) * this.width,
      topEdge: opts.margins.top,
    };

    this.chartArea.width = this.rightEdge - this.chartArea.leftEdge;
    this.initialChartArea = _.clone(this.chartArea);

    this.summaryArea = {
      rightEdge: opts.margins.left + opts.summaryWidthAsPercentage * this.width,
    };

    this.bgRange = processBgRange(this.aggregationsByDate.dataByDate);
    this.bolusRange = processBolusRange(this.aggregationsByDate.dataByDate, this.timezone);
    this.basalRange = processBasalRange(this.aggregationsByDate.dataByDate);

    this.summaryArea.width = this.summaryArea.rightEdge - this.margins.left;

    const dates = _.keys(this.aggregationsByDate.dataByDate);
    dates.sort();

    const numDays = _.min([this.numDays, dates.length]);
    const selectedDates = _.slice(dates, -Math.abs(numDays));

    this.chartsByDate = {};
    this.initialChartsByDate = {};

    _.each(selectedDates, (date) => {
      const dateData = this.aggregationsByDate.dataByDate[date];

      const bounds = [
        moment.utc(date).tz(this.timezone).valueOf(),
        moment.utc(date).tz(this.timezone).add(1, 'day').valueOf(),
      ];

      const utcBounds = [
        bounds[0] + getOffset(bounds[0], this.timezone) * MS_IN_MIN,
        bounds[1] + getOffset(bounds[1], this.timezone) * MS_IN_MIN,
      ];

      processBasalSequencesForDate(dateData, utcBounds);

      this.chartsByDate[date] = { data: dateData, utcBounds, date };
      this.initialChartsByDate[date] = _.cloneDeep(this.chartsByDate[date]);
    });

    this.chartsPlaced = this.initialChartsPlaced = 0;
    this.chartIndex = this.initialChartIndex = 0;

    // kick off the dynamic calculation of chart area based on font sizes for header and footer
    this.setHeaderSize().setFooterSize().calculateChartMinimums(this.chartArea);

    _.each(selectedDates, (date) => {
      this.calculateDateChartHeight(this.chartsByDate[date]);
    });

    this.deviceNamesHeader = this.generateDeviceNamesHeader();

    while (this.chartsPlaced < selectedDates.length) {
      this.placeChartsOnPage();
    }

    _.each(this.chartsByDate, (dateChart) => {
      this.makeScales(dateChart);
    });
  }

  newPage() {
    const charts = _.filter(this.chartsByDate, chart => chart.page === this.currentPageIndex + 1);
    const start = _.head(charts)?.date;
    const end = _.last(charts)?.date;

    if (start && end) {
      super.newPage(this.getDateRange(start, end, 'YYYY-MM-DD', t('Date range: ')));
      this.renderLegend();
    }
  }

  getLegendItems() {
    // One legend item per distinct device icon and label printed anywhere in the
    // document, so a document spanning two pumps shows each device's icon and its
    // own site-change name.
    const siteChangeLegendItems = this.siteChangeSource
      ? _.uniqBy(_.flatMap(this.aggregationsByDate.dataByDate, dateData => _.map(
        dedupeSiteChangesWithinWindow(_.filter(
          dateData.deviceEvent || [],
          d => getSiteChangeSubType(d) === this.siteChangeSource
        )),
        d => {
          const source = manufacturerKey(d.source) === 'carelink' ? 'medtronic' : manufacturerKey(d.source);

          return {
            type: SITE_CHANGE,
            show: true,
            image: getSiteChangeImage(this.siteChangeSource, source),
            labels: _.split(getSiteChangeSourceLabel(this.siteChangeSource, source), /\s+/),
          };
        }
      )), item => `${item.image}|${_.join(item.labels, ' ')}`)
      : [];

    const legendItems = [
      {
        type: 'cbg',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData => dateData.cbg?.length > 0),
        labels: [t('CGM')],
      },
      {
        type: 'smbg',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData => dateData.smbg?.length > 0),
        labels: [t('BGM')],
      },
      {
        type: 'bolus',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData => dateData.bolus?.length > 0),
        labels: this.isAutomatedBolusDevice ? [t('Bolus'), t('manual &'), t('automated')] : [t('Bolus')],
      },
      {
        type: 'override',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData =>
          _.some(dateData.bolus, event => isOverride(event) || isUnderride(event))
        ),
        labels: [t('Override'), t('up & down')],
      },
      {
        type: 'interrupted',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData => _.some(dateData.bolus, event => {
          const bolus = getBolusFromInsulinEvent(event);
          return bolus.expectedNormal && bolus.expectedNormal !== bolus.normal;
        })),
        labels: [t('Interrupted')],
      },
      {
        type: 'extended',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData => _.some(dateData.bolus, event => {
          const bolus = getBolusFromInsulinEvent(event);
          return bolus.extended || bolus.expectedExtended;
        })),
        labels: [t('Combo /'), t('Extended')],
      },
      {
        type: 'insulin',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData => dateData.insulin?.length > 0),
        labels: [t('Insulin, other')],
      },
      {
        type: 'basals',
        show: _.some(this.aggregationsByDate.dataByDate, dateData => dateData.basal?.length > 0),
        labels: this.isAutomatedBasalDevice ? [t('Basals'), t('automated &'), t('manual')] : [t('Basals')],
      },
      {
        type: 'carbs',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData =>
          _.some([...(dateData.bolus || []), ...(dateData.insulin || [])], event => getCarbs(event)) ||
          _.some(dateData.food || [], event => _.get(event, 'nutrition.carbohydrate.net'))
        ) || this.hasCarbExchanges,
        labels: this.hasCarbExchanges ? [t('Carbs (g)'), t('Carb exch.')] : [t('Carbs (g)')],
      },
      {
        type: 'carbsEdited',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData =>
          _.some(dateData.food || [], event => _.get(event, 'tags.carbsEdited') && _.get(event, 'nutrition.carbohydrate.net') > 0)
        ),
        labels: [t('Carbs'), t('edited')],
      },
      {
        type: 'carbsEditedTime',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData =>
          _.some(dateData.food || [], event => _.get(event, 'tags.entryTimeDiffers') && !_.get(event, 'tags.carbsEdited'))
        ),
        labels: [t('Carbs, time'), t('differs')],
      },
      {
        type: 'carbsDeleted',
        show: _.some(this.aggregationsByDate?.dataByDate, dateData =>
          _.some(dateData.food || [], event => _.get(event, 'tags.carbsEdited') && !_.get(event, 'nutrition.carbohydrate.net'))
        ),
        labels: [t('Carbs'), t('deleted')],
      },
      {
        type: EVENT_PHYSICAL_ACTIVITY,
        show: _.some(this.aggregationsByDate.dataByDate, dateData =>
          _.some(dateData.physicalActivity || [], event => !!event.tags?.event)
        ),
        labels: [t('Exercise'), t('event')],
      },
      {
        type: EVENT_HEALTH,
        show: _.some(this.aggregationsByDate.dataByDate, dateData =>
          _.some([...(dateData.reportedState || []), ...(dateData.deviceEvent || [])], event => event.tags?.event === EVENT_HEALTH)
        ),
        labels: [t('Health'), t('event')],
      },
      {
        type: EVENT_NOTES,
        show: _.some(this.aggregationsByDate.dataByDate, dateData =>
          _.some([...(dateData.reportedState || []), ...(dateData.deviceEvent || [])], event => event.tags?.event === EVENT_NOTES)
        ),
        labels: [t('Note')],
      },
      ...siteChangeLegendItems,
      {
        type: 'alarms',
        show: this.hasAlarms,
        labels: [t('Pump'), t('Alarm')],
        footNoteReference: 1,
      },
    ];

    return _.filter(legendItems, 'show');
  }

  calculateChartMinimums(chartArea) {
    const legendHeight = this.doc.fontSize(9).currentLineHeight() * 5;
    this.doc.fontSize(this.defaultFontSize);
    const { topEdge, bottomEdge } = chartArea;
    const totalHeight = bottomEdge - legendHeight - topEdge;
    const perChart = totalHeight / 3.25;
    this.chartMinimums = {
      notesEtc: perChart * (3 / 20),
      bgEtcChart: perChart * (9 / 20),
      bolusDetails: perChart * (4 / 20),
      basalChart: perChart * (3 / 20),
      belowBasal: perChart * (1 / 20),
      paddingBelow: (totalHeight * (1 / 13)) / 3,
      total: perChart,
    };

    return this;
  }

  /**
   * Counts the number of lines needed to render bolus entries, respecting a maximum line limit.
   * Determines which boluses can be rendered within the limit and whether an ellipsis is needed.
   *
   * @param {Array<Object>} boluses - Array of bolus objects to be rendered.
   * @param {number} [maxLines=50] - Maximum number of lines allowed for rendering.
   * @returns {{ count: number, bolusesToRender: Array<Object>, needsEllipsis: boolean }}
   *   An object containing:
   *     - count: Total number of lines used.
   *     - bolusesToRender: Array of bolus objects that fit within the line limit.
   *     - needsEllipsis: Whether additional boluses exist beyond the limit.
   */
  countBolusLinesWithLimit(boluses, maxLines = 50) {
    let lineCount = 0;
    let needsEllipsis = false;
    const bolusesToRender = [];
    for (let i = 0; i < boluses.length; ++i) {
      const bolus = boluses[i];
      const linesForBolus = (bolus.extended != null || bolus.expectedExtended != null) ? 2 : 1;
      if (lineCount + linesForBolus > maxLines) {
        needsEllipsis = true;
        break;
      }
      bolusesToRender.push(bolus);
      lineCount += linesForBolus;
    }
    return { count: lineCount, bolusesToRender, needsEllipsis };
  }

  calculateDateChartHeight({ data, date }) {
    this.doc.fontSize(this.smallFontSize);
    const lineHeight = this.doc.currentLineHeight() * 1.25;

    const threeHrBinnedBoluses = _.groupBy(data.bolus, (d) => {
      const bolus = getBolusFromInsulinEvent(d);
      return bolus.threeHrBin;
    });
    const maxBolusStack = _.max(_.map(
      _.keys(threeHrBinnedBoluses),
      (key) => {
        const boluses = _.sortBy(threeHrBinnedBoluses[key].map(getBolusFromInsulinEvent), 'normalTime');
        return this.countBolusLinesWithLimit(boluses, 50).count;
      }
    ));

    const { notesEtc, bgEtcChart, basalChart, belowBasal, total } = this.chartMinimums;
    const bolusDetailsHeight = lineHeight * maxBolusStack;
    const totalGivenMaxBolusStack = bolusDetailsHeight +
      notesEtc + bgEtcChart + basalChart + belowBasal;

    const { bolusDetails: minBolusDetails } = this.chartMinimums;

    this.chartsByDate[date].bolusDetailsHeight = _.max([minBolusDetails, bolusDetailsHeight]);
    this.chartsByDate[date].chartHeight = _.max([total, totalGivenMaxBolusStack]);

    return this;
  }

  makeScales(dateChart) {
    const {
      notesEtc,
      bgEtcChart,
      basalChart,
      belowBasal,
    } = this.chartMinimums;

    this.bgRange[1] = _.max([this.bgRange[1], this.bgBounds.targetUpperBound]);

    // Calculate the maximum BG yScale value
    this.bgScaleYLimit = _.min([this.bgRange[1], this.bgBounds.clampThreshold]);

    dateChart.bgScale = scaleLinear() // eslint-disable-line no-param-reassign
      .domain([0, this.bgScaleYLimit])
      .range([
        dateChart.topEdge + notesEtc + bgEtcChart + this.cbgRadius,
        dateChart.topEdge + notesEtc - this.cbgRadius,
      ])
      .clamp(true);
    dateChart.bolusScale = scaleLinear() // eslint-disable-line no-param-reassign
      .domain([0, this.bolusRange[1] || 1])
      .range([
        dateChart.topEdge + notesEtc + bgEtcChart,
        dateChart.topEdge + notesEtc + (bgEtcChart / 3),
      ]);
    dateChart.basalScale = scaleLinear() // eslint-disable-line no-param-reassign
      .domain([0, this.basalRange[1]])
      .range([
        dateChart.bottomEdge - belowBasal,
        dateChart.bottomEdge - belowBasal - basalChart,
      ]);
    dateChart.xScale = scaleLinear() // eslint-disable-line no-param-reassign
      .domain([dateChart.utcBounds[0], dateChart.utcBounds[1]])
      // TODO: change to this.bolusWidth / 2 assuming boluses will be wider than cbgs
      .range([this.chartArea.leftEdge + this.cbgRadius, this.rightEdge - this.cbgRadius]);

    return this;
  }

  placeChartsOnPage() {
    const hasDeviceNamesHeader = this.currentPageIndex === -1; // Rendered only on first page

    const bottomEdge = this.chartArea.bottomEdge;
    let topEdge = this.chartArea.topEdge;

    if (hasDeviceNamesHeader) topEdge += this.deviceNamesHeader.height;

    let totalChartHeight = 0;
    const dates = _.keys(this.chartsByDate);
    const startingIndexThisPage = this.chartIndex;
    let chartsOnThisPage = 0;
    const limit = _.min([dates.length, startingIndexThisPage + this.chartsPerPage]);
    for (let i = startingIndexThisPage; i < limit; ++i) {
      const thisChartHeight = this.chartsByDate[dates[i]].chartHeight;
      const nextTotalHeight = totalChartHeight + thisChartHeight + this.chartMinimums.paddingBelow;
      if (nextTotalHeight > (bottomEdge - topEdge)) {
        this.chartIndex = i;
        break;
      }
      this.chartIndex = i + 1;
      totalChartHeight += thisChartHeight + this.chartMinimums.paddingBelow;
      chartsOnThisPage += 1;
      this.chartsPlaced += 1;
    }
    for (let i = startingIndexThisPage; i < startingIndexThisPage + chartsOnThisPage; ++i) {
      const chart = this.chartsByDate[dates[i]];
      chart.page = this.currentPageIndex + 1;
      if (i === startingIndexThisPage) {
        chart.topEdge = topEdge;
        chart.bottomEdge = topEdge + chart.chartHeight;
      } else {
        chart.topEdge =
          this.chartsByDate[dates[i - 1]].bottomEdge + this.chartMinimums.paddingBelow;
        chart.bottomEdge = chart.topEdge + chart.chartHeight;
      }
    }

    this.doc.addPage();

    return this;
  }

  renderEventPath(path) {
    const fillColor = this.colors.bolus[path.type];

    if (path.type === 'programmed') {
      if (path.subType === 'automated') {
        this.doc.path(path.d)
          .lineWidth(0.5)
          .stroke(fillColor);
      } else {
        this.doc.path(path.d)
          .lineWidth(0.5)
          .dash(0.5, { space: 1 })
          .stroke(fillColor);
      }
    } else {
      this.doc.path(path.d)
        .undash()
        .fill(_.get(this.colors.bolus, path.subType, fillColor));

      if (path.pattern) {
        this.doc.save();
        this.doc.path(path.d).clip();

        this.doc.path(path.pattern)
          .lineWidth(1)
          .stroke(this.colors.pattern[path.subType]);

        this.doc.path(path.d).lineWidth(0.5).stroke(fillColor);
        this.doc.restore();
      }
    }
  }

  render() {
    let chartIndex = 0;

    _.each(this.chartsByDate, (dateChart) => {
      this.goToPage(dateChart.page);

      // only rendered on first page
      if (chartIndex === 0) this.renderDeviceNamesHeader();

      this.renderSummary(dateChart)
        .renderXAxes(dateChart)
        .renderYAxes(dateChart)
        .renderDeviceEvents(dateChart)
        .renderCbgs(dateChart)
        .renderSmbgs(dateChart)
        .renderInsulinEvents(dateChart)
        .renderFoodCarbs(dateChart)
        .renderBolusDetails(dateChart)
        .renderBasalPaths(dateChart)
        .renderBasalRates(dateChart)
        .renderPumpSettingsOverrides(dateChart)
        .renderChartDivider(dateChart);

      chartIndex++;
    });

    if (this.hasAlarms) this.renderAlarmsFootnote();
  }

  renderAlarmsFootnote() {
    this.resetText();
    this.doc
      .fontSize(this.smallFontSize)
      .fillColor(colors.gray50)
      .text(
        t('1 - The Pump Alarm icon indicates that one of the following alarms occurred: Cassette Empty, Battery Empty, or Line Blocked. Please note that pump alarms are only shown for the twiist AID system and not all alarms are shown.'),
        this.leftEdge,
        this.chartFootnotesYPos
      );
  }

  renderSummary({ date, topEdge }) {
    const smallIndent = this.margins.left + 4;
    const statsIndent = 6;
    const widthWithoutIndent = this.summaryArea.width - statsIndent;
    let first = true;

    const bgPrecision = this.bgUnits === MMOLL_UNITS ? 1 : 0;

    const statsData = _.get(this.aggregationsByDate, ['statsByDate', date], {});
    const stats = {};
    _.forOwn(statsData, (statData, statType) => {
      const stat = getStatDefinition(statData, statType, {
        bgSource: this.bgSource,
        days: 1,
        bgPrefs: this.bgPrefs,
        manufacturer: this.manufacturer,
      });
      stats[statType] = stat;
    });

    const { target, veryLow, low } = _.get(stats, 'timeInRange.data.raw.durations', {});
    const totalCbgDuration = _.get(stats, 'timeInRange.data.total.value', {});
    const { averageGlucose } = _.get(stats, 'averageGlucose.data.raw', {});
    const { carbs } = _.get(stats, 'carbs.data.raw', {});
    const { basal: totalBasal, bolus: totalBolus, insulin: totalOther } = _.get(stats, 'totalInsulin.data.raw', {});
    const totalInsulin = (totalBasal || 0) + (totalBolus || 0) + (totalOther || 0);

    this.doc.fillColor('black')
      .fillOpacity(1)
      .font(this.boldFont)
      .fontSize(this.summaryHeaderFontSize)
      .text(moment(date, 'YYYY-MM-DD').format('ddd, MMM D, Y'), this.margins.left, topEdge);

    const yPos = (function (doc) { // eslint-disable-line func-names
      let value = topEdge + doc.currentLineHeight() * 1.5;
      return {
        current: () => (value),
        small: () => {
          value += (doc.currentLineHeight() * 0.75);
          return value;
        },
        update: () => {
          value += (doc.currentLineHeight() * 1.25);
          return value;
        },
      };
    }(this.doc));

    this.doc.moveTo(this.margins.left, yPos.current())
      .lineTo(this.summaryArea.rightEdge, yPos.current())
      .lineWidth(0.5)
      .stroke(this.colors.lightDividers);

    if (totalCbgDuration > 0) {
      first = false;
      this.doc.fontSize(this.smallFontSize)
        .lineGap(this.doc.currentLineHeight() * 0.25)
        .text(t('Time in Target'), smallIndent, yPos.update());

      yPos.update();

      const { targetUpperBound, targetLowerBound, veryLowThreshold } = this.bgBounds;

      const upperTarget = formatDecimalNumber(targetUpperBound, bgPrecision);
      const lowerTarget = formatDecimalNumber(targetLowerBound, bgPrecision);

      this.doc.font(this.font)
        .text(
          `${lowerTarget} - ${upperTarget}`,
          { indent: statsIndent, continued: true, width: widthWithoutIndent }
        )
        .text(`${formatPercentage(target / totalCbgDuration)}`, { align: 'right' });

      yPos.update();

      const lowerStat = (
        veryLowThreshold
          ? { bound: veryLowThreshold, value: veryLow }
          : { bound: targetLowerBound, value: low }
      );

      this.doc
        .text(
          t('Below {{threshold}}', {
            threshold: formatDecimalNumber(lowerStat.bound, bgPrecision),
          }),
          { indent: statsIndent, continued: true, width: widthWithoutIndent }
        )
        .text(`${formatPercentage(lowerStat.value / totalCbgDuration, 0, { showLessThanOne: !!veryLowThreshold })}`, { align: 'right' });

      yPos.update();
    }

    if (totalInsulin > 0) {
      if (!first) {
        this.doc.moveTo(this.margins.left, yPos.update())
          .lineTo(this.summaryArea.rightEdge, yPos.current())
          .stroke(this.colors.lightDividers);
      } else {
        first = false;
      }

      const ratioTitle = this.isAutomatedBasalDevice
        ? t('Time in {{automatedLabel}}', {
          automatedLabel: this.basalGroupLabels.automated,
        })
        : t('Basal:Bolus Ratio');

      this.doc.fontSize(this.smallFontSize).font(this.boldFont)
        .text(ratioTitle, smallIndent, yPos.update());

      yPos.update();

      const ratio = this.isAutomatedBasalDevice
        ? ['manual', 'automated']
        : ['basal', 'bolus', 'other'];

      const showRatioOther = !this.isAutomatedBasalDevice && _.isFinite(totalOther);

      const percentages = {
        basal: formatPercentage(totalBasal / totalInsulin),
        bolus: formatPercentage(totalBolus / totalInsulin),
        other: formatPercentage(totalOther / totalInsulin),
      };

      const labels = {
        basal: t('Basal'),
        bolus: t('Bolus'),
        other: t('Other'),
      };

      if (this.isAutomatedBasalDevice) {
        const { automated, manual } = _.get(stats, 'timeInAuto.data.raw', {});
        const totalBasalDuration = automated + manual;
        percentages.automated = formatPercentage(automated / totalBasalDuration);
        percentages.manual = formatPercentage(manual / totalBasalDuration);

        labels.automated = this.basalGroupLabels.automated;
        labels.manual = this.basalGroupLabels.manual;
      }

      const primary = {
        [ratio[0]]: percentages[ratio[0]],
        [ratio[1]]: percentages[ratio[1]],
      };

      const secondary = {
        [ratio[0]]: this.isAutomatedBasalDevice ? '' : `, ${formatDecimalNumber(totalBasal, 1)} U`,
        [ratio[1]]: this.isAutomatedBasalDevice ? '' : `, ${formatDecimalNumber(totalBolus, 1)} U`,
      };

      if (showRatioOther) {
        primary[ratio[2]] = percentages[ratio[2]];
        secondary[ratio[2]] = `, ${formatDecimalNumber(totalOther, 1)} U`;
      }

      this.doc.font(this.font)
        .text(
          labels[ratio[0]],
          { indent: statsIndent, continued: true, width: widthWithoutIndent }
        )
        .text(
          `${primary[ratio[0]]}${secondary[ratio[0]]}`,
          { align: 'right' }
        );

      yPos.update();

      this.doc.font(this.font)
        .text(
          labels[ratio[1]],
          { indent: statsIndent, continued: true, width: widthWithoutIndent }
        )
        .text(
          `${primary[ratio[1]]}${secondary[ratio[1]]}`,
          { align: 'right' }
        );

      yPos.update();

      if (showRatioOther) {
        this.doc.font(this.font)
          .text(
            labels[ratio[2]],
            { indent: statsIndent, continued: true, width: widthWithoutIndent }
          )
          .text(
            `${primary[ratio[2]]}${secondary[ratio[2]]}`,
            { align: 'right' }
          );

        yPos.update();
      }
    }

    if (averageGlucose) {
      if (!first) {
        this.doc.moveTo(this.margins.left, yPos.update())
          .lineTo(this.summaryArea.rightEdge, yPos.current())
          .stroke(this.colors.lightDividers);
      } else {
        first = false;
      }

      this.doc.fontSize(this.smallFontSize).font(this.boldFont)
        .text(
          t('Avg Glucose'),
          smallIndent,
          yPos.update(),
          { continued: true, width: widthWithoutIndent }
        )
        .font(this.font)
        .text(
          `${formatDecimalNumber(averageGlucose, bgPrecision)} ${this.bgUnits}`,
          { align: 'right' }
        );

      yPos.small();
    }

    if (totalInsulin > 0) {
      if (!first) {
        this.doc.moveTo(this.margins.left, yPos.update())
          .lineTo(this.summaryArea.rightEdge, yPos.current())
          .stroke(this.colors.lightDividers);
      } else {
        first = false;
      }

      this.doc.fontSize(this.smallFontSize).font(this.boldFont)
        .text(
          t('Total Insulin'),
          smallIndent,
          yPos.update(),
          { continued: true, width: widthWithoutIndent }
        )
        .font(this.font)
        .text(
          `${formatDecimalNumber(totalInsulin, 1)} U`,
          { align: 'right' }
        );

      yPos.small();
    }

    if (_.get(carbs, 'grams') > 0 || _.get(carbs, 'exchanges') > 0) {
      const formattedCarbs = formatDatum({ value: carbs }, statFormats.carbs);
      const carbValues = _.get(formattedCarbs, 'value');
      const carbSuffixes = _.get(formattedCarbs, 'suffix');

      if (!first) {
        this.doc.moveTo(this.margins.left, yPos.update())
          .lineTo(this.summaryArea.rightEdge, yPos.current())
          .stroke(this.colors.lightDividers);
      } else {
        first = false;
      }

      this.doc.fontSize(this.smallFontSize).font(this.boldFont)
        .text(
          t('Total Carbs'),
          smallIndent,
          yPos.update(),
          { continued: true, width: widthWithoutIndent }
        )
        .font(this.font)
        .text(
          _.map(carbValues, (value, i) => `${value} ${carbSuffixes[i]}`).join(', '),
          { align: 'right' }
        );
    }

    return this;
  }

  renderXAxes({ bolusDetailsHeight, topEdge, date }) {
    const {
      notesEtc,
      bgEtcChart,
      basalChart,
    } = this.chartMinimums;

    this.doc.lineWidth(0.25);

    // render x-axis for bgEtcChart
    const bottomOfBgEtcChart = topEdge + notesEtc + bgEtcChart;
    this.doc.moveTo(this.chartArea.leftEdge, bottomOfBgEtcChart)
      .lineTo(this.rightEdge, bottomOfBgEtcChart)
      .stroke(this.colors.axes);

    // render bottom border of bolusDetails
    const bottomOfBolusDetails = bottomOfBgEtcChart + bolusDetailsHeight;

    this.doc.moveTo(this.chartArea.leftEdge, bottomOfBolusDetails)
      .lineTo(this.rightEdge, bottomOfBolusDetails)
      .stroke(this.colors.axes);

    // render x-axis for basalChart
    const bottomOfBasalChart = bottomOfBolusDetails + basalChart;
    this.chartsByDate[date].bottomOfBasalChart = bottomOfBasalChart;

    this.doc.moveTo(this.chartArea.leftEdge, bottomOfBasalChart)
      .lineTo(this.rightEdge, bottomOfBasalChart)
      .stroke(this.colors.axes);

    return this;
  }

  renderYAxes({ bgScale, bottomOfBasalChart, utcBounds, date, topEdge, xScale }) {
    const end = utcBounds[1];
    let current = utcBounds[0];
    const threeHrLocs = [current];
    while (current < end) {
      current = moment.utc(current)
        .add(3, 'h')
        .valueOf();
      threeHrLocs.push(current);
    }
    const chart = this.chartsByDate[date];
    chart.bolusDetailPositions = Array(8);
    chart.bolusDetailWidths = Array(8);

    // render the vertical lines at three-hr intervals
    _.each(threeHrLocs, (loc, i) => {
      let xPos = xScale(loc);
      if (i === 0) {
        xPos = this.chartArea.leftEdge;
      }
      if (i === 8) {
        xPos = this.rightEdge;
      }
      if (i > 0) {
        chart.bolusDetailWidths[i - 1] = xPos - chart.bolusDetailPositions[i - 1];
      }
      if (i < 8) {
        chart.bolusDetailPositions[i] = xPos;

        this.doc.font(this.font).fontSize(this.smallFontSize)
          .text(
            formatLocalizedFromUTC(loc, this.timePrefs, 'ha').slice(0, -1),
            xPos,
            topEdge,
            { indent: 3 }
          );
      }

      this.doc.moveTo(xPos, topEdge)
        .lineTo(xPos, bottomOfBasalChart)
        .lineWidth(0.25)
        .stroke(this.colors.axes);
    });

    // render the BG axis labels and guides
    const opts = {
      align: 'right',
      width: this.chartArea.leftEdge - this.summaryArea.rightEdge - 3,
    };

    const renderedBounds = _.pickBy(this.bgBounds, bound => (bound <= this.bgScaleYLimit));

    _.each(renderedBounds, (bound, key) => {
      if (!bound) return;

      const bgTick = formatBgValue(bound, this.bgPrefs);
      const xPos = this.chartArea.leftEdge;
      const yPos = bgScale(bound);

      if (key === 'targetUpperBound' || key === 'targetLowerBound') {
        this.doc
          .moveTo(xPos, yPos)
          .lineTo(xPos + this.chartArea.width, yPos)
          .lineWidth(0.25)
          .dash(3, { space: 4 })
          .stroke(this.colors.axes);

        this.setStroke();
        this.doc.undash();
      }

      this.doc.font(this.font)
        .fontSize(this.bgAxisFontSize)
        .fillColor(this.colors.axis)
        .text(
          `${bgTick}`,
          this.summaryArea.rightEdge,
          yPos - this.doc.currentLineHeight() / 2,
          opts
        );
    });

    return this;
  }

  renderCbgs({ bgScale, data: { cbg: cbgs }, xScale }) {
    _.each(cbgs, (cbg) => {
      this.doc.circle(xScale(cbg.normalTime), bgScale(cbg.value), 1)
        .fill(this.colors[classifyBgValue(this.bgBounds, this.bgUnits, cbg.value, 'threeWay')]);
    });

    return this;
  }

  renderSmbgs({ bgScale, data: { smbg: smbgs }, xScale }) {
    _.each(smbgs, (smbg) => {
      const xPos = xScale(smbg.normalTime);
      const yPos = bgScale(smbg.value);
      const smbgLabel = formatBgValue(smbg.value, this.bgPrefs, getOutOfRangeThreshold(smbg));
      const labelWidth = this.doc.widthOfString(smbgLabel);
      const labelOffsetX = labelWidth / 2;
      let labelStartX = xPos - labelOffsetX;
      const labelEndX = labelStartX + labelWidth;

      this.doc.circle(xPos, yPos, this.smbgRadius)
        .fill(this.colors[classifyBgValue(this.bgBounds, this.bgUnits, smbg.value, 'threeWay')]);

      // Ensure label is printed within chart area for the x-axis
      if (labelStartX <= this.chartArea.leftEdge) {
        labelStartX = labelStartX + (this.chartArea.leftEdge - labelStartX) + 1;
      }
      if (labelEndX >= this.rightEdge) {
        labelStartX = labelStartX - (labelEndX - this.rightEdge) - 1;
      }

      this.doc.font(this.boldFont)
        .fontSize(this.smallFontSize)
        .fillColor('black')
        .text(
          smbgLabel,
          labelStartX,
          yPos - 12.5,
          {
            lineBreak: false,
          }
        );
    });

    return this;
  }

  renderInsulinEvents({ bolusScale, data, xScale }) {
    const insulinEvents = _.orderBy([
      ...data?.insulin || [],
      ...data?.bolus || [],
    ], ['type', 'normalTime'], ['desc', 'asc']);

    _.each(insulinEvents, (insulinEvent) => {
      const paths = getBolusPaths(insulinEvent, xScale, bolusScale, {
        bolusWidth: this.bolusWidth,
        extendedLineThickness: this.extendedLineThickness,
        interruptedLineThickness: this.interruptedLineThickness,
        triangleHeight: this.triangleHeight,
      });
      _.each(paths, (path) => {
        this.renderEventPath(path);
      });

      const carbs = getCarbs(insulinEvent);

      if (carbs && !insulinEvent.tags?.carbInputGeneratedFromFoodData) {
        const circleOffset = 1;
        const carbUnits = _.get(getWizardFromInsulinEvent(insulinEvent), 'carbUnits');
        const fillColor = (carbUnits === 'exchanges') ? this.colors.carbExchanges : this.colors.carbs;
        const carbsX = xScale(getBolusFromInsulinEvent(insulinEvent).normalTime);
        const carbsY = bolusScale(getMaxValue(insulinEvent)) - this.carbRadius - circleOffset;
        this.renderCarbCircle(carbsX, carbsY, carbs, { fillColor });
      }
    });

    return this;
  }

  /**
   * Renders a single carb circle at the given center position.
   *
   * @param {number} x - Horizontal center of the circle.
   * @param {number} centerY - Vertical center of the circle.
   * @param {string|number} value - The carb value to display.
   * @param {Object} [opts] - Optional rendering overrides.
   * @param {string} [opts.fillColor=this.colors.carbs] - Circle fill color.
   * @param {boolean} [opts.dashed=false] - Whether to add a dashed black outline.
   */
  renderCarbCircle(x, centerY, value, opts = {}) {
    const { fillColor = this.colors.carbs, dashed = false } = opts;
    const textOffset = this.carbRadius / 2;

    this.doc.circle(x, centerY, this.carbRadius)
      .fill(fillColor);

    if (dashed) {
      this.doc.save();
      this.doc.circle(x, centerY, this.carbRadius)
        .lineWidth(0.6)
        .dash(1.65, { space: 1.65 })
        .stroke('black');
      this.doc.restore();
    }

    this.doc.font(this.font)
      .fontSize(this.carbsFontSize)
      .fillColor('black')
      .text(
        value,
        x - this.carbRadius * 2,
        centerY - textOffset,
        { align: 'center', width: this.carbRadius * 4 }
      );

    this.resetText();
  }

  /**
   * Renders a carb obround (pill shape) with two stacked values — a struck-through
   * original on top and the current value on the bottom — with a dashed outline.
   *
   * @param {number} x - Horizontal center of the obround.
   * @param {number} centerY - Vertical center of the obround.
   * @param {string|number} originalValue - Top value (struck-through).
   * @param {string|number} currentValue - Bottom value.
   * @param {Object} [opts] - Optional rendering overrides.
   * @param {string} [opts.fillColor=this.colors.carbs] - Obround fill color.
   */
  renderCarbObround(x, centerY, originalValue, currentValue, opts = {}) {
    const { fillColor = this.colors.carbs } = opts;

    const obroundWidth = (Math.round(originalValue) >= 100 || Math.round(currentValue) >= 100)
      ? this.carbRadius * 2 + 2.5
      : this.carbRadius * 2;

    const obroundPad = 1.5;
    const obroundHeight = obroundPad * 3 + this.carbsFontSize * 2 - 1;
    const obroundX = x - obroundWidth / 2;
    const obroundY = centerY - obroundHeight / 2;

    this.doc.roundedRect(obroundX, obroundY, obroundWidth, obroundHeight, obroundWidth / 2)
      .fill(fillColor);
    this.doc.save();
    this.doc.roundedRect(obroundX, obroundY, obroundWidth, obroundHeight, obroundWidth / 2)
      .lineWidth(0.65)
      .dash(1.6, { space: 1.6 })
      .stroke('black');

    const topTextY = obroundY + obroundPad + 0.5;
    const bottomTextY = topTextY + this.carbsFontSize + 0.5;

    const strikeY = topTextY + (this.carbsFontSize / 2) - 0.5;
    const strikeHalfWidth = (obroundWidth / 2) - 1;
    this.doc.moveTo(x - strikeHalfWidth, strikeY)
      .lineTo(x + strikeHalfWidth, strikeY)
      .lineWidth(0.65)
      .stroke(this.colors.carbsStrikeLine);
    this.doc.restore();

    this.doc.font(this.italicFont)
      .fontSize(this.carbsFontSize)
      .fillColor(this.colors.carbsStrikeText)
      .text(
        originalValue,
        x - this.carbRadius * 2,
        topTextY,
        { align: 'center', width: this.carbRadius * 4 }
      );

    this.doc.font(this.boldFont)
      .fontSize(this.carbsFontSize)
      .fillColor('black')
      .text(
        currentValue,
        x - this.carbRadius * 2,
        bottomTextY,
        { align: 'center', width: this.carbRadius * 4 }
      );

    this.resetText();
  }

  renderFoodCarbs({ data, xScale, bolusScale, topEdge }) {
    const food = data?.food || [];
    if (!food.length) return this;

    // Position food carbs just above the tallest bolus on this chart, with
    // a small gap. Circle-bottoms and obround-bottoms both align to this line.
    const allInsulinEvents = [...(data?.insulin || []), ...(data?.bolus || [])];
    const chartMaxBolus = _.max(_.map(allInsulinEvents, getMaxValue)) || 0;
    const gap = 2;
    let carbBottomY;
    if (chartMaxBolus > 0) {
      carbBottomY = bolusScale(chartMaxBolus) - gap;
    } else if (bolusScale) {
      carbBottomY = bolusScale.range()[1] - gap;
    } else {
      carbBottomY = topEdge + 15;
    }

    const circleCenterY = carbBottomY - this.carbRadius;
    const obroundPad = 2;
    const obroundHeight = obroundPad * 3 + this.carbsFontSize * 2 - 1;
    const obroundCenterY = carbBottomY - obroundHeight / 2;

    _.each(food, foodEvent => {
      const carbs = _.get(foodEvent, 'nutrition.carbohydrate.net');
      const carbsEdited = _.get(foodEvent, 'tags.carbsEdited');
      const entryTimeDiffers = _.get(foodEvent, 'tags.entryTimeDiffers');

      if (!carbs && !carbsEdited) return;

      const carbsX = xScale(foodEvent.normalTime);

      if (carbsEdited) {
        const isDeleted = !carbs;
        const fillColor = isDeleted ? this.colors.carbsDeleted : this.colors.carbs;
        // Initial value comes from the earliest DD in the edit chain. Prefer
        // its immutable `originalFood` snapshot over `food`; on multi-edit
        // chains the latest DD has no originalFood and intermediate DDs' food
        // is rewritten to the final value, so neither would label correctly.
        const earliestDosingDecision = _.get(foodEvent, 'originalDosingDecision')
          ?? _.get(foodEvent, 'dosingDecision');
        const originalCarbs = _.get(earliestDosingDecision, 'originalFood.nutrition.carbohydrate.net')
          ?? _.get(earliestDosingDecision, 'food.nutrition.carbohydrate.net');
        const originalValue = String(Math.round(originalCarbs ?? 0));
        const currentValue = isDeleted ? '0' : String(Math.round(carbs));

        this.renderCarbObround(carbsX, obroundCenterY, originalValue, currentValue, { fillColor });
      } else if (entryTimeDiffers) {
        this.renderCarbCircle(carbsX, circleCenterY, Math.round(carbs), { dashed: true });
      } else {
        this.renderCarbCircle(carbsX, circleCenterY, Math.round(carbs));
      }
    });

    return this;
  }

  renderDeviceEvents({ data: { deviceEvent = [], physicalActivity = [], reportedState = [] }, xScale, topEdge }) {
    const eventY = topEdge + 15 - this.eventRadius;
    const alarms = _.filter(deviceEvent, event => !!event.tags.alarm);
    const events = _.sortBy(_.filter([...physicalActivity, ...reportedState], event => !!event.tags.event), 'normalTime');

    _.each(events, event => {
      const eventX = xScale(event.normalTime) - this.eventRadius;
      this.doc
        .circle(eventX + this.eventRadius, eventY + this.eventRadius, this.eventRadius + 1)
        .fill('white');

      this.doc.image(eventImages[event.tags.event], eventX, eventY, {
        width: this.eventRadius * 2,
      });
    });

    _.each(alarms, alarm => {
      const alarmX = xScale(alarm.normalTime) - this.eventRadius;

      this.doc
        .circle(alarmX + this.eventRadius, eventY + this.eventRadius, this.eventRadius + 1)
        .fill('white');

      this.doc.image(eventImages[ALARM], alarmX, eventY, {
        width: this.eventRadius * 2,
      });
    });

    // Site changes matching the selected subtype, alongside the other events. The
    // icon comes from each datum's own source, so a day fed by two uploads prints
    // both devices' icons, as the Daily plot does.
    if (this.siteChangeSource) {
      const siteChanges = dedupeSiteChangesWithinWindow(
        _.filter(deviceEvent, d => getSiteChangeSubType(d) === this.siteChangeSource)
      );

      _.each(siteChanges, siteChange => {
        const siteChangeImage = getSiteChangeImage(this.siteChangeSource, siteChange.source);
        if (!siteChangeImage) return;

        const siteChangeX = xScale(siteChange.normalTime) - this.eventRadius;

        this.doc
          .circle(siteChangeX + this.eventRadius, eventY + this.eventRadius, this.eventRadius + 1)
          .fill('white');

        this.doc.image(siteChangeImage, siteChangeX, eventY, {
          width: this.eventRadius * 2,
        });
      });
    }

    return this;
  }

  renderBolusDetails({
    bolusDetailPositions,
    bolusDetailWidths,
    bolusScale,
    data: { bolus: bolusData, insulin: insulinData },
  }) {
    this.doc.font(this.font)
      .fontSize(this.smallFontSize)
      .fillColor('black');
    const insulinEvents = [...(bolusData || []), ...(insulinData || [])];
    const topOfBolusDetails = bolusScale.range()[0] + 2;

    const grouped = _.groupBy(
      _.map(insulinEvents, (d) => (getBolusFromInsulinEvent(d))),
      (d) => (d.threeHrBin / 3)
    );

    _.each(grouped, (binOfBoluses, i) => {
      const groupWidth = bolusDetailWidths[i] - 2;
      const groupXPos = bolusDetailPositions[i];
      const yPos = (function (doc) { // eslint-disable-line func-names
        let value = topOfBolusDetails;
        return {
          current: () => (value),
          update: () => {
            value += (doc.currentLineHeight() * 1.2);
            return value;
          },
        };
      }(this.doc));
      const sortedBoluses = _.sortBy(binOfBoluses, 'normalTime');
      const { bolusesToRender, needsEllipsis } = this.countBolusLinesWithLimit(sortedBoluses, 50);
      _.each(bolusesToRender, (bolus) => {
        const displayTime = formatLocalizedFromUTC(bolus.normalTime, this.timePrefs, 'h:mma')
          .slice(0, -1);
        this.doc.text(
          displayTime,
          groupXPos,
          yPos.current(),
          { continued: true, indent: 2, width: groupWidth }
        ).text(
          removeTrailingZeroes(formatDecimalNumber(getDelivered(bolus), 2)),
          { align: 'right' }
        );

        if (bolus.extended != null || bolus.expectedExtended != null) {
          const normalPercentage = getNormalPercentage(bolus);
          const extendedPercentage = getExtendedPercentage(bolus);
          const durationOpts = { ascii: true };
          const durationText = `${formatDuration(getMaxDuration(bolus), durationOpts)}`;
          const percentagesText = Number.isNaN(normalPercentage) ?
            `over ${durationText}` : `${extendedPercentage} ${durationText}`;
          this.doc.text(
            percentagesText,
            groupXPos,
            yPos.update(),
            { indent: 2, width: groupWidth }
          );
        }
        yPos.update();
      });
      if (needsEllipsis) {
        this.doc.text(
          '…',
          groupXPos,
          yPos.current(),
          { indent: 2, width: groupWidth }
        );
        yPos.update();
      }
    });

    return this;
  }

  renderBasalRates(chart) {
    const { bottomOfBasalChart, data: { basal }, xScale } = chart;

    const currentSchedule = {
      rate: 0,
      duration: 0,
      index: -1,
    };

    const labeledSchedules = [];
    _.each(basal, datum => {
      if (datum.subType === 'scheduled' && datum.rate > 0 && datum.duration >= 60 * MS_IN_MIN) {
        const newRate = currentSchedule.rate !== datum.rate;

        if (newRate) {
          labeledSchedules.push({
            normalTime: datum.normalTime,
            rate: datum.rate,
            duration: currentSchedule.duration + datum.duration,
          });

          currentSchedule.rate = datum.rate;
          currentSchedule.index ++;
          currentSchedule.duration = 0;
        } else if (labeledSchedules.length) {
          labeledSchedules[currentSchedule.index].duration += datum.duration;
        } else {
          currentSchedule.duration += datum.duration;
        }
      }
    });

    this.setFill();

    _.each(labeledSchedules, schedule => {
      const start = xScale(schedule.normalTime);

      this.doc.fontSize(this.extraSmallFontSize);
      const label = `${parseFloat(formatDecimalNumber(schedule.rate, 3))}`;
      const xPos = start;
      const yPos = bottomOfBasalChart + 2;

      this.doc.text(label, xPos, yPos);
    });

    this.resetText();

    return this;
  }

  renderBasalPaths({ basalScale, data: { basal, basalSequences: sequences }, xScale }) {
    _.each(sequences, (sequence) => {
      // Skip empty basal sequences -- otherwise getBasalSequencePaths throws error
      if (_.filter(sequence).length) {
        const paths = getBasalSequencePaths(sequence, xScale, basalScale);

        _.each(paths, (path) => {
          const opacity = _.includes(['scheduled', 'automated'], path.basalType) ? 0.4 : 0.2;
          const fillColor = path.basalType === 'automated'
            ? this.colors.basalAutomated
            : this.colors.basal;

          const lineWidth = path.type === 'border--undelivered--automated' ? 1.5 : 0.5;

          if (path.renderType === 'fill') {
            this.doc
              .path(path.d)
              .fillColor(fillColor)
              .fillOpacity(opacity)
              .fill();
          } else if (path.renderType === 'stroke') {
            this.doc
              .path(path.d)
              .lineWidth(lineWidth)
              .dash(1, { space: 2 })
              .stroke(this.colors.basal);
          }
        });
      }
    });

    if (!_.isEmpty(basal)) {
      const basalPathGroups = getBasalPathGroups(basal);

      // Split delivered path into individual segments based on subType
      _.each(basalPathGroups, (group, index) => {
        const firstDatum = group[0];
        const isAutomated = getBasalPathGroupType(firstDatum) === 'automated';
        const color = isAutomated
          ? this.colors.basalAutomated
          : this.colors.basal;

        const wholeDateDeliveredPath = calculateBasalPath(group, xScale, basalScale, {
          endAtZero: false,
          flushBottomOffset: -0.25,
          isFilled: false,
          startAtZero: false,
        });

        this.doc
          .path(wholeDateDeliveredPath)
          .lineWidth(0.5)
          .undash()
          .stroke(color);

        // Render group markers
        if (index > 0) {
          const xPos = xScale(firstDatum.normalTime);
          const yPos = basalScale.range()[1] + this.markerRadius + 1;
          const zeroBasal = basalScale.range()[0];
          const flushWithBottomOfScale = zeroBasal;

          const label = isAutomated
            ? this.basalGroupLabels.automated.charAt(0)
            : this.basalGroupLabels.manual.charAt(0);

          const labelColor = 'white';

          const labelWidth = this.doc
            .fontSize(5)
            .widthOfString(label);

          this.doc
            .circle(xPos, yPos, this.markerRadius)
            .fillColor(color)
            .fillOpacity(1)
            .fill();

          this.doc
            .moveTo(xPos, yPos)
            .lineWidth(0.75)
            .lineTo(xPos, flushWithBottomOfScale)
            .stroke(color);

          this.doc
            .fillColor(labelColor)
            .text(label, xPos - (labelWidth / 2), yPos - 2, {
              width: labelWidth,
              align: 'center',
            });
        }
      });
    }

    return this;
  }

  renderPumpSettingsOverrides({ basalScale, data: { deviceEvent }, xScale, utcBounds }) {
    const overrideData = _.filter(deviceEvent, { subType: 'pumpSettingsOverride' });

    const isFabricatedNewDayOverride = datum => _.includes(
      _.map(_.get(datum, 'annotations', []), 'code'),
      'tandem/pumpSettingsOverride/fabricated-from-new-day'
    );

    // Because the new datums are fabricated at upload when they cross midnight, we stitch them
    // together by adding the fabricated datum's duration to the previous one, so long as the
    // previous one is not also a fabricated datum.
    const stitchedData = _.reduce(overrideData, (res, datum) => {
      const prevDatum = res[res.length - 1];

      if (prevDatum && (
        isFabricatedNewDayOverride(datum) && !isFabricatedNewDayOverride(prevDatum))
      ) {
        res[res.length - 1].normalEnd = datum.normalEnd;
        res[res.length - 1].duration += datum.duration;
      } else {
        res.push(datum);
      }

      return res;
    }, []);

    _.each(stitchedData, datum => {
      const overrideStart = _.max([datum.normalTime, utcBounds[0]]);
      const overrideEnd = _.min([datum.normalTime + datum.duration, utcBounds[1]]);
      const xPos = xScale(overrideStart);
      const yPos = basalScale.range()[1] + this.markerRadius + 1;
      const bottomOfScale = basalScale.range()[0];
      const label = _.get(this.pumpSettingsOverrideLabels, [datum.overrideType, 'marker'], (datum.overrideType || 'O').toUpperCase()).charAt(0);
      const labelColor = 'white';
      const color = this.colors[datum.overrideType];

      const labelWidth = this.doc
        .fontSize(5)
        .widthOfString(label);

      this.doc
        .circle(xPos, yPos, this.markerRadius)
        .fillColor(color)
        .fillOpacity(1)
        .fill();

      this.doc
        .moveTo(xPos, yPos)
        .lineWidth(0.75)
        .lineTo(xPos, bottomOfScale)
        .stroke(color);

      this.doc
        .moveTo(xPos, yPos)
        .lineWidth(0.5)
        .lineTo(xScale(overrideEnd), yPos)
        .dash(1, { space: 2 })
        .stroke(color);

      this.doc.undash();

      this.doc
        .fillColor(labelColor)
        .text(label, xPos - (labelWidth / 2), yPos - 2, {
          width: labelWidth,
          align: 'center',
        });
    });

    return this;
  }

  renderChartDivider({ bottomEdge, bottomOfBasalChart }) {
    const isLastChartOnPage = bottomEdge + this.chartMinimums.total > this.chartArea.bottomEdge;

    const padding = (bottomEdge - bottomOfBasalChart) + this.chartMinimums.paddingBelow;
    const yPos = bottomOfBasalChart + padding / 2;

    if (!isLastChartOnPage) {
      this.doc
        .moveTo(this.leftEdge, yPos)
        .lineWidth(1)
        .lineTo(this.rightEdge, yPos)
        .stroke(this.colors.lightGrey);

      this.chartFootnotesYPos = yPos + 10;
    } else {
      this.chartFootnotesYPos = yPos - 10;
    }
  }

  renderLegend() {
    this.doc.fontSize(9);

    const itemGap = 14;
    const legendXPadding = 7;
    const legendYPadding = 4;
    const lineYpadding = 0.5;
    const lineHeight = this.doc.currentLineHeight();
    const paddedLineHeight = lineHeight + (lineYpadding * 2);

    // Calculate available width for legend items
    const availableWidth = this.width - (legendXPadding * 2);

    // Icon widths by legend item type
    const iconWidths = {
      cbg: 16,
      smbg: this.smbgRadius * 3,
      bolus: this.isAutomatedBolusDevice ? this.bolusWidth * 3 : this.bolusWidth,
      override: this.bolusWidth * 3,
      interrupted: this.bolusWidth,
      extended: (this.bolusWidth / 2) + 10,
      insulin: this.bolusWidth,
      basals: 23,
      carbs: this.carbRadius,
      carbsEdited: this.carbRadius,
      carbsEditedTime: this.carbRadius,
      carbsDeleted: this.carbRadius,
      [EVENT_PHYSICAL_ACTIVITY]: this.eventRadius * 2,
      [EVENT_NOTES]: this.eventRadius * 2,
      [SITE_CHANGE]: this.eventRadius * 2,
      [EVENT_HEALTH]: this.eventRadius * 2,
      alarms: this.eventRadius * 2,
    };

    // Function to calculate item width. Rows after the first render labels joined
    // onto a single line, so measure their combined width.
    const getItemWidth = (item, singleLine) => {
      const iconWidth = iconWidths[item.type] ?? 0;
      const labels = singleLine ? [item.labels.join(' ')] : item.labels;
      const maxLabelWidth = _.max(_.map(labels, label => this.doc.widthOfString(label))) || 0;
      return iconWidth + 4 + maxLabelWidth;
    };

    // Chunk items into rows based on available width
    const legendRows = [];
    let currentRow = [];
    let currentRowWidth = 0;

    _.each(this.legendItems, item => {
      const itemWidth = getItemWidth(item, legendRows.length > 0);
      const nextItemWidth = currentRowWidth + (currentRow.length > 0 ? itemGap : 0) + itemWidth;

      if (currentRow.length === 0 || nextItemWidth <= availableWidth) {
        currentRow.push(item);
        currentRowWidth = nextItemWidth;
      } else {
        // Start new row
        legendRows.push(currentRow);
        currentRow = [item];
        currentRowWidth = getItemWidth(item, true);
      }
    });

    // Add the last row if it has items
    if (currentRow.length > 0) {
      legendRows.push(currentRow);
    }

    // Calculate legend height based on content
    let maxLines = 2;
    _.each(legendRows[0], (item) => {
      if (item.labels.length > maxLines) {
        maxLines = item.labels.length;
      }
    });

    const baseHeight = (paddedLineHeight * 2);
    const additionalHeight = maxLines > 2 ? (lineHeight + lineYpadding) * (maxLines - 2) : 0;
    const firstRowHeight = (baseHeight + additionalHeight) + (legendYPadding * 2);
    const subsequentRowHeight = paddedLineHeight;
    const legendHeight = firstRowHeight + (subsequentRowHeight + legendYPadding) * (legendRows.length - 1);
    const legendTop = this.bottomEdge - lineHeight * 2 - legendHeight;

    const rowHeights = _.map(legendRows, (row, rowIndex) => (rowIndex === 0
      ? firstRowHeight
      : subsequentRowHeight));

    // With three or more rows, lift the second row into the first row's bottom padding
    // so the subsequent rows' taller icons don't crowd one another
    const subsequentRowShift = legendRows.length > 2 ? legendYPadding : 0;
    const subsequentRowsTop = legendTop + firstRowHeight - subsequentRowShift;

    const rowVerticalMiddles = _.map(legendRows, (row, rowIndex) => (rowIndex === 0
      ? legendTop + firstRowHeight * 0.5
      : subsequentRowsTop + ((rowIndex - 1) * (subsequentRowHeight + subsequentRowShift)) + (subsequentRowHeight * 0.5)));

    this.doc.lineWidth(1)
      .rect(this.margins.left, legendTop, this.width, legendHeight)
      .stroke('black');

    this.doc.fontSize(this.smallFontSize);

    const labelOptions = { lineBreak: false }; // Prevent line breaks in legend labels from overflowing and forcing a new page

    const renderLabels = (item, cursor, rowIndex) => {
      /* eslint-disable no-param-reassign */
      const { labels } = item;

      // Set up consistent y-positions for legend text based on number of rows
      const singleLineTextYPos = rowVerticalMiddles[rowIndex] - (lineHeight / 2);

      const textYPos = {
        single: [singleLineTextYPos],
        double: [singleLineTextYPos - paddedLineHeight / 2, singleLineTextYPos + paddedLineHeight / 2],
        triple: [
          singleLineTextYPos - paddedLineHeight,
          singleLineTextYPos,
          singleLineTextYPos + paddedLineHeight,
        ],
      };

      cursor += 4; // Small gap between symbol and label
      const labelWidths = [];
      let labelRows = 'single';

      if (labels.length === 2) {
        labelRows = 'double';
      } else if (labels.length === 3) {
        labelRows = 'triple';
      }

      this.doc.fontSize(this.smallFontSize);
      this.setFill('black');

      _.each(labels, (label, index) => {
        const renderFootnoteReference = item.footNoteReference && index === labels.length - 1;
        this.doc.text(label, cursor, textYPos[labelRows][index], { ...labelOptions, continued: renderFootnoteReference });

        if (renderFootnoteReference) {
          this.doc.fontSize(this.smallFontSize - 2);
          this.doc.text(item.footNoteReference, this.doc.x, this.doc.y - 2);
        }

        labelWidths.push(this.doc.widthOfString(label));
      });

      cursor += _.max(labelWidths);
      return cursor;
      /* eslint-enable no-param-reassign */
    };

    // Render the legend items for the current row
    const renderRow = (items, rowIndex) => {
      let cursor = this.margins.left + legendXPadding;
      const rowHeight = rowHeights[rowIndex];
      const rowVerticalMiddle = rowVerticalMiddles[rowIndex];

      _.each(items, item => {
        if (rowIndex > 0) {
          // Render all second row item labels in single line to save vertical space
          item.labels = [item.labels.join(' ')]; // eslint-disable-line no-param-reassign
        }

        switch (item.type) {
          case 'cbg': {
            const traceWidth = 16;
            const vertOffsetAdjustments = [2.25, 1, 0.25, 0, 0, -0.25, -1, -2.25];

            _.each(_.map(range(0, traceWidth, 2), (d) => ([d, d - 7])), (pair) => {
              const [horizOffset, vertOffset] = pair;
              const adjustedVertOffset = vertOffset + vertOffsetAdjustments[horizOffset / 2];
              let fill;

              if (horizOffset < 4) {
                fill = 'high';
              } else if (horizOffset < 12) {
                fill = 'target';
              } else {
                fill = 'low';
              }

              this.doc
                .circle(cursor + horizOffset, rowVerticalMiddle + adjustedVertOffset, this.cbgRadius)
                .fill(this.colors[fill]);
            });

            cursor += traceWidth;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'smbg': {
            this.doc.circle(cursor, rowVerticalMiddle, this.smbgRadius)
              .fill(this.colors.target);

            this.doc.circle(cursor + this.smbgRadius * 2, rowVerticalMiddle - this.smbgRadius * 2, this.smbgRadius)
              .fill(this.colors.high);

            this.doc.circle(cursor + this.smbgRadius * 2, rowVerticalMiddle + this.smbgRadius * 2, this.smbgRadius)
              .fill(this.colors.low);

            cursor += this.smbgRadius * 3;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'bolus': {
            const bolusOpts = {
              bolusWidth: this.bolusWidth,
              extendedLineThickness: this.extendedLineThickness,
              interruptedLineThickness: this.interruptedLineThickness,
              triangleHeight: this.triangleHeight,
            };

            const bolusGap = 2;
            const bolusXScaleWidth = this.isAutomatedBolusDevice ? this.bolusWidth * 2 + bolusGap : this.bolusWidth;

            const normalBolusXScale = scaleLinear()
              .domain([0, bolusXScaleWidth])
              .range([cursor, cursor + bolusXScaleWidth]);

            const legendBolusYScale = scaleLinear()
              .domain([0, 10])
              .range([rowVerticalMiddle + (rowHeight / 4), rowVerticalMiddle - (rowHeight / 4)]);

            const normalPaths = getBolusPaths(
              { normal: 10, normalTime: 0 },
              normalBolusXScale,
              legendBolusYScale,
              bolusOpts
            );

            _.each(normalPaths, (path) => {
              this.renderEventPath(path);
            });

            if (this.isAutomatedBolusDevice) {
              const automatedPaths = getBolusPaths(
                { normal: 7, normalTime: this.bolusWidth + bolusGap, subType: 'automated' },
                normalBolusXScale,
                legendBolusYScale,
                bolusOpts
              );

              _.each(automatedPaths, (path) => {
                this.renderEventPath(path);
              });
            }

            cursor += bolusXScaleWidth;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'override': {
            const bolusGap = 2;
            const bolusXScaleWidth = this.bolusWidth * 2 + bolusGap;

            const rideBolusXScale = scaleLinear()
              .domain([0, bolusXScaleWidth])
              .range([cursor, cursor + bolusXScaleWidth]);

            const legendBolusYScaleForRide = scaleLinear()
              .domain([0, 10])
              .range([rowVerticalMiddle + (rowHeight / 4), rowVerticalMiddle - (rowHeight / 4)]);

            const overridePaths = getBolusPaths(
              {
                type: 'wizard',
                recommended: { net: 8, carb: 8, correction: 0 },
                bolus: { normal: 10, normalTime: 0 },
              },
              rideBolusXScale,
              legendBolusYScaleForRide,
              {
                bolusWidth: this.bolusWidth,
                extendedLineThickness: this.extendedLineThickness,
                interruptedLineThickness: this.interruptedLineThickness,
                triangleHeight: this.triangleHeight,
              }
            );

            _.each(overridePaths, (path) => {
              this.renderEventPath(path);
            });

            const underridePaths = getBolusPaths(
              {
                type: 'wizard',
                recommended: { net: 10, carb: 8, correction: 2 },
                bolus: { normal: 5, normalTime: this.bolusWidth + bolusGap },
              },
              rideBolusXScale,
              legendBolusYScaleForRide,
              {
                bolusWidth: this.bolusWidth,
                extendedLineThickness: this.extendedLineThickness,
                interruptedLineThickness: this.interruptedLineThickness,
                triangleHeight: this.triangleHeight,
              }
            );

            _.each(underridePaths, (path) => {
              this.renderEventPath(path);
            });

            cursor += bolusXScaleWidth;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'interrupted': {
            const bolusXScaleWidth = this.bolusWidth;

            const interruptedBolusXScale = scaleLinear()
              .domain([0, bolusXScaleWidth])
              .range([cursor, cursor + bolusXScaleWidth]);

            const legendBolusYScaleForInterrupted = scaleLinear()
              .domain([0, 10])
              .range([rowVerticalMiddle + (rowHeight / 4), rowVerticalMiddle - (rowHeight / 4)]);

            const interruptedPaths = getBolusPaths(
              {
                normal: 6,
                expectedNormal: 10,
                normalTime: 0,
              },
              interruptedBolusXScale,
              legendBolusYScaleForInterrupted,
              {
                bolusWidth: this.bolusWidth,
                extendedLineThickness: this.extendedLineThickness,
                interruptedLineThickness: this.interruptedLineThickness,
                triangleHeight: this.triangleHeight,
              }
            );

            _.each(interruptedPaths, (path) => {
              this.renderEventPath(path);
            });

            cursor += bolusXScaleWidth;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'extended': {
            const bolusXScaleWidth = this.bolusWidth;
            const extendedDuration = 10;

            const extendedBolusXScale = scaleLinear()
              .domain([0, bolusXScaleWidth])
              .range([cursor, cursor + bolusXScaleWidth]);

            const legendBolusYScaleForExtended = scaleLinear()
              .domain([0, 10])
              .range([rowVerticalMiddle + (rowHeight / 4), rowVerticalMiddle - (rowHeight / 4)]);

            const extendedPaths = getBolusPaths(
              {
                normal: 5,
                extended: 5,
                duration: extendedDuration,
                normalTime: 0,
              },
              extendedBolusXScale,
              legendBolusYScaleForExtended,
              {
                bolusWidth: this.bolusWidth,
                extendedLineThickness: this.extendedLineThickness,
                interruptedLineThickness: this.interruptedLineThickness,
                triangleHeight: this.triangleHeight,
              }
            );

            _.each(extendedPaths, (path) => {
              this.renderEventPath(path);
            });

            cursor += extendedDuration;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'insulin': {
            const bolusOpts = {
              bolusWidth: this.bolusWidth,
              extendedLineThickness: this.extendedLineThickness,
              interruptedLineThickness: this.interruptedLineThickness,
              triangleHeight: this.triangleHeight,
            };

            const bolusXScaleWidth = this.bolusWidth;

            const normalBolusXScale = scaleLinear()
              .domain([0, bolusXScaleWidth])
              .range([cursor, cursor + bolusXScaleWidth]);

            const legendBolusYScale = scaleLinear()
              .domain([0, 10])
              .range([rowVerticalMiddle + (rowHeight / 4), rowVerticalMiddle - (rowHeight / 4)]);

            const normalPaths = getBolusPaths(
              { dose: { total: 10 }, normalTime: 0, type: 'insulin' },
              normalBolusXScale,
              legendBolusYScale,
              bolusOpts
            );

            _.each(normalPaths, (path) => {
              this.renderEventPath(path);
            });

            cursor += bolusXScaleWidth;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'carbs': {
            let carbsCircleY = rowVerticalMiddle;

            if (this.hasCarbExchanges) {
              carbsCircleY -= (paddedLineHeight / 2 + 1);
            }

            this.renderCarbCircle(cursor, carbsCircleY, '25');

            if (this.hasCarbExchanges) {
              const exchangesCircleY = carbsCircleY + paddedLineHeight;
              this.renderCarbCircle(cursor, exchangesCircleY, '2', { fillColor: this.colors.carbExchanges });
            }

            cursor += this.carbRadius;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'carbsEdited': {
            this.renderCarbObround(cursor, rowVerticalMiddle, '60', '85');

            cursor += this.carbRadius;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'carbsEditedTime': {
            this.renderCarbCircle(cursor, rowVerticalMiddle, '25', { dashed: true });

            cursor += this.carbRadius;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'carbsDeleted': {
            this.renderCarbObround(cursor, rowVerticalMiddle, '20', '0', { fillColor: this.colors.carbsDeleted });

            cursor += this.carbRadius;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'basals': {
            const legendBasalXScale = scaleLinear()
              .domain([0, 10])
              .range([cursor, cursor + 50]);

            const legendBasalYScale = scaleLinear()
              .domain([0, 2.5])
              .range([rowVerticalMiddle + (rowHeight / 4), rowVerticalMiddle - (rowHeight / 3)]);

            const basalData = this.isAutomatedBasalDevice ? {
              basal: [
                { subType: 'scheduled', rate: 0, duration: 0, normalTime: 0 },
                { subType: 'automated', rate: 1, duration: 2, normalTime: 0 },
                { subType: 'scheduled', rate: 1, duration: 2, normalTime: 2.25 },
              ],
              basalSequences: [
                [{ subType: 'scheduled', rate: 0, duration: 0, normalTime: 0 }],
                [{ subType: 'automated', rate: 1, duration: 2, normalTime: 0 }],
                [{ subType: 'scheduled', rate: 1, duration: 2, normalTime: 2.25 }],
              ],
            } : {
              basal: [
                { subType: 'scheduled', rate: 2, duration: 2, normalTime: 0 },
                { subType: 'temp', rate: 1.5, duration: 2, normalTime: 2, suppressed: { rate: 2 } },
              ],
              basalSequences: [
                [{ subType: 'scheduled', rate: 2, duration: 2, normalTime: 0 }],
                [{ subType: 'temp', rate: 1.5, duration: 2, normalTime: 2, suppressed: { rate: 2 } }],
              ],
            };

            this.renderBasalPaths({
              basalScale: legendBasalYScale,
              data: basalData,
              xScale: legendBasalXScale,
            });

            cursor += 22;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case EVENT_PHYSICAL_ACTIVITY: {
            this.doc.image(eventImages[EVENT_PHYSICAL_ACTIVITY], cursor, rowVerticalMiddle - this.eventRadius, {
              width: this.eventRadius * 2,
            });

            cursor += this.eventRadius * 2;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case EVENT_NOTES: {
            this.doc.image(eventImages[EVENT_NOTES], cursor, rowVerticalMiddle - this.eventRadius, {
              width: this.eventRadius * 2,
            });

            cursor += this.eventRadius * 2;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case SITE_CHANGE: {
            this.doc.image(item.image, cursor, rowVerticalMiddle - this.eventRadius, {
              width: this.eventRadius * 2,
            });

            cursor += this.eventRadius * 2;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case EVENT_HEALTH: {
            this.doc.image(eventImages[EVENT_HEALTH], cursor, rowVerticalMiddle - this.eventRadius, {
              width: this.eventRadius * 2,
            });

            cursor += this.eventRadius * 2;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }

          case 'alarms': {
            this.doc.image(eventImages[ALARM], cursor, rowVerticalMiddle - this.eventRadius, {
              width: this.eventRadius * 2,
            });

            cursor += this.eventRadius * 2;
            cursor = renderLabels(item, cursor, rowIndex);
            break;
          }
          default:
            break;
        }

        // Add fixed gap between items
        cursor += itemGap;
      });
    };

    _.each(legendRows, renderRow);

    return this;
  }
}

export default DailyPrintView;
