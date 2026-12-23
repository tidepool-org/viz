import _ from 'lodash';
import * as textData from '../../../src/utils/settings/textData';
import { MGDL_UNITS } from '../../../src/utils/constants';

const medtronicMultirateData = require('../../../data/pumpSettings/medtronic/multirate.json');
const omnipodMultirateData = require('../../../data/pumpSettings/omnipod/multirate.json');
const tandemMultirateData = require('../../../data/pumpSettings/tandem/multirate.json');

// The MRN lives at `profile.patient.mrn` rather than `clinicPatientMRN` because that is the
// branch blip's merged `patient` prop populates for this view.
const patient = {
  profile: {
    fullName: 'Mary Smith',
    patient: {
      birthday: '1983-01-31',
      diagnosisDate: '1990-01-31',
      mrn: 'MRN123',
    },
  },
};

// Tags and sites are deliberately unsorted — buildDocumentHeader sorts both with localeCompare.
const copyAsTextMetadata = {
  diagnosisTypeLabel: 'Type 1',
  patientTags: [{ id: 't1', name: 'Zebra' }, { id: 't2', name: 'Alpha' }],
  sites: [{ id: 's1', name: 'Site B' }, { id: 's2', name: 'Site A' }],
};

// Each builder is exercised through the same case list. `lastTableHeading` names a table heading
// the fixture definitely emits and which lands last — confirmed by reading the built strings:
// neither non-Tandem fixture has preset rows, so `Insulin Settings` is the final table for all
// three, and the Tandem fixture emits one per profile so its last occurrence is the anchor.
const builders = [
  {
    label: 'nonTandemText (medtronic)',
    settings: medtronicMultirateData,
    buildText: (opts, settings = medtronicMultirateData) => textData.nonTandemText(
      patient, settings, MGDL_UNITS, 'medtronic', opts
    ),
    deviceDisplayName: 'Medtronic',
    lastTableHeading: 'Insulin Settings',
  },
  {
    label: 'nonTandemText (omnipod)',
    settings: omnipodMultirateData,
    buildText: (opts, settings = omnipodMultirateData) => textData.nonTandemText(
      patient, settings, MGDL_UNITS, 'insulet', opts
    ),
    deviceDisplayName: 'OmniPod',
    lastTableHeading: 'Insulin Settings',
  },
  {
    label: 'tandemText (tandem)',
    settings: tandemMultirateData,
    buildText: (opts, settings = tandemMultirateData) => textData.tandemText(
      patient, settings, MGDL_UNITS, opts
    ),
    deviceDisplayName: 'Tandem',
    lastTableHeading: 'Insulin Settings',
  },
];

const deviceBlockHeading = '\nDevice\n';

describe('[settings] text data utils', () => {
  _.each(builders, ({ label, settings, buildText, lastTableHeading, deviceDisplayName }) => {
    describe(label, () => {
      const displayedDevice = {
        id: 'dev-pump', deviceName: 'Uploaded Pump', serialNumber: settings.deviceSerialNumber,
      };
      const otherDevice = { id: 'dev-other', deviceName: 'Other Pump', serialNumber: 'other-serial' };
      const metaData = { devices: [otherDevice, displayedDevice] };

      describe('document header', () => {
        it('should include the diagnosis type when copyAsTextMetadata supplies a label', () => {
          expect(buildText({ copyAsTextMetadata })).to.include('Diabetes Type: Type 1');
        });

        it('should include the MRN from the patient profile', () => {
          expect(buildText({ copyAsTextMetadata })).to.include('MRN: MRN123');
        });

        it('should include the patient tag names in the order received', () => {
          expect(buildText({ copyAsTextMetadata })).to.include('Patient Tags: Zebra, Alpha');
        });

        it('should include the clinic site names in the order received', () => {
          expect(buildText({ copyAsTextMetadata })).to.include('Clinic Sites: Site B, Site A');
        });

        it('should omit the tag and site lines when both arrays are empty', () => {
          const text = buildText({
            copyAsTextMetadata: { ...copyAsTextMetadata, patientTags: [], sites: [] },
          });

          expect(text).to.include('Diabetes Type: Type 1');
          expect(text).to.not.include('Patient Tags');
          expect(text).to.not.include('Clinic Sites');
        });

        it('should omit the diagnosis type line when no label is supplied', () => {
          const text = buildText({ copyAsTextMetadata: _.omit(copyAsTextMetadata, 'diagnosisTypeLabel') });

          expect(text).to.not.include('Diabetes Type');
          expect(text).to.include('Patient Tags: Zebra, Alpha');
        });

        it('should keep the name, birthdate and source label when opts is omitted', () => {
          const text = buildText();

          expect(text).to.include('Mary Smith');
          expect(text).to.include('Date of birth: Jan 31, 1983');
          expect(text).to.include('Exported from Tidepool Device Settings:');
          expect(text).to.not.include('Diabetes Type');
          expect(text).to.not.include('Patient Tags');
          expect(text).to.not.include('Clinic Sites');
        });
      });

      describe('device block', () => {
        it('should name only the device sharing the displayed settings\' serial number', () => {
          const text = buildText({ metaData });

          expect(text).to.include(`${deviceBlockHeading}Uploaded Pump\n`);
          expect(text).to.not.include('Other Pump');
        });

        it('should name the matched device regardless of hasPumpSettings or excludedDevices', () => {
          const text = buildText({
            metaData: {
              devices: [{ ...displayedDevice, pump: false, hasPumpSettings: false }],
              excludedDevices: [displayedDevice.id],
            },
          });

          expect(text).to.include(`${deviceBlockHeading}Uploaded Pump\n`);
        });

        it('should fall back to the device label when the matched device has no deviceName', () => {
          const text = buildText({
            metaData: { devices: [{ ..._.omit(displayedDevice, 'deviceName'), label: 'Pump Label' }] },
          });

          expect(text).to.include(`${deviceBlockHeading}Pump Label\n`);
        });

        it('should place the block after the last settings table', () => {
          const text = buildText({ metaData });

          expect(text.indexOf(deviceBlockHeading)).to.be.above(text.lastIndexOf(lastTableHeading));
        });

        it('should fall back to the manufacturer display name when no device shares the serial number', () => {
          const fallbackOpts = [
            undefined,
            {},
            { metaData: {} },
            { metaData: { devices: [] } },
            { metaData: { devices: [otherDevice] } },
          ];

          _.each(fallbackOpts, (opts) => {
            expect(buildText(opts)).to.include(`${deviceBlockHeading}${deviceDisplayName}\n`);
          });
        });

        it('should not match a device on an `Unknown` serial number', () => {
          const text = buildText(
            { metaData: { devices: [{ ...displayedDevice, serialNumber: 'Unknown' }] } },
            { ...settings, deviceSerialNumber: 'Unknown' }
          );

          expect(text).to.include(`${deviceBlockHeading}${deviceDisplayName}\n`);
          expect(text).to.not.include('Uploaded Pump');
        });

        it('should not match a device on a missing serial number', () => {
          const text = buildText(
            { metaData: { devices: [_.omit(displayedDevice, 'serialNumber')] } },
            _.omit(settings, 'deviceSerialNumber')
          );

          expect(text).to.include(`${deviceBlockHeading}${deviceDisplayName}\n`);
          expect(text).to.not.include('Uploaded Pump');
        });
      });
    });
  });

  describe('tandemText insulin settings', () => {
    it('should include insulin settings stored in `boluses`', () => {
      const { bolus, ...withoutBolus } = tandemMultirateData;
      const boluses = {
        ...bolus,
        Normal: {
          amountMaximum: { units: 'Units', value: 25 },
          calculator: { enabled: true, insulin: { duration: 245, units: 'minutes' } },
          extended: { enabled: true },
        },
      };
      const text = textData.tandemText(patient, { ...withoutBolus, boluses }, MGDL_UNITS);

      expect(text).to.include('25 U');
      expect(text).to.include('4:05 hrs');
    });
  });

  describe('tandemText device block', () => {
    const serial = tandemMultirateData.deviceSerialNumber;
    const tandemDevice = { id: 'tandemCIQ10003541234567', label: 'Tandem 1000354', serialNumber: serial };

    it('should name a Tandem pump with its serial number, once, when another pump has the same name', () => {
      const replacement = { id: 'tandemCIQ10003547654321', label: 'Tandem 1000354', serialNumber: '7654321' };
      const metaData = { devices: [tandemDevice, replacement] };
      const text = textData.tandemText(patient, tandemMultirateData, MGDL_UNITS, { metaData });

      expect(text).to.include(`${deviceBlockHeading}Tandem 1000354 (Serial #: ${serial})\n`);
      expect(text.indexOf('Serial #')).to.equal(text.lastIndexOf('Serial #'));
    });

    it('should name a Tandem pump without its serial number when its name is unique', () => {
      const text = textData.tandemText(patient, tandemMultirateData, MGDL_UNITS, { metaData: { devices: [tandemDevice] } });

      expect(text).to.include(`${deviceBlockHeading}Tandem 1000354\n`);
      expect(text).to.not.include('Serial #');
    });

    describe('with a USB and a cloud device sharing the serial number', () => {
      const usbDevice = tandemDevice;
      const cloudDevice = { ...tandemDevice, id: `tandemCIQcloud:${serial}`, fromTandemAccount: true };
      const buildText = (deviceId, devices) => textData.tandemText(
        patient, { ...tandemMultirateData, deviceId }, MGDL_UNITS, { metaData: { devices } }
      );

      _.each({ 'USB first': [usbDevice, cloudDevice], 'cloud first': [cloudDevice, usbDevice] }, (devices, order) => {
        it(`should name the device the settings came from, ${order}`, () => {
          const usbText = buildText(usbDevice.id, devices);
          expect(usbText).to.include(`${deviceBlockHeading}Tandem 1000354\n`);
          expect(usbText).to.not.include('from Tandem Account');

          expect(buildText(cloudDevice.id, devices)).to.include(`${deviceBlockHeading}Tandem 1000354 (from Tandem Account)\n`);
        });
      });
    });
  });
});
