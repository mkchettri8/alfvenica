/* The Spacecraft page: choose an interval, look at the data, compare windows and take the results away. */
(function initSpacecraftPage(root, factory) {
  root.AlfvenicaSpacecraftPage = factory(root.AlfvenicaSpacecraft);
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildSpacecraftPage(Data) {
  'use strict';

  // [key, symbol, quantity, name, short name for the figure]
  const quantities = [
    ['B', 'magnetic-field-magnitude', 'magneticField', 'Magnetic field strength'],
    ['n', 'ion-number-density', 'density', 'Proton density'],
    ['V', 'bulk-flow-speed', 'speed', 'Flow speed'],
    ['T', 'ion-temperature', 'temperature', 'Proton temperature'],
    ['Te', 'electron-temperature', 'temperature', 'Electron temperature'],
    ['anisotropy', 'proton-temperature-anisotropy', 'dimensionless', 'Temperature anisotropy'],
    ['betaI', 'ion-plasma-beta', 'dimensionless', 'Proton beta'],
    ['betaE', 'electron-plasma-beta', 'dimensionless', 'Electron beta'],
    ['betaTotal', 'total-electron-ion-plasma-beta', 'dimensionless', 'Total beta'],
    ['vA', 'alfven-speed', 'speed', 'Alfvén speed'],
    ['machA', 'alfven-mach-number', 'dimensionless', 'Alfvén Mach number'],
    ['di', 'ion-inertial-length', 'length', 'Proton inertial length'],
    ['rhoI', 'ion-gyroradius', 'length', 'Proton gyroradius'],
    ['de', 'electron-inertial-length', 'length', 'Electron inertial length'],
    ['rhoE', 'electron-gyroradius', 'length', 'Electron gyroradius'],
    ['fci', 'ion-cyclotron-frequency', 'frequency', 'Proton gyrofrequency'],
  ].map(([key, id, quantity, name]) => ({ key, id, quantity, name }));
  const byKey = Object.fromEntries(quantities.map(item => [item.key, item]));
  const panels = [['B'], ['n'], ['V'], ['T', 'Te'], ['betaI'], ['machA'], ['di', 'rhoI']];

  const examples = [
    { id: 'shock', source: 'wind', from: '2012-01-21 01:00', to: '2012-01-21 07:00', windows: ['2012-01-21 03:00', '2012-01-21 03:55', '2012-01-21 04:10', '2012-01-21 05:05'], label: 'Interplanetary shock, Wind, 21 January 2012', paper: ['the CfA shock database', 'https://lweb.cfa.harvard.edu/shocks/wi_data/00510/wi_00510.html'] },
    { id: 'corona', source: 'psp', from: '2021-04-28 09:33', to: '2021-04-28 14:42', label: 'Sub-Alfvénic wind, Parker Solar Probe, 28 April 2021', paper: ['Kasper et al. (2021)', 'https://doi.org/10.1103/PhysRevLett.127.255101'] },
    { id: 'slow', source: 'solo', from: '2022-09-30 12:00', to: '2022-10-01 00:00', label: 'Alfvénic slow wind, Solar Orbiter, 30 September 2022', paper: ['D’Amicis et al. (2025), interval AS3', 'https://arxiv.org/abs/2512.20098'] },
    { id: 'sheath', source: 'mms', from: '2015-12-28 01:48', to: '2015-12-28 01:52:30', label: 'Magnetosheath turbulence, MMS 1, 28 December 2015', paper: ['Chettri et al. (2026)', 'https://arxiv.org/abs/2605.25199'] },
  ];

  function create(app) {
    const { $, escapeXml, toDisplay, unitLabel, formatNumber, symbolHtml, plotSymbol, plotColors, plotFont, copyText, downloadTextFile, showToast, useInCalculators, theme, meta, hellinger, inline } = app;
    const svgEscape = escapeXml;
    const page = { tables: null, request: null, result: null, windows: [null, null], controller: null, timer: null };

    const field = name => $(`craft${name}`);
    const source = () => Data.sources[field('Source').value];
    const unitText = quantity => { const unit = unitLabel(quantity); return unit && unit !== 'dimensionless' ? unit : ''; };
    const shown = (item, value, digits = 3) => formatNumber(toDisplay(item.quantity, value), digits);
    const number = value => value.toLocaleString('en-GB');
    const available = () => quantities.filter(item => page.result.rows.some(row => Number.isFinite(row[item.key])));

    /* Form */
    function renderForm() {
      field('Source').innerHTML = Object.entries(Data.sources).map(([id, item]) => `<option value="${id}">${escapeXml(item.name)}</option>`).join('');
      field('Example').innerHTML = '<option value="">Choose …</option>' + examples.map(item => `<option value="${item.id}">${escapeXml(item.label)}</option>`).join('');
      field('Quality').innerHTML = Data.sources.wind.qualityChoices.map(choice => `<option value="${choice.id}">${escapeXml(choice.label)}</option>`).join('');
      renderSourceLine();
    }
    function renderSourceLine() {
      const item = source();
      field('QualityWrap').hidden = !item.qualityChoices;
      const limit = item.maximumHours >= 48 ? `${item.maximumHours / 24} days` : `${item.maximumHours} hours`;
      const example = examples.find(entry => entry.id === field('Example').value);
      field('SourceLine').innerHTML = `${escapeXml(item.region)}. Data from ${item.first}${item.last ? ` to ${item.last}` : ''}; at most ${limit} at a time.${example?.paper ? ` This interval is described in <a href="${example.paper[1]}">${escapeXml(example.paper[0])}</a>.` : ''}`;
    }
    function chooseExample() {
      const example = examples.find(item => item.id === field('Example').value);
      if (!example) return;
      field('Source').value = example.source;
      field('From').value = example.from;
      field('To').value = example.to;
      renderSourceLine();
      load(example.windows);
    }
    function status(message, kind = '') {
      field('Status').textContent = message;
      field('Status').classList.toggle('calculation-error', kind === 'error');
    }
    function busy(on) {
      field('Load').disabled = on;
      field('Cancel').hidden = !on;
      if (!on) { clearInterval(page.timer); page.timer = null; }
    }

    async function load(windowTexts = null) {
      const sourceId = field('Source').value, item = Data.sources[sourceId];
      const start = Data.parseTime(field('From').value), end = Data.parseTime(field('To').value);
      const problem = Data.checkInterval(item, start, end);
      if (problem) { status(problem, 'error'); return; }
      page.controller?.abort();
      const controller = new AbortController();
      page.controller = controller;
      // Nothing of the earlier interval stays, also when the new request fails.
      Object.assign(page, { tables: null, request: null, result: null, windows: [null, null] });
      field('Results').hidden = true;
      clearInterval(page.timer);
      busy(true);
      let current = 'Asking NASA CDAWeb …';
      const began = Date.now();
      const tell = () => status(`${current}${Date.now() - began > 4000 ? ` ${Math.round((Date.now() - began) / 1000)} s. This can take up to a minute.` : ''}`);
      tell();
      page.timer = setInterval(tell, 1000);
      const limit = setTimeout(() => controller.abort('timeout'), 180e3);
      try {
        const tables = await Data.fetchTables(sourceId, start, end, {
          signal: controller.signal,
          onProgress: ({ index, count, request, step }) => {
            current = `${step === 'asking' ? 'Asking NASA CDAWeb for' : 'Loading'} ${request.instrument} data${count > 1 ? ` (${index} of ${count})` : ''} …`;
            tell();
          },
        });
        if (page.controller !== controller) return;
        Object.assign(page, { tables, request: { sourceId, start, end, retrieved: new Date() }, windows: [null, null] });
        if (Array.isArray(windowTexts)) page.windows = windowPairs(windowTexts).map(pair => pair || null);
        busy(false);
        analyse();
        app.updateUrl();
      } catch (error) {
        if (page.controller !== controller) return;
        busy(false);
        if (controller.signal.aborted) status(controller.signal.reason === 'timeout' ? 'CDAWeb did not answer within three minutes. Try again later, or choose a shorter interval.' : 'Stopped.', controller.signal.reason === 'timeout' ? 'error' : '');
        else status(error instanceof TypeError ? 'CDAWeb could not be reached. Check your internet connection and try again.' : error.message, 'error');
      } finally { clearTimeout(limit); }
    }

    function analyse() {
      const { sourceId, start, end } = page.request;
      page.result = Data.analyse(sourceId, page.tables, { start, end, quality: field('Quality').value });
      const item = Data.sources[sourceId], { counts } = page.result;
      if (!counts.used) {
        field('Results').hidden = true;
        const reason = counts.missing > counts.flagged ? 'density, speed, temperature or magnetic field is missing' : counts.flagged ? item.rejects : 'there is no magnetic field at the same time';
        status(`None of the ${number(counts.total)} measurements can be used: ${reason}.${sourceId === 'ace' ? ' ACE often has no proton density; Wind or OMNI may have it.' : ''}${sourceId === 'mms' ? ' These flags are usually set in the solar wind, where the ion data of MMS are not reliable.' : ''}${item.qualityChoices && page.result.quality === item.qualityChoices[0].id && counts.flagged ? ` You can choose “${item.qualityChoices[1].label}” above.` : ''}`, 'error');
        return;
      }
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
    const durationText = time => time < 120e3 ? `${Math.round(time / 1e3)} seconds` : time < 7200e3 ? `${Math.round(time / 60e3)} minutes` : `${Number((time / 3600e3).toPrecision(2))} hours`;
    const intervalText = (start, end) => `${Data.timeText(start)} to ${Data.timeText(end)} UTC`;
    function renderResults() {
      const { sourceId, start, end } = page.request, item = Data.sources[sourceId], { counts } = page.result;
      field('Title').textContent = item.name;
      field('Interval').textContent = intervalText(start, end);
      field('Counts').textContent = countText(counts, item);
      const share = counts.used / counts.total, gap = Data.longestGap(page.result.rows, start, end);
      const reasons = [];
      if (share < .5) reasons.push(`Only ${Math.max(1, Math.round(share * 100))}% of the measurements are used.`);
      if (gap > .1 * (end - start)) reasons.push(`There are no usable data for ${durationText(gap)} at a stretch.`);
      field('Warning').hidden = !reasons.length;
      field('Warning').textContent = reasons.length ? `${reasons.join(' ')} The medians may not represent the whole interval.` : '';
      field('Notes').innerHTML = [...item.notes, 'Protons stand for all ions here, so the index i means protons. Every value is calculated for each measurement first; the median is taken afterwards. The Alfvén speed counts protons only: alpha particles at 4% of the proton number would lower it by about 7%.']
        .map(note => `<li>${escapeXml(note)}</li>`).join('');
      field('Datasets').innerHTML = item.requests.map(request => `<li>${escapeXml(request.dataset)}, ${escapeXml(request.instrument)}, ${escapeXml(request.investigator)}${request.doi ? `, <a href="https://doi.org/${request.doi}">doi:${request.doi}</a>` : ''}</li>`).join('');
      renderFigure();
      renderWindows();
      renderTable();
      renderAnisotropy();
    }

    function windowRows(range) { return range ? page.result.rows.filter(row => row.time >= range[0] && row.time < range[1]) : page.result.rows; }
    function renderTable() {
      const chosen = page.windows.filter(Boolean);
      const columns = chosen.length ? page.windows.map((range, index) => range && { title: `Window ${index + 1}`, rows: windowRows(range), range }).filter(Boolean) : [{ title: 'Median', rows: page.result.rows, range: [page.request.start, page.request.end] }];
      const both = columns.length === 2;
      field('TableNote').textContent = chosen.length ? 'Medians in each window, with the 10th and 90th percentiles below.' : 'Medians of the whole interval, with the 10th and 90th percentiles.';
      const head = `<tr><th>Quantity</th>${columns.map(column => `<th>${column.title}</th>`).join('')}${both ? '<th>Ratio 2 : 1</th>' : ''}</tr>`;
      const body = available().map(item => {
        const stats = columns.map(column => Data.summarise(column.rows, item.key));
        const unit = unitText(item.quantity);
        const cells = stats.map(value => `<td>${value ? `<strong>${shown(item, value.median)}</strong><span class="craft-range">${shown(item, value.low)}–<wbr>${shown(item, value.high)}</span>` : 'no data'}</td>`).join('');
        return `<tr><td><span class="craft-name">${escapeXml(item.name)}</span> <span class="nowrap">${symbolHtml(item.id)}${unit ? ` (${unit})` : ''}</span></td>${cells}${both ? `<td>${stats[0] && stats[1] ? formatNumber(stats[1].median / stats[0].median, 3) : ''}</td>` : ''}</tr>`;
      }).join('');
      const used = `<tr><td>Measurements used</td>${columns.map(column => `<td>${number(column.rows.length)}</td>`).join('')}${both ? '<td></td>' : ''}</tr><tr><td>Longest time without data</td>${columns.map(column => `<td>${durationText(Data.longestGap(column.rows, ...column.range))}</td>`).join('')}${both ? '<td></td>' : ''}</tr>`;
      field('Table').innerHTML = `<table class="craft-table"><thead>${head}</thead><tbody>${body}${used}</tbody></table>`;
      const few = columns.filter(column => column.rows.length < 10);
      field('TableWarning').hidden = !few.length;
      field('TableWarning').textContent = few.map(column => `${column.title === 'Median' ? 'This interval' : column.title} has only ${column.rows.length} usable measurement${column.rows.length === 1 ? '' : 's'}.`).join(' ') + (few.length ? ' Medians of so few points are uncertain.' : '');
      field('Use').disabled = !columns[0].rows.length;
      field('Use2').disabled = both && !columns[1].rows.length;
      field('Use').textContent = chosen.length ? `Use ${columns[0].title.toLowerCase()} in the calculators` : 'Use these medians in the calculators';
      field('Use2').hidden = !both;
    }

    function renderWindows() {
      page.windows.forEach((range, index) => {
        field(`W${index + 1}From`).value = range ? Data.timeText(range[0]) : '';
        field(`W${index + 1}To`).value = range ? Data.timeText(range[1]) : '';
      });
      if (page.windows.some(Boolean)) field('Compare').open = true;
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
      renderFigure(); renderWindows(); renderTable();
      app.updateUrl();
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

    function spacing(rows) {
      const steps = rows.slice(1).map((row, index) => row.time - rows[index].time).sort((a, b) => a - b);
      return steps.length ? steps[steps.length >> 1] : 60e3;
    }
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

    function figureSvg(width, colors) {
      const { rows } = page.result, { start, end, sourceId } = page.request;
      const narrow = width < 640, left = narrow ? 52 : 66, right = narrow ? 10 : 18, plotHeight = narrow ? 82 : 92, gap = 38, top = page.windows.some(Boolean) ? 58 : 36;
      const used = panels.map(keys => keys.filter(key => rows.some(row => Number.isFinite(row[key])))).filter(keys => keys.length);
      const height = top + used.length * (plotHeight + gap) - gap + 52;
      const x = time => left + (time - start) / (end - start) * (width - left - right);
      const { ticks, step } = timeTicks(start, end, narrow ? 4 : 8);
      const text = (content, attributes) => `<text fill="${colors.text}" font-size="14" ${attributes}>${content}</text>`;
      const allRows = page.tables[0].length > 1 ? page.tables[page.tables.length > 1 && Data.sources[sourceId].join?.averagePlasma ? 1 : 0] : rows;
      const joinGap = 3.4 * spacing(allRows);
      const bottom = top + used.length * (plotHeight + gap) - gap;
      const shades = page.windows.map((range, index) => range ? `<rect x="${x(Math.max(range[0], start)).toFixed(1)}" y="${top - 28}" width="${Math.max(1, x(Math.min(range[1], end)) - x(Math.max(range[0], start))).toFixed(1)}" height="${bottom - top + 28}" fill="${colors.series[index]}" fill-opacity="0.13"/>${text(String(index + 1), `x="${((x(Math.max(range[0], start)) + x(Math.min(range[1], end))) / 2).toFixed(1)}" y="${top - 34}" text-anchor="middle" font-weight="600"`)}` : '').join('');
      const drawn = used.map((keys, index) => {
        const y0 = top + index * (plotHeight + gap), base = y0 + plotHeight;
        const quantity = byKey[keys[0]].quantity;
        const values = keys.flatMap(key => rows.map(row => toDisplay(quantity, row[key])).filter(Number.isFinite));
        let minimum = Infinity, maximum = -Infinity;
        for (const value of values) { if (value < minimum) minimum = value; if (value > maximum) maximum = value; }
        const log = minimum > 0 && maximum / minimum > 25;
        const range = app.rangeWithPadding([minimum, maximum], log);
        if (!log && range.minimum < 0) range.minimum = 0;
        const y = app.axisTransform(range.minimum, range.maximum, base, y0, log);
        const yTicks = axisTicks(range, log);
        const grid = yTicks.map(tick => `<line x1="${left}" y1="${y(tick).toFixed(1)}" x2="${width - right}" y2="${y(tick).toFixed(1)}" stroke="${colors.grid}"/>${text(svgEscape(app.tickLabel(tick)), `x="${left - 7}" y="${(y(tick) + 4.5).toFixed(1)}" text-anchor="end"`)}`).join('');
        const vertical = ticks.map(tick => `<line x1="${x(tick).toFixed(1)}" y1="${y0}" x2="${x(tick).toFixed(1)}" y2="${base}" stroke="${colors.grid}"/>`).join('');
        const lines = keys.map((key, series) => {
          const { path, dots } = tracePath(rows, key, quantity, x, y, joinGap);
          const color = colors.series[keys.length > 1 ? series : 0];
          return `${path ? `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/>` : ''}${dots ? `<path d="${dots}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>` : ''}`;
        }).join('');
        const unit = unitText(quantity);
        let offset = left;
        const names = keys.map((key, series) => {
          const label = narrow && keys.length > 1 ? '' : byKey[key].name;
          const mark = keys.length > 1 ? `<line x1="${offset}" y1="${y0 - 14}" x2="${offset + 18}" y2="${y0 - 14}" stroke="${colors.series[series]}" stroke-width="2.4"/>` : '';
          const from = offset + (keys.length > 1 ? 24 : 0);
          const part = `${mark}${text(`${plotSymbol(byKey[key].id, 16)}${label ? `<tspan dx="7">${svgEscape(label)}</tspan>` : ''}${series === keys.length - 1 && unit ? `<tspan dx="5">(${svgEscape(unit)})</tspan>` : ''}`, `x="${from}" y="${y0 - 9}"`)}`;
          offset = from + (label ? label.length * 7.4 + 44 : 46);
          return part;
        }).join('');
        return `<g data-panel="${index}">${vertical}${grid}<path d="M${left},${y0}V${base}H${width - right}" fill="none" stroke="${colors.axis}"/>${lines}${names}<text data-reading="${keys.join(' ')}" fill="${colors.text}" font-size="14" font-weight="600" x="${width - right}" y="${y0 - 9}" text-anchor="end"></text></g>`;
      }).join('');
      const labels = ticks.map((tick, index) => {
        const label = tickText(tick, step), half = label.length * 4;
        return text(label, `x="${Math.min(width - 2 - half, Math.max(half + 2, x(tick))).toFixed(1)}" y="${bottom + 20}" text-anchor="middle"`);
      }).join('');
      const caption = step >= day ? 'Time (UTC)' : `Time on ${dateText(start)}${dateText(end - 1) !== dateText(start) ? ` to ${dateText(end - 1)}` : ''} (UTC)`;
      const title = `${Data.sources[sourceId].name}, ${intervalText(start, end)}`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="${plotFont}" role="img" aria-label="${svgEscape(title)}" data-left="${left}" data-right="${width - right}" data-top="${top - 6}" data-base="${bottom}"><title>${svgEscape(title)}</title><desc>${svgEscape(methodsText())}</desc><rect width="${width}" height="${height}" fill="${colors.surface}"/>${shades}${drawn}${labels}${text(svgEscape(caption), `x="${(left + width - right) / 2}" y="${bottom + 43}" text-anchor="middle"`)}</svg>`;
    }

    function renderFigure() {
      const host = field('Figure');
      host.innerHTML = figureSvg(app.plotWidth('craftFigure', 270, 1000), plotColors[theme()]);
      bindFigure(host.querySelector('svg'));
    }

    function bindFigure(svg) {
      const make = (name, attributes) => { const element = document.createElementNS('http://www.w3.org/2000/svg', name); Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value)); svg.append(element); return element; };
      const edge = name => Number(svg.dataset[name]);
      const { start, end } = page.request, { rows } = page.result;
      const line = make('line', { y1: edge('top'), y2: edge('base'), class: 'plot-crosshair', visibility: 'hidden' });
      const band = make('rect', { y: edge('top'), height: edge('base') - edge('top'), class: 'craft-band', visibility: 'hidden' });
      const at = event => { const frame = svg.getBoundingClientRect(); return (event.clientX - frame.left) * svg.viewBox.baseVal.width / frame.width; };
      const inside = position => Math.min(edge('right'), Math.max(edge('left'), position));
      const toTime = position => start + (inside(position) - edge('left')) / (edge('right') - edge('left')) * (end - start);
      const toX = time => edge('left') + (time - start) / (end - start) * (edge('right') - edge('left'));
      const readings = [...svg.querySelectorAll('[data-reading]')];
      let from = null;
      const nearest = time => {
        let low = 0, high = rows.length - 1;
        while (high - low > 1) { const middle = (low + high) >> 1; if (rows[middle].time < time) low = middle; else high = middle; }
        return time - rows[low].time < rows[high].time - time ? rows[low] : rows[high];
      };
      const show = event => {
        const position = at(event);
        if (from !== null) {
          const a = inside(from), b = inside(position);
          band.setAttribute('x', Math.min(a, b)); band.setAttribute('width', Math.abs(b - a)); band.setAttribute('visibility', 'visible');
        }
        if (position < edge('left') - 6 || position > edge('right') + 6) { hide(); return; }
        const row = nearest(toTime(position));
        line.setAttribute('x1', toX(row.time)); line.setAttribute('x2', toX(row.time)); line.setAttribute('visibility', 'visible');
        readings.forEach((reading, index) => {
          const values = reading.dataset.reading.split(' ').map(key => shown(byKey[key], row[key])).join(' and ');
          reading.textContent = index === 0 ? `${new Date(row.time).toISOString().slice(11, 19)}   ${values}` : values;
        });
      };
      const hide = () => { line.setAttribute('visibility', 'hidden'); readings.forEach(reading => { reading.textContent = ''; }); };
      svg.addEventListener('pointerdown', event => { if (event.button) return; from = at(event); svg.setPointerCapture?.(event.pointerId); show(event); });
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
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="${plotFont}" role="img" aria-label="Proton temperature anisotropy against parallel beta"><title>Proton temperature anisotropy against parallel beta</title><rect width="${width}" height="${height}" fill="${colors.surface}"/>${grid}<path d="${dots}" stroke="${colors.series[0]}" stroke-width="${points.length > 1500 ? 2.6 : 3.6}" stroke-linecap="round" stroke-opacity="${points.length > 1500 ? .35 : .55}"/>${lines}<path d="M${left},${top}V${base}H${width - right}" fill="none" stroke="${colors.axis}"/>${text(`${plotSymbol('parallel-proton-plasma-beta', 17)}`, `x="${(left + width - right) / 2}" y="${base + 45}" text-anchor="middle"`)}${text(plotSymbol('proton-temperature-anisotropy', 17), `x="14" y="${(top + base) / 2}" text-anchor="middle" transform="rotate(-90 14 ${(top + base) / 2})"`)}${legend}</svg>`;
    }
    function renderAnisotropy() {
      const has = page.result.rows.some(row => row.anisotropy > 0);
      field('AnisotropyCard').hidden = !has;
      if (has) field('Anisotropy').innerHTML = anisotropySvg(app.plotWidth('craftAnisotropy', 270, 760), plotColors[theme()]);
    }

    /* Taking results away */
    function summaryPhrase(rows) {
      const say = (key, label, unit, scale, digits = 3) => { const value = Data.summarise(rows, key); return value ? `${label} = ${[value.median, value.low, value.high].map(item => formatNumber(item * scale, digits)).join('|').replace(/^([^|]+)\|([^|]+)\|(.+)$/, '$1 ($2–$3)')}${unit ? ` ${unit}` : ''}` : ''; };
      return [say('B', 'B', 'nT', 1e9), say('n', 'n_p', 'cm⁻³', 1e-6), say('V', 'V', 'km s⁻¹', 1e-3), say('T', 'T_p', 'eV', 1), say('Te', 'T_e', 'eV', 1), say('betaI', 'β_p', '', 1), say('betaE', 'β_e', '', 1), say('vA', 'v_A', 'km s⁻¹', 1e-3), say('machA', 'M_A', '', 1), say('di', 'd_p', 'km', 1e-3), say('rhoI', 'ρ_p', 'km', 1e-3)].filter(Boolean).join(', ');
    }
    function methodsText() {
      const { sourceId, start, end, retrieved } = page.request, item = Data.sources[sourceId], { counts, quality } = page.result;
      const sets = item.requests.map(request => `${request.dataset}${request.doi ? ` (https://doi.org/${request.doi})` : ''}`).join(', ');
      const choice = item.qualityChoices?.find(entry => entry.id === quality);
      const parts = page.windows.some(Boolean)
        ? page.windows.map((range, index) => range ? `Window ${index + 1}, ${intervalText(...range)} (${number(windowRows(range).length)} measurements): ${summaryPhrase(windowRows(range))}.` : '').filter(Boolean).join(' ')
        : `${summaryPhrase(page.result.rows)}.`;
      return `${item.name} data for ${intervalText(start, end)} were obtained from NASA CDAWeb on ${retrieved.toISOString().slice(0, 10)} (${sets}) and analysed with Alfvenica ${meta.version} (https://doi.org/${meta.conceptDoi}). ${number(counts.used)} of ${number(counts.total)} measurements were used${choice ? ` (${choice.label.toLowerCase()})` : ''}. Medians, with the 10th and 90th percentiles in brackets: ${parts} The Alfvén speed includes protons only, and the gyroradius uses the thermal speed (k_B T/m_p)^(1/2)${page.result.rows.some(row => row.Tperp > 0) ? ' with the perpendicular temperature' : ''}. ${item.notes.filter(note => !(quality === 'strict' && note.startsWith('Flags'))).join(' ')} We acknowledge ${[...new Set(item.requests.map(request => request.investigator))].join('; ')} and NASA CDAWeb for the data.`;
    }
    function csvText() {
      const columns = [['B', 'B_nT', 1e9], ['n', 'n_p_cm-3', 1e-6], ['V', 'V_km_s-1', 1e-3], ['T', 'T_p_eV', 1], ['Tpar', 'T_p_parallel_eV', 1], ['Tperp', 'T_p_perpendicular_eV', 1], ['ne', 'n_e_cm-3', 1e-6], ['Te', 'T_e_eV', 1], ['betaI', 'beta_p', 1], ['betaPar', 'beta_p_parallel', 1], ['betaE', 'beta_e', 1], ['betaTotal', 'beta_total', 1], ['vA', 'v_A_km_s-1', 1e-3], ['machA', 'M_A', 1], ['di', 'd_p_km', 1e-3], ['rhoI', 'rho_p_km', 1e-3], ['de', 'd_e_km', 1e-3], ['rhoE', 'rho_e_km', 1e-3], ['fci', 'f_cp_Hz', 1], ['distance', 'distance_from_Sun_km', 1e-3]]
        .filter(([key]) => page.result.rows.some(row => Number.isFinite(row[key])));
      const comments = [methodsText(), `Link: ${shareUrl()}`].map(line => `# ${line.replace(/\s+/g, ' ')}`);
      const rows = page.result.rows.map(row => [new Date(row.time).toISOString(), ...columns.map(([key, , scale]) => Number.isFinite(row[key]) ? Number((row[key] * scale).toPrecision(7)) : '')].join(','));
      return [...comments, ['time_UTC', ...columns.map(column => column[1])].join(','), ...rows].join('\n') + '\n';
    }
    const fileStem = () => `alfvenica-${page.request.sourceId}-${Data.timeText(page.request.start).replace(/[-: ]/g, '')}`;
    function useMedians(index) {
      const rows = windowRows(page.windows[index] || null);
      const median = key => Data.summarise(rows, key)?.median;
      const values = [['magnetic-field-magnitude', 'B'], ['ion-number-density', 'n'], ['bulk-flow-speed', 'V'], ['ion-temperature', 'T'], ['electron-temperature', 'Te'], ['electron-number-density', 'ne']]
        .map(([id, key]) => [id, median(key)]).filter(([, value]) => value > 0);
      useInCalculators([...values, ['ion-charge-state', 1], ['ion-to-proton-mass-ratio', 1]], !values.some(([id]) => id === 'electron-temperature'));
    }

    // A copy opened from a file has no address that others can use.
    const shareUrl = () => location.protocol === 'file:' ? `https://alfvenica.org/${location.search}` : location.href;
    function urlParameters() {
      if (!page.request) return {};
      const compact = time => Data.timeText(time).replace(' ', 'T');
      const parameters = { sc: page.request.sourceId, from: compact(page.request.start), to: compact(page.request.end) };
      if (page.result?.quality && page.result.quality !== Data.sources[page.request.sourceId].qualityChoices[0].id) parameters.rows = page.result.quality;
      page.windows.forEach((range, index) => { if (range) parameters[`w${index + 1}`] = range.map(compact).join('_'); });
      return parameters;
    }
    function openFromUrl(search) {
      const query = new URLSearchParams(search);
      if (!Object.hasOwn(Data.sources, query.get('sc') || '')) return;
      const current = urlParameters();
      const windows = ['w1', 'w2'].flatMap(key => (query.get(key) || '_').split('_').slice(0, 2));
      if (page.controller) { page.controller.abort('replaced'); page.controller = null; busy(false); status(''); }
      field('Source').value = query.get('sc');
      field('Example').value = '';
      field('From').value = (query.get('from') || '').replace('T', ' ');
      field('To').value = (query.get('to') || '').replace('T', ' ');
      renderSourceLine();
      const choices = source().qualityChoices || [];
      if (choices.length) field('Quality').value = (choices.find(choice => choice.id === query.get('rows')) || choices[0]).id;
      if (page.request && ['sc', 'from', 'to'].every(key => current[key] === query.get(key))) {
        page.windows = windowPairs(windows).map(pair => pair || null);
        analyse();
        app.updateUrl();
      } else load(windows);
    }

    function bind() {
      renderForm();
      field('Example').addEventListener('change', chooseExample);
      field('Source').addEventListener('change', () => { field('Example').value = ''; renderSourceLine(); });
      ['From', 'To'].forEach(name => field(name).addEventListener('input', () => { field('Example').value = ''; }));
      field('Form').addEventListener('submit', event => { event.preventDefault(); load(); });
      field('Cancel').addEventListener('click', () => page.controller?.abort('cancelled'));
      field('Quality').addEventListener('change', () => { if (page.request?.sourceId === 'wind') { analyse(); app.updateUrl(); } });
      ['W1From', 'W1To', 'W2From', 'W2To'].forEach(name => field(name).addEventListener('change', readWindows));
      field('Clear').addEventListener('click', () => setWindows([null, null]));
      field('Use').addEventListener('click', () => useMedians(page.windows[0] ? 0 : page.windows[1] ? 1 : 0));
      field('Use2').addEventListener('click', () => useMedians(1));
      field('Link').addEventListener('click', () => copyText(shareUrl(), 'Link copied'));
      field('Csv').addEventListener('click', () => downloadTextFile(`${fileStem()}.csv`, csvText(), 'text/csv;charset=utf-8'));
      field('Svg').addEventListener('click', () => downloadTextFile(`${fileStem()}.svg`, figureSvg(980, plotColors.light), 'image/svg+xml;charset=utf-8'));
      field('Methods').addEventListener('click', () => copyText(methodsText(), 'Methods text copied'));
      field('AnisotropySvg').addEventListener('click', () => downloadTextFile(`${fileStem()}-anisotropy.svg`, anisotropySvg(760, plotColors.light), 'image/svg+xml;charset=utf-8'));
    }

    function render() { if (page.result?.counts.used) renderResults(); }
    return Object.freeze({ bind, render, openFromUrl, urlParameters, methodsText, csvText });
  }

  return Object.freeze({ create, quantities, examples });
}));
