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
  const EARTH_RADIUS = 6371.2, SUN_RADIUS = 695700; // km

  // Unit conversions into the units of the physics core: m⁻³, T, eV, m/s.
  const perCc = value => value * 1e6;
  const nanotesla = value => value * 1e-9;
  const kms = value => value * 1e3;
  const kelvin = value => value * KB / EV;
  // The archive defines W by W² = 2 k_B T / m_p.
  const mostProbableSpeed = value => MP * (value * 1e3) ** 2 / (2 * EV);
  const size = (x, y, z) => Math.hypot(x, y, z);
  const flowParts = r => ({ Vx: kms(r.Vx), Vy: kms(r.Vy), Vz: kms(r.Vz) });
  const fieldParts = r => ({ Bx: nanotesla(r.Bx), By: nanotesla(r.By), Bz: nanotesla(r.Bz) });
  const vectorField = r => ({ B: nanotesla(size(r.Bx, r.By, r.Bz)), ...fieldParts(r) });
  const givenField = r => ({ B: nanotesla(r.B), ...fieldParts(r) });
  // Turns a vector with the quaternion (w, x, y, z).
  function rotate([w, x, y, z], [a, b, c]) {
    return [
      (1 - 2 * (y * y + z * z)) * a + 2 * (x * y - w * z) * b + 2 * (x * z + w * y) * c,
      2 * (x * y + w * z) * a + (1 - 2 * (x * x + z * z)) * b + 2 * (y * z - w * x) * c,
      2 * (x * z - w * y) * a + 2 * (y * z + w * x) * b + (1 - 2 * (x * x + y * y)) * c,
    ];
  }
  // A missing flag (NaN) never passes.
  const onlyBits = (flag, allowed) => Number.isInteger(flag) && (flag & ~allowed.reduce((sum, bit) => sum | 1 << bit, 0)) === 0;

  /*
   * Each request names one dataset. `columns` maps our names to the column labels of the CDAWeb text file, which
   * are checked when the file arrives. `cadence` is in seconds; `bin` asks CDAWeb to average before sending.
   * `outward` is the sign that turns the first component into “away from the Sun”. `stamp` says which moment the time of a
   * measurement is, and `strength` how its field strength was made, both from the descriptions stored with the data.
   */
  const mmsIonColumns = { n: 'N_cm^-3', Tpar: 'ET_PARA_eV', Tperp: 'ET_PERP_eV', Vx: 'VX_GSE_km/s', Vy: 'VY_GSE_km/s', Vz: 'VZ_GSE_km/s' };
  const mmsElectronColumns = { ne: 'N_cm^-3', TparE: 'ET_PARA_eV', TperpE: 'ET_PERP_eV' };
  const mmsFieldColumns = { B: 'BT_nT', Bx: 'BX_GSE_nT', By: 'BY_GSE_nT', Bz: 'BZ_GSE_nT' };
  const mmsCommon = {
    first: '2015-09-01', electrons: true, frame: 'GSE', strength: 'averaged over the measurement; it can be larger than the length of the averaged vector', papers: ['burchMission', 'pollock', 'russell'],
    // Bits 2, 7 and 13: spacecraft potential above 20 V, density below 0.05 cm⁻³, penetrating radiation. All three are usual in thin, hot plasma.
    qualityChoices: [
      { id: 'strict', label: 'Only measurements without warnings', about: 'Every measurement with a quality warning from the instrument team is left out.', flags: 'ion and electron quality flags zero', test: flag => flag === 0, electrons: flag => flag === 0 },
      { id: 'wide', label: 'Also accept warnings usual in thin plasma', about: 'For the plasma sheet boundary layer, the lobes and the magnetotail. Densities and temperatures are then less certain.', flags: 'quality flags zero, or only ion bits 2, 7 and 13 and electron bits 2 and 7 set, counted from bit 0', test: flag => onlyBits(flag, [2, 7, 13]), electrons: flag => onlyBits(flag, [2, 7]) },
    ],
    rejects: 'a quality warning for the ions or electrons',
    row: r => ({ n: perCc(r.n), V: kms(size(r.Vx, r.Vy, r.Vz)), T: (r.Tpar + 2 * r.Tperp) / 3, Tpar: r.Tpar, Tperp: r.Tperp, ne: perCc(r.ne), Te: (r.TparE + 2 * r.TperpE) / 3, TePerp: r.TperpE, ...flowParts(r), ...givenField(r) }),
    field: givenField,
    place: r => [r.x, r.y, r.z].map(value => value / EARTH_RADIUS),
    position: { dataset: 'MMS1_FGM_SRVY_L2', instrument: 'position', variables: ['mms1_fgm_r_gse_srvy_l2'], columns: { x: 'X_GSE_km', y: 'Y_GSE_km', z: 'Z_GSE_km' }, pad: [30e3, 30e3] },
  };
  const mmsNotes = [
    'The ions are taken as protons. The speed is in the frame of the spacecraft.',
    'FPI is made for the hot plasma of the magnetosheath and magnetosphere. In the solar wind its ion temperature and density are not reliable.',
    'With “Only measurements without warnings”, cold plasma that flows faster than 2.5 times its thermal speed is left out. “Also accept warnings usual in thin plasma” keeps measurements that are flagged for a spacecraft potential above 20 V, a density below 0.05 cm⁻³ or penetrating radiation. This is common in the plasma sheet boundary layer and the lobes; densities and temperatures are then uncertain.',
  ];
  const sources = Object.freeze({
    wind: {
      name: 'Wind', region: 'Solar wind, near L1 since 2004', frame: 'GSE', outward: -1, stamp: 'start of each 92-second measurement', papers: ['ogilvie', 'lepping'], maximumHours: 240, cadence: 97, support: 92, first: '1994-11-17',
      fast: {
        packed: true, dataset: 'WI_H2_MFI', doi: '10.48322/0v0h-df27', investigator: 'A. Koval', instrument: 'fast MFI', stamp: 'middle of each measurement', cadence: .092, maximumHours: 4,
        variables: ['BGSE'], columns: { Bx: 'BX_(GSE)_nT', By: 'BY_(GSE)_nT', Bz: 'BZ_(GSE)_nT' },
        note: 'Wind turns once in 3 seconds, so narrow peaks at 0.33 Hz and its multiples can come from the spacecraft.',
      },
      requests: [{
        dataset: 'WI_H1_SWE', doi: '10.48322/nasd-j276', investigator: 'K. W. Ogilvie, A. J. Lazarus and J. C. Kasper', instrument: 'SWE and MFI', cadence: 97,
        variables: ['fit_flag', 'Proton_V_nonlin', 'Proton_VX_nonlin', 'Proton_VY_nonlin', 'Proton_VZ_nonlin', 'Proton_W_nonlin', 'Proton_Wperp_nonlin', 'Proton_Wpar_nonlin', 'Proton_Np_nonlin', 'BX', 'BY', 'BZ', 'xgse', 'ygse', 'zgse'],
        columns: { flag: 'FIT_FLAG_(10=He_OK,>1=P_OK)', V: 'PROTON_BULK_SPEED_km/s', Vx: 'P+_VX_GSE_NONLIN_km/s', Vy: 'P+_VY_GSE_NONLIN_km/s', Vz: 'P+_VZ_GSE_NONLIN_km/s', W: 'P+_W_NONLIN_km/s', Wperp: 'P+_WPERP_NONLIN_km/s', Wpar: 'P+_WPAR_NONLIN_km/s', n: 'P+_DENSITY_cm^{-3}', Bx: 'BX_nT', By: 'BY_nT', Bz: 'BZ_nT', x: 'XGSE_earth_radii', y: 'YGSE_earth_radii', z: 'ZGSE_earth_radii' },
        fill: { flag: -128, V: 99999.9, Vx: 99999.9, Vy: 99999.9, Vz: 99999.9, W: 99999.9, Wperp: 99999.9, Wpar: 99999.9, n: 100000, Bx: 100000, By: 100000, Bz: 100000 },
      }],
      qualityChoices: [
        { id: 'strict', label: 'Only the best measurements', about: 'The fits of both the protons and the alpha particles are good (fit flag 10).', flags: 'fit flag 10', test: flag => flag === 10 },
        { id: 'wide', label: 'All with usable proton values', about: 'Also measurements in which the alpha particles are uncertain (fit flags 2 to 10).', flags: 'fit flags 2 to 10', test: flag => flag >= 2 && flag <= 10 },
      ],
      rejects: 'a quality warning for the fit',
      // A few spectra with a good flag have an implausible fit, for example a parallel thermal speed of 0.06 km/s.
      screen: r => { const ratio = (r.Wperp / r.Wpar) ** 2; return !(ratio < .1 || ratio > 10); },
      screens: 'T⊥/T∥ below 0.1 or above 10',
      row: r => ({ n: perCc(r.n), V: kms(r.V), T: mostProbableSpeed(r.W), Tperp: mostProbableSpeed(r.Wperp), Tpar: mostProbableSpeed(r.Wpar), ...flowParts(r), ...vectorField(r) }),
      field: vectorField,
      place: r => [r.x, r.y, r.z],
      notes: [
        'Proton values come from fits to 92-second spectra; B is the average field during the same spectrum.',
        'Measurements with T⊥/T∥ below 0.1 or above 10 are left out, whatever their flag. This limit is a choice made in Alfvenica, not a rule of the archive.',
        'Flags 3 to 5 set the proton temperature equal to the alpha-particle temperature. Flags 2 and 6 to 9 mark problems with the alpha particles.',
      ],
    },
    ace: {
      name: 'ACE', region: 'Solar wind near L1', frame: 'GSE', outward: -1, stamp: 'start of each 64-second measurement', strength: 'averaged over the measurement; it can be larger than the length of the averaged vector', papers: ['mccomas', 'smith'], maximumHours: 72, cadence: 64, support: 64, first: '1998-02-04', last: '2024-07-09',
      fast: {
        packed: true, dataset: 'AC_H3_MFI', doi: '10.48322/7xyh-4z44', investigator: 'N. Ness', instrument: 'fast MAG', stamp: 'start of each second', cadence: 1, maximumHours: 24,
        variables: ['BGSEc'], columns: { Bx: 'BX_GSE_(@_x_component_)_nT', By: 'BY_GSE_(@_y_component_)_nT', Bz: 'BZ_GSE_(@_z_component_)_nT' },
        note: 'ACE turns five times a minute, so narrow peaks at 0.083 Hz and its multiples can come from the spacecraft. Each value is an average over one second. This lowers the curve by about 12% at 0.2 Hz and by about 60% at its end, so do not measure a slope above 0.2 Hz.',
      },
      requests: [{
        dataset: 'AC_H0_SWE', doi: '10.48322/tsfn-6v47', investigator: 'D. J. McComas', instrument: 'SWEPAM', cadence: 64,
        variables: ['Np', 'Vp', 'Tpr', 'V_GSE', 'SC_pos_GSE'],
        columns: { n: 'H_DENSITY_#/cc', V: 'SW_H_SPEED_km/s', T: 'H_TEMP_RADIAL_Kelvin', Vx: 'VX_(GSE)_km/s', Vy: 'VY_(GSE)_km/s', Vz: 'VZ_(GSE)_km/s', x: 'ACE_X-GSE_km', y: 'ACE_Y-GSE_km', z: 'ACE_Z-GSE_km' },
      }, {
        dataset: 'AC_H0_MFI', doi: '10.48322/e0dc-0h53', investigator: 'N. Ness', instrument: 'MAG', cadence: 16,
        variables: ['Magnitude', 'BGSEc'], pad: [0, 64e3],
        columns: { B: '<|B|>__nT', Bx: 'BX_GSE_(@_x_component_)_nT', By: 'BY_GSE_(@_y_component_)_nT', Bz: 'BZ_GSE_(@_z_component_)_nT' },
      }],
      join: { from: 0, to: 64e3, minimum: 3 },
      row: r => ({ n: perCc(r.n), V: kms(r.V), T: kelvin(r.T), ...flowParts(r), ...givenField(r) }),
      field: givenField,
      place: r => [r.x, r.y, r.z].map(value => value / EARTH_RADIUS),
      notes: [
        'The temperature is the radial component only, so beta and the gyroradius are estimates when the plasma is anisotropic.',
        'The proton density is often missing in fast or disturbed wind. The rows that remain may then not represent the interval.',
        'B is the average field strength within each 64-second plasma measurement, from at least 3 of its 4 values.',
      ],
    },
    omni: {
      name: 'OMNI, 1 minute', short: 'OMNI', region: 'Solar wind shifted to the nose of the Earth’s bow shock', frame: 'GSM', stamp: 'start of each minute, shifted to the bow shock', strength: 'length of the averaged vector', papers: ['king'], maximumHours: 240, cadence: 60, support: 60, first: '1981-01-01',
      requests: [{
        dataset: 'OMNI_HRO_1MIN', doi: '10.48322/45bb-8792', investigator: 'J. H. King and N. E. Papitashvili', instrument: 'several spacecraft', cadence: 60,
        variables: ['F', 'BX_GSE', 'BY_GSM', 'BZ_GSM', 'flow_speed', 'proton_density', 'T', 'Beta', 'Mach_num', 'SYM_H'],
        columns: { B: 'MAG_AVG_B-VECTOR_nT', Bx: 'BX__GSE_nT', By: 'BY__GSM_nT', Bz: 'BZ__GSM_nT', V: 'FLOW_SPEED__GSE_km/s', n: 'PROTON_DENSITY_n/cc', T: 'TEMPERATURE_K', omniBeta: 'PLASMA_BETA_', omniMach: 'ALFVEN_MACH_NO._', symH: 'SYM/H_INDEX_nT' },
        fill: { B: 9999.99, Bx: 9999.99, By: 9999.99, Bz: 9999.99, symH: 99999, V: 99999.9, n: 999.99, T: 9999999, omniBeta: 999.99, omniMach: 999.9 },
      }],
      row: r => ({ n: perCc(r.n), V: kms(r.V), T: kelvin(r.T), ...givenField(r) }),
      field: r => ({ ...givenField(r), symH: r.symH }), // the index stays in nT
      notes: [
        'The data are shifted in time to the bow shock. They are not measured there, and the field and plasma can come from different spacecraft. OMNI is made from Wind, ACE and others, so it is not a second, independent measurement.',
        'OMNI’s own beta also contains assumed electrons and alpha particles, so it is larger than the proton beta shown here.',
      ],
    },
    psp: {
      name: 'Parker Solar Probe', region: 'Inner heliosphere', frame: 'RTN', outward: 1, stamp: 'middle of each measurement', papers: ['kasper2016', 'livi', 'bale2016'], maximumHours: 12, cadence: 7, support: 3.5, first: '2018-10-02',
      fast: {
        packed: true, dataset: 'PSP_FLD_L2_MAG_RTN_4_SA_PER_CYC', doi: '10.48322/wqcs-a534', investigator: 'S. D. Bale', instrument: 'fast FIELDS', stamp: 'as given by the archive, which does not say whether it is the start or the middle of a measurement', cadence: .2185, maximumHours: 8,
        variables: ['psp_fld_l2_mag_RTN_4_Sa_per_Cyc'], columns: { Bx: 'B_R_(@_1_)_nT', By: 'B_T_(@_2_)_nT', Bz: 'B_N_(@_3_)_nT' },
        note: 'The flow speed is given in the frame of the Sun. Close to the Sun the spacecraft itself moves fast, so the proton scales usually pass it at somewhat higher frequencies than marked here.',
      },
      requests: [{
        dataset: 'PSP_SWP_SPI_SF00_L3_MOM', doi: '10.48322/vw42-m541', investigator: 'M. L. Stevens', instrument: 'SPAN-I, with FIELDS magnetic field', cadence: 7,
        variables: ['QUALITY_FLAG', 'DENS', 'VEL_RTN_SUN', 'TEMP', 'SUN_DIST', 'MAGF_SC', 'QUAT_SC_TO_RTN'],
        columns: { flag: 'QUALITY_FLAG_', n: 'DENSITY_cm^-3', T: 'TEMPERATURE_eV', distance: 'SUN_DISTANCE_km', Vx: 'VX_RTN_km/s', Vy: 'VY_RTN_km/s', Vz: 'VZ_RTN_km/s', Bx: 'BX_SC_nT', By: 'BY_SC_nT', Bz: 'BZ_SC_nT', q1: 'Q1_', q2: 'Q2_', q3: 'Q3_', q4: 'Q4_' },
      }],
      // Counter overflow, spoiler test, over-deflection, bad energy table and detector test (bits 0, 3, 8, 10, 11).
      quality: r => Number.isInteger(r.flag) && (r.flag & 0b110100001001) === 0,
      rejects: 'instrument test or fault flag',
      row: r => ({ n: perCc(r.n), V: kms(size(r.Vx, r.Vy, r.Vz)), T: r.T, ...flowParts(r), ...sources.psp.field(r) }),
      field(r) {
        const [Bx, By, Bz] = rotate([r.q1, r.q2, r.q3, r.q4], [r.Bx, r.By, r.Bz]);
        return { B: nanotesla(size(r.Bx, r.By, r.Bz)), ...fieldParts({ Bx, By, Bz }), distance: r.distance * 1e3 };
      },
      notes: [
        'These are partial moments: the heat shield can hide part of the protons from the instrument, mostly far from the closest approach. The density is then too low and the temperature is wrong. No flag marks this.',
        'Even with a sufficient view, the instrument team estimates systematic uncertainties of 25–30% in density and 10–15% in temperature.',
        'The speed is in the frame of the Sun. The magnetic field is turned from the axes of the spacecraft to RTN with the orientation given in the same file.',
      ],
    },
    solo: {
      name: 'Solar Orbiter', region: 'Inner heliosphere', frame: 'RTN', outward: 1, stamp: 'middle of each minute', papers: ['owen', 'horbury'], maximumHours: 24, cadence: 60, support: 60, first: '2020-07-07',
      fast: {
        packed: true, dataset: 'SOLO_L2_MAG-RTN-NORMAL', doi: null, investigator: 'T. Horbury', instrument: 'fast MAG', stamp: 'as given by the archive, which does not say whether it is the start or the middle of a measurement', cadence: .125, maximumHours: 5,
        variables: ['B_RTN'], columns: { Bx: 'B_R_nT', By: 'B_T_nT', Bz: 'B_N_nT' },
      },
      requests: [{
        dataset: 'SOLO_L2_SWA-PAS-GRND-MOM', doi: null, investigator: 'C. J. Owen', instrument: 'SWA-PAS', cadence: 4,
        variables: ['quality_factor', 'N', 'V_RTN', 'T'], columns: { quality: 'QUALITY_FACTOR_', n: 'DENSITY_cm^-3', T: 'TEMPERATURE_eV', Vx: 'VR_RTN_km/s', Vy: 'VT_RTN_km/s', Vz: 'VN_RTN_km/s' }, pad: [30e3, 30e3],
      }, {
        dataset: 'SOLO_L2_MAG-RTN-NORMAL-1-MINUTE', doi: null, investigator: 'T. Horbury', instrument: 'MAG', cadence: 60,
        variables: ['B_RTN'], columns: { Bx: 'B_R_nT', By: 'B_T_nT', Bz: 'B_N_nT' },
      }],
      join: { from: -30e3, to: 30e3, minimum: 8, averagePlasma: true },
      averagedQuality: r => r.quality < .2,
      rejects: 'fewer than 8 plasma values of good quality in the minute',
      row: r => ({ n: perCc(r.n), V: kms(size(r.Vx, r.Vy, r.Vz)), T: r.T, ...flowParts(r), ...vectorField(r) }),
      field: vectorField,
      notes: [
        'Plasma values, measured about every 4 seconds, are averaged over the same minute as the magnetic field vector, from at least 8 values.',
        'Only measurements with a quality factor below 0.2 are used, the usual limit for this instrument. Below about 300 km s⁻¹ the instrument misses part of the protons.',
        'The magnetic field has its own quality flag, but CDAWeb does not pass it on, so it is not checked here. Look at it in the original files before you publish.',
      ],
    },
    mms: {
      name: 'MMS 1', region: 'Magnetosheath, magnetopause and magnetotail', maximumHours: 2, cadence: 4.5, support: 4.5, stamp: 'start of each 4.5-second measurement', ...mmsCommon,
      fast: {
        packed: true, dataset: 'MMS1_FGM_SRVY_L2', doi: '10.48322/mxbx-r466', investigator: 'J. Burch and C. Russell', instrument: 'fast FGM', stamp: 'middle of each measurement', cadence: 1 / 16, maximumHours: 2,
        variables: ['mms1_fgm_b_gse_srvy_l2_clean'], columns: { Bx: 'BX_GSE_nT', By: 'BY_GSE_nT', Bz: 'BZ_GSE_nT' },
        note: 'MMS turns about three times a minute, so narrow peaks near 0.05 Hz and its multiples can come from the spacecraft.',
      },
      requests: [{
        dataset: 'MMS1_FPI_FAST_L2_DIS-MOMS', doi: '10.48322/kgr0-yb53', investigator: 'J. Burch, C. Pollock and B. Giles', instrument: 'FPI-DIS', cadence: 4.5,
        variables: ['mms1_dis_errorflags_fast', 'mms1_dis_numberdensity_fast', 'mms1_dis_bulkv_gse_fast', 'mms1_dis_temppara_fast', 'mms1_dis_tempperp_fast'],
        columns: { flag: 'ERRFLAGS_32-bit_error_flags', ...mmsIonColumns },
      }, {
        dataset: 'MMS1_FPI_FAST_L2_DES-MOMS', doi: '10.48322/550t-zy35', investigator: 'J. Burch, C. Pollock and B. Giles', instrument: 'FPI-DES', cadence: 4.5, role: 'electrons',
        variables: ['mms1_des_errorflags_fast', 'mms1_des_numberdensity_fast', 'mms1_des_temppara_fast', 'mms1_des_tempperp_fast'],
        columns: { flagE: 'FPI1/DES_32-BIT_ERROR_FLAGS_(0=Good)', ...mmsElectronColumns },
      }, {
        dataset: 'MMS1_FGM_SRVY_L2', doi: '10.48322/mxbx-r466', investigator: 'J. Burch and C. Russell', instrument: 'FGM', cadence: 1, bin: 1,
        variables: ['mms1_fgm_b_gse_srvy_l2_clean'], columns: mmsFieldColumns, pad: [0, 5e3],
      }],
      join: { from: 0, to: 4500, minimum: 4 },
      notes: [
        ...mmsNotes,
        'B is the average field strength within each 4.5-second plasma measurement, from at least 4 averages of 1 second.',
      ],
    },
    mmsburst: {
      name: 'MMS 1, burst mode', short: 'MMS 1', region: 'The same regions at full plasma resolution, but only for the short times that were chosen for burst mode', maximumHours: 1 / 6, cadence: .15, support: .15, stamp: 'start of each 0.15-second measurement', ...mmsCommon,
      fast: {
        packed: true, dataset: 'MMS1_FGM_BRST_L2', doi: '10.48322/pj0n-m695', investigator: 'J. Burch and C. Russell', instrument: 'fast FGM', stamp: 'middle of each measurement', cadence: 1 / 128, maximumHours: 1 / 6,
        variables: ['mms1_fgm_b_gse_brst_l2_clean'], columns: { Bx: 'BX_GSE_nT', By: 'BY_GSE_nT', Bz: 'BZ_GSE_nT' },
        note: 'MMS turns about three times a minute, so narrow peaks near 0.05 Hz and its multiples can come from the spacecraft.',
      },
      requests: [{
        dataset: 'MMS1_FPI_BRST_L2_DIS-MOMS', doi: '10.48322/qggf-vr83', investigator: 'J. Burch, C. Pollock and B. Giles', instrument: 'FPI-DIS burst', cadence: .15,
        variables: ['mms1_dis_errorflags_brst', 'mms1_dis_numberdensity_brst', 'mms1_dis_bulkv_gse_brst', 'mms1_dis_temppara_brst', 'mms1_dis_tempperp_brst'],
        columns: { flag: 'FPI1/DIS_32-BIT_ERROR_FLAGS_(0=Good)', ...mmsIonColumns },
      }, {
        dataset: 'MMS1_FPI_BRST_L2_DES-MOMS', doi: '10.48322/6172-zw20', investigator: 'J. Burch, C. Pollock and B. Giles', instrument: 'FPI-DES burst', cadence: .03, role: 'electrons', pad: [0, 150],
        variables: ['mms1_des_errorflags_brst', 'mms1_des_numberdensity_brst', 'mms1_des_temppara_brst', 'mms1_des_tempperp_brst'],
        columns: { flagE: 'FPI1/DES_32-BIT_ERROR_FLAGS_(0=Good)', ...mmsElectronColumns },
      }, {
        dataset: 'MMS1_FGM_SRVY_L2', doi: '10.48322/mxbx-r466', investigator: 'J. Burch and C. Russell', instrument: 'FGM', cadence: 1 / 16,
        variables: ['mms1_fgm_b_gse_srvy_l2_clean'], columns: mmsFieldColumns, pad: [0, 150],
      }],
      join: { from: 0, to: 150, minimum: 2, electrons: 3 },
      notes: [
        ...mmsNotes,
        'Electron values, measured every 0.03 seconds, and the magnetic field, 16 values per second, are averaged within each 0.15-second ion measurement.',
      ],
    },
  });

  const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  // Reads 2012-01-21 01:00, 2012/01/21, 2012-021 01:00 (day of the year), 21 Jan 2012 01:00 and January 21, 2012. Times are UTC.
  function parseTime(text) {
    const clean = String(text ?? '').trim().replace(/\s*(?:Z|UTC|UT)$/i, '');
    const parts = clean.match(/^(.*?)(?:[T\s/,]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.0+)?)?)?$/i);
    if (!parts) return NaN;
    const [hour, minute, second] = parts.slice(2, 5).map(part => Number(part || 0));
    const date = parts[1];
    let match, year, month, day;
    if ((match = date.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/))) [year, month, day] = match.slice(1).map(Number);
    else if ((match = date.match(/^(\d{4})-(\d{3})$/))) {
      const from = new Date(Date.UTC(Number(match[1]), 0, Number(match[2])));
      if (Number(match[2]) < 1 || from.getUTCFullYear() !== Number(match[1])) return NaN;
      [year, month, day] = [from.getUTCFullYear(), from.getUTCMonth() + 1, from.getUTCDate()];
    } else {
      const named = date.match(/^(\d{1,2})[\s-]+([a-z]{3,9})\.?[\s,-]+(\d{4})$/i), american = date.match(/^([a-z]{3,9})\.?\s+(\d{1,2})[\s,]+(\d{4})$/i);
      const [d, name, y] = named ? named.slice(1) : american ? [american[2], american[1], american[3]] : [];
      const full = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
      const index = name ? full.findIndex((item, position) => item === name.toLowerCase() || monthNames[position] === name.toLowerCase() || item === 'september' && name.toLowerCase() === 'sept') : -1;
      if (index < 0) return NaN;
      [year, month, day] = [Number(y), index + 1, Number(d)];
    }
    const time = Date.UTC(year, month - 1, day, hour, minute, second);
    const checked = new Date(time);
    return checked.getUTCMonth() === month - 1 && checked.getUTCDate() === day && hour < 24 && minute < 60 && second < 60 ? time : NaN;
  }
  // The end can also be a length after the start (“6 hours”, “+30 min”) or only a clock time (“07:00”), then the next one after the start.
  function parseEnd(text, start) {
    const clean = String(text ?? '').trim();
    const length = clean.match(/^\+?\s*(\d+(?:\.\d+)?)\s*(s|sec|seconds?|m|min|minutes?|h|hrs?|hours?|d|days?)$/i);
    if (length) return start + 1e3 * Math.round(Number(length[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[length[2][0].toLowerCase()]); // whole seconds, as shown in the form
    const clock = clean.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (clock && Number.isFinite(start)) {
      const same = parseTime(`${new Date(start).toISOString().slice(0, 10)} ${clean}`);
      return same > start ? same : same + 24 * HOUR;
    }
    return parseTime(clean);
  }
  const timeText = time => new Date(time).toISOString().slice(0, time % 60e3 ? 19 : 16).replace('T', ' ');

  const limitText = ({ maximumHours: hours }) => hours >= 48 ? `${hours / 24} days` : hours >= 1 ? `${hours} hours` : `${Math.round(hours * 60)} minutes`;

  function checkInterval(source, start, end) {
    if (!Number.isFinite(start)) return 'The start could not be read. Write it like 2022-01-10 06:00 or 10 Jan 2022 06:00.';
    if (!Number.isFinite(end)) return 'The end could not be read. Write it like 2022-01-10 18:00, or as a duration such as 12 hours.';
    if (end <= start) return 'The end must be later than the start.';
    if (end - start > source.maximumHours * HOUR) return `Choose at most ${limitText(source)} for ${source.name}.`;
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
    if (request.packed && typeof DecompressionStream === 'function') text.Compression = 'Gzip';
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
      // Milliseconds and their fraction: burst data are joined over 150 ms.
      const [, whole, rest = ''] = cells[0].trim().match(/^(.*?\.\d{3})(\d*)Z$/) || [null, cells[0].trim().replace(/Z$/, '')];
      const time = Date.parse(`${whole}Z`) + Number(`0.${rest || 0}`);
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

  function joinRows(source, tables, choice = null) {
    const unchecked = tables[0];
    if (source.averagedQuality) tables = [tables[0].filter(source.averagedQuality), ...tables.slice(1)];
    if (tables.length === 1) return tables[0];
    const { from, to, minimum, averagePlasma, electrons: electronMinimum } = source.join;
    const magneticIndex = tables.length - 1;
    const plasma = tables[0], field = tables[magneticIndex];
    const base = averagePlasma ? field : plasma;
    const averaged = averagePlasma ? plasma : field;
    const keys = Object.keys(source.requests[averagePlasma ? 0 : magneticIndex].columns);
    const cursor = { index: 0 }, electronCursor = { index: 0 }, uncheckedCursor = { index: 0 };
    let electrons = tables.length === 3 ? tables[1] : null;
    let electronIndex = 0;
    // Faster electron measurements are checked first, also for impossible values, and then averaged; the average counts as good.
    const electronKeys = electronMinimum ? Object.keys(source.requests[1].columns).filter(key => key !== 'flagE') : null;
    if (electronKeys) electrons = electrons.filter(row => (!choice || choice.electrons(row.flagE)) && electronKeys.every(key => !(row[key] <= 0)));
    return base.map(row => {
      const mean = windowMean(averaged, keys, row.time + from, row.time + to, minimum, cursor);
      const joined = { ...row, ...(mean || Object.fromEntries(keys.map(key => [key, NaN]))), unmatched: !mean };
      // Enough measurements were there, but too few of good quality.
      if (source.averagedQuality) joined.poor = !mean && !!windowMean(unchecked, keys, row.time + from, row.time + to, minimum, uncheckedCursor);
      if (electronKeys) {
        const average = windowMean(electrons, electronKeys, row.time + from, row.time + to, electronMinimum, electronCursor);
        Object.assign(joined, average || Object.fromEntries(electronKeys.map(key => [key, NaN])), { flagE: average ? 0 : NaN });
      } else if (electrons) {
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
    const inside = row => (options.start === undefined || row.time >= options.start) && (options.end === undefined || row.time < options.end);
    const joined = joinRows(source, tables, choice).filter(inside);
    const counts = { total: joined.length, used: 0, flagged: 0, screened: 0, unmatched: 0, missing: 0 };
    const rows = [], field = [];
    // Without any plasma data the magnetic field is taken as it is.
    const alone = tables.length > 1 && !tables[0].length && !source.join?.averagePlasma;
    if (alone) for (const raw of tables[tables.length - 1].filter(inside)) { const magnetic = source.field(raw); if (magnetic.B > 0) field.push({ time: raw.time, ...magnetic }); }
    for (const raw of joined) {
      // The magnetic field is kept on its own as well: it is often there when the plasma values are not.
      const magnetic = source.field(raw);
      if (magnetic.B > 0 || Number.isFinite(magnetic.symH)) field.push({ time: raw.time, ...magnetic });
      const good = (!choice || choice.test(raw.flag)) && (!source.quality || source.quality(raw)) && (!choice?.electrons || Number.isNaN(raw.flagE) && !Number.isFinite(raw.ne) || choice.electrons(raw.flagE));
      if (raw.poor) { counts.flagged += 1; continue; }
      if (raw.unmatched) { counts.unmatched += 1; continue; }
      if (!good) { counts.flagged += 1; continue; }
      if (source.screen && !source.screen(raw)) { counts.screened += 1; continue; }
      const values = source.row(raw);
      const needed = [values.n, values.V, values.T, values.B];
      if ('Tperp' in values) needed.push(values.Tperp, values.Tpar);
      if (source.electrons) needed.push(values.ne, values.Te, values.TePerp, raw.TparE);
      if (!needed.every(value => Number.isFinite(value) && value > 0)) { counts.missing += 1; continue; }
      // OMNI writes 998 for every beta above 1000.
      rows.push({ time: raw.time, ...derive(values), ...(raw.omniBeta > 0 && raw.omniBeta < 998 ? { omniBeta: raw.omniBeta, omniMach: raw.omniMach } : {}) });
      counts.used += 1;
    }
    return { sourceId, quality: choice?.id || null, counts, rows, field, absent: tables.length > 1 && !tables[0].length ? source.requests[0].instrument : '', place: placeOf(source, tables.position ? positionsIn(tables.position, options, inside) : joined) };
  }

  // Positions come every 30 seconds. For a shorter interval the one nearest to its middle is taken.
  function positionsIn(table, { start, end }, inside) {
    const within = table.filter(inside);
    if (within.length || !table.length) return within;
    const middle = ((start ?? end) + (end ?? start)) / 2;
    return [table.reduce((best, row) => Math.abs(row.time - middle) < Math.abs(best.time - middle) ? row : best)];
  }
  // Median position in Earth radii (GSE), or null.
  function placeOf(source, table) {
    if (!source.place) return null;
    const places = table.map(source.place).filter(place => place.every(Number.isFinite) && size(...place) > 1 && size(...place) < 1000);
    return places.length ? [0, 1, 2].map(axis => quantile(places.map(place => place[axis]).sort((a, b) => a - b), .5)) : null;
  }

  const spacing = rows => { const steps = rows.slice(1).map((row, index) => row.time - rows[index].time).sort((a, b) => a - b); return steps.length ? steps[steps.length >> 1] : 60e3; };

  /*
   * How closely the flow and the magnetic field fluctuate together, in windows of 30 minutes (Tu et al. 1989; Bruno and Carbone 2013).
   * Fluctuations are differences from the mean of the window, and the field is taken in Alfvén units with the mean proton density.
   */
  function alfvenicity(rows, outward = 0, usual = 0, width = 1800e3) {
    const keys = ['Vx', 'Vy', 'Vz', 'Bx', 'By', 'Bz'];
    const complete = rows.filter(row => keys.every(key => Number.isFinite(row[key])));
    if (complete.length < 10) return [];
    const first = complete[0].time, last = complete[complete.length - 1].time, cadence = usual || spacing(complete);
    const needed = Math.max(10, .6 * width / cadence), step = Math.max(cadence, (last - first - width) / 500);
    const windows = [];
    let from = 0, to = 0;
    for (let start = first; start + width <= last + cadence; start += step) {
      while (from < complete.length && complete[from].time < start) from += 1;
      while (to < complete.length && complete[to].time < start + width) to += 1;
      const count = to - from;
      if (count < needed) continue;
      const mean = Object.fromEntries([...keys, 'n'].map(key => [key, 0]));
      for (let index = from; index < to; index += 1) for (const key in mean) mean[key] += complete[index][key] / count;
      const unit = P.alfvenSpeed(1, mean.n, 1);
      let flow = 0, magnetic = 0, cross = 0, correlation = 0;
      for (const axis of ['x', 'y', 'z']) {
        let vv = 0, bb = 0, vb = 0;
        for (let index = from; index < to; index += 1) {
          const v = complete[index][`V${axis}`] - mean[`V${axis}`], b = unit * (complete[index][`B${axis}`] - mean[`B${axis}`]);
          vv += v * v; bb += b * b; vb += v * b;
        }
        flow += vv; magnetic += bb; cross += vb; correlation += vb / Math.sqrt(vv * bb) / 3;
      }
      // Without fluctuations there is nothing to compare, only rounding errors.
      const steady = count * ['x', 'y', 'z'].reduce((sum, axis) => sum + mean[`V${axis}`] ** 2 + (unit * mean[`B${axis}`]) ** 2, 0);
      if (!(flow + magnetic > 1e-18 * steady)) continue;
      const sigmaC = 2 * cross / (flow + magnetic);
      // Waves that leave the Sun have opposite changes of V and B when the field points away from the Sun.
      windows.push({ time: start + width / 2, sigmaC, sigmaR: (flow - magnetic) / (flow + magnetic), correlation, away: -Math.sign(mean.Bx * outward) * sigmaC });
    }
    return windows;
  }

  // The largest change, as a ratio, between the medians of five values before and five values after; gaps are left out.
  function largestChange(rows, key = 'B', side = 5) {
    const good = rows.filter(row => row[key] > 0), cadence = spacing(good);
    let best = null;
    for (let index = side; index + side <= good.length; index += 1) {
      const before = good.slice(index - side, index), after = good.slice(index, index + side);
      if (after[side - 1].time - before[0].time > 1.6 * (2 * side - 1) * cadence) continue;
      const [low, high] = [before, after].map(part => quantile(part.map(row => row[key]).sort((a, b) => a - b), .5));
      const step = Math.abs(Math.log(after[0][key] / before[side - 1][key])), change = Math.abs(Math.log(high / low));
      if (!best || change > best.change + 1e-9 || Math.abs(change - best.change) <= 1e-9 && step > best.step) best = { change, step, factor: Math.exp(change), from: low, to: high, last: before[side - 1].time, time: after[0].time, missing: after[0].time - before[side - 1].time > 1.6 * cadence };
    }
    return best;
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

  // The text of a file from CDAWeb; `tell` hears which part of it has arrived.
  async function fileText(answer, name, length, tell) {
    if (!name.endsWith('.gz')) return answer.text();
    let received = 0;
    const counted = answer.body.pipeThrough(new TransformStream({ transform(chunk, control) { received += chunk.byteLength; if (length > 0) tell(Math.min(1, received / length)); control.enqueue(chunk); } }));
    return new Response(counted.pipeThrough(new DecompressionStream('gzip'))).text();
  }

  async function requestTable(request, start, end, { fetcher = fetch, signal, onProgress = () => {} }, describe) {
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
    return parseCsv(await fileText(data, file, Number(description.FileDescription[0].Length), share => onProgress({ ...describe, step: 'loading', share })), request);
  }

  // Median proton gyrofrequency (Hz) of rows with the field components in nT.
  function fieldGyrofrequency(rows) {
    const strengths = rows.map(row => size(row.Bx, row.By, row.Bz)).filter(value => value > 0).sort((a, b) => a - b);
    return strengths.length ? P.ionGyroAngular(nanotesla(strengths[strengths.length >> 1]), 1, 1) / (2 * Math.PI) : null;
  }

  // The magnetic field at full speed, only for the spectrum.
  const fetchFast = (sourceId, start, end, options = {}) => requestTable(sources[sourceId].fast, start, end, options, { index: 1, count: 1, request: sources[sourceId].fast });

  async function fetchTables(sourceId, start, end, options = {}) {
    const source = sources[sourceId], { signal } = options;
    const tables = [];
    const get = (request, describe) => requestTable(request, start, end, options, describe);
    let absent = null;
    for (const [index, request] of source.requests.entries()) {
      try { tables.push(await get(request, { index: index + 1, count: source.requests.length + (source.position ? 1 : 0), request })); } catch (error) {
        // The magnetic field, always the last request, is useful without the plasma.
        if (!error.empty || index === source.requests.length - 1) throw absent || error;
        absent = absent || error;
        tables.push([]);
      }
    }
    // The position is only shown, so the data are also used without it.
    if (source.position) {
      try { tables.position = await get(source.position, { index: source.requests.length + 1, count: source.requests.length + 1, request: source.position }); } catch (error) { if (signal?.aborted) throw error; }
    }
    return tables;
  }

  return Object.freeze({ serviceUrl, sources, sunRadius: SUN_RADIUS * 1e3, parseTime, parseEnd, timeText, limitText, checkInterval, requestBody, parseCsv, joinRows, derive, analyse, spacing, rotate, alfvenicity, largestChange, summarise, longestGap, fetchTables, fetchFast, fieldGyrofrequency });
}));
