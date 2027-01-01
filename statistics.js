/* How closely two quantities change together. */
(function initStatistics(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AlfvenicaStatistics = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildStatistics() {
  'use strict';

  const complete = pairs => pairs.filter(pair => pair.every(Number.isFinite));
  function pearson(all) {
    const pairs = complete(all), count = pairs.length;
    if (count < 3) return null;
    // Values that do not change have no correlation, only rounding errors.
    if ([0, 1].some(axis => pairs.every(pair => pair[axis] === pairs[0][axis]))) return null;
    const mean = [0, 1].map(axis => pairs.reduce((sum, pair) => sum + pair[axis], 0) / count);
    let xx = 0, yy = 0, xy = 0;
    for (const [x, y] of pairs) { const a = x - mean[0], b = y - mean[1]; xx += a * a; yy += b * b; xy += a * b; }
    if (!(xx > 1e-24 * count * mean[0] ** 2 && yy > 1e-24 * count * mean[1] ** 2) || !(xx > 0 && yy > 0)) return null;
    return Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)));
  }
  // Equal values share their mean rank.
  function ranks(values) {
    const order = values.map((value, index) => index).sort((a, b) => values[a] - values[b]), result = new Array(values.length);
    for (let from = 0; from < order.length;) {
      let to = from;
      while (to < order.length && values[order[to]] === values[order[from]]) to += 1;
      for (let index = from; index < to; index += 1) result[order[index]] = (from + to + 1) / 2;
      from = to;
    }
    return result;
  }
  function spearman(all) {
    const pairs = complete(all);
    if (pairs.length < 3) return null;
    const [x, y] = [0, 1].map(axis => ranks(pairs.map(pair => pair[axis])));
    return pearson(x.map((rank, index) => [rank, y[index]]));
  }

  return Object.freeze({ pearson, spearman });
}));
