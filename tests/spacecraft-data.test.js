'use strict';
// Spacecraft data: small pieces of real CDAWeb files, checked against values that others have published.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Data = require('../spacecraft-data.js');

const file = name => fs.readFileSync(path.join(__dirname, 'spacecraft', `${name}.csv`), 'utf8');
const files = { wind: ['wind'], ace: ['ace-protons', 'ace-field'], omni: ['omni'], psp: ['psp'], solo: ['solo-protons', 'solo-field'], mms: ['mms-ions', 'mms-electrons', 'mms-field'], mmsburst: ['mmsburst-ions', 'mmsburst-electrons', 'mmsburst-field'] };
const tables = id => files[id].map((name, index) => Data.parseCsv(file(name), Data.sources[id].requests[index]));
const near = (actual, expected, tolerance, label) => assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not within ${tolerance} of ${expected}`);
const mean = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
assert.deepEqual(Object.keys(files).sort(), Object.keys(Data.sources).sort(), 'Every spacecraft needs a recorded file');

// Wind, shock of 21 January 2012 at 14521.5 s: three spectra on each side, as in the CfA Interplanetary Shock Database.
// https://lweb.cfa.harvard.edu/shocks/wi_data/00510/wi_00510.html
{
  const shock = Date.UTC(2012, 0, 21) + 14521.5e3;
  const { rows, counts } = Data.analyse('wind', tables('wind'), { quality: 'strict' });
  assert.equal(counts.total, counts.used + counts.flagged + counts.screened + counts.unmatched + counts.missing);
  const next = rows.findIndex(row => row.time > shock);
  const before = rows.slice(next - 4, next - 1), after = rows.slice(next + 1, next + 4);
  console.log('Wind before/after the shock:', ['n', 'B', 'V', 'vA', 'betaI'].map(key => `${key} ${mean(before, key).toPrecision(4)} ${mean(after, key).toPrecision(4)}`).join(', '));
  near(mean(before, 'n') / 1e6, 5.1, .2, 'density before the shock'); near(mean(after, 'n') / 1e6, 7.7, .4, 'density after the shock');
  near(mean(before, 'B') * 1e9, Math.hypot(2.2, 2.2, 3.3), .1, 'field before the shock'); near(mean(after, 'B') * 1e9, Math.hypot(3.4, 3.9, 4.9), .1, 'field after the shock');
  near(mean(before, 'vA') / 1e3, 43.67, 1.2, 'Alfvén speed before the shock'); near(mean(after, 'vA') / 1e3, 56, 1.8, 'Alfvén speed after the shock');
  near(mean(before, 'betaI'), .108, .01, 'beta before the shock'); near(mean(after, 'betaI'), .118, .015, 'beta after the shock');
}
// A good flag is not enough: this spectrum of 21 January 2012, 01:04 UTC, has flag 10 and a parallel thermal speed of 0.06 km/s.
{
  const request = Data.sources.wind.requests[0], header = file('wind').split('\n')[0];
  const failed = '2012-01-21T01:04:22.516Z,10,293.782,-293.4,-9.1,-11.2,16.6162,20.3506,0.0582656,3.88530,-0.308615,-0.198869,-4.56507,197.4,-51.3,-14.0';
  const { counts } = Data.analyse('wind', [Data.parseCsv(`${header}\n${failed}\n`, request)]);
  assert.deepEqual(counts, { total: 1, used: 0, flagged: 0, screened: 1, unmatched: 0, missing: 0 });
  // Without the parallel or perpendicular temperature a spectrum is not used either.
  const partial = failed.replace('0.0582656', '99999.9');
  assert.deepEqual(Data.analyse('wind', [Data.parseCsv(`${header}\n${partial}\n`, request)]).counts, { total: 1, used: 0, flagged: 0, screened: 0, unmatched: 0, missing: 1 });
}
// MMS 1, 28 December 2015: Table 1 of arXiv:2605.25199. The paper uses burst data and the thermal speed (2kT/m)^(1/2).
{
  const { rows, counts } = Data.analyse('mms', tables('mms'));
  assert.equal(counts.used, 60);
  for (const [key, scale, expected] of [['B', 1e9, 17.8], ['n', 1e-6, 25.6], ['T', 1e-3, .442], ['Te', 1e-3, .047]]) near(mean(rows, key) * scale / expected, 1, .05, `MMS ${key}`);
  const typical = Data.derive({ n: mean(rows, 'n'), V: mean(rows, 'V'), T: mean(rows, 'T'), B: mean(rows, 'B'), Tperp: mean(rows, 'Tperp'), Tpar: mean(rows, 'Tpar'), ne: mean(rows, 'ne'), Te: mean(rows, 'Te') });
  for (const [key, scale, expected] of [['betaI', 1, 14.4], ['betaE', 1, 1.6], ['vA', 1e-3, 77], ['di', 1e-3, 45], ['rhoI', Math.SQRT2 / 1e3, 170.4], ['fci', 1, .271]]) near(typical[key] * scale / expected, 1, .06, `MMS ${key}`);
}
// The same event in burst mode, every 25th ion measurement: the paper gives 17.8 nT, 25.6 cm⁻³, 442 eV, 47 eV, 159 km/s and (10.2, −5.8, −1.0) Earth radii.
{
  const recorded = tables('mmsburst');
  recorded.position = Data.parseCsv(file('mmsburst-position'), Data.sources.mmsburst.position);
  const { rows, place, field } = Data.analyse('mmsburst', recorded);
  assert.deepEqual([rows.length, field.length], [66, 71], 'Five of these measurements carry a flag');
  for (const [key, scale, expected] of [['B', 1e9, 17.8], ['n', 1e-6, 25.6], ['T', 1e-3, .442], ['Te', 1e-3, .047], ['V', 1e-3, 159]]) near(mean(rows, key) * scale / expected, 1, .08, `MMS burst ${key}`);
  [10.2, -5.8, -1].forEach((value, axis) => near(place[axis], value, .06, 'MMS position'));
  // The electron value is the mean of the good measurements within one ion measurement; a flagged one is left out first.
  const ions = [{ time: 0, flag: 0, n: 1, Tpar: 1, Tperp: 1, Vx: 1, Vy: 0, Vz: 0 }];
  const electrons = [1, 2, 3, 100].map((ne, index) => ({ time: index * 30, flagE: index === 3 ? 2 : 0, ne, TparE: 1, TperpE: 1 }));
  const magnetic = [0, 60, 120].map(time => ({ time, B: 5, Bx: 3, By: 4, Bz: 0 }));
  const choices = Data.sources.mmsburst.qualityChoices;
  assert.equal(Data.joinRows(Data.sources.mmsburst, [ions, electrons, magnetic], choices[0])[0].ne, 2);
  // The rule for thin plasma accepts bits 2, 7 and 13 and nothing else.
  assert.deepEqual([0, 4, 128, 8192, 8196, 1, 2, 16, 64, 516].map(flag => choices[1].test(flag)), [true, true, true, true, true, false, false, false, false, false]);
  assert.deepEqual([0, 4, 128, 2, 16, 8192].map(flag => choices[1].electrons(flag)), [true, true, true, false, false, false]);
}
// OMNI: the beta and Mach number in the archive follow its own formulas, with alpha particles and electrons included.
{
  const [table] = tables('omni'), { rows } = Data.analyse('omni', [table]);
  assert.ok(rows.length > 40);
  for (const row of rows.filter(item => item.omniBeta)) {
    const kelvin = row.T / 8.617333262e-5, density = row.n / 1e6, field = row.B * 1e9;
    near((4.16e-5 * kelvin + 5.34) * density / field ** 2 / row.omniBeta, 1, .02, 'OMNI beta');
    near(row.V / 1e3 * Math.sqrt(density) / (20 * field) / row.omniMach, 1, .02, 'OMNI Mach number');
    near(row.machA * Math.sqrt(1.2) / row.omniMach, 1, .03, 'Alfvén Mach number with 5% alpha particles');
  }
}
// Parker Solar Probe, 28 April 2021 (every 50th measurement): sub-Alfvénic, as in Kasper et al. (2021).
{
  const { rows } = Data.analyse('psp', tables('psp'));
  const mach = Data.summarise(rows, 'machA').median;
  assert.ok(mach > .7 && mach < 1, `Parker Solar Probe Alfvén Mach number ${mach}`);
}
// The magnetic field is turned to RTN with the orientation in the same file. NASA gives the flow in both systems, so the rotation can be checked.
{
  for (const [spacecraft, own, rtn, q] of [
    [[-124.478, 17.0186, -208.829], [-1.9633693, 147.60196, -4.0365449], [206.804, 22.6024, -17.6433], [.49323977, -.50691223, -.49299722, .50666385]],
    [[-161.115, -5.24003, -353.769], [-1.6872991, 147.61052, -3.9991714], [352.003, -13.477, 5.60642], [.49330485, -.50684889, -.49306261, .50660023]],
  ]) Data.rotate(q, spacecraft).forEach((value, axis) => near(value + own[axis], rtn[axis], .002, 'rotation to RTN'));
  const { rows } = Data.analyse('psp', tables('psp'));
  for (const row of rows) near(Math.hypot(row.Bx, row.By, row.Bz) / row.B, 1, 1e-6, 'field strength after the rotation');
}
// Flow and field fluctuations. A pure Alfvén wave gives ±1 and equal energies; its direction follows from the polarity of the field.
{
  const P = require('../plasma-physics.js'), n = 5e6, unit = P.alfvenSpeed(1, n, 1);
  const wave = (sign, radial, flow = 1) => Array.from({ length: 120 }, (_, index) => {
    const b = [Math.sin(index / 5), Math.cos(index / 7), Math.sin(index / 11)].map(value => value * 1e-9);
    return { time: index * 60e3, n, Bx: radial + b[0], By: b[1], Bz: b[2], Vx: 4e5 + sign * flow * unit * b[0], Vy: sign * flow * unit * b[1], Vz: sign * flow * unit * b[2] };
  });
  for (const [sign, radial, away] of [[-1, 5e-9, 1], [1, 5e-9, -1], [1, -5e-9, 1], [-1, -5e-9, -1]]) {
    const windows = Data.alfvenicity(wave(sign, radial), 1);
    assert.ok(windows.length > 50);
    for (const item of windows) { near(item.sigmaC, sign, 1e-9, 'cross helicity'); near(item.sigmaR, 0, 1e-9, 'residual energy'); near(item.correlation, sign, 1e-9, 'correlation'); near(item.away, away, 1e-9, 'direction'); }
  }
  for (const item of Data.alfvenicity(wave(1, 5e-9, .5), 1)) { near(item.sigmaR, (.25 - 1) / (.25 + 1), 1e-9, 'residual energy'); near(item.sigmaC, 2 * .5 / 1.25, 1e-9, 'cross helicity'); }
  assert.deepEqual(Data.alfvenicity(wave(1, 5e-9).slice(0, 20), 1), [], 'Too short for one window');
  // Half of the measurements left out: not enough when the usual time between them is known.
  const half = wave(1, 5e-9).filter((row, index) => index % 2 === 0);
  assert.ok(Data.alfvenicity(half, 1).length > 0); assert.deepEqual(Data.alfvenicity(half, 1, 60e3), []);
  assert.deepEqual(Data.alfvenicity(wave(1, 1.875e-8).map(row => ({ ...row, Bx: 1.875e-8, By: 0, Bz: 0, Vx: 3e5, Vy: 1, Vz: 0 })), 1), [], 'Constant data have no fluctuations');
}
// Solar Orbiter, interval AS3 of D'Amicis et al. (2026), one-minute averages: Alfvén ratio 0.808 over the whole interval, inward field, outward waves.
{
  const rows = file('solo-as3-minutes').trim().split('\n').slice(1).map(line => { const [minute, n, Vx, Vy, Vz, Bx, By, Bz] = line.split(',').map(Number); return { time: minute * 60e3, n: n * 1e6, Vx: Vx * 1e3, Vy: Vy * 1e3, Vz: Vz * 1e3, Bx: Bx * 1e-9, By: By * 1e-9, Bz: Bz * 1e-9 }; });
  const windows = Data.alfvenicity(rows, 1), sigmaR = Data.summarise(windows, 'sigmaR').median;
  near((1 + sigmaR) / (1 - sigmaR) / .808, 1, .15, 'Alfvén ratio of AS3');
  assert.ok(Data.summarise(windows, 'away').median > .85, 'AS3 is dominated by outward waves');
}
// The largest change of the field strength is the shock at 04:02 UTC; a gap is not taken for a change.
{
  const { field } = Data.analyse('wind', tables('wind'), { quality: 'wide' });
  const change = Data.largestChange(field);
  assert.ok(Math.abs(change.time - (Date.UTC(2012, 0, 21) + 14521.5e3)) < 120e3 && change.factor > 1.4 && change.factor < 1.7);
  const gap = [...Array(10).keys()].map(index => ({ time: index * 60e3, B: 1 })).concat([...Array(10).keys()].map(index => ({ time: 3600e3 + index * 60e3, B: 9 })));
  assert.equal(Data.largestChange(gap).factor, 1);
  // With a few values missing right at the change, the change is kept and marked.
  const series = missing => [...Array(20).keys()].map(index => ({ time: (index + (index > 9 ? missing : 0)) * 60e3, B: index > 9 ? 9 : 1 }));
  assert.deepEqual([0, 4].map(missing => [Data.largestChange(series(missing)).factor.toFixed(3), Data.largestChange(series(missing)).missing]), [['9.000', false], ['9.000', true]]);
}
// Solar Orbiter and ACE: joined on the right times, every row accounted for.
for (const id of ['solo', 'ace']) {
  const { counts, rows } = Data.analyse(id, tables(id));
  assert.equal(counts.total, counts.used + counts.flagged + counts.screened + counts.unmatched + counts.missing);
  // The proton data have a gap of 448 s here: those seven minutes must stay empty.
  if (id === 'solo') { assert.deepEqual([rows.length, counts.unmatched], [13, 7]); near(mean(rows, 'V') / 1e3, 383, 25, 'Solar Orbiter speed'); }
}
// The join takes the average field strength of exactly the right samples.
{
  const start = Date.UTC(2020, 0, 1), source = Data.sources.ace;
  const field = [0, 16, 32, 48, 64, 80].map((second, index) => ({ time: start + second * 1e3, B: index + 1, Bx: index, By: 0, Bz: 0 }));
  const plasma = [{ time: start, n: 1, V: 1, T: 1 }, { time: start + 64e3, n: 1, V: 1, T: 1 }];
  const joined = Data.joinRows(source, [plasma, field]);
  assert.equal(joined[0].B, 2.5); assert.equal(joined[0].unmatched, false);
  assert.equal(joined[1].unmatched, true, 'Two of four samples are not enough');
}
// The electron gyroradius uses the perpendicular temperature, as the proton gyroradius does.
{
  const values = { n: 1e7, V: 1e5, T: 100, Tpar: 100, Tperp: 100, B: 1e-8, ne: 1e7, Te: 30 };
  near(Data.derive({ ...values, TePerp: 40 }).rhoE / Data.derive({ ...values, TePerp: 10 }).rhoE, 2, 1e-9, 'electron gyroradius');
}
// Edges: data that are averaged are asked for a little beyond the interval, so the result does not depend on its limits.
{
  const start = Date.UTC(2022, 0, 1), end = start + 36e5;
  const asked = (id, index) => { const { Start, End } = Data.requestBody(Data.sources[id].requests[index], start, end).TextRequest.TimeInterval; return [Date.parse(Start) - start, Date.parse(End) - end]; };
  assert.deepEqual([asked('ace', 0), asked('ace', 1), asked('solo', 0), asked('solo', 1), asked('mms', 2)], [[0, 0], [0, 64e3], [-30e3, 30e3], [0, 0], [0, 5e3]]);
  for (const source of Object.values(Data.sources)) if (source.join) {
    const padded = source.requests[source.join.averagePlasma ? 0 : source.requests.length - 1].pad;
    assert.ok(padded[0] >= -source.join.from && padded[1] >= source.join.to, `${source.name}: the padding does not cover the join`);
  }
  assert.equal(Data.longestGap([{ time: 10 }, { time: 20 }, { time: 90 }], 0, 100), 70);
  assert.equal(Data.longestGap([], 0, 100), 100);
}
// Files that differ from what is expected are refused, never misread.
{
  const request = Data.sources.wind.requests[0], text = file('wind');
  const label = request.columns.Bx;
  assert.throws(() => Data.parseCsv(text.replace(label, 'SOMETHING_ELSE'), request), /missing/);
  const lines = text.split('\n');
  assert.throws(() => Data.parseCsv([...lines.slice(0, 2), `${lines[2]},7`].join('\n'), request), /does not match/);
  assert.throws(() => Data.parseCsv('<html>Service unavailable</html>', request), /no column names/);
}
// The field is kept where the plasma values are missing.
{
  const { counts, field, place } = Data.analyse('ace', tables('ace'));
  assert.ok(counts.missing > 0 && field.length === counts.total - counts.unmatched && field.every(row => Number.isFinite(row.Bz)));
  near(Math.hypot(...place), 240, 8, 'ACE distance from the Earth');
}
// A missing quality flag never passes, with either rule.
{
  const [strict, wide] = Data.sources.mms.qualityChoices;
  for (const choice of [strict, wide]) assert.ok(!choice.test(NaN) && !choice.electrons(NaN));
  assert.ok(!Data.sources.psp.quality({ flag: NaN }) && Data.sources.psp.quality({ flag: 0 }));
  const [ions, electrons, magnetic] = tables('mms');
  const count = Data.analyse('mms', [ions, electrons.map(row => ({ ...row, flagE: NaN })), magnetic]).counts;
  assert.equal(count.used, 0); assert.ok(count.flagged > 50);
}
// Fractions of a millisecond are kept.
{
  const request = Data.sources.mms.requests[2], [first] = file('mms-field').split('\n').filter(line => /^\d{4}-/.test(line));
  const head = file('mms-field').split('\n').find(line => /yyyy-mm-dd/i.test(line)), at = stamp => Data.parseCsv([head, first.replace(/^[^,]+/, stamp)].join('\n'), request)[0].time;
  near(at('2017-05-31T07:21:20.049984000Z') - Date.UTC(2017, 4, 31, 7, 21, 20), 49.984, 5e-4, 'time with a fraction');
  assert.equal(at('2017-05-31T07:21:20.049Z') - Date.UTC(2017, 4, 31, 7, 21, 20), 49);
}
// Without any plasma data the magnetic field is still there.
{
  const { rows, field, absent } = Data.analyse('ace', [[], tables('ace')[1]]);
  assert.deepEqual([rows.length, field.length, absent], [0, tables('ace')[1].filter(row => row.B > 0).length, 'SWEPAM']);
}
// Times and limits
assert.equal(Data.parseTime('2012-01-21 04:02'), Date.UTC(2012, 0, 21, 4, 2));
assert.equal(Data.parseTime('2012-01-21T04:02:30Z'), Date.UTC(2012, 0, 21, 4, 2, 30));
for (const wrong of ['', '2012-01-21 04:02:30.5', '21/01/2012', '2012-02-30 00:00', '2012-01-21 25:00', 'yesterday']) assert.ok(!Number.isFinite(Data.parseTime(wrong)), `“${wrong}” is not a time`);
assert.equal(Data.parseTime('2012-01-21T04:02:30.000Z'), Date.UTC(2012, 0, 21, 4, 2, 30));
for (const text of ['2012/1/21 4:02', '2012-021 04:02', '21 Jan 2012 04:02', '21 January 2012, 04:02', 'January 21, 2012 04:02', '21-Jan-2012 04:02 UTC']) assert.equal(Data.parseTime(text), Date.UTC(2012, 0, 21, 4, 2), text);
for (const wrong of ['2011-366', '2012-000', '32 Jan 2012', '21 Foo 2012', '1/2/2012 04:00']) assert.ok(!Number.isFinite(Data.parseTime(wrong)), `“${wrong}” is not a time`);
{
  const start = Date.UTC(2012, 0, 21, 22);
  for (const [text, minutes] of [['6 hours', 360], ['+30 min', 30], ['1.5 h', 90], ['2 days', 2880], ['23:00', 60], ['07:00', 540], ['2012-01-22', 120]]) assert.equal((Data.parseEnd(text, start) - start) / 60e3, minutes, text);
  for (const wrong of ['6', 'later', '25:00', '']) assert.ok(!Number.isFinite(Data.parseEnd(wrong, start)), `“${wrong}” is not an end`);
}
assert.equal(Data.timeText(Date.UTC(2015, 11, 28, 1, 52, 30)), '2015-12-28 01:52:30');
{
  const day = 864e5, start = Date.UTC(2015, 11, 1);
  assert.equal(Data.checkInterval(Data.sources.wind, start, start + day) || '', '');
  assert.ok(Data.checkInterval(Data.sources.wind, start, start - 1));
  assert.ok(Data.checkInterval(Data.sources.wind, start, start + 11 * day));
  assert.ok(Data.checkInterval(Data.sources.mms, start, start + day));
  assert.ok(Data.checkInterval(Data.sources.mms, Date.UTC(2010, 0, 1), Date.UTC(2010, 0, 1, 1)));
  assert.ok(Data.checkInterval(Data.sources.ace, Date.UTC(2025, 0, 1), Date.UTC(2025, 0, 2)));
  assert.ok(Data.checkInterval(Data.sources.wind, NaN, start));
}
// Asking CDAWeb
(async () => {
  const start = Date.UTC(2012, 0, 21, 3), end = Date.UTC(2012, 0, 21, 5);
  const calls = [];
  const answer = (body, text = file('wind')) => async (url, options = {}) => {
    calls.push([url, options]);
    return options.method === 'POST' ? { ok: true, json: async () => body } : { ok: true, text: async () => text };
  };
  const good = { FileDescription: [{ Name: 'https://cdaweb.gsfc.nasa.gov/tmp/example.csv' }] };
  assert.equal((await Data.fetchTables('wind', start, end, { fetcher: answer(good) }))[0].length, tables('wind')[0].length);
  const sent = JSON.parse(calls[0][1].body);
  assert.deepEqual(sent.TextRequest.TimeInterval, { Start: '2012-01-21T03:00:00.000Z', End: '2012-01-21T05:00:00.000Z' });
  assert.equal(sent.TextRequest.DatasetRequest.DatasetId, 'WI_H1_SWE');
  assert.deepEqual(Object.keys(sent.TextRequest).sort(), ['DatasetRequest', 'Format', 'TimeInterval'], 'Only the dataset and the times are sent');
  await assert.rejects(Data.fetchTables('wind', start, end, { fetcher: answer({ Status: ['No data available for the specified time range.'] }) }), /no .* data for this interval/);
  await assert.rejects(Data.fetchTables('wind', start, end, { fetcher: answer({ Error: ['Unknown variable'] }) }), /Unknown variable/);
  await assert.rejects(Data.fetchTables('wind', start, end, { fetcher: answer({ FileDescription: [{ Name: 'https://example.org/x.csv' }] }) }), /another server/);
  await assert.rejects(Data.fetchTables('wind', start, end, { fetcher: async () => ({ ok: false, status: 503 }) }), /503/);
  // MMS also asks for its position. Without it the data are still used.
  const mmsFiles = [...files.mms.map(file), file('mmsburst-position')];
  const mms = failing => { let index = -1; return async (url, options = {}) => { if (options.method === 'POST') { index += 1; return index === 3 && failing ? { ok: false, status: 503 } : { ok: true, json: async () => good }; } return { ok: true, text: async () => mmsFiles[index] }; }; };
  assert.equal((await Data.fetchTables('mms', start, end, { fetcher: mms(false) })).position.length, 11);
  assert.equal((await Data.fetchTables('mms', start, end, { fetcher: mms(true) })).position, undefined);
  // ACE without plasma: the field is used. Without both, the first message is given.
  const ace = field => { let index = -1; return async (url, options = {}) => { if (options.method === 'POST') { index += 1; return { ok: true, json: async () => index === 1 && field ? good : { Status: ['No data available.'] } }; } return { ok: true, text: async () => file('ace-field') }; }; };
  const found = await Data.fetchTables('ace', start, end, { fetcher: ace(true) });
  assert.deepEqual([found[0].length, found[1].length > 100], [0, true]);
  await assert.rejects(Data.fetchTables('ace', start, end, { fetcher: ace(false) }), /no SWEPAM data/);
  // The example of the first page: the stored text is the recorded answer of CDAWeb, and it gives the values of the event.
{
  const Example = require('../spacecraft-example.js');
  const source = Data.sources[Example.sourceId];
  assert.equal(Example.files.length, source.requests.length, 'The example does not hold all files');
  const recorded = fs.readFileSync(path.join(__dirname, 'spacecraft', 'wind.csv'), 'utf8').trim().split(/\r?\n/), storedLines = new Set(Example.files[0].split('\n'));
  assert.ok(recorded.length > 70 && recorded.every(line => storedLines.has(line)), 'The example differs from the recorded data');
  const [start, end] = [Data.parseTime(Example.from), Data.parseTime(Example.to)];
  const tables = Example.files.map((text, index) => Data.parseCsv(text, source.requests[index]));
  assert.ok(tables[0].every(row => row.time >= start && row.time < end) && tables[0][0].time - start < 120e3 && end - tables[0].at(-1).time < 120e3, 'The example does not cover its interval');
  const { field, counts } = Data.analyse(Example.sourceId, tables, { start, end });
  assert.deepEqual([counts.used, counts.total, counts.flagged], [212, 219, 5], 'Unexpected number of measurements in the example');
  assert.equal(new Date(Data.largestChange(field.filter(row => row.B > 0)).time).toISOString().slice(0, 16), '2012-01-21T04:01', 'The shock is not where the text says');
  const page = fs.readFileSync(path.join(__dirname, '..', 'spacecraft-page.js'), 'utf8').match(new RegExp(`\\{ id: '${Example.id}', source: '([a-z]+)', from: '([^']+)', to: '([^']+)'`));
  assert.deepEqual(page.slice(1), [Example.sourceId, Example.from, Example.to], 'The stored example is not the known event of the page');
}

// The other known events: each file holds the interval of the page, all its data sets, and the known number of measurements.
{
  const expected = { twice: [293, 300], march: [2266, 2880], may: [2118, 2880], cloud: [1138, 2016], vanish: [3289, 4050], wings: [1121, 1440], ejection: [1484, 1800], corona: [5304, 5304], sheet: [1030, 1030], switchback: [2060, 2060], slow: [713, 720], sheath: [1744, 1773], layer: [258, 333], magnetopause: [51, 53], tail: [1425, 1600] };
  const folder = path.join(__dirname, '..', 'events');
  const pageText = fs.readFileSync(path.join(__dirname, '..', 'spacecraft-page.js'), 'utf8');
  const events = [...pageText.matchAll(/\{ id: '(\w+)', source: '(\w+)', (?:quality: '(\w+)', )?from: '([^']+)', to: '([^']+)'(?:, other: '(\w+)', shift: (-?\d+))?/g)].filter(match => match[1] !== 'shock');
  assert.deepEqual(fs.readdirSync(folder).sort(), events.map(match => `${match[1]}.js`).sort(), 'The folder events does not hold exactly the known events');
  for (const [, id, sourceId, quality, from, to, other, shift] of events) {
    let item = null;
    new Function('AlfvenicaEvent', fs.readFileSync(path.join(folder, `${id}.js`), 'utf8'))(value => { item = value; });
    assert.equal(item.id, id);
    const start = Data.parseTime(from), end = Data.parseTime(to);
    const check = (entry, name, first, last) => {
      assert.deepEqual([entry.sourceId, Data.parseTime(entry.from), Data.parseTime(entry.to)], [name, first, last], `${id}: another interval than on the page`);
      assert.ok(Date.parse(entry.retrieved) > Date.parse('2026-12-01'), `${id}: no date`);
      const source = Data.sources[name];
      assert.equal(entry.files.length, source.requests.length, `${id}: a data set is missing`);
      const tables = entry.files.map((text, index) => Data.parseCsv(text, source.requests[index]));
      tables.forEach(rows => assert.ok(rows.length && rows.every(row => row.time > first - 120e3 && row.time < last + 120e3), `${id}: times outside the interval`));
      if (source.position) { tables.position = Data.parseCsv(entry.position, source.position); assert.ok(tables.position.length, `${id}: no position`); }
      return Data.analyse(name, tables, { start: first, end: last, quality });
    };
    const { counts } = check(item, sourceId, start, end);
    assert.deepEqual([counts.used, counts.total], expected[id], `${id}: unexpected number of measurements`);
    assert.equal(Boolean(item.other), Boolean(other), `${id}: second spacecraft`);
    if (other) check(item.other, other, start - shift * 60e3, end - shift * 60e3);
  }
}

// Corrections of 2.3.1.
{
  // A missing measurement next to the change leaves its time open.
  const at = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11], jump = at.map((minute, index) => ({ time: minute * 60e3, B: index < 5 ? 1 : 10 }));
  assert.deepEqual([Data.largestChange(jump).last, Data.largestChange(jump).time, Data.largestChange(jump).missing], [240e3, 420e3, true], 'The gap at the change is not named');
  assert.equal(Data.largestChange(jump.map((row, index) => ({ ...row, time: index * 60e3 }))).missing, false);
  // Durations are rounded to whole seconds, as the form shows them.
  assert.deepEqual(['1.5 s', '0.25 min', '90 s'].map(text => Data.parseEnd(text, 0)), [2000, 15000, 90000]);

  const events = name => { let item = null; new Function('AlfvenicaEvent', fs.readFileSync(path.join(__dirname, '..', 'events', `${name}.js`), 'utf8'))(value => { item = value; }); return item; };
  const read = item => Object.assign(item.files.map((text, index) => Data.parseCsv(text, Data.sources[item.sourceId].requests[index])), item.position ? { position: Data.parseCsv(item.position, Data.sources[item.sourceId].position) } : {});
  // The position belongs to the interval on the page, also after zooming in.
  const crossing = events('magnetopause'), tables = read(crossing), start = Data.parseTime(crossing.from);
  tables.position = [0, 60e3, 120e3].map((later, index) => ({ time: start + later, x: (9 + index) * 6371.2, y: 0, z: 0 }));
  const placeAt = (from, to) => Math.round(Data.analyse('mms', tables, { start: start + from, end: start + to }).place[0]);
  assert.deepEqual([placeAt(0, 30e3), placeAt(100e3, 150e3), placeAt(0, 180e3), placeAt(70e3, 80e3)], [9, 11, 10, 10], 'The position is taken from other times');
  // Neither component of the electron temperature can be negative.
  const good = Data.analyse('mms', read(crossing)).rows.length, bad = read(crossing);
  bad[1].forEach(row => { row.TparE = -10; });
  assert.ok(good > 40 && Data.analyse('mms', bad).rows.length === 0, 'A negative parallel electron temperature is used');
  const burst = events('tail'), burstTables = read(burst);
  burstTables[1].forEach((row, index) => { if (index % 5 === 0) row.TparE = -10; });
  assert.ok(Data.analyse('mmsburst', burstTables, { quality: 'wide' }).rows.every(row => row.Te > 100), 'Negative values enter the average');
  // OMNI writes 998 for a beta above 1000: this is not a measured value.
  const storm = read(events('may'));
  storm[0].forEach(row => { row.omniBeta = 998; });
  assert.ok(Data.analyse('omni', storm).rows.every(row => row.omniBeta === undefined), 'The replacement value 998 is taken as a beta');
  // Solar Orbiter: a minute without good plasma values is counted as poor quality, not as missing data.
  const poor = read(events('slow')), first = Data.analyse('solo', poor).counts;
  const from = poor[1][100].time - 30e3, until = poor[1][103].time - 30e3;
  poor[0].forEach(row => { if (row.time >= from && row.time < until) row.quality = 1; });
  const second = Data.analyse('solo', poor).counts;
  assert.deepEqual([second.flagged - first.flagged, second.unmatched - first.unmatched, first.used - second.used], [3, 0, 3]);
}

console.log('Spacecraft data tests passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
