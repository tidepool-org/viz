import _ from 'lodash';
import PropTypes from 'prop-types';
import React, { PureComponent } from 'react';
import { connect } from 'react-redux';

import {
  MGDL_UNITS,
  MMOLL_UNITS,
  SUPPORTED_NON_TANDEM_PUMPS,
  TANDEM_LAYOUT_PUMPS,
} from '../../../utils/constants';
import { deviceName } from '../../../utils/settings/data';
import NonTandem from '../NonTandem';
import Tandem from '../Tandem';

export class PumpSettingsContainer extends PureComponent {
  static propTypes = {
    bgUnits: PropTypes.oneOf([MGDL_UNITS, MMOLL_UNITS]).isRequired,
    copyAsTextMetadata: PropTypes.shape({
      diagnosisTypeLabel: PropTypes.string,
      patientTags: PropTypes.array,
      sites: PropTypes.array,
    }),
    copySettingsClicked: PropTypes.func.isRequired,
    manufacturerKey: PropTypes.oneOf([
      ...TANDEM_LAYOUT_PUMPS,
      ...SUPPORTED_NON_TANDEM_PUMPS,
    ]).isRequired,
    metaData: PropTypes.object,
    patient: PropTypes.object,
    // see more specific schema in NonTandem and Tandem components!
    pumpSettings: PropTypes.shape({
      activeSchedule: PropTypes.string.isRequired,
    }).isRequired,
    timePrefs: PropTypes.shape({
      timezoneAware: PropTypes.bool.isRequired,
      timezoneName: PropTypes.string.isRequired,
    }).isRequired,
    settingsState: PropTypes.object.isRequired,
    toggleSettingsSection: PropTypes.func.isRequired,
  };

  UNSAFE_componentWillMount() {
    const {
      manufacturerKey,
      pumpSettings: { activeSchedule, lastManualBasalSchedule },
      toggleSettingsSection,
      settingsState: { touched },
    } = this.props;

    if (!touched) {
      toggleSettingsSection(manufacturerKey, lastManualBasalSchedule || activeSchedule);
    }
  }

  render() {
    const { settingsState, user } = this.props;
    if (_.isEmpty(settingsState)) {
      return null;
    }
    const {
      bgUnits,
      copyAsTextMetadata,
      copySettingsClicked,
      manufacturerKey,
      metaData,
      patient,
      pumpSettings,
      timePrefs,
      toggleSettingsSection,
    } = this.props;
    const toggleFn = _.partial(toggleSettingsSection, manufacturerKey);

    if (_.includes(TANDEM_LAYOUT_PUMPS, manufacturerKey)) {
      return (
        <Tandem
          bgUnits={bgUnits}
          copyAsTextMetadata={copyAsTextMetadata}
          copySettingsClicked={copySettingsClicked}
          deviceDisplayName={deviceName(manufacturerKey)}
          deviceKey={manufacturerKey}
          metaData={metaData}
          openedSections={settingsState[manufacturerKey]}
          patient={patient}
          pumpSettings={pumpSettings}
          timePrefs={timePrefs}
          toggleProfileExpansion={toggleFn}
          user={user}
        />
      );
    } else if (_.includes(SUPPORTED_NON_TANDEM_PUMPS, manufacturerKey)) {
      return (
        <NonTandem
          bgUnits={bgUnits}
          copyAsTextMetadata={copyAsTextMetadata}
          copySettingsClicked={copySettingsClicked}
          deviceKey={manufacturerKey}
          metaData={metaData}
          openedSections={settingsState[manufacturerKey]}
          patient={patient}
          pumpSettings={pumpSettings}
          timePrefs={timePrefs}
          toggleBasalScheduleExpansion={toggleFn}
          user={user}
        />
      );
    }
    // eslint-disable-next-line no-console
    console.warn(`Unknown manufacturer key: [${manufacturerKey}]!`);
    return null;
  }
}

export function mapStateToProps(state, ownProps) {
  const userId = _.get(ownProps, 'currentPatientInViewId');
  const user = _.get(
    state.blip.allUsersMap,
    userId,
    {}
  );
  return {
    user,
  };
}

export default connect(
  mapStateToProps
)(PumpSettingsContainer);
