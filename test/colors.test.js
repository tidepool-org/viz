import colors, { system, bgChart } from '../src/colors';

// The values belong to @tidepool/design-system, so only the names viz and blip
// read are checked. New names are allowed; a removed or renamed one fails.
const systemKeys = [
  'white', 'black',
  'gray50', 'gray30', 'gray10', 'gray05', 'gray00',
  'purple90',
  'indigo50', 'indigo30', 'indigo00',
  'blue80', 'blue60', 'blue50', 'blue30', 'blue05', 'blue00',
  'blueGray50', 'blueGray50T', 'blueGray30', 'blueGray10',
  'red50', 'red30', 'red05',
  'gold50', 'gold30', 'gold05',
  'green50', 'green30', 'green05',
];

const bgChartKeys = ['veryLow', 'low', 'target', 'high', 'veryHigh'];

describe('colors', () => {
  it('should export every system color name', () => {
    expect(system).to.include.all.keys(systemKeys);
  });

  it('should export every bgChart color name', () => {
    expect(bgChart).to.include.all.keys(bgChartKeys);
  });

  it('should export every system and bgChart color name in the default', () => {
    expect(colors).to.include.all.keys([...systemKeys, ...bgChartKeys]);
  });
});
