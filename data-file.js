/* Data files for other programs: which columns there are, how they are written, and a check that reads every file again. */
(function initDataFile(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AlfvenicaDataFile = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildDataFile() {
  'use strict';

  const measured = 9, calculated = 7; // significant digits: nine give back every digit of the archive
  const vector = 'component of the magnetic field, nT', flow = 'component of the flow velocity, km/s';
  /*
   * Name of the column, factor from the units of the physics core, digits, meaning. The names hold only letters, digits and
   * underscores, so that every program can use them; "per" stands for a division. `#` is replaced by the axis and the frame.
   */
  const columns = Object.freeze({
    B: ['Bmag_nT', 1e9, measured, 'strength of the magnetic field, nT'],
    Bx: ['B#_nT', 1e9, measured, vector, 0], By: ['B#_nT', 1e9, measured, vector, 1], Bz: ['B#_nT', 1e9, measured, vector, 2],
    n: ['np_per_cm3', 1e-6, measured, 'proton density, 1/cm^3'],
    V: ['V_km_per_s', 1e-3, measured, 'flow speed, km/s'],
    Vx: ['V#_km_per_s', 1e-3, measured, flow, 0], Vy: ['V#_km_per_s', 1e-3, measured, flow, 1], Vz: ['V#_km_per_s', 1e-3, measured, flow, 2],
    T: ['Tp_eV', 1, measured, 'proton temperature, eV (1 eV = 11604.5 K)'],
    Tpar: ['Tp_par_eV', 1, measured, 'proton temperature parallel to the magnetic field, eV'],
    Tperp: ['Tp_perp_eV', 1, measured, 'proton temperature perpendicular to the magnetic field, eV'],
    ne: ['ne_per_cm3', 1e-6, measured, 'electron density, 1/cm^3'],
    Te: ['Te_eV', 1, measured, 'electron temperature, eV (1 eV = 11604.5 K)'],
    TePerp: ['Te_perp_eV', 1, measured, 'electron temperature perpendicular to the magnetic field, eV'],
    anisotropy: ['Tp_perp_per_Tp_par', 1, calculated, 'proton temperature anisotropy, T_perp / T_par'],
    betaI: ['beta_p', 1, calculated, 'proton beta, n_p k_B T_p / (B^2 / (2 mu_0))'],
    betaPar: ['beta_p_par', 1, calculated, 'proton beta with the parallel temperature'],
    betaE: ['beta_e', 1, calculated, 'electron beta'],
    betaTotal: ['beta_total', 1, calculated, 'proton beta + electron beta'],
    vA: ['vA_km_per_s', 1e-3, calculated, 'Alfven speed, B / sqrt(mu_0 n_p m_p), km/s'],
    machA: ['MA', 1, calculated, 'Alfven Mach number, V / v_A'],
    di: ['dp_km', 1e-3, calculated, 'proton inertial length, km'],
    rhoI: ['rhop_km', 1e-3, calculated, 'proton gyroradius with the thermal speed sqrt(k_B T / m_p), km'],
    de: ['de_km', 1e-3, calculated, 'electron inertial length, km'],
    rhoE: ['rhoe_km', 1e-3, calculated, 'electron gyroradius with the thermal speed sqrt(k_B T / m_e), km'],
    fci: ['fcp_Hz', 1, calculated, 'proton gyrofrequency (not the angular one), Hz'],
    pressure: ['Pdyn_p_nPa', 1e9, calculated, 'dynamic pressure of the protons, n_p m_p V^2, nPa'],
    distance: ['distance_from_Sun_km', 1e-3, measured, 'distance from the Sun, km'],
    symH: ['SYM_H_nT', 1, measured, 'SYM-H index, nT, from stations on the ground and not shifted in time'],
    sigmaC: ['sigma_c', 1, calculated, 'normalized cross helicity, 2 <dv.db> / (<dv^2> + <db^2>) with b = B / sqrt(mu_0 n_p m_p); positive when v and B change in the same direction'],
    sigmaR: ['sigma_r', 1, calculated, 'normalized residual energy, (<dv^2> - <db^2>) / (<dv^2> + <db^2>)'],
    used: ['used', 1, measured, '1: the plasma values passed the quality check; 0: they did not, or there are none, so they are NaN'],
    window1: ['window_1', 1, measured, '1: the measurement lies in window 1'],
    window2: ['window_2', 1, measured, '1: the measurement lies in window 2'],
  });
  const groups = Object.freeze([
    ['Magnetic field', ['B', 'Bx', 'By', 'Bz']],
    ['Protons', ['V', 'Vx', 'Vy', 'Vz', 'n', 'T', 'Tpar', 'Tperp']],
    ['Electrons', ['ne', 'Te', 'TePerp']],
    ['Calculated values', ['anisotropy', 'betaI', 'betaPar', 'betaE', 'betaTotal', 'vA', 'machA', 'di', 'rhoI', 'de', 'rhoE', 'fci', 'pressure']],
    ['Fluctuations', ['sigmaC', 'sigmaR']],
    ['Other', ['distance', 'symH']],
  ]);
  function column(key, frame) {
    const [name, scale, digits, meaning, index] = columns[key], axis = (frame === 'RTN' ? 'RTN' : 'xyz')[index];
    return { key, scale, digits, name: name.replace('#', `${axis}_${frame}`), meaning: index === undefined ? meaning : `${axis} ${meaning}, in ${frame} coordinates` };
  }

  /*
   * The rows of a file, from the start of `range` up to but not including its end. kind 'rows': `field` holds every time with a
   * magnetic field and `good` the measurements in use; with `everything` the others stay, but only with their magnetic field.
   * kind 'fast': `fast` holds the field in nT. kind 'waves': `waves`, already for this range. `marks`: windows shown as 0 or 1.
   */
  function collect({ kind, range, everything = false, marks = [], field = [], good = [], waves = [], fast = [] }) {
    const inside = ({ time }, [from, to]) => time >= from && time < to;
    let rows, extra = [];
    if (kind === 'fast') rows = fast.filter(row => inside(row, range)).map(({ time, ...parts }) => ({ time, ...Object.fromEntries(['Bx', 'By', 'Bz'].map(key => [key, Number.isFinite(parts[key]) ? parts[key] : NaN])) })).map(({ time, Bx, By, Bz }) => ({ time, B: Math.hypot(Bx, By, Bz) * 1e-9, Bx: Bx * 1e-9, By: By * 1e-9, Bz: Bz * 1e-9 }));
    else if (kind === 'waves') rows = waves;
    else {
      const used = new Map(good.map(row => [row.time, row]));
      const magnetic = row => Object.fromEntries(['time', 'B', 'Bx', 'By', 'Bz', 'symH', 'distance'].filter(key => key in row).map(key => [key, row[key]]));
      rows = field.filter(row => inside(row, range)).map(row => ({ ...magnetic(row), ...used.get(row.time), used: used.has(row.time) ? 1 : 0 }));
      // Without any usable plasma value the magnetic field is given alone.
      if (used.size && everything) extra = ['used']; else if (used.size) rows = rows.filter(row => row.used);
    }
    if (kind !== 'waves' && marks.length) {
      rows = rows.map(row => ({ ...row, ...Object.fromEntries(marks.map(mark => [mark.key, inside(row, mark.range) ? 1 : 0])) }));
      extra = [...extra, ...marks.map(mark => mark.key)];
    }
    // A measurement in use without a magnetic field at exactly its time would be lost without a word.
    if (kind === 'rows' && rows.filter(row => row.used).length !== good.filter(row => inside(row, range)).length) throw new Error('A measurement has no magnetic field at its time.');
    return { rows, extra };
  }

  /* Times are milliseconds since 1970 with a fraction. They are written as whole microseconds, so nothing is cut off. */
  const micro = time => Math.round(time * 1e3);
  const decimalsOf = rows => rows.every(row => micro(row.time) % 1e3 === 0) ? 3 : 6;
  function parts(time, decimals) {
    const all = micro(time), fraction = ((all % 1e6) + 1e6) % 1e6, text = new Date((all - fraction) / 1e3).toISOString();
    return { date: text.slice(0, 10), clock: text.slice(11, 19), fraction: String(fraction).padStart(6, '0').slice(0, decimals) };
  }
  const timeText = (time, decimals = 6) => { const { date, clock, fraction } = parts(time, decimals); return `${date}T${clock}.${fraction}Z`; };
  // An interval that holds the end of one of these days holds a leap second, the second 23:59:60. The data begin in 1981.
  const leapDays = ['1981-06-30', '1982-06-30', '1983-06-30', '1985-06-30', '1987-12-31', '1989-12-31', '1990-12-31', '1992-06-30', '1993-06-30', '1994-06-30', '1995-12-31', '1997-06-30', '1998-12-31', '2005-12-31', '2008-12-31', '2012-06-30', '2015-06-30', '2016-12-31'];
  const leapSecond = (start, end) => leapDays.find(day => { const midnight = Date.parse(`${day}T00:00:00Z`) + 86400e3; return start < midnight && end >= midnight; }) || '';

  const numberText = (value, { scale, digits }) => Number.isFinite(value) ? String(Number((value * scale).toPrecision(digits))) : 'NaN';
  const timeNames = (format, times) => [...(times === 'seconds' ? [] : format === 'dat' ? ['year', 'month', 'day', 'hour', 'minute', 'second'] : ['time_UTC']), ...(times === 'date' ? [] : ['t_s'])];
  /*
   * table: { rows, columns, start }; the seconds count from `start`. options: { format: 'csv' or 'dat', times: 'both', 'date' or
   * 'seconds', description: lines }. A CSV file has one line with the names. In a DAT file every line holds numbers only;
   * the names are the last line of its description.
   */
  function write({ rows, columns: chosen, start }, { format, times, description = null }, decimals = decimalsOf(rows)) {
    const separator = format === 'dat' ? ' ' : ',', names = [...timeNames(format, times), ...chosen.map(item => item.name)], zero = micro(start);
    const lines = description ? description.map(line => `# ${ascii(line)}`) : [];
    if (format === 'dat') { if (description) lines.push(`# ${names.join(' ')}`); } else lines.push(names.join(','));
    for (const row of rows) {
      const cells = [];
      if (times !== 'seconds') {
        if (format === 'dat') { const { date, clock, fraction } = parts(row.time, decimals); cells.push(...date.split('-'), clock.slice(0, 2), clock.slice(3, 5), `${clock.slice(6)}.${fraction}`); }
        else cells.push(timeText(row.time, decimals));
      }
      if (times !== 'date') cells.push(((micro(row.time) - zero) / 1e6).toFixed(decimals));
      for (const item of chosen) cells.push(numberText(row[item.key], item));
      lines.push(cells.join(separator));
    }
    return `${lines.join('\n')}\n`;
  }

  /* Reads a finished file like another program would, and compares every value with the original. Returns '' or the problem. */
  function problem(text, { rows, columns: chosen, start }, { format, times }) {
    if (/[^\x00-\x7f]/.test(text)) return 'The file holds a special character.';
    const names = [...timeNames(format, times), ...chosen.map(item => item.name)], lines = text.split('\n').filter(line => line && !line.startsWith('#'));
    if (new Set(names).size !== names.length) return 'Two columns have the same name.';
    if (format === 'dat' && text.startsWith('#') && text.split('\n').filter(line => line.startsWith('#')).pop() !== `# ${names.join(' ')}`) return 'The column names are wrong.';
    if (format === 'csv' && lines.shift() !== names.join(',')) return 'The column names are wrong.';
    if (lines.length !== rows.length) return `The file has ${lines.length} rows instead of ${rows.length}.`;
    for (let index = 0; index < rows.length; index += 1) {
      const cells = lines[index].split(format === 'dat' ? ' ' : ','), row = rows[index], where = `Row ${index + 1}`;
      if (cells.length !== names.length) return `${where} has ${cells.length} columns instead of ${names.length}.`;
      if (cells.some(cell => cell.trim() === '')) return `${where} has an empty cell.`;
      const at = name => cells[names.indexOf(name)];
      // Half a microsecond is lost by rounding; the rest is the precision of the time itself.
      if (names.includes('time_UTC')) { const [, whole, rest] = at('time_UTC').match(/^(.*\.\d{3})(\d*)Z$/) || [], read = Date.parse(`${whole}Z`); if (!Number.isFinite(read) || new Date(read).toISOString() !== `${whole}Z` || !(Math.abs(read + Number(`0.${rest || 0}`) - row.time) < 1e-3)) return `${where} has a wrong time.`; }
      if (names.includes('year')) { const [year, month, day, hour, minute, second] = cells.map(Number), date = new Date(Date.UTC(year, month - 1, day)); if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || date.getUTCFullYear() !== year || ![hour, minute].every(Number.isInteger) || ![hour, minute, second].every(value => value >= 0) || hour > 23 || minute > 59 || second >= 60 || !(Math.abs(Date.UTC(year, month - 1, day, hour, minute) + second * 1e3 - row.time) < 1e-3)) return `${where} has a wrong time.`; }
      if (names.includes('t_s') && !(Math.abs(Number(at('t_s')) * 1e3 - (row.time - start)) < 1e-3)) return `${where} has a wrong number of seconds.`;
      for (let place = 0; place < chosen.length; place += 1) {
        const { key, scale, digits, name } = chosen[place], cell = cells[names.length - chosen.length + place], value = Number.isFinite(row[key]) ? row[key] * scale : NaN;
        if (Number.isFinite(value) ? !(Math.abs(Number(cell) - value) <= .6 * 10 ** (1 - digits) * Math.abs(value)) : cell !== 'NaN') return `${where} has a wrong value of ${name}.`;
      }
      if (index && !(micro(row.time) > micro(rows[index - 1].time))) return `${where} is not later than the row before.`;
    }
    return '';
  }

  // The description is plain ASCII, so that no program stumbles over it.
  const letters = { '−': '-', '–': '-', '—': '-', '\u00a0': ' ', '’': "'", '‘': "'", '“': '"', '”': '"', '⁻': '-', '¹': '1', '²': '2', '³': '3', '⁵': '5', '×': 'x', '·': '.', '±': '+-', '°': ' degrees', β: 'beta', σ: 'sigma', μ: 'mu', ρ: 'rho', '⊥': '_perp', '∥': '_par', '…': '...', '₀': '0', ø: 'o', Ø: 'O', ß: 'ss' };
  const ascii = text => String(text).replace(/([a-z0-9])([⁻¹²³⁵]+)/gi, (all, letter, power) => `${letter}^${power}`).replace(/[^\x00-\x7f]/g, letter => letters[letter] ?? letter).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x00-\x7f]/g, '?').replace(/\s+/g, ' ').trim();

  return Object.freeze({ columns, groups, column, collect, timeText, decimalsOf, leapSecond, timeNames, write, problem, ascii });
}));
