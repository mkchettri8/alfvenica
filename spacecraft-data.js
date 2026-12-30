/* Public spacecraft data from NASA CDAWeb: requests, quality rules, joining and derived plasma parameters. */
(function initSpacecraftData(root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./plasma-physics.js') : root.PlasmaPhysics);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AlfvenicaSpacecraft = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildSpacecraftData(P) {
  'use strict';

  if (!P) throw new Error('Spacecraft data require the physics core');

  const serviceUrl = 'https://cdaweb.gsfc.nasa.gov/WS/cdasr/1/dataviews/sp_phys/datasets';
  const { electronVolt: EV, protonMass: MP, boltzmannConstant: KB } = P.constants;
  const HOUR = 3600e3;

  // Unit conversions into the units of the physics core: m⁻³, T, eV, m/s.
  const perCc = value => value * 1e6;
  const nanotesla = value => value * 1e-9;
  const kms = value => value * 1e3;
  const kelvin = value => value * KB / EV;
  // The archive defines W by W² = 2 k_B T / m_p.
  const mostProbableSpeed = value => MP * (value * 1e3) ** 2 / (2 * EV);
  const size = (x, y, z) => Math.hypot(x, y, z);

  /*
   * Each request names one dataset. `columns` maps our names to the column labels of the CDAWeb text file, which
   * are checked when the file arrives. `cadence` is in seconds; `bin` asks CDAWeb to average before sending.
   */
  const sources = Object.freeze({
    wind: {
      name: 'Wind', region: 'Solar wind; near L1 since 2004', maximumHours: 240, cadence: 97, support: 92, first: '1994-11-17',
      requests: [{
        dataset: 'WI_H1_SWE', doi: '10.48322/nasd-j276', investigator: 'K. Ogilvie', instrument: 'SWE and MFI', cadence: 97,
        variables: ['fit_flag', 'Proton_V_nonlin', 'Proton_W_nonlin', 'Proton_Wperp_nonlin', 'Proton_Wpar_nonlin', 'Proton_Np_nonlin', 'BX', 'BY', 'BZ'],
        columns: { flag: 'FIT_FLAG_(10=He_OK,>1=P_OK)', V: 'PROTON_BULK_SPEED_km/s', W: 'P+_W_NONLIN_km/s', Wperp: 'P+_WPERP_NONLIN_km/s', Wpar: 'P+_WPAR_NONLIN_km/s', n: 'P+_DENSITY_cm^{-3}', Bx: 'BX_nT', By: 'BY_nT', Bz: 'BZ_nT' },
        fill: { flag: -128, V: 99999.9, W: 99999.9, Wperp: 99999.9, Wpar: 99999.9, n: 100000, Bx: 100000, By: 100000, Bz: 100000 },
      }],
      qualityChoices: [
        { id: 'strict', label: 'Fit flag 10 only', test: flag => flag === 10 },
        { id: 'wide', label: 'Fit flags 2 to 10', test: flag => flag >= 2 && flag <= 10 },
      ],
      rejects: 'fit flag outside the chosen rule',
      // A few spectra with a good flag have an implausible fit, for example a parallel thermal speed of 0.06 km/s.
      screen: r => { const ratio = (r.Wperp / r.Wpar) ** 2; return !(ratio < .1 || ratio > 10); },
      screens: 'T⊥/T∥ below 0.1 or above 10',
      row: r => ({ n: perCc(r.n), V: kms(r.V), T: mostProbableSpeed(r.W), Tperp: mostProbableSpeed(r.Wperp), Tpar: mostProbableSpeed(r.Wpar), B: nanotesla(size(r.Bx, r.By, r.Bz)) }),
      notes: [
        'Proton values come from fits to 92-second spectra; B is the average field during the same spectrum.',
        'Measurements with T⊥/T∥ below 0.1 or above 10 are left out, whatever their flag. This limit is a choice made in Alfvenica, not a rule of the archive.',
        'Flags 3 to 5 set the proton temperature equal to the alpha-particle temperature. Flags 2 and 6 to 9 mark problems with the alpha particles.',
      ],
    },
    ace: {
      name: 'ACE', region: 'Solar wind near L1', maximumHours: 72, cadence: 64, support: 64, first: '1998-02-04', last: '2024-07-09',
      requests: [{
        dataset: 'AC_H0_SWE', doi: '10.48322/tsfn-6v47', investigator: 'D. J. McComas', instrument: 'SWEPAM', cadence: 64,
        variables: ['Np', 'Vp', 'Tpr'], columns: { n: 'H_DENSITY_#/cc', V: 'SW_H_SPEED_km/s', T: 'H_TEMP_RADIAL_Kelvin' },
      }, {
        dataset: 'AC_H0_MFI', doi: '10.48322/e0dc-0h53', investigator: 'N. Ness', instrument: 'MAG', cadence: 16,
        variables: ['Magnitude'], columns: { B: '<|B|>_nT' }, pad: [0, 64e3],
      }],
      join: { from: 0, to: 64e3, minimum: 3 },
      row: r => ({ n: perCc(r.n), V: kms(r.V), T: kelvin(r.T), B: nanotesla(r.B) }),
      notes: [
        'The temperature is the radial component only, so beta and the gyroradius are estimates when the plasma is anisotropic.',
        'The proton density is often missing in fast or disturbed wind. The rows that remain may then not represent the interval.',
        'B is the average field strength within each 64-second plasma measurement, from at least 3 of its 4 values.',
      ],
    },
    omni: {
      name: 'OMNI, 1 minute', region: 'Solar wind shifted to the nose of the Earth’s bow shock', maximumHours: 240, cadence: 60, support: 60, first: '1981-01-01',
      requests: [{
        dataset: 'OMNI_HRO_1MIN', doi: '10.48322/45bb-8792', investigator: 'J. H. King and N. Papitashvili', instrument: 'several spacecraft', cadence: 60,
        variables: ['F', 'flow_speed', 'proton_density', 'T', 'Beta', 'Mach_num'],
        columns: { B: 'MAG_AVG_B-VECTOR_nT', V: 'FLOW_SPEED__GSE_km/s', n: 'PROTON_DENSITY_n/cc', T: 'TEMPERATURE_K', omniBeta: 'PLASMA_BETA_', omniMach: 'ALFVEN_MACH_NO._' },
        fill: { B: 9999.99, V: 99999.9, n: 999.99, T: 9999999, omniBeta: 999.99, omniMach: 999.9 },
      }],
      row: r => ({ n: perCc(r.n), V: kms(r.V), T: kelvin(r.T), B: nanotesla(r.B) }),
      notes: [
        'The data are shifted in time to the bow shock. They are not measured there, and the field and plasma can come from different spacecraft.',
        'OMNI’s own beta also contains assumed electrons and alpha particles, so it is larger than the proton beta shown here.',
      ],
    },
    psp: {
      name: 'Parker Solar Probe', region: 'Inner heliosphere', maximumHours: 12, cadence: 7, support: 3.5, first: '2018-10-02',
      requests: [{
        dataset: 'PSP_SWP_SPI_SF00_L3_MOM', doi: '10.48322/vw42-m541', investigator: 'M. L. Stevens', instrument: 'SPAN-I, with FIELDS magnetic field', cadence: 7,
        variables: ['QUALITY_FLAG', 'DENS', 'VEL_RTN_SUN', 'TEMP', 'SUN_DIST', 'MAGF_SC'],
        columns: { flag: 'QUALITY_FLAG_', n: 'DENSITY_cm^-3', T: 'TEMPERATURE_eV', distance: 'SUN_DISTANCE_km', Vx: 'VX_RTN_km/s', Vy: 'VY_RTN_km/s', Vz: 'VZ_RTN_km/s', Bx: 'BX_SC_nT', By: 'BY_SC_nT', Bz: 'BZ_SC_nT' },
      }],
      // Counter overflow, spoiler test, over-deflection, bad energy table and detector test (bits 0, 3, 8, 10, 11).
      quality: r => (r.flag & 0b110100001001) === 0,
      rejects: 'instrument test or fault flag',
      row: r => ({ n: perCc(r.n), V: kms(size(r.Vx, r.Vy, r.Vz)), T: r.T, B: nanotesla(size(r.Bx, r.By, r.Bz)), distance: r.distance * 1e3 }),
      notes: [
        'These are partial moments: the heat shield can hide part of the protons from the instrument, mostly far from the closest approach. The density is then too low and the temperature is wrong. No flag marks this.',
        'Even with a sufficient view, the instrument team estimates systematic uncertainties of 25–30% in density and 10–15% in temperature.',
        'The speed is in the frame of the Sun.',
      ],
    },
    solo: {
      name: 'Solar Orbiter', region: 'Inner heliosphere', maximumHours: 24, cadence: 60, support: 60, first: '2020-07-07',
      requests: [{
        dataset: 'SOLO_L2_SWA-PAS-GRND-MOM', doi: null, investigator: 'C. J. Owen', instrument: 'SWA-PAS', cadence: 4,
        variables: ['quality_factor', 'N', 'V_RTN', 'T'], columns: { quality: 'QUALITY_FACTOR_', n: 'DENSITY_cm^-3', T: 'TEMPERATURE_eV', Vx: 'VR_RTN_km/s', Vy: 'VT_RTN_km/s', Vz: 'VN_RTN_km/s' }, pad: [30e3, 30e3],
      }, {
        dataset: 'SOLO_L2_MAG-RTN-NORMAL-1-MINUTE', doi: null, investigator: 'T. Horbury', instrument: 'MAG', cadence: 60,
        variables: ['B_RTN'], columns: { Bx: 'B_R_nT', By: 'B_T_nT', Bz: 'B_N_nT' },
      }],
      join: { from: -30e3, to: 30e3, minimum: 8, averagePlasma: true },
      averagedQuality: r => r.quality < .2,
      row: r => ({ n: perCc(r.n), V: kms(size(r.Vx, r.Vy, r.Vz)), T: r.T, B: nanotesla(size(r.Bx, r.By, r.Bz)) }),
      notes: [
        'Plasma values, measured about every 4 seconds, are averaged over the same minute as the magnetic field vector, from at least 8 values.',
        'Only measurements with a quality factor below 0.2 are used, the usual limit for this instrument. Below about 300 km s⁻¹ the instrument misses part of the protons.',
        'The magnetic field has its own quality flag, but CDAWeb does not pass it on, so it is not checked here. Look at it in the original files before you publish.',
      ],
    },
    mms: {
      name: 'MMS 1', region: 'Magnetosheath, magnetopause and magnetotail', maximumHours: 2, cadence: 4.5, support: 4.5, first: '2015-09-01', electrons: true,
      requests: [{
        dataset: 'MMS1_FPI_FAST_L2_DIS-MOMS', doi: '10.48322/kgr0-yb53', investigator: 'J. Burch, C. Pollock and B. Giles', instrument: 'FPI-DIS', cadence: 4.5,
        variables: ['mms1_dis_errorflags_fast', 'mms1_dis_numberdensity_fast', 'mms1_dis_bulkv_gse_fast', 'mms1_dis_temppara_fast', 'mms1_dis_tempperp_fast'],
        columns: { flag: 'ERRFLAGS_32-bit_error_flags', n: 'N_cm^-3', Tpar: 'ET_PARA_eV', Tperp: 'ET_PERP_eV', Vx: 'VX_GSE_km/s', Vy: 'VY_GSE_km/s', Vz: 'VZ_GSE_km/s' },
      }, {
        dataset: 'MMS1_FPI_FAST_L2_DES-MOMS', doi: '10.48322/550t-zy35', investigator: 'J. Burch, C. Pollock and B. Giles', instrument: 'FPI-DES', cadence: 4.5, role: 'electrons',
        variables: ['mms1_des_errorflags_fast', 'mms1_des_numberdensity_fast', 'mms1_des_temppara_fast', 'mms1_des_tempperp_fast'],
        columns: { flagE: 'FPI1/DES_32-BIT_ERROR_FLAGS_(0=Good)', ne: 'N_cm^-3', TparE: 'ET_PARA_eV', TperpE: 'ET_PERP_eV' },
      }, {
        dataset: 'MMS1_FGM_SRVY_L2', doi: '10.48322/mxbx-r466', investigator: 'J. Burch and C. Russell', instrument: 'FGM', cadence: 1, bin: 1,
        variables: ['mms1_fgm_b_gse_srvy_l2_clean'], columns: { B: 'BT_nT' }, pad: [0, 5e3],
      }],
      join: { from: 0, to: 4500, minimum: 4 },
      quality: r => r.flag === 0 && r.flagE === 0,
      rejects: 'ion or electron quality flag not zero',
      row: r => ({ n: perCc(r.n), V: kms(size(r.Vx, r.Vy, r.Vz)), T: (r.Tpar + 2 * r.Tperp) / 3, Tpar: r.Tpar, Tperp: r.Tperp, ne: perCc(r.ne), Te: (r.TparE + 2 * r.TperpE) / 3, TePerp: r.TperpE, B: nanotesla(r.B) }),
      notes: [
        'The ions are taken as protons. The speed is in the frame of the spacecraft.',
        'FPI is made for the hot plasma of the magnetosheath and magnetosphere. In the solar wind its ion temperature and density are not reliable, and in very thin plasma the moments are uncertain.',
        'Only measurements with all ion and electron quality flags at zero are used. One of these flags marks ion flows faster than 2.5 times the thermal speed, so cold fast plasma is left out.',
        'B is the average field strength within each 4.5-second plasma measurement, from at least 4 averages of 1 second.',
      ],
    },
  });

  function parseTime(text) {
    const match = String(text ?? '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s/]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.0+)?)?)?\s*(?:Z|UTC|UT)?$/i);
    if (!match) return NaN;
    const [, year, month, day, hour = 0, minute = 0, second = 0] = match.map((part, index) => index && part !== undefined ? Number(part) : part);
    const time = Date.UTC(year, month - 1, day, hour, minute, second);
    const date = new Date(time);
    const same = date.getUTCMonth() === month - 1 && date.getUTCDate() === day && hour < 24 && minute < 60 && second < 60;
    return same ? time : NaN;
  }
  const timeText = time => new Date(time).toISOString().slice(0, time % 60e3 ? 19 : 16).replace('T', ' ');

  function checkInterval(source, start, end) {
    if (!Number.isFinite(start)) return 'Write the start as year-month-day hour:minute, for example 2022-01-10 06:00.';
    if (!Number.isFinite(end)) return 'Write the end as year-month-day hour:minute, for example 2022-01-10 18:00.';
    if (end <= start) return 'The end must be later than the start.';
    if (end - start > source.maximumHours * HOUR) return `Choose at most ${source.maximumHours >= 48 ? `${source.maximumHours / 24} days` : `${source.maximumHours} hours`} for ${source.name}.`;
    if (end <= Date.parse(`${source.first}T00:00:00Z`)) return `${source.name} data start on ${source.first}.`;
    if (source.last && start > Date.parse(`${source.last}T23:59:59Z`)) return `This ${source.name} dataset ends on ${source.last}.`;
    return '';
  }

  function requestBody(request, start, end) {
    const text = {
      // Data that are averaged over another instrument's measurement reach a little beyond the interval, so its edges are complete.
      TimeInterval: { Start: new Date(start - (request.pad?.[0] || 0)).toISOString(), End: new Date(end + (request.pad?.[1] || 0)).toISOString() },
      DatasetRequest: { DatasetId: request.dataset, VariableName: request.variables },
      Format: 'CSV',
    };
    if (request.bin) text.BinData = { Interval: request.bin, InterpolateMissingValues: false, SigmaMultiplier: 0, OverrideDefaultBinning: true };
    return { TextRequest: text };
  }

  // −10³¹ marks a missing value in most archives; the others are listed with their dataset.
  function isMissing(value, fill) {
    return !Number.isFinite(value) || value <= -1e30 || fill !== undefined && Math.abs(value - fill) <= 1e-5 * Math.abs(fill);
  }

  // Some CDAWeb column names contain a comma inside brackets, for example “FIT_FLAG_(10=He_OK,>1=P_OK)”.
  function splitHeader(line) {
    const labels = [];
    for (const part of line.split(',')) {
      const last = labels[labels.length - 1];
      if (last !== undefined && last.split('(').length > last.split(')').length) labels[labels.length - 1] = `${last},${part}`;
      else labels.push(part);
    }
    return labels.map(label => label.trim());
  }

  function parseCsv(text, request) {
    const lines = text.split(/\r?\n/);
    const headerIndex = lines.findIndex(line => line && !line.startsWith('#') && /yyyy-mm-dd/i.test(line));
    if (headerIndex < 0) throw new Error(`${request.dataset}: the file from CDAWeb has no column names`);
    const labels = splitHeader(lines[headerIndex]);
    const positions = Object.entries(request.columns).map(([key, label]) => {
      const position = labels.indexOf(label);
      if (position < 0) throw new Error(`${request.dataset}: the column “${label}” is missing. The archive may have changed its format.`);
      return [key, position];
    });
    const rows = [];
    for (let index = headerIndex + 1; index < lines.length; index += 1) {
      const line = lines[index];
      if (!/^\d{4}-/.test(line)) continue;
      const cells = line.split(',');
      if (cells.length !== labels.length) throw new Error(`${request.dataset}: a row of the file does not match its column names, so it was not used.`);
      const time = Date.parse(cells[0].trim().replace(/(\.\d{3})\d*Z$/, '$1Z'));
      if (!Number.isFinite(time)) continue;
      const row = { time };
      for (const [key, position] of positions) {
        const cell = (cells[position] ?? '').trim();
        const value = cell === '' ? NaN : Number(cell);
        row[key] = isMissing(value, request.fill?.[key]) ? NaN : value;
      }
      rows.push(row);
    }
    rows.sort((a, b) => a.time - b.time);
    return rows.filter((row, index) => index === 0 || row.time !== rows[index - 1].time);
  }

  // Mean of the samples with time in [from, to); null when fewer than `minimum` complete samples are there.
  function windowMean(rows, keys, from, to, minimum, cursor) {
    while (cursor.index < rows.length && rows[cursor.index].time < from) cursor.index += 1;
    const sums = Object.fromEntries(keys.map(key => [key, 0]));
    let count = 0;
    for (let index = cursor.index; index < rows.length && rows[index].time < to; index += 1) {
      if (!keys.every(key => Number.isFinite(rows[index][key]))) continue;
      keys.forEach(key => { sums[key] += rows[index][key]; });
      count += 1;
    }
    if (count < minimum) return null;
    return Object.fromEntries(keys.map(key => [key, sums[key] / count]));
  }

  function joinRows(source, tables) {
    if (source.averagedQuality) tables = [tables[0].filter(source.averagedQuality), ...tables.slice(1)];
    if (tables.length === 1) return tables[0];
    const { from, to, minimum, averagePlasma } = source.join;
    const magneticIndex = tables.length - 1;
    const plasma = tables[0], field = tables[magneticIndex];
    const base = averagePlasma ? field : plasma;
    const averaged = averagePlasma ? plasma : field;
    const keys = Object.keys(source.requests[averagePlasma ? 0 : magneticIndex].columns);
    const cursor = { index: 0 };
    const electrons = tables.length === 3 ? tables[1] : null;
    let electronIndex = 0;
    return base.map(row => {
      const mean = windowMean(averaged, keys, row.time + from, row.time + to, minimum, cursor);
      const joined = { ...row, ...(mean || Object.fromEntries(keys.map(key => [key, NaN]))), unmatched: !mean };
      if (electrons) {
        // Ions and electrons of FPI share their measurement times.
        while (electronIndex < electrons.length && electrons[electronIndex].time < row.time - 100) electronIndex += 1;
        const partner = electrons[electronIndex];
        if (partner && Math.abs(partner.time - row.time) <= 100) Object.assign(joined, partner, { time: row.time });
        else joined.unmatched = true;
      }
      return joined;
    });
  }

  function derive(values) {
    const { n, V, T, B, Tpar, Tperp, ne, Te, TePerp } = values;
    const vA = P.alfvenSpeed(B, n, 1);
    const result = {
      ...values, vA, betaI: P.speciesBeta(n, T, B), machA: P.alfvenMach(V, vA), di: P.ionInertialLength(n, 1, 1),
      rhoI: P.ionGyroradius(Tperp > 0 ? Tperp : T, B, 1, 1), fci: P.ionGyroAngular(B, 1, 1) / (2 * Math.PI), pressure: P.dynamicPressure(n, V, 1),
    };
    if (Tpar > 0 && Tperp > 0) Object.assign(result, { anisotropy: Tperp / Tpar, betaPar: P.speciesBeta(n, Tpar, B) });
    if (ne > 0 && Te > 0) Object.assign(result, { betaE: P.speciesBeta(ne, Te, B), betaTotal: P.totalBeta(ne, Te, n, T, B), de: P.electronInertialLength(ne), rhoE: P.electronGyroradius(TePerp > 0 ? TePerp : Te, B) });
    return result;
  }

  function analyse(sourceId, tables, options = {}) {
    const source = sources[sourceId];
    const choice = source.qualityChoices?.find(item => item.id === options.quality) || source.qualityChoices?.[0];
    const joined = joinRows(source, tables).filter(row => (options.start === undefined || row.time >= options.start) && (options.end === undefined || row.time < options.end));
    const counts = { total: joined.length, used: 0, flagged: 0, screened: 0, unmatched: 0, missing: 0 };
    const rows = [];
    for (const raw of joined) {
      const good = (!choice || choice.test(raw.flag)) && (!source.quality || source.quality(raw));
      if (raw.unmatched) { counts.unmatched += 1; continue; }
      if (!good) { counts.flagged += 1; continue; }
      if (source.screen && !source.screen(raw)) { counts.screened += 1; continue; }
      const values = source.row(raw);
      const needed = [values.n, values.V, values.T, values.B];
      if ('Tperp' in values) needed.push(values.Tperp, values.Tpar);
      if (source.electrons) needed.push(values.ne, values.Te, values.TePerp);
      if (!needed.every(value => Number.isFinite(value) && value > 0)) { counts.missing += 1; continue; }
      rows.push({ time: raw.time, ...derive(values), ...(raw.omniBeta > 0 && raw.omniBeta < 999 ? { omniBeta: raw.omniBeta, omniMach: raw.omniMach } : {}) });
      counts.used += 1;
    }
    return { sourceId, quality: choice?.id || null, counts, rows };
  }

  function quantile(sorted, fraction) {
    const position = (sorted.length - 1) * fraction, lower = Math.floor(position);
    return sorted[lower] + (sorted[Math.min(lower + 1, sorted.length - 1)] - sorted[lower]) * (position - lower);
  }
  function summarise(rows, key) {
    const values = rows.map(row => row[key]).filter(Number.isFinite).sort((a, b) => a - b);
    if (!values.length) return null;
    return { count: values.length, median: quantile(values, .5), low: quantile(values, .1), high: quantile(values, .9) };
  }

  // Longest time between used measurements, counted from the start to the end of the interval.
  function longestGap(rows, start, end) {
    let last = start, longest = 0;
    for (const row of rows) { longest = Math.max(longest, row.time - last); last = row.time; }
    return Math.max(longest, end - last);
  }

  async function fetchTables(sourceId, start, end, { fetcher = fetch, signal, onProgress = () => {} } = {}) {
    const source = sources[sourceId];
    const tables = [];
    for (const [index, request] of source.requests.entries()) {
      const describe = { index: index + 1, count: source.requests.length, request };
      onProgress({ ...describe, step: 'asking' });
      const answer = await fetcher(serviceUrl, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(requestBody(request, start, end)) });
      if (!answer.ok) throw new Error(`CDAWeb answered with error ${answer.status} for ${request.dataset}. Please try again in a few minutes.`);
      const description = await answer.json();
      const file = description.FileDescription?.[0]?.Name;
      if (!file) {
        const empty = /no data/i.test((description.Status || []).join(' '));
        throw Object.assign(new Error(empty ? `CDAWeb has no ${request.instrument} data for this interval.` : `CDAWeb could not prepare ${request.dataset}: ${(description.Error || []).join(' ') || 'no reason given'}`), { empty });
      }
      if (new URL(file).origin !== new URL(serviceUrl).origin) throw new Error('CDAWeb pointed to a file on another server; it was not opened.');
      onProgress({ ...describe, step: 'loading' });
      const data = await fetcher(file, { signal });
      if (!data.ok) throw new Error(`The file for ${request.dataset} could not be loaded (error ${data.status}). Please try again.`);
      tables.push(parseCsv(await data.text(), request));
    }
    return tables;
  }

  return Object.freeze({ serviceUrl, sources, parseTime, timeText, checkInterval, requestBody, parseCsv, joinRows, derive, analyse, summarise, longestGap, fetchTables });
}));
