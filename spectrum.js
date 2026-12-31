/* Alfvenica magnetic power spectrum: trace spectrum of the magnetic field with Welch's method.
 * Times are in milliseconds, fields in any unit u, and the spectrum is in u²/Hz. This file knows nothing about the page. */
(function initSpectrum(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AlfvenicaSpectrum = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildSpectrum() {
  'use strict';

  const components = ['Bx', 'By', 'Bz'];
  const smallestSegment = 128;     // samples
  const mostFilled = .05;          // share of a segment that may be filled in
  const fewestSegments = 4;
  const pointsPerDecade = 20;

  // Fast Fourier transform in place; the length is a power of two.
  function transform(real, imaginary) {
    const length = real.length;
    for (let index = 1, reversed = 0; index < length; index += 1) {
      let bit = length >> 1;
      for (; reversed & bit; bit >>= 1) reversed ^= bit;
      reversed ^= bit;
      if (index < reversed) {
        [real[index], real[reversed]] = [real[reversed], real[index]];
        [imaginary[index], imaginary[reversed]] = [imaginary[reversed], imaginary[index]];
      }
    }
    for (let size = 2; size <= length; size *= 2) {
      const half = size / 2;
      for (let offset = 0; offset < half; offset += 1) {
        const angle = -2 * Math.PI * offset / size, cosine = Math.cos(angle), sine = Math.sin(angle);
        for (let first = offset; first < length; first += size) {
          const second = first + half;
          const re = real[second] * cosine - imaginary[second] * sine, im = real[second] * sine + imaginary[second] * cosine;
          real[second] = real[first] - re; imaginary[second] = imaginary[first] - im;
          real[first] += re; imaginary[first] += im;
        }
      }
    }
  }

  // Usual time step: the mean of the steps close to the median, because some archives round their times to milliseconds.
  function usualStep(rows) {
    const steps = [];
    for (let index = 1; index < rows.length; index += 1) steps.push(rows[index].time - rows[index - 1].time);
    const middle = [...steps].sort((a, b) => a - b)[steps.length >> 1];
    let sum = 0, count = 0;
    for (const step of steps) if (Math.abs(step - middle) < .5 * middle) { sum += step; count += 1; }
    return sum / count;
  }

  // The measured values one after the other. Missing ones between them are filled with a straight line and marked in `filled`.
  // After a gap the counting starts again at the next measurement, so its own values are never changed by interpolation.
  function evenly(rows, step) {
    const places = new Array(rows.length).fill(0);
    for (let index = 1; index < rows.length; index += 1) places[index] = places[index - 1] + Math.max(1, Math.round((rows[index].time - rows[index - 1].time) / step));
    const count = places[places.length - 1] + 1, values = components.map(() => new Float64Array(count)), filled = new Uint8Array(count);
    components.forEach((key, component) => {
      const series = values[component];
      series[0] = rows[0][key];
      for (let index = 1; index < rows.length; index += 1) {
        const from = places[index - 1], width = places[index] - from;
        for (let place = 1; place <= width; place += 1) series[from + place] = rows[index - 1][key] + (rows[index][key] - rows[index - 1][key]) * place / width;
        if (width > 1) filled.fill(1, from + 1, from + width);
      }
    });
    return { values, filled };
  }

  // First samples of the segments. They overlap by at least half and cover every stretch between long gaps;
  // short gaps may lie inside a segment as long as few of its values are filled in.
  function placeSegments(length, filled) {
    const count = filled.length, limit = mostFilled * length, starts = [], sums = new Float64Array(count + 1);
    for (let index = 0; index < count; index += 1) sums[index + 1] = sums[index] + filled[index];
    const cover = (from, to) => {
      if (to - from < length) return;
      const total = Math.ceil((to - from - length) / (length / 2)) + 1;
      for (let segment = 0; segment < total; segment += 1) {
        const first = from + (total > 1 ? Math.round(segment * (to - from - length) / (total - 1)) : 0);
        if (sums[first + length] - sums[first] <= limit) starts.push(first);
      }
    };
    let from = 0;
    for (let index = 0; index < count; index += 1) {
      if (!filled[index]) continue;
      let end = index;
      while (end < count && filled[end]) end += 1;
      if (end - index > limit) { cover(from, index); from = end; }
      index = end;
    }
    cover(from, count);
    return starts;
  }

  /* Trace spectrum of rows { time, Bx, By, Bz }. Returns frequencies (Hz), power (u²/Hz) and how they were made. */
  function traceSpectrum(rows) {
    const complete = rows.filter(row => components.every(key => Number.isFinite(row[key])));
    if (complete.length < 4 * smallestSegment) throw new Error('There are too few measurements for a spectrum. Choose a longer interval.');
    const step = usualStep(complete), { values, filled } = evenly(complete, step), count = filled.length;
    // The longest segment of which the record holds at least four; shorter ones when gaps leave too few.
    let length = Math.max(smallestSegment, 2 ** Math.floor(Math.log2(count / 4))), starts = placeSegments(length, filled);
    while (starts.length < fewestSegments && length > smallestSegment) { length /= 2; starts = placeSegments(length, filled); }
    if (starts.length < fewestSegments) throw new Error('The measurements have too many gaps for a spectrum. Choose another interval.');
    const window = Float64Array.from({ length }, (_, index) => .5 - .5 * Math.cos(2 * Math.PI * index / length));
    const weight = window.reduce((sum, value) => sum + value * value, 0), rate = 1000 / step;
    const power = new Float64Array(length / 2 + 1), middle = (length - 1) / 2, spread = length * (length * length - 1) / 12;
    const covered = new Uint8Array(count);
    for (const first of starts) {
      for (const series of values) {
        // The mean and the straight trend are taken away from every segment.
        let mean = 0, slope = 0;
        for (let index = 0; index < length; index += 1) { mean += series[first + index] / length; slope += series[first + index] * (index - middle) / spread; }
        const real = new Float64Array(length), imaginary = new Float64Array(length);
        for (let index = 0; index < length; index += 1) real[index] = (series[first + index] - mean - slope * (index - middle)) * window[index];
        transform(real, imaginary);
        for (let index = 1; index <= length / 2; index += 1) power[index] += (index === length / 2 ? 1 : 2) * (real[index] ** 2 + imaginary[index] ** 2) / (rate * weight * starts.length);
      }
      covered.fill(1, first, first + length);
    }
    const filledCount = filled.reduce((sum, value, index) => sum + (value && covered[index]), 0), coveredCount = covered.reduce((sum, value) => sum + value, 0);
    return {
      // The two lowest frequencies are changed by the removed trend, and the highest one is the limit of the sampling.
      frequency: Array.from({ length: length / 2 - 3 }, (_, index) => (index + 3) * rate / length), power: Array.from(power.subarray(3, length / 2)),
      rate, length, segments: starts.length, filledShare: filledCount / coveredCount, usedShare: coveredCount / count,
    };
  }

  // Mean power in steps of equal size on a logarithmic frequency axis.
  function smooth({ frequency, power }) {
    const points = [];
    let current = null;
    frequency.forEach((value, index) => {
      const bin = Math.floor(Math.log10(value) * pointsPerDecade);
      if (!current || current.bin !== bin) { current = { bin, logs: 0, sum: 0, count: 0 }; points.push(current); }
      current.logs += Math.log(value); current.sum += power[index]; current.count += 1;
    });
    return points.map(({ logs, sum, count }) => ({ frequency: Math.exp(logs / count), power: sum / count, count }));
  }

  // Straight line through the smoothed spectrum between two frequencies, on logarithmic axes. Only values inside the range are used.
  // The error describes the scatter around the line; it is smaller than the real uncertainty.
  function fitSlope({ frequency, power }, from, to) {
    const inside = frequency.map((value, index) => index).filter(index => frequency[index] >= from && frequency[index] <= to);
    const chosen = smooth({ frequency: inside.map(index => frequency[index]), power: inside.map(index => power[index]) }).filter(point => point.power > 0).map(point => [Math.log10(point.frequency), Math.log10(point.power)]);
    if (chosen.length < 5) return null;
    const mean = position => chosen.reduce((sum, point) => sum + point[position], 0) / chosen.length, x = mean(0), y = mean(1);
    const xx = chosen.reduce((sum, point) => sum + (point[0] - x) ** 2, 0), slope = chosen.reduce((sum, point) => sum + (point[0] - x) * (point[1] - y), 0) / xx;
    const rest = chosen.reduce((sum, point) => sum + (point[1] - y - slope * (point[0] - x)) ** 2, 0);
    return { slope, error: Math.sqrt(rest / (chosen.length - 2) / xx), points: chosen.length, at: value => 10 ** (y + slope * (Math.log10(value) - x)) };
  }

  return Object.freeze({ traceSpectrum, smooth, fitSlope, usualStep });
}));
