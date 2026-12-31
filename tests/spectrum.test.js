'use strict';
// Magnetic power spectrum: signals with a known answer, and a real piece of Wind data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Spectrum = require('../spectrum.js');
const Data = require('../spacecraft-data.js');

const near = (actual, expected, share, label) => assert.ok(Math.abs(actual / expected - 1) <= share, `${label}: ${actual} is not ${expected} within ${share * 100}%`);
const start = Date.UTC(2022, 0, 10);
const record = (count, step, field) => Array.from({ length: count }, (_, index) => { const [Bx, By, Bz] = field(index * step / 1000, index); return { time: start + index * step, Bx, By, Bz }; });
const integral = ({ power, rate, length }) => power.reduce((sum, value) => sum + value, 0) * rate / length;
// Repeatable normal random numbers.
function noise(seed) {
  let state = seed;
  const uniform = () => { state = (state * 1664525 + 1013904223) % 4294967296; return (state + .5) / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

// A sine of amplitude 2 has the variance 2, whatever its component, and stands at its own frequency.
{
  const spectrum = Spectrum.traceSpectrum(record(8192, 100, time => [2 * Math.sin(2 * Math.PI * .7 * time) + 5, 3, .1 * time]));
  near(spectrum.rate, 10, 1e-9, 'sampling rate');
  near(integral(spectrum), 2, 1e-3, 'variance of a sine');
  near(spectrum.frequency[spectrum.power.indexOf(Math.max(...spectrum.power))], .7, .01, 'frequency of a sine');
}
// White noise: the power is twice the variance divided by the sampling rate, for each of the three components.
{
  const next = noise(7), spectrum = Spectrum.traceSpectrum(record(40000, 250, () => [next(), 2 * next(), 3 * next()]));
  near(spectrum.power.reduce((sum, value) => sum + value, 0) / spectrum.power.length, 2 * (1 + 4 + 9) / 4, .02, 'level of white noise');
  assert.ok(spectrum.segments >= 7 && spectrum.usedShare === 1 && spectrum.filledShare === 0);
  assert.ok(Math.abs(Spectrum.fitSlope(spectrum, .01, 1.5).slope) < .05, 'White noise has a slope');
}
// Random walk: slope −2 at low frequencies.
{
  const next = noise(11), at = [0, 0, 0], spectrum = Spectrum.traceSpectrum(record(65536, 1000, () => at.map((_, index) => at[index] += next())));
  near(Spectrum.fitSlope(spectrum, .001, .05).slope, -2, .04, 'slope of a random walk');
}
// A known power law is recovered, and the fitted line goes through it.
{
  const frequency = Array.from({ length: 4000 }, (_, index) => (index + 1) / 10000), points = { frequency, power: frequency.map(value => .02 * value ** (-5 / 3)) };
  const fit = Spectrum.fitSlope(points, .001, .1);
  near(fit.slope, -5 / 3, .003, 'slope'); near(fit.at(.01), .02 * .01 ** (-5 / 3), .01, 'level'); assert.ok(fit.error < .005);
  // A peak just outside the range does not change the slope.
  const peak = { frequency, power: points.power.map((value, index) => frequency[index] > .1 && frequency[index] < .1003 ? 1e6 * value : value) };
  assert.equal(Spectrum.fitSlope(peak, .001, .1).slope, fit.slope);
  assert.equal(Spectrum.fitSlope(points, .5, .6), null, 'A slope is given without points');
}
// Gaps: short ones are filled and counted, long ones are left out, and too many are an error.
{
  const next = noise(3), full = record(20000, 100, () => [next(), next(), next()]);
  const short = Spectrum.traceSpectrum(full.filter((_, index) => index % 1000 !== 500 && index % 1000 !== 501));
  near(short.filledShare, .002, .05, 'filled share'); assert.equal(short.usedShare, 1);
  // After a gap the measurements can stand between the earlier times. Their fast changes are kept, and every missing value counts.
  const wave = record(20000, 100, time => [Math.sin(2 * Math.PI * 4 * time), 0, 0]).map((row, index) => ({ ...row, time: row.time + 50 * Math.floor(index / 5000) }));
  near(integral(Spectrum.traceSpectrum(wave)), .5, .02, 'variance of a fast sine after a shift of half a step');
  assert.ok(Spectrum.traceSpectrum(wave.filter((_, index) => index % 100 !== 50)).filledShare >= .0095, 'A gap between the even times is not counted');
  // Long gaps: every stretch between them is covered from its start to its end.
  const pieces = Spectrum.traceSpectrum(full.filter((_, index) => index % 5000 < 4400));
  assert.ok(pieces.usedShare > .85 && pieces.usedShare < .91, `Used: ${pieces.usedShare}`);
  const long = Spectrum.traceSpectrum(full.filter((_, index) => index < 9000 || index > 11000));
  assert.ok(long.usedShare < .95 && long.filledShare < .02);
  near(long.power.reduce((sum, value) => sum + value, 0) / long.power.length, 6 / 10, .05, 'level next to a gap');
  assert.throws(() => Spectrum.traceSpectrum(full.filter((_, index) => index % 100 < 60)), /too many gaps/);
  assert.throws(() => Spectrum.traceSpectrum(full.slice(0, 300)), /too few measurements/);
}
// Four minutes of fast Wind data. The numbers come from scipy.signal.periodogram for the same segments (Hann window, linear trend removed).
{
  const rows = Data.parseCsv(fs.readFileSync(path.join(__dirname, 'spacecraft', 'wind-fast.csv'), 'utf8'), Data.sources.wind.fast), spectrum = Spectrum.traceSpectrum(rows);
  const reference = JSON.parse(fs.readFileSync(path.join(__dirname, 'spacecraft', 'wind-fast-scipy.json'), 'utf8'));
  assert.deepEqual([spectrum.length, spectrum.segments], [reference.length, reference.segments]);
  // 1 nT gives a proton gyrofrequency of 0.0152 Hz.
  near(Data.fieldGyrofrequency([{ Bx: 3, By: 0, Bz: 4 }]), .07622, .001, 'gyrofrequency from the field');
  reference.power.forEach(([index, power]) => near(spectrum.power[index], power, 1e-5, `Wind, frequency ${index}`));
}
// Every spacecraft with fast data asks for a compressed file, and the text is the same as without compression.
(async () => {
  const text = fs.readFileSync(path.join(__dirname, 'spacecraft', 'wind-fast.csv')), packed = require('node:zlib').gzipSync(text), asked = [], heard = [];
  const fetcher = async (url, options) => {
    if (options.body) { asked.push(JSON.parse(options.body)); return new Response(JSON.stringify({ FileDescription: [{ Name: 'https://cdaweb.gsfc.nasa.gov/tmp/x.csv.gz', Length: packed.length }] })); }
    return new Response(packed);
  };
  const rows = await Data.fetchFast('wind', start, start + 6e5, { fetcher, onProgress: item => heard.push(item) });
  assert.equal(rows.length, Data.parseCsv(text.toString(), Data.sources.wind.fast).length);
  assert.equal(asked[0].TextRequest.Compression, 'Gzip'); assert.equal(asked[0].TextRequest.DatasetRequest.DatasetId, 'WI_H2_MFI');
  assert.equal(heard[heard.length - 1].share, 1);
  assert.deepEqual(Object.keys(Data.sources).filter(id => Data.sources[id].fast), ['wind', 'ace', 'psp', 'solo', 'mms', 'mmsburst']);
  // Times rounded to whole milliseconds do not change the sampling rate.
  near(Spectrum.usualStep(record(512, 1000 / 256, () => [0, 0, 0]).map(row => ({ ...row, time: Math.round(row.time) }))), 1000 / 256, .002, 'step of rounded times');
  console.log('Spectrum tests passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
