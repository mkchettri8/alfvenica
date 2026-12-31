'use strict';
// Uncertainty of a median: artificial series with a known median, also with gaps and a long memory. Correlation: known values.
const assert = require('node:assert/strict');
const Statistics = require('../statistics.js');

const near = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} instead of ${expected}`);
function random(seed) {
  let state = seed;
  const uniform = () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return (state + .5) / 4294967296; };
  return { uniform, normal: () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform()) };
}
// Skewed values with the median 1. Each one remembers the one before for about `memory` steps; `gaps` is the share of lost pieces.
function series({ uniform, normal }, count, memory, gaps, width = .4, noise = 0, step = 1) {
  const kept = memory ? Math.exp(-1 / memory) : 0, rows = [];
  let value = normal(), there = true, time = 0;
  for (let index = 0; index < count; index += 1) {
    value = kept * value + Math.sqrt(1 - kept * kept) * normal();
    time += step * (97e3 + 3e3 * (uniform() - .5));
    if (uniform() < .03) there = uniform() > gaps;
    if (there) rows.push({ time, value: Math.exp(width * (value + (noise && noise * normal()))) });
  }
  return rows;
}

{ // The interval holds the true median in about 95 of 100 cases, and the ratio of two medians as well.
  const source = random(20261231);
  for (const [count, memory, gaps] of [[200, 0, 0], [200, 3, 0], [600, 10, 0], [600, 10, .4], [200, 0, .4]]) {
    let shown = 0, held = 0, ratios = 0, right = 0;
    for (let round = 0; round < 500; round += 1) {
      const first = Statistics.medianInterval(series(source, count, memory, gaps), 'value', 97e3), second = Statistics.medianInterval(series(source, count, memory, gaps, .7), 'value', 97e3), ratio = Statistics.ratioInterval(first, second);
      if (first?.low > 0) { shown += 1; held += first.low <= 1 && first.high >= 1; }
      if (ratio?.low > 0) { ratios += 1; right += ratio.low <= 1 && ratio.high >= 1; }
    }
    const name = `${count} values, memory ${memory}, gaps ${gaps}`;
    assert.ok(shown > 300 && held / shown > .905 && held / shown < .985, `${name}: ${held} of ${shown} intervals hold the median`);
    assert.ok(right / ratios > .92, `${name}: ${right} of ${ratios} intervals hold the ratio`);
  }
}
{ // Noise on top of a slow change, and measurements that come only at every second usual time.
  const source = random(404);
  for (const [count, memory, noise, step] of [[1500, 20, 1, 1], [1500, 40, 2, 1], [600, 10, 0, 2]]) {
    let shown = 0, held = 0;
    for (let round = 0; round < 300; round += 1) { const { low, high } = Statistics.medianInterval(series(source, count, memory, 0, .4, noise, step), 'value', 97e3); if (low !== null) { shown += 1; held += low <= 1 && high >= 1; } }
    assert.ok(shown > 200 && held / shown > .89, `${count} values, memory ${memory}, noise ${noise}, step ${step}: ${held} of ${shown}`);
  }
  // High and low values that take turns: two series, one in the even and one in the odd places, each constant for ten steps.
  let shown = 0, held = 0;
  for (let round = 0; round < 400; round += 1) {
    const rows = [];
    for (let block = 0; block < 40; block += 1) { const pair = [source.uniform(), source.uniform()]; for (let index = 0; index < 20; index += 1) rows.push({ time: rows.length, value: pair[index % 2] }); }
    const { low, high } = Statistics.medianInterval(rows, 'value', 1);
    if (low !== null) { shown += 1; held += low <= .5 && high >= .5; }
  }
  assert.ok(shown > 300 && held / shown > .92, `Values that take turns: ${held} of ${shown}`);
  // A pattern of three values that repeats, with a level of its own in every block.
  shown = 0; held = 0;
  for (let round = 0; round < 300; round += 1) {
    const rows = [];
    for (let block = 0; block < 50; block += 1) { const level = 2 * source.uniform() - 1; for (let index = 0; index < 60; index += 1) rows.push({ time: rows.length, value: 10 + (index % 3 === 1 ? -level : level) }); }
    const { low, high } = Statistics.medianInterval(rows, 'value', 1);
    if (low !== null) { shown += 1; held += low <= 10 && high >= 10; }
  }
  assert.ok(shown > 200 && held / shown > .93, `A pattern of three: ${held} of ${shown}`);
  // Ten blocks of ten equal values are ten measurements at most, also when every second place is empty.
  assert.equal(Statistics.medianInterval(Array.from({ length: 100 }, (_, index) => ({ time: 2 * index, value: Math.floor(index / 10) % 2 + Math.floor(index / 10) / 100 })), 'value', 1).low, null);
}
{ // In a record that is too short for its memory, the interval is nearly always withheld, and a wrong one is rare.
  const source = random(77);
  for (const [count, memory] of [[400, 40], [120, 30], [1000, 300]]) {
    let wrong = 0;
    for (let round = 0; round < 400; round += 1) { const { low, high } = Statistics.medianInterval(series(source, count, memory, 0), 'value', 97e3); wrong += low !== null && !(low <= 1 && high >= 1); }
    assert.ok(wrong < .07 * 400, `${count} values, memory ${memory}: ${wrong} of 400 intervals are wrong`);
  }
  // A steady rise has no single median.
  assert.equal(Statistics.medianInterval(Array.from({ length: 500 }, (_, index) => ({ time: index * 1e3, value: index + 1 })), 'value', 1e3).low, null);
}
{ // Independent values: the known interval of the median, 0.5 ± 0.98/√n in the order of the values.
  const { normal } = random(5), rows = Array.from({ length: 2000 }, (_, index) => ({ time: index * 1e3, value: 10 + normal() }));
  const { low, high, independent, median } = Statistics.medianInterval(rows, 'value', 1e3);
  assert.ok(independent > 1400 && independent <= 2000);
  near((high - low) / 2, 1.96 * 1.2533 / Math.sqrt(independent), .015, 'half width for normal values');
  assert.ok(low < median && median < high);
}
{ // Edge cases: nothing, too little, missing and equal values.
  assert.equal(Statistics.medianInterval([], 'value', 1), null);
  assert.equal(Statistics.medianInterval([{ time: 0, value: NaN }], 'value', 1), null);
  assert.equal(Statistics.medianInterval(Array.from({ length: 30 }, (_, index) => ({ time: index, value: index % 2 })).slice(0, 19), 'value', 1).low, null);
  assert.equal(Statistics.medianInterval(Array.from({ length: 300 }, (_, index) => ({ time: index, value: 3 })), 'value', 1).low, null, 'Equal values have no interval');
  assert.equal(Statistics.ratioInterval({ median: 1, low: .9, high: 1.1 }, { median: -1, low: -2, high: 0 }), null);
  assert.deepEqual(Statistics.ratioInterval({ median: 2, low: null, high: null }, { median: 4, low: 3, high: 5 }), { ratio: 2, low: null, high: null });
}
{ // Correlation. The data of Anscombe (1973) all have the same Pearson value; the ranks differ.
  const x = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], y = [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68], y3 = [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73];
  const pairs = values => x.map((value, index) => [value, values[index]]);
  near(Statistics.pearson(pairs(y)), .81642, 1e-5, 'Pearson');
  near(Statistics.spearman(pairs(y)), .81818, 1e-5, 'Spearman');
  near(Statistics.spearman(pairs(y3)), .99091, 1e-5, 'Spearman with an outlier');
  // Equal values share their rank: 1, 2.5, 2.5, 4 against 1, 2, 3, 4.
  near(Statistics.spearman([[1, 1], [2, 2], [2, 3], [3, 4]]), .9486833, 1e-6, 'Spearman with equal values');
  near(Statistics.spearman([[1, 1], [2, 8], [3, 27], [4, 64]]), 1, 1e-12, 'Spearman of a curve');
  assert.equal(Statistics.pearson([[1, 5], [2, 5], [3, 5]]), null, 'A constant has no correlation');
  assert.equal(Statistics.pearson([[1e-9, .1 + .2], [2e-9, .3], [3e-9, .3]]), null, 'Rounding errors are no correlation');
  assert.equal(Statistics.pearson([[1, 2], [2, 3]]), null, 'Two points always lie on a line');
  // Constant values, also so many that the sum has rounding errors.
  for (const pairs of [Array(86400).fill([1e-9, 2e-9]), Array.from({ length: 86400 }, (_, index) => [1e-9, index])]) { assert.equal(Statistics.pearson(pairs), null); assert.equal(Statistics.spearman(pairs), null); }
  near(Statistics.spearman([[1, 1], [NaN, 2], [3, 3], [4, 9]]), 1, 1e-12, 'A missing value is left out');
  near(Statistics.pearson([[1e-9, 5e6], [2e-9, 4e6], [3e-9, 3e6]]), -1, 1e-12, 'Small and large units');
}
console.log('Statistics tests passed.');
