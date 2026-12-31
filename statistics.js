/* How certain a median is, and how closely two quantities change together. */
(function initStatistics(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AlfvenicaStatistics = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildStatistics() {
  'use strict';

  const fewest = 20; // independent measurements; with fewer the interval is too often wrong
  function quantile(sorted, fraction) {
    const position = (sorted.length - 1) * Math.min(1, Math.max(0, fraction)), lower = Math.floor(position);
    return sorted[lower] + (sorted[Math.min(lower + 1, sorted.length - 1)] - sorted[lower]) * (position - lower);
  }

  /*
   * 95 % interval of the median of neighbouring measurements that resemble each other (Gastwirth and Rubin 1975).
   * Only one thing counts: does a measurement lie above or below the median? The autocovariance of this series of signs gives the
   * number of independent measurements. It is summed over groups of lags, 1–2, 3–6, 7–14 and so on, up to the first group that is
   * no longer positive. A single lag would stop the sum too early, when noise lies on top of a slow change or when high and low
   * values take turns.
   * Gaps are kept: a pair counts only when both measurements exist. `usual` is the usual time between measurements.
   */
  function medianInterval(rows, key, usual) {
    const good = rows.filter(row => Number.isFinite(row[key])), count = good.length;
    if (!count) return null;
    const sorted = good.map(row => row[key]).sort((a, b) => a - b), median = quantile(sorted, .5), result = { count, median, independent: 0, low: null, high: null };
    if (count < 2 * fewest || !(usual > 0)) return result;
    // Steps are counted from one measurement to the next, so a slightly irregular rhythm does not add up.
    const places = [0];
    for (let index = 1; index < count; index += 1) places.push(places[index - 1] + Math.max(1, Math.round((good[index].time - good[index - 1].time) / usual)));
    const length = places[count - 1] + 1;
    if (length > 3e4) return result; // more than any interval of the page holds; the time grows with the square
    const sign = new Int8Array(length), there = new Uint8Array(length);
    good.forEach((row, index) => { sign[places[index]] = Math.sign(row[key] - median); there[places[index]] = 1; });
    let sum = count, pairs = count;
    for (let first = 1; first < length; first = 2 * first + 1) {
      let group = 0, found = 0;
      for (let lag = first; lag < Math.min(length, 2 * first + 1); lag += 1) {
        for (let index = 0; index + lag < length; index += 1) { group += sign[index] * sign[index + lag]; found += there[index] & there[index + lag]; }
        if ((sum + 2 * group) * fewest > 4 * count * count) return result; // far too few already
      }
      // A group without any pair says nothing, for example when only every second place is filled.
      if (found && group <= 0) break;
      sum += 2 * group; pairs += 2 * found;
      if (sum * fewest > count * count) return result;
    }
    // The median comes from the same data, which makes every product a little too small.
    result.independent = Math.min(count, count * count * (1 - Math.min(.5, pairs / count ** 2)) / sum);
    // A second look, for patterns that end the sum too early: the parts of the record, 4 to 32 of them, must not differ more than
    // this number of independent measurements allows. If they do, there are fewer.
    const spread = parts => {
      const sums = new Array(parts).fill(0), sizes = new Array(parts).fill(0);
      for (const place of places) { const part = Math.floor(place * parts / length); sums[part] += sign[place]; sizes[part] += 1; }
      const mean = sums.reduce((a, b) => a + b, 0) / count, filled = sizes.filter(Boolean).length;
      return sums.reduce((total, value, part) => total + (sizes[part] ? (value - mean * sizes[part]) ** 2 / (sizes[part] * count / result.independent) : 0), 0) / (filled - 1);
    };
    result.independent /= Math.max(1, ...[4, 8, 16, 32].filter(parts => count >= 4 * parts).map(spread));
    if (result.independent < fewest) return result;
    // Student’s t for 95 %, to first order.
    const t = 1.96 * (1 + (1.96 ** 2 + 1) / (4 * (result.independent - 1))), half = t / 2 / Math.sqrt(result.independent);
    const low = quantile(sorted, .5 - half), high = quantile(sorted, .5 + half);
    if (high > low) Object.assign(result, { low, high });
    return result;
  }
  // The ratio second : first of two medians of positive quantities, from both intervals (Zou and Donner 2008, on the logarithms).
  function ratioInterval(first, second) {
    if (!first || !second || !(first.median > 0 && second.median > 0)) return null;
    const ratio = second.median / first.median;
    if (!(first.low > 0 && second.low > 0)) return { ratio, low: null, high: null };
    const down = Math.hypot(Math.log(second.median / second.low), Math.log(first.high / first.median)), up = Math.hypot(Math.log(second.high / second.median), Math.log(first.median / first.low));
    return { ratio, low: ratio * Math.exp(-down), high: ratio * Math.exp(up) };
  }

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

  return Object.freeze({ fewest, medianInterval, ratioInterval, pearson, spearman });
}));
