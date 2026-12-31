'use strict';
// Data files for other programs: every value, time, unit, name and row, compared with the files of the archive.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Data = require('../spacecraft-data.js');
const DataFile = require('../data-file.js');

const read = name => fs.readFileSync(path.join(__dirname, 'spacecraft', `${name}.csv`), 'utf8');
const near = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance * Math.abs(expected), `${message}: ${actual} instead of ${expected}`);
const allKeys = DataFile.groups.flatMap(([, keys]) => keys);
// A simple reader, written without the module: names and numbers of a CSV file.
function numbers(text) {
  const lines = text.trim().split('\n').filter(line => line[0] !== '#'), names = lines[0].split(',');
  return lines.slice(1).map(line => Object.fromEntries(line.split(',').map((cell, index) => [names[index], names[index] === 'time_UTC' ? cell : Number(cell)])));
}
function open(sourceId, names, quality) {
  const source = Data.sources[sourceId], tables = names.map((name, index) => Data.parseCsv(read(name), source.requests[index]));
  const times = tables[tables.length - 1].map(row => row.time), start = Math.floor(times[0] / 1e3) * 1e3 - 60e3, end = Math.ceil(times[times.length - 1] / 1e3) * 1e3 + 60e3;
  return { sourceId, frame: source.frame, start, end, tables, result: Data.analyse(sourceId, tables, { start, end, quality }) };
}
function table(data, options = {}) {
  const { rows, extra } = DataFile.collect({ kind: 'rows', range: [data.start, data.end], field: data.result.field, good: data.result.rows, ...options });
  const keys = (options.keys || allKeys).filter(key => rows.some(row => Number.isFinite(row[key])));
  return { rows, start: data.start, columns: [...keys, ...extra].map(key => DataFile.column(key, data.frame)) };
}
const csv = { format: 'csv', times: 'both' };
const sources = { wind: open('wind', ['wind']), ace: open('ace', ['ace-protons', 'ace-field']), omni: open('omni', ['omni']), psp: open('psp', ['psp']), solo: open('solo', ['solo-protons', 'solo-field']), mms: open('mms', ['mms-ions', 'mms-electrons', 'mms-field']), burst: open('mmsburst', ['mmsburst-ions', 'mmsburst-electrons', 'mmsburst-field']) };

// Every source, format, time and choice of rows: the file passes its own check and the medians can be taken from it again.
for (const [id, data] of Object.entries(sources)) for (const everything of [false, true]) {
  const chosen = table(data, { everything });
  assert.ok(chosen.rows.length && chosen.columns.length > 3, id);
  for (const format of ['csv', 'dat']) for (const times of ['both', 'date', 'seconds']) for (const description of [null, ['A line', 'β ⊥ 10⁻³ – é']]) {
    const text = DataFile.write(chosen, { format, times, description });
    assert.equal(DataFile.problem(text, chosen, { format, times }), '', `${id} ${format} ${times}`);
    assert.match(text, /^[\x20-\x7e\n]*$/, `${id}: not plain ASCII`);
    assert.ok(text.endsWith('\n') && !text.includes('\n\n') && !text.includes('undefined') && !/Infinity|null/.test(text));
    if (format === 'dat') assert.ok(text.trim().split('\n').filter(line => line[0] !== '#').every(line => line.split(' ').every(cell => cell === 'NaN' || Number.isFinite(Number(cell)) && cell !== '')), `${id}: a DAT file holds numbers only`);
  }
  if (!data.result.rows.length) continue;
  const rows = numbers(DataFile.write(chosen, csv)).filter(row => !everything || row.used === 1 || !('used' in row));
  for (const { key, name, scale } of chosen.columns) {
    const summary = Data.summarise(data.result.rows, key);
    if (!summary || ['used', 'symH'].includes(key)) continue;
    const values = rows.map(row => row[name]).filter(Number.isFinite).sort((a, b) => a - b), middle = values.length / 2;
    const median = values.length % 2 ? values[Math.floor(middle)] : (values[middle - 1] + values[middle]) / 2;
    near(median, summary.median * scale, 1e-6, `${id}: median of ${name}`);
    assert.equal(values.length, summary.count, `${id}: number of values of ${name}`);
  }
}

{ // Digit by digit the numbers of the archive, in the right column and with the right sign.
  const cells = name => read(name).trim().split(/\r?\n/).filter(line => /^\d{4}-/.test(line)).map(line => line.split(','));
  const file = new Map(numbers(DataFile.write(table(sources.wind, { everything: true }), csv)).map(row => [row.time_UTC, row]));
  const labels = read('wind').split(/\r?\n/).find(line => /yyyy/.test(line)).replace('(10=He_OK,>1=P_OK)', '').split(','), at = label => labels.findIndex(item => item.startsWith(label));
  let compared = 0;
  for (const line of cells('wind')) {
    const row = file.get(line[0]);
    if (!row) continue;
    [['Bx_GSE_nT', 'BX_nT'], ['By_GSE_nT', 'BY_nT'], ['Bz_GSE_nT', 'BZ_nT']].forEach(([name, label]) => assert.equal(row[name], Number(line[at(label)]), name));
    if (row.used) { [['np_per_cm3', 'P+_DENSITY'], ['V_km_per_s', 'PROTON_BULK'], ['Vx_GSE_km_per_s', 'P+_VX'], ['Vy_GSE_km_per_s', 'P+_VY'], ['Vz_GSE_km_per_s', 'P+_VZ']].forEach(([name, label]) => assert.equal(row[name], Number(line[at(label)]), name)); compared += 1; }
  }
  assert.ok(compared > 10, `${compared} rows of Wind compared`);
  // MMS: the times have nanoseconds in the archive; the file keeps the microseconds instead of cutting them off.
  const burst = numbers(DataFile.write(table(sources.burst, { everything: true }), csv)), ions = new Map(cells('mmsburst-ions').map(line => [line[0].slice(0, 26), line]));
  assert.ok(burst.length > 20 && burst.every(row => /\.\d{6}Z$/.test(row.time_UTC)));
  for (const row of burst) {
    const line = ions.get(row.time_UTC.slice(0, 26));
    assert.ok(line, `No ion measurement at ${row.time_UTC}`);
    if (row.used) assert.deepEqual([row.np_per_cm3, row.Tp_par_eV, row.Tp_perp_eV, row.Vx_GSE_km_per_s, row.Vy_GSE_km_per_s, row.Vz_GSE_km_per_s], [2, 4, 5, 6, 7, 8].map(index => Number(line[index])));
  }
  // Solar Orbiter gives 12:00:29.999998211; milliseconds alone would say 12:00:29.999.
  assert.equal(DataFile.timeText(Date.parse('2022-09-30T12:00:29.999Z') + .998211), '2022-09-30T12:00:29.999998Z');
  assert.equal(DataFile.timeText(Date.parse('2022-09-30T23:59:59.999Z') + .9999), '2022-10-01T00:00:00.000000Z');
}
{ // Measurements that did not pass keep their magnetic field, and nothing else.
  const chosen = table(sources.wind, { everything: true }), rows = numbers(DataFile.write(chosen, csv)), left = rows.filter(row => row.used === 0), { counts } = sources.wind.result;
  assert.equal(rows.length - left.length, counts.used);
  assert.ok(left.length > 0);
  for (const row of left) for (const [name, value] of Object.entries(row)) if (!['time_UTC', 't_s', 'used'].includes(name)) assert.equal(Number.isFinite(value), /^B/.test(name), `${name} of a measurement that did not pass`);
  assert.ok(numbers(DataFile.write(table(sources.wind), csv)).every(row => Object.values(row).every(value => typeof value === 'string' || Number.isFinite(value))));
}
{ // The start belongs to a window and its end does not, so neighbouring windows share no row and lose none.
  const rows = Array.from({ length: 9 }, (_, index) => ({ time: index * 1e3, B: (index + 1) * 1e-9 })), take = range => DataFile.collect({ kind: 'rows', range, field: rows, good: rows }).rows.map(row => row.time);
  assert.deepEqual([...take([0, 4e3]), ...take([4e3, 9e3])], rows.map(row => row.time));
  const { rows: marked, extra } = DataFile.collect({ kind: 'rows', range: [0, 9e3], field: rows, good: rows.slice(2), everything: true, marks: [{ key: 'window1', range: [1e3, 3e3] }, { key: 'window2', range: [3e3, 5e3] }] });
  assert.deepEqual(extra, ['used', 'window1', 'window2']);
  assert.deepEqual(marked.map(row => `${row.used}${row.window1}${row.window2}`), ['000', '010', '110', '101', '101', '100', '100', '100', '100']);
  assert.equal(DataFile.collect({ kind: 'rows', range: [0, 9e3], field: rows, good: [] }).rows.length, 9, 'The magnetic field alone');
}
{ // Units, from numbers calculated by hand: 10 nT, 5 cm⁻³, 400 km/s, 10 eV.
  const row = { time: 0, ...Data.derive({ n: 5e6, V: 4e5, T: 10, B: 1e-8 }), Bx: -1e-8 }, chosen = { rows: [row], start: 0, columns: ['B', 'Bx', 'n', 'V', 'T', 'vA', 'machA', 'fci', 'di', 'rhoI', 'betaI', 'pressure'].map(key => DataFile.column(key, 'GSE')) };
  const [got] = numbers(DataFile.write(chosen, csv));
  Object.entries({ Bmag_nT: 10, Bx_GSE_nT: -10, np_per_cm3: 5, V_km_per_s: 400, Tp_eV: 10, vA_km_per_s: 97.55, MA: 4.1006, fcp_Hz: .15245, dp_km: 101.84, rhop_km: 32.31, beta_p: .20134, Pdyn_p_nPa: 1.33810 }).forEach(([name, value]) => near(got[name], value, 3e-4, name));
}
{ // Fast field: strength from the components, missing values stay as rows.
  const rows = Data.parseCsv(read('mms-fast'), Data.sources.mms.fast), range = [rows[0].time, rows[rows.length - 1].time + 1];
  const { rows: fast } = DataFile.collect({ kind: 'fast', range, fast: [...rows, { time: range[1] - .5, Bx: NaN, By: NaN, Bz: NaN }] }), chosen = { rows: fast, start: range[0], columns: ['B', 'Bx', 'By', 'Bz'].map(key => DataFile.column(key, 'GSE')) }, text = DataFile.write(chosen, csv);
  assert.equal(DataFile.problem(text, chosen, csv), '');
  assert.equal(fast.length, rows.length + 1);
  const got = numbers(text);
  rows.forEach((row, index) => { assert.deepEqual([got[index].Bx_GSE_nT, got[index].By_GSE_nT, got[index].Bz_GSE_nT], [row.Bx, row.By, row.Bz]); near(got[index].Bmag_nT, Math.sqrt(row.Bx ** 2 + row.By ** 2 + row.Bz ** 2), 1e-8, 'strength'); });
  assert.match(text, /,NaN,NaN,NaN,NaN\n$/);
}
{ // The check finds every kind of damage.
  const chosen = table(sources.wind), text = DataFile.write(chosen, csv), lines = text.trim().split('\n'), broken = change => { const copy = [...lines]; change(copy); return DataFile.problem(`${copy.join('\n')}\n`, chosen, csv); };
  const edit = (line, cell, change) => copy => { const cells = copy[line].split(','); cells[cell] = change(cells[cell]); copy[line] = cells.join(','); };
  for (const [name, change] of Object.entries({
    'a lost row': copy => copy.splice(5, 1), 'a repeated row': copy => copy.splice(5, 0, copy[5]), 'exchanged rows': copy => { [copy[3], copy[4]] = [copy[4], copy[3]]; },
    'exchanged columns': copy => { const cells = copy[2].split(','); [cells[3], cells[4]] = [cells[4], cells[3]]; copy[2] = cells.join(','); }, 'exchanged names': copy => { copy[0] = copy[0].replace('By_GSE_nT,Bz_GSE_nT', 'Bz_GSE_nT,By_GSE_nT'); },
    'a missing cell': copy => { copy[4] = copy[4].split(',').slice(0, -1).join(','); }, 'an empty cell': edit(4, 3, () => ''), 'a changed sign': edit(4, 3, cell => String(-Number(cell))), 'a changed digit': edit(4, 3, cell => String(Number(cell) * 1.000001)),
    'a lost value': edit(4, 3, () => 'NaN'), 'a time one millisecond off': edit(4, 0, cell => cell.replace(/\d(?=Z)/, digit => (Number(digit) + 1) % 10)), 'wrong seconds': edit(4, 1, cell => String(Number(cell) + .002)), 'a comma as the decimal sign': edit(4, 3, cell => cell.replace('.', ',')),
  })) assert.notEqual(broken(change), '', `The check does not find ${name}`);
  assert.equal(broken(() => {}), '');
  // The same for a DAT file: names, empty cells and impossible clock times.
  const dat = { format: 'dat', times: 'both' }, good = DataFile.write(chosen, { ...dat, description: ['A file'] });
  assert.equal(DataFile.problem(good, chosen, dat), '');
  assert.notEqual(DataFile.problem(good.replace('By_GSE_nT Bz_GSE_nT', 'Bz_GSE_nT By_GSE_nT'), chosen, dat), '');
  const minute = { rows: [{ time: 60e3, B: 1e-9 }], start: 0, columns: [DataFile.column('B', 'GSE')] }, line = DataFile.write(minute, dat);
  assert.equal(line, '1970 01 01 00 01 00.000 60.000 1\n');
  assert.equal(DataFile.problem(line, minute, dat), '');
  for (const wrong of ['1970 01 01 00 00 60.000 60.000 1\n', '1970 01 01  01 00.000 60.000 1\n', '1970 01 01 00 01 00.000 60.000  \n']) assert.notEqual(DataFile.problem(wrong, minute, dat), '', wrong);
  assert.notEqual(DataFile.problem('1969 12 32 00 01 00.000 60.000 1\n', minute, dat), '', 'The 32nd of December');
  // Dates that do not exist, and a minute below zero, although they stand for the right moment.
  const march = { rows: [{ time: Date.UTC(2023, 2, 1), B: 1e-9, Te: null }], start: Date.UTC(2023, 2, 1), columns: [DataFile.column('B', 'GSE'), DataFile.column('Te', 'GSE')] };
  assert.equal(DataFile.problem(DataFile.write(march, csv), march, csv), '', 'A value that is null is missing');
  assert.notEqual(DataFile.problem(DataFile.write(march, csv).replace('2023-03-01T', '2023-02-29T'), march, csv), '');
  assert.notEqual(DataFile.problem('2023 03 01 01 -60 00.000 0.000 1 NaN\n', march, dat), '');
  assert.notEqual(DataFile.problem('2023 03 01 0.5 -30 00.000 0.000 1 NaN\n', march, dat), '');
  assert.notEqual(DataFile.problem('2023 02 28 23.5 30 00.000 0.000 1 NaN\n', march, dat), '', 'Half an hour is not an hour');
  // Two times that become equal in the file.
  const close = { rows: [{ time: 1, B: 1e-9 }, { time: 1.0002, B: 2e-9 }], start: 0, columns: minute.columns };
  assert.notEqual(DataFile.problem(DataFile.write(close, csv), close, csv), '');
  // A missing component of the fast field stays missing, and so does the field strength.
  const hole = DataFile.collect({ kind: 'fast', range: [0, 10], fast: [{ time: 1, Bx: null, By: 3, Bz: 4 }] }).rows[0];
  assert.ok(Number.isNaN(hole.Bx) && Math.abs(hole.By - 3e-9) < 1e-20);
  assert.ok(Number.isNaN(hole.B), 'The field strength needs all three components');
  // Plasma values that did not pass the check never reach the file, whatever the row holds.
  const mixed = DataFile.collect({ kind: 'rows', range: [0, 10], everything: true, field: [{ time: 1, B: 1e-9, n: 5e6 }, { time: 2, B: 1e-9, n: 8e6 }], good: [{ time: 1, B: 1e-9, n: 5e6 }] }).rows;
  assert.deepEqual(mixed.map(row => [row.n, row.used]), [[5e6, 1], [undefined, 0]]);
  // A measurement in use must have its magnetic field.
  assert.throws(() => DataFile.collect({ kind: 'rows', range: [0, 10], field: [{ time: 1, B: 1 }], good: [{ time: 2, n: 1 }] }), /no magnetic field/);
}
{ // Names that every program can use, one meaning each; times and descriptions of every source.
  for (const frame of ['GSE', 'GSM', 'RTN']) {
    const names = Object.keys(DataFile.columns).map(key => DataFile.column(key, frame).name);
    assert.equal(new Set(names).size, names.length);
    names.forEach(name => assert.match(name, /^[A-Za-z][A-Za-z0-9_]*$/));
  }
  assert.equal(DataFile.column('By', 'RTN').name, 'BT_RTN_nT');
  assert.equal(DataFile.column('Vz', 'GSM').name, 'Vz_GSM_km_per_s');
  for (const [id, source] of Object.entries(Data.sources)) {
    assert.ok(source.stamp && (!source.fast || source.fast.stamp), `${id}: the meaning of the times is missing`);
    const texts = [...source.notes, source.stamp, source.rejects, source.screens, source.strength, source.fast?.note, source.fast?.stamp, ...source.requests.map(request => request.investigator), ...(source.qualityChoices || []).map(choice => choice.flags), source.name].filter(Boolean);
    texts.forEach(text => assert.ok(!DataFile.ascii(text).includes('?') || text.includes('?'), `${id}: a letter is lost in “${text}”`));
  }
  assert.equal(DataFile.ascii('10⁻³¹ cm⁻³, T⊥/T∥, β, Alfvén – “x”, 300 km s⁻¹'), '10^-31 cm^-3, T_perp/T_par, beta, Alfven - "x", 300 km s^-1');
}
{ // Leap seconds: only an interval that holds the end of such a day.
  const at = text => Date.parse(`${text}Z`);
  assert.equal(DataFile.leapSecond(at('2016-12-31T20:00'), at('2017-01-01T02:00')), '2016-12-31');
  assert.equal(DataFile.leapSecond(at('2016-12-31T20:00'), at('2017-01-01T00:00')), '2016-12-31', 'The second 23:59:60 lies before midnight');
  assert.equal(DataFile.leapSecond(at('2016-12-31T20:00'), at('2016-12-31T23:59')), '');
  assert.equal(DataFile.leapSecond(at('2017-01-01T00:00'), at('2017-01-02T00:00')), '');
  assert.equal(DataFile.leapSecond(at('2015-06-30T00:00'), at('2015-07-02T00:00')), '2015-06-30');
}
console.log('Data file tests passed.');
