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

/* eslint-disable max-len */

import _ from 'lodash';

import SettingsPrintView from '../../../src/modules/print/SettingsPrintView';
import PrintView from '../../../src/modules/print/PrintView';
import * as patients from '../../../data/patient/profiles';
import animasFlatrate from '../../../data/pumpSettings/animas/flatrate.json';
import medtronicFlatrate from '../../../data/pumpSettings/medtronic/flatrate.json';
import medtronicAutomated from '../../../data/pumpSettings/medtronic/automated.json';
import omnipodMultirate from '../../../data/pumpSettings/omnipod/multirate.json';
import tandemMultirate from '../../../data/pumpSettings/tandem/multirate.json';
import equilMultirate from '../../../data/pumpSettings/equil/multirate.json';
import loopMultirate from '../../../data/pumpSettings/loop/multirate.json';
import trioMultirate from '../../../data/pumpSettings/trio/multirate.json';

import {
  ratio,
  sensitivity,
  target,
} from '../../../src/utils/settings/nonTandemData';

import {
  DEFAULT_FONT_SIZE,
  FOOTER_FONT_SIZE,
  HEADER_FONT_SIZE,
  LARGE_FONT_SIZE,
  SMALL_FONT_SIZE,
  EXTRA_SMALL_FONT_SIZE,
} from '../../../src/modules/print/utils/constants';


import {
  MGDL_UNITS,
  MMOLL_UNITS,
} from '../../../src/utils/constants';

import Doc from '../../helpers/pdfDoc';

const data = {
  animasFlatrate,
  tandemMultirate,
  medtronicFlatrate,
  medtronicAutomated,
  omnipodMultirate,
  equilMultirate,
  loopMultirate,
  trioMultirate,
};

describe('SettingsPrintView', () => {
  let Renderer;

  const DPI = 72;
  const MARGIN = DPI / 2;

  let doc;

  const opts = {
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
    width: 8.5 * DPI - (2 * MARGIN),
    title: 'Device Settings',
  };

  const timePrefs = {
    timezoneAware: true,
    timezoneName: 'US/Pacific',
  };

  const bgPrefs = {
    [MGDL_UNITS]: {
      bgBounds: {
        veryHighThreshold: 300,
        targetUpperBound: 180,
        targetLowerBound: 70,
        veryLowThreshold: 54,
      },
      bgUnits: MGDL_UNITS,
    },
    [MMOLL_UNITS]: {
      bgBounds: {
        veryHighThreshold: 16.7,
        targetUpperBound: 10,
        targetLowerBound: 3.9,
        veryLowThreshold: 3.1,
      },
      bgUnits: MMOLL_UNITS,
    },
  };

  const devices = [
    {
      name: 'animas',
      data: animasFlatrate,
      opts,
      bgUnits: MMOLL_UNITS,
    },
    {
      name: 'medtronic',
      data: medtronicFlatrate,
      opts,
    },
    {
      name: 'omnipod',
      data: omnipodMultirate,
      opts,
    },
    {
      name: 'equil',
      data: equilMultirate,
      opts,
    },
  ];

  const createRenderer = (settings = data.animasFlatrate, renderOpts = opts, bgUnits = MGDL_UNITS, metaDataDevices) => {
    const renderData = {
      bgPrefs: bgPrefs[bgUnits],
      timePrefs,
      metaData: {
        devices: metaDataDevices,
        latestPumpUpload: {
          manufacturer: _.lowerCase(settings.source),
          settings,
        },
      },
    };
    return new SettingsPrintView(doc, renderData, renderOpts);
  };

  beforeEach(() => {
    doc = new Doc({ margin: MARGIN });
    Renderer = createRenderer();
  });

  describe('class constructor', () => {
    it('should instantiate without errors', () => {
      expect(Renderer).to.be.an('object');
    });

    it('should extend the `PrintView` class', () => {
      expect(Renderer instanceof PrintView).to.be.true;
    });

    it('should set it\'s own required initial instance properties for non-tandem devices', () => {
      const requiredProps = [
        { prop: 'isTandem', type: 'boolean', value: false },
        { prop: 'deviceMeta', type: 'object' },
      ];

      _.each(requiredProps, item => {
        expect(Renderer[item.prop]).to.be.a(item.type);
        item.hasOwnProperty('value') && expect(Renderer[item.prop]).to.eql(item.value);
      });

      expect(Renderer.deviceMeta.schedule).to.be.a('string');
      expect(Renderer.deviceMeta.uploaded).to.be.a('string');
      expect(Renderer.deviceMeta.serial).to.be.a('string');
    });

    it('should set the manufacturer to `medtronic` when the source is `carelink`', () => {
      Renderer = createRenderer(_.assign({}, data.tandemMultirate, {
        source: 'carelink',
      }));

      const requiredProps = [
        { prop: 'isTandem', type: 'boolean', value: false },
        { prop: 'deviceMeta', type: 'object' },
      ];

      _.each(requiredProps, item => {
        expect(Renderer[item.prop]).to.be.a(item.type);
        item.hasOwnProperty('value') && expect(Renderer[item.prop]).to.eql(item.value);
      });

      expect(Renderer.deviceMeta.schedule).to.be.a('string');
      expect(Renderer.deviceMeta.uploaded).to.be.a('string');
      expect(Renderer.deviceMeta.serial).to.be.a('string');
    });

    it('should set it\'s own required initial instance properties for tandem devices', () => {
      Renderer = createRenderer(data.tandemMultirate);

      const requiredProps = [
        { prop: 'isTandem', type: 'boolean', value: true },
        { prop: 'deviceMeta', type: 'object' },
      ];

      _.each(requiredProps, item => {
        expect(Renderer[item.prop]).to.be.a(item.type);
        item.hasOwnProperty('value') && expect(Renderer[item.prop]).to.eql(item.value);
      });

      expect(Renderer.deviceMeta.schedule).to.be.a('string');
      expect(Renderer.deviceMeta.uploaded).to.be.a('string');
      expect(Renderer.deviceMeta.serial).to.be.a('string');
    });

    it('should add the first pdf page', () => {
      sinon.assert.calledOnce(Renderer.doc.addPage);
    });
  });

  describe('newPage', () => {
    let newPageSpy;

    beforeEach(() => {
      newPageSpy = sinon.spy(PrintView.prototype, 'newPage');
    });

    afterEach(() => {
      newPageSpy.restore();
    });

    it('should call the newPage method of the parent class with the device uploaded time', () => {
      Renderer.deviceMeta.uploaded = 'Dec 17, 2017';

      Renderer.newPage();
      sinon.assert.calledWith(PrintView.prototype.newPage, 'Uploaded on: Dec 17, 2017');
    });
  });

  describe('render', () => {
    it('should call all the appropriate render methods for non-tandem devices', () => {
      Renderer = createRenderer(data.omnipodMultirate);

      sinon.stub(Renderer, 'renderDeviceMeta');
      sinon.stub(Renderer, 'renderPumpSettings');
      sinon.stub(Renderer, 'renderBasalSchedules');
      sinon.stub(Renderer, 'renderWizardSettings');

      Renderer.render();

      sinon.assert.calledOnce(Renderer.renderDeviceMeta);
      sinon.assert.calledOnce(Renderer.renderPumpSettings);
      sinon.assert.calledOnce(Renderer.renderBasalSchedules);
      sinon.assert.calledOnce(Renderer.renderWizardSettings);
    });

    it('should not call `renderPumpSettings` for Animas devices', () => {
      Renderer = createRenderer(data.animasFlatrate);

      sinon.stub(Renderer, 'renderDeviceMeta');
      sinon.stub(Renderer, 'renderPumpSettings');
      sinon.stub(Renderer, 'renderBasalSchedules');
      sinon.stub(Renderer, 'renderWizardSettings');

      Renderer.render();

      sinon.assert.calledOnce(Renderer.renderDeviceMeta);
      sinon.assert.notCalled(Renderer.renderPumpSettings);
      sinon.assert.calledOnce(Renderer.renderBasalSchedules);
      sinon.assert.calledOnce(Renderer.renderWizardSettings);
    });

    it('should render Animas settings without the pump settings layout columns', () => {
      Renderer = createRenderer(data.animasFlatrate);
      // The test Doc doesn't track position, so start it somewhere. With real pdfkit, an undefined y
      // becomes NaN and the next text() call throws.
      Renderer.doc.y = 100;
      const headingYs = [];
      const renderSectionHeading = Renderer.renderSectionHeading.bind(Renderer);
      sinon.stub(Renderer, 'renderSectionHeading').callsFake((...args) => {
        headingYs.push(Renderer.doc.y);
        return renderSectionHeading(...args);
      });

      Renderer.render();

      sinon.assert.calledWithMatch(Renderer.renderSectionHeading, 'Basal Rates');
      sinon.assert.calledWithMatch(Renderer.renderSectionHeading, 'ezCarb ezBG');
      _.each(headingYs, y => expect(y).to.be.finite);
    });

    it('should render only device meta for an unsupported manufacturer', () => {
      Renderer = createRenderer(data.omnipodMultirate);
      Renderer.manufacturer = 'unknown';

      sinon.spy(Renderer, 'renderDeviceMeta');
      sinon.spy(Renderer, 'renderPumpSettings');
      sinon.spy(Renderer, 'renderBasalSchedules');
      sinon.spy(Renderer, 'renderWizardSettings');

      expect(() => Renderer.render()).to.not.throw();

      sinon.assert.calledOnce(Renderer.renderDeviceMeta);
      sinon.assert.notCalled(Renderer.renderPumpSettings);
      sinon.assert.notCalled(Renderer.renderBasalSchedules);
      sinon.assert.notCalled(Renderer.renderWizardSettings);
    });

    it('should call all the appropriate render methods for tandem devices', () => {
      Renderer = createRenderer(data.tandemMultirate);

      sinon.stub(Renderer, 'renderDeviceMeta');
      sinon.stub(Renderer, 'renderTandemProfiles');

      Renderer.render();

      sinon.assert.calledOnce(Renderer.renderDeviceMeta);
      sinon.assert.calledOnce(Renderer.renderTandemProfiles);
    });

    it('should call renderTherapySettings for Loop devices', () => {
      Renderer = createRenderer(data.loopMultirate);

      sinon.stub(Renderer, 'renderDeviceMeta');
      sinon.stub(Renderer, 'renderTherapySettings');

      Renderer.render();

      sinon.assert.calledOnce(Renderer.renderDeviceMeta);
      sinon.assert.calledOnce(Renderer.renderTherapySettings);
    });

    it('should call renderTherapySettings for Trio devices', () => {
      Renderer = createRenderer(data.trioMultirate);

      sinon.stub(Renderer, 'renderDeviceMeta');
      sinon.stub(Renderer, 'renderTherapySettings');

      Renderer.render();

      sinon.assert.calledOnce(Renderer.renderDeviceMeta);
      sinon.assert.calledOnce(Renderer.renderTherapySettings);
    });
  });

  describe('renderDeviceMeta', () => {
    it('should render the serial #', () => {
      Renderer.renderDeviceMeta();

      sinon.assert.calledWithMatch(Renderer.doc.text, sinon.match('123-45-678'));
    });

    it('should render the device name for Animas devices', () => {
      Renderer.renderDeviceMeta();

      sinon.assert.calledWith(Renderer.doc.text, 'Animas');
    });

    it('should render the device name for Medronic devices', () => {
      Renderer = createRenderer(data.medtronicFlatrate);
      Renderer.renderDeviceMeta();

      sinon.assert.calledWith(Renderer.doc.text, 'Medtronic');
    });

    it('should render the device name for Omnipod devices', () => {
      Renderer = createRenderer(data.omnipodMultirate);
      Renderer.renderDeviceMeta();

      sinon.assert.calledWith(Renderer.doc.text, 'OmniPod');
    });

    it('should render the device name for Equil devices', () => {
      Renderer = createRenderer(data.equilMultirate);
      Renderer.renderDeviceMeta();

      sinon.assert.calledWith(Renderer.doc.text, 'Equil');
    });

    it('should render the device name for Tandem devices', () => {
      Renderer = createRenderer(data.tandemMultirate);
      Renderer.renderDeviceMeta();

      sinon.assert.calledWith(Renderer.doc.text, 'Tandem');
    });

    describe('with a USB and a cloud device sharing the serial number', () => {
      const serial = data.tandemMultirate.deviceSerialNumber;
      const usbDevice = { id: 'tandemCIQ10003541234567', label: 'Tandem 1000354', serialNumber: serial };
      const cloudDevice = { ...usbDevice, id: `tandemCIQcloud:${serial}`, fromTandemAccount: true };

      const renderedName = (deviceId, metaDataDevices) => {
        doc = new Doc({ margin: MARGIN });
        createRenderer({ ...data.tandemMultirate, deviceId }, opts, MGDL_UNITS, metaDataDevices).renderDeviceMeta();
        return doc.text.firstCall.args[0];
      };

      _.each({ 'USB first': [usbDevice, cloudDevice], 'cloud first': [cloudDevice, usbDevice] }, (pair, order) => {
        it(`should name the device the settings came from, ${order}`, () => {
          expect(renderedName(usbDevice.id, pair)).to.equal('Tandem 1000354');
          expect(renderedName(cloudDevice.id, pair)).to.equal('Tandem 1000354 (from Tandem Account)');
        });
      });

      it('should name the device sharing the serial number when no device has the settings\' id', () => {
        expect(renderedName('otherDeviceId', [cloudDevice])).to.equal('Tandem 1000354 (from Tandem Account)');
      });
    });

    it('should reset text styles and move down when complete', () => {
      sinon.stub(Renderer, 'resetText');
      Renderer.renderWizardSettings();

      assert(Renderer.resetText.calledBefore(Renderer.doc.moveDown));
    });
  });

  describe('renderTandemProfiles', () => {
    beforeEach(() => {
      Renderer = createRenderer(data.tandemMultirate);
    });

    it('should render a section heading', () => {
      sinon.stub(Renderer, 'renderSectionHeading');

      Renderer.renderTandemProfiles();

      sinon.assert.calledWith(Renderer.renderSectionHeading, 'Profile Settings');
    });

    it('should render a table heading and table for each schedule', () => {
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.stub(Renderer, 'renderTable');

      const schedules = Renderer.latestPumpUpload.settings.basalSchedules;
      expect(schedules.length).to.equal(3);

      Renderer.renderTandemProfiles();

      // ensure it's rendering 2 table headings for each schedule (profile table and insulin settings)
      sinon.assert.callCount(Renderer.renderTableHeading, schedules.length * 2);

      // ensure it's writing the schedule name
      let activeIndex;
      _.forEach(schedules, (schedule, index) => {
        sinon.assert.calledWithMatch(Renderer.renderTableHeading, {
          text: schedule.name,
        });

        if (schedule.name === Renderer.latestPumpUpload.settings.activeSchedule) {
          activeIndex = index;
        }
      });

      // ensure it's denoting the active schedule
      expect(activeIndex).to.be.a('number');

      const activeCall = Renderer.renderTableHeading.getCall(activeIndex);
      expect(activeCall.args[0].text).to.equal(Renderer.latestPumpUpload.settings.activeSchedule);
      expect(activeCall.args[0].subText).to.equal(' Active at upload');

      // ensure it's rendering 2 tables for each schedule
      sinon.assert.callCount(Renderer.renderTable, schedules.length * 2);
    });

    it('should render an annotation for Tandem C-IQ data', () => {
      Renderer = createRenderer({ ...data.tandemFlatrate, deviceId: 'tandemCIQ123' }, opts, MGDL_UNITS);
      Renderer.renderTandemProfiles();
      sinon.assert.calledWithMatch(Renderer.doc.text, sinon.match('Tandem\'s Control-IQ Technology uses its own preset'));
    });
  });

  describe('renderTherapySettings', () => {
    beforeEach(() => {
      Renderer = createRenderer(data.loopMultirate);
    });

    it('should render a section heading with active date', () => {
      sinon.stub(Renderer, 'renderSectionHeading');
      sinon.stub(Renderer, 'renderBasalSchedule');
      sinon.stub(Renderer, 'renderTarget');
      sinon.stub(Renderer, 'renderRatio');
      sinon.stub(Renderer, 'renderSensitivity');
      sinon.stub(Renderer, 'renderInsulinSettings');
      sinon.stub(Renderer, 'renderPresetSettings');
      sinon.stub(Renderer, 'renderTherapyFootnotes');

      Renderer.renderTherapySettings();

      sinon.assert.calledWithMatch(Renderer.renderSectionHeading, {
        text: 'Therapy Settings',
        subText: sinon.match(/- Active at upload on/),
      });
    });

    it('should call all the appropriate render methods for Loop settings', () => {
      sinon.stub(Renderer, 'renderSectionHeading');
      sinon.stub(Renderer, 'renderBasalSchedule');
      sinon.stub(Renderer, 'renderTarget');
      sinon.stub(Renderer, 'renderRatio');
      sinon.stub(Renderer, 'renderSensitivity');
      sinon.stub(Renderer, 'renderInsulinSettings');
      sinon.stub(Renderer, 'renderPresetSettings');
      sinon.stub(Renderer, 'renderTherapyFootnotes');

      Renderer.renderTherapySettings();

      sinon.assert.calledOnce(Renderer.renderBasalSchedule);
      sinon.assert.calledOnce(Renderer.renderTarget);
      sinon.assert.calledOnce(Renderer.renderRatio);
      sinon.assert.calledOnce(Renderer.renderSensitivity);
      sinon.assert.calledOnce(Renderer.renderInsulinSettings);
      sinon.assert.calledOnce(Renderer.renderPresetSettings);
      sinon.assert.calledOnce(Renderer.renderTherapyFootnotes);
    });

    it('should set 3 column layout for first row of tables', () => {
      sinon.spy(Renderer, 'setLayoutColumns');
      sinon.stub(Renderer, 'renderTherapyFootnotes');

      Renderer.renderTherapySettings();

      sinon.assert.calledWithMatch(Renderer.setLayoutColumns, { count: 3 });
    });

    it('should set 2 column layout for second row of tables', () => {
      sinon.spy(Renderer, 'setLayoutColumns');
      sinon.stub(Renderer, 'renderTherapyFootnotes');

      Renderer.renderTherapySettings();

      sinon.assert.calledWithMatch(Renderer.setLayoutColumns, { count: 2 });
    });

    it('should pass columnIndex and custom heading to renderTarget for Correction Range', () => {
      sinon.stub(Renderer, 'renderSectionHeading');
      sinon.stub(Renderer, 'renderBasalSchedule');
      sinon.stub(Renderer, 'renderTarget');
      sinon.stub(Renderer, 'renderRatio');
      sinon.stub(Renderer, 'renderSensitivity');
      sinon.stub(Renderer, 'renderInsulinSettings');
      sinon.stub(Renderer, 'renderPresetSettings');
      sinon.stub(Renderer, 'renderTherapyFootnotes');

      Renderer.renderTherapySettings();

      sinon.assert.calledWithMatch(Renderer.renderTarget, {
        columnIndex: 1,
        heading: sinon.match({
          text: 'Correction Range',
        }),
      });
    });

    it('should pass rowTransform to renderInsulinSettings for footnote superscripts', () => {
      sinon.stub(Renderer, 'renderSectionHeading');
      sinon.stub(Renderer, 'renderBasalSchedule');
      sinon.stub(Renderer, 'renderTarget');
      sinon.stub(Renderer, 'renderRatio');
      sinon.stub(Renderer, 'renderSensitivity');
      sinon.stub(Renderer, 'renderInsulinSettings');
      sinon.stub(Renderer, 'renderPresetSettings');
      sinon.stub(Renderer, 'renderTherapyFootnotes');

      Renderer.renderTherapySettings();

      const insulinSettingsCall = Renderer.renderInsulinSettings.getCall(0);
      expect(insulinSettingsCall.args[2]).to.have.property('rowTransform');
      expect(insulinSettingsCall.args[2]).to.have.property('columnIndex', 1);
    });

    describe('Trio-specific behavior', () => {
      beforeEach(() => {
        Renderer = createRenderer(data.trioMultirate);
      });

      it('should use Glucose Targets heading for Trio', () => {
        sinon.stub(Renderer, 'renderSectionHeading');
        sinon.stub(Renderer, 'renderBasalSchedule');
        sinon.stub(Renderer, 'renderTarget');
        sinon.stub(Renderer, 'renderRatio');
        sinon.stub(Renderer, 'renderSensitivity');
        sinon.stub(Renderer, 'renderInsulinSettings');
        sinon.stub(Renderer, 'renderPresetSettings');

        Renderer.renderTherapySettings();

        sinon.assert.calledWithMatch(Renderer.renderTarget, {
          columnIndex: 1,
          heading: sinon.match({
            text: 'Glucose Targets',
          }),
        });
      });

      it('should not include footnote superscript in target heading for Trio', () => {
        sinon.stub(Renderer, 'renderSectionHeading');
        sinon.stub(Renderer, 'renderBasalSchedule');
        sinon.stub(Renderer, 'renderTarget');
        sinon.stub(Renderer, 'renderRatio');
        sinon.stub(Renderer, 'renderSensitivity');
        sinon.stub(Renderer, 'renderInsulinSettings');
        sinon.stub(Renderer, 'renderPresetSettings');

        Renderer.renderTherapySettings();

        const targetCall = Renderer.renderTarget.getCall(0);
        expect(targetCall.args[0].heading.subText).to.not.match(/\u00B9/);
      });

      it('should not pass rowTransform to renderInsulinSettings for Trio', () => {
        sinon.stub(Renderer, 'renderSectionHeading');
        sinon.stub(Renderer, 'renderBasalSchedule');
        sinon.stub(Renderer, 'renderTarget');
        sinon.stub(Renderer, 'renderRatio');
        sinon.stub(Renderer, 'renderSensitivity');
        sinon.stub(Renderer, 'renderInsulinSettings');
        sinon.stub(Renderer, 'renderPresetSettings');

        Renderer.renderTherapySettings();

        const insulinSettingsCall = Renderer.renderInsulinSettings.getCall(0);
        expect(insulinSettingsCall.args[2]).to.not.have.property('rowTransform');
        expect(insulinSettingsCall.args[2]).to.have.property('columnIndex', 1);
      });

      it('should not call renderTherapyFootnotes for Trio', () => {
        sinon.stub(Renderer, 'renderSectionHeading');
        sinon.stub(Renderer, 'renderBasalSchedule');
        sinon.stub(Renderer, 'renderTarget');
        sinon.stub(Renderer, 'renderRatio');
        sinon.stub(Renderer, 'renderSensitivity');
        sinon.stub(Renderer, 'renderInsulinSettings');
        sinon.stub(Renderer, 'renderPresetSettings');
        sinon.stub(Renderer, 'renderTherapyFootnotes');

        Renderer.renderTherapySettings();

        sinon.assert.notCalled(Renderer.renderTherapyFootnotes);
      });
    });
  });

  describe('renderBasalSchedule', () => {
    beforeEach(() => {
      Renderer = createRenderer(data.loopMultirate);
      Renderer.setLayoutColumns({ count: 3 });
    });

    it('should render a table heading with units', () => {
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.stub(Renderer, 'renderTable');

      Renderer.renderBasalSchedule({ columnIndex: 0 });

      sinon.assert.calledWithMatch(Renderer.renderTableHeading, {
        text: 'Basal Rates',
        subText: ' U/hr',
      });
    });

    it('should render basal rates table', () => {
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.stub(Renderer, 'renderTable');

      Renderer.renderBasalSchedule({ columnIndex: 0 });

      sinon.assert.calledOnce(Renderer.renderTable);
    });

    it('should position in the specified column', () => {
      sinon.stub(Renderer, 'goToLayoutColumnPosition');
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.stub(Renderer, 'renderTable');

      Renderer.renderBasalSchedule({ columnIndex: 2 });

      sinon.assert.calledWith(Renderer.goToLayoutColumnPosition, 2);
    });
  });

  describe('renderTherapyFootnotes', () => {
    beforeEach(() => {
      Renderer = createRenderer(data.loopMultirate);
      Renderer.setLayoutColumns({ count: 2 });
    });

    it('should render footnotes text', () => {
      Renderer.renderTherapyFootnotes();

      // Check that footnotes are rendered
      sinon.assert.calledWithMatch(Renderer.doc.text, sinon.match(/Correction Range/));
      sinon.assert.calledWithMatch(Renderer.doc.text, sinon.match(/deliver basal/));
      sinon.assert.calledWithMatch(Renderer.doc.text, sinon.match(/assumes that the insulin/));
    });

    it('should add a new page if content overlaps with footnotes area', () => {
      // Reset the addPage call count from constructor
      Renderer.doc.addPage.resetHistory();

      // Simulate content extending past where footnotes would start
      Renderer.layoutColumns.columns[0].y = Renderer.chartArea.bottomEdge - 10;
      Renderer.layoutColumns.columns[1].y = Renderer.chartArea.bottomEdge - 10;

      Renderer.renderTherapyFootnotes();

      sinon.assert.calledOnce(Renderer.doc.addPage);
    });

    it('should not add a new page if there is enough room for footnotes', () => {
      // Reset the addPage call count from constructor
      Renderer.doc.addPage.resetHistory();

      // Simulate content ending early on the page
      Renderer.layoutColumns.columns[0].y = Renderer.chartArea.topEdge + 100;
      Renderer.layoutColumns.columns[1].y = Renderer.chartArea.topEdge + 100;

      Renderer.renderTherapyFootnotes();

      sinon.assert.notCalled(Renderer.doc.addPage);
    });
  });

  describe('renderPumpSettings', () => {
    beforeEach(() => {
      Renderer = createRenderer(data.omnipodMultirate);
    });

    it('should render a section heading', () => {
      sinon.stub(Renderer, 'renderSectionHeading');
      Renderer.renderPumpSettings();
      sinon.assert.calledWith(Renderer.renderSectionHeading, 'Pump Settings');
    });

    it('should call `renderInsulinSettings` with the pump settings', () => {
      sinon.stub(Renderer, 'renderInsulinSettings');
      sinon.stub(Renderer, 'renderPresetSettings');
      Renderer.renderPumpSettings();
      sinon.assert.calledWith(Renderer.renderInsulinSettings, data.omnipodMultirate);
    });

    it('should call `renderPresetSettings` with the pump settings', () => {
      sinon.stub(Renderer, 'renderInsulinSettings');
      sinon.stub(Renderer, 'renderPresetSettings');
      Renderer.renderPumpSettings();
      sinon.assert.calledWith(Renderer.renderPresetSettings, data.omnipodMultirate);
    });

    it('should set a 2 column layout', () => {
      sinon.spy(Renderer, 'setLayoutColumns');
      Renderer.renderPumpSettings();
      sinon.assert.calledWithMatch(Renderer.setLayoutColumns, { count: 2 });
    });
  });

  describe('renderPresetSettings', () => {
    it('should render a heading and table when presets exist', () => {
      Renderer = createRenderer(data.loopMultirate);
      Renderer.layoutColumns = { activeIndex: 0 };
      sinon.stub(Renderer, 'goToLayoutColumnPosition');
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.stub(Renderer, 'renderTable');
      sinon.stub(Renderer, 'updateLayoutColumnPosition');
      sinon.stub(Renderer, 'getActiveColumnWidth').returns(300);

      Renderer.renderPresetSettings(data.loopMultirate);

      sinon.assert.calledWith(Renderer.renderTableHeading, { text: 'Presets' });
      sinon.assert.calledOnce(Renderer.renderTable);
    });

    it('should render presets with correct columns and rows for Loop devices', () => {
      Renderer = createRenderer(data.loopMultirate);
      Renderer.layoutColumns = { activeIndex: 0 };
      sinon.stub(Renderer, 'goToLayoutColumnPosition');
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.stub(Renderer, 'renderTable');
      sinon.stub(Renderer, 'updateLayoutColumnPosition');
      sinon.stub(Renderer, 'getActiveColumnWidth').returns(300);

      Renderer.renderPresetSettings(data.loopMultirate);

      const tableCall = Renderer.renderTable.getCall(0);
      const columns = tableCall.args[0];
      const rows = tableCall.args[1];

      expect(columns).to.have.length(2);
      expect(columns[0].id).to.equal('name');
      expect(columns[1].id).to.equal('value');

      expect(rows).to.have.length(2);
      expect(rows[0].name).to.equal('Pre-Meal');
      expect(rows[1].name).to.equal('Workout');
    });

    it('should not render anything when there are no presets', () => {
      Renderer = createRenderer(data.omnipodMultirate);
      Renderer.layoutColumns = { activeIndex: 0 };
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.stub(Renderer, 'renderTable');
      sinon.stub(Renderer, 'updateLayoutColumnPosition');
      sinon.stub(Renderer, 'getActiveColumnWidth').returns(300);

      Renderer.renderPresetSettings(data.omnipodMultirate);

      sinon.assert.notCalled(Renderer.renderTableHeading);
      sinon.assert.notCalled(Renderer.renderTable);
    });
  });

  describe('renderInsulinSettings', () => {
    it('should render a heading', () => {
      Renderer = createRenderer(data.tandemMultirate);
      Renderer.layoutColumns = { activeIndex: 0 };
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.stub(Renderer, 'updateLayoutColumnPosition');
      sinon.stub(Renderer, 'getActiveColumnWidth').returns(300);
      Renderer.renderInsulinSettings(data.tandemMultirate, 'Normal');
      sinon.assert.calledWith(Renderer.renderTableHeading, { text: 'Insulin Settings' });
    });

    it('should render Tandem insulin settings', () => {
      Renderer = createRenderer(data.tandemMultirate);
      Renderer.layoutColumns = { activeIndex: 0 };
      sinon.stub(Renderer, 'renderTable');
      sinon.stub(Renderer, 'updateLayoutColumnPosition');
      sinon.stub(Renderer, 'getActiveColumnWidth').returns(300);
      Renderer.renderInsulinSettings(data.tandemMultirate, 'Normal');

      sinon.assert.calledWith(Renderer.renderTable, [
        { id: 'setting', align: 'left', width: 200 }, // 2/3 of column width
        { id: 'value', align: 'right', width: 100 }, // 1/3 of column width
      ], [
        { setting: 'Max Bolus', value: '12 U' },
        { setting: 'Insulin Duration', value: '5 hrs' },
      ]);
    });

    it('should render Tandem insulin settings stored in `boluses`', () => {
      const { bolus, ...withoutBolus } = data.tandemMultirate;
      const boluses = {
        ...bolus,
        Normal: {
          amountMaximum: { units: 'Units', value: 25 },
          calculator: { enabled: true, insulin: { duration: 245, units: 'minutes' } },
          extended: { enabled: true },
        },
      };
      const settings = { ...withoutBolus, boluses };
      Renderer = createRenderer(settings);
      Renderer.layoutColumns = { activeIndex: 0 };
      sinon.stub(Renderer, 'renderTable');
      sinon.stub(Renderer, 'updateLayoutColumnPosition');
      sinon.stub(Renderer, 'getActiveColumnWidth').returns(300);
      Renderer.renderInsulinSettings(settings, 'Normal');

      sinon.assert.calledWith(Renderer.renderTable, sinon.match.array, [
        { setting: 'Max Bolus', value: '25 U' },
        { setting: 'Insulin Duration', value: '4:05 hrs' },
      ]);
    });

    it('should render non-Tandem insulin settings', () => {
      Renderer = createRenderer(data.omnipodMultirate);
      Renderer.layoutColumns = { activeIndex: 0 };
      sinon.stub(Renderer, 'renderTable');
      sinon.stub(Renderer, 'updateLayoutColumnPosition');
      sinon.stub(Renderer, 'getActiveColumnWidth').returns(300);
      Renderer.renderInsulinSettings(data.omnipodMultirate);

      sinon.assert.calledWith(Renderer.renderTable, [
        { id: 'setting', align: 'left', width: 200 }, // 2/3 of column width
        { id: 'value', align: 'right', width: 100 }, // 1/3 of column width
      ], [
        { setting: 'Max Basal Rate', value: '2.00 U/hr' },
        { setting: 'Maximum Bolus', value: '9.5 U' },
        { setting: 'Duration of Insulin Action', value: '4:05 hrs' },
      ]);
    });
  });

  describe('renderBasalSchedules', () => {
    it('should render a section heading', () => {
      sinon.stub(Renderer, 'renderSectionHeading');

      Renderer.renderBasalSchedules();

      sinon.assert.calledWith(Renderer.renderSectionHeading, 'Basal Rates');
    });

    it('should set a 3 column layout', () => {
      sinon.spy(Renderer, 'setLayoutColumns');

      Renderer.renderBasalSchedules();

      sinon.assert.calledWithMatch(Renderer.setLayoutColumns, { count: 3 });
    });

    it('should set a render a schedule in each column', () => {
      sinon.spy(Renderer, 'goToLayoutColumnPosition');

      Renderer.renderBasalSchedules();

      sinon.assert.calledWith(Renderer.goToLayoutColumnPosition, 0);
      sinon.assert.calledWith(Renderer.goToLayoutColumnPosition, 1);
      sinon.assert.calledWith(Renderer.goToLayoutColumnPosition, 2);
    });

    it('should set update the layout column position before and after rendering each table', () => {
      const singleScheduleData = _.cloneDeep(Renderer.latestPumpUpload.settings);
      singleScheduleData.basalSchedules = _.slice(singleScheduleData.basalSchedules, 0, 1);
      Renderer = createRenderer(singleScheduleData);

      sinon.spy(Renderer, 'updateLayoutColumnPosition');
      sinon.spy(Renderer, 'renderTable');

      Renderer.renderBasalSchedules();

      assert(Renderer.renderTable.calledAfter(Renderer.updateLayoutColumnPosition));
      assert(Renderer.renderTable.calledBefore(Renderer.updateLayoutColumnPosition));
    });

    it('should render a table heading and table for each schedule', () => {
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.stub(Renderer, 'renderTable');

      const schedules = Renderer.latestPumpUpload.settings.basalSchedules;
      expect(schedules.length).to.equal(3);

      Renderer.renderBasalSchedules();

      // ensure it's rendering a table heading for each schedule
      sinon.assert.callCount(Renderer.renderTableHeading, schedules.length);

      // ensure it's writing the schedule name
      let activeIndex;
      _.forEach(schedules, (schedule, index) => {
        sinon.assert.calledWithMatch(Renderer.renderTableHeading, {
          text: schedule.name,
        });

        if (schedule.name === Renderer.latestPumpUpload.settings.activeSchedule) {
          activeIndex = index;
        }
      });

      // ensure it's denoting the active schedule
      expect(activeIndex).to.be.a('number');

      const activeCall = Renderer.renderTableHeading.getCall(activeIndex);
      expect(activeCall.args[0].text).to.equal(Renderer.latestPumpUpload.settings.activeSchedule);
      expect(activeCall.args[0].note).to.equal('Active at upload');

      // ensure it's rendering a table for each schedule
      sinon.assert.callCount(Renderer.renderTable, schedules.length);
    });

    it('should reset text styles when complete', () => {
      sinon.stub(Renderer, 'resetText');
      sinon.stub(Renderer, 'updateLayoutColumnPosition');

      Renderer.renderWizardSettings();

      assert(Renderer.resetText.calledAfter(Renderer.updateLayoutColumnPosition));
    });

    context('automated basals', () => {
      it('should render the automated basal schedule if active at upload', () => {
        Renderer = createRenderer(data.medtronicAutomated);

        sinon.stub(Renderer, 'renderTableHeading');
        sinon.stub(Renderer, 'renderTable');

        const schedules = Renderer.latestPumpUpload.settings.basalSchedules;
        expect(schedules.length).to.equal(4);

        Renderer.renderBasalSchedules();

        // ensure it's rendering a table heading for each schedule, including the automated one
        sinon.assert.callCount(Renderer.renderTableHeading, schedules.length);

        // ensure it's writing the schedule name
        let activeIndex;
        _.forEach(schedules, (schedule, index) => {
          sinon.assert.calledWithMatch(Renderer.renderTableHeading, {
            text: schedule.name,
          });

          if (schedule.name === Renderer.latestPumpUpload.settings.activeSchedule) {
            activeIndex = index;
          }
        });

        // ensure it's denoting the active schedule
        expect(activeIndex).to.be.a('number');

        const activeCall = Renderer.renderTableHeading.getCall(activeIndex);
        expect(activeCall.args[0].text).to.equal('Auto Mode');
        expect(activeCall.args[0].subText).to.equal(' active at upload');

        // ensure it's only rendering a table for each non-automated schedule
        sinon.assert.callCount(Renderer.renderTable, schedules.length - 1);
      });

      it('should not render the automated basal schedule if inactive at upload', () => {
        Renderer = createRenderer(_.assign({}, data.medtronicAutomated, {
          activeSchedule: 'Standard',
        }));

        sinon.stub(Renderer, 'renderTableHeading');
        sinon.stub(Renderer, 'renderTable');

        const schedules = Renderer.latestPumpUpload.settings.basalSchedules;
        expect(schedules.length).to.equal(4);

        Renderer.renderBasalSchedules();

        // ensure it's rendering a table heading for each non-automated schedule
        sinon.assert.callCount(Renderer.renderTableHeading, schedules.length - 1);

        // ensure it's writing the schedule name
        _.forEach(schedules, (schedule) => {
          if (schedule.name === 'Auto Mode') return; // not called for the automated basal

          sinon.assert.calledWithMatch(Renderer.renderTableHeading, {
            text: schedule.name,
          });
        });

        // ensure it's only rendering a table for each non-automated schedule
        sinon.assert.callCount(Renderer.renderTable, schedules.length - 1);
      });
    });
  });

  describe('renderWizardSettings', () => {
    it('should render a unique section heading for each manufacturer', () => {
      sinon.spy(Renderer, 'renderSectionHeading');
      Renderer.renderWizardSettings();
      sinon.assert.calledWithMatch(Renderer.renderSectionHeading, 'ezCarb ezBG');

      Renderer = createRenderer(data.medtronicFlatrate);
      sinon.spy(Renderer, 'renderSectionHeading');
      Renderer.renderWizardSettings();
      sinon.assert.calledWithMatch(Renderer.renderSectionHeading, 'Bolus Wizard');

      Renderer = createRenderer(data.omnipodMultirate);
      sinon.spy(Renderer, 'renderSectionHeading');
      Renderer.renderWizardSettings();
      sinon.assert.calledWithMatch(Renderer.renderSectionHeading, 'Bolus Calculator');
    });

    it('should set a 3 column layout', () => {
      sinon.spy(Renderer, 'setLayoutColumns');

      Renderer.renderWizardSettings();

      sinon.assert.calledWithMatch(Renderer.setLayoutColumns, { count: 3 });
    });

    it('should call all the appropriate render methods for wizard settings', () => {
      sinon.stub(Renderer, 'renderSensitivity');
      sinon.stub(Renderer, 'renderTarget');
      sinon.stub(Renderer, 'renderRatio');

      Renderer.renderWizardSettings();

      sinon.assert.calledOnce(Renderer.renderSensitivity);
      sinon.assert.calledOnce(Renderer.renderTarget);
      sinon.assert.calledOnce(Renderer.renderRatio);
    });

    it('should reset text styles when complete', () => {
      sinon.stub(Renderer, 'resetText');
      sinon.stub(Renderer, 'renderRatio');

      Renderer.renderWizardSettings();

      assert(Renderer.resetText.calledAfter(Renderer.renderRatio));
    });
  });

  describe('renderWizardSetting', () => {
    const settings = {};

    beforeEach(() => {
      settings.sensitivity = sensitivity(Renderer.data, Renderer.manufacturer, Renderer.bgUnits);
      settings.target = target(Renderer.data, Renderer.manufacturer);
      settings.ratio = ratio(Renderer.data, Renderer.manufacturer);
      Renderer.setLayoutColumns({ count: 3 });
    });

    it('should render a setting in the shortest column', () => {
      sinon.stub(Renderer, 'goToLayoutColumnPosition');
      sinon.stub(Renderer, 'getShortestLayoutColumn');

      Renderer.renderWizardSetting(settings.sensitivity);

      sinon.assert.calledWith(
        Renderer.goToLayoutColumnPosition,
        Renderer.getShortestLayoutColumn()
      );
    });

    it('should get the current column width', () => {
      sinon.stub(Renderer, 'getActiveColumnWidth');

      Renderer.renderWizardSetting(settings.sensitivity);

      sinon.assert.calledOnce(Renderer.getActiveColumnWidth);
    });

    it('should render a table heading', () => {
      sinon.stub(Renderer, 'renderTableHeading');

      Renderer.renderWizardSetting(settings.sensitivity);

      sinon.assert.calledOnce(Renderer.renderTableHeading);
      sinon.assert.calledWithMatch(Renderer.renderTableHeading, { text: 'ISF' });
    });

    it('should render a table', () => {
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.stub(Renderer, 'renderTable');

      Renderer.renderWizardSetting(settings.sensitivity);

      sinon.assert.calledOnce(Renderer.renderTable);
    });

    it('should set update the layout column position before and after rendering each table', () => {
      sinon.stub(Renderer, 'renderTableHeading');
      sinon.spy(Renderer, 'updateLayoutColumnPosition');
      sinon.spy(Renderer, 'renderTable');

      Renderer.renderWizardSetting(settings.sensitivity);

      assert(Renderer.renderTable.calledAfter(Renderer.updateLayoutColumnPosition));
      assert(Renderer.renderTable.calledBefore(Renderer.updateLayoutColumnPosition));
    });
  });

  describe('renderSensitivity', () => {
    let settings;

    _.forEach(devices, device => {
      beforeEach(() => {
        Renderer = createRenderer(device.data, device.opts, device.bgUnits);
        settings = sensitivity(Renderer.data, Renderer.manufacturer, Renderer.bgUnits);
      });

      it(`should render the appropriate title and units for ${device.name} pumps`, () => {
        sinon.stub(Renderer, 'renderWizardSetting');

        Renderer.renderSensitivity(settings);

        sinon.assert.calledWithMatch(
          Renderer.renderWizardSetting,
          {
            title: settings.title,
          },
          `${Renderer.bgUnits}/U`
        );
      });
    });
  });

  describe('renderTarget', () => {
    let settings;

    _.forEach(devices, device => {
      beforeEach(() => {
        Renderer = createRenderer(device.data, device.opts, device.bgUnits);
        settings = target(Renderer.data, Renderer.manufacturer);
      });

      it(`should render the appropriate title and units for ${device.name} pumps`, () => {
        sinon.stub(Renderer, 'renderWizardSetting');

        Renderer.renderTarget(settings);

        sinon.assert.calledWithMatch(
          Renderer.renderWizardSetting,
          {
            title: settings.title,
          },
          Renderer.bgUnits
        );
      });

      it(`should render the appropriate column headers for ${device.name} pumps`, () => {
        sinon.stub(Renderer, 'renderWizardSetting');

        Renderer.renderTarget(settings);

        sinon.assert.calledWithMatch(
          Renderer.renderWizardSetting,
          {
            columns: [
              { key: 'start', label: 'Start time' },
              { key: 'columnTwo', label: settings.columns[1].label },
              { key: 'columnThree', label: settings.columns[2].label },
            ],
          }
        );
      });
    });
  });

  describe('renderRatio', () => {
    let settings;

    _.forEach(devices, device => {
      beforeEach(() => {
        Renderer = createRenderer(device.data, device.opts, device.bgUnits);
        settings = ratio(Renderer.data, Renderer.manufacturer);
      });

      it(`should render the appropriate title and units for ${device.name} pumps`, () => {
        sinon.stub(Renderer, 'renderWizardSetting');

        Renderer.renderRatio(settings);

        sinon.assert.calledWithMatch(
          Renderer.renderWizardSetting,
          {
            title: settings.title,
          },
          'g/U'
        );
      });
    });
  });
});
