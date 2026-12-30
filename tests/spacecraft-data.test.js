'use strict';
// Spacecraft data: small pieces of real CDAWeb files, checked against values that others have published.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Data = require('../spacecraft-data.js');

const file = name => fs.readFileSync(path.join(__dirname, 'spacecraft', `${name}.csv`), 'utf8');
const files = { wind: ['wind'], ace: ['ace-protons', 'ace-field'], omni: ['omni'], psp: ['psp'], solo: ['solo-protons', 'solo-field'], mms: ['mms-ions', 'mms-electrons', 'mms-field'] };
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
  const failed = '2012-01-21T01:04:22.516Z,10,293.782,16.6162,20.3506,0.0582656,3.88530,-0.308615,-0.198869,-4.56507';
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
  const field = [0, 16, 32, 48, 64, 80].map((second, index) => ({ time: start + second * 1e3, B: index + 1 }));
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
// Times and limits
assert.equal(Data.parseTime('2012-01-21 04:02'), Date.UTC(2012, 0, 21, 4, 2));
assert.equal(Data.parseTime('2012-01-21T04:02:30Z'), Date.UTC(2012, 0, 21, 4, 2, 30));
for (const wrong of ['', '2012-01-21 04:02:30.5', '21/01/2012', '2012-02-30 00:00', '2012-01-21 25:00', 'yesterday']) assert.ok(!Number.isFinite(Data.parseTime(wrong)), `“${wrong}” is not a time`);
assert.equal(Data.parseTime('2012-01-21T04:02:30.000Z'), Date.UTC(2012, 0, 21, 4, 2, 30));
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
  console.log('Spacecraft data tests passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
