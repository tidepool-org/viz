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

 /* eslint no-console:0, max-len:0 */

import React from 'react';

import { render as rtlRender, cleanup } from '@testing-library/react/pure';
import _ from 'lodash';

import { PumpSettingsContainer, mapStateToProps }
  from '../../../../src/components/settings/common/PumpSettingsContainer';
import { MGDL_UNITS } from '../../../../src/utils/constants';

let mockNonTandemProps;
let mockTandemProps;

jest.mock('../../../../src/components/settings/NonTandem', () => (props) => {
  mockNonTandemProps = props;
  return <div data-testid="NonTandem" data-device-key={props.deviceKey}>NonTandem</div>;
});
jest.mock('../../../../src/components/settings/Tandem', () => (props) => {
  mockTandemProps = props;
  return <div data-testid="Tandem">Tandem</div>;
});

const animasSettings = require('../../../../data/pumpSettings/animas/multirate.json');
const medtronicSettings = require('../../../../data/pumpSettings/medtronic/multirate.json');
const medtronicAutomatedSettings = require('../../../../data/pumpSettings/medtronic/automated.json');
const omnipodSettings = require('../../../../data/pumpSettings/omnipod/multirate.json');
const tandemSettings = require('../../../../data/pumpSettings/tandem/multirate.json');
const equilSettings = require('../../../../data/pumpSettings/equil/multirate.json');

describe('PumpSettingsContainer', () => {
  const user = {
    profile: {
      fullName: 'Mary Smith',
      patient: {
        diagnosisDate: '1990-01-31',
        birthday: '1983-01-31',
      },
    },
  };

  describe('PumpSettingsContainer (w/o redux connect()ion)', () => {
    const markSettingsViewed = sinon.spy();
    const toggleSettingsSection = sinon.spy();

    const props = {
      bgUnits: MGDL_UNITS,
      copySettingsClicked: sinon.spy(),
      currentPatientInViewId: 'a1b2c3',
      timePrefs: {
        timezoneAware: false,
        timezoneName: null,
      },
      toggleSettingsSection,
    };

    const untouched = (pumpSettings, manufacturerKey) => ({
      [manufacturerKey]: {
        [pumpSettings.activeSchedule]: true,
      },
      touched: false,
    });

    const touched = (pumpSettings, manufacturerKey) => ({
      [manufacturerKey]: {
        [pumpSettings.activeSchedule]: true,
      },
      touched: true,
    });

    afterEach(() => {
      markSettingsViewed.resetHistory();
      toggleSettingsSection.resetHistory();
      mockNonTandemProps = undefined;
      mockTandemProps = undefined;
      cleanup();
    });

    describe('componentWillMount', () => {
      it('should call `toggleSettingsSection` & set opened section state if not `touched`', () => {
        expect(toggleSettingsSection.callCount).to.equal(0);
        const manufacturerKey = 'animas';
        rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={animasSettings}
            settingsState={untouched(animasSettings, manufacturerKey)}
          />
        );
        expect(toggleSettingsSection.callCount).to.equal(1);
        expect(toggleSettingsSection.args[0][0]).to.equal(manufacturerKey);
        expect(toggleSettingsSection.args[0][1]).to.equal(animasSettings.activeSchedule);
      });

      it('should not call `toggleSettingsSection`, etc. if already `touched`', () => {
        expect(toggleSettingsSection.callCount).to.equal(0);
        const manufacturerKey = 'animas';
        rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={animasSettings}
            settingsState={touched(animasSettings, manufacturerKey)}
          />
        );
        expect(toggleSettingsSection.callCount).to.equal(0);
      });

      // eslint-disable-next-line max-len
      it('should call `toggleSettingsSection` with `lastManualBasalSchedule` when available', () => {
        sinon.assert.notCalled(toggleSettingsSection);

        const manufacturerKey = 'medtronic';

        rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={medtronicAutomatedSettings}
            settingsState={untouched(medtronicAutomatedSettings, manufacturerKey)}
          />
        );

        sinon.assert.calledOnce(toggleSettingsSection);
        sinon.assert.calledWith(
          toggleSettingsSection,
          manufacturerKey,
          'Standard'
        );
      });

      // eslint-disable-next-line max-len
      it('should call `toggleSettingsSection` with `activeSchedule` when `lastManualBasalSchedule` is not available', () => {
        sinon.assert.notCalled(toggleSettingsSection);

        const manufacturerKey = 'medtronic';
        const medtronicAutomatedSettingsWithoutManual = _.assign({}, medtronicAutomatedSettings, {
          lastManualBasalSchedule: undefined,
        });

        rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={medtronicAutomatedSettingsWithoutManual}
            settingsState={untouched(medtronicAutomatedSettingsWithoutManual, manufacturerKey)}
          />
        );

        sinon.assert.calledOnce(toggleSettingsSection);
        sinon.assert.calledWith(
          toggleSettingsSection,
          manufacturerKey,
          'Auto Mode'
        );
      });
    });

    describe('render', () => {
      it('should render nothing if `settingsState` is empty', () => {
        const { container } = rtlRender(
          <PumpSettingsContainer
            {...props}
            pumpSettings={animasSettings}
            settingsState={{}}
          />
        );
        expect(container.firstChild).to.be.null;
      });

      it('should render `NonTandem` for manufacturerKey of `animas`', () => {
        const manufacturerKey = 'animas';
        const { container } = rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={animasSettings}
            settingsState={touched(animasSettings, manufacturerKey)}
          />
        );
        expect(container.querySelectorAll('[data-testid="NonTandem"]')).to.have.length(1);
        expect(container.querySelector('[data-testid="NonTandem"]').getAttribute('data-device-key')).to.equal('animas');
      });

      it('should render `NonTandem` for manufacturerKey of `carelink`', () => {
        const manufacturerKey = 'carelink';
        const { container } = rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={medtronicSettings}
            settingsState={touched(medtronicSettings, manufacturerKey)}
          />
        );
        expect(container.querySelectorAll('[data-testid="NonTandem"]')).to.have.length(1);
        expect(container.querySelector('[data-testid="NonTandem"]').getAttribute('data-device-key')).to.equal('carelink');
      });

      it('should render `NonTandem` for manufacturerKey of `insulet`', () => {
        const manufacturerKey = 'insulet';
        const { container } = rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={omnipodSettings}
            settingsState={touched(omnipodSettings, manufacturerKey)}
          />
        );
        expect(container.querySelectorAll('[data-testid="NonTandem"]')).to.have.length(1);
        expect(container.querySelector('[data-testid="NonTandem"]').getAttribute('data-device-key')).to.equal('insulet');
      });

      it('should render `NonTandem` for manufacturerKey of `medtronic`', () => {
        const manufacturerKey = 'medtronic';
        const { container } = rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={medtronicSettings}
            settingsState={touched(medtronicSettings, manufacturerKey)}
          />
        );
        expect(container.querySelectorAll('[data-testid="NonTandem"]')).to.have.length(1);
        expect(container.querySelector('[data-testid="NonTandem"]').getAttribute('data-device-key')).to.equal('medtronic');
      });

      it('should render `Tandem` for manufacturerKey of `tandem`', () => {
        const manufacturerKey = 'tandem';
        const { container } = rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={tandemSettings}
            settingsState={touched(tandemSettings, manufacturerKey)}
          />
        );
        expect(container.querySelectorAll('[data-testid="Tandem"]')).to.have.length(1);
      });

      it('should render `Tandem` named AAPS for manufacturerKey of `aaps`', () => {
        const manufacturerKey = 'aaps';
        const { container } = rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={tandemSettings}
            settingsState={touched(tandemSettings, manufacturerKey)}
          />
        );
        expect(container.querySelectorAll('[data-testid="Tandem"]')).to.have.length(1);
        expect(mockTandemProps.deviceKey).to.equal('aaps');
        expect(mockTandemProps.deviceDisplayName).to.equal('AAPS');
      });

      it('should render `NonTandem` for manufacturerKey of `microtech`', () => {
        const manufacturerKey = 'microtech';
        const { container } = rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={equilSettings}
            settingsState={touched(equilSettings, manufacturerKey)}
          />
        );
        expect(container.querySelectorAll('[data-testid="NonTandem"]')).to.have.length(1);
        expect(container.querySelector('[data-testid="NonTandem"]').getAttribute('data-device-key')).to.equal('microtech');
      });

      it('should console.warn and render `null` if unknown manufacturerKey provided', () => {
        console.warn = sinon.spy();
        expect(console.warn.callCount).to.equal(0);
        const manufacturerKey = 'foo';
        const { container } = rtlRender(
          <PumpSettingsContainer
            {...props}
            manufacturerKey={manufacturerKey}
            pumpSettings={animasSettings}
            settingsState={untouched(animasSettings, manufacturerKey)}
          />
        );
        expect(container.firstChild).to.be.null;
        expect(console.warn.callCount).to.equal(1);
        expect(console.warn.args[0][0]).to.equal('Unknown manufacturer key: [foo]!');
      });
    });

    describe('copy-as-text props', () => {
      const patient = {
        profile: {
          fullName: 'Patient Prop Name',
          patient: {
            diagnosisDate: '1990-01-31',
            birthday: '1983-01-31',
            mrn: 'MRN123',
          },
        },
      };

      const copyAsTextMetadata = {
        diagnosisTypeLabel: 'Type 1',
        patientTags: [{ id: 't1', name: 'Zebra' }],
        sites: [{ id: 's1', name: 'Site B' }],
      };

      const metaData = {
        devices: [{ id: 'dev-pump', deviceName: 'Uploaded Pump', pump: true, hasPumpSettings: true }],
        excludedDevices: [],
        matchedDevices: {},
      };

      const renderWith = (manufacturerKey, pumpSettings, extraProps) => rtlRender(
        <PumpSettingsContainer
          {...props}
          {...extraProps}
          manufacturerKey={manufacturerKey}
          pumpSettings={pumpSettings}
          settingsState={touched(pumpSettings, manufacturerKey)}
        />
      );

      it('should forward `patient`, `copyAsTextMetadata` and `metaData` to `NonTandem`', () => {
        renderWith('medtronic', medtronicSettings, { patient, copyAsTextMetadata, metaData, user });

        expect(mockNonTandemProps.patient).to.equal(patient);
        expect(mockNonTandemProps.copyAsTextMetadata).to.equal(copyAsTextMetadata);
        expect(mockNonTandemProps.metaData).to.equal(metaData);
        expect(mockNonTandemProps.user).to.equal(user);
      });

      it('should forward `patient`, `copyAsTextMetadata` and `metaData` to `Tandem`', () => {
        renderWith('tandem', tandemSettings, { patient, copyAsTextMetadata, metaData, user });

        expect(mockTandemProps.patient).to.equal(patient);
        expect(mockTandemProps.copyAsTextMetadata).to.equal(copyAsTextMetadata);
        expect(mockTandemProps.metaData).to.equal(metaData);
        expect(mockTandemProps.user).to.equal(user);
      });

      it('should still pass `user` to `NonTandem` when the three new props are omitted', () => {
        renderWith('medtronic', medtronicSettings, { user });

        expect(mockNonTandemProps.user).to.equal(user);
        expect(mockNonTandemProps.patient).to.be.undefined;
        expect(mockNonTandemProps.copyAsTextMetadata).to.be.undefined;
        expect(mockNonTandemProps.metaData).to.be.undefined;
      });

      it('should still pass `user` to `Tandem` when the three new props are omitted', () => {
        renderWith('tandem', tandemSettings, { user });

        expect(mockTandemProps.user).to.equal(user);
        expect(mockTandemProps.patient).to.be.undefined;
        expect(mockTandemProps.copyAsTextMetadata).to.be.undefined;
        expect(mockTandemProps.metaData).to.be.undefined;
      });
    });
  });

  describe('mapStateToProps', () => {
    const manufacturerKey = 'insulet';
    const userId = 'a1b2c3';
    const state = {
      viz: {
        settings: {
          [userId]: {
            [manufacturerKey]: {
              Weekday: true,
              Weekend: false,
            },
            touched: true,
          },
        },
      },
      blip: {
        allUsersMap: {
          [userId]: { user },
        },
      },
    };

    it('should map state.blip.allUsersMap[currentPatientInViewId] to `user`', () => {
      expect(mapStateToProps(state, { currentPatientInViewId: userId }).user)
        .to.deep.equal(state.blip.allUsersMap[userId]);
    });
  });
});
