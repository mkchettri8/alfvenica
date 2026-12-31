/* The Spacecraft data page: choose an interval, look at the data, compare windows and take the results away. */
(function initSpacecraftPage(root, factory) {
  root.AlfvenicaSpacecraftPage = factory(root.AlfvenicaSpacecraft, root.AlfvenicaSpacecraftExample, root.AlfvenicaSpectrum);
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildSpacecraftPage(Data, Example, Spectrum) {
  'use strict';

  // [key, symbol, quantity, name]
  const quantities = [
    ['B', 'magnetic-field-magnitude', 'magneticField', 'Magnetic field strength'],
    ['n', 'ion-number-density', 'density', 'Proton density'],
    ['ne', 'electron-number-density', 'density', 'Electron density'],
    ['V', 'bulk-flow-speed', 'speed', 'Flow speed'],
    ['T', 'ion-temperature', 'temperature', 'Proton temperature'],
    ['Te', 'electron-temperature', 'temperature', 'Electron temperature'],
    ['anisotropy', 'proton-temperature-anisotropy', 'dimensionless', 'Temperature anisotropy'],
    ['betaI', 'ion-plasma-beta', 'dimensionless', 'Proton beta'],
    ['betaE', 'electron-plasma-beta', 'dimensionless', 'Electron beta'],
    ['betaTotal', 'total-electron-ion-plasma-beta', 'dimensionless', 'Total beta'],
    ['vA', 'alfven-speed', 'speed', 'Alfvén speed'],
    ['machA', 'alfven-mach-number', 'dimensionless', 'Alfvén Mach number'],
    ['sigmaC', 'normalized-cross-helicity', 'dimensionless', 'Normalized cross helicity'],
    ['sigmaR', 'normalized-residual-energy', 'dimensionless', 'Normalized residual energy'],
    ['di', 'ion-inertial-length', 'length', 'Proton inertial length'],
    ['rhoI', 'ion-gyroradius', 'length', 'Proton gyroradius'],
    ['de', 'electron-inertial-length', 'length', 'Electron inertial length'],
    ['rhoE', 'electron-gyroradius', 'length', 'Electron gyroradius'],
    ['fci', 'ion-cyclotron-frequency', 'frequency', 'Proton gyrofrequency'],
  ].map(([key, id, quantity, name]) => ({ key, id, quantity, name }));
  // Shown in the figure only: vector components and the storm index.
  const traces = [
    ...['x', 'y', 'z'].flatMap((axis, index) => [{ key: `B${axis}`, letter: 'B', index, quantity: 'magneticField' }, { key: `V${axis}`, letter: 'V', index, quantity: 'speed' }]),
    { key: 'symH', quantity: 'dimensionless', unit: 'nT' },
  ];
  const byKey = Object.fromEntries([...quantities, ...traces].map(item => [item.key, item]));
  const waveKeys = new Set(['sigmaC', 'sigmaR']);
  // `set` names the list of values: the measurements in use, all magnetic field values, or the 30-minute windows.
  const panels = [
    { id: 'field', keys: ['B'], set: 'field', name: 'Magnetic field strength' },
    { id: 'fieldParts', keys: ['Bx', 'By', 'Bz'], set: 'field', name: 'Magnetic field components' },
    { id: 'density', keys: ['n'], set: 'rows', name: 'Density' },
    { id: 'speed', keys: ['V'], set: 'rows', name: 'Flow speed' },
    { id: 'flowParts', keys: ['Vx', 'Vy', 'Vz'], set: 'rows', name: 'Flow velocity components', hidden: true },
    { id: 'temperature', keys: ['T', 'Te'], set: 'rows', name: 'Temperature' },
    { id: 'beta', keys: ['betaI'], set: 'rows', name: 'Proton beta' },
    { id: 'mach', keys: ['machA'], set: 'rows', name: 'Alfvén Mach number' },
    { id: 'waves', keys: ['sigmaC', 'sigmaR'], set: 'waves', name: 'Cross helicity and residual energy', short: '30-minute windows' },
    { id: 'scales', keys: ['di', 'rhoI'], set: 'rows', name: 'Proton scales' },
    { id: 'storm', keys: ['symH'], set: 'field', name: 'SYM-H index' },
  ];

  // [authors, year, title, journal, volume, pages, DOI, authors for BibTeX], from the publishers’ DOI records.
  const references = {
    lepping: ['Lepping et al.', 1995, 'The WIND magnetic field investigation', 'Space Sci. Rev.', '71', '207–229', '10.1007/bf00751330', 'Lepping, R. P. and others'],
    ogilvie: ['Ogilvie et al.', 1995, 'SWE, a comprehensive plasma instrument for the WIND spacecraft', 'Space Sci. Rev.', '71', '55–77', '10.1007/bf00751326', 'Ogilvie, K. W. and others'],
    mccomas: ['McComas et al.', 1998, 'Solar Wind Electron Proton Alpha Monitor (SWEPAM) for the Advanced Composition Explorer', 'Space Sci. Rev.', '86', '563–612', '10.1023/a:1005040232597', 'McComas, D.J. and others'],
    smith: ['Smith et al.', 1998, 'The ACE Magnetic Fields Experiment', 'Space Sci. Rev.', '86', '613–632', '10.1023/a:1005092216668', 'Smith, C.W. and L’Heureux, J. and Ness, N.F. and Acuña, M.H. and Burlaga, L.F. and Scheifele, J.'],
    king: ['King and Papitashvili', 2005, 'Solar wind spatial scales in and comparisons of hourly Wind and ACE plasma and magnetic field data', 'J. Geophys. Res.', '110', 'A02104', '10.1029/2004ja010649', 'King, J. H. and Papitashvili, N. E.'],
    kasper2016: ['Kasper et al.', 2016, 'Solar Wind Electrons Alphas and Protons (SWEAP) Investigation: Design of the Solar Wind and Coronal Plasma Instrument Suite for Solar Probe Plus', 'Space Sci. Rev.', '204', '131–186', '10.1007/s11214-015-0206-3', 'Kasper, Justin C. and others'],
    livi: ['Livi et al.', 2022, 'The Solar Probe ANalyzer—Ions on the Parker Solar Probe', 'Astrophys. J.', '938', '138', '10.3847/1538-4357/ac93f5', 'Livi, Roberto and others'],
    bale2016: ['Bale et al.', 2016, 'The FIELDS Instrument Suite for Solar Probe Plus', 'Space Sci. Rev.', '204', '49–82', '10.1007/s11214-016-0244-5', 'Bale, S. D. and others'],
    owen: ['Owen et al.', 2020, 'The Solar Orbiter Solar Wind Analyser (SWA) suite', 'Astron. Astrophys.', '642', 'A16', '10.1051/0004-6361/201937259', 'Owen, C. J. and others'],
    horbury: ['Horbury et al.', 2020, 'The Solar Orbiter magnetometer', 'Astron. Astrophys.', '642', 'A9', '10.1051/0004-6361/201937257', 'Horbury, T. S. and others'],
    pollock: ['Pollock et al.', 2016, 'Fast Plasma Investigation for Magnetospheric Multiscale', 'Space Sci. Rev.', '199', '331–406', '10.1007/s11214-016-0245-4', 'Pollock, C. and others'],
    russell: ['Russell et al.', 2016, 'The Magnetospheric Multiscale Magnetometers', 'Space Sci. Rev.', '199', '189–256', '10.1007/s11214-014-0057-3', 'Russell, C. T. and others'],
    burchMission: ['Burch et al.', 2016, 'Magnetospheric Multiscale Overview and Science Objectives', 'Space Sci. Rev.', '199', '5–21', '10.1007/s11214-015-0164-9', 'Burch, J. L. and Moore, T. E. and Torbert, R. B. and Giles, B. L.'],
    hellinger: ['Hellinger et al.', 2006, 'Solar wind proton temperature anisotropy: Linear theory and WIND/SWE observations', 'Geophys. Res. Lett.', '33', 'L09101', '10.1029/2006gl025925', 'Hellinger, Petr and Trávníček, Pavel and Kasper, Justin C. and Lazarus, Alan J.'],
    welch: ['Welch', 1967, 'The use of fast Fourier transform for the estimation of power spectra: A method based on time averaging over short, modified periodograms', 'IEEE Trans. Audio Electroacoust.', '15', '70–73', '10.1109/tau.1967.1161901', 'Welch, P.'],
    taylor: ['Taylor', 1938, 'The Spectrum of Turbulence', 'Proc. R. Soc. Lond. A', '164', '476–490', '10.1098/rspa.1938.0032', 'Taylor, G. I.'],
    bruno: ['Bruno and Carbone', 2013, 'The Solar Wind as a Turbulence Laboratory', 'Living Rev. Sol. Phys.', '10', '2', '10.12942/lrsp-2013-2', 'Bruno, Roberto and Carbone, Vincenzo'],
    kasper2021: ['Kasper et al.', 2021, 'Parker Solar Probe Enters the Magnetically Dominated Solar Corona', 'Phys. Rev. Lett.', '127', '255101', '10.1103/physrevlett.127.255101', 'Kasper, J. C. and others'],
    damicis: ['D’Amicis et al.', 2026, 'Alfvénic solar wind intervals observed by Solar Orbiter: Exploiting the capability of the SWA plasma suite and source region investigation', 'Astron. Astrophys.', '714', 'A84', '10.1051/0004-6361/202558566', 'D’Amicis, R. and others'],
    chettriSheath: ['Chettri et al.', 2027, 'Electromagnetic signatures of kinetic Alfvén wave turbulence at ion inertial scales in Earth’s high-β magnetosheath', 'Adv. Space Res.', '79', '932–948', '10.1016/j.asr.2026.09.077', 'Chettri, Mani K and Mukherjee, Rupak and Singh, Hemam D.'],
    chettriPsbl: ['Chettri et al.', 2026, 'MMS observations of kinetic Alfvén wave turbulence and steep kinetic-range spectra in the outer Plasma Sheet Boundary Layer', 'J. Atmos. Sol.-Terr. Phys.', '286', '106920', '10.1016/j.jastp.2026.106920', 'Chettri, Mani K and Mukherjee, Rupak and Singh, Hemam D.'],
    burlaga: ['Burlaga et al.', 1998, 'A magnetic cloud containing prominence material: January 1997', 'J. Geophys. Res.', '103', '277–285', '10.1029/97ja02768', 'Burlaga, L. and others'],
    lazarus: ['Lazarus', 2000, 'The Day the Solar Wind Almost Disappeared', 'Science', '287', '2172–2173', '10.1126/science.287.5461.2172', 'Lazarus, Alan J.'],
    chane: ['Chané et al.', 2012, 'Observational evidence of Alfvén wings at the Earth', 'J. Geophys. Res.', '117', 'A09217', '10.1029/2012ja017628', 'Chané, E. and Saur, J. and Neubauer, F. M. and Raeder, J. and Poedts, S.'],
    chen: ['Chen et al.', 2024, 'Earth’s Alfvén Wings Driven by the April 2023 Coronal Mass Ejection', 'Geophys. Res. Lett.', '51', 'e2024GL108894', '10.1029/2024gl108894', 'Chen, Li-Jen and others'],
    wu: ['Wu et al.', 2016, 'The first super geomagnetic storm of solar cycle 24: “The St. Patrick’s day event (17 March 2015)”', 'Earth Planets Space', '68', '151', '10.1186/s40623-016-0525-y', 'Wu, Chin-Chun and others'],
    hayakawa: ['Hayakawa et al.', 2025, 'The Solar and Geomagnetic Storms in 2024 May: A Flash Data Report', 'Astrophys. J.', '979', '49', '10.3847/1538-4357/ad9335', 'Hayakawa, Hisashi and others'],
    trotta: ['Trotta et al.', 2023, 'Multi-spacecraft observations of shocklets at an interplanetary shock', 'Mon. Not. R. Astron. Soc.', '520', '437–445', '10.1093/mnras/stad104', 'Trotta, D and others'],
    badman: ['Badman et al.', 2026, 'Properties of Magnetic Switchbacks in the Near-Sun Solar Wind', 'Space Sci. Rev.', '222', '14', '10.1007/s11214-026-01267-w', 'Badman, Samuel T. and others'],
    phan: ['Phan et al.', 2022, 'Parker Solar Probe Observations of Solar Wind Energetic Proton Beams Produced by Magnetic Reconnection in the Near-Sun Heliospheric Current Sheet', 'Geophys. Res. Lett.', '49', 'e2021GL096986', '10.1029/2021gl096986', 'Phan, T. D. and others'],
    burch: ['Burch et al.', 2016, 'Electron-scale measurements of magnetic reconnection in space', 'Science', '352', 'aaf2939', '10.1126/science.aaf2939', 'Burch, J. L. and others'],
    torbert: ['Torbert et al.', 2018, 'Electron-scale dynamics of the diffusion region during symmetric magnetic reconnection in space', 'Science', '362', '1391–1395', '10.1126/science.aat2998', 'Torbert, R. B. and others'],
  };

  // `say` tells what to look at; it is checked against the data and the paper.
  const examples = [
    { group: 'Shocks and storms' },
    { id: 'shock', source: 'wind', from: '2012-01-21 01:00', to: '2012-01-21 07:00', windows: ['2012-01-21 03:00', '2012-01-21 03:55', '2012-01-21 04:10', '2012-01-21 05:05'], menu: 'Shock at Wind', date: '21 Jan 2012', label: 'Interplanetary shock at Wind, 21 January 2012', say: 'A weak shock passes at 04:02. Field, density and speed rise together. Windows 1 and 2 show the plasma before and after it. Drag across the figure to choose your own.', link: ['the CfA Interplanetary Shock Database', 'https://lweb.cfa.harvard.edu/shocks/wi_data/00510/wi_00510.html'] },
    { id: 'twice', source: 'solo', from: '2021-11-03 12:00', to: '2021-11-03 17:00', other: 'ace', shift: -320, menu: 'Shock at two spacecraft', date: '3 Nov 2021', label: 'One shock at Solar Orbiter and at ACE, 3 November 2021', say: 'The same shock passes Solar Orbiter at 14:04 and ACE, farther from the Sun, at 19:24. The ACE times are moved 320 minutes earlier here, so that both shocks fall together. ACE has no proton density for these hours, so only its magnetic field is shown.', ref: 'trotta' },
    { id: 'march', source: 'omni', from: '2015-03-16 12:00', to: '2015-03-18 12:00', menu: 'St. Patrick’s Day storm', date: '17 Mar 2015', label: 'St. Patrick’s Day storm, 17 March 2015', say: 'A shock and a magnetic cloud reach the Earth. The SYM-H index falls in two steps, each time after the field has turned south (negative z component).', ref: 'wu' },
    { id: 'may', source: 'omni', from: '2024-05-10 12:00', to: '2024-05-12 12:00', menu: 'Great storm', date: '10 May 2024', label: 'Great storm of May 2024', say: 'Several mass ejections arrive together. The shock reaches the Earth at about 17:05 on 10 May.', ref: 'hayakawa' },
    { group: 'Unusual solar wind' },
    { id: 'cloud', source: 'wind', from: '1997-01-09 18:00', to: '1997-01-11 18:00', menu: 'Magnetic cloud', date: '10 Jan 1997', label: 'Magnetic cloud, January 1997', say: 'A strong, slowly turning field for about a day. Very dense and cold plasma follows at the rear of the cloud.', ref: 'burlaga' },
    { id: 'vanish', source: 'ace', from: '1999-05-10 00:00', to: '1999-05-13 00:00', menu: 'Almost no solar wind', date: '11 May 1999', label: 'The solar wind almost disappears, May 1999', say: 'The density falls to about 0.2 cm⁻³ on 11 May, far below its usual value of several cm⁻³.', ref: 'lazarus' },
    { id: 'wings', source: 'omni', from: '2002-05-24 12:00', to: '2002-05-25 12:00', menu: 'Sub-Alfvénic wind', date: '24 May 2002', label: 'Sub-Alfvénic solar wind at the Earth, May 2002', say: 'The Alfvén Mach number falls to about 0.4. The flow is then slower than fast magnetosonic waves, so the bow shock of the Earth disappeared for up to four hours.', ref: 'chane' },
    { id: 'ejection', source: 'omni', from: '2023-04-23 12:00', to: '2023-04-24 18:00', menu: 'Alfvén wings', date: '24 Apr 2023', label: 'Alfvén wings of the Earth, April 2023', say: 'The magnetic cloud of a mass ejection has a strong field and little plasma. The flow becomes slower than the Alfvén speed on 24 April.', ref: 'chen' },
    { group: 'Close to the Sun' },
    { id: 'corona', source: 'psp', from: '2021-04-28 09:33', to: '2021-04-28 14:42', menu: 'First sub-Alfvénic wind', date: '28 Apr 2021', label: 'First sub-Alfvénic wind near the Sun, 28 April 2021', say: 'Parker Solar Probe enters the region where the solar wind is slower than the Alfvén speed, at 19.8 to 18.4 solar radii.', ref: 'kasper2021' },
    { id: 'sheet', source: 'psp', from: '2021-04-29 08:00', to: '2021-04-29 09:00', menu: 'Current sheet', date: '29 Apr 2021', label: 'Reconnection in the heliospheric current sheet, 29 April 2021', say: 'The radial field changes sign between 08:14 and 08:28. Inside, the protons are faster than the wind around them.', ref: 'phan' },
    { id: 'switchback', source: 'psp', from: '2020-06-06 15:00', to: '2020-06-06 19:00', menu: 'Switchbacks', date: '6 Jun 2020', label: 'Magnetic switchbacks, 6 June 2020', say: 'Between 15:50 and 16:20 the radial field turns around twice while its strength hardly changes. The speed rises at the same time.', ref: 'badman' },
    { id: 'slow', source: 'solo', from: '2022-09-30 12:00', to: '2022-10-01 00:00', menu: 'Alfvénic slow wind', date: '30 Sep 2022', label: 'Alfvénic slow wind, 30 September 2022', say: 'Slow wind in which flow and field fluctuate together almost as strongly as in fast wind.', ref: 'damicis' },
    { group: 'Near the Earth' },
    { id: 'sheath', source: 'mmsburst', from: '2015-12-28 01:48', to: '2015-12-28 01:52:30', menu: 'Magnetosheath', date: '28 Dec 2015', label: 'Magnetosheath turbulence, 28 December 2015', say: 'Large fluctuations at high beta: the proton gyroradius is typically two to four times the proton inertial length, so the two scales can be told apart.', ref: 'chettriSheath' },
    { id: 'layer', source: 'mmsburst', quality: 'wide', from: '2017-05-31 07:21:20', to: '2017-05-31 07:22:10', menu: 'Plasma sheet boundary', date: '31 May 2017', label: 'Outer plasma sheet boundary layer, 31 May 2017', say: 'Hot, very thin plasma with kinetic Alfvén wave activity in the magnetotail. All plasma values here carry a warning flag, so densities and temperatures are uncertain.', ref: 'chettriPsbl' },
    { id: 'magnetopause', source: 'mms', from: '2015-10-16 13:05', to: '2015-10-16 13:09', menu: 'Magnetopause', date: '16 Oct 2015', label: 'Reconnection at the magnetopause, 16 October 2015', say: 'MMS crosses between the dense magnetosheath and the thin, hot magnetosphere. The electron diffusion region itself is far smaller than these measurements can show.', ref: 'burch' },
    { id: 'tail', source: 'mmsburst', quality: 'wide', from: '2017-07-11 22:32', to: '2017-07-11 22:36', menu: 'Magnetotail', date: '11 Jul 2017', label: 'Reconnection in the magnetotail, 11 July 2017', say: 'The proton flow along x changes direction near 22:34 while the field is weak.', ref: 'torbert' },
  ];

  function citation(key) {
    const [authors, year, , journal, volume, pages, doi] = references[key];
    return { text: `${authors} (${year})`, where: `${journal} ${volume}${pages ? `, ${pages}` : ''}`, title: references[key][2], url: `https://doi.org/${doi}` };
  }
  function bibtex(keys) {
    const plain = { β: '$\\beta$', '—': '---', '–': '--', '“': '``', '”': "''", '’': "'" };
    const text = value => String(value).replace(/[β—–“”’]/g, character => plain[character]);
    return keys.map(key => {
      const [authors, year, title, journal, volume, pages, doi, list] = references[key];
      const name = authors.split(' ')[0].normalize('NFD').replace(/[^A-Za-z]/g, '');
      const same = keys.filter(other => references[other][0].split(' ')[0] === authors.split(' ')[0] && references[other][1] === year);
      return `@article{${name}${year}${same.length > 1 ? 'abc'[same.indexOf(key)] : ''},\n  author = {${text(list)}},\n  title = {{${text(title)}}},\n  journal = {${journal}},\n  volume = {${volume}},\n${pages ? `  pages = {${text(pages)}},\n` : ''}  year = {${year}},\n  doi = {${doi}}\n}`;
    }).join('\n\n') + '\n';
  }

  function create(app) {
    const { $, escapeXml, toDisplay, unitLabel, formatNumber, symbolHtml, plotSymbol, plotColors, plotFont, copyText, downloadTextFile, showToast, useInCalculators, theme, meta, hellinger, inline } = app;
    const svgEscape = escapeXml;
    const page = { tables: null, loaded: null, request: null, result: null, windows: [null, null], other: null, earlier: [], spectrum: { rows: [], shown: [], ranges: [null, null], controller: null }, controller: null, timer: null, first: false };
    const usual = panels.filter(panel => !panel.hidden).map(panel => panel.id);
    const visible = new Set(usual);
    const showPanels = list => { visible.clear(); (list.length ? list : usual).forEach(id => visible.add(id)); };

    const field = name => $(`craft${name}`);
    const source = () => Data.sources[field('Source').value];
    const nameOf = id => Data.sources[id].short || Data.sources[id].name;
    const unitText = quantity => { const unit = unitLabel(quantity); return unit && unit !== 'dimensionless' ? unit : ''; };
    const plain = (value, digits = 3) => formatNumber(value, digits).replace(/^-/, '−');
    const shown = (item, value, digits = 3) => plain(toDisplay(item.quantity, value), digits);
    const number = value => value.toLocaleString('en-GB');
    const available = () => quantities.filter(item => (waveKeys.has(item.key) ? page.result.waves : page.result.rows).some(row => Number.isFinite(row[item.key])));
    // The example that belongs to the interval on the page, if there is one.
    const exampleOf = request => request && examples.find(item => item.source === request.sourceId && Data.parseTime(item.from) === request.start && Data.parseTime(item.to) === request.end);
    const link = (url, text) => `<a href="${url}">${escapeXml(text)}</a>`;
    const exampleSource = example => { if (example.link) return link(example.link[1], example.link[0]); const paper = citation(example.ref); return link(paper.url, paper.text); };

    /* Form */
    function renderForm() {
      field('Source').innerHTML = Object.entries(Data.sources).map(([id, item]) => `<option value="${id}">${escapeXml(item.name)}</option>`).join('');
      const groups = [];
      for (const item of examples) { if (item.group) groups.push({ name: item.group, items: [] }); else groups[groups.length - 1].items.push(item); }
      field('Example').innerHTML = '<p>Open a group and choose an event.</p>' + groups.map(group => `<details name="known-events"><summary><h2>${escapeXml(group.name)}</h2><span>${group.items.length} events</span></summary>${group.items.map(item => `<button type="button" class="formula-item" data-event="${item.id}"><span>${escapeXml(item.menu)}</span> <span class="event-date">${escapeXml(item.date)}</span></button>`).join('')}</details>`).join('');
      renderSourceLine();
    }
    function renderQualityLine() {
      const choice = source().qualityChoices?.find(item => item.id === field('Quality').value);
      field('QualityLine').hidden = !choice;
      field('QualityLine').textContent = choice ? choice.about : '';
    }
    function renderQuality(chosen) {
      const choices = source().qualityChoices || [];
      field('QualityWrap').hidden = !choices.length;
      field('Quality').innerHTML = choices.map(choice => `<option value="${choice.id}">${escapeXml(choice.label)}</option>`).join('');
      if (choices.length) field('Quality').value = (choices.find(choice => choice.id === chosen) || choices[0]).id;
      renderQualityLine();
    }
    function renderSourceLine(chosen = field('Quality').value) {
      const item = source();
      renderQuality(chosen);
      field('SourceLine').textContent = `${item.region}. Data from ${dayText(item.first)}${item.last ? ` to ${dayText(item.last)}` : ''}. At most ${Data.limitText(item)} at a time.`;
      renderLength();
    }
    const dayText = date => dateText(Date.parse(date)).replaceAll(' ', '\u00a0');
    const formInterval = () => { const start = Data.parseTime(field('From').value); return [start, Data.parseEnd(field('To').value, start)]; };
    function renderLength() {
      const [start, end] = formInterval();
      field('Length').textContent = end > start ? `The interval is ${durationText(end - start)} long.` : '';
    }
    // The times are rewritten in one form as soon as a field is left, so it is clear how they were read.
    function tidyTimes() {
      const [start, end] = formInterval();
      if (Number.isFinite(start)) field('From').value = Data.timeText(start);
      if (Number.isFinite(end)) field('To').value = Data.timeText(end);
      renderLength();
    }
    // The data of the known events are stored with the toolkit and read like an answer of CDAWeb: the first event in
    // the page itself, each other one in a file of the folder events, which is opened when it is needed.
    const readStored = item => {
      const source = Data.sources[item.sourceId];
      const tables = item.files.map((text, index) => Data.parseCsv(text, source.requests[index]));
      if (item.position) tables.position = Data.parseCsv(item.position, source.position);
      return { sourceId: item.sourceId, start: Data.parseTime(item.from), end: Data.parseTime(item.to), tables, retrieved: new Date(item.retrieved), stored: true };
    };
    let firstEvent = null;
    const stored = () => firstEvent = firstEvent || readStored(Example);
    const eventFiles = new Map();
    const arrived = new Map();
    window.AlfvenicaEvent = item => arrived.set(item.id, item);
    // The stored intervals of an event. Without its file, as in a single-file copy, there are none, and NASA is asked.
    function eventData(id) {
      if (!eventFiles.has(id)) {
        eventFiles.set(id, new Promise(resolve => {
          const script = document.createElement('script');
          script.src = `events/${id}.js`;
          const done = () => {
            script.remove();
            const item = arrived.get(id);
            arrived.delete(id);
            if (!item) eventFiles.delete(id);
            resolve(item ? [item, item.other].filter(Boolean).map(readStored) : []);
          };
          script.onload = done;
          script.onerror = done;
          document.head.append(script);
        }));
      }
      return eventFiles.get(id);
    }
    const covers = (item, sourceId, start, end) => Boolean(item) && item.sourceId === sourceId && item.start <= start && item.end >= end;
    async function storedInterval(sourceId, start, end) {
      if (covers(stored(), sourceId, start, end)) return stored();
      for (const { id, source, from, to, other, shift = 0 } of examples) {
        if (id === Example.id) continue;
        const first = Data.parseTime(from), last = Data.parseTime(to);
        const near = [{ sourceId: source, start: first, end: last }, { sourceId: other, start: first - shift * 60e3, end: last - shift * 60e3 }].some(item => covers(item, sourceId, start, end));
        const found = near && (await eventData(id)).find(item => covers(item, sourceId, start, end));
        if (found) return found;
      }
      return null;
    }
    // Shown when nothing else was asked for. The address of the page stays as it is.
    function showFirst() {
      showWay(app.recallWay() || 'events');
      chooseExample(Example.id, true);
    }
    // The left card shows the known events or the form for an own interval.
    function showWay(way) {
      field('Form').hidden = way !== 'interval';
      field('Example').hidden = way === 'interval';
      field('Own').setAttribute('aria-pressed', String(way === 'interval'));
      field('Known').setAttribute('aria-pressed', String(way !== 'interval'));
    }
    // The group of the event on the page is open; opening another group closes it.
    function markEvent(id) {
      field('Example').querySelectorAll('[data-event]').forEach(button => {
        const active = button.dataset.event === id;
        button.classList.toggle('active', active);
        if (active) { button.setAttribute('aria-current', 'true'); button.closest('details').open = true; } else button.removeAttribute('aria-current');
      });
    }
    function chooseExample(id, first = false) {
      const example = examples.find(item => item.id === id);
      if (!example) return;
      field('Source').value = example.source;
      field('From').value = example.from;
      field('To').value = example.to;
      renderSourceLine(example.quality || '');
      page.earlier = [];
      setOther(example.other || '', example.shift || 0);
      load(example.windows, first);
    }
    function status(message, kind = '') {
      field('Status').textContent = message;
      field('StatusCard').hidden = !message;
      field('StatusCard').classList.toggle('calculation-error', kind === 'error');
    }
    function busy(on) {
      field('Load').disabled = on;
      field('Cancel').hidden = !on;
      if (!on) { clearInterval(page.timer); page.timer = null; }
    }

    async function load(windowTexts = null, first = false) {
      page.first = first;
      tidyTimes();
      const sourceId = field('Source').value, item = Data.sources[sourceId];
      const [start, end] = formInterval();
      const problem = Data.checkInterval(item, start, end);
      if (problem) { status(problem, 'error'); return; }
      const wanted = { id: field('Other').value, shift: Number(field('Shift').value) || 0 };
      page.controller?.abort();
      const controller = new AbortController();
      page.controller = controller;
      stopSpectrum();
      page.spectrum.shown = [];
      let kept = [page.loaded, stored()].find(item => covers(item, sourceId, start, end)) || null;
      const keptOther = page.other && page.other.id === wanted.id && page.other.shift === wanted.shift && page.other.start <= start && page.other.end >= end ? page.other : null;
      markEvent(exampleOf({ sourceId, start, end })?.id || '');
      // Nothing of the earlier interval stays, also when the new request fails.
      Object.assign(page, { tables: null, request: null, result: null, windows: [null, null], other: null });
      field('Results').hidden = !kept;
      clearInterval(page.timer);
      busy(true);
      let current = 'Loading the data …';
      let began = Date.now(), second = false;
      const tell = () => {
        const text = `${current}${Date.now() - began > 4000 ? ` ${Math.round((Date.now() - began) / 1000)} s. This can take a minute or two.` : ''}`;
        status(text);
        if (second) otherStatus(text);
      };
      const progress = name => ({ index, count, request, step }) => {
        current = `${step === 'asking' ? 'Asking NASA CDAWeb for' : 'Loading'} ${name} ${request.instrument === 'several spacecraft' ? '' : request.instrument}${request.instrument === 'position' ? '' : ' data'}${count > 1 ? ` (${index} of ${count})` : ''} …`;
        tell();
      };
      page.timer = setInterval(tell, 1000);
      let limit = setTimeout(() => controller.abort('timeout'), 180e3);
      try {
        kept = kept || await storedInterval(sourceId, start, end);
        if (page.controller !== controller) return;
        controller.signal.throwIfAborted();
        const tables = kept ? kept.tables : await Data.fetchTables(sourceId, start, end, { signal: controller.signal, onProgress: progress(item.name) });
        if (page.controller !== controller) return;
        page.loaded = kept || { sourceId, start, end, tables, retrieved: new Date() };
        Object.assign(page, { tables, request: { sourceId, start, end, retrieved: page.loaded.retrieved }, windows: [null, null] });
        if (Array.isArray(windowTexts)) page.windows = windowPairs(windowTexts).map(pair => pair || null);
        let otherProblem = '';
        if (keptOther) page.other = keptOther;
        else if (wanted.id) {
          // The first spacecraft is shown at once; the second one joins it later. Without it, the first stays.
          analyse();
          app.updateUrl();
          if (!field('Results').hidden) {
            clearTimeout(limit);
            limit = setTimeout(() => controller.abort('timeout'), 180e3);
            began = Date.now();
            second = true;
            let other = null;
            try { other = await loadOther(wanted, start, end, controller, progress(Data.sources[wanted.id].name)); } catch (error) {
              const why = controller.signal.aborted ? (controller.signal.reason === 'timeout' ? 'CDAWeb did not answer within three minutes.' : 'stopped.') : error instanceof TypeError ? 'CDAWeb could not be reached.' : error.message;
              otherProblem = `${Data.sources[wanted.id].name} could not be added: ${why}`;
            }
            if (page.controller !== controller) return;
            page.other = other;
          }
        }
        busy(false);
        analyse();
        otherStatus(otherProblem, otherProblem ? 'error' : '');
        if (otherProblem) status(otherProblem, 'error');
        if (!first) app.updateUrl();
      } catch (error) {
        if (page.controller !== controller) return;
        busy(false);
        Object.assign(page, { tables: null, request: null, result: null, other: null });
        field('Results').hidden = true;
        if (controller.signal.aborted) status(controller.signal.reason === 'timeout' ? 'CDAWeb did not answer within three minutes. Try again later, or choose a shorter interval.' : 'Stopped.', controller.signal.reason === 'timeout' ? 'error' : '');
        else status(error instanceof TypeError ? 'CDAWeb could not be reached. Check your internet connection and try again.' : error.message, 'error');
      } finally { clearTimeout(limit); }
    }

    /* A second spacecraft. Its times can be moved: shown time = measured time + shift. */
    async function loadOther({ id, shift }, start, end, controller, onProgress) {
      const from = start - shift * 60e3, to = end - shift * 60e3;
      const problem = Data.checkInterval(Data.sources[id], from, to);
      if (problem) throw new Error(problem);
      const kept = await storedInterval(id, from, to);
      controller.signal.throwIfAborted();
      const tables = kept ? kept.tables : await Data.fetchTables(id, from, to, { signal: controller.signal, onProgress });
      return { id, shift, start, end, tables, retrieved: kept ? kept.retrieved : new Date() };
    }
    function otherStatus(message, kind = '') {
      field('OtherStatus').textContent = message;
      field('OtherStatus').classList.toggle('calculation-error', kind === 'error');
    }
    function setOther(id, shift) {
      renderOthers(id);
      field('Shift').value = field('Other').value ? String(shift) : '0';
      otherStatus('');
    }
    function renderOthers(chosen = field('Other').value) {
      field('Other').innerHTML = '<option value="">None</option>' + Object.entries(Data.sources).filter(([id]) => id !== field('Source').value).map(([id, item]) => `<option value="${id}">${escapeXml(item.name)}</option>`).join('');
      field('Other').value = [...field('Other').options].some(option => option.value === chosen) ? chosen : '';
      field('ShiftWrap').hidden = !field('Other').value;
      renderOtherButton();
    }
    // The button is there only when it would change the figure.
    function renderOtherButton() {
      const id = field('Other').value, same = id === (page.other?.id || '');
      field('OtherLoad').hidden = same && (!id || (Number(field('Shift').value) || 0) === page.other.shift);
      field('OtherLoad').textContent = !id ? 'Remove from the figure' : same ? 'Use these times' : 'Add to the figure';
    }
    function analyseOther() {
      const { id, shift, tables } = page.other, { start, end } = page.request;
      const moved = shift * 60e3;
      // The same quality rule for both instruments of MMS; otherwise the first rule of the spacecraft.
      const same = Data.sources[page.request.sourceId].qualityChoices === Data.sources[id].qualityChoices;
      const result = Data.analyse(id, tables, { start: start - moved, end: end - moved, quality: same ? page.result.quality : undefined });
      const move = rows => rows.map(row => ({ ...row, time: row.time + moved }));
      return { ...result, rows: move(result.rows), field: move(result.field) };
    }

    // The usual time between measurements comes from all of them, also those that were left out.
    const wavesOf = (id, rows, all) => Data.sources[id].outward ? Data.alfvenicity(rows, Data.sources[id].outward, Data.spacing(all)) : [];

    function analyse() {
      const { sourceId, start, end } = page.request;
      const item = Data.sources[sourceId];
      page.result = Data.analyse(sourceId, page.tables, { start, end, quality: field('Quality').value });
      page.result.waves = wavesOf(sourceId, page.result.rows, page.result.field);
      if (page.other) page.other.result = analyseOther();
      const { counts } = page.result;
      let reason = '';
      if (!counts.used) {
        reason = page.result.absent ? `CDAWeb has no ${page.result.absent} data for this interval.` : `None of the ${number(counts.total)} plasma measurements can be used: ${counts.missing > counts.flagged ? 'density, speed or temperature is missing' : counts.flagged ? item.rejects : item.join?.averagePlasma ? 'there are not enough good plasma measurements' : 'there is no magnetic field at the same time'}.${sourceId === 'ace' ? ' ACE often has no proton density; Wind or OMNI may have it.' : ''}${item.qualityChoices && page.result.quality === item.qualityChoices[0].id && counts.flagged ? ` Under “Your interval” you can choose the data quality “${item.qualityChoices[1].label}”.` : ''}`;
        if (!page.result.field.length) {
          field('Results').hidden = true;
          status(reason, 'error');
          return;
        }
      }
      page.onlyField = reason;
      status('');
      field('Results').hidden = false;
      renderResults();
    }

    /* Results */
    function countText(counts, item) {
      const parts = [];
      if (counts.flagged) parts.push(`${number(counts.flagged)} left out: ${item.rejects}`);
      if (counts.screened) parts.push(`${number(counts.screened)} left out: ${item.screens}`);
      if (counts.missing) parts.push(`${number(counts.missing)} left out: a value is missing`);
      if (counts.unmatched) parts.push(`${number(counts.unmatched)} left out: not enough data to join plasma and magnetic field`);
      return `${number(counts.used)} of ${number(counts.total)} measurements are used.${parts.length ? ` ${parts.join('. ')}.` : ''}`;
    }
    const durationText = time => time < 120e3 ? `${Number((time / 1e3).toPrecision(3))} seconds` : time < 7200e3 ? `${Number((time / 60e3).toPrecision(3))} minutes` : time < 172800e3 ? `${Number((time / 3600e3).toPrecision(3))} hours` : `${Number((time / 86400e3).toPrecision(3))} days`;
    const intervalText = (start, end) => `${Data.timeText(start)} to ${Data.timeText(end)} UTC`;
    // “at 04:02”, with seconds in an interval of up to 15 minutes, and with the date when the interval covers more than one day.
    const isBrief = () => page.request.end - page.request.start <= 900e3;
    const momentText = time => `${new Date(isBrief() ? Math.round(time / 1e3) * 1e3 : time).toISOString().slice(11, isBrief() ? 19 : 16)}${page.request.end - page.request.start > 86400e3 || dateText(page.request.start) !== dateText(page.request.end - 1) ? ` on ${dateText(time)}` : ''}`;
    function placeText(result) {
      if (result.place) return `at (${result.place.map(value => plain(value)).join(', ')}) Earth radii in GSE`;
      const distances = result.rows.map(row => row.distance).filter(value => value > 0);
      if (!distances.length) return '';
      const [first, last] = [distances[0], distances[distances.length - 1]].map(value => (value / Data.sunRadius).toFixed(1));
      return first === last ? `${first} solar radii from the Sun` : `${first} to ${last} solar radii from the Sun`;
    }
    function renderResults() {
      const { sourceId, start, end } = page.request, item = Data.sources[sourceId], { counts, rows } = page.result, { other } = page;
      const example = exampleOf(page.request), craft = other ? `${nameOf(sourceId)} and ${nameOf(other.id)}` : item.name;
      field('Title').textContent = example ? `${page.first ? 'Example: ' : ''}${example.label}` : craft;
      const place = placeText(page.result);
      field('Interval').textContent = `${example ? `${craft}, ` : ''}${intervalText(start, end)}${place ? `, ${place}` : ''}.`;
      field('Story').hidden = !example;
      // A text about two spacecraft needs both, with the same shift.
      const fits = example && (!example.other || other && other.id === example.other && other.shift === example.shift);
      field('Story').innerHTML = example ? `${fits ? `${escapeXml(example.say)} ` : ''}See ${exampleSource(example)}.` : '';
      field('Jump').hidden = !page.first;
      markEvent(example ? example.id : '');
      field('Counts').textContent = [counts.used ? `${other ? `${nameOf(sourceId)}: ` : ''}${countText(counts, item)}` : '', other?.result.counts.used ? `${nameOf(other.id)}: ${countText(other.result.counts, Data.sources[other.id])}` : ''].filter(Boolean).join(' ');
      field('Csv').textContent = other ? `Download CSV (${nameOf(sourceId)})` : 'Download CSV';
      const share = counts.used / counts.total, gap = Data.longestGap(rows, start, end);
      const reasons = [];
      if (page.onlyField) reasons.push(`${page.onlyField} Only ${fieldText('is', 'are')} shown.`);
      else {
        if (share < .5) reasons.push(`Only ${Math.max(1, Math.round(share * 100))}% of the measurements are used.`);
        if (gap > .1 * (end - start)) reasons.push(`There are no usable plasma data for ${durationText(gap)} at a stretch.`);
        if (reasons.length) reasons.push('The medians may not represent the whole interval.');
      }
      field('Warning').hidden = !reasons.length;
      field('Warning').textContent = reasons.join(' ');
      field('Back').hidden = !page.earlier.length;
      field('Second').textContent = page.other ? 'Second spacecraft' : 'Add a spacecraft';
      renderOtherButton();
      renderPanelChoice();
      renderOthers();
      renderFigure();
      renderWindows();
      renderFindings();
      field('Parameters').hidden = !counts.used;
      if (counts.used) renderTable();
      renderSpectrum();
      renderAnisotropy();
      renderReferences();
    }
    function renderPanelChoice() {
      field('Panels').innerHTML = panels.filter(panel => panelValues(panel).length).map(panel => `<label><input type="checkbox" value="${panel.id}"${visible.has(panel.id) ? ' checked' : ''}> ${escapeXml(panel.name)}</label>`).join('');
      field('Panels').hidden = Boolean(page.other);
      field('PanelNote').textContent = page.other ? 'With a second spacecraft, the figure shows the quantities that can be compared.' : '';
    }

    /* What the data show: only sentences that are counted from the values, no identification of events. */
    function findings() {
      const { sourceId, start, end } = page.request, item = Data.sources[sourceId], { rows, waves } = page.result, magnetic = page.result.field.filter(row => row.B > 0);
      const percent = (count, total) => { const rounded = Math.round(100 * count / total); return count > 0 && rounded === 0 ? 'less than 1%' : count < total && rounded === 100 ? 'more than 99%' : `${rounded}%`; };
      const list = [];
      const slow = rows.filter(row => row.machA < 1).length;
      if (slow) list.push(slow === rows.length ? 'The flow is slower than the Alfvén speed in all measurements used.' : `The flow is slower than the Alfvén speed in ${percent(slow, rows.length)} of the measurements used.`);
      const step = Data.largestChange(magnetic);
      const large = change => change && change.factor >= 1.25;
      page.step = large(step) ? step : null;
      const say = change => `by a factor of ${plain(change.factor, 2)}, from ${shown(byKey.B, change.from)} to ${shown(byKey.B, change.to)} ${unitText('magneticField')} (medians of the five values before and after)`;
      // A few missing values at the change leave its time open between two measurements.
      const when = (change, moved = 0) => change.missing ? `between ${momentText(change.last - moved)} and ${momentText(change.time - moved)}, where measurements are missing` : `at about ${momentText(change.time - moved)}`;
      if (page.step) list.push(`The field strength changes most ${when(step)}: ${say(step)}.`);
      if (page.other) {
        const second = Data.largestChange(page.other.result.field.filter(row => row.B > 0)), moved = page.other.shift * 60e3;
        if (page.step && large(second)) {
          const unit = isBrief() ? 'second' : 'minute', delay = Math.round((second.time - moved - step.time) / (isBrief() ? 1e3 : 60e3));
          list.push(`At ${nameOf(page.other.id)} it changes most ${when(second, moved)}, ${say(second)}. That is about ${delay ? `${Math.abs(delay)} ${unit}${Math.abs(delay) === 1 ? '' : 's'} ${delay > 0 ? 'later' : 'earlier'} than at ${nameOf(sourceId)}` : `the same time as at ${nameOf(sourceId)}`}.`);
        }
      }
      if (item.frame === 'GSM') {
        const known = magnetic.filter(row => Number.isFinite(row.Bz)), south = known.filter(row => row.Bz < 0).length;
        if (south) { const lowest = known.reduce((low, row) => row.Bz < low.Bz ? row : low); list.push(`The field points south (negative z component in GSM) in ${percent(south, known.length)} of the values. The lowest z component is ${shown(byKey.Bz, lowest.Bz)} ${unitText('magneticField')} at ${momentText(lowest.time)}.`); }
        const storm = page.result.field.filter(row => Number.isFinite(row.symH));
        if (storm.length) { const lowest = storm.reduce((low, row) => row.symH < low.symH ? row : low); if (lowest.symH < -30) list.push(`The SYM-H index falls to ${plain(lowest.symH)} nT at ${momentText(lowest.time)}.`); }
      }
      if (item.frame === 'RTN') {
        const radial = magnetic.filter(row => Number.isFinite(row.Bx) && row.Bx !== 0), away = radial.filter(row => row.Bx > 0).length;
        if (radial.length) list.push(away === 0 || away === radial.length ? `The radial component of the field points ${away ? 'away from' : 'towards'} the Sun in all values.` : `The radial component of the field points away from the Sun in ${percent(away, radial.length)} of the values and towards it in ${percent(radial.length - away, radial.length)}.`);
      }
      if (waves.length) {
        const sigma = Data.summarise(waves, 'sigmaC').median, away = Data.summarise(waves, 'away').median;
        const direction = Math.abs(away) >= .7 ? ` Flow and field fluctuate together, as in Alfvén waves that travel ${away > 0 ? 'away from' : 'towards'} the Sun.` : '';
        list.push(`The normalized cross helicity in 30-minute windows has a median of ${plain(sigma, 2)}.${direction}`);
      }
      // Hellinger et al. (2006) give the contours for a parallel beta of 0.01 to 30 and a ratio of 0.1 to 10, so only these points are counted.
      const points = rows.filter(row => row.anisotropy > 0 && row.betaPar > 0), shaped = points.filter(row => row.betaPar >= .01 && row.betaPar <= 30 && row.anisotropy >= .1 && row.anisotropy <= 10);
      if (shaped.length) {
        const mirror = shaped.filter(row => row.anisotropy > hellinger('mirror', row.betaPar)).length, firehose = shaped.filter(row => row.anisotropy < hellinger('oblique-firehose', row.betaPar)).length;
        const every = shaped.length === points.length, lie = every ? 'of the points lie' : 'lie';
        if (mirror || firehose) list.push(`${every ? '' : `Of the ${number(shaped.length)} points in the range of the contours, `}${[mirror && `${percent(mirror, shaped.length)} ${lie} beyond the mirror contour`, firehose && `${percent(firehose, shaped.length)} ${mirror ? '' : `${lie} `}beyond the oblique firehose contour`].filter(Boolean).join(' and ')}, see the anisotropy figure below.`);
      }
      if (item.electrons && rows.length) {
        const ratio = Data.summarise(rows.map(row => ({ ratio: row.n / row.ne })), 'ratio').median;
        if (ratio > 1.25 || ratio < .8) list.push(`The ion density is ${formatNumber(ratio, 2)} times the electron density. They should be nearly equal, so the densities are uncertain here.`);
      }
      return list;
    }
    function renderFindings() {
      const list = findings();
      field('Findings').hidden = !list.length;
      field('FindingList').innerHTML = list.map(item => `<li>${escapeXml(item)}</li>`).join('');
      field('Sides').hidden = !page.step || page.request.end - page.request.start < 20 * 1e3 * Data.sources[page.request.sourceId].cadence;
    }
    // Windows on both sides of the largest change, each an eighth of the interval long, with one measurement left free next to it.
    function markSides() {
      const { start, end, sourceId } = page.request, { last, time } = page.step, free = Data.sources[sourceId].cadence * 1e3, long = (end - start) / 8;
      const round = value => Math.round(value / 1000) * 1000;
      const before = [round(Math.max(start, last - free - long)), round(last - free / 2)], after = [round(time + free), round(Math.min(end, time + free + long))];
      setWindows([before, after].map(range => range[1] - range[0] >= 1000 ? range : null));
    }

    /* Sources of the data and methods used on this page */
    function referenceKeys() {
      const keys = [...Data.sources[page.request.sourceId].papers];
      if (page.other) keys.push(...Data.sources[page.other.id].papers);
      const example = exampleOf(page.request);
      if (example?.ref) keys.unshift(example.ref);
      if (page.result.rows.some(row => row.anisotropy > 0)) keys.push('hellinger');
      if (page.spectrum.shown.length) keys.push('welch', ...(page.spectrum.shown.some(item => item.marks.di) ? ['taylor'] : []));
      if (page.result.waves.length) keys.push('bruno');
      return [...new Set(keys)];
    }
    function renderReferences() {
      const item = Data.sources[page.request.sourceId], example = exampleOf(page.request);
      field('Notes').innerHTML = [...(page.loaded.stored ? [`The data of this interval are stored in Alfvenica, as CDAWeb gave them on ${dateText(page.loaded.retrieved)}.`] : []), ...item.notes, ...(page.other ? Data.sources[page.other.id].notes.map(note => `${nameOf(page.other.id)}: ${note}`) : []), 'Protons stand for all ions here, so the index i means protons. Every value is calculated for each measurement first; the median is taken afterwards. The Alfvén speed counts protons only: alpha particles at 4% of the proton number would lower it by about 7%.',
        ...(page.result.waves.length ? ['Cross helicity and residual energy compare the fluctuations of flow and field in windows of 30 minutes. Fluctuations are differences from the mean of the window. The field is taken in Alfvén units with the mean proton density.'] : [])]
        .map(note => `<li>${escapeXml(note)}</li>`).join('');
      const sets = [item, ...(page.other ? [Data.sources[page.other.id]] : [])].flatMap(entry => entry.requests);
      if (page.spectrum.shown.length) sets.push(item.fast);
      field('Datasets').innerHTML = sets.map(request => `<li>${escapeXml(request.dataset)}, ${escapeXml(request.instrument)}, ${escapeXml(request.investigator)}${request.doi ? `, ${link(`https://doi.org/${request.doi}`, `doi:${request.doi}`)}` : ''}</li>`).join('');
      const uses = { hellinger: 'instability contours', welch: 'the power spectrum', taylor: 'proton scales in the spectrum', bruno: 'cross helicity and residual energy', king: 'the OMNI data' };
      field('References').innerHTML = referenceKeys().map(key => { const paper = citation(key), use = key === example?.ref ? 'this interval' : uses[key] || ''; return `<li>${escapeXml(paper.text)}. ${link(paper.url, paper.title)}. ${escapeXml(paper.where)}.${use ? ` For ${use}.` : ''}</li>`; }).join('');
    }

    function windowRows(range) { return range ? page.result.rows.filter(row => row.time >= range[0] && row.time < range[1]) : page.result.rows; }
    function renderTable() {
      const chosen = page.windows.filter(Boolean), { other, request } = page;
      const columns = chosen.length
        ? page.windows.map((range, index) => { const rows = windowRows(range); return range && { title: `Window ${index + 1}`, rows, range, waves: wavesOf(request.sourceId, rows, page.result.field) }; }).filter(Boolean)
        : [{ title: other ? nameOf(request.sourceId) : 'Median', rows: page.result.rows, range: [request.start, request.end], waves: page.result.waves }];
      const compared = !chosen.length && other?.result.rows.length;
      if (compared) columns.push({ title: nameOf(other.id), rows: other.result.rows, range: [request.start, request.end], waves: wavesOf(other.id, other.result.rows, other.result.field) });
      const both = columns.length === 2;
      field('TableNote').textContent = chosen.length ? `Medians in each window${other ? ` for ${nameOf(request.sourceId)}` : ''}, with the 10th and 90th percentiles below.` : 'Medians of the whole interval, with the 10th and 90th percentiles.';
      const head = `<tr><th>Quantity</th>${columns.map(column => `<th>${column.title}</th>`).join('')}${both ? `<th>${compared ? 'Ratio' : 'Ratio 2 : 1'}</th>` : ''}</tr>`;
      const body = available().map(item => {
        const stats = columns.map(column => Data.summarise(waveKeys.has(item.key) ? column.waves : column.rows, item.key));
        const unit = unitText(item.quantity);
        const cells = stats.map(value => `<td>${value ? `<strong>${shown(item, value.median)}</strong><span class="craft-range">${shown(item, value.low)}${value.low < 0 ? ' to ' : '–'}<wbr>${shown(item, value.high)}</span>` : 'no data'}</td>`).join('');
        return `<tr><td><span class="craft-name">${escapeXml(item.name)}</span> <span class="nowrap">${symbolHtml(item.id)}${unit ? ` (${unit})` : ''}</span></td>${cells}${both ? `<td>${stats[0] && stats[1] && !waveKeys.has(item.key) ? formatNumber(stats[1].median / stats[0].median, 3) : ''}</td>` : ''}</tr>`;
      }).join('');
      const used = `<tr><td>Measurements used</td>${columns.map(column => `<td>${number(column.rows.length)}</td>`).join('')}${both ? '<td></td>' : ''}</tr><tr><td>Longest time between measurements</td>${columns.map(column => `<td>${durationText(Data.longestGap(column.rows, ...column.range))}</td>`).join('')}${both ? '<td></td>' : ''}</tr>`;
      field('Table').innerHTML = `<table class="craft-table"><thead>${head}</thead><tbody>${body}${used}</tbody></table>`;
      const few = columns.filter(column => column.rows.length < 10);
      field('TableWarning').hidden = !few.length;
      field('TableWarning').textContent = few.map(column => `${column.title === 'Median' ? 'This interval' : column.title} has only ${column.rows.length} usable measurement${column.rows.length === 1 ? '' : 's'}.`).join(' ') + (few.length ? ' Medians of so few points are uncertain.' : '');
      field('Use').disabled = !columns[0].rows.length;
      field('Use2').disabled = both && !columns[1].rows.length;
      field('Scales').disabled = !columns[0].rows.length;
      field('Use').textContent = chosen.length ? `Use ${columns[0].title.toLowerCase()} in the calculators` : 'Use these medians in the calculators';
      field('Use2').hidden = !both || Boolean(compared);
      field('Scales').textContent = chosen.length ? `Show the scales of ${columns[0].title.toLowerCase()}` : 'Show all plasma scales';
    }

    function renderWindows() {
      page.windows.forEach((range, index) => {
        field(`W${index + 1}From`).value = range ? Data.timeText(range[0]) : '';
        field(`W${index + 1}To`).value = range ? Data.timeText(range[1]) : '';
      });
      if (page.windows.some(Boolean)) field('Compare').open = true;
      page.windows.forEach((range, index) => { field(index ? 'Zoom2' : 'Zoom1').hidden = !range; });
      field('Zooms').hidden = !page.windows.some(Boolean);
      field('Clear').disabled = !page.windows.some(Boolean);
      field('WindowError').hidden = true;
    }
    // Four texts give two windows: null when empty, undefined when wrong or not completely inside the interval.
    function windowPairs(texts) {
      return [0, 2].map(first => {
        if (!texts[first] && !texts[first + 1]) return null;
        const [from, to] = [Data.parseTime(texts[first]), Data.parseTime(texts[first + 1])];
        return from >= page.request.start && to <= page.request.end && to > from ? [from, to] : undefined;
      });
    }
    function readWindows() {
      const next = windowPairs(['W1From', 'W1To', 'W2From', 'W2To'].map(name => field(name).value.trim()));
      const wrong = next.findIndex(pair => pair === undefined);
      field('WindowError').hidden = wrong < 0;
      if (wrong >= 0) { field('WindowError').textContent = `Window ${wrong + 1} needs a start and a later end inside the interval, written like ${Data.timeText(page.request.start)}.`; return; }
      setWindows(next);
    }
    function setWindows(windows) {
      page.windows = windows;
      renderFigure(); renderWindows();
      if (page.result.counts.used) renderTable();
      renderSpectrum();
      renderReferences();
      app.updateUrl();
    }

    /* Moving in time. “Back” returns to the interval before. */
    function go(start, end, windows = null, remember = true) {
      if (remember && page.request) page.earlier.push({ start: page.request.start, end: page.request.end, windows: page.windows });
      field('From').value = Data.timeText(start);
      field('To').value = Data.timeText(end);
      load(windows);
    }
    function neighbour(direction) { const { start, end } = page.request; go(start + direction * (end - start), end + direction * (end - start)); }
    function zoom(index) {
      const [start, end] = page.windows[index];
      const kept = page.windows.filter((range, position) => position !== index && range && range[0] >= start && range[1] <= end).flat().map(Data.timeText);
      go(start, end, kept.length ? kept : null);
    }
    function back() {
      const before = page.earlier.pop();
      if (before) go(before.start, before.end, before.windows.flatMap(range => range ? range.map(Data.timeText) : ['', '']), false);
    }

    /* Figure */
    const minute = 60e3, hour = 60 * minute, day = 24 * hour;
    const timeSteps = [10e3, 30e3, minute, 2 * minute, 5 * minute, 10 * minute, 15 * minute, 30 * minute, hour, 2 * hour, 3 * hour, 6 * hour, 12 * hour, day, 2 * day];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    function timeTicks(start, end, maximum) {
      const step = timeSteps.find(value => (end - start) / value <= maximum) || timeSteps[timeSteps.length - 1];
      const ticks = [];
      for (let time = Math.ceil(start / step) * step; time <= end; time += step) ticks.push(time);
      return { ticks, step };
    }
    function tickText(time, step) {
      const iso = new Date(time).toISOString();
      if (step >= day) return `${Number(iso.slice(8, 10))} ${months[Number(iso.slice(5, 7)) - 1]}`;
      return iso.slice(11, step < minute ? 19 : 16);
    }
    const dateText = time => { const iso = new Date(time).toISOString(); return `${Number(iso.slice(8, 10))} ${months[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`; };

    // A line joins neighbours only; one or two missing measurements are bridged, longer gaps stay open.
    function tracePath(rows, key, quantity, x, y, gap) {
      const segments = [];
      let segment = [], last = -Infinity;
      for (const row of rows) {
        const value = toDisplay(quantity, row[key]);
        if (!Number.isFinite(value)) continue;
        if (row.time - last > gap && segment.length) { segments.push(segment); segment = []; }
        segment.push([x(row.time), y(value)]);
        last = row.time;
      }
      if (segment.length) segments.push(segment);
      let path = '', dots = '';
      for (const points of segments) {
        if (points.length === 1) { dots += `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}h0`; continue; }
        // Many points per pixel: keep the first, lowest, highest and last of each half pixel.
        const kept = [];
        for (let index = 0; index < points.length;) {
          const column = Math.floor(points[index][0] * 2);
          let end = index, low = index, high = index;
          while (end < points.length && Math.floor(points[end][0] * 2) === column) {
            if (points[end][1] < points[low][1]) low = end;
            if (points[end][1] > points[high][1]) high = end;
            end += 1;
          }
          [...new Set([index, low, high, end - 1])].sort((a, b) => a - b).forEach(position => kept.push(points[position]));
          index = end;
        }
        path += `M${kept.map(point => `${point[0].toFixed(1)},${point[1].toFixed(1)}`).join('L')}`;
      }
      return { path, dots };
    }

    // At least two numbers on every axis, so that its scale can be read.
    function axisTicks(range, log, first = 4) {
      let ticks = [];
      for (let maximum = first; maximum <= first + 4 && ticks.length < 2; maximum += 1) {
        ticks = (log ? app.fullLogTicks : app.niceLinearTicks)(range.minimum, range.maximum, maximum).filter(tick => tick >= range.minimum && tick <= range.maximum);
      }
      return ticks;
    }

    const compared = new Set(['field', 'density', 'speed', 'temperature', 'beta', 'mach']);
    const setOf = (result, name) => name === 'field' ? result.field : name === 'waves' ? result.waves || [] : result.rows;
    // The curves of a panel: one for each quantity, or one for each spacecraft.
    function panelValues(panel) {
      if (page.other && !compared.has(panel.id)) return [];
      const has = (rows, key) => rows.some(row => Number.isFinite(row[key]));
      const rows = setOf(page.result, panel.set);
      if (!page.other) return panel.keys.filter(key => has(rows, key)).map((key, series) => ({ key, rows, series }));
      const key = panel.keys[0];
      return [page.result, page.other.result].map((result, series) => ({ key, rows: setOf(result, panel.set), series })).filter(curve => has(curve.rows, key));
    }
    const axisNames = () => Data.sources[page.request.sourceId].frame === 'RTN' ? ['R', 'T', 'N'] : ['x', 'y', 'z'];
    function traceSymbol(item) {
      if (item.id) return plotSymbol(item.id, 16);
      if (!item.letter) return '';
      return `<tspan font-family="${app.plotSymbolFont}"><tspan font-style="italic">${item.letter}</tspan><tspan dy="3.8" font-size="12.4">${axisNames()[item.index]}</tspan><tspan dy="-3.8">\u200b</tspan></tspan>`;
    }

    // `print`: the downloaded file. At 183 mm, two columns of a journal, its text is 7 points high and its panels carry letters.
    const printScale = 183 / 1040;
    function figureSvg(width, colors, print = false) {
      const { result, other } = page, { start, end, sourceId } = page.request;
      const narrow = width < 640, left = narrow ? 54 : 66, right = narrow ? 10 : 18, plotHeight = narrow ? 82 : 92, gap = 38;
      const top = (page.windows.some(Boolean) ? 58 : 36) + (other ? narrow ? 46 : 26 : 0);
      const used = panels.filter(panel => page.other || visible.has(panel.id)).map(panel => ({ ...panel, curves: panelValues(panel) })).filter(panel => panel.curves.length);
      const height = top + Math.max(1, used.length) * (plotHeight + gap) - gap + 52;
      const x = time => left + (time - start) / (end - start) * (width - left - right);
      const { ticks, step } = timeTicks(start, end, narrow ? 4 : 8);
      const text = (content, attributes) => `<text fill="${colors.text}" font-size="14" ${attributes}>${content}</text>`;
      const bottom = top + Math.max(1, used.length) * (plotHeight + gap) - gap;
      const names = other ? [nameOf(sourceId), `${nameOf(other.id)}${other.shift ? `, moved ${Math.abs(other.shift)} minutes ${other.shift > 0 ? 'later' : 'earlier'}` : ''}`] : [];
      const legend = names.map((name, index) => {
        const lx = narrow ? left : left + (index ? names[0].length * 7.6 + 62 : 0), ly = 14 + (narrow ? index * 21 : 0);
        return `<line x1="${lx}" y1="${ly}" x2="${lx + 24}" y2="${ly}" stroke="${colors.series[index]}" stroke-width="2.6"/>${text(svgEscape(name), `x="${lx + 31}" y="${ly + 5}"`)}`;
      }).join('');
      const shades = page.windows.map((range, index) => range ? `<rect x="${x(Math.max(range[0], start)).toFixed(1)}" y="${top - 28}" width="${Math.max(1, x(Math.min(range[1], end)) - x(Math.max(range[0], start))).toFixed(1)}" height="${bottom - top + 28}" fill="${colors.series[index]}" fill-opacity="0.13"/>${text(String(index + 1), `x="${((x(Math.max(range[0], start)) + x(Math.min(range[1], end))) / 2).toFixed(1)}" y="${top - 34}" text-anchor="middle" font-weight="600"`)}` : '').join('');
      const drawn = used.map(({ id, keys, curves, name, short }, index) => {
        const y0 = top + index * (plotHeight + gap), base = y0 + plotHeight;
        const { quantity } = byKey[curves[0].key], parts = !byKey[keys[0]].id && keys.length === 3;
        let minimum = Infinity, maximum = -Infinity;
        for (const { rows, key } of curves) for (const row of rows) {
          const value = toDisplay(quantity, row[key]);
          if (value < minimum) minimum = value;
          if (value > maximum) maximum = value;
        }
        const log = id !== 'waves' && minimum > 0 && maximum / minimum > 25;
        const range = id === 'waves' ? { minimum: -1.08, maximum: 1.08 } : app.rangeWithPadding([minimum, maximum], log);
        if (!log && minimum >= 0 && range.minimum < 0) range.minimum = 0;
        const y = app.axisTransform(range.minimum, range.maximum, base, y0, log);
        const yTicks = id === 'waves' ? [-1, 0, 1] : axisTicks(range, log);
        const grid = yTicks.map(tick => `${tick === 0 && range.minimum < 0 ? `<line x1="${left}" y1="${y(tick).toFixed(1)}" x2="${width - right}" y2="${y(tick).toFixed(1)}" stroke="${colors.axis}"/>` : ''}${text(svgEscape(app.tickLabel(tick)), `x="${left - 7}" y="${(y(tick) + 4.5).toFixed(1)}" text-anchor="end"`)}`).join('');
        const inner = [...yTicks.map(tick => `M${left},${y(tick).toFixed(1)}h5M${width - right},${y(tick).toFixed(1)}h-5`), ...ticks.map(tick => `M${x(tick).toFixed(1)},${base}v-5M${x(tick).toFixed(1)},${y0}v5`)].join('');
        const vertical = ticks.map(tick => `<line x1="${x(tick).toFixed(1)}" y1="${y0}" x2="${x(tick).toFixed(1)}" y2="${base}" stroke="${colors.grid}"/>`).join('');
        const lines = curves.map(({ rows, key, series }) => {
          const { path, dots } = tracePath(rows, key, quantity, x, y, joinGap(rows));
          const color = colors.series[series];
          return `${path ? `<path d="${path}" fill="none" stroke="${color}" stroke-width="${parts ? 1.3 : 1.6}" stroke-linejoin="round"/>` : ''}${dots ? `<path d="${dots}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>` : ''}`;
        }).join('');
        const unit = byKey[curves[0].key].unit || unitText(quantity), frame = parts ? Data.sources[sourceId].frame : '';
        const heading = [];
        let offset = left;
        // Several quantities: each symbol follows its own line sample. Several spacecraft: the legend above names them.
        const single = other || curves.length === 1;
        (single ? [curves[0]] : curves).forEach(({ key, series }, position, all) => {
          const label = single ? byKey[key].name || name : parts || narrow || id === 'waves' ? '' : byKey[key].name, lastOne = position === all.length - 1;
          const tail = [parts && !narrow ? `${name} in ${frame}` : parts ? frame : id === 'waves' && !narrow ? `${name}, ${short}` : '', unit ? `(${unit})` : ''].filter(Boolean).join(' ');
          if (!single) { heading.push(`<line x1="${offset}" y1="${y0 - 14}" x2="${offset + 18}" y2="${y0 - 14}" stroke="${colors.series[series]}" stroke-width="2.4"/>`); offset += 24; }
          const symbol = traceSymbol(byKey[key]);
          heading.push(text(`${symbol}${label ? `<tspan${symbol ? ' dx="7"' : ''}>${svgEscape(label)}</tspan>` : ''}${lastOne && tail ? `<tspan dx="${label ? 5 : 8}">${svgEscape(tail)}</tspan>` : ''}`, `x="${offset}" y="${y0 - 9}"`));
          offset += label ? label.length * 7.4 + 44 : 34;
        });
        return `<g data-panel="${id}">${vertical}${grid}${lines}<path d="M${left},${y0}V${base}H${width - right}V${y0}Z${inner}" fill="none" stroke="${colors.frame}"/>${print && used.length > 1 ? `<text fill="${colors.text}" font-size="16" font-weight="700" x="4" y="${y0 - 9}">${'abcdefghijkl'[index]}</text>` : ''}${heading.join('')}<text data-reading="${id}" fill="${colors.text}" font-size="14" font-weight="600" x="${width - right}" y="${y0 - 9}" text-anchor="end"></text></g>`;
      }).join('');
      const labels = ticks.map(tick => {
        const label = tickText(tick, step), half = label.length * 4;
        return text(label, `x="${Math.min(width - 2 - half, Math.max(half + 2, x(tick))).toFixed(1)}" y="${bottom + 20}" text-anchor="middle"`);
      }).join('');
      const caption = step >= day ? 'Time (UTC)' : `Time on ${dateText(start)}${dateText(end - 1) !== dateText(start) ? ` to ${dateText(end - 1)}` : ''} (UTC)`;
      const title = `${names.length ? names.join(' and ') : Data.sources[sourceId].name}, ${intervalText(start, end)}`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="${plotFont}" role="img" aria-label="${svgEscape(title)}" data-left="${left}" data-right="${width - right}" data-top="${top - 6}" data-base="${bottom}"><title>${svgEscape(title)}</title><desc>${svgEscape(methodsText())}</desc><rect width="${width}" height="${height}" fill="${colors.surface}"/>${shades}${legend}${drawn}${labels}${text(svgEscape(caption), `x="${(left + width - right) / 2}" y="${bottom + 43}" text-anchor="middle"`)}</svg>`;
    }
    const joinGap = rows => 3.4 * Data.spacing(rows);

    function renderFigure() {
      const host = field('Figure');
      host.innerHTML = figureSvg(app.plotWidth('craftFigure', 270, 1000), plotColors[theme()]);
      // The title belongs to the downloaded file; on the page it would cover the curves as a pop-up.
      host.querySelector('title')?.remove();
      bindFigure(host.querySelector('svg'));
    }

    function bindFigure(svg) {
      const make = (name, attributes) => { const element = document.createElementNS('http://www.w3.org/2000/svg', name); Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value)); svg.append(element); return element; };
      const edge = name => Number(svg.dataset[name]);
      const { start, end } = page.request;
      const base = page.result.field.length ? page.result.field : page.result.rows;
      const line = make('line', { y1: edge('top'), y2: edge('base'), class: 'plot-crosshair', visibility: 'hidden' });
      const band = make('rect', { y: edge('top'), height: edge('base') - edge('top'), class: 'craft-band', visibility: 'hidden' });
      const at = event => { const frame = svg.getBoundingClientRect(); return (event.clientX - frame.left) * svg.viewBox.baseVal.width / frame.width; };
      const inside = position => Math.min(edge('right'), Math.max(edge('left'), position));
      const toTime = position => start + (inside(position) - edge('left')) / (edge('right') - edge('left')) * (end - start);
      const toX = time => edge('left') + (time - start) / (end - start) * (edge('right') - edge('left'));
      const readings = [...svg.querySelectorAll('[data-reading]')];
      let from = null;
      const nearest = (rows, time) => {
        let low = 0, high = rows.length - 1;
        while (high - low > 1) { const middle = (low + high) >> 1; if (rows[middle].time < time) low = middle; else high = middle; }
        return Math.abs(time - rows[low].time) < Math.abs(rows[high].time - time) ? rows[low] : rows[high];
      };
      // The value at a time, or a dash where the curve has a gap.
      const curves = new Map(panels.map(panel => [panel.id, panelValues(panel).map(curve => ({ ...curve, rows: curve.rows.filter(row => Number.isFinite(row[curve.key])) })).map(curve => ({ ...curve, reach: joinGap(curve.rows) / 2 }))]));
      const reading = ({ rows, key, reach }, time) => { const row = nearest(rows, time); return Math.abs(row.time - time) <= reach ? shown(byKey[key], row[key]) : '–'; };
      const show = event => {
        const position = at(event);
        if (from !== null) {
          const a = inside(from), b = inside(position);
          band.setAttribute('x', Math.min(a, b)); band.setAttribute('width', Math.abs(b - a)); band.setAttribute('visibility', 'visible');
        }
        if (position < edge('left') - 6 || position > edge('right') + 6) { hide(); return; }
        const { time } = nearest(base, toTime(position));
        line.setAttribute('x1', toX(time)); line.setAttribute('x2', toX(time)); line.setAttribute('visibility', 'visible');
        readings.forEach((element, index) => {
          const values = curves.get(element.dataset.reading).map(curve => reading(curve, time)).join(edge('right') < 600 ? ' ' : ', ');
          element.textContent = index === 0 ? `${new Date(time).toISOString().slice(11, 19)}   ${values}` : values;
        });
      };
      const hide = () => { line.setAttribute('visibility', 'hidden'); readings.forEach(element => { element.textContent = ''; }); };
      svg.addEventListener('pointerdown', event => { if (event.button) return; from = at(event); svg.setPointerCapture?.(event.pointerId); show(event); });
      // Marking a window must not select the text of the page. The field in use is left first, as after any other click.
      svg.addEventListener('mousedown', event => { if (event.button) return; event.preventDefault(); document.activeElement?.blur?.(); getSelection()?.removeAllRanges(); });
      svg.addEventListener('pointermove', show);
      svg.addEventListener('pointerleave', () => { if (from === null) hide(); });
      svg.addEventListener('pointercancel', () => { from = null; band.setAttribute('visibility', 'hidden'); hide(); });
      svg.addEventListener('pointerup', event => {
        const begin = from, finish = at(event);
        from = null;
        band.setAttribute('visibility', 'hidden');
        if (begin === null || Math.abs(finish - begin) < 8) return;
        const round = time => Math.round(time / 1000) * 1000;
        const range = [round(toTime(Math.min(begin, finish))), round(toTime(Math.max(begin, finish)))];
        const [first, second] = page.windows;
        setWindows(!first ? [range, null] : !second ? [first, range] : [range, null]);
      });
    }

    /* Temperature anisotropy against parallel beta, with the contours of the instability calculators. */
    function anisotropySvg(width, colors) {
      const narrow = width < 640, left = narrow ? 48 : 62, right = narrow ? 12 : 20, top = 14, base = narrow ? 300 : 390, height = base + (narrow ? 166 : 118);
      const points = page.result.rows.filter(row => row.anisotropy > 0 && row.betaPar > 0);
      const extent = (key, low, high) => points.reduce((range, row) => [Math.min(range[0], row[key]), Math.max(range[1], row[key])], [low, high]);
      const beta = extent('betaPar', .05, 10), ratio = extent('anisotropy', .2, 5);
      const x = app.axisTransform(beta[0] / 1.15, beta[1] * 1.15, left, width - right, true), y = app.axisTransform(ratio[0] / 1.15, ratio[1] * 1.15, base, top, true);
      const text = (content, attributes) => `<text fill="${colors.text}" font-size="14" ${attributes}>${content}</text>`;
      const inX = tick => tick >= beta[0] / 1.15 && tick <= beta[1] * 1.15, inY = tick => tick >= ratio[0] / 1.15 && tick <= ratio[1] * 1.15;
      const grid = axisTicks({ minimum: beta[0] / 1.15, maximum: beta[1] * 1.15 }, true, narrow ? 4 : 7).map(tick => `<line x1="${x(tick).toFixed(1)}" y1="${top}" x2="${x(tick).toFixed(1)}" y2="${base}" stroke="${colors.grid}"/>${text(svgEscape(app.tickLabel(tick)), `x="${Math.min(width - 14, x(tick)).toFixed(1)}" y="${base + 20}" text-anchor="middle"`)}`).join('')
        + axisTicks({ minimum: ratio[0] / 1.15, maximum: ratio[1] * 1.15 }, true, 6).map(tick => `<line x1="${left}" y1="${y(tick).toFixed(1)}" x2="${width - right}" y2="${y(tick).toFixed(1)}" stroke="${colors.grid}"/>${text(svgEscape(app.tickLabel(tick)), `x="${left - 7}" y="${(y(tick) + 4.5).toFixed(1)}" text-anchor="end"`)}`).join('');
      const dots = points.map(row => `M${x(row.betaPar).toFixed(1)},${y(row.anisotropy).toFixed(1)}h0`).join('');
      const curves = [['mirror', 'Mirror', 1, ''], ['proton-cyclotron', 'Proton cyclotron', 1, '7 5'], ['oblique-firehose', 'Oblique firehose', 2, ''], ['parallel-firehose', 'Parallel firehose', 2, '7 5']];
      const lines = curves.map(([id, , color, dash]) => {
        let path = '', pen = 'M';
        for (let step = 0; step <= 240; step += 1) {
          const value = .01 * 3000 ** (step / 240);
          const threshold = hellinger(id, value);
          if (inX(value) && Number.isFinite(threshold) && threshold >= .1 && threshold <= 10 && inY(threshold)) { path += `${pen}${x(value).toFixed(1)},${y(threshold).toFixed(1)}`; pen = 'L'; } else pen = 'M';
        }
        return path ? `<path d="${path}" fill="none" stroke="${colors.series[color]}" stroke-width="2.2"${dash ? ` stroke-dasharray="${dash}"` : ''}/>` : '';
      }).join('');
      const column = (width - left - right) / 2;
      const legend = curves.map(([, name, color, dash], index) => {
        const lx = left + (narrow ? 0 : index % 2) * column, ly = base + 74 + (narrow ? index : Math.floor(index / 2)) * 24;
        return `<line x1="${lx}" y1="${ly}" x2="${lx + 26}" y2="${ly}" stroke="${colors.series[color]}" stroke-width="2.2"${dash ? ` stroke-dasharray="${dash}"` : ''}/>${text(name, `x="${lx + 33}" y="${ly + 5}"`)}`;
      }).join('');
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="${plotFont}" role="img" aria-label="Proton temperature anisotropy against parallel beta"><title>Proton temperature anisotropy against parallel beta</title><rect width="${width}" height="${height}" fill="${colors.surface}"/>${grid}<path d="${dots}" stroke="${colors.series[0]}" stroke-width="${points.length > 1500 ? 2.6 : 3.6}" stroke-linecap="round" stroke-opacity="${points.length > 1500 ? .35 : .55}"/>${lines}<path d="M${left},${top}V${base}H${width - right}V${top}Z" fill="none" stroke="${colors.frame}"/>${text(`${plotSymbol('parallel-proton-plasma-beta', 17)}`, `x="${(left + width - right) / 2}" y="${base + 45}" text-anchor="middle"`)}${text(plotSymbol('proton-temperature-anisotropy', 17), `x="14" y="${(top + base) / 2}" text-anchor="middle" transform="rotate(-90 14 ${(top + base) / 2})"`)}${legend}</svg>`;
    }
    function renderAnisotropy() {
      const has = page.result.rows.some(row => row.anisotropy > 0);
      field('AnisotropyCard').hidden = !has;
      if (has) field('Anisotropy').innerHTML = anisotropySvg(app.plotWidth('craftAnisotropy', 270, 760), plotColors[theme()]);
    }

    /* Magnetic power spectrum of the whole interval or of the marked windows. The fast field data are loaded only when asked for. */
    const fast = () => page.request && Data.sources[page.request.sourceId].fast;
    const spectrumRanges = () => { const marked = page.windows.filter(Boolean); return marked.length ? marked : [[page.request.start, page.request.end]]; };
    const spectrumName = index => page.windows.some(Boolean) ? `Window ${page.windows[0] ? index + 1 : 2}` : nameOf(page.request.sourceId);
    const spectrumColor = index => page.windows.some(Boolean) && !page.windows[0] ? 1 : index;
    function stopSpectrum() { page.spectrum.controller?.abort('cancelled'); page.spectrum.controller = null; field('SpectrumBusy').hidden = true; }
    function spectrumStatus(message, kind = '') { field('SpectrumStatus').textContent = message; field('SpectrumStatus').className = kind; field('SpectrumStatus').hidden = !message; }
    const keptFast = ([start, end]) => page.spectrum.rows.find(item => covers(item, page.request.sourceId, start, end));
    // The spectrum of one range, with the proton scales from the medians of the same range.
    function spectrumOf([start, end]) {
      const spectrum = Spectrum.traceSpectrum(keptFast([start, end]).rows.filter(row => row.time >= start && row.time < end));
      return { start, end, spectrum, points: Spectrum.smooth(spectrum) };
    }
    function spectrumMarks([start, end]) {
      const rows = windowRows([start, end]), median = key => Data.summarise(rows, key)?.median, V = median('V'), mach = median('machA');
      const passing = length => V > 0 && length > 0 && mach > 1 ? V / (2 * Math.PI * length) : null;
      // The gyrofrequency needs only the magnetic field, so it is marked also without usable plasma values.
      return { fci: median('fci') || Data.fieldGyrofrequency(keptFast([start, end]).rows.filter(row => row.time >= start && row.time < end)), di: passing(median('di')), rhoI: passing(median('rhoI')), mach };
    }
    function renderSpectrum() {
      const box = page.spectrum, item = fast();
      field('SpectrumCard').hidden = !item;
      if (!item) return;
      stopSpectrum();
      const ranges = spectrumRanges(), long = ranges.some(([start, end]) => end - start > item.maximumHours * hour), limit = Data.limitText(item);
      let problem = long ? `The spectrum can use at most ${limit} of these data. ${page.windows.some(Boolean) ? 'Choose shorter windows.' : 'Mark a window in the figure above, or start with the middle of the interval.'}` : '';
      const before = box.shown.map(({ start, end }) => `${start} ${end}`).join();
      box.shown = [];
      if (!problem && ranges.every(keptFast)) {
        try { box.shown = ranges.map(range => ({ ...spectrumOf(range), marks: spectrumMarks(range) })); } catch (error) { problem = error.message; }
      }
      if (before !== box.shown.map(({ start, end }) => `${start} ${end}`).join()) box.ranges = usualRanges();
      field('SpectrumDraw').hidden = Boolean(problem) || box.shown.length > 0;
      field('SpectrumMiddle').hidden = !(long && !page.windows.some(Boolean));
      field('SpectrumMiddle').textContent = `Use the middle ${limit}`;
      field('SpectrumResult').hidden = !box.shown.length;
      spectrumStatus(problem);
      if (box.shown.length) drawSpectrum();
    }
    async function loadSpectrum() {
      const box = page.spectrum, { sourceId } = page.request, ranges = spectrumRanges(), controller = new AbortController(), began = Date.now();
      stopSpectrum();
      box.controller = controller;
      field('SpectrumDraw').hidden = true;
      field('SpectrumBusy').hidden = false;
      let current = '';
      const tell = () => spectrumStatus(`${current}${Date.now() - began > 4000 ? ` ${Math.round((Date.now() - began) / 1000)} s` : ''}`);
      const timer = setInterval(tell, 1000), limit = setTimeout(() => controller.abort('timeout'), 180e3);
      let problem = '';
      try {
        for (const [index, [start, end]] of ranges.entries()) {
          if (keptFast([start, end])) continue;
          const rows = await Data.fetchFast(sourceId, start, end, { signal: controller.signal, onProgress: ({ step, share }) => { current = `${step === 'asking' ? 'Asking NASA CDAWeb for' : 'Loading'} the fast magnetic field${ranges.length > 1 ? ` (${index + 1} of ${ranges.length})` : ''}${share ? `, ${Math.round(share * 100)}%` : ''} …`; tell(); } });
          if (box.controller !== controller) return;
          // Only the last few pieces are kept: they are large.
          box.rows = [{ sourceId, start, end, rows, retrieved: new Date() }, ...box.rows].slice(0, 3);
        }
      } catch (error) {
        if (box.controller !== controller) return;
        problem = controller.signal.aborted ? controller.signal.reason === 'timeout' ? 'CDAWeb did not answer within three minutes. Try again later, or choose a shorter window.' : 'Stopped.' : error instanceof TypeError ? 'CDAWeb could not be reached. Check your internet connection and try again.' : error.message;
      } finally { clearInterval(timer); clearTimeout(limit); }
      renderSpectrum();
      renderReferences();
      if (problem) spectrumStatus(problem, problem === 'Stopped.' ? '' : 'error');
    }
    // First range: a part of the curve clearly below the proton scales. The second one is left to the user.
    function usualRanges() {
      const { shown } = page.spectrum, scales = shown.flatMap(({ marks }) => marks.di ? [marks.di, marks.rhoI] : [marks.fci]).filter(Boolean);
      if (!shown.length || !scales.length) return [null, null];
      const round = value => Number(value.toPrecision(2)), highest = Math.min(Math.min(...scales) / 2, ...shown.map(({ spectrum }) => spectrum.rate / 5));
      const lowest = Math.max(highest / 30, ...shown.map(({ points }) => points[0].frequency));
      return [highest / lowest > 3 ? [round(lowest), round(highest)] : null, null];
    }
    const slopeText = fit => fit ? `${fit.slope.toFixed(2).replace('-', '−')}\u00a0±\u00a0${Math.max(.01, fit.error).toFixed(2)}` : '';
    const rangeText = ([from, to]) => `${plain(from, 3)} to ${plain(to, 3)} Hz`;
    const spectrumFits = () => page.spectrum.shown.map(({ spectrum }) => page.spectrum.ranges.map(range => range && Spectrum.fitSlope(spectrum, ...range)));
    function drawSpectrum() {
      const box = page.spectrum, fits = spectrumFits();
      box.ranges.forEach((range, index) => { ['From', 'To'].forEach((name, side) => { field(`Slope${index + 1}${name}`).value = range ? Number(range[side].toPrecision(3)) : ''; }); field(`Slope${index + 1}Value`).textContent = range ? fits.map((all, position) => `${fits.length > 1 ? `${spectrumName(position)}: ` : ''}${slopeText(all[index]) || 'too few points'}`).join(', ') : ''; });
      const host = field('Spectrum');
      host.innerHTML = spectrumSvg(app.plotWidth('craftSpectrum', 270, 760), plotColors[theme()]);
      host.querySelector('title')?.remove();
      bindSpectrum(host.querySelector('svg'));
      field('SpectrumNotes').innerHTML = spectrumNotes().map(note => `<li>${note}</li>`).join('');
    }
    function spectrumNotes() {
      const { shown } = page.spectrum, several = shown.length > 1, notes = [];
      const symbol = id => symbolHtml(id), all = shown.map(({ marks }, index) => ({ ...marks, name: several ? `${spectrumName(index)}: ` : '' }));
      if (all.some(marks => marks.fci)) notes.push(`${symbol('ion-cyclotron-frequency')} marks the proton gyrofrequency${all.some(marks => marks.di) ? `. ${symbol('ion-inertial-length')} and ${symbol('ion-gyroradius')} mark the frequencies at which these lengths pass the spacecraft, <i>V</i>/(2π × length). This assumes that the flow carries the structures past faster than they change (Taylor’s hypothesis)` : ''}.`);
      if (all.some(marks => !marks.mach)) notes.push('Without usable plasma values the proton inertial length and gyroradius are not marked.');
      const flows = all.filter(marks => marks.mach > 1), slow = all.filter(marks => marks.mach <= 1);
      if (flows.length) notes.push(`The flow is faster than the Alfvén speed by a factor of ${flows.map(marks => `${plain(marks.mach, 2)}${several ? ` (${marks.name.replace(': ', '').replace('W', 'w')})` : ''}`).join(' and ')}. The closer this factor is to 1, the less certain the marks of the two lengths are.`);
      if (slow.length) notes.push(`${several && slow.length < all.length ? `In ${slow[0].name.replace(': ', '').replace('W', 'w')} the` : 'The'} flow is slower than the Alfvén speed, so Taylor’s hypothesis fails and the two lengths are not marked.`);
      notes.push('At the highest frequencies the curve can become flat because of the noise of the instrument. Do not measure a slope there.', 'The ± value describes only how well the straight line fits. The real uncertainty of a slope is larger.');
      if (fast().note) notes.push(escapeXml(fast().note));
      const lost = shown.map(({ spectrum }) => 1 - spectrum.usedShare), filled = Math.max(...shown.map(({ spectrum }) => spectrum.filledShare));
      if (Math.max(...lost) > .005) notes.push(`${several ? 'Up to ' : ''}${percentText(Math.max(...lost))} of ${several ? 'a window' : 'the interval'} is left out because of gaps in the data.`);
      if (filled > .0005) notes.push(`Short gaps are filled with straight lines: at most ${percentText(filled)} of the values.`);
      return notes;
    }
    const percentText = share => `${plain(share * 100, 2)}%`;
    function spectrumSvg(width, colors) {
      const { shown, ranges } = page.spectrum, fits = spectrumFits(), narrow = width < 640, left = narrow ? 52 : 66, right = narrow ? 12 : 20;
      const rowsOf = [['fci', byKey.fci], ['di', byKey.di], ['rhoI', byKey.rhoI]].filter(([key]) => shown.some(({ marks }) => marks[key]));
      const top = 30 + rowsOf.length * 21 + (rowsOf.length ? 6 : 0), base = top + (narrow ? 270 : 360);
      const text = (content, attributes) => `<text fill="${colors.text}" font-size="14" ${attributes}>${content}</text>`;
      const points = shown.map(item => item.points.map(point => [point.frequency, point.power]));
      const marks = rowsOf.flatMap(([key]) => shown.map(item => item.marks[key]).filter(Boolean)), every = points.flat();
      const range = [Math.min(...every.map(point => point[0]), ...marks) / 1.12, Math.max(...every.map(point => point[0]), ...marks) * 1.12];
      // The line of a fit stands a little above its curve.
      const above = 1.9, ends = fits.flatMap(all => all.flatMap((fit, position) => fit ? ranges[position].map(frequency => fit.at(frequency) * above) : []));
      const values = [...every.map(point => point[1]), ...ends].filter(value => value > 0), extent = [Math.min(...values) / 1.6, Math.max(...values) * 1.6];
      const x = app.axisTransform(...range, left, width - right, true), y = app.axisTransform(...extent, base, top, true);
      const grid = axisTicks({ minimum: range[0], maximum: range[1] }, true, narrow ? 4 : 7).map(tick => `<line x1="${x(tick).toFixed(1)}" y1="${top}" x2="${x(tick).toFixed(1)}" y2="${base}" stroke="${colors.grid}"/>${text(svgEscape(app.tickLabel(tick)), `x="${Math.min(width - 16, x(tick)).toFixed(1)}" y="${base + 20}" text-anchor="middle"`)}`).join('')
        + axisTicks({ minimum: extent[0], maximum: extent[1] }, true, narrow ? 5 : 7).map(tick => `<line x1="${left}" y1="${y(tick).toFixed(1)}" x2="${width - right}" y2="${y(tick).toFixed(1)}" stroke="${colors.grid}"/>${text(svgEscape(app.tickLabel(tick)), `x="${left - 7}" y="${(y(tick) + 4.5).toFixed(1)}" text-anchor="end"`)}`).join('');
      const decades = (low, high, steps) => { const all = []; for (let exponent = Math.floor(Math.log10(low)); exponent <= Math.log10(high); exponent += 1) steps.forEach(step => { const value = step * 10 ** exponent; if (value > low && value < high) all.push(value); }); return all; };
      const small = [...decades(...range, [1, 2, 3, 4, 5, 6, 7, 8, 9]).map(tick => `M${x(tick).toFixed(1)},${base}v-5M${x(tick).toFixed(1)},${top}v5`), ...decades(...extent, [1]).map(tick => `M${left},${y(tick).toFixed(1)}h5M${width - right},${y(tick).toFixed(1)}h-5`)].join('');
      // One row for every scale above the plot, so that marks close to each other can still be read.
      const strips = rowsOf.map(([key, item], row) => text(traceSymbol(item), `x="${left - 10}" y="${34 + row * 21}" text-anchor="end"`) + shown.map(({ marks: own }, index) => {
        if (!own[key]) return '';
        const place = x(own[key]).toFixed(1), color = colors.series[spectrumColor(index)];
        return `<line x1="${place}" y1="${29 + row * 21}" x2="${place}" y2="${base}" stroke="${color}" stroke-width="1.3" stroke-dasharray="1.5 4" stroke-linecap="round"/><circle cx="${place}" cy="${29 + row * 21}" r="4.2" fill="${color}"/>`;
      }).join('')).join('');
      const curves = points.map((curve, index) => `<path d="M${curve.filter(point => point[1] > 0).map(point => `${x(point[0]).toFixed(1)},${y(point[1]).toFixed(1)}`).join('L')}" fill="none" stroke="${colors.series[spectrumColor(index)]}" stroke-width="2" stroke-linejoin="round"/>`).join('');
      const lines = fits.flatMap((all, index) => all.map((fit, position) => fit ? `<path d="M${ranges[position].map(frequency => `${x(frequency).toFixed(1)},${y(fit.at(frequency) * above).toFixed(1)}`).join('L')}" stroke="${colors.text}" stroke-width="1.8" fill="none"/>` : '')).join('');
      const legend = [];
      shown.forEach((item, index) => {
        const time = narrow ? `${momentText(item.start)} to ${momentText(item.end)}` : intervalText(item.start, item.end), ly = () => base + 72 + legend.length * 22;
        legend.push(`<line x1="${left}" y1="${ly() - 5}" x2="${left + 26}" y2="${ly() - 5}" stroke="${colors.series[spectrumColor(index)]}" stroke-width="2.4"/>${text(svgEscape(`${spectrumName(index)}, ${time}`), `x="${left + 34}" y="${ly()}"`)}`);
        fits[index].forEach((fit, position) => { if (fit) legend.push(text(svgEscape(`slope ${slopeText(fit)}, ${rangeText(ranges[position])}`), `x="${left + 34}" y="${ly()}"`)); });
      });
      const height = base + 60 + legend.length * 22, title = `Magnetic power spectrum, ${Data.sources[page.request.sourceId].name}`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="${plotFont}" role="img" aria-label="${svgEscape(title)}" data-left="${left}" data-right="${width - right}" data-top="${top}" data-base="${base}" data-low="${range[0]}" data-high="${range[1]}"><title>${svgEscape(title)}</title><desc>${svgEscape(spectrumMethods())}</desc><rect width="${width}" height="${height}" fill="${colors.surface}"/>${grid}${strips}${curves}${lines}<path d="M${left},${top}V${base}H${width - right}V${top}Z${small}" fill="none" stroke="${colors.frame}"/>${text(`Power of the magnetic field (nT² Hz⁻¹)<tspan data-readout="" dx="12"></tspan>`, `x="4" y="14"`)}${text('Frequency measured at the spacecraft (Hz)', `x="${((left + width - right) / 2).toFixed(1)}" y="${base + 44}" text-anchor="middle"`)}${legend.join('')}</svg>`;
    }
    // Moving over the plot shows the value; dragging across it measures a slope there.
    function bindSpectrum(svg) {
      const make = (name, attributes) => { const element = document.createElementNS('http://www.w3.org/2000/svg', name); Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value)); svg.append(element); return element; };
      const edge = name => Number(svg.dataset[name]), readout = svg.querySelector('[data-readout]');
      const line = make('line', { y1: edge('top'), y2: edge('base'), class: 'plot-crosshair', visibility: 'hidden' }), band = make('rect', { y: edge('top'), height: edge('base') - edge('top'), class: 'craft-band', visibility: 'hidden' });
      const at = event => { const frame = svg.getBoundingClientRect(); return Math.min(edge('right'), Math.max(edge('left'), (event.clientX - frame.left) * svg.viewBox.baseVal.width / frame.width)); };
      const toFrequency = position => edge('low') * (edge('high') / edge('low')) ** ((position - edge('left')) / (edge('right') - edge('left')));
      let from = null;
      const hide = () => { line.setAttribute('visibility', 'hidden'); readout.textContent = ''; };
      const show = event => {
        const position = at(event), frequency = toFrequency(position);
        line.setAttribute('x1', position); line.setAttribute('x2', position); line.setAttribute('visibility', 'visible');
        if (svg.viewBox.baseVal.width > 600) readout.textContent = `${plain(frequency, 3)} Hz: ${page.spectrum.shown.map(({ points }) => { const last = points[points.length - 1]; if (frequency < points[0].frequency / 1.1 || frequency > last.frequency * 1.1) return '–'; return plain(points.reduce((best, point) => Math.abs(Math.log(point.frequency / frequency)) < Math.abs(Math.log(best.frequency / frequency)) ? point : best).power, 3); }).join(', ')}`;
        if (from !== null) { band.setAttribute('x', Math.min(from, position)); band.setAttribute('width', Math.abs(position - from)); band.setAttribute('visibility', 'visible'); }
      };
      svg.addEventListener('pointerdown', event => { if (event.button) return; from = at(event); svg.setPointerCapture?.(event.pointerId); show(event); });
      svg.addEventListener('mousedown', event => { if (event.button) return; event.preventDefault(); document.activeElement?.blur?.(); getSelection()?.removeAllRanges(); });
      svg.addEventListener('pointermove', show);
      svg.addEventListener('pointerleave', () => { if (from === null) hide(); });
      svg.addEventListener('pointercancel', () => { from = null; band.setAttribute('visibility', 'hidden'); hide(); });
      svg.addEventListener('pointerup', event => {
        const begin = from, finish = at(event);
        from = null;
        band.setAttribute('visibility', 'hidden');
        if (begin === null || Math.abs(finish - begin) < 8) return;
        const range = [begin, finish].sort((a, b) => a - b).map(position => Number(toFrequency(position).toPrecision(3))), [first, second] = page.spectrum.ranges;
        page.spectrum.ranges = first ? [first, range] : [range, second];
        slopeProblem('');
        drawSpectrum();
      });
    }
    function slopeProblem(text) { field('SlopeError').textContent = text; field('SlopeError').hidden = !text; }
    function readSlopes() {
      const next = [1, 2].map(index => {
        const [from, to] = ['From', 'To'].map(name => field(`Slope${index}${name}`).value.trim().replace(',', '.'));
        if (!from && !to) return null;
        return Number(from) > 0 && Number(to) > Number(from) && Number.isFinite(Number(to)) ? [Number(from), Number(to)] : undefined;
      });
      const wrong = next.indexOf(undefined);
      slopeProblem(wrong < 0 ? '' : `Range ${wrong + 1} needs two frequencies above zero, the lower one first.`);
      if (wrong < 0) { page.spectrum.ranges = next; drawSpectrum(); }
    }
    function spectrumMethods() {
      const { shown, ranges } = page.spectrum, item = fast(), fits = spectrumFits();
      const each = shown.map(({ start, end, spectrum }, index) => `${shown.length > 1 ? `${spectrumName(index)}, ` : ''}${intervalText(start, end)}: ${spectrum.segments} segments of ${durationText(spectrum.length / spectrum.rate * 1e3)}${fits[index].map((fit, position) => fit ? `, slope ${slopeText(fit)} between ${plain(ranges[position][0], 3)} and ${plain(ranges[position][1], 3)} Hz` : '').join('')}`).join('; ');
      const marks = shown.some(item => item.marks.di) ? ` The proton inertial length and gyroradius are placed at the frequency V/(2π × length), following Taylor (1938).` : '';
      return `The magnetic power spectrum is the sum of the spectra of the three field components (trace) of ${item.dataset}${item.doi ? ` (https://doi.org/${item.doi})` : ''}, ${plain(shown[0].spectrum.rate, 3)} values per second. It was calculated with the method of Welch (1967): segments that overlap by at least half, the mean and the straight trend of each removed, a Hann window, and the average over all segments. ${each}. ${fits.some(all => all.some(Boolean)) ? 'The slopes come from straight lines on logarithmic axes, fitted to the spectrum averaged in 20 steps per decade; the ± value describes only the scatter around the line.' : ''}${marks}`;
    }
    function spectrumCsv() {
      const { shown } = page.spectrum;
      return [...[spectrumMethods(), 'number_of_values: how many frequencies of the full spectrum are averaged in this row.', `Link: ${shareUrl()}`].map(line => `# ${line}`), `${shown.length > 1 ? 'window,' : ''}frequency_Hz,power_nT2_per_Hz,number_of_values`,
        ...shown.flatMap(({ points }, index) => points.map(point => `${shown.length > 1 ? `${spectrumName(index).slice(-1)},` : ''}${Number(point.frequency.toPrecision(6))},${Number(point.power.toPrecision(6))},${point.count}`))].join('\n') + '\n';
    }

    /* Taking results away */
    function summaryPhrase(rows, waves) {
      const wave = (key, label) => { const value = Data.summarise(waves, key); return value ? `${label} = ${plain(value.median, 2)} (${plain(value.low, 2)} to ${plain(value.high, 2)})` : ''; };
      const say = (key, label, unit, scale, digits = 3) => { const value = Data.summarise(rows, key); return value ? `${label} = ${[value.median, value.low, value.high].map(item => formatNumber(item * scale, digits)).join('|').replace(/^([^|]+)\|([^|]+)\|(.+)$/, '$1 ($2–$3)')}${unit ? ` ${unit}` : ''}` : ''; };
      return [say('B', 'B', 'nT', 1e9), say('n', 'n_p', 'cm⁻³', 1e-6), say('V', 'V', 'km s⁻¹', 1e-3), say('T', 'T_p', 'eV', 1), say('Te', 'T_e', 'eV', 1), say('betaI', 'β_p', '', 1), say('betaE', 'β_e', '', 1), say('vA', 'v_A', 'km s⁻¹', 1e-3), say('machA', 'M_A', '', 1), say('di', 'd_p', 'km', 1e-3), say('rhoI', 'ρ_p', 'km', 1e-3), wave('sigmaC', 'σ_c'), wave('sigmaR', 'σ_r')].filter(Boolean).join(', ');
    }
    // What is left without plasma values: the magnetic field, for OMNI also the SYM-H index.
    function fieldText(one, several) {
      const magnetic = page.result.field.some(row => row.B > 0), storm = page.result.field.some(row => Number.isFinite(row.symH));
      return magnetic && storm ? `the magnetic field and the SYM-H index ${several}` : `the ${storm ? 'SYM-H index' : 'magnetic field'} ${one}`;
    }
    function methodsText() {
      const isoDay = date => date.toISOString().slice(0, 10);
      const { sourceId, start, end, retrieved } = page.request, item = Data.sources[sourceId], { counts, quality, rows, waves, field: all } = page.result, { other } = page;
      const sets = entry => entry.requests.map(request => `${request.dataset}${request.doi ? ` (https://doi.org/${request.doi})` : ''}`).join(', ');
      const parts = page.windows.some(Boolean)
        ? page.windows.map((range, index) => range ? `Window ${index + 1}, ${intervalText(...range)} (${number(windowRows(range).length)} measurements): ${summaryPhrase(windowRows(range), wavesOf(sourceId, windowRows(range), all)) || 'no plasma data'}.` : '').filter(Boolean).join(' ')
        : `${summaryPhrase(rows, waves)}.`;
      const papers = Data.sources[sourceId].papers.map(key => { const paper = citation(key); return `${paper.text}, ${paper.where}`; }).join('; ');
      const rule = (entry, id) => { const used = entry.qualityChoices?.find(option => option.id === id); return used ? ` (${used.flags})` : ''; };
      const second = other ? ` ${Data.sources[other.id].name} data for ${intervalText(start - other.shift * 60e3, end - other.shift * 60e3)} (${sets(Data.sources[other.id])})${isoDay(other.retrieved) === isoDay(retrieved) ? '' : `, obtained on ${isoDay(other.retrieved)},`} were used for comparison${other.shift ? `, with their times moved ${Math.abs(other.shift)} minutes ${other.shift > 0 ? 'later' : 'earlier'}` : ''}: ${other.result.counts.used ? `${number(other.result.counts.used)} of ${number(other.result.counts.total)} measurements${rule(Data.sources[other.id], other.result.quality)}` : 'only the magnetic field'}. ${Data.sources[other.id].notes.map(note => `${nameOf(other.id)}: ${note}`).join(' ')}` : '';
      return `${item.name} data for ${intervalText(start, end)} were obtained from NASA CDAWeb on ${isoDay(retrieved)} (${sets(item)}) and analysed with Alfvenica ${meta.version} (https://doi.org/${meta.conceptDoi}). The instruments are described by ${papers}. ${counts.used ? `${number(counts.used)} of ${number(counts.total)} measurements were used${rule(item, quality)}. Medians, with the 10th and 90th percentiles in brackets: ${parts} The Alfvén speed includes protons only, and the gyroradius uses the thermal speed (k_B T/m_p)^(1/2)${rows.some(row => row.Tperp > 0) ? ' with the perpendicular temperature' : ''}.` : `Only ${fieldText('was', 'were')} used.`}${/σ_c/.test(parts) ? ' σ_c and σ_r are the normalized cross helicity and residual energy in windows of 30 minutes.' : ''} ${item.notes.filter(note => !(quality === 'strict' && note.startsWith('Flags'))).join(' ')}${second}${page.spectrum.shown.length ? ` ${spectrumMethods()}` : ''} We acknowledge ${[...new Set([item, ...(other ? [Data.sources[other.id]] : [])].flatMap(entry => entry.requests.map(request => request.investigator)).concat(page.spectrum.shown.length ? [item.fast.investigator] : []))].join('; ')} and NASA’s Space Physics Data Facility (https://doi.org/10.17616/R3P301) for the data.`;
    }
    // Every measurement with a magnetic field, as in the figure; the plasma values are there for those used in the medians.
    function csvText() {
      const marked = page.windows.map((range, index) => range && { name: `window_${index + 1}`, range }).filter(Boolean);
      const used = new Map(page.result.rows.map(row => [row.time, row])), all = page.result.field.map(row => ({ ...row, ...used.get(row.time) }));
      const columns = [['B', 'B_nT', 1e9], ['n', 'n_p_cm-3', 1e-6], ['V', 'V_km_s-1', 1e-3], ...['x', 'y', 'z'].flatMap((axis, index) => [[`B${axis}`, `B_${axisNames()[index]}_${Data.sources[page.request.sourceId].frame}_nT`, 1e9]]), ...['x', 'y', 'z'].map((axis, index) => [`V${axis}`, `V_${axisNames()[index]}_${Data.sources[page.request.sourceId].frame}_km_s-1`, 1e-3]), ['T', 'T_p_eV', 1], ['Tpar', 'T_p_parallel_eV', 1], ['Tperp', 'T_p_perpendicular_eV', 1], ['ne', 'n_e_cm-3', 1e-6], ['Te', 'T_e_eV', 1], ['TePerp', 'T_e_perpendicular_eV', 1], ['betaI', 'beta_p', 1], ['betaPar', 'beta_p_parallel', 1], ['betaE', 'beta_e', 1], ['betaTotal', 'beta_total', 1], ['vA', 'v_A_km_s-1', 1e-3], ['machA', 'M_A', 1], ['di', 'd_p_km', 1e-3], ['rhoI', 'rho_p_km', 1e-3], ['de', 'd_e_km', 1e-3], ['rhoE', 'rho_e_km', 1e-3], ['fci', 'f_cp_Hz', 1], ['distance', 'distance_from_Sun_km', 1e-3], ['symH', 'SYM_H_nT', 1]]
        .filter(([key]) => all.some(row => Number.isFinite(row[key])));
      const comments = [methodsText(), ...(page.other ? [`This file holds the ${Data.sources[page.request.sourceId].name} data only.`] : []), `${marked.length ? 'used = 1: the plasma values of this measurement passed the checks. window_1 and window_2: 1 when the measurement lies in this window. The medians of a window use its measurements with used = 1.' : 'used = 1: this measurement is used in the medians.'} used = 0: only ${fieldText('is', 'are')} given.`, `Link: ${shareUrl()}`].map(line => `# ${line.replace(/\s+/g, ' ')}`);
      const rows = all.map(row => [new Date(row.time).toISOString(), ...columns.map(([key, , scale]) => Number.isFinite(row[key]) ? Number((row[key] * scale).toPrecision(7)) : ''), used.has(row.time) ? 1 : 0, ...marked.map(({ range }) => row.time >= range[0] && row.time < range[1] ? 1 : 0)].join(','));
      return [...comments, ['time_UTC', ...columns.map(column => column[1]), 'used', ...marked.map(item => item.name)].join(','), ...rows].join('\n') + '\n';
    }
    // Real size and a font that every computer has.
    const forPrint = svg => svg.replace(/viewBox="0 0 ([\d.]+) ([\d.]+)" font-family="[^"]*"/, (all, width, height) => `width="${(width * printScale).toFixed(1)}mm" height="${(height * printScale).toFixed(1)}mm" viewBox="0 0 ${width} ${height}" font-family="Arial,Helvetica,sans-serif"`);
    const fileStem = () => `alfvenica-${page.request.sourceId}-${Data.timeText(page.request.start).replace(/[-: ]/g, '')}`;
    function useMedians(index, scales = false) {
      const rows = windowRows(page.windows[index] || null);
      const median = key => Data.summarise(rows, key)?.median;
      const values = [['magnetic-field-magnitude', 'B'], ['ion-number-density', 'n'], ['bulk-flow-speed', 'V'], ['ion-temperature', 'T'], ['electron-temperature', 'Te'], ['electron-number-density', 'ne']]
        .map(([id, key]) => [id, Number(Number(median(key)).toPrecision(4))]).filter(([, value]) => value > 0);
      const { sourceId, start, end } = page.request;
      useInCalculators([...values, ['ion-charge-state', 1], ['ion-to-proton-mass-ratio', 1]], !values.some(([id]) => id === 'electron-temperature'), scales && `${Data.sources[sourceId].name}, ${intervalText(...(page.windows[index] || [start, end]))}`);
    }

    // A copy opened from a file has no address that others can use.
    const shareUrl = () => `${location.protocol === 'file:' ? 'https://alfvenica.org/' : location.origin + location.pathname}?view=data&${new URLSearchParams(urlParameters()).toString().replaceAll('%3A', ':')}`;
    function urlParameters() {
      if (!page.request) return {};
      const compact = time => Data.timeText(time).replace(' ', 'T');
      const parameters = { sc: page.request.sourceId, from: compact(page.request.start), to: compact(page.request.end) };
      if (page.result?.quality && page.result.quality !== Data.sources[page.request.sourceId].qualityChoices[0].id) parameters.rows = page.result.quality;
      const shownPanels = panels.map(panel => panel.id).filter(id => visible.has(id));
      if (shownPanels.join() !== usual.join()) parameters.show = shownPanels.join('_');
      page.windows.forEach((range, index) => { if (range) parameters[`w${index + 1}`] = range.map(compact).join('_'); });
      if (page.other) Object.assign(parameters, { with: page.other.id }, page.other.shift ? { shift: page.other.shift } : {});
      return parameters;
    }
    function openFromUrl(search) {
      const query = new URLSearchParams(search);
      if (!Object.hasOwn(Data.sources, query.get('sc') || '')) return;
      const current = urlParameters();
      const windows = ['w1', 'w2'].flatMap(key => (query.get(key) || '_').split('_').slice(0, 2));
      if (page.controller) { page.controller.abort('replaced'); page.controller = null; busy(false); status(''); }
      field('Source').value = query.get('sc');
      field('From').value = (query.get('from') || '').replace('T', ' ');
      field('To').value = (query.get('to') || '').replace('T', ' ');
      renderSourceLine(query.get('rows') || '');
      showPanels((query.get('show') || '').split('_').filter(id => panels.some(panel => panel.id === id)));
      showWay(exampleOf({ sourceId: query.get('sc'), start: Data.parseTime(field('From').value), end: Data.parseTime(field('To').value) }) ? 'events' : 'interval');
      page.earlier = [];
      const shift = Number(query.get('shift'));
      setOther(Object.hasOwn(Data.sources, query.get('with') || '') ? query.get('with') : '', Number.isFinite(shift) ? shift : 0);
      if (page.request && ['sc', 'from', 'to', 'with', 'shift'].every(key => String(current[key] ?? '') === (query.get(key) || ''))) {
        page.windows = windowPairs(windows).map(pair => pair || null);
        analyse();
        app.updateUrl();
      } else load(windows);
    }

    // The form stays in view beside the results. When it is taller than the window, its lower end stays in view.
    function placeForm() { field('Choice').style.setProperty('--craft-top', `${Math.min(84, window.innerHeight - field('Choice').offsetHeight - 16)}px`); }

    // The form can be used from far down the page; the new results begin at the top.
    function toResults() {
      field('Jump').hidden = true;
      if (window.innerWidth < 1180) field('Choice').nextElementSibling.scrollIntoView({ behavior: 'smooth' });
      else if (field('Results').getBoundingClientRect().top < 0) window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function bind() {
      renderForm();
      new ResizeObserver(placeForm).observe(field('Choice'));
      window.addEventListener('resize', placeForm);
      renderOthers('');
      field('Example').addEventListener('click', event => { const button = event.target.closest('[data-event]'); if (button) { toResults(); chooseExample(button.dataset.event); } });
      [['Own', 'interval'], ['Known', 'events']].forEach(([name, way]) => field(name).addEventListener('click', () => { showWay(way); app.keepWay(way); }));
      [['Quantities', 'PanelBox'], ['Second', 'SecondBox']].forEach(([name, box], index, all) => field(name).addEventListener('click', () => {
        const open = field(box).hidden;
        all.forEach(([otherName, otherBox]) => { field(otherBox).hidden = !(open && otherBox === box); field(otherName).setAttribute('aria-expanded', String(open && otherBox === box)); });
      }));
      field('Again').addEventListener('click', event => { event.preventDefault(); field('Choice').scrollIntoView({ behavior: 'smooth' }); });
      field('Source').addEventListener('change', () => { markEvent(''); renderSourceLine(''); setOther('', 0); });
      ['From', 'To'].forEach(name => {
        field(name).addEventListener('input', () => { markEvent(''); renderLength(); });
        field(name).addEventListener('change', tidyTimes);
      });
      field('Form').addEventListener('submit', event => { event.preventDefault(); page.earlier = []; toResults(); load(); });
      field('JumpLink').addEventListener('click', event => { event.preventDefault(); field('Results').scrollIntoView({ behavior: 'smooth' }); });
      field('Cancel').addEventListener('click', () => page.controller?.abort('cancelled'));
      field('Quality').addEventListener('change', () => { renderQualityLine(); if (page.request && page.request.sourceId === field('Source').value) { analyse(); app.updateUrl(); } });
      field('Earlier').addEventListener('click', () => neighbour(-1));
      field('Later').addEventListener('click', () => neighbour(1));
      field('Zoom1').addEventListener('click', () => zoom(0));
      field('Zoom2').addEventListener('click', () => zoom(1));
      field('Back').addEventListener('click', back);
      field('Panels').addEventListener('change', event => { visible[event.target.checked ? 'add' : 'delete'](event.target.value); renderFigure(); app.updateUrl(); });
      field('Other').addEventListener('change', () => { field('Shift').value = '0'; renderOthers(); otherStatus(''); });
      field('Shift').addEventListener('input', renderOtherButton);
      field('OtherLoad').addEventListener('click', () => { const windows = page.windows.flatMap(range => range ? range.map(Data.timeText) : ['', '']); if (!field('Other').value) field('Shift').value = '0'; go(page.request.start, page.request.end, windows, false); });
      ['W1From', 'W1To', 'W2From', 'W2To'].forEach(name => field(name).addEventListener('change', readWindows));
      field('Clear').addEventListener('click', () => setWindows([null, null]));
      field('Sides').addEventListener('click', markSides);
      const first = () => page.windows[0] ? 0 : page.windows[1] ? 1 : 0;
      field('Use').addEventListener('click', () => useMedians(first()));
      field('Use2').addEventListener('click', () => useMedians(1));
      field('Scales').addEventListener('click', () => useMedians(first(), true));
      field('Link').addEventListener('click', () => copyText(shareUrl(), 'Link copied'));
      field('Csv').addEventListener('click', () => downloadTextFile(`${fileStem()}.csv`, csvText(), 'text/csv;charset=utf-8'));
      field('Svg').addEventListener('click', () => downloadTextFile(`${fileStem()}.svg`, forPrint(figureSvg(1040, plotColors.light, true)), 'image/svg+xml;charset=utf-8'));
      field('Methods').addEventListener('click', () => copyText(methodsText(), 'Methods text copied'));
      field('Bibtex').addEventListener('click', () => downloadTextFile(`${fileStem()}-references.bib`, bibtex(referenceKeys()), 'text/plain;charset=utf-8'));
      field('SpectrumDraw').addEventListener('click', loadSpectrum);
      field('SpectrumStop').addEventListener('click', () => page.spectrum.controller?.abort('cancelled'));
      field('SpectrumMiddle').addEventListener('click', () => {
        const { start, end } = page.request, half = fast().maximumHours * hour / 2, middle = Math.round((start + end) / 2 / minute) * minute;
        setWindows([[middle - half, middle + half], null]);
        loadSpectrum();
      });
      ['Slope1From', 'Slope1To', 'Slope2From', 'Slope2To'].forEach(name => field(name).addEventListener('change', readSlopes));
      field('SpectrumSvg').addEventListener('click', () => downloadTextFile(`${fileStem()}-spectrum.svg`, forPrint(spectrumSvg(760, plotColors.light)), 'image/svg+xml;charset=utf-8'));
      field('SpectrumCsv').addEventListener('click', () => downloadTextFile(`${fileStem()}-spectrum.csv`, spectrumCsv(), 'text/csv;charset=utf-8'));
      field('AnisotropySvg').addEventListener('click', () => downloadTextFile(`${fileStem()}-anisotropy.svg`, forPrint(anisotropySvg(760, plotColors.light)), 'image/svg+xml;charset=utf-8'));
    }

    function render() {
      if (page.result && !field('Results').hidden) renderResults();
      else if (!page.request && !page.controller && !field('Status').textContent && !Object.hasOwn(Data.sources, new URLSearchParams(location.search).get('sc') || '')) showFirst();
    }
    return Object.freeze({ bind, render, openFromUrl, urlParameters, methodsText, csvText });
  }

  return Object.freeze({ create, quantities, examples, references, citation, bibtex });
}));
