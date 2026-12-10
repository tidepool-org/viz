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

import _ from 'lodash';
import moment from 'moment';

import DailyPrintView from '../../../src/modules/print/DailyPrintView';
import PrintView from '../../../src/modules/print/PrintView';
import * as patients from '../../../data/patient/profiles';
import { dailyData as data } from '../../../data/print/fixtures';

import {
  DEFAULT_FONT_SIZE,
  FOOTER_FONT_SIZE,
  HEADER_FONT_SIZE,
  LARGE_FONT_SIZE,
  SMALL_FONT_SIZE,
  EXTRA_SMALL_FONT_SIZE,
} from '../../../src/modules/print/utils/constants';

import { getBasalPathGroups } from '../../../src/utils/basal';
import { formatDecimalNumber, formatBgValue } from '../../../src/utils/format';

import Doc from '../../helpers/pdfDoc';
import { MS_IN_HOUR, MS_IN_MIN, MMOLL_UNITS, DEFAULT_BG_BOUNDS, ADA_OLDER_HIGH_RISK_BG_BOUNDS, EVENT_NOTES, SITE_CHANGE, SITE_CHANGE_CANNULA, SITE_CHANGE_RESERVOIR, SITE_CHANGE_TUBING } from '../../../src/utils/constants';

describe('DailyPrintView', () => {
  let Renderer;
  const sampleDate = '2017-01-02';

  const DPI = 72;
  const MARGIN = DPI / 2;

  let doc;

  const opts = {
    chartsPerPage: 3,
    debug: false,
    dpi: DPI,
    defaultFontSize: DEFAULT_FONT_SIZE,
    footerFontSize: FOOTER_FONT_SIZE,
    headerFontSize: HEADER_FONT_SIZE,
    largeFontSize: LARGE_FONT_SIZE,
    smallFontSize: SMALL_FONT_SIZE,
    extraSmallFontSize: EXTRA_SMALL_FONT_SIZE,
    height: 11 * DPI - (2 * MARGIN),
    margins: {
      left: MARGIN,
      top: MARGIN,
      right: MARGIN,
      bottom: MARGIN,
    },
    patient: patients.standard,
    summaryHeaderFontSize: 10,
    summaryWidthAsPercentage: 0.18,
    width: 8.5 * DPI - (2 * MARGIN),
    title: 'Daily View',
  };

  const mmollBgPrefs = {
    bgBounds: DEFAULT_BG_BOUNDS[MMOLL_UNITS],
    bgClasses: {
      'very-low': { boundary: DEFAULT_BG_BOUNDS[MMOLL_UNITS].veryLowThreshold },
      low: { boundary: DEFAULT_BG_BOUNDS[MMOLL_UNITS].targetLowerBound },
      target: { boundary: DEFAULT_BG_BOUNDS[MMOLL_UNITS].targetUpperBound },
      high: { boundary: DEFAULT_BG_BOUNDS[MMOLL_UNITS].veryHighThreshold },
    },
    bgUnits: MMOLL_UNITS,
  };

  beforeEach(() => {
    doc = new Doc({ margin: MARGIN });
    Renderer = new DailyPrintView(doc, data, opts);
  });

  describe('class constructor', () => {
    it('should instantiate without errors', () => {
      expect(Renderer).to.be.an('object');
    });

    it('should extend the `PrintView` class', () => {
      expect(Renderer instanceof PrintView).to.be.true;
    });

    it('should set it\'s own required initial instance properties', () => {
      const requiredProps = [
        { prop: 'font', type: 'string' },
        { prop: 'boldFont', type: 'string' },
        { prop: 'bgAxisFontSize', type: 'number' },
        { prop: 'carbsFontSize', type: 'number' },
        { prop: 'summaryHeaderFontSize', type: 'number' },
        { prop: 'chartsPerPage', type: 'number', value: opts.chartsPerPage },
        { prop: 'numDays', type: 'number', value: data.data.current.endpoints.activeDays },
        { prop: 'bolusWidth', type: 'number' },
        { prop: 'bolusRange', type: 'array' },
        { prop: 'bgRange', type: 'array' },
        { prop: 'basalRange', type: 'array' },
        { prop: 'carbRadius', type: 'number' },
        { prop: 'cbgRadius', type: 'number' },
        { prop: 'markerRadius', type: 'number' },
        { prop: 'extendedLineThickness', type: 'number' },
        { prop: 'interruptedLineThickness', type: 'number' },
        { prop: 'smbgRadius', type: 'number' },
        { prop: 'triangleHeight', type: 'number' },
        { prop: 'initialTotalPages', type: 'number', value: 0 },
        { prop: 'initialChartsPlaced', type: 'number', value: 0 },
        { prop: 'initialChartIndex', type: 'number', value: 0 },
        { prop: 'colors', type: 'object' },
        { prop: 'gapBtwnSummaryAndChartAsPercentage', type: 'number' },
        { prop: 'rightEdge', type: 'number', value: Renderer.margins.left + Renderer.width },
        { prop: 'bottomEdge', type: 'number', value: Renderer.margins.top + Renderer.height },
        { prop: 'patientInfoBox', type: 'object', value: { height: 0 } },
        { prop: 'summaryArea', type: 'object', value: {
          rightEdge: opts.margins.left + opts.summaryWidthAsPercentage * Renderer.width,
          width: (opts.margins.left + opts.summaryWidthAsPercentage * Renderer.width)
                 - Renderer.margins.left,
        } },
        { prop: 'chartArea', type: 'object' },
        { prop: 'isAutomatedBasalDevice', type: 'boolean' },
        { prop: 'isAutomatedBolusDevice', type: 'boolean' },
        { prop: 'hasCarbExchanges', type: 'boolean' },
        { prop: 'basalGroupLabels', type: 'object' },
        { prop: 'pumpSettingsOverrideLabels', type: 'object' },
        { prop: 'legendItems', type: 'array' },
        { prop: 'initialChartArea', type: 'object', value: {
          bottomEdge: opts.margins.top + opts.height,
          leftEdge: opts.margins.left +
          (opts.summaryWidthAsPercentage + Renderer.gapBtwnSummaryAndChartAsPercentage) *
          Renderer.width,
          topEdge: opts.margins.top,
          width: Renderer.rightEdge - (opts.margins.left +
          (opts.summaryWidthAsPercentage + Renderer.gapBtwnSummaryAndChartAsPercentage) *
          Renderer.width),
        } },
      ];

      _.each(requiredProps, item => {
        expect(Renderer[item.prop]).to.be.a(item.type);
        item.hasOwnProperty('value') && expect(Renderer[item.prop]).to.eql(item.value);
      });

      _.each(_.keys(data.dataByDate), date => {
        expect(Renderer.initialChartsByDate[date]).to.eql(data.dataByDate[date]);
      });
    });

    it('should kick off the dynamic calculation of chart area based on header and footer', () => {
      expect(Renderer.chartArea.bottomEdge).to.not.eql(Renderer.initialChartArea.bottomEdge);
      expect(Renderer.chartArea.topEdge).to.not.eql(Renderer.initialChartArea.topEdge);

      expect(Renderer.chartMinimums).to.be.an('object');
    });

    it('should assign the newPage function as a callback to the doc\'s pageAdded event', () => {
      sinon.assert.calledWith(Renderer.doc.on, 'pageAdded', Renderer.newPage);
    });

    it('should calculate heights in preparation for rendering', () => {
      expect(Renderer.chartsByDate[sampleDate].bolusDetailsHeight).to.be.a('number');
      expect(Renderer.chartsByDate[sampleDate].bolusDetailsHeight > 0).to.be.true;

      expect(Renderer.chartsByDate[sampleDate].chartHeight).to.be.a('number');
      expect(Renderer.chartsByDate[sampleDate].chartHeight > 0).to.be.true;
    });

    it('should place charts in preparation for rendering', () => {
      expect(Renderer.chartsPlaced).to.be.a('number');
      expect(Renderer.chartsPlaced > 0).to.be.true;

      sinon.assert.callCount(Renderer.doc.addPage, 2);
    });

    it('should make chart scales in preparation for rendering', () => {
      expect(Renderer.chartsByDate[sampleDate].bgScale).to.be.a('function');
      expect(Renderer.chartsByDate[sampleDate].bolusScale).to.be.a('function');
      expect(Renderer.chartsByDate[sampleDate].basalScale).to.be.a('function');
      expect(Renderer.chartsByDate[sampleDate].xScale).to.be.a('function');
    });
  });

  describe('getLegendItems', () => {
    beforeEach(() => {
      // Reset any state that might affect legend items
      Renderer.hasAlarms = false;
      Renderer.hasCarbExchanges = false;
      Renderer.isAutomatedBolusDevice = false;
    });

    it('should return basic legend items for standard pump data', () => {
      const legendItems = Renderer.getLegendItems();

      expect(legendItems).to.be.an('array');
      expect(legendItems.length).to.be.greaterThan(0);

      // Should include basic items
      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('cbg');
      expect(itemIds).to.include('smbg');
      expect(itemIds).to.include('bolus');
      expect(itemIds).to.include('basals');
      expect(itemIds).to.include('carbs');
    });

    it('should include carb exchanges when present in dataset', () => {
      Renderer.hasCarbExchanges = true;
      const legendItems = Renderer.getLegendItems();

      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('carbs');

      const carbItem = _.find(legendItems, item => item.type === 'carbs');
      expect(carbItem.labels).to.deep.equal(['Carbs (g)', 'Carb exch.']);
    });

    it('should not include carb exchanges when not present in dataset', () => {
      Renderer.hasCarbExchanges = false;
      const legendItems = Renderer.getLegendItems();

      const carbItem = _.find(legendItems, item => item.type === 'carbs');
      if (carbItem) {
        expect(carbItem.labels).to.deep.equal(['Carbs (g)']);
      }
    });

    it('should include automated bolus items when device supports automated boluses', () => {
      Renderer.isAutomatedBolusDevice = true;
      const legendItems = Renderer.getLegendItems();

      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('bolus');

      const automatedBolusItem = _.find(legendItems, item => item.type === 'bolus');
      expect(automatedBolusItem.labels).to.deep.equal(['Bolus', 'manual &', 'automated']);
    });

    it('should include alarm items when alarms are present', () => {
      Renderer.hasAlarms = true;
      const legendItems = Renderer.getLegendItems();

      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('alarms');

      const alarmItem = _.find(legendItems, item => item.type === 'alarms');
      expect(alarmItem.labels).to.deep.equal(['Pump', 'Alarm']);
    });

    it('should include pump settings override items', () => {
      const legendItems = Renderer.getLegendItems();

      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('override');

      const overrideItem = _.find(legendItems, item => item.type === 'override');
      expect(overrideItem.labels).to.deep.equal(['Override', 'up & down']);
    });

    it('should include interrupted bolus items', () => {
      const legendItems = Renderer.getLegendItems();

      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('interrupted');

      const interruptedItem = _.find(legendItems, item => item.type === 'interrupted');
      expect(interruptedItem.labels).to.deep.equal(['Interrupted']);
    });

    it('should include extended bolus items', () => {
      const legendItems = Renderer.getLegendItems();

      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('extended');

      const extendedItem = _.find(legendItems, item => item.type === 'extended');
      expect(extendedItem.labels).to.deep.equal(['Combo /', 'Extended']);
    });

    it('should include automated basal items when device supports automated basals', () => {
      Renderer.isAutomatedBasalDevice = true;
      const legendItems = Renderer.getLegendItems();

      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('basals');

      const automatedBasalItem = _.find(legendItems, item => item.type === 'basals');
      expect(automatedBasalItem.labels).to.deep.equal(['Basals', 'automated &', 'manual']);
    });

    it('should include carbsEdited legend item when food has carbsEdited tag and carbs > 0', () => {
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            food: [
              {
                nutrition: { carbohydrate: { net: 85 } },
                tags: { carbsEdited: true },
              },
            ],
          },
        },
      };

      const legendItems = Renderer.getLegendItems();
      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('carbsEdited');

      const editedItem = _.find(legendItems, item => item.type === 'carbsEdited');
      expect(editedItem.labels).to.deep.equal(['Carbs', 'edited']);
    });

    it('should include carbsEditedTime legend item when food has entryTimeDiffers tag but no carbsEdited', () => {
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            food: [
              {
                nutrition: { carbohydrate: { net: 45 } },
                tags: { entryTimeDiffers: true },
              },
            ],
          },
        },
      };

      const legendItems = Renderer.getLegendItems();
      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('carbsEditedTime');

      const timeItem = _.find(legendItems, item => item.type === 'carbsEditedTime');
      expect(timeItem.labels).to.deep.equal(['Carbs, time', 'differs']);
    });

    it('should not include carbsEditedTime legend item when food has both entryTimeDiffers and carbsEdited', () => {
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            food: [
              {
                nutrition: { carbohydrate: { net: 45 } },
                tags: { entryTimeDiffers: true, carbsEdited: true },
              },
            ],
          },
        },
      };

      const legendItems = Renderer.getLegendItems();
      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).not.to.include('carbsEditedTime');
    });

    it('should include carbsDeleted legend item when food has carbsEdited tag and no carbs', () => {
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            food: [
              {
                nutrition: { carbohydrate: { net: 0 } },
                tags: { carbsEdited: true },
              },
            ],
          },
        },
      };

      const legendItems = Renderer.getLegendItems();
      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include('carbsDeleted');

      const deletedItem = _.find(legendItems, item => item.type === 'carbsDeleted');
      expect(deletedItem.labels).to.deep.equal(['Carbs', 'deleted']);
    });

    context('override legend show logic for dosing decision boluses', () => {
      function getLegendItemsWithBoluses(boluses) {
        const bolusData = _.assign({}, data, {
          data: {
            current: {
              ...data.data.current,
              aggregationsByDate: {
                statsByDate: {},
                dataByDate: {
                  '2017-01-02': {
                    ...data.data.current.aggregationsByDate.dataByDate['2017-01-02'],
                    bolus: boluses,
                  },
                },
              },
            },
          },
        });
        return new DailyPrintView(new Doc({ margin: MARGIN }), bolusData, opts).getLegendItems();
      }

      it('should not include override legend when no bolus is an override or underride', () => {
        const legendItems = getLegendItemsWithBoluses([
          {
            type: 'wizard',
            normalTime: 1483313400000,
            threeHrBin: 21,
            recommended: { net: 5, carb: 5, correction: 0 },
            bolus: { type: 'bolus', normal: 5, normalTime: 1483313400000 },
          },
        ]);
        expect(_.map(legendItems, item => item.type)).to.not.include('override');
      });

      it('should not include override legend for simple boluses without dosing decisions', () => {
        const legendItems = getLegendItemsWithBoluses([
          { type: 'bolus', normal: 2.5, normalTime: 1483313400000, threeHrBin: 21 },
          { type: 'bolus', normal: 1.0, normalTime: 1483317000000, threeHrBin: 24 },
        ]);
        expect(_.map(legendItems, item => item.type)).to.not.include('override');
      });

      it('should include override legend when a bolus is an override (programmed > recommended)', () => {
        const legendItems = getLegendItemsWithBoluses([
          {
            type: 'wizard',
            carbInput: 20,
            normalTime: 1483313400000,
            threeHrBin: 21,
            recommended: { net: 0.5, carb: 2, correction: -1.5 },
            bolus: { type: 'bolus', normal: 2, normalTime: 1483313400000 },
          },
        ]);
        expect(_.map(legendItems, item => item.type)).to.include('override');
      });

      it('should include override legend when a bolus is an underride (programmed < recommended)', () => {
        const legendItems = getLegendItemsWithBoluses([
          {
            type: 'wizard',
            carbInput: 80,
            normalTime: 1483313400000,
            threeHrBin: 21,
            recommended: { net: 10, carb: 8, correction: 2 },
            bolus: { type: 'bolus', normal: 8, normalTime: 1483313400000 },
          },
        ]);
        expect(_.map(legendItems, item => item.type)).to.include('override');
      });

      it('should include override legend when a dosingDecision bolus is an override (programmed > recommended)', () => {
        const legendItems = getLegendItemsWithBoluses([
          {
            type: 'bolus',
            normal: 3,
            normalTime: 1483313400000,
            threeHrBin: 21,
            dosingDecision: { recommendedBolus: { amount: 0.5 } },
          },
        ]);
        expect(_.map(legendItems, item => item.type)).to.include('override');
      });

      it('should include override legend when a dosingDecision bolus is an underride (programmed < recommended)', () => {
        const legendItems = getLegendItemsWithBoluses([
          {
            type: 'bolus',
            normal: 2,
            normalTime: 1483313400000,
            threeHrBin: 21,
            dosingDecision: { recommendedBolus: { amount: 5 } },
          },
        ]);
        expect(_.map(legendItems, item => item.type)).to.include('override');
      });
    });

    it('should include the site change legend item when site changes are present', () => {
      Renderer.siteChangeSource = SITE_CHANGE_CANNULA;
      Renderer.manufacturer = 'tandem';
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            deviceEvent: [
              { subType: 'prime', primeTarget: 'cannula', normalTime: 50, source: 'Tandem', tags: {} },
            ],
          },
        },
      };

      const legendItems = Renderer.getLegendItems();
      const itemIds = _.map(legendItems, item => item.type);
      expect(itemIds).to.include(SITE_CHANGE);

      const siteChangeItem = _.find(legendItems, item => item.type === SITE_CHANGE);
      expect(siteChangeItem.labels).to.deep.equal(['Cannula', 'Fill']);
      expect(siteChangeItem.image).to.equal('images/sitechange-cannula.png');
    });

    it('should label a twiist reservoir change with the pump\'s cassette change name', () => {
      Renderer.siteChangeSource = SITE_CHANGE_RESERVOIR;
      Renderer.manufacturer = 'twiist';
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            deviceEvent: [
              { subType: 'reservoirChange', normalTime: 50, source: 'twiist', tags: {} },
            ],
          },
        },
      };

      const siteChangeItems = _.filter(Renderer.getLegendItems(), { type: SITE_CHANGE });
      expect(siteChangeItems).to.have.lengthOf(1);
      expect(siteChangeItems[0].labels).to.deep.equal(['Cassette', 'Change']);
      expect(siteChangeItems[0].image).to.equal('images/sitechange-twiist-cassette.png');
    });

    it('should label a CareLink cannula prime with the Medtronic site change name', () => {
      Renderer.siteChangeSource = SITE_CHANGE_CANNULA;
      Renderer.manufacturer = 'medtronic';
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            deviceEvent: [
              { subType: 'prime', primeTarget: 'cannula', normalTime: 50, source: 'carelink', tags: {} },
            ],
          },
        },
      };

      const siteChangeItem = _.find(Renderer.getLegendItems(), { type: SITE_CHANGE });
      expect(siteChangeItem.labels).to.deep.equal(['Cannula', 'Prime']);
    });

    it('should list one site change item for the same device across several days', () => {
      Renderer.siteChangeSource = SITE_CHANGE_TUBING;
      Renderer.manufacturer = 'tandem';
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            deviceEvent: [
              { subType: 'prime', primeTarget: 'tubing', normalTime: 50, source: 'Tandem', tags: {} },
            ],
          },
          '2017-01-03': {
            deviceEvent: [
              { subType: 'prime', primeTarget: 'tubing', normalTime: 50, source: 'Tandem', tags: {} },
            ],
          },
        },
      };

      expect(_.filter(Renderer.getLegendItems(), { type: SITE_CHANGE })).to.have.lengthOf(1);
    });

    it('should place the site change items after the note item and before the pump alarm item', () => {
      Renderer.hasAlarms = true;
      Renderer.siteChangeSource = SITE_CHANGE_TUBING;
      Renderer.manufacturer = 'tandem';
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            deviceEvent: [
              { subType: 'prime', primeTarget: 'tubing', normalTime: 50, source: 'Tandem', tags: {} },
              { subType: 'prime', primeTarget: 'tubing', normalTime: 10 * MS_IN_MIN, source: 'Tidepool Loop', tags: {} },
            ],
            reportedState: [
              { normalTime: 50, tags: { event: EVENT_NOTES } },
            ],
          },
        },
      };

      const itemTypes = _.map(Renderer.getLegendItems(), 'type');
      expect(_.takeRight(itemTypes, 4)).to.deep.equal([EVENT_NOTES, SITE_CHANGE, SITE_CHANGE, 'alarms']);
    });

    it('should not include the site change legend item when no site changes are present', () => {
      Renderer.siteChangeSource = SITE_CHANGE_CANNULA;
      Renderer.manufacturer = 'tandem';
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            deviceEvent: [
              { subType: 'calibration', normalTime: 50, tags: {} },
            ],
          },
        },
      };

      expect(_.map(Renderer.getLegendItems(), item => item.type)).to.not.include(SITE_CHANGE);
    });

    it('should list one site change item per distinct device icon and label', () => {
      Renderer.siteChangeSource = SITE_CHANGE_TUBING;
      Renderer.manufacturer = 'tandem';
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            deviceEvent: [
              { subType: 'prime', primeTarget: 'tubing', normalTime: 0, source: 'Tandem', tags: {} },
              { subType: 'prime', primeTarget: 'tubing', normalTime: 5 * MS_IN_MIN, source: 'Medtronic', tags: {} },
              { subType: 'prime', primeTarget: 'tubing', normalTime: 10 * MS_IN_MIN, source: 'Tidepool Loop', tags: {} },
              { subType: 'prime', primeTarget: 'cannula', normalTime: 10 * MS_IN_MIN, source: 'Tidepool Loop', tags: {} },
            ],
          },
        },
      };

      const siteChangeItems = _.filter(Renderer.getLegendItems(), { type: SITE_CHANGE });
      expect(_.map(siteChangeItems, item => [item.image, item.labels])).to.deep.equal([
        ['images/sitechange-tubing.png', ['Tubing', 'Fill']],
        ['images/sitechange-tubing.png', ['Prime']],
        ['images/sitechange-loop-tubing.png', ['Tubing', 'Fill']],
      ]);
    });

    it('should list one site change icon for sources within the same 5-minute window', () => {
      Renderer.siteChangeSource = SITE_CHANGE_TUBING;
      Renderer.manufacturer = 'tandem';
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            deviceEvent: [
              { subType: 'prime', primeTarget: 'tubing', normalTime: 0, source: 'Tandem', tags: {} },
              { subType: 'prime', primeTarget: 'tubing', normalTime: 2 * MS_IN_MIN, source: 'Tidepool Loop', tags: {} },
            ],
          },
        },
      };

      const siteChangeItems = _.filter(Renderer.getLegendItems(), { type: SITE_CHANGE });
      expect(_.map(siteChangeItems, item => [item.image, item.labels])).to.deep.equal([
        ['images/sitechange-tubing.png', ['Tubing', 'Fill']],
      ]);
    });

    it('should label the site change legend item from the constructor', () => {
      // Guards the constructor ordering: legendItems must be built after siteChangeSource
      // is set. Otherwise the site change item is missing from the printed legend.
      const siteChangeData = _.cloneDeep(data);
      const [date] = _.keys(siteChangeData.data.current.aggregationsByDate.dataByDate);
      siteChangeData.data.current.aggregationsByDate.dataByDate[date].deviceEvent = [
        { subType: 'reservoirChange', normalTime: 50, source: 'Insulet', tags: {} },
      ];

      const item = _.find(new DailyPrintView(doc, siteChangeData, opts).legendItems, { type: SITE_CHANGE });
      expect(item.labels).to.deep.equal(['Pod', 'Change']);
    });
  });

  describe('calculateChartMinimums', () => {
    it('should calculate the minimum area available to the charts', () => {
      Renderer.calculateChartMinimums(Renderer.initialChartArea);
      const legendHeight = Renderer.doc.fontSize(9).currentLineHeight() * 5;
      const { topEdge, bottomEdge } = Renderer.initialChartArea;
      const totalHeight = bottomEdge - legendHeight - topEdge;

      expect(Renderer.chartMinimums.total).to.equal(totalHeight / 3.25);
    });
  });

  describe('calculateDateChartHeight', () => {
    it('should be a function', () => {
      expect(Renderer.calculateDateChartHeight).to.be.a('function');
    });

    // Functionality already confirmed in constructor tests
  });

  describe('makeScales', () => {
    it('should be a function', () => {
      expect(Renderer.makeScales).to.be.a('function');
    });

    it('should set the bgScaleYLimit to a minimum of the BG target upper bound', () => {
      Renderer.bgRange[1] = 100;
      Renderer.makeScales(Renderer.chartsByDate[sampleDate]);

      expect(Renderer.bgScaleYLimit).to.equal(180);
    });

    it('should set the bgScaleYLimit to a maximum of the BG clamp threshold', () => {
      Renderer.bgRange[1] = 800;
      Renderer.makeScales(Renderer.chartsByDate[sampleDate]);

      expect(Renderer.bgScaleYLimit).to.equal(600);
    });

    // Remaining functionality already confirmed in constructor tests
  });

  describe('newPage', () => {
    let newPageSpy;

    beforeEach(() => {
      newPageSpy = sinon.spy(PrintView.prototype, 'newPage');
    });

    afterEach(() => {
      newPageSpy.restore();
    });

    it('should call the newPage method of the parent class with a date range string', () => {
      Renderer.newPage();
      sinon.assert.calledWith(
        PrintView.prototype.newPage,
        'Date range: Dec 28, 2016 - Jan 2, 2017'
      );
    });

    it('should render a legend', () => {
      sinon.stub(Renderer, 'renderLegend');

      Renderer.newPage();
      sinon.assert.called(Renderer.renderLegend);
    });
  });

  describe('placeChartsOnPage', () => {
    it('should be a function', () => {
      expect(Renderer.placeChartsOnPage).to.be.a('function');
    });

    // Functionality already confirmed in constructor tests
  });

  describe('renderEventPath', () => {
    it('should render an svg path', () => {
      const path = {
        d: 'path',
      };

      const programmedPath = {
        d: 'programmedPath',
        type: 'programmed',
      };

      const automatedPath = {
        d: 'automatedPath',
        type: 'programmed',
        subType: 'automated',
      };

      Renderer.renderEventPath(path);
      sinon.assert.calledWith(Renderer.doc.path, path.d);
      sinon.assert.calledOnce(Renderer.doc.path);
      sinon.assert.calledOnce(Renderer.doc.fill);

      Renderer.doc.path.resetHistory();
      Renderer.doc.fill.resetHistory();

      Renderer.renderEventPath(programmedPath);
      sinon.assert.calledWith(Renderer.doc.path, programmedPath.d);
      sinon.assert.calledOnce(Renderer.doc.path);
      sinon.assert.calledOnce(Renderer.doc.lineWidth);
      sinon.assert.calledOnce(Renderer.doc.dash);
      sinon.assert.calledOnce(Renderer.doc.stroke);

      Renderer.doc.path.resetHistory();
      Renderer.doc.lineWidth.resetHistory();
      Renderer.doc.dash.resetHistory();
      Renderer.doc.stroke.resetHistory();

      Renderer.renderEventPath(automatedPath);
      sinon.assert.calledWith(Renderer.doc.path, automatedPath.d);
      sinon.assert.calledOnce(Renderer.doc.path);
      sinon.assert.calledOnce(Renderer.doc.lineWidth);
      sinon.assert.calledOnce(Renderer.doc.stroke);
    });
  });

  describe('render', () => {
    it('should call all the appropriate render methods for each page and chart', () => {
      sinon.stub(Renderer, 'renderSummary').returns(Renderer);
      sinon.stub(Renderer, 'renderXAxes').returns(Renderer);
      sinon.stub(Renderer, 'renderYAxes').returns(Renderer);
      sinon.stub(Renderer, 'renderDeviceEvents').returns(Renderer);
      sinon.stub(Renderer, 'renderCbgs').returns(Renderer);
      sinon.stub(Renderer, 'renderSmbgs').returns(Renderer);
      sinon.stub(Renderer, 'renderInsulinEvents').returns(Renderer);
      sinon.stub(Renderer, 'renderFoodCarbs').returns(Renderer);
      sinon.stub(Renderer, 'renderBolusDetails').returns(Renderer);
      sinon.stub(Renderer, 'renderBasalPaths').returns(Renderer);
      sinon.stub(Renderer, 'renderBasalRates').returns(Renderer);
      sinon.stub(Renderer, 'renderPumpSettingsOverrides').returns(Renderer);
      sinon.stub(Renderer, 'renderChartDivider').returns(Renderer);
      sinon.stub(Renderer, 'goToPage');

      const numCharts = _.keys(Renderer.chartsByDate).length;

      Renderer.render();

      sinon.assert.callCount(Renderer.goToPage, numCharts);

      sinon.assert.callCount(Renderer.renderSummary, numCharts);
      sinon.assert.callCount(Renderer.renderXAxes, numCharts);
      sinon.assert.callCount(Renderer.renderYAxes, numCharts);
      sinon.assert.callCount(Renderer.renderDeviceEvents, numCharts);
      sinon.assert.callCount(Renderer.renderCbgs, numCharts);
      sinon.assert.callCount(Renderer.renderSmbgs, numCharts);
      sinon.assert.callCount(Renderer.renderInsulinEvents, numCharts);
      sinon.assert.callCount(Renderer.renderFoodCarbs, numCharts);
      sinon.assert.callCount(Renderer.renderBolusDetails, numCharts);
      sinon.assert.callCount(Renderer.renderBasalPaths, numCharts);
      sinon.assert.callCount(Renderer.renderBasalRates, numCharts);
      sinon.assert.callCount(Renderer.renderPumpSettingsOverrides, numCharts);
      sinon.assert.callCount(Renderer.renderChartDivider, numCharts);
    });
  });

  describe('renderSummary', () => {
    let args;

    const setArgs = (renderer) => ({
      date: sampleDate,
      data: renderer.chartsByDate[sampleDate].data,
      topEdge: 100,
    });

    beforeEach(() => {
      args = setArgs(Renderer);
      Renderer.aggregationsByDate.statsByDate[sampleDate] = {
        averageGlucose: {
          averageGlucose: 120,
        },
        carbs: {
          carbs: {
            grams: 10.2,
            exchanges: 2.45,
          },
        },
        timeInRange: {
          durations: {
            target: MS_IN_HOUR * 3,
            veryLow: MS_IN_HOUR,
            total: MS_IN_HOUR * 4,
          },
        },
        totalInsulin: {
          basal: 10,
          bolus: 20,
        },
        timeInAuto: {
          manual: MS_IN_HOUR * 3,
          automated: MS_IN_HOUR * 7,
        },
      };
      Renderer.renderSummary(args);
    });

    afterEach(() => {
      Renderer.doc.text.resetHistory();
    });

    it('should render a formatted date', () => {
      const formattedDate = moment(sampleDate, 'YYYY-MM-DD').format('ddd, MMM D, YYYY');

      sinon.assert.calledWith(Renderer.doc.text, formattedDate);
    });

    it('should render the time in target and time below veryLowThreshold', () => {
      const { targetUpperBound, targetLowerBound, veryLowThreshold } = Renderer.bgBounds;

      sinon.assert.calledWith(Renderer.doc.text, 'Time in Target');
      sinon.assert.calledWith(Renderer.doc.text, `${targetLowerBound} - ${targetUpperBound}`);
      sinon.assert.calledWith(Renderer.doc.text, '75%');
      sinon.assert.calledWith(Renderer.doc.text, `Below ${veryLowThreshold}`);
      sinon.assert.calledWith(Renderer.doc.text, '25%');
    });

    it('should render `<1%` for a time below veryLowThreshold that is above 0% and below 1%', () => {
      Renderer.aggregationsByDate.statsByDate[sampleDate].timeInRange = {
        durations: {
          target: MS_IN_HOUR * 23.9,
          veryLow: MS_IN_HOUR * 0.1, // 0.42%
          total: MS_IN_HOUR * 24,
        },
      };

      Renderer.doc.text.resetHistory();
      Renderer.renderSummary(args);

      sinon.assert.calledWith(Renderer.doc.text, `Below ${Renderer.bgBounds.veryLowThreshold}`);
      sinon.assert.calledWith(Renderer.doc.text, '<1%');
      sinon.assert.neverCalledWith(Renderer.doc.text, '0%');
    });

    it('should render the basal to bolus ratio for non-automated-basal devices', () => {
      sinon.assert.calledWith(Renderer.doc.text, 'Basal:Bolus Ratio');

      sinon.assert.calledWith(Renderer.doc.text, 'Basal');
      sinon.assert.calledWith(Renderer.doc.text, '33%, 10.0 U');

      sinon.assert.calledWith(Renderer.doc.text, 'Bolus');
      sinon.assert.calledWith(Renderer.doc.text, '67%, 20.0 U');
    });

    it('should render the time in auto ratio for automated-basal devices', () => {
      Renderer.isAutomatedBasalDevice = true;
      Renderer.doc.text.resetHistory();
      Renderer.renderSummary(args);
      sinon.assert.calledWith(Renderer.doc.text, 'Time in Automated');

      sinon.assert.calledWith(Renderer.doc.text, 'Manual');
      sinon.assert.calledWith(Renderer.doc.text, '30%');

      sinon.assert.calledWith(Renderer.doc.text, 'Automated');
      sinon.assert.calledWith(Renderer.doc.text, '70%');
    });

    it('should render the Average BG stat if available', () => {
      sinon.assert.calledWith(Renderer.doc.text, 'Avg Glucose');
      sinon.assert.calledWith(Renderer.doc.text, '120 mg/dL');
    });

    it('should render the total daily insulin', () => {
      sinon.assert.calledWith(Renderer.doc.text, 'Total Insulin');
      sinon.assert.calledWith(Renderer.doc.text, '30.0 U');
    });

    it('should render the total carbs intake', () => {
      sinon.assert.calledWith(Renderer.doc.text, 'Total Carbs');
      sinon.assert.calledWith(Renderer.doc.text, '10 g, 2.5 exch');
    });

    context('mmol/L support', () => {
      beforeEach(() => {
        Renderer = new DailyPrintView(doc, _.assign({}, data, { bgPrefs: mmollBgPrefs }), opts);
        args = setArgs(Renderer);
        Renderer.aggregationsByDate.statsByDate[sampleDate] = {
          averageGlucose: {
            averageGlucose: 12.25,
          },
          timeInRange: {
            durations: {
              target: MS_IN_HOUR * 3,
              veryLow: MS_IN_HOUR,
              total: MS_IN_HOUR * 4,
            },
          },
        };
        Renderer.renderSummary(args);
      });

      it('should render the time in target range labels in mmol/L with correct formatting', () => {
        const { targetUpperBound, targetLowerBound, veryLowThreshold } = Renderer.bgBounds;
        const text = {
          targetUpper: formatDecimalNumber(targetUpperBound, 1),
          targetLower: formatDecimalNumber(targetLowerBound, 1),
          veryLow: formatDecimalNumber(veryLowThreshold, 1),
        };
        sinon.assert.calledWith(Renderer.doc.text, 'Time in Target');
        sinon.assert.calledWith(Renderer.doc.text, `${text.targetLower} - ${text.targetUpper}`);
        sinon.assert.calledWith(Renderer.doc.text, `Below ${text.veryLow}`);
      });

      it('should render the Average BG in mmol/L with correct formatting', () => {
        sinon.assert.calledWith(Renderer.doc.text, 'Avg Glucose');
        sinon.assert.calledWith(Renderer.doc.text, '12.3 mmol/L');
      });
    });

    context('mmol/L support with non-standard range that has no veryLow threshold', () => {
      const nonStandardBgPrefs = {
        bgBounds: ADA_OLDER_HIGH_RISK_BG_BOUNDS[MMOLL_UNITS],
        bgClasses: {
          'very-low': { boundary: ADA_OLDER_HIGH_RISK_BG_BOUNDS[MMOLL_UNITS].veryLowThreshold }, // is null
          low: { boundary: ADA_OLDER_HIGH_RISK_BG_BOUNDS[MMOLL_UNITS].targetLowerBound },
          target: { boundary: ADA_OLDER_HIGH_RISK_BG_BOUNDS[MMOLL_UNITS].targetUpperBound },
          high: { boundary: ADA_OLDER_HIGH_RISK_BG_BOUNDS[MMOLL_UNITS].veryHighThreshold },
        },
        bgUnits: MMOLL_UNITS,
      };

      beforeEach(() => {
        Renderer = new DailyPrintView(doc, _.assign({}, data, { bgPrefs: nonStandardBgPrefs }), opts);
        args = setArgs(Renderer);
        Renderer.aggregationsByDate.statsByDate[sampleDate] = {
          averageGlucose: {
            averageGlucose: 12.25,
          },
          timeInRange: {
            durations: {
              target: MS_IN_HOUR * 3,
              veryLow: MS_IN_HOUR,
              total: MS_IN_HOUR * 4,
            },
          },
        };
        Renderer.renderSummary(args);
      });

      it('should render the time in target range labels in mmol/L with correct formatting', () => {
        const { targetUpperBound, targetLowerBound } = Renderer.bgBounds;
        const text = {
          targetUpper: formatDecimalNumber(targetUpperBound, 1),
          targetLower: formatDecimalNumber(targetLowerBound, 1),
        };
        sinon.assert.calledWith(Renderer.doc.text, 'Time in Target');
        sinon.assert.calledWith(Renderer.doc.text, `${text.targetLower} - ${text.targetUpper}`);
        sinon.assert.calledWith(Renderer.doc.text, `Below ${text.targetLower}`);
      });

      it('should not render `<1%` for a time below targetLowerBound that is above 0% and below 1%', () => {
        Renderer.aggregationsByDate.statsByDate[sampleDate].timeInRange = {
          durations: {
            target: MS_IN_HOUR * 23.9,
            low: MS_IN_HOUR * 0.1, // 0.42%
            total: MS_IN_HOUR * 24,
          },
        };

        Renderer.doc.text.resetHistory();
        Renderer.renderSummary(args);

        sinon.assert.calledWith(Renderer.doc.text, `Below ${formatDecimalNumber(Renderer.bgBounds.targetLowerBound, 1)}`);
        sinon.assert.calledWith(Renderer.doc.text, '0%');
        sinon.assert.neverCalledWith(Renderer.doc.text, '<1%');
      });
    });
  });

  describe('renderXAxes', () => {
    it('should render X axis at the bottom of the bg, bolus, and basal charts', () => {
      const args = {
        bolusDetailsHeight: 100,
        topEdge: 150,
        date: sampleDate,
      };

      const {
        notesEtc,
        bgEtcChart,
        basalChart,
      } = Renderer.chartMinimums;

      const bottomOfBgEtcChart = args.topEdge + notesEtc + bgEtcChart;
      const bottomOfBolusInfo = bottomOfBgEtcChart + args.bolusDetailsHeight;
      const bottomOfBasalChart = bottomOfBolusInfo + basalChart;

      Renderer.renderXAxes(args);
      sinon.assert.calledWith(Renderer.doc.moveTo, Renderer.chartArea.leftEdge, bottomOfBgEtcChart);
      sinon.assert.calledWith(Renderer.doc.moveTo, Renderer.chartArea.leftEdge, bottomOfBolusInfo);
      sinon.assert.calledWith(Renderer.doc.moveTo, Renderer.chartArea.leftEdge, bottomOfBasalChart);

      sinon.assert.calledWith(Renderer.doc.lineTo, Renderer.rightEdge, bottomOfBasalChart);
      sinon.assert.calledWith(Renderer.doc.lineTo, Renderer.rightEdge, bottomOfBolusInfo);
      sinon.assert.calledWith(Renderer.doc.lineTo, Renderer.rightEdge, bottomOfBasalChart);

      sinon.assert.calledThrice(Renderer.doc.stroke);
    });
  });

  describe('renderYAxes', () => {
    const setArgs = (renderer) => ({
      bgScale: sinon.stub().returns(100),
      bottomOfBasalChart: 150,
      utcBounds: renderer.chartsByDate[sampleDate].utcBounds,
      date: sampleDate,
      topEdge: 350,
      xScale: sinon.stub().returns(100),
    });

    it('should render Y axis lines, times and bg bounds', () => {
      const args = setArgs(Renderer);
      Renderer.renderYAxes(args);

      // Should draw a vertical line for every 3hr slot,
      // plus a final one to close the chart and the 2 BG target lines
      sinon.assert.callCount(Renderer.doc.lineTo, 24 / 3 + 1 + 2);
      sinon.assert.calledWith(Renderer.doc.moveTo, sinon.match.number, args.topEdge);
      sinon.assert.calledWith(Renderer.doc.lineTo, sinon.match.number, args.bottomOfBasalChart);

      // Should render the timeslot time in the format 9a or 12p
      sinon.assert.calledWith(Renderer.doc.text, sinon.match(/\d?(\d)[a|p]/));
    });

    it('should not render a BG bound higher than the `bgScaleYLimit` value', () => {
      Renderer.bgScaleYLimit = 305;

      const args = setArgs(Renderer);
      Renderer.renderYAxes(args);

      const timeSlotTextCalls = 8;

      sinon.assert.callCount(Renderer.doc.text, timeSlotTextCalls + 4);
      Renderer.doc.text.resetHistory();

      Renderer.bgScaleYLimit = 180;

      Renderer.renderYAxes(args);
      sinon.assert.callCount(Renderer.doc.text, timeSlotTextCalls + 3);
    });

    context('mg/dL support', () => {
      beforeEach(() => {
        Renderer = new DailyPrintView(doc, data, opts);
        Renderer.bgScaleYLimit = 305;

        Renderer.renderYAxes(setArgs(Renderer));
      });

      it('should render bg bounds in mmol/L with proper formatting', () => {
        sinon.assert.calledWith(Renderer.doc.text, '250');
        sinon.assert.calledWith(Renderer.doc.text, '180');
        sinon.assert.calledWith(Renderer.doc.text, '70');
        sinon.assert.calledWith(Renderer.doc.text, '54');
      });
    });

    context('mmol/L support', () => {
      beforeEach(() => {
        Renderer = new DailyPrintView(doc, _.assign({}, data, { bgPrefs: mmollBgPrefs }), opts);

        Renderer.renderYAxes(setArgs(Renderer));
      });

      it('should render bg bounds in mmol/L with proper formatting', () => {
        sinon.assert.calledWith(Renderer.doc.text, '13.9');
        sinon.assert.calledWith(Renderer.doc.text, '10.0');
        sinon.assert.calledWith(Renderer.doc.text, '3.9');
        sinon.assert.calledWith(Renderer.doc.text, '3.0');
      });
    });
  });

  describe('renderDeviceEvents', () => {
    const renderArgs = deviceEvent => ({
      xScale: x => x,
      topEdge: 100,
      data: { deviceEvent, physicalActivity: [], reportedState: [] },
    });

    it('renders the selected site-change subtype icon, ignoring other subtypes', () => {
      Renderer.siteChangeSource = SITE_CHANGE_CANNULA;
      Renderer.manufacturer = 'tandem';

      Renderer.renderDeviceEvents(renderArgs([
        { subType: 'prime', primeTarget: 'cannula', normalTime: 50, source: 'Tandem', tags: {} },
        { subType: 'prime', primeTarget: 'tubing', normalTime: 80, source: 'Tandem', tags: {} },
        { subType: 'reservoirChange', normalTime: 90, source: 'Tandem', tags: {} },
      ]));

      sinon.assert.calledWith(Renderer.doc.image, 'images/sitechange-cannula.png');
      sinon.assert.neverCalledWith(Renderer.doc.image, 'images/sitechange-tubing.png');
      sinon.assert.neverCalledWith(Renderer.doc.image, 'images/sitechange-reservoir.png');
    });

    it('renders each site change with its own device icon on a mixed-upload day', () => {
      Renderer.siteChangeSource = SITE_CHANGE_TUBING;
      Renderer.manufacturer = 'tandem';
      Renderer.doc.image.resetHistory();

      Renderer.renderDeviceEvents(renderArgs([
        { subType: 'prime', primeTarget: 'tubing', normalTime: 0, source: 'Tandem', tags: {} },
        { subType: 'prime', primeTarget: 'tubing', normalTime: 10 * 60 * 1000, source: 'Tidepool Loop', tags: {} },
      ]));

      sinon.assert.calledWith(Renderer.doc.image, 'images/sitechange-tubing.png');
      sinon.assert.calledWith(Renderer.doc.image, 'images/sitechange-loop-tubing.png');
    });

    it('falls back to the base subtype icon for a source with no variant', () => {
      Renderer.siteChangeSource = SITE_CHANGE_TUBING;
      Renderer.manufacturer = 'tidepool loop';
      Renderer.doc.image.resetHistory();

      Renderer.renderDeviceEvents(renderArgs([
        { subType: 'prime', primeTarget: 'tubing', normalTime: 0, source: 'Tandem', tags: {} },
      ]));

      sinon.assert.calledWith(Renderer.doc.image, 'images/sitechange-tubing.png');
      sinon.assert.neverCalledWith(Renderer.doc.image, 'images/sitechange-loop-tubing.png');
    });

    it('renders no site-change icons when no source is selected', () => {
      Renderer.siteChangeSource = undefined;

      Renderer.renderDeviceEvents(renderArgs([
        { subType: 'prime', primeTarget: 'cannula', normalTime: 50, source: 'Tandem', tags: {} },
      ]));

      sinon.assert.neverCalledWith(Renderer.doc.image, 'images/sitechange-cannula.png');
    });

    it('dedupes site changes within 5 minutes, anchoring on the last kept icon', () => {
      Renderer.siteChangeSource = SITE_CHANGE_CANNULA;
      Renderer.manufacturer = 'tandem';
      Renderer.doc.image.resetHistory();

      // 0, 4min, 8min: 4min drops (within 5 of the kept 0); 8min is kept because
      // it is >= 5 min after the kept 0, though only 4 min after the dropped 4min.
      // A chained collapse would keep only 0, so this pins the last-kept anchor.
      const minute = 60 * 1000;
      Renderer.renderDeviceEvents(renderArgs([
        { subType: 'prime', primeTarget: 'cannula', normalTime: 0, source: 'Tandem', tags: {} },
        { subType: 'prime', primeTarget: 'cannula', normalTime: 4 * minute, source: 'Tandem', tags: {} },
        { subType: 'prime', primeTarget: 'cannula', normalTime: 8 * minute, source: 'Tandem', tags: {} },
      ]));

      const cannulaImageCalls = Renderer.doc.image.getCalls()
        .filter(call => call.args[0] === 'images/sitechange-cannula.png');
      expect(cannulaImageCalls).to.have.length(2);
    });

    describe('5-minute dedup window', () => {
      // Boundary cases for the window: keep the first datum, then measure each
      // subsequent decision from the last kept one rather than the previous datum.
      // Mirrors the cases in tideline test/plot/sitechange.test.js; keep the two in sync.
      const dedupCases = [
        { name: 'single', input: [{ id: 'a', normalTime: 0 }], expectedIds: ['a'] },
        { name: 'exactly-window-apart', input: [{ id: 'a', normalTime: 0 }, { id: 'b', normalTime: 300000 }], expectedIds: ['a', 'b'] },
        { name: 'one-ms-inside-window', input: [{ id: 'a', normalTime: 0 }, { id: 'b', normalTime: 299999 }], expectedIds: ['a'] },
        { name: 'burst-of-four-inside-window', input: [{ id: 'a', normalTime: 0 }, { id: 'b', normalTime: 60000 }, { id: 'c', normalTime: 120000 }, { id: 'd', normalTime: 240000 }], expectedIds: ['a'] },
        { name: 'anchor-on-last-kept-not-previous-datum', input: [{ id: 'a', normalTime: 0 }, { id: 'b', normalTime: 299999 }, { id: 'c', normalTime: 599998 }], expectedIds: ['a', 'c'] },
        { name: 'chain-each-just-inside', input: [{ id: 'a', normalTime: 0 }, { id: 'b', normalTime: 200000 }, { id: 'c', normalTime: 400000 }, { id: 'd', normalTime: 600000 }], expectedIds: ['a', 'c'] },
        { name: 'unsorted-input', input: [{ id: 'c', normalTime: 600000 }, { id: 'a', normalTime: 0 }, { id: 'b', normalTime: 300000 }], expectedIds: ['a', 'b', 'c'] },
        { name: 'duplicate-timestamps', input: [{ id: 'a', normalTime: 0 }, { id: 'b', normalTime: 0 }], expectedIds: ['a'] },
        { name: 'empty', input: [], expectedIds: [] },
      ];

      _.each(dedupCases, ({ name, input, expectedIds }) => {
        it(`keeps the expected site changes: ${name}`, () => {
          Renderer.siteChangeSource = SITE_CHANGE_CANNULA;
          Renderer.manufacturer = 'tandem';
          Renderer.doc.image.resetHistory();

          Renderer.renderDeviceEvents(renderArgs(_.map(input, datum => ({
            ...datum,
            subType: 'prime',
            primeTarget: 'cannula',
            source: 'Tandem',
            tags: {},
          }))));

          const drawnTimes = _.map(
            _.filter(
              Renderer.doc.image.getCalls(),
              call => call.args[0] === 'images/sitechange-cannula.png'
            ),
            call => call.args[1] + Renderer.eventRadius
          );

          const expectedTimes = _.map(
            expectedIds,
            id => _.find(input, { id }).normalTime
          );

          expect(drawnTimes).to.deep.equal(expectedTimes);
        });
      });
    });
  });

  describe('renderCbgs', () => {
    it('should render cbg data', () => {
      const cbgCount = Renderer.chartsByDate[sampleDate].data.cbg.length;

      Renderer.renderCbgs(Renderer.chartsByDate[sampleDate]);
      sinon.assert.callCount(Renderer.doc.circle, cbgCount);
    });
  });

  describe('renderSmbgs', () => {
    it('should render smbg data as a cirle with a value', () => {
      const smbgCount = Renderer.chartsByDate[sampleDate].data.smbg.length;

      Renderer.renderSmbgs(Renderer.chartsByDate[sampleDate]);
      sinon.assert.callCount(Renderer.doc.circle, smbgCount);

      _.each(Renderer.chartsByDate[sampleDate].data.smbg, smbg => {
        const smbgLabel = formatBgValue(smbg.value, Renderer.bgPrefs);
        sinon.assert.calledWith(Renderer.doc.text, smbgLabel);
      });
    });

    context('mmol/L support', () => {
      beforeEach(() => {
        Renderer = new DailyPrintView(doc, _.assign({}, data, { bgPrefs: mmollBgPrefs }), opts);
        Renderer.renderSmbgs(Renderer.chartsByDate[sampleDate]);
      });

      it('should render smbg data in mmol/L with proper formatting', () => {
        const smbgCount = Renderer.chartsByDate[sampleDate].data.smbg.length;

        sinon.assert.callCount(Renderer.doc.circle, smbgCount);

        _.each(Renderer.chartsByDate[sampleDate].data.smbg, smbg => {
          const smbgLabel = formatBgValue(smbg.value, Renderer.bgPrefs);
          expect(smbgLabel.indexOf('.')).to.equal(smbgLabel.length - 2);
          sinon.assert.calledWith(Renderer.doc.text, smbgLabel);
        });
      });
    });
  });

  describe('renderInsulinEvents', () => {
    it('should graph bolus and carb events', () => {
      const bolusCount = Renderer.chartsByDate[sampleDate].data.bolus.length;

      sinon.stub(Renderer, 'renderEventPath');
      Renderer.renderInsulinEvents(Renderer.chartsByDate[sampleDate]);

      expect(Renderer.renderEventPath.callCount >= bolusCount).to.be.true;
      sinon.assert.calledOnce(Renderer.doc.circle);
      sinon.assert.calledWith(Renderer.doc.fill, Renderer.colors.carbs);
      sinon.assert.neverCalledWith(Renderer.doc.fill, Renderer.colors.carbExchanges);
      sinon.assert.calledWith(Renderer.doc.text, 80);
    });

    it('should graph only the bolus if the carb input was generated from food data', () => {
      Renderer.chartsByDate[sampleDate].data.bolus[2].tags = { carbInputGeneratedFromFoodData: true };
      expect(Renderer.chartsByDate[sampleDate].data.bolus[2].carbInput).to.equal(80);

      const bolusCount = Renderer.chartsByDate[sampleDate].data.bolus.length;

      sinon.stub(Renderer, 'renderEventPath');
      Renderer.renderInsulinEvents(Renderer.chartsByDate[sampleDate]);

      expect(Renderer.renderEventPath.callCount >= bolusCount).to.be.true;
      sinon.assert.notCalled(Renderer.doc.circle);
      sinon.assert.neverCalledWith(Renderer.doc.fill, Renderer.colors.carbs);
      sinon.assert.neverCalledWith(Renderer.doc.fill, Renderer.colors.carbExchanges);
      sinon.assert.neverCalledWith(Renderer.doc.text, 80);
    });

    it('should graph carb exchange events', () => {
      Renderer.chartsByDate[sampleDate].data.bolus[2].carbUnits = 'exchanges';
      Renderer.chartsByDate[sampleDate].data.bolus[2].carbInput = 3;
      Renderer.renderInsulinEvents(Renderer.chartsByDate[sampleDate]);

      sinon.assert.calledOnce(Renderer.doc.circle);
      sinon.assert.neverCalledWith(Renderer.doc.fill, Renderer.colors.carbs);
      sinon.assert.calledWith(Renderer.doc.fill, Renderer.colors.carbExchanges);
      sinon.assert.calledWith(Renderer.doc.text, 3);
    });
  });

  describe('renderFoodCarbs', () => {
    it('should graph food carb events, rounded to nearest integer', () => {
      Renderer.renderFoodCarbs(Renderer.chartsByDate[sampleDate]);

      sinon.assert.calledOnce(Renderer.doc.circle);
      sinon.assert.calledWith(Renderer.doc.text, 65);
    });

    it('should render an obround with stacked struck-through original and current value for carbsEdited food (carbs > 0)', () => {
      const chart = {
        ...Renderer.chartsByDate[sampleDate],
        data: {
          ...Renderer.chartsByDate[sampleDate].data,
          food: [
            {
              normalTime: 0,
              nutrition: { carbohydrate: { net: 85 } },
              tags: { carbsEdited: true },
              dosingDecision: { originalFood: { nutrition: { carbohydrate: { net: 60 } } } },
            },
          ],
        },
      };

      Renderer.renderFoodCarbs(chart);

      // Edited carbs use a rounded obround (fill + dashed stroke), not a circle
      sinon.assert.notCalled(Renderer.doc.circle);
      sinon.assert.calledTwice(Renderer.doc.roundedRect);
      sinon.assert.calledWith(Renderer.doc.fill, Renderer.colors.carbs);
      sinon.assert.calledWith(Renderer.doc.stroke, 'black');
      sinon.assert.calledWith(Renderer.doc.dash, 1.6, { space: 1.6 });
      // Struck-through original text and bottom current value
      sinon.assert.calledWith(Renderer.doc.text, '60');
      sinon.assert.calledWith(Renderer.doc.text, '85');
      sinon.assert.calledWith(Renderer.doc.fillColor, Renderer.colors.carbsStrikeText);
      sinon.assert.calledWith(Renderer.doc.stroke, Renderer.colors.carbsStrikeLine);
    });

    it('should render a dashed circle with single value for entryTimeDiffers food', () => {
      const chart = {
        ...Renderer.chartsByDate[sampleDate],
        data: {
          ...Renderer.chartsByDate[sampleDate].data,
          food: [
            {
              normalTime: 0,
              nutrition: { carbohydrate: { net: 45 } },
              tags: { entryTimeDiffers: true },
            },
          ],
        },
      };

      Renderer.renderFoodCarbs(chart);

      // Solid gold fill + dashed black outline, but both circles (not obround)
      sinon.assert.calledTwice(Renderer.doc.circle);
      sinon.assert.notCalled(Renderer.doc.roundedRect);
      sinon.assert.calledWith(Renderer.doc.fill, Renderer.colors.carbs);
      sinon.assert.calledWith(Renderer.doc.stroke, 'black');
      sinon.assert.calledWith(Renderer.doc.dash, 1.65, { space: 1.65 });
      sinon.assert.calledWith(Renderer.doc.text, 45);
    });

    it('should render an obround with struck-through original and "0" for deleted carbs', () => {
      const chart = {
        ...Renderer.chartsByDate[sampleDate],
        data: {
          ...Renderer.chartsByDate[sampleDate].data,
          food: [
            {
              normalTime: 0,
              nutrition: { carbohydrate: { net: 0 } },
              tags: { carbsEdited: true },
              dosingDecision: { originalFood: { nutrition: { carbohydrate: { net: 20 } } } },
            },
          ],
        },
      };

      Renderer.renderFoodCarbs(chart);

      sinon.assert.notCalled(Renderer.doc.circle);
      sinon.assert.calledTwice(Renderer.doc.roundedRect);
      sinon.assert.calledWith(Renderer.doc.fill, Renderer.colors.carbsDeleted);
      sinon.assert.calledWith(Renderer.doc.stroke, 'black');
      sinon.assert.calledWith(Renderer.doc.dash, 1.6, { space: 1.6 });
      // Struck-through original value + "0"
      sinon.assert.calledWith(Renderer.doc.text, '20');
      sinon.assert.calledWith(Renderer.doc.text, '0');
      sinon.assert.calledWith(Renderer.doc.fillColor, Renderer.colors.carbsStrikeText);
      sinon.assert.calledWith(Renderer.doc.stroke, Renderer.colors.carbsStrikeLine);
      // Strikethrough uses moveTo/lineTo
      sinon.assert.called(Renderer.doc.moveTo);
      sinon.assert.called(Renderer.doc.lineTo);
    });

    it('should skip food events with no carbs and no carbsEdited tag', () => {
      const chart = {
        ...Renderer.chartsByDate[sampleDate],
        data: {
          ...Renderer.chartsByDate[sampleDate].data,
          food: [
            {
              normalTime: 0,
              nutrition: { carbohydrate: { net: 0 } },
              tags: {},
            },
          ],
        },
      };

      Renderer.renderFoodCarbs(chart);

      sinon.assert.notCalled(Renderer.doc.circle);
      sinon.assert.notCalled(Renderer.doc.roundedRect);
    });

    // Edited-carb obround initial-value priority.
    it('should prefer originalDosingDecision.originalFood for the initial value on a multi-edit chain', () => {
      const chart = {
        ...Renderer.chartsByDate[sampleDate],
        data: {
          ...Renderer.chartsByDate[sampleDate].data,
          food: [
            {
              normalTime: 0,
              nutrition: { carbohydrate: { net: 80 } },
              tags: { carbsEdited: true },
              // earliest DD records the 20g entry (must win)
              originalDosingDecision: {
                originalFood: { nutrition: { carbohydrate: { net: 20 } } },
                food: { nutrition: { carbohydrate: { net: 20 } } },
              },
              // latest DD's originalFood points to immediate predecessor (60g) — must NOT win
              dosingDecision: {
                originalFood: { nutrition: { carbohydrate: { net: 60 } } },
                food: { nutrition: { carbohydrate: { net: 80 } } },
              },
            },
          ],
        },
      };

      Renderer.renderFoodCarbs(chart);

      sinon.assert.calledTwice(Renderer.doc.roundedRect);
      sinon.assert.calledWith(Renderer.doc.text, '20');
      sinon.assert.calledWith(Renderer.doc.text, '80');
      sinon.assert.neverCalledWith(Renderer.doc.text, '60');
    });

    it('should fall back to originalDosingDecision.food when its originalFood is absent', () => {
      const chart = {
        ...Renderer.chartsByDate[sampleDate],
        data: {
          ...Renderer.chartsByDate[sampleDate].data,
          food: [
            {
              normalTime: 0,
              nutrition: { carbohydrate: { net: 45 } },
              tags: { carbsEdited: true },
              originalDosingDecision: {
                food: { nutrition: { carbohydrate: { net: 25 } } },
              },
              dosingDecision: {
                originalFood: { nutrition: { carbohydrate: { net: 35 } } },
                food: { nutrition: { carbohydrate: { net: 45 } } },
              },
            },
          ],
        },
      };

      Renderer.renderFoodCarbs(chart);

      sinon.assert.calledWith(Renderer.doc.text, '25');
      sinon.assert.calledWith(Renderer.doc.text, '45');
      sinon.assert.neverCalledWith(Renderer.doc.text, '35');
    });
  });

  describe('renderBolusDetails', () => {
    it('should render bolus details', () => {
      const bolusCount = Renderer.chartsByDate[sampleDate].data.bolus.length;
      Renderer.chartsByDate[sampleDate].bolusDetailWidths = Array(8);
      Renderer.chartsByDate[sampleDate].bolusDetailPositions = Array(8);

      Renderer.renderBolusDetails(Renderer.chartsByDate[sampleDate]);

      // We expect 2 calls to doc.text() for each of our 3 sample data boluses
      // Plus one more for the extended one
      const expectedTextCallCount = bolusCount * 2 + 1;

      sinon.assert.callCount(Renderer.doc.text, expectedTextCallCount);
    });

    it('should truncate bolus details to 50 lines and add an ellipsis as the 51st entry', () => {
      // 25 extended boluses (2 lines each, 3 text() calls each) = 50 lines, 75 text() calls
      const boluses = _.times(25, i => ({ normalTime: i * 1000, threeHrBin: 0, extended: 1 }));
      // Add 1 more normal bolus, which should not be rendered
      boluses.push({ normalTime: 99999, threeHrBin: 0 });
      const chart = {
        bolusDetailPositions: [0],
        bolusDetailWidths: [100],
        bolusScale: { range: () => [0, 100] },
        data: { bolus: boluses },
        timePrefs: {},
      };
      const RendererLocal = new DailyPrintView(new Doc({ margin: MARGIN }), { data: { current: { data: {} } }, dataByDate: {} }, opts);
      sinon.stub(RendererLocal, 'timePrefs').value({});
      RendererLocal.renderBolusDetails(chart);
      // 25 extended boluses * 3 text calls = 75, plus 1 ellipsis
      const expectedMinCalls = 75 + 1;
      sinon.assert.callCount(RendererLocal.doc.text, expectedMinCalls);
      sinon.assert.calledWith(RendererLocal.doc.text, '…');
    });

    it('should not add an ellipsis if 50 or fewer lines', () => {
      // 24 extended boluses (2 lines each) = 48 lines, 2 normal boluses = 2 lines, total 50
      const boluses = [
        ..._.times(24, i => ({ normalTime: i * 1000, threeHrBin: 0, extended: 1 })),
        { normalTime: 99998, threeHrBin: 0 },
        { normalTime: 99999, threeHrBin: 0 },
      ];
      const chart = {
        bolusDetailPositions: [0],
        bolusDetailWidths: [100],
        bolusScale: { range: () => [0, 100] },
        data: { bolus: boluses },
        timePrefs: {},
      };
      const RendererLocal = new DailyPrintView(new Doc({ margin: MARGIN }), { data: { current: { data: {} } }, dataByDate: {} }, opts);
      sinon.stub(RendererLocal, 'timePrefs').value({});
      RendererLocal.renderBolusDetails(chart);
      // 24*3 + 2*2 = 76 calls
      const expectedMinCalls = 76;
      sinon.assert.callCount(RendererLocal.doc.text, expectedMinCalls);
      sinon.assert.neverCalledWith(RendererLocal.doc.text, '…');
    });
  });

  describe('renderBasalPaths', () => {
    it('should render basal paths', () => {
      const basalData = Renderer.chartsByDate[sampleDate].data.basal;
      const groups = getBasalPathGroups(basalData);

      Renderer.renderBasalPaths(Renderer.chartsByDate[sampleDate]);

      expect(groups.length).to.equal(2);

      const expectedOutlinesPaths = groups.length; // one outline for each group
      const expectedBasalSequencePaths = 2; // one scheduled sequence, one automated

      sinon.assert.callCount(Renderer.doc.path, expectedOutlinesPaths + expectedBasalSequencePaths);

      // Should render both automated and manual basal sequences in appropriate colors
      expect(Renderer.doc.fillColor.getCall(0).args[0]).to.equal(Renderer.colors.basal);
      expect(Renderer.doc.fillColor.getCall(1).args[0]).to.equal(Renderer.colors.basalAutomated);

      // Should render both automated and manual basal outlines in appropriate colors
      expect(Renderer.doc.stroke.getCall(0).args[0]).to.equal(Renderer.colors.basal);
      expect(Renderer.doc.stroke.getCall(1).args[0]).to.equal(Renderer.colors.basalAutomated);
    });

    it('should render basal group markers', () => {
      const basalData = Renderer.chartsByDate[sampleDate].data.basal;
      const groups = getBasalPathGroups(basalData);

      Renderer.renderBasalPaths(Renderer.chartsByDate[sampleDate]);

      expect(groups.length).to.equal(2);

      const expectedMarkersCount = 1; // one marker for each group, not including the first

      sinon.assert.callCount(Renderer.doc.circle, expectedMarkersCount);
      sinon.assert.callCount(Renderer.doc.lineTo, expectedMarkersCount);
      sinon.assert.callCount(Renderer.doc.text, expectedMarkersCount);
      sinon.assert.calledWith(Renderer.doc.text, 'A');
    });
  });

  describe('renderBasalRates', () => {
    it('should render basal rates for manual (not automated) basals', () => {
      Renderer.renderBasalRates(Renderer.chartsByDate[sampleDate]);

      sinon.assert.callCount(Renderer.doc.text, 1);
      sinon.assert.calledWith(Renderer.doc.text, '0.625');
    });
  });

  describe('renderPumpSettingsOverrides', () => {
    it('should render basal group markers', () => {
      const deviceEventData = Renderer.chartsByDate[sampleDate].data.deviceEvent;
      const overrideData = _.filter(deviceEventData, { subType: 'pumpSettingsOverride' });

      Renderer.renderPumpSettingsOverrides(Renderer.chartsByDate[sampleDate]);

      expect(overrideData.length).to.equal(2);

      const expectedMarkersCount = 2;

      sinon.assert.callCount(Renderer.doc.circle, expectedMarkersCount);
      sinon.assert.callCount(Renderer.doc.lineTo, expectedMarkersCount * 2);
      sinon.assert.callCount(Renderer.doc.text, expectedMarkersCount);
      sinon.assert.calledWith(Renderer.doc.text, 'E');
      sinon.assert.calledWith(Renderer.doc.text, 'Z');
    });
  });

  describe('renderChartDivider', () => {
    it('should not render a chart divider if it\'s not the last one on a page', () => {
      Renderer.renderChartDivider(Renderer.chartsByDate['2017-01-01']);

      sinon.assert.callCount(Renderer.doc.lineTo, 1);
      sinon.assert.calledWith(Renderer.doc.lineTo, Renderer.rightEdge);
    });

    it('should not render a chart divider if it\'s the last one on a page', () => {
      Renderer.renderChartDivider(Renderer.chartsByDate['2017-01-02']);

      sinon.assert.callCount(Renderer.doc.lineTo, 0);
    });
  });

  describe('renderLegend', () => {
    it('should render the legend', () => {
      sinon.stub(Renderer, 'renderEventPath');
      sinon.stub(Renderer, 'renderBasalPaths');

      Renderer.hasAlarms = true;
      Renderer.renderLegend();

      sinon.assert.calledWith(Renderer.doc.text, 'CGM');
      sinon.assert.calledWith(Renderer.doc.text, 'BGM');
      sinon.assert.calledWith(Renderer.doc.text, 'Bolus');
      sinon.assert.calledWith(Renderer.doc.text, 'Override');
      sinon.assert.calledWith(Renderer.doc.text, 'up & down');
      sinon.assert.calledWith(Renderer.doc.text, 'Interrupted');
      sinon.assert.calledWith(Renderer.doc.text, 'Combo /');
      sinon.assert.calledWith(Renderer.doc.text, 'Extended');
      sinon.assert.calledWith(Renderer.doc.text, 'Basals');
      sinon.assert.calledWith(Renderer.doc.text, 'Carbs (g)');
      sinon.assert.neverCalledWith(Renderer.doc.text, 'Carb exch.');

      // All of the bolus visual elements are called by renderEventPath
      // And the paths total 13
      sinon.assert.callCount(Renderer.renderEventPath, 13);

      // CGM and BGM data calls (11) + one for carbs
      sinon.assert.callCount(Renderer.doc.circle, 12);

      sinon.assert.callCount(Renderer.renderBasalPaths, 1);
    });

    it('should render the legend with carb exchanges when present in dataset', () => {
      doc = new Doc({ margin: MARGIN });
      Renderer = new DailyPrintView(doc, {
        ...data,
        data: { current: { data: { wizard: [{ type: 'wizard', carbUnits: 'exchanges' }] } } },
      }, opts);

      sinon.stub(Renderer, 'renderEventPath');
      sinon.stub(Renderer, 'renderBasalPaths');

      Renderer.renderLegend();

      sinon.assert.calledWith(Renderer.doc.text, 'Carbs (g)');
      sinon.assert.calledWith(Renderer.doc.text, 'Carb exch.');

      // one for carbs + 1 for carb exchanges
      sinon.assert.callCount(Renderer.doc.circle, 2);
    });

    it('should render the legend with automated boluses when pump is an automated bolus device', () => {
      doc = new Doc({ margin: MARGIN });
      Renderer = new DailyPrintView(doc, {
        ...data,
        metaData: {
          ...data.metaData,
          latestPumpUpload: { isAutomatedBolusDevice: true },
        },
      }, opts);

      sinon.stub(Renderer, 'renderEventPath');
      sinon.stub(Renderer, 'renderBasalPaths');

      Renderer.renderLegend();

      sinon.assert.calledWith(Renderer.doc.text, 'Bolus');
      sinon.assert.calledWith(Renderer.doc.text, 'manual &');
      sinon.assert.calledWith(Renderer.doc.text, 'automated');
    });

    it('should render the site change legend icon from the datum source, not the manufacturer', () => {
      sinon.stub(Renderer, 'renderEventPath');
      sinon.stub(Renderer, 'renderBasalPaths');

      Renderer.siteChangeSource = SITE_CHANGE_TUBING;
      Renderer.manufacturer = 'tidepool loop';
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            deviceEvent: [
              { subType: 'prime', primeTarget: 'tubing', normalTime: 50, source: 'Tandem', tags: {} },
            ],
          },
        },
      };
      Renderer.legendItems = Renderer.getLegendItems();

      Renderer.renderLegend();

      sinon.assert.calledWith(Renderer.doc.image, 'images/sitechange-tubing.png');
      sinon.assert.neverCalledWith(Renderer.doc.image, 'images/sitechange-loop-tubing.png');
    });

    it('should render each site change legend item with its own icon and label', () => {
      sinon.stub(Renderer, 'renderEventPath');
      sinon.stub(Renderer, 'renderBasalPaths');

      Renderer.siteChangeSource = SITE_CHANGE_TUBING;
      Renderer.manufacturer = 'tandem';
      Renderer.aggregationsByDate = {
        dataByDate: {
          [sampleDate]: {
            deviceEvent: [
              { subType: 'prime', primeTarget: 'tubing', normalTime: 50, source: 'Tandem', tags: {} },
            ],
          },
          '2017-01-03': {
            deviceEvent: [
              { subType: 'prime', primeTarget: 'tubing', normalTime: 50, source: 'Tidepool Loop', tags: {} },
            ],
          },
        },
      };
      Renderer.legendItems = Renderer.getLegendItems();

      Renderer.renderLegend();

      const tubingCalls = _.filter(Renderer.doc.image.getCalls(), call => call.args[0] === 'images/sitechange-tubing.png');
      const loopCalls = _.filter(Renderer.doc.image.getCalls(), call => call.args[0] === 'images/sitechange-loop-tubing.png');
      expect(tubingCalls).to.have.lengthOf(1);
      expect(loopCalls).to.have.lengthOf(1);
      sinon.assert.calledTwice(Renderer.doc.text.withArgs('Tubing'));
      sinon.assert.calledTwice(Renderer.doc.text.withArgs('Fill'));
      // The second item's icon follows the first item's label rather than sitting
      // beside the first icon. args[1] is the x position.
      expect(loopCalls[0].args[1]).to.be.greaterThan(tubingCalls[0].args[1] + (Renderer.eventRadius * 2) + 2);
    });

    it('should keep single-line labels on subsequent legend rows within the legend', () => {
      // Labels measure in proportion to their length, so 'Pump Alarm' on one line is
      // wider than either word alone.
      Renderer.doc.widthOfString = sinon.stub().callsFake(str => str.length * 5);
      Renderer.legendItems = _.times(20, () => ({ type: 'alarms', show: true, labels: ['Pump', 'Alarm'] }));

      Renderer.renderLegend();

      const legendRightEdge = Renderer.margins.left + Renderer.width;
      const labelCalls = _.filter(Renderer.doc.text.getCalls(), call => _.isNumber(call.args[1]));
      expect(_.some(labelCalls, call => call.args[0] === 'Pump Alarm')).to.be.true;

      _.each(labelCalls, call => {
        expect(call.args[1] + Renderer.doc.widthOfString(call.args[0])).to.be.at.most(legendRightEdge);
      });
    });

    it('should add the legend padding between subsequent rows when there are three or more rows', () => {
      Renderer.doc.widthOfString = sinon.stub().callsFake(str => str.length * 5);
      Renderer.legendItems = _.times(20, () => ({ type: 'alarms', show: true, labels: ['Pump', 'Alarm'] }));

      Renderer.renderLegend();

      // Rows after the first render 'Pump Alarm' on one line; args[2] is the y position
      const rowYPositions = _.sortBy(_.uniq(_.map(
        Renderer.doc.text.withArgs('Pump Alarm').getCalls(),
        call => call.args[2]
      )));

      expect(rowYPositions).to.have.lengthOf(2);
      // paddedLineHeight (10 + 1) + legendYPadding (4)
      expect(rowYPositions[1] - rowYPositions[0]).to.equal(15);
    });

    it('should render the legend with pump alarms when present in dataset', () => {
      doc = new Doc({ margin: MARGIN });
      Renderer = new DailyPrintView(doc, {
        ...data,
        data: { current: { data: { deviceEvent: [{ type: 'deviceEvent', tags: { alarm: true } }] } } },
      }, opts);

      sinon.stub(Renderer, 'renderEventPath');
      sinon.stub(Renderer, 'renderBasalPaths');

      Renderer.renderLegend();

      sinon.assert.calledWith(Renderer.doc.text, 'Pump');
      sinon.assert.calledWith(Renderer.doc.text, 'Alarm');
      sinon.assert.calledWith(Renderer.doc.image, 'images/alarm.png');
    });
  });

  describe('countBolusLinesWithLimit', () => {
    it('should count lines for normal boluses only', () => {
      const RendererLocal = new DailyPrintView(new Doc({ margin: MARGIN }), { data: { current: { data: {} } }, dataByDate: {} }, opts);
      const boluses = _.times(10, i => ({ normalTime: i * 1000 }));
      const result = RendererLocal.countBolusLinesWithLimit(boluses, 50);
      expect(result.count).to.equal(10);
      expect(result.bolusesToRender.length).to.equal(10);
      expect(result.needsEllipsis).to.be.false;
    });

    it('should count lines for extended boluses', () => {
      const RendererLocal = new DailyPrintView(new Doc({ margin: MARGIN }), { data: { current: { data: {} } }, dataByDate: {} }, opts);
      const boluses = _.times(5, i => ({ normalTime: i * 1000, extended: 1 }));
      const result = RendererLocal.countBolusLinesWithLimit(boluses, 50);
      expect(result.count).to.equal(10);
      expect(result.bolusesToRender.length).to.equal(5);
      expect(result.needsEllipsis).to.be.false;
    });

    it('should count lines for mixed boluses', () => {
      const RendererLocal = new DailyPrintView(new Doc({ margin: MARGIN }), { data: { current: { data: {} } }, dataByDate: {} }, opts);
      const boluses = [
        { normalTime: 0 },
        { normalTime: 1, extended: 1 },
        { normalTime: 2 },
        { normalTime: 3, expectedExtended: 1 },
      ];
      const result = RendererLocal.countBolusLinesWithLimit(boluses, 50);
      expect(result.count).to.equal(6);
      expect(result.bolusesToRender.length).to.equal(4);
      expect(result.needsEllipsis).to.be.false;
    });

    it('should stop at maxLines and set needsEllipsis if exceeded', () => {
      const RendererLocal = new DailyPrintView(new Doc({ margin: MARGIN }), { data: { current: { data: {} } }, dataByDate: {} }, opts);
      // 25 extended boluses (2 lines each) = 50 lines
      const boluses = _.times(25, i => ({ normalTime: i * 1000, extended: 1 }));
      // Add 1 more normal bolus, which should not be rendered
      boluses.push({ normalTime: 99999 });
      const result = RendererLocal.countBolusLinesWithLimit(boluses, 50);
      expect(result.count).to.equal(50);
      expect(result.bolusesToRender.length).to.equal(25);
      expect(result.needsEllipsis).to.be.true;
    });
  });
});
