/*
 * == BSD2 LICENSE ==
 * Copyright (c) 2016, Tidepool Project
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

import {
  ANIMAS,
  TANDEM,
  INSULET,
  MEDTRONIC,
  MICROTECH,
  TIDEPOOL_LOOP,
  DIY_LOOP,
  TRIO,
  pumpVocabulary,
  SLEEP,
  PHYSICAL_ACTIVITY,
  PREPRANDIAL,
  TWIIST_LOOP
} from '../../src/utils/constants';

import { types as Types } from '../../data/types';
import * as device from '../../src/utils/device';

describe('device utility functions', () => {
  describe('getLatestPumpUpload', () => {
    it('should return a pump with proper data', () => {
      const data = [
        {
          deviceTags: ['bgm'],
          source: 'BGM',
        },
        {
          deviceTags: ['insulin-pump'],
          source: TANDEM,
        },
        {
          deviceTags: ['insulin-pump', 'bgm'],
          source: INSULET,
        },
        {
          deviceTags: ['cgm'],
          source: 'CGM',
        },
      ];

      expect(device.getLatestPumpUpload(data)).to.eql(data[2]);
    });

    it('should return `undefined` without proper data', () => {
      const patientData = {
        grouped: {
          pumpSettings: [],
        },
      };

      expect(device.getLatestPumpUpload(patientData)).to.equal(undefined);
      expect(device.getLatestPumpUpload([])).to.equal(undefined);
    });
  });

  describe('getLastManualBasalSchedule', () => {
    it('should return the `scheduleName` prop of the latest scheduled basal when available', () => {
      const data = [
        new Types.Basal({ deliveryType: 'automated', scheduleName: 'Auto 1' }),
        new Types.Basal({ deliveryType: 'scheduled', scheduleName: 'Manual 1' }),
        new Types.Basal({ deliveryType: 'automated', scheduleName: 'Auto 1' }),
      ];
      expect(device.getLastManualBasalSchedule(data)).to.equal('Manual 1');
    });

    it('should return `undefined` when no scheduled basal available', () => {
      const data = [
        new Types.Basal({ deliveryType: 'automated', scheduleName: 'Auto 1' }),
        new Types.Basal({ deliveryType: 'automated', scheduleName: 'Auto 1' }),
      ];
      expect(device.getLastManualBasalSchedule(data)).to.be.undefined;
    });
  });

  describe('isDIYLoop', () => {
    it('should return `true` for a matching pattern within `origin.name`', () => {
      const datum = { origin: { name: 'com.12345.loopkit.Loop.xyz' } };
      const datum2 = { origin: { name: 'com.loopkit.Loop' } };
      expect(device.isDIYLoop(datum)).to.be.true;
      expect(device.isDIYLoop(datum2)).to.be.true;
    });

    it('should return `false` for a non-matching pattern within `origin.name`', () => {
      const datum = { origin: { name: 'org.loopkit.Loop' } };
      expect(device.isDIYLoop(datum)).to.be.false;
    });

    it('should return `true` for a matching pattern within `client.name`', () => {
      const datum = { client: { name: 'com.12345.loopkit.Loop.xyz' } };
      const datum2 = { client: { name: 'com.loopkit.Loop' } };
      expect(device.isDIYLoop(datum)).to.be.true;
      expect(device.isDIYLoop(datum2)).to.be.true;
    });

    it('should return `false` for a non-matching pattern within `client.name`', () => {
      const datum = { client: { name: 'org.loopkit.Loop' } };
      expect(device.isDIYLoop(datum)).to.be.false;
    });
  });

  describe('isTrio', () => {
    it('should return `true` for a matching pattern within `origin.name`', () => {
      const datum = { origin: { name: 'org.nightscout.Trio' } };
      const datum2 = { origin: { name: 'org.nightscout.Trio.xyz' } };
      expect(device.isTrio(datum)).to.be.true;
      expect(device.isTrio(datum2)).to.be.true;
    });

    it('should return `false` for a non-matching pattern within `origin.name`', () => {
      const datum = { origin: { name: 'com.nightscout.Trio' } };
      const datum2 = { origin: { name: 'com.loopkit.Loop' } };
      expect(device.isTrio(datum)).to.be.false;
      expect(device.isTrio(datum2)).to.be.false;
    });

    it('should return `true` for a matching pattern within `client.name`', () => {
      const datum = { client: { name: 'org.nightscout.Trio' } };
      expect(device.isTrio(datum)).to.be.true;
    });

    it('should return `false` for a non-matching pattern within `client.name`', () => {
      const datum = { client: { name: 'com.nightscout.Trio' } };
      expect(device.isTrio(datum)).to.be.false;
    });

    it('should return `true` for a datum with `tags.trio` set', () => {
      const datum = { tags: { trio: true } };
      expect(device.isTrio(datum)).to.be.true;
    });

    it('should return `false` for a datum with `tags.trio` not set', () => {
      const datum = { tags: { loop: true } };
      expect(device.isTrio(datum)).to.be.false;
    });
  });

  describe('isTidepoolLoop', () => {
    it('should return `true` for a matching pattern within `origin.name`', () => {
      const datum = { origin: { name: 'org.tidepool.palmtree.Loop' } };
      const datum2 = { origin: { name: 'org.tidepool.Loop' } };
      expect(device.isTidepoolLoop(datum)).to.be.true;
      expect(device.isTidepoolLoop(datum2)).to.be.true;
    });

    it('should return `false` for a non-matching pattern within `origin.name`', () => {
      const datum = { origin: { name: 'com.tidepool.Loop' } };
      expect(device.isTidepoolLoop(datum)).to.be.false;
    });

    it('should return `true` for a matching pattern within `client.name`', () => {
      const datum = { client: { name: 'org.tidepool.palmtree.Loop' } };
      const datum2 = { client: { name: 'org.tidepool.Loop' } };
      expect(device.isTidepoolLoop(datum)).to.be.true;
      expect(device.isTidepoolLoop(datum2)).to.be.true;
    });

    it('should return `false` for a non-matching pattern within `client.name`', () => {
      const datum = { client: { name: 'com.tidepool.Loop' } };
      expect(device.isTidepoolLoop(datum)).to.be.false;
    });
  });

  describe('isTwiistLoop', () => {
    it('should return `true` for an upload matching pattern within `client.name` and a major version above 2', () => {
      const datum = { type: 'upload', client: { name: 'com.sequelmedtech.tidepool-service', version: '2.0.0' } };
      const datum2 = { type: 'upload', client: { name: 'com.sequelmedtech.tidepool-service', version: '4.10.30' } };
      expect(device.isTwiistLoop(datum)).to.be.true;
      expect(device.isTwiistLoop(datum2)).to.be.true;
    });

    it('should return `false` for an upload with non-matching pattern within `client.name`', () => {
      const datum = { type: 'upload', client: { name: 'com.tidepool.Loop', version: '2.0.0' } };
      expect(device.isTwiistLoop(datum)).to.be.false;
    });

    it('should return `false` for an upload with client major version below 2', () => {
      const datum = { type: 'upload', client: { name: 'com.sequelmedtech.tidepool-service', version: '1.9.9' } };
      expect(device.isTwiistLoop(datum)).to.be.false;
    });

    it('should return `true` for a non-upload data types with matching `origin.name` for Twiist Loop', () => {
      const foodDatum = { type: 'food', origin: { name: 'com.dekaresearch.twiist' } };
      const bolusDatum = { type: 'bolus', origin: { name: 'com.dekaresearch.twiist' } };
      const arbitraryDatum = { origin: { name: 'com.dekaresearch.twiist' } };
      expect(device.isTwiistLoop(foodDatum)).to.be.true;
      expect(device.isTwiistLoop(bolusDatum)).to.be.true;
      expect(device.isTwiistLoop(arbitraryDatum)).to.be.true;
    });

    it('should return `false` for a non-upload data types without matching `origin.name` for Twiist Loop', () => {
      const wrongFoodDatum = { type: 'food', origin: { name: 'com.dekaresearch.twiis' } };
      const wrongBolusDatum = { type: 'bolus', origin: { name: 'com.dekaesearch.twist' } };
      const wrongArbitraryDatum = { origin: { name: 'co.dekaresearch.twiist' }, client: { name: 'com.sequelmedtech.tidepool-service', version: '1.9.9' } };
      expect(device.isTwiistLoop(wrongFoodDatum)).to.be.false;
      expect(device.isTwiistLoop(wrongBolusDatum)).to.be.false;
      expect(device.isTwiistLoop(wrongArbitraryDatum)).to.be.false;
    });
  });

  describe('isControlIQ', () => {
    it('should return `true` for a deviceId starting with tandemCIQ', () => {
      const datum = { deviceId: 'tandemCIQ123456' };
      expect(device.isControlIQ(datum)).to.be.true;
    });

    it('should return `false` for a deviceId not starting with tandemCIQ', () => {
      const datum = { deviceId: 'tandem123456' };
      expect(device.isControlIQ(datum)).to.be.false;
    });

    it('should return `false` for a datum without a deviceId', () => {
      const datum = {};
      expect(device.isControlIQ(datum)).to.be.false;
    });
  });

  describe('isLibreViewAPI', () => {
    it('should return `true` for a matching `origin.name`', () => {
      const nonMatching = { origin: { name: 'org.tidepool.abbott.libreview.partner.api.other' } };
      const matching = { origin: { name: 'org.tidepool.abbott.libreview.partner.api' } };
      expect(device.isLibreViewAPI(matching)).to.be.true;
      expect(device.isLibreViewAPI(nonMatching)).to.be.false;
    });

    it('should return `true` for a matching `client.name`', () => {
      const nonMatching = { client: { name: 'org.tidepool.abbott.libreview.partner.api.other' } };
      const matching = { client: { name: 'org.tidepool.abbott.libreview.partner.api' } };
      expect(device.isLibreViewAPI(matching)).to.be.true;
      expect(device.isLibreViewAPI(nonMatching)).to.be.false;
    });
  });

  describe('isLoop', () => {
    it('should return `true` for a matching pattern within `origin.name` for DIY Loop or Tidepool Loop', () => {
      const diyLoop = { origin: { name: 'com.loopkit.Loop' } };
      const tidepoolLoop = { origin: { name: 'org.tidepool.Loop' } };
      expect(device.isLoop(diyLoop)).to.be.true;
      expect(device.isLoop(tidepoolLoop)).to.be.true;
    });

    it('should return `false` for a non-matching pattern within `origin.name`', () => {
      const diyLoopBad = { origin: { name: 'org.loopkit.Loop' } };
      const tidepoolLoopBad = { origin: { name: 'com.tidepool.Loop' } };
      expect(device.isLoop(diyLoopBad)).to.be.false;
      expect(device.isLoop(tidepoolLoopBad)).to.be.false;
    });

    it('should return `true` for a matching pattern within `client.name` for DIY Loop or Tidepool Loop', () => {
      const diyLoop = { client: { name: 'com.loopkit.Loop' } };
      const tidepoolLoop = { client: { name: 'org.tidepool.Loop' } };
      expect(device.isLoop(diyLoop)).to.be.true;
      expect(device.isLoop(tidepoolLoop)).to.be.true;
    });

    it('should return `true` for a datum tagged as "loop"', () => {
      const loopTaggedDatum = { tags: { loop: true } };
      expect(device.isLoop(loopTaggedDatum)).to.be.true;
    });

    it('should return `false` for a non-matching pattern within `client.name`', () => {
      const diyLoopBad = { client: { name: 'org.loopkit.Loop' } };
      const tidepoolLoopBad = { client: { name: 'com.tidepool.Loop' } };
      expect(device.isLoop(diyLoopBad)).to.be.false;
      expect(device.isLoop(tidepoolLoopBad)).to.be.false;
    });

    it('should return `true` for an upload datum matching pattern within `client.name` for Twiist Loop and version above 2', () => {
      const twiistLoop = { client: { name: 'com.sequelmedtech.tidepool-service', version: '2.0.0' }, type: 'upload' };
      expect(device.isLoop(twiistLoop)).to.be.true;
    });

    it('should return `false` for a upload datum matching pattern within `client.name` for Twiist Loop and version below 2', () => {
      const twiistLoop = { client: { name: 'com.sequelmedtech.tidepool-service', version: '1.0.0' }, type: 'upload' };
      expect(device.isLoop(twiistLoop)).to.be.false;
    });

    it('should return `true` for non-upload datum matching pattern within `origin.name` for Twiist Loop', () => {
      const twiistLoop = { origin: { name: 'com.dekaresearch.twiist' } };
      expect(device.isLoop(twiistLoop)).to.be.true;
    });

    it('should return `false` for non-upload datum not matching pattern within `origin.name` for Twiist Loop', () => {
      const twiistLoop = { origin: { name: 'com.dekaresearch.twist' } };
      expect(device.isLoop(twiistLoop)).to.be.false;
    });
  });

  describe('isDexcom', () => {
    it('should return `true` for a datum tagged as "dexcom"', () => {
      const dexcomTaggedDatum = { tags: { dexcom: true } };
      expect(device.isDexcom(dexcomTaggedDatum)).to.be.true;
    });

    it('should return `true` for a matching `origin.name`', () => {
      const matching = { origin: { name: 'org.tidepool.oauth.dexcom.fetch' } };
      expect(device.isDexcom(matching)).to.be.true;
    });

    it('should return `true` for a matching `client.name`', () => {
      const matching = { client: { name: 'org.tidepool.oauth.dexcom.fetch' } };
      expect(device.isDexcom(matching)).to.be.true;
    });

    it('should return `true` for a datum with Dexcom as manufacturer', () => {
      const matching = { deviceManufacturers: ['Dexcom'] };
      expect(device.isDexcom(matching)).to.be.true;
    });

    it('should return `false` for a non-matching `origin.name`', () => {
      const nonMatching = { origin: { name: 'org.tidepool.oauth.dexcom.fetcher' } };
      expect(device.isDexcom(nonMatching)).to.be.false;
    });

    it('should return `false` for a non-matching `client.name`', () => {
      const nonMatching = { client: { name: 'org.tidepool.oauth.dexcom.fetcher' } };
      expect(device.isDexcom(nonMatching)).to.be.false;
    });

    it('should return `false` for a datum without Dexcom as manufacturer', () => {
      const nonMatching = { deviceManufacturers: ['NotDexcom'] };
      expect(device.isDexcom(nonMatching)).to.be.false;
    });
  });

  describe('isAutomatedBasalDevice', () => {
    it('should return `true` for an upload record for a pump with automated basal delivery capabilities', () => {
      expect(device.isAutomatedBasalDevice(MEDTRONIC, {}, '1780')).to.be.true;
      expect(device.isAutomatedBasalDevice('tandem', { deviceId: 'tandemCIQ123456' })).to.be.true;
      expect(device.isAutomatedBasalDevice('tidepool loop', { origin: { name: 'org.tidepool.Loop' } })).to.be.true;
      expect(device.isAutomatedBasalDevice('diy loop', { origin: { name: 'com.loopkit.Loop' } })).to.be.true;
      expect(device.isAutomatedBasalDevice('trio', { origin: { name: 'org.nightscout.Trio' } })).to.be.true;
      expect(device.isAutomatedBasalDevice('twiist', { origin: { name: 'com.dekaresearch.twiist' } })).to.be.true;
    });

    it('should return `false` for an upload record for a pump without automated basal delivery capabilities', () => {
      expect(device.isAutomatedBasalDevice(MEDTRONIC, {}, '723')).to.be.false;
    });
  });

  describe('isAutomatedBolusDevice', () => {
    it('should return `true` for an upload record for a pump with automated bolus delivery capabilities', () => {
      expect(device.isAutomatedBolusDevice('tandem', { deviceId: 'tandemCIQ123456' })).to.be.true;
      expect(device.isAutomatedBolusDevice('diy loop', { origin: { name: 'com.loopkit.Loop' } })).to.be.true;
      expect(device.isAutomatedBolusDevice('trio', { origin: { name: 'org.nightscout.Trio' } })).to.be.true;
    });

    it('should return `false` for an upload record for a pump without automated bolus delivery capabilities', () => {
      expect(device.isAutomatedBolusDevice('tandem', { deviceId: 'tandem123456' })).to.be.false;
      expect(device.isAutomatedBolusDevice('tidepool loop', { origin: { name: 'org.tidepool.Loop' } })).to.be.false;
      expect(device.isAutomatedBolusDevice('twiist', { origin: { name: 'com.dekaresearch.twist' } })).to.be.false;
    });
  });

  describe('isSettingsOverrideDevice', () => {
    it('should return `true` for an upload record for a pump with settings override capabilities', () => {
      expect(device.isSettingsOverrideDevice('tandem', { deviceId: 'tandemCIQ123456' })).to.be.true;
      expect(device.isSettingsOverrideDevice('tidepool loop', { origin: { name: 'org.tidepool.Loop' } })).to.be.true;
      expect(device.isSettingsOverrideDevice('diy loop', { origin: { name: 'com.loopkit.Loop' } })).to.be.true;
      expect(device.isSettingsOverrideDevice('twiist', { origin: { name: 'com.dekaresearch.twiist' } })).to.be.true;
    });

    it('should return `false` for an upload record for a pump without settings override capabilities', () => {
      expect(device.isSettingsOverrideDevice('tandem', { deviceId: 'tandem123456' })).to.be.false;
      expect(device.isSettingsOverrideDevice('trio', { origin: { name: 'org.nightscout.Trio' } })).to.be.false;
    });
  });

  describe('isOneButtonBolusDevice', () => {
    it('should return `true` for an upload record for a pump with one-button bolus capabilities', () => {
      expect(device.isOneButtonBolusDevice('twiist', { origin: { name: 'com.dekaresearch.twiist' } })).to.be.true;
      expect(device.isOneButtonBolusDevice('tandem', { deviceId: 'tandem123456' })).to.be.true;
      expect(device.isOneButtonBolusDevice('tandem', { deviceId: 'tandemCIQ123456' })).to.be.true;
      expect(device.isOneButtonBolusDevice('tandem', {})).to.be.true;
      expect(device.isOneButtonBolusDevice('medtronic', { deviceId: 'MMT-1780:123456' })).to.be.true;
    });

    it('should return `false` for an upload record for a pump without one-button bolus capabilities', () => {
      expect(device.isOneButtonBolusDevice('medtronic', { deviceId: 'MedT-723-123456' })).to.be.false;
      expect(device.isOneButtonBolusDevice('medtronic', {})).to.be.false;
      expect(device.isOneButtonBolusDevice('insulet', { deviceId: 'InsOmn-123456' })).to.be.false;
    });
  });

  describe('isPreOneButtonBolusUpload', () => {
    const uploaderUpload = version => ({ type: 'upload', client: { name: 'org.tidepool.uploader', version } });

    it('should return `true` for a Tidepool Uploader upload from a version that predates one-button bolus tagging', () => {
      expect(device.isPreOneButtonBolusUpload(uploaderUpload('2.68.0'))).to.be.true;
      expect(device.isPreOneButtonBolusUpload(uploaderUpload('2.68.0-one-button-bolus.1'))).to.be.true;
      expect(device.isPreOneButtonBolusUpload(uploaderUpload('1.99.0'))).to.be.true;
    });

    it('should return `true` for a Tidepool Uploader upload with a missing or unparseable version', () => {
      expect(device.isPreOneButtonBolusUpload({ type: 'upload', client: { name: 'org.tidepool.uploader' } })).to.be.true;
      expect(device.isPreOneButtonBolusUpload(uploaderUpload('unknown'))).to.be.true;
    });

    it('should return `false` for a tagging Tidepool Uploader version, a non-uploader client, or an upload without a client', () => {
      expect(device.isPreOneButtonBolusUpload(uploaderUpload('2.69.0'))).to.be.false;
      expect(device.isPreOneButtonBolusUpload(uploaderUpload('2.69.0-one-button-bolus.1'))).to.be.false;
      expect(device.isPreOneButtonBolusUpload(uploaderUpload('2.69-rc.1'))).to.be.false;
      expect(device.isPreOneButtonBolusUpload(uploaderUpload('3.0.0'))).to.be.false;
      expect(device.isPreOneButtonBolusUpload({ type: 'upload', client: { name: 'com.sequelmedtech.tidepool-service', version: '2.0.0' } })).to.be.false;
      expect(device.isPreOneButtonBolusUpload({})).to.be.false;
    });
  });

  describe('isOneMinCGMSampleIntervalDevice', () => {
    it('should return `true` for an upload record for a device upload with one minute cgm interval capabilities', () => {
      expect(device.isOneMinCGMSampleIntervalDevice({ type: 'upload', client: { name: 'com.sequelmedtech.tidepool-service', version: '2.0.0' } })).to.be.true;
      expect(device.isOneMinCGMSampleIntervalDevice({ origin: { name: 'com.dekaresearch.twiist' } })).to.be.true;
    });

    it('should return `false` for an upload record for a device upload without one minute cgm interval capabilities', () => {
      expect(device.isOneMinCGMSampleIntervalDevice({ deviceId: 'tandem123456' })).to.be.false;
      expect(device.isOneMinCGMSampleIntervalDevice({ deviceId: 'tandemCIQ123456' })).to.be.false;
      expect(device.isOneMinCGMSampleIntervalDevice({ origin: { name: 'org.tidepool.Loop' } })).to.be.false;
      expect(device.isOneMinCGMSampleIntervalDevice({ origin: { name: 'com.loopkit.Loop' } })).to.be.false;
    });
  });

  describe('getSettingsOverrides', () => {
    it('should return a pump settings overrides list by manufacturer, with default fallback for manufacturer', () => {
      expect(device.getSettingsOverrides(TANDEM)).to.have.members([SLEEP, PHYSICAL_ACTIVITY]);
      expect(device.getSettingsOverrides(TIDEPOOL_LOOP)).to.have.members([PREPRANDIAL, PHYSICAL_ACTIVITY]);
      expect(device.getSettingsOverrides(TWIIST_LOOP)).to.have.members([PREPRANDIAL, PHYSICAL_ACTIVITY]);
      expect(device.getSettingsOverrides(DIY_LOOP)).to.have.members([PREPRANDIAL]);
      expect(device.getSettingsOverrides(undefined)).to.have.members([SLEEP, PREPRANDIAL, PHYSICAL_ACTIVITY]);
    });
  });

  describe('getPumpVocabulary', () => {
    it('should return a pump terminology vocabulary, with default fallbacks for missing keys', () => {
      const manufacturers = [
        ANIMAS,
        INSULET,
        MEDTRONIC,
        TANDEM,
        TIDEPOOL_LOOP,
        DIY_LOOP,
        TRIO,
        MICROTECH,
        'default',
      ];

      _.forEach(manufacturers, manufacturer => {
        expect(device.getPumpVocabulary(manufacturer)).to.have.all.keys([
          'reservoirChange',
          'tubingPrime',
          'cannulaPrime',
          'automatedBolus',
          'automatedDelivery',
          'automatedSuspend',
          'automatedModeExited',
          'scheduledDelivery',
          'settingsOverride',
          'sleep',
          'physicalActivity',
          'preprandial',
          'maxBolus',
          'maxBasal',
          'insulinDuration',
          'oneButtonBolus',
          'no_delivery',
          'auto_off',
          'no_insulin',
          'no_power',
          'occlusion',
          'over_limit',
          'pump_shutdown',
          'intermediate',
          'long',
          'rapid',
          'short',
        ]);
      });

      // Medtronic and Tandem should have their own unique key for automated basal delivery
      expect(device.getPumpVocabulary(MEDTRONIC).automatedDelivery).to.equal(pumpVocabulary[MEDTRONIC].automatedDelivery);
      expect(device.getPumpVocabulary(TANDEM).automatedDelivery).to.equal(pumpVocabulary[TANDEM].automatedDelivery);

      // Animas, Tandem, and Insulet should fall back to a default value
      expect(pumpVocabulary[ANIMAS].automatedDelivery).to.be.undefined;
      expect(device.getPumpVocabulary(ANIMAS).automatedDelivery).to.equal(pumpVocabulary.default.automatedDelivery);

      expect(pumpVocabulary[INSULET].automatedDelivery).to.be.undefined;
      expect(device.getPumpVocabulary(INSULET).automatedDelivery).to.equal(pumpVocabulary.default.automatedDelivery);
    });
  });

  describe('getUppercasedManufacturer', () => {
    it('should an uppercased manufacturer name, with special handling for "diy"', () => {
      expect(device.getUppercasedManufacturer('tandem')).to.equal('Tandem');
      expect(device.getUppercasedManufacturer('tidepool loop')).to.equal('Tidepool Loop');
      expect(device.getUppercasedManufacturer('diy loop')).to.equal('DIY Loop');
      expect(device.getUppercasedManufacturer('trio')).to.equal('Trio');
    });
  });

  describe('manufacturerKey', () => {
    it('should normalize a manufacturer name to its lookup key', () => {
      expect(device.manufacturerKey('Tidepool Loop')).to.equal('tidepool loop');
      expect(device.manufacturerKey('Tandem')).to.equal('tandem');
      expect(device.manufacturerKey('DIY Loop')).to.equal('diy loop');
    });

    it('should fold case only, leaving separators intact', () => {
      expect(device.manufacturerKey('t:slim X2')).to.equal('t:slim x2');
      expect(device.manufacturerKey('Medtronic-600')).to.equal('medtronic-600');
      expect(device.manufacturerKey('twiist 2.0')).to.equal('twiist 2.0');
    });

    it('should return an empty string for a missing manufacturer', () => {
      expect(device.manufacturerKey()).to.equal('');
      expect(device.manufacturerKey(undefined)).to.equal('');
    });
  });

  describe('getDeviceName', () => {
    it('returns the device friendly name if it exists', () => {
      const deviceObject = { deviceName: 'Cooltec Alpha Super Ultra', label: 'Cooltec Alpha A1', id: 'cool-c-a1' };
      expect(device.getDeviceName(deviceObject)).to.equal('Cooltec Alpha Super Ultra');
    });

    it('returns the device label if device friendly name doesn\'t exist', () => {
      const deviceObject = { label: 'Cooltec Alpha A1', id: 'cool-c-a1' };
      expect(device.getDeviceName(deviceObject)).to.equal('Cooltec Alpha A1');
    });

    it('returns the device label if device friendly name is `Unknown`', () => {
      const deviceObject = { deviceName: 'Unknown', label: 'Cooltec Alpha A1', id: 'cool-c-a1' };
      expect(device.getDeviceName(deviceObject)).to.equal('Cooltec Alpha A1');
    });

    it('returns the device id if label doesn\'t exist', () => {
      const deviceObject = { deviceName: 'Unknown', id: 'cool-c-a1' };
      expect(device.getDeviceName(deviceObject)).to.equal('cool-c-a1');
    });

    it('returns null if id doesn\'t exist', () => {
      const deviceObject = { foo: 'bar' };
      expect(device.getDeviceName(deviceObject)).to.be.null;
    });

    describe('Tandem serial numbers', () => {
      const label = 'Tandem 1000354';
      const pump = { id: 'tandemCIQ10003541234567', label, serialNumber: '1234567' };
      const replacement = { id: 'tandemCIQ10003547654321', label, serialNumber: '7654321' };

      it('appends the serial number when another listed device has the same name', () => {
        expect(device.getDeviceName(pump, { devices: [pump, replacement] }))
          .to.equal('Tandem 1000354 (Serial #: 1234567)');

        const cloud = { label: 'Tandem Mobi', fromTandemAccount: true };
        const cloudPump = { ...cloud, id: 'tandemCIQcloud:pumper-id:1234567', serialNumber: '1234567' };
        const cloudReplacement = { ...cloud, id: 'tandemCIQcloud:pumper-id:7654321', serialNumber: '7654321' };
        expect(device.getDeviceName(cloudPump, { devices: [cloudPump, cloudReplacement] }))
          .to.equal('Tandem Mobi (from Tandem Account) (Serial #: 1234567)');
      });

      it('compares the names shown, so friendly names decide a clash over labels', () => {
        const named = { ...pump, deviceName: 'My Pump' };
        const otherNamed = { ...replacement, label: 'Tandem 1004000', deviceName: 'My Pump' };
        expect(device.getDeviceName(named, { devices: [named, otherNamed] })).to.equal('My Pump (Serial #: 1234567)');
        expect(device.getDeviceName(named, { devices: [named, replacement] })).to.equal('My Pump'); // no label clash
      });

      it('does not append the serial number when no other listed device has the same name', () => {
        expect(device.getDeviceName(pump)).to.equal(label);
        expect(device.getDeviceName(pump, { devices: [pump] })).to.equal(label);
        expect(device.getDeviceName(pump, { devices: [pump, { ...replacement, label: 'Tandem 1004000' }] })).to.equal(label);
      });

      it('does not append a missing or `Unknown` serial number', () => {
        const noSerial = _.omit(pump, 'serialNumber');
        const unknownSerial = { ...pump, serialNumber: 'Unknown' };
        expect(device.getDeviceName(noSerial, { devices: [noSerial, replacement] })).to.equal(label);
        expect(device.getDeviceName(unknownSerial, { devices: [unknownSerial, replacement] })).to.equal(label);
      });

      it('does not append the serial number for non-Tandem devices', () => {
        const cooltec = { label: 'Cooltec Alpha A1', id: 'cool-c-a1', serialNumber: '1234567' };
        const otherCooltec = { label: 'Cooltec Alpha A1', id: 'cool-c-a2', serialNumber: '7654321' };
        expect(device.getDeviceName(cooltec, { devices: [cooltec, otherCooltec] })).to.equal('Cooltec Alpha A1');
      });
    });

    describe('Tandem pumps with a pre-Control-IQ entry', () => {
      const label = 'Tandem 1000354';
      const preCIQ = { id: 'tandem10003541234567', label, serialNumber: '1234567' };
      const pump = { id: 'tandemCIQ10003541234567', label, serialNumber: '1234567' };

      it('appends "(Control-IQ)" instead of the serial number', () => {
        const devices = [preCIQ, pump];
        expect(device.getDeviceName(pump, { devices })).to.equal('Tandem 1000354 (Control-IQ)');
        expect(device.getDeviceName(preCIQ, { devices })).to.equal('Tandem 1000354');
      });

      it('appends "(Control-IQ)" to a cloud pump with a pre-Control-IQ cloud entry', () => {
        const cloud = { label: 'Tandem Mobi', fromTandemAccount: true, serialNumber: '1234567' };
        const cloudPreCIQ = { ...cloud, id: 'tandemcloud:pumper-id:1234567' };
        const cloudPump = { ...cloud, id: 'tandemCIQcloud:pumper-id:1234567' };
        expect(device.getDeviceName(cloudPump, { devices: [cloudPreCIQ, cloudPump] }))
          .to.equal('Tandem Mobi (from Tandem Account) (Control-IQ)');
      });

      it('does not append "(Control-IQ)" for another pump\'s pre-Control-IQ entry', () => {
        const otherPreCIQ = { id: 'tandem10003547654321', label, serialNumber: '7654321' };
        expect(device.getDeviceName(pump, { devices: [otherPreCIQ, pump] })).to.equal('Tandem 1000354 (Serial #: 1234567)');
      });
    });

    describe('Tandem pumps from a Tandem Account', () => {
      const cloudPump = { id: 'tandemCIQcloud:pumper-id:1234567', label: 'Tandem 1000354', fromTandemAccount: true };

      it('appends "(from Tandem Account)" to the friendly name', () => {
        expect(device.getDeviceName({ ...cloudPump, deviceName: 'Tandem t:slim X2' }))
          .to.equal('Tandem t:slim X2 (from Tandem Account)');
      });

      it('appends "(from Tandem Account)" to the label when there is no friendly name', () => {
        expect(device.getDeviceName(cloudPump)).to.equal('Tandem 1000354 (from Tandem Account)');
      });
    });
  });

  describe('getDeviceNames', () => {
    const label = 'Tandem 1000354';

    it('keeps two Tandem pumps with the same name apart by serial number', () => {
      const devices = [
        { id: 'tandemCIQ10003541234567', label, serialNumber: '1234567' },
        { id: 'tandemCIQ10003547654321', label, serialNumber: '7654321' },
      ];

      expect(device.getDeviceNames(devices)).to.eql([
        'Tandem 1000354 (Serial #: 1234567)',
        'Tandem 1000354 (Serial #: 7654321)',
      ]);
    });

    it('leaves the serial number off a Tandem pump whose name is unique', () => {
      const devices = [
        { id: 'tandemCIQ10003541234567', label, serialNumber: '1234567' },
        { id: 'tandemCIQcloud:pumper-id:7654321', label: 'Tandem Mobi', fromTandemAccount: true, serialNumber: '7654321' },
      ];

      expect(device.getDeviceNames(devices)).to.eql([label, 'Tandem Mobi (from Tandem Account)']);
    });

    it('keeps the same pump\'s Tandem Account and uploader entries apart without serial numbers', () => {
      const devices = [
        { id: 'tandemCIQcloud:pumper-id:1234567', deviceName: 'Tandem t:slim X2', fromTandemAccount: true, serialNumber: '1234567' },
        { id: 'tandemCIQ10003541234567', deviceName: 'Tandem t:slim X2', serialNumber: '1234567' },
      ];

      expect(device.getDeviceNames(devices)).to.eql(['Tandem t:slim X2 (from Tandem Account)', 'Tandem t:slim X2']);
    });

    it('returns one name for devices with the same name', () => {
      const devices = [
        { id: 'cool-c-a1', label: 'Cooltec Alpha A1' },
        { id: 'cool-c-a2', label: 'Cooltec Alpha A1' },
      ];

      expect(device.getDeviceNames(devices)).to.eql(['Cooltec Alpha A1']);
    });

    it('keeps a pump\'s pre-Control-IQ and Control-IQ entries apart', () => {
      const devices = [
        { id: 'tandem10003541234567', label, serialNumber: '1234567' },
        { id: 'tandemCIQ10003541234567', label, serialNumber: '1234567' },
      ];

      expect(device.getDeviceNames(devices)).to.eql([label, 'Tandem 1000354 (Control-IQ)']);
    });

    it('returns an empty list for an empty or missing device list', () => {
      expect(device.getDeviceNames([])).to.eql([]);
      expect(device.getDeviceNames()).to.eql([]);
    });
  });

  describe('deriveLabel', () => {
    it('returns the deviceId when no upload is provided', () => {
      expect(device.deriveLabel('SomeDeviceId', null)).to.equal('SomeDeviceId');
    });

    it('returns "Dexcom API" for a continuous Dexcom-manufactured upload', () => {
      const upload = { dataSetType: 'continuous', deviceManufacturers: ['Dexcom'] };
      expect(device.deriveLabel('Dexcom-XXX', upload)).to.equal('Dexcom (from Dexcom Account)');
    });

    it('returns "FreeStyle Libre (from LibreView)" for a continuous Abbott-manufactured upload', () => {
      const upload = { dataSetType: 'continuous', deviceManufacturers: ['Abbott'] };
      expect(device.deriveLabel('AbbottFreeStyleLibre-XXX', upload)).to.equal('FreeStyle Libre (from LibreView)');
    });

    it('returns "twiist" for a continuous Sequel-manufactured upload', () => {
      const upload = { dataSetType: 'continuous', deviceManufacturers: ['Sequel'] };
      expect(device.deriveLabel('twiist-XXX', upload)).to.equal('twiist');
    });

    it('joins manufacturer and model for non-special-cased uploads', () => {
      const upload = { deviceManufacturers: ['Tandem'], deviceModel: '12345' };
      expect(device.deriveLabel('tandem12345', upload)).to.equal('Tandem 12345');
    });

    it('uses model alone when manufacturer is missing', () => {
      const upload = { deviceModel: '12345' };
      expect(device.deriveLabel('tandem12345', upload)).to.equal('12345');
    });

    it('returns "Trio" when manufacturer/model are absent and origin matches Trio', () => {
      const upload = { origin: { name: 'org.nightscout.Trio' } };
      expect(device.deriveLabel('MyTrio123', upload)).to.equal('Trio');
    });

    it('falls back to the deviceId when no manufacturer/model/Trio signal is present', () => {
      expect(device.deriveLabel('MysteryDevice', {})).to.equal('MysteryDevice');
    });

    it('joins manufacturer and model for a continuous Tandem-manufactured upload', () => {
      const upload = { dataSetType: 'continuous', deviceManufacturers: ['Tandem'], deviceModel: 'Mobi' };
      expect(device.deriveLabel('tandemCIQcloud:pumper-id:1234567', upload)).to.equal('Tandem Mobi');
    });
  });
});
