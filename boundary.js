/* Alfvenica boundaries: direction, speed and Mach numbers of a shock from two windows, and minimum variance analysis.
 * This file knows nothing about the page. */
(function initBoundary(root, factory) {
  const api = factory(root.PlasmaPhysics || (typeof require === 'function' ? require('./plasma-physics.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AlfvenicaBoundary = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildBoundary(P) {
  'use strict';

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const minus = (a, b) => a.map((value, index) => value - b[index]);
  const times = (a, factor) => a.map(value => value * factor);
  const size = a => Math.hypot(...a);
  const degrees = angle => angle * 180 / Math.PI;
  const axes = ['x', 'y', 'z'];
  const adiabatic = 5 / 3;

  /* Shock. Rows hold n (m⁻³), Vx, Vy, Vz (m/s), Bx, By, Bz (T), T and, when measured, Te (eV). */
  const needed = ['n', 'T', ...axes.map(axis => `V${axis}`), ...axes.map(axis => `B${axis}`)];
  const usable = rows => rows.filter(row => needed.every(key => Number.isFinite(row[key])) && row.n > 0 && row.T > 0);
  // A vector product this small compared with its factors is only a rounding error.
  const negligible = 1e-6;
  function means(rows, electrons) {
    const mean = key => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
    const state = { n: mean('n'), T: mean('T'), V: axes.map(axis => mean(`V${axis}`)), B: axes.map(axis => mean(`B${axis}`)), count: rows.length };
    // Without electrons measured on both sides they are taken to be as hot as the protons.
    state.Te = electrons ? mean('Te') : state.T;
    return state;
  }

  // Each method gives a vector along the normal; its sign is chosen later. `scales` holds the size it would have if all its factors were at right angles.
  const methods = {
    magnetic: (up, down, dB) => cross(cross(down.B, up.B), dB),
    velocity: (up, down, dB, dV) => dV,
    before: (up, down, dB, dV) => cross(cross(up.B, dV), dB),
    after: (up, down, dB, dV) => cross(cross(down.B, dV), dB),
    change: (up, down, dB, dV) => cross(cross(dB, dV), dB),
  };

  const scales = {
    magnetic: (up, down, dB) => size(down.B) * size(up.B) * size(dB),
    velocity: (up, down) => Math.max(size(down.V), size(up.V)),
    before: (up, down, dB, dV) => size(up.B) * size(dV) * size(dB),
    after: (up, down, dB, dV) => size(down.B) * size(dV) * size(dB),
    change: (up, down, dB, dV) => size(dB) * size(dV) * size(dB),
  };

  const alfven = state => P.alfvenSpeed(size(state.B), state.n, 1);
  // Speed of the fast wave along the normal.
  function fastSpeed(state, normal) {
    const vA2 = alfven(state) ** 2, cs2 = adiabatic * (state.T + state.Te) * P.constants.electronVolt / P.constants.protonMass;
    const cosine2 = (dot(state.B, normal) / size(state.B)) ** 2, sum = vA2 + cs2;
    return Math.sqrt((sum + Math.sqrt(Math.max(0, sum * sum - 4 * vA2 * cs2 * cosine2))) / 2);
  }

  function shockWith(method, up, down) {
    const dB = minus(down.B, up.B), dV = minus(down.V, up.V), vector = methods[method](up, down, dB, dV), length = size(vector);
    if (!(length > negligible * scales[method](up, down, dB, dV)) || !(size(up.B) > 0 && size(down.B) > 0)) return null;
    let normal = times(vector, 1 / length);
    // The mass that enters the shock leaves it again. The normal points to the side in front of the shock.
    const speedAlong = direction => (down.n * dot(down.V, direction) - up.n * dot(up.V, direction)) / (down.n - up.n);
    let speed = speedAlong(normal), inflow = speed - dot(up.V, normal);
    if (inflow < 0) { normal = times(normal, -1); speed = -speed; inflow = -inflow; }
    const outflow = speed - dot(down.V, normal), along = dot(up.B, normal);
    return {
      normal, speed, inflow, outflow, theta: degrees(Math.acos(Math.min(1, Math.abs(along) / size(up.B)))),
      machA: inflow / alfven(up), machFast: inflow / fastSpeed(up, normal), machFastBehind: outflow / fastSpeed(down, normal),
    };
  }

  // Pieces of half the length, at most six, spread evenly over a window.
  function halves(rows) {
    const length = Math.ceil(rows.length / 2), last = rows.length - length, count = Math.min(6, last + 1);
    return Array.from({ length: count }, (_, index) => { const first = Math.round(index * last / Math.max(1, count - 1)); return rows.slice(first, first + length); });
  }

  /* Two windows on both sides of a shock. The side with the lower density is the one in front of it.
   * `change` is the typical (root mean square) change of a result when only one half of each window is used. */
  function shock(first, second) {
    const sides = [usable(first), usable(second)];
    if (sides.some(rows => rows.length < 2)) throw new Error('Each window needs at least 2 used measurements with density, velocity, temperature and magnetic field.');
    const measuredElectrons = sides.every(rows => rows.every(row => row.Te > 0)), both = sides.map(rows => means(rows, measuredElectrons)), front = both[0].n <= both[1].n ? 0 : 1, up = both[front], down = both[1 - front];
    if (up.n === down.n) throw new Error('The density is the same in both windows.');
    if (!(size(up.B) > 0 && size(down.B) > 0)) throw new Error('The mean magnetic field is zero in one of the windows.');
    const pieces = sides.every(rows => rows.length >= 4) ? sides.map(rows => halves(rows).map(part => means(part, measuredElectrons))) : null;
    const results = {};
    for (const method of Object.keys(methods)) {
      const result = shockWith(method, up, down);
      if (!result) { results[method] = null; continue; }
      if (pieces) {
        const sums = { angle: 0, theta: 0, speed: 0, machA: 0, machFast: 0 };
        let count = 0;
        for (const a of pieces[front]) for (const b of pieces[1 - front]) {
          const other = b.n > a.n ? shockWith(method, a, b) : null;
          if (!other) continue;
          count += 1;
          // A normal that points to the other side counts as turned by about 180°.
          sums.angle += degrees(Math.acos(Math.max(-1, Math.min(1, dot(other.normal, result.normal))))) ** 2;
          const same = Math.sign(dot(other.normal, result.normal)) || 1;
          sums.speed += (same * other.speed - result.speed) ** 2;
          for (const key of ['theta', 'machA', 'machFast']) sums[key] += (other[key] - result[key]) ** 2;
        }
        if (count) result.change = Object.fromEntries(Object.entries(sums).map(([key, sum]) => [key, Math.sqrt(sum / count)]));
      }
      results[method] = result;
    }
    return { front, up, down, results, ratios: { n: down.n / up.n, B: size(down.B) / size(up.B), T: down.T / up.T }, measuredElectrons };
  }

  /* The same analysis for windows of other lengths. The two edges next to the shock stay where they are and the outer edges move; both
   * windows are made longer or shorter by the same factor `scale`, which is 1 for the windows themselves. Each window keeps at least
   * three measurements and becomes at most `most` times as long, as far as the interval goes. A length has no result when the density
   * would put the front on the other side. */
  function shockLengths(rows, windows, [start, end], most = 4, steps = 40) {
    const good = usable(rows), early = windows[0][0] < windows[1][0] ? 0 : 1, [[from, inner], [outer, to]] = [windows[early], windows[1 - early]], long = [inner - from, to - outer];
    const sides = scale => [good.filter(row => row.time >= inner - scale * long[0] && row.time < inner), good.filter(row => row.time >= outer && row.time < outer + scale * long[1])];
    const before = good.filter(row => row.time < inner && row.time >= start), after = good.filter(row => row.time >= outer && row.time < end), own = sides(1);
    if (own.some(part => part.length < 3)) return [];
    // One millisecond more, because a window ends before its last moment.
    const shortest = Math.max((inner - before[before.length - 3].time) / long[0], (after[2].time + 1 - outer) / long[1]), longest = Math.max(1, Math.min(most, (inner - start) / long[0], (end - outer) / long[1]));
    const scales = [...new Set([...Array.from({ length: steps + 1 }, (_, index) => shortest + (longest - shortest) * index / steps), 1])].sort((a, b) => a - b), front = shock(...own).front, list = [];
    for (const scale of scales) {
      const parts = sides(scale), last = list[list.length - 1], same = last && parts.every((part, side) => part.length === last.counts[side]);
      if (same && scale !== 1) continue; // the same measurements as before
      if (same) list.pop();
      let found = null;
      try { found = shock(...parts); } catch (error) { /* no density step at this length */ }
      list.push({ scale, length: scale * (long[0] + long[1]) / 2, counts: parts.map(part => part.length), ratio: found && found.front === front ? found.ratios.n : null, results: found && found.front === front ? found.results : null });
    }
    return list;
  }

  /* Field and flow in the plane of the normal and the field in front of the shock, for the drawing.
   * The flow in front comes in along the normal. `angles` (from the normal, in degrees) and `speeds` belong to the whole vectors,
   * also when a part of the field or flow behind the shock points out of this plane. */
  function shockPlane({ up, down }, { normal, inflow, outflow }) {
    const into = times(normal, -1), across = minus(up.B, times(into, dot(up.B, into))), length = size(across), tangent = length > negligible * size(up.B) ? times(across, 1 / length) : null;
    if (!tangent) return null;
    const slip = minus(down.V, up.V), sideways = minus(slip, times(into, dot(slip, into)));
    return {
      angles: [up, down].map(state => degrees(Math.acos(Math.min(1, Math.abs(dot(state.B, into)) / size(state.B))))), speeds: [inflow, Math.hypot(outflow, size(sideways))],
      fieldBefore: [dot(up.B, into), dot(up.B, tangent)], fieldAfter: [dot(down.B, into), dot(down.B, tangent)],
      flowBefore: [inflow, 0], flowAfter: [outflow, dot(slip, tangent)],
    };
  }

  /* Eigenvalues (largest first) and unit vectors of a symmetric 3 × 3 matrix, by Jacobi rotations. */
  function eigen(matrix) {
    const a = matrix.map(row => [...row]), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let sweep = 0; sweep < 60; sweep += 1) {
      const off = a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2;
      if (off <= 1e-30 * (a[0][0] ** 2 + a[1][1] ** 2 + a[2][2] ** 2)) break;
      for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
        if (a[p][q] === 0) continue;
        const angle = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = (angle >= 0 ? 1 : -1) / (Math.abs(angle) + Math.hypot(angle, 1)), c = 1 / Math.hypot(t, 1), s = t * c;
        for (let k = 0; k < 3; k += 1) { const kp = a[k][p], kq = a[k][q]; a[k][p] = c * kp - s * kq; a[k][q] = s * kp + c * kq; }
        for (let k = 0; k < 3; k += 1) { const pk = a[p][k], qk = a[q][k]; a[p][k] = c * pk - s * qk; a[q][k] = s * pk + c * qk; }
        for (let k = 0; k < 3; k += 1) { const kp = v[k][p], kq = v[k][q]; v[k][p] = c * kp - s * kq; v[k][q] = s * kp + c * kq; }
      }
    }
    return [0, 1, 2].map(index => ({ value: Math.max(0, a[index][index]), vector: v.map(row => row[index]) })).sort((x, y) => y.value - x.value);
  }

  function directions(rows) {
    const mean = axes.map(axis => rows.reduce((sum, row) => sum + row[`B${axis}`], 0) / rows.length);
    const matrix = axes.map((a, i) => axes.map((b, j) => rows.reduce((sum, row) => sum + (row[`B${a}`] - mean[i]) * (row[`B${b}`] - mean[j]), 0) / rows.length));
    const [most, middle, least] = eigen(matrix);
    // N points to positive x (or away from the Sun in RTN) and L to positive z (or north); M completes the right-handed set.
    const N = times(least.vector, least.vector[0] < 0 ? -1 : 1), L = times(most.vector, most.vector[2] < 0 ? -1 : 1), M = cross(N, L);
    return { L, M, N, values: [most.value, middle.value, least.value], mean: [L, M, N].map(axis => dot(mean, axis)) };
  }

  /* Minimum variance analysis of rows { time, Bx, By, Bz }. `change` is the largest change of the directions, in degrees,
   * when up to a fifth of the window is cut off at either end. */
  function minimumVariance(rows) {
    const complete = rows.filter(row => axes.every(axis => Number.isFinite(row[`B${axis}`])));
    if (complete.length < 30) throw new Error('There are too few measurements of the magnetic field. Choose a longer window.');
    const result = directions(complete), change = { L: 0, N: 0 }, count = complete.length;
    if (!(result.values[0] > 0)) throw new Error('The magnetic field does not change in this window.');
    if (!(result.values[1] > 1e-10 * result.values[0])) throw new Error('The magnetic field changes along one line only, so the direction across the boundary cannot be found.');
    for (const from of [0, .1, .2]) for (const to of [0, .1, .2]) {
      const other = directions(complete.slice(Math.round(from * count), count - Math.round(to * count)));
      for (const key of ['L', 'N']) change[key] = Math.max(change[key], degrees(Math.acos(Math.min(1, Math.abs(dot(other[key], result[key]))))));
    }
    const turned = complete.map(row => { const field = axes.map(axis => row[`B${axis}`]); return { time: row.time, L: dot(field, result.L), M: dot(field, result.M), N: dot(field, result.N) }; });
    return { ...result, ratio: result.values[1] / result.values[2], change, rows: turned, spread: Math.sqrt(result.values[2]) };
  }

  return Object.freeze({ shock, shockLengths, shockPlane, minimumVariance, eigen, methods: Object.freeze(Object.keys(methods)) });
}));
