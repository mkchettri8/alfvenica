'use strict';
// Correlation of two quantities: known values.
const assert = require('node:assert/strict');
const Statistics = require('../statistics.js');

const near = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} instead of ${expected}`);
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
