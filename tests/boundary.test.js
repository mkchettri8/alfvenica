'use strict';
// Shock analysis and minimum variance: artificial cases with a known answer, and shocks and boundaries that others have published.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../plasma-physics.js');
const Data = require('../spacecraft-data.js');
const Boundary = require('../boundary.js');

const near = (actual, expected, tolerance, label) => assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not within ${tolerance} of ${expected}`);
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => a.map(value => value / Math.hypot(...a));
const angle = (a, b) => Math.acos(Math.min(1, Math.abs(dot(a, b)))) * 180 / Math.PI;
const { vacuumPermeability: mu0, protonMass: mp, electronVolt: e } = P.constants;

// A shock that keeps mass, momentum, energy and magnetic flux (Rankine-Hugoniot), then turned and set in motion.
function madeShock({ n, B, theta, T, mach, normal, speed, wind }) {
  const rho = n * mp, gamma = 5 / 3, p1 = 2 * n * T * e, Bn = B * Math.cos(theta), B1 = B * Math.sin(theta), u1 = mach * P.alfvenSpeed(B, n, 1), vn2 = Bn * Bn / (mu0 * rho);
  const after = r => {
    const B2 = B1 * r * (u1 * u1 - vn2) / (u1 * u1 - r * vn2), t2 = Bn * (B2 - B1) / (mu0 * rho * u1), p2 = p1 + rho * u1 * u1 * (1 - 1 / r) + (B1 * B1 - B2 * B2) / (2 * mu0);
    const energy = (.5 * u1 * u1 + gamma / (gamma - 1) * p1 / rho + B1 * B1 / (mu0 * rho)) - (.5 * ((u1 / r) ** 2 + t2 * t2) + gamma / (gamma - 1) * p2 / (r * rho) + B2 * B2 / (mu0 * r * rho) - Bn * B2 * t2 / (mu0 * rho * u1));
    return { B2, t2, p2, energy };
  };
  let low = 1.02, high = Math.min(3.999, u1 * u1 / vn2 * .9999);
  const sign = Math.sign(after(low).energy);
  assert.notEqual(sign, Math.sign(after(high).energy), 'The artificial shock has no solution');
  for (let step = 0; step < 200; step += 1) { const middle = (low + high) / 2; if (Math.sign(after(middle).energy) === sign) low = middle; else high = middle; }
  const r = low, { B2, t2, p2 } = after(r), N = unit(normal), t = unit(cross(N, [.3, -.5, .8]));
  // N points to the front, so the plasma flows along −N as seen from the shock; the whole system moves with `wind` along t and `speed` along N.
  const frame = ([along, across]) => N.map((value, index) => -along * value + across * t[index]), field = ([along, across]) => frame([along, across]);
  const V1 = frame([u1, 0]).map((value, index) => value + speed * N[index] + wind * t[index]), V2 = frame([u1 / r, t2]).map((value, index) => value + speed * N[index] + wind * t[index]);
  const row = (density, V, B, temperature) => ({ n: density, Vx: V[0], Vy: V[1], Vz: V[2], Bx: B[0], By: B[1], Bz: B[2], T: temperature });
  return { up: row(n, V1, field([Bn, B1]), T), down: row(r * n, V2, field([Bn, B2]), p2 / (2 * r * n * e)), N, r, u1 };
}
for (const [index, given] of [
  { n: 5e6, B: 5e-9, theta: 1.2, T: 8, mach: 3, normal: [-.9, .3, -.2], speed: 480e3, wind: 40e3 },
  { n: 12e6, B: 9e-9, theta: .7, T: 15, mach: 6, normal: [-.6, -.7, .2], speed: 700e3, wind: -90e3 },
  { n: 3e6, B: 6e-9, theta: .5, T: 4, mach: 2.2, normal: [.8, .1, .5], speed: -250e3, wind: 10e3 },
].entries()) {
  const made = madeShock(given), rows = [made.up, made.up, made.up, made.up], behind = [made.down, made.down, made.down, made.down];
  for (const [first, second, front] of [[rows, behind, 0], [behind, rows, 1]]) {
    const found = Boundary.shock(first, second);
    assert.equal(found.front, front, 'The front of the shock is taken to be behind it');
    near(found.ratios.n, made.r, 1e-9, 'compression');
    for (const method of ['magnetic', 'before', 'after', 'change']) {
      const result = found.results[method];
      // The angle of two directions that are equal to 1e-8 is known to about 1e-6 degrees.
      near(angle(result.normal, made.N), 0, 1e-4, `shock ${index}, ${method}: normal`);
      assert.ok(dot(result.normal, made.N) > 0, 'The normal does not point to the front');
      near(result.speed, given.speed, 1, `shock ${index}, ${method}: speed`);
      near(result.theta, given.theta * 180 / Math.PI, 1e-4, `shock ${index}, ${method}: angle`);
      near(result.machA, given.mach, 1e-6, `shock ${index}, ${method}: Alfvén Mach number`);
      assert.ok(result.machFast > 1 && result.machFastBehind < 1, 'A fast shock is faster than the fast wave only in front');
      near(result.change.speed, 0, 1, 'change of the speed without noise');
      const plane = Boundary.shockPlane(found, result);
      near(plane.fieldAfter[0] / plane.fieldBefore[0], 1, 1e-9, 'field along the normal');
    }
  }
}
// Wind, 21 January 2012: the values of the CfA Interplanetary Shock Database, from three spectra on each side.
// https://lweb.cfa.harvard.edu/shocks/wi_data/00510/wi_00510.html
{
  const time = Date.UTC(2012, 0, 21) + 14521.5e3, { rows } = Data.analyse('wind', [Data.parseCsv(fs.readFileSync(path.join(__dirname, 'spacecraft', 'wind.csv'), 'utf8'), Data.sources.wind.requests[0])], { quality: 'strict' });
  const next = rows.findIndex(row => row.time > time), found = Boundary.shock(rows.slice(next - 4, next - 1), rows.slice(next + 1, next + 4));
  const published = { magnetic: [[-.365, .763, -.534], 78.6, 172], velocity: [[-.805, .593, .029], 84.7, 318.3], before: [[-.825, .565, -.007], 81.8, 325.4], after: [[-.826, .564, -.005], 81.8, 325.6], change: [[-.827, .562, -.002], 81.8, 326] };
  for (const [method, [normal, theta, speed]] of Object.entries(published)) {
    const result = found.results[method];
    near(angle(result.normal, unit(normal)), 0, 4.5, `${method}: normal`); assert.ok(dot(result.normal, normal) > 0);
    near(result.theta, theta, 5, `${method}: angle`); near(result.speed / 1e3, speed, 10, `${method}: speed`);
  }
  near(found.ratios.n, 1.52, .04, 'compression'); near(found.results.change.machFast, 1.71, .08, 'fast Mach number');
  // The numbers in the documentation: three measurements on each side, and the short windows that the button of the page marks.
  const docs = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replaceAll('−', '-'), three = Boundary.shock(rows.filter(row => row.time < time - 97e3).slice(-3), rows.filter(row => row.time > time + 97e3).slice(0, 3)).results.change;
  assert.ok(docs.includes(`<td>${three.theta.toFixed(0)}°, ${(three.speed / 1e3).toFixed(0)} km/s</td>`), 'The documentation gives other values for three measurements');
  const between = (from, to) => rows.filter(row => row.time >= Date.parse(from) && row.time < Date.parse(to)), short = Boundary.shock(between('2012-01-21T03:44:41Z', '2012-01-21T03:58:35Z'), between('2012-01-21T04:02:38Z', '2012-01-21T04:15:44Z')).results.change;
  assert.ok(docs.includes(`an angle of ${short.theta.toFixed(0)} ± ${short.change.theta.toFixed(0)}° between`) && docs.includes(`a speed of ${(short.speed / 1e3).toFixed(0)} ± ${(short.change.speed / 1e3).toFixed(0)} km/s`), 'The documentation gives other values for the first analysis');
}
// Solar Orbiter, 3 November 2021: Table 1 of Trotta et al. (2023), the mean of windows between 30 seconds and 5 minutes with the third mixed method.
{
  let stored = null;
  require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'events', 'twice.js'), 'utf8'), { AlfvenicaEvent: item => { stored = item; } });
  const tables = stored.files.map((text, index) => Data.parseCsv(text, Data.sources.solo.requests[index])), minute = 60e3, time = Date.parse('2021-11-03T14:04:26Z');
  const { rows } = Data.analyse('solo', tables, { start: Date.parse('2021-11-03T12:00:00Z'), end: Date.parse('2021-11-03T17:00:00Z') });
  const found = Boundary.shock(rows.filter(row => row.time >= time - 6 * minute && row.time < time - minute), rows.filter(row => row.time >= time + minute && row.time < time + 6 * minute)), result = found.results.change;
  // R points away from the Sun and T against the motion of y in GSE, so the published normal (−0.51, 0.49, −0.71) has the other sign in R and T.
  near(angle(result.normal, unit([.51, -.49, -.71])), 0, 10, 'Solar Orbiter: normal'); assert.ok(result.normal[0] > 0);
  near(result.theta, 45.3, 7, 'Solar Orbiter: angle'); near(result.speed / 1e3, 692, 80, 'Solar Orbiter: speed'); near(found.ratios.B, 2.62, .1, 'Solar Orbiter: field ratio'); near(result.machFast, 5.5, 1.5, 'Solar Orbiter: fast Mach number');
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').includes(`<td>${result.theta.toFixed(0)} ± ${result.change.theta.toFixed(0)}°, ${(result.speed / 1e3).toFixed(0)} ± ${(result.change.speed / 1e3).toFixed(0)} km/s, field ratio ${found.ratios.B.toFixed(2)}</td>`), 'The documentation gives other values for Solar Orbiter');
}
// Cases in which a method has no answer, or in which its answer must not hide a problem.
{
  const row = ([Bx, By, Bz], [Vx, Vy, Vz], n = 5, rest = {}) => ({ n: n * 1e6, T: 10, Bx: Bx * 1e-9, By: By * 1e-9, Bz: Bz * 1e-9, Vx: Vx * 1e3, Vy: Vy * 1e3, Vz: Vz * 1e3, ...rest }), four = item => [item, item, item, item];
  // Parallel fields: no normal from the field alone.
  const parallel = Boundary.shock(four(row([1, 9, 0], [-400, 0, 0])), four(row([3, 27, 0], [-500, 10, 0], 10)));
  assert.equal(parallel.results.magnetic, null, 'Parallel fields give a normal'); assert.ok(parallel.results.velocity);
  // Values that cannot be right are not used.
  const clean = Boundary.shock([row([1, 4, 0], [400, 0, 0], -3), ...four(row([1, 4, 0], [400, 0, 0]))], four(row([1, 8, 0], [500, 0, 0], 10)));
  near(clean.results.velocity.speed / 1e3 * Math.sign(clean.results.velocity.normal[0]), 600, 1e-6, 'speed without the negative density'); assert.equal(clean.up.count, 4);
  // Electrons count as measured only when both sides have them.
  const half = Boundary.shock(four(row([1, 4, 0], [400, 0, 0], 5, { Te: 90 })), four(row([1, 8, 0], [500, 0, 0], 10)));
  assert.equal(half.measuredElectrons, false); assert.equal(half.up.Te, 10);
  // A normal that points to the other side in one half is reported.
  const flips = Boundary.shock(four(row([1, 4, 0], [400, 0, 0])), [550, 550, 390, 390].map(speed => row([1, 8, 0], [speed, 0, 0], 10)));
  assert.ok(flips.results.velocity.change.angle > 60, 'A reversed normal is hidden');
  // The field behind the shock can leave the plane of the drawing; its angle is still that of the whole field.
  const tilted = Boundary.shock(four(row([3, 4, 0], [0, 0, 0])), four(row([3, 4, 12], [100, 0, 100], 10))), result = tilted.results.change, plane = Boundary.shockPlane(tilted, result);
  near(plane.angles[1], Math.acos(Math.abs(dot([3, 4, 12], result.normal)) / 13) * 180 / Math.PI, 1e-9, 'angle of the whole field'); near(plane.angles[0], result.theta, 1e-9, 'angle in front');
  // Field along the normal in front of the shock: there is no such plane.
  assert.equal(Boundary.shockPlane({ up: { B: [1e-9, 1e-9, 0], V: [0, 0, 0] }, down: { B: [1e-9, 1e-9, 1e-9], V: [2e4, 2e4, 0] } }, { normal: unit([-1, -1, 0]), inflow: 1, outflow: 1 }), null);
  // A field that changes along one line only has no direction of least change.
  assert.throws(() => Boundary.minimumVariance(Array.from({ length: 30 }, (_, index) => ({ time: index, Bx: index % 2 ? 1 : -1, By: 5, Bz: 0 }))), /one line only/);
}
// Windows of other lengths.
{
  const made = madeShock({ n: 5e6, B: 5e-9, theta: 1.2, T: 8, mach: 3, normal: [-.9, .3, -.2], speed: 480e3, wind: 40e3 }), step = 60e3, at = (index, side) => ({ ...side, time: index * step });
  const rows = [...Array.from({ length: 50 }, (_, index) => at(index, made.up)), ...Array.from({ length: 50 }, (_, index) => at(50 + index, made.down))], windows = [[39 * step, 49 * step], [51 * step, 61 * step]], whole = [0, 100 * step];
  const list = Boundary.shockLengths(rows, windows, whole);
  // Steady plasma on both sides: every length gives the shock that was put in.
  for (const { results } of list) { near(results.change.speed, 480e3, 1, 'speed at another length'); near(results.change.theta, 1.2 * 180 / Math.PI, 1e-4, 'angle at another length'); }
  assert.deepEqual(list[0].counts, [3, 3], 'The shortest windows do not have three measurements'); assert.deepEqual(list[list.length - 1].counts, [40, 40], 'The longest windows are not four times as long');
  assert.ok(list.every((item, index) => !index || item.scale > list[index - 1].scale && String(item.counts) !== String(list[index - 1].counts)), 'A length is listed twice');
  // The order of the windows does not matter, and the interval is a limit.
  assert.deepEqual(Boundary.shockLengths(rows, [...windows].reverse(), whole), list); assert.deepEqual(Boundary.shockLengths(rows, windows, [30 * step, 100 * step]).pop().counts, [19, 19]);
  // Windows of different length keep their relative length.
  for (const { counts } of Boundary.shockLengths(rows, [[29 * step, 49 * step], windows[1]], whole)) assert.ok(Math.abs(counts[0] - 2 * counts[1]) <= 2, `Unequal windows: ${counts}`);
  // Denser plasma farther in front: the front would change sides, and there is no result. With a gap the counts follow.
  const turned = rows.map(row => row.time < 30 * step ? { ...row, n: 40e6 } : row), other = Boundary.shockLengths(turned, windows, whole);
  assert.ok(other[0].results && other.at(-1).results === null && other.at(-1).ratio === null, 'A front on the other side gives a result');
  assert.deepEqual(Boundary.shockLengths(rows.filter(row => row.time < 41 * step || row.time > 44 * step), windows, whole).find(item => item.scale === 1).counts, [6, 10]);
  assert.deepEqual(Boundary.shockLengths(rows, [[47 * step, 49 * step], windows[1]], whole), [], 'Two measurements are enough for other lengths');
}
// A mean field of zero has no direction: no result instead of wrong numbers.
{
  const row = (time, By, n, Vx) => ({ time, n: n * 1e6, T: 10, Bx: 0, By: By * 1e-9, Bz: 0, Vx: Vx * 1e3, Vy: 0, Vz: 0 }), rows = [...Array.from({ length: 12 }, (_, index) => row(index, index % 2 ? 4 : -4, 5, -400)), ...Array.from({ length: 12 }, (_, index) => row(12 + index, 8, 10, -500))];
  assert.throws(() => Boundary.shock(rows.slice(4, 12), rows.slice(12, 20)), /magnetic field is zero/);
  for (const { counts, results } of Boundary.shockLengths(rows, [[5, 12], [12, 19]], [0, 24])) assert.ok(counts[0] % 2 ? results && Object.values(results).every(result => !result || [result.theta, result.speed, result.machA, result.machFast, ...Object.values(result.change || {})].every(Number.isFinite)) : results === null, 'A mean field of zero gives wrong numbers');
}
// The windows themselves give exactly the values of the table.
{
  const { rows } = Data.analyse('wind', [Data.parseCsv(fs.readFileSync(path.join(__dirname, 'spacecraft', 'wind.csv'), 'utf8'), Data.sources.wind.requests[0])], { quality: 'strict' }), t = Date.parse;
  const windows = [[t('2012-01-21T03:44:41Z'), t('2012-01-21T03:58:35Z')], [t('2012-01-21T04:02:38Z'), t('2012-01-21T04:16:32Z')]], cut = ([from, to]) => rows.filter(row => row.time >= from && row.time < to);
  const list = Boundary.shockLengths(rows, windows, [t('2012-01-21T01:00:00Z'), t('2012-01-21T07:00:00Z')]), own = list.filter(item => item.scale === 1);
  assert.equal(own.length, 1); assert.deepEqual(own[0].results, Boundary.shock(...windows.map(cut)).results, 'The curve does not go through the table');
  // The edges of the shock database, one measurement away from the shock: 82° with three measurements on each side, and about 20° less with the longest windows.
  const shock = Date.UTC(2012, 0, 21) + 14521.5e3, step = 97e3, near97 = Boundary.shockLengths(rows, [[shock - 9 * step, shock - step], [shock + step, shock + 9 * step]], [t('2012-01-21T01:00:00Z'), t('2012-01-21T07:00:00Z')]);
  assert.deepEqual(near97[0].counts, [3, 3]); near(near97[0].results.change.theta, 81.8, .5, 'angle with three measurements'); near(near97[0].results.change.speed / 1e3, 327, 1.5, 'speed with three measurements'); near(near97.at(-1).results.change.theta, 60.5, 1, 'angle with the longest windows');
}
// Too few measurements, or no difference.
assert.throws(() => Boundary.shock([], []), /at least 2/);

/* Minimum variance */
// Eigenvectors of a matrix with known axes.
{
  const axes = [unit([1, 2, 3])]; axes.push(unit(cross(axes[0], [0, 0, 1]))); axes.push(cross(axes[0], axes[1]));
  const matrix = [0, 1, 2].map(i => [0, 1, 2].map(j => [9, 4, .5].reduce((sum, value, index) => sum + value * axes[index][i] * axes[index][j], 0)));
  Boundary.eigen(matrix).forEach(({ value, vector }, index) => { near(value, [9, 4, .5][index], 1e-12, 'eigenvalue'); near(Math.abs(dot(vector, axes[index])), 1, 1e-12, 'eigenvector'); });
}
// A current sheet with noise: the normal is found, and a sheet without a clear normal is recognised by its ratio.
{
  let state = 5;
  const uniform = () => { state = (state * 1664525 + 1013904223) % 4294967296; return (state + .5) / 4294967296; }, noise = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
  const N = unit([.8, -.5, .33]), L = unit(cross(N, [.2, .9, .1]).map(value => -value)), M = cross(N, L);
  const sheet = (middle, level) => Array.from({ length: 600 }, (_, index) => { const x = (index - 300) / 60, B = [8 * Math.tanh(x), middle / Math.cosh(x), 1.5].map(value => value + level * noise()); return { time: index * 100, ...Object.fromEntries(['x', 'y', 'z'].map((axis, position) => [`B${axis}`, B[0] * L[position] + B[1] * M[position] + B[2] * N[position]])) }; });
  const clear = Boundary.minimumVariance(sheet(8, .3));
  near(angle(clear.N, N), 0, 1.5, 'normal of the sheet'); near(angle(clear.L, L), 0, 1.5, 'direction of the largest change'); near(Math.abs(clear.mean[2]), 1.5, .2, 'field across the sheet');
  assert.ok(clear.ratio > 20 && clear.change.N < 3); near(dot(cross(clear.L, clear.M), clear.N), 1, 1e-9, 'right-handed set'); assert.ok(clear.N[0] >= 0 && clear.L[2] >= 0);
  const unclear = Boundary.minimumVariance(sheet(0, 1));
  assert.ok(unclear.ratio < 1.5 && unclear.change.N > 3, 'A sheet without a clear normal is not recognised');
  assert.throws(() => Boundary.minimumVariance([]), /too few/);
}
// MMS at the magnetopause, 16 October 2015: Burch et al. (2016), caption of Figure 3, minimum variance analysis from 13:05:40 to 13:06:09 UTC.
{
  const rows = Data.parseCsv(fs.readFileSync(path.join(__dirname, 'spacecraft', 'mms-fast.csv'), 'utf8'), Data.sources.mms.fast), found = Boundary.minimumVariance(rows);
  for (const [key, published] of Object.entries({ L: [.3665, -.1201, .9226], M: [.5694, -.7553, -.3245], N: [.7358, .6443, -.2084] })) { near(angle(found[key], unit(published)), 0, 2, `Magnetopause: ${key}`); assert.ok(dot(found[key], published) > 0, `${key} points the other way`); }
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replaceAll('−', '-').includes(`(${found.N.map(value => value.toFixed(3)).join(', ')}), ${angle(found.N, unit([.7358, .6443, -.2084])).toFixed(1)}° away`), 'The documentation gives another direction');
  assert.ok(found.ratio > 2 && found.ratio < 3 && found.change.N > 20, 'The window dependence of this normal is not reported');
}
console.log('Boundary tests passed.');
