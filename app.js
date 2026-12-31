(function () {
  'use strict';
  const Meta = window.AlfvenicaRelease;
  const Registry = window.PlasmaFormulaRegistry;
  const Symbols = window.PlasmaSymbolRegistry;
  const Units = window.PlasmaUnitRegistry;
  const Guardrails = window.PlasmaDomainGuardrails;
  const PlotRegistry = window.PlasmaPlotRegistry;
  const Insights = window.PlasmaFormulaInsights;
  const Exporter = window.AlfvenicaReproducibleExport;
  const Search = window.AlfvenicaSearch;
  const MathDisplay = window.AlfvenicaMath;
  const PageText = window.AlfvenicaPageText;
  const P = window.PlasmaPhysics;
  if (!Meta || !Registry || !Symbols || !Units || !Guardrails || !PlotRegistry || !Insights || !Exporter || !Search || !MathDisplay || !PageText || !P) throw new Error('Alfvenica modules failed to load');

  const $ = id => document.getElementById(id);
  const storage = {
    get(key, fallback) { try { return localStorage.getItem(key) || fallback; } catch (_) { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (_) { /* local file or privacy mode */ } },
  };
  const validViews = new Set(['calculator', 'plots', 'data', 'wind', 'examples', 'notation', 'docs', 'about']);
  const hellingerFormulaIds = new Set([
    'hellinger-proton-cyclotron',
    'hellinger-mirror',
    'hellinger-parallel-firehose',
    'hellinger-oblique-firehose',
  ]);

  const storedUnitSystem = storage.get('alfvenica-units', 'space');
  const state = {
    view: 'data',
    theme: storage.get('alfvenica-theme', 'light'),
    unitSystem: Units.hasSystem(storedUnitSystem) ? storedUnitSystem : 'space',
    category: 'All formulas',
    search: '',
    searchMatches: [],
    suggestionIndex: -1,
    formulaId: '',
    values: new Map(),
    carried: [],
    neutral: '',
    lastResults: [],
    lastWarnings: [],
    lastDomainDiagnostics: [],
    plasma: new Map(),
    plotValues: { ...PlotRegistry.defaultState },
    plotSweep: { variable:'ni', min:0.1e6, max:100e6, spacing:'log', family:'length', outputs:['lambdaDe','de','di'], yScale:'log' },
    plotCache: { hierarchy:{}, sweep:null },
  };

  const presets = [
    { id: 'none', name: 'Choose …', values: {} },
    { id: 'solar-wind', name: 'Solar wind near 1 AU', values: { ni:5e6, ne:5e6, n:5e6, ns:5e6, B:5e-9, Te:12, Ti:10, Ts:10, T:10, V:400e3, Z:1, mu:1, Tpar:20, Tperp:10, lnLambda:20 } },
    { id: 'psp', name: 'Near the Sun, strong field (Parker Solar Probe)', values: { ni:300e6, ne:300e6, n:300e6, ns:300e6, B:500e-9, Te:50, Ti:30, Ts:30, T:30, V:300e3, Z:1, mu:1, Tpar:40, Tperp:30, lnLambda:20 } },
    { id: 'magnetosheath', name: 'Magnetosheath, high beta (MMS)', values: { ni:15e6, ne:15e6, n:15e6, ns:15e6, B:25e-9, Te:50, Ti:200, Ts:200, T:200, V:250e3, Z:1, mu:1, Tpar:100, Tperp:300, lnLambda:18 } },
    { id: 'psbl', name: 'Outer plasma sheet boundary layer (MMS)', values: { ni:.3e6, ne:.3e6, n:.3e6, ns:.3e6, B:20e-9, Te:500, Ti:2000, Ts:2000, T:2000, V:600e3, Z:1, mu:1, Tpar:1600, Tperp:2000, lnLambda:20 } },
    { id: 'aditya', name: 'Solar wind at L1 (Aditya-L1)', values: { ni:6e6, ne:6e6, n:6e6, ns:6e6, B:5e-9, Te:10, Ti:8, Ts:8, T:8, V:400e3, Z:1, mu:1, Tpar:10, Tperp:8, lnLambda:20 } },
  ];

  const examples = [
    { id:'solar-wind', title:'Solar wind near 1 AU', description:'Quiet solar wind made of protons and electrons.', state:{niCm3:5,BnT:5,TeEv:12,TiEv:10,VswKms:400,Z:1,mu:1}, preset:'solar-wind' },
    { id:'magnetosheath', title:'Magnetosheath', description:'Hot, dense plasma behind the bow shock, with beta above one.', state:{niCm3:15,BnT:25,TeEv:50,TiEv:200,VswKms:250,Z:1,mu:1}, preset:'magnetosheath' },
    { id:'psbl', title:'Outer plasma sheet boundary layer', description:'Hot, thin plasma at the edge of the plasma sheet, where kinetic Alfvén waves are often studied.', state:{niCm3:.3,BnT:20,TeEv:500,TiEv:2000,VswKms:600,Z:1,mu:1}, preset:'psbl' },
  ];

  function stripHtml(value) {
    const div = document.createElement('div');
    div.innerHTML = value;
    return div.textContent || '';
  }
  function semanticSymbol(id) {
    const symbol = Symbols.get(id);
    if (!symbol) throw new Error(`Unknown semantic symbol ID: ${id}`);
    return symbol;
  }
  function inputLabel(input) {
    return input.canonicalLabel ? semanticSymbol(input.semanticId).canonicalName : input.label;
  }
  function formulaById(id) { return Registry.formulas.find(f => f.id === id); }
  function activeFormula() { return formulaById(state.formulaId) || Registry.formulas[0]; }
  function quantityDef(quantity) { return Units.definition(state.unitSystem, quantity); }
  function toDisplay(quantity, canonical) { return Units.toDisplay(state.unitSystem, quantity, canonical); }
  function toCanonical(quantity, displayed) { return Units.toCanonical(state.unitSystem, quantity, displayed); }
  function unitLabel(quantity) { return quantityDef(quantity).unit; }

  function formatNumber(value, sig = 5) {
    if (!Number.isFinite(value)) return value === Infinity ? '∞' : '—';
    if (value === 0) return '0';
    const a = Math.abs(value);
    if (a >= 1e-3 && a < 1e5) return Number(value.toPrecision(sig)).toLocaleString('en-US', { maximumSignificantDigits: sig, useGrouping: false });
    const [mantissa, exponentText] = value.toExponential(sig - 1).split('e');
    const superMap = {'-':'⁻','+':'⁺','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'};
    const exponent = String(Number(exponentText)).split('').map(char => superMap[char] || char).join('');
    return `${Number(mantissa)} × 10${exponent}`;
  }

  function formatQuantity(quantity, canonical) {
    if (quantity === 'text') {
      const cautiousLabels = {
        'Kinetic Alfvén limit': 'Reduced-model regime: kinetic-Alfvén ordering',
        'Inertial Alfvén limit': 'Reduced-model regime: inertial-Alfvén ordering',
        'Transition region': 'Reduced-model regime: broad kinetic/inertial transition',
      };
      return { value: cautiousLabels[canonical] || String(canonical), unit: '' };
    }
    if (!Number.isFinite(canonical)) return { value: canonical === Infinity ? '∞' : '—', unit: unitLabel(quantity) };

    const display = Units.outputDefinition(state.unitSystem, quantity, canonical);
    return { value: formatNumber(canonical * display.factor), unit: display.unit };
  }

  function currentValues(formula) {
    if (!state.values.has(formula.id)) state.values.set(formula.id, Object.fromEntries(formula.inputs.map(i => [i.key, i.default])));
    return state.values.get(formula.id);
  }

  // The first result shown for a calculator: the left side of its equation unless the page text names another one.
  function mainResultIndex(formula, results) {
    const wanted = PageText.mainResult[formula.id];
    if (wanted) return results.findIndex(result => result.semanticId === wanted);
    const left = MathDisplay.plainText(MathDisplay.relationsOf(formula)[0].split(/=|\\approx/)[0]).split('^')[0].trim();
    const index = results.findIndex(result => result.semanticId && MathDisplay.plainText(MathDisplay.symbolLatex(semanticSymbol(result.semanticId), formula.id)) === left);
    return Math.max(0, index);
  }
  const listSymbols = new Map();
  function listSymbol(formula) {
    if (!listSymbols.has(formula.id)) {
      const results = formula.calculate(Object.fromEntries(formula.inputs.map(input => [input.key, input.default])));
      listSymbols.set(formula.id, MathDisplay.symbol(semanticSymbol(results[mainResultIndex(formula, results)].semanticId), formula.id));
    }
    return listSymbols.get(formula.id);
  }

  function setSuggestionActive(index) {
    const options = [...$('searchSuggestions').querySelectorAll('[role="option"]')];
    if (!options.length) {
      state.suggestionIndex = -1;
      $('formulaSearch').removeAttribute('aria-activedescendant');
      return;
    }
    state.suggestionIndex = Math.max(0, Math.min(index, options.length - 1));
    options.forEach((option, optionIndex) => {
      const active = optionIndex === state.suggestionIndex;
      option.classList.toggle('active', active);
      option.setAttribute('aria-selected', String(active));
      if (active) option.scrollIntoView({ block: 'nearest' });
    });
    $('formulaSearch').setAttribute('aria-activedescendant', options[state.suggestionIndex].id);
  }

  function closeSearchSuggestions() {
    $('searchSuggestions').hidden = true;
    $('formulaSearch').setAttribute('aria-expanded', 'false');
    $('formulaSearch').removeAttribute('aria-activedescendant');
    state.suggestionIndex = -1;
  }

  function chooseSearchSuggestion(formula) {
    if (!formula) return;
    selectFormula(formula.id, true, true);
    state.search = '';
    $('formulaSearch').value = '';
    renderSearchSuggestions();
  }

  function appendHighlightedName(element, name, query) {
    for (const segment of Search.highlightSegments(name, query)) {
      const node = segment.match ? document.createElement('mark') : document.createTextNode(segment.text);
      if (segment.match) node.textContent = segment.text;
      element.appendChild(node);
    }
  }

  function renderSearchSuggestions() {
    const query = state.search.trim();
    const suggestions = $('searchSuggestions');
    suggestions.replaceChildren();
    if (!query) {
      state.searchMatches = [];
      $('searchStatus').textContent = '';
      closeSearchSuggestions();
      return;
    }

    state.searchMatches = Search.findMatches(Registry.formulas, Insights.insights, query, 'All formulas', Symbols);
    const visibleMatches = state.searchMatches.slice(0, 8);
    $('searchStatus').textContent = `${state.searchMatches.length} matching calculator${state.searchMatches.length === 1 ? '' : 's'}.`;
    if (!visibleMatches.length) {
      const empty = document.createElement('p');
      empty.className = 'search-suggestions-empty';
      empty.textContent = 'Nothing found. Try another word or symbol.';
      suggestions.appendChild(empty);
    } else {
      visibleMatches.forEach((formula, index) => {
        const option = document.createElement('button');
        option.type = 'button';
        option.id = `search-option-${formula.id}`;
        option.className = 'search-suggestion';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        const name = document.createElement('span');
        name.className = 'search-suggestion-name';
        appendHighlightedName(name, formula.name, query);
        const symbol = document.createElement('span');
        symbol.className = 'list-symbol';
        symbol.innerHTML = listSymbol(formula);
        option.append(name, symbol);
        option.addEventListener('pointerenter', () => setSuggestionActive(index));
        option.addEventListener('click', () => chooseSearchSuggestion(formula));
        suggestions.appendChild(option);
      });
    }
    suggestions.hidden = false;
    $('formulaSearch').setAttribute('aria-expanded', 'true');
    setSuggestionActive(visibleMatches.length ? 0 : -1);
  }

  function onSearchKeydown(event) {
    const visibleCount = Math.min(state.searchMatches.length, 8);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if ($('searchSuggestions').hidden) renderSearchSuggestions();
      if (!visibleCount) return;
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const current = state.suggestionIndex < 0 ? (direction > 0 ? -1 : 0) : state.suggestionIndex;
      setSuggestionActive((current + direction + visibleCount) % visibleCount);
    } else if (event.key === 'Enter' && state.suggestionIndex >= 0 && visibleCount) {
      event.preventDefault();
      chooseSearchSuggestion(state.searchMatches[state.suggestionIndex]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeSearchSuggestions();
    }
  }

  function renderCategories() {
    const categories = ['All formulas', ...Registry.categories];
    $('categorySelect').innerHTML = categories.map(category => `<option value="${category}"${category === state.category ? ' selected' : ''}>${category === 'All formulas' ? 'All groups' : category}</option>`).join('');
  }

  function renderFormulaList() {
    const groups = Registry.categories.filter(category => state.category === 'All formulas' || category === state.category);
    $('formulaList').innerHTML = groups.map(category => `<div class="formula-group" role="group" aria-label="${category}"><p class="formula-group-name">${category}</p>${Registry.formulas.filter(formula => formula.category === category).map(formula => `<button class="formula-item${formula.id === state.formulaId ? ' active' : ''}" type="button" role="option" aria-selected="${formula.id === state.formulaId}" data-id="${formula.id}"><span>${formula.name}</span><span class="list-symbol">${listSymbol(formula)}</span></button>`).join('')}</div>`).join('');
    $('formulaList').querySelectorAll('button').forEach(button => button.addEventListener('click', () => selectFormula(button.dataset.id, true, true)));
  }
  function markActiveFormula(reveal) {
    let active = null;
    $('formulaList').querySelectorAll('.formula-item').forEach(item => {
      const selected = item.dataset.id === state.formulaId;
      item.classList.toggle('active', selected);
      item.setAttribute('aria-selected', String(selected));
      if (selected) active = item;
    });
    // Scroll only the list itself, never the page.
    const list = $('formulaList');
    if (reveal && active && list.scrollHeight > list.clientHeight) {
      const top = active.offsetTop - list.offsetTop;
      if (top < list.scrollTop || top + active.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top - list.clientHeight / 3;
    }
  }
  function setBrowseOpen(open) {
    $('browsePanel').classList.toggle('open', open);
    $('browseToggle').setAttribute('aria-expanded', String(open));
    $('browseToggle').textContent = open ? 'Close the list' : 'Browse all calculators';
  }

  function renderPresets() {
    $('presetSelect').innerHTML = presets.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
  }

  function presetChangesForFormula(formula, preset) {
    const changes = {};
    for (const input of formula.inputs) {
      if (Object.prototype.hasOwnProperty.call(preset.values, input.key)) {
        changes[input.key] = preset.values[input.key];
      } else if (input.key === 'vA' && preset.values.B && preset.values.ni) {
        changes[input.key] = P.alfvenSpeed(preset.values.B, preset.values.ni, preset.values.mu || 1);
      } else if (input.key === 'ns' && preset.values.ni) {
        changes[input.key] = preset.values.ni;
      } else if (input.key === 'Ts' && preset.values.Ti) {
        changes[input.key] = preset.values.Ti;
      } else if (input.key === 'T' && preset.values.Ti) {
        changes[input.key] = preset.values.Ti;
      } else if (hellingerFormulaIds.has(formula.id) && input.key === 'beta' && preset.values.ni && preset.values.Tpar && preset.values.B) {
        changes[input.key] = P.speciesBeta(preset.values.ni, preset.values.Tpar, preset.values.B);
      } else if (hellingerFormulaIds.has(formula.id) && input.key === 'A' && preset.values.Tpar && preset.values.Tperp) {
        changes[input.key] = preset.values.Tperp / preset.values.Tpar;
      }
    }
    return changes;
  }

  function formulaSupportsPresets(formula) {
    return presets.some(preset => preset.id !== 'none' && Object.keys(presetChangesForFormula(formula, preset)).length > 0);
  }

  const prose = MathDisplay.prose;

  function renderScientificContext(formula) {
    const text = PageText.calculators[formula.id];
    if (!text) throw new Error(`Missing page text for ${formula.id}`);
    $('formulaDescription').innerHTML = prose(text.line);
    $('formulaNote').innerHTML = prose(text.note || '');
    $('formulaNote').hidden = !text.note;
    $('formulaAbout').innerHTML = prose(text.about);
    $('assumptionList').innerHTML = text.assumes.map(item => `<li>${prose(item)}</li>`).join('');
    $('assumptionBlock').hidden = text.assumes.length === 0;
    $('relatedFormulaList').innerHTML = Insights.insights[formula.id].related.map(id => {
      const related = formulaById(id);
      return related ? `<button class="related-formula-link" type="button" data-related-id="${related.id}">${related.name}</button>` : '';
    }).join('');
    $('relatedFormulaList').querySelectorAll('button').forEach(button => button.addEventListener('click', () => selectFormula(button.dataset.relatedId, true, true)));
  }

  function localName(formula, semanticId) { return PageText.localMeaning[formula.id]?.[semanticId]?.[0]; }

  function symbolUnits(symbol) {
    if (symbol.quantityType === 'angle') return 'degrees, rad';
    if (symbol.dimensionless) return 'none';
    const first = symbol.quantityType === 'temperature' ? ['eV', 'K'] : [symbol.canonicalSiUnit];
    return [...new Set([...first, ...symbol.acceptedDisplayUnits])].map(MathDisplay.unit).join(', ');
  }

  function symbolRow(symbol, formulaId) {
    const local = PageText.localMeaning[formulaId]?.[symbol.id];
    const [meaning, note] = local ? [local[1]] : PageText.symbols[symbol.id];
    return `<tr data-semantic-id="${escapeXml(symbol.id)}"><td class="symbol-glyph">${MathDisplay.symbol(symbol, formulaId)}</td><td><strong>${escapeXml(local ? local[0] : symbol.canonicalName)}</strong><span>${prose(meaning)}${note ? ` ${prose(note)}` : ''}</span></td><td class="symbol-units">${escapeXml(symbolUnits(symbol))}</td></tr>`;
  }

  function renderSymbolsAndDefinitions(formula) {
    const body = document.querySelector('[data-symbol-definitions-body]');
    if (!body) throw new Error('Symbols & Definitions container is missing');
    body.innerHTML = Symbols.formulaSymbols(formula).map(({ symbol }) => symbolRow(symbol, formula.id)).join('');
  }

  function renderNotationSections() {
    const container = document.querySelector('[data-notation-sections]');
    if (!container) throw new Error('Notation sections container is missing');
    container.innerHTML = PageText.conventions.map(([title, text]) => `<div><dt>${escapeXml(title)}</dt><dd>${prose(text)}</dd></div>`).join('');
  }

  function renderUnitSystemGuide() {
    const container = document.querySelector('[data-unit-system-guide]');
    if (!container) throw new Error('Unit-system guide container is missing');
    container.innerHTML = Units.systemIds.map(systemId => {
      const { name, text } = PageText.unitSystems[systemId];
      return `<div><dt>${escapeXml(name)}${systemId === state.unitSystem ? ' <span class="in-use">in use</span>' : ''}</dt><dd>${escapeXml(text)}</dd></div>`;
    }).join('');
  }

  function renderSymbolGlossary() {
    const input = document.querySelector('[data-symbol-glossary-search]');
    const body = document.querySelector('[data-symbol-glossary-body]');
    const status = document.querySelector('[data-symbol-glossary-status]');
    if (!input || !body || !status) throw new Error('Symbol glossary controls are missing');
    const matches = Search.findSymbolMatches(Symbols, input.value);
    body.innerHTML = matches.map(symbol => symbolRow(symbol)).join('');
    document.querySelectorAll('[data-hide-while-searching]').forEach(card => { card.hidden = input.value.trim() !== ''; });
    status.textContent = input.value.trim() ? `${matches.length} of ${Object.keys(Symbols.symbols).length} symbols` : '';
  }

  function renderNotation() {
    renderNotationSections();
    renderUnitSystemGuide();
    renderSymbolGlossary();
  }

  function renderFormula() {
    const formula = activeFormula();
    state.formulaId = formula.id;
    const values = currentValues(formula);
    $('formulaName').textContent = formula.name;
    $('formulaEquation').innerHTML = MathDisplay.equation(formula);
    const where = MathDisplay.whereLine(formula);
    $('formulaWhere').innerHTML = where ? `where ${where}` : '';
    $('formulaWhere').hidden = !where;
    $('environmentBar').hidden = !formulaSupportsPresets(formula);
    renderScientificContext(formula);
    $('referenceList').innerHTML = formula.references.map(reference => `<li><a href="${reference.url}" target="_blank" rel="noopener noreferrer">${reference.label}</a></li>`).join('');
    const issueUrl = new URL(Meta.scientificIssueUrl);
    issueUrl.searchParams.set('title', `[Science] ${formula.name}`);
    $('reportScientificIssue').href = issueUrl.toString();

    $('inputGrid').innerHTML = formula.inputs.map(input => {
      const displayValue = toDisplay(input.quantity, values[input.key]);
      const step = input.integer ? 1 : (input.step || 'any');
      const min = Number.isFinite(input.min) ? ` min="${toDisplay(input.quantity, input.min)}"` : '';
      const max = Number.isFinite(input.max) ? ` max="${toDisplay(input.quantity, input.max)}"` : '';
      const label = localName(formula, input.semanticId) || inputLabel(input);
      const semantic = semanticSymbol(input.semanticId);
      const unit = input.semanticId === PlotRegistry.stateSemanticIds.mu ? MathDisplay.inline('m_i/m_p') : escapeXml(unitLabel(input.quantity));
      return `<div class="input-group"><label class="input-label" for="input-${input.key}"><span>${escapeXml(label)}</span><span class="input-symbol">${MathDisplay.symbol(semantic, formula.id)}</span></label><div class="number-wrap"><input class="number-input${unit ? '' : ' number-input-alone'}" id="input-${input.key}" data-key="${input.key}" data-quantity="${input.quantity}" type="number" inputmode="decimal" step="${step}"${min}${max} value="${Number.isFinite(displayValue) ? Number(displayValue.toPrecision(10)) : ''}">${unit ? `<span class="input-unit">${unit}</span>` : ''}</div></div>`;
    }).join('');
    showCarriedValues(formula);
    $('inputGrid').querySelectorAll('input').forEach(inputEl => inputEl.addEventListener('input', onInputChange));
    renderSymbolsAndDefinitions(formula);
    calculate();
    markActiveFormula(true);
  }

  // The plasma state is entered once: these quantities keep their value when another calculator is opened.
  const plasmaQuantities = new Set(Object.values(PlotRegistry.stateSemanticIds).concat('electron-number-density'));
  function rememberPlasmaValue(semanticId, value) {
    if (plasmaQuantities.has(semanticId) && value > 0 && (semanticId !== 'ion-charge-state' || Number.isInteger(value))) state.plasma.set(semanticId, value);
  }
  // Values already known are used again. When only one density is known, the other follows from n_e = Z n_i.
  function carryPlasmaValues(formula) {
    const values = currentValues(formula);
    const input = semanticId => formula.inputs.find(item => item.semanticId === semanticId);
    const electrons = input('electron-number-density'), ions = input('ion-number-density');
    const known = new Map(state.plasma);
    state.neutral = '';
    const charge = known.get('ion-charge-state') || 1, electronDensity = known.get('electron-number-density'), ionDensity = known.get('ion-number-density');
    if (electrons && !electronDensity && ionDensity) { known.set(electrons.semanticId, charge * ionDensity); state.neutral = 'n_e=Z n_i'; }
    if (ions && !ionDensity && electronDensity) { known.set(ions.semanticId, electronDensity / charge); state.neutral = 'n_e=Z n_i'; }
    state.carried = formula.inputs.filter(item => {
      const value = known.get(item.semanticId);
      const allowed = plasmaQuantities.has(item.semanticId) && Number.isFinite(value) && !(value < item.min) && !(value > item.max);
      if (allowed) values[item.key] = value;
      return allowed && value !== item.default;
    });
  }
  function showCarriedValues(formula) {
    const symbols = state.carried.map(input => MathDisplay.symbol(semanticSymbol(input.semanticId), formula.id)).join(', ');
    $('carriedNote').hidden = !symbols;
    $('carriedNote').innerHTML = symbols ? `Your values are kept for ${symbols}.${state.neutral ? ` The densities follow ${MathDisplay.inline(state.neutral)}.` : ''} Reset brings back the defaults.` : '';
  }

  function onInputChange(event) {
    const formula = activeFormula();
    const inputDef = formula.inputs.find(i => i.key === event.target.dataset.key);
    const displayed = Number(event.target.value);
    if (!inputDef) return;
    if (event.target.value.trim() === '' || !Number.isFinite(displayed)) { calculate(); return; }
    const canonical = toCanonical(inputDef.quantity, displayed);
    currentValues(formula)[inputDef.key] = canonical;
    rememberPlasmaValue(inputDef.semanticId, canonical);
    $('presetSelect').value = 'none';
    calculate();
  }

  function renderWarnings(warnings, diagnostics = []) {
    const container = document.querySelector('[data-calculation-warnings]');
    const list = document.querySelector('[data-calculation-warning-list]');
    if (!container || !list) throw new Error('Calculation warning container is missing');
    list.innerHTML = warnings.map(warning => `<p class="calculation-warning calculation-warning-${warning.severity.toLowerCase()}" data-warning-id="${escapeXml(warning.id)}" data-warning-severity="${escapeXml(warning.severity)}"><strong>${escapeXml(PageText.severity[warning.severity] || Guardrails.severities[warning.severity].label)}.</strong> ${prose(PageText.warnings[warning.id] || warning.message)}</p>`).join('')
      + diagnostics.map(diagnostic => `<p class="calculation-domain-note" data-domain-diagnostic-id="${escapeXml(diagnostic.id)}">Here ${prose(diagnostic.quantity)} = ${escapeXml(formatNumber(diagnostic.value, 4))}.</p>`).join('');
    container.hidden = warnings.length === 0 && diagnostics.length === 0;
  }

  // cos 90° is not exactly zero in floating-point arithmetic. A result that is zero at this angle is shown as 0, not as 10⁻¹⁷.
  // The limit is just above this rounding error, so a small value that is real is still shown.
  function isRoundingNoise(formula, result) {
    const angle = formula.inputs.find(input => input.quantity === 'angle');
    if (!angle || typeof result.value !== 'number' || result.value === 0) return false;
    const reference = formula.calculate({ ...currentValues(formula), [angle.key]:0.7 }).find(other => other.semanticId === result.semanticId);
    return Math.abs(result.value) < 1e-15 * Math.abs(reference.value);
  }
  function resultText(formula, result) {
    if (isRoundingNoise(formula, result)) result = { ...result, value:0 };
    const formatted = result.displayUnit
      ? { value: formatNumber(result.value), unit: result.displayUnit }
      : formatQuantity(result.quantity, result.value);
    return {
      label: PageText.resultLabels[stripHtml(result.label)] || stripHtml(result.label),
      value: result.quantity === 'text' ? Guardrails.fitText(formula.id, currentValues(formula)) || (PageText.statusTexts[formula.id] || {})[result.value] || formatted.value : formatted.value,
      unit: formatted.unit,
    };
  }
  function resultRows(formula, results) {
    const main = mainResultIndex(formula, results);
    const ordered = [results[main], ...results.filter((_, index) => index !== main)];
    return ordered.map((result, index) => {
      const { label, value, unit } = resultText(formula, result);
      const named = result.semanticId && !/^[a-z ]{4,}$/i.test(MathDisplay.plainText(MathDisplay.symbolLatex(semanticSymbol(result.semanticId), formula.id)));
      const symbol = named ? `<span class="result-symbol">${MathDisplay.symbol(semanticSymbol(result.semanticId), formula.id)} =</span> ` : '';
      return `<div class="result-row${index === 0 ? ' result-main' : ''}${result.quantity === 'text' ? ' result-text' : ''}"><dt>${escapeXml(label)}</dt><dd>${symbol}<span class="result-value">${escapeXml(value)}</span>${unit ? ` <span class="result-unit">${escapeXml(unit)}</span>` : ''}</dd></div>`;
    }).join('');
  }

  // Names used by the checks in plasma-physics.js, written as on the page.
  const checkedNames = {
    mu:'μ', gamma:'γ', gamma_e:'γ_e', gamma_i:'γ_i', rho_s:'ρ_s', lambda_D:'λ_D', theta:'The angle', angle:'The angle', '|q|/e':'The charge',
    'ln Lambda':'The Coulomb logarithm', k_perp:'k_⊥', k_parallel:'k_∥', '|k_parallel|':'k_∥', beta_e:'β_e', beta_parallel:'β_∥',
    beta_perpendicular:'β_⊥', E_perp:'E_⊥', 'delta B':'δB', 'delta v':'δv', 'delta E':'δE', L_n:'L_n', f_plasma:'The plasma-frame frequency',
  };
  function errorText(error) {
    const match = String(error.message).match(/^(.*) (must be .*)$/);
    if (!match) return 'These values are outside the range of this calculator.';
    if (match[1] === 'fluctuation energy') return 'δv and δB cannot both be zero.';
    const name = checkedNames[match[1]] || (/_|^[A-Z]$/.test(match[1]) ? match[1] : `The ${match[1]}`);
    const rule = {
      'must be finite':'must be a number', 'must be greater than zero':'must be above zero', 'must be non-negative':'cannot be negative',
      'must be non-zero':'cannot be zero', 'must be a positive integer':'must be a whole number, 1 or more',
    }[match[2]] || match[2];
    return `${name} ${rule}.`;
  }
  // The label of an input inside a sentence; only names of persons and one-letter names keep their capital.
  function inputName(formula, input) {
    const name = localName(formula, input.semanticId) || inputLabel(input);
    return /^(Alfvén|Mach|Coulomb)/.test(name) ? name : name.replace(/^[A-Z](?=[a-z])/, letter => letter.toLowerCase());
  }
  // The functions in plasma-physics.js check most values. This also keeps every input inside the range given for it.
  function rangeText(formula, values) {
    const reference = { 'eb-phase-speed':'vA', 'kaw-eb-diagnostic':'vph' }[formula.id];
    if (reference && values[reference] === 0) return `The ${inputName(formula, formula.inputs.find(input => input.key === reference))} must be above zero.`;
    const { key, min, max, quantity } = formula.inputs.find(input => values[input.key] < input.min || values[input.key] > input.max * (1 + 1e-12)) || {};
    if (!key) return '';
    const limit = value => `${formatNumber(toDisplay(quantity, value))}${quantity === 'angle' ? '°' : ''}`;
    const rule = Number.isFinite(max) ? `must be between ${limit(min)} and ${limit(max)}` : min === 0 ? 'cannot be negative' : `must be ${limit(min)} or more`;
    return `The ${inputName(formula, formula.inputs.find(input => input.key === key))} ${rule}.`;
  }
  // Nothing is left on screen that does not belong to the values entered now.
  function showNoResult(message) {
    state.lastResults = [];
    state.lastDomainDiagnostics = [];
    $('resultList').innerHTML = '';
    $('calculationError').innerHTML = prose(message);
    $('calculationError').hidden = !message;
    setResultButtons(false);
  }
  function setResultButtons(enabled) {
    $('copyResults').disabled = !enabled;
    document.querySelector('[data-download-calculation-record]').disabled = !enabled;
  }

  function calculate() {
    const formula = activeFormula();
    const values = currentValues(formula);
    const empty = [...$('inputGrid').querySelectorAll('[data-key]')].find(input => input.value.trim() === '' || !Number.isFinite(Number(input.value)));
    if (empty) {
      state.lastWarnings = [];
      renderWarnings([]);
      showNoResult(`Enter a number for the ${inputName(formula, formula.inputs.find(input => input.key === empty.dataset.key))}.`);
      return;
    }
    try {
      const preflightWarnings = Guardrails.evaluate(formula, values, []);
      try {
        const results = formula.calculate(values);
        const outside = rangeText(formula, values);
        if (outside) {
          state.lastWarnings = [];
          renderWarnings([]);
          showNoResult(outside);
          return;
        }
        state.lastResults = results;
        state.lastWarnings = Guardrails.evaluate(formula, values, results);
        state.lastDomainDiagnostics = Guardrails.diagnostics(formula, values, results);
        $('calculationError').hidden = true;
        $('resultList').innerHTML = resultRows(formula, results);
        renderWarnings(state.lastWarnings, state.lastDomainDiagnostics);
        setResultButtons(true);
      } catch (error) {
        state.lastWarnings = preflightWarnings;
        renderWarnings(preflightWarnings);
        // A warning that already explains the problem is not repeated.
        showNoResult(preflightWarnings.some(warning => warning.severity === 'INVALID') ? '' : errorText(error));
      }
    } catch (error) {
      state.lastWarnings = [];
      renderWarnings([]);
      showNoResult(errorText(error));
    }
  }

  function selectFormula(id, updateHash = true, revealOnCompactLayout = false) {
    if (!formulaById(id)) return;
    state.formulaId = id;
    carryPlasmaValues(formulaById(id));
    if (updateHash) {
      const url = new URL(location.href);
      url.searchParams.delete('view');
      url.hash = id;
      history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
    renderFormula();
    if (revealOnCompactLayout) setBrowseOpen(false);
    if (revealOnCompactLayout && window.matchMedia('(max-width: 900px)').matches) {
      requestAnimationFrame(() => document.querySelector('.formula-detail').scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }

  function resetInputs() {
    const formula = activeFormula();
    // The shared plasma values go back to their defaults in every calculator that has been opened.
    const reset = new Set(formula.inputs.map(input => input.semanticId).filter(id => plasmaQuantities.has(id)));
    reset.forEach(id => state.plasma.delete(id));
    state.values.forEach((values, id) => formulaById(id).inputs.forEach(input => { if (reset.has(input.semanticId)) values[input.key] = input.default; }));
    state.values.set(formula.id, Object.fromEntries(formula.inputs.map(i => [i.key, i.default])));
    state.carried = [];
    $('presetSelect').value = 'none';
    renderFormula();
  }

  function applyPreset() {
    const preset = presets.find(p => p.id === $('presetSelect').value);
    if (!preset || preset.id === 'none') return;
    const formula = activeFormula();
    const changes = presetChangesForFormula(formula, preset);
    if (Object.keys(changes).length === 0) {
      showToast('No preset values apply to this calculator');
      return;
    }
    Object.assign(currentValues(formula), changes);
    // The whole example state is kept, so the next calculator opens with the same plasma.
    const example = { ni:preset.values.ni, B:preset.values.B, Te:preset.values.Te, Ti:preset.values.Ti, V:preset.values.V, Z:preset.values.Z, mu:preset.values.mu };
    for (const [key, value] of Object.entries(example)) rememberPlasmaValue(PlotRegistry.stateSemanticIds[key], value);
    rememberPlasmaValue('electron-number-density', preset.values.ne);
    state.carried = [];
    renderFormula();
  }

  async function copyText(text, message) {
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else {
        const area = document.createElement('textarea'); area.value = text; area.style.position = 'fixed'; area.style.opacity = '0';
        document.body.appendChild(area); area.select(); document.execCommand('copy'); area.remove();
      }
      showToast(message);
    } catch (_) { showToast('Copy unavailable in this browser'); }
  }

  function copyResults() {
    const formula = activeFormula();
    const values = currentValues(formula);
    const symbol = semanticId => `${MathDisplay.plainText(MathDisplay.symbolLatex(semanticSymbol(semanticId), formula.id))} = `;
    const line = (label, semanticId, value, unit) => `${label}: ${semanticId ? symbol(semanticId) : ''}${value}${unit && unit !== 'dimensionless' ? ` ${unit}` : ''}`;
    const inputs = formula.inputs.map(input => line(localName(formula, input.semanticId) || semanticSymbol(input.semanticId).canonicalName, input.semanticId, formatNumber(toDisplay(input.quantity, values[input.key]), 10), input.quantity === 'dimensionless' ? '' : unitLabel(input.quantity)));
    const results = state.lastResults.map(result => {
      const { label, value, unit } = resultText(formula, result);
      return line(label, result.semanticId, value, unit);
    });
    copyText([formula.name, '', 'Inputs', ...inputs, '', 'Results', ...results].join('\n'), 'Values copied');
  }
  function downloadCalculationRecord() {
    const formula = activeFormula();
    const exportedAt = new Date();
    const displayInputs = Object.fromEntries([...$('inputGrid').querySelectorAll('[data-key]')].map(input => [input.dataset.key, {
      enteredValue: input.value,
      value: Number(input.value),
    }]));
    try {
      const record = Exporter.createRecord({
        formula,
        canonicalInputs: currentValues(formula),
        unitSystemId: state.unitSystem,
        displayInputs,
        exportedAt,
      });
      downloadTextFile(Exporter.filename(formula.id, exportedAt), Exporter.serializeRecord(record), 'application/json;charset=utf-8');
      showToast('Reproducible record downloaded');
    } catch (error) {
      showToast(error.message || 'Calculation record unavailable');
    }
  }
  function copyLatex() { copyText(MathDisplay.formulaLatex(activeFormula()), 'LaTeX copied'); }
  function copyCitation() { copyText(Meta.citation, 'Citation copied'); }
  function copyBibtex() { copyText(Meta.bibtex, 'BibTeX copied'); }
  function showToast(message) {
    const toast = $('toast'); toast.textContent = message; toast.classList.add('show');
    clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.remove('show'), 1700);
  }


  const plotInputDefinitions = Object.freeze([
    { id:'plotNi', unitId:'plotNiUnit', key:'ni', quantity:'density' },
    { id:'plotB', unitId:'plotBUnit', key:'B', quantity:'magneticField' },
    { id:'plotTe', unitId:'plotTeUnit', key:'Te', quantity:'temperature' },
    { id:'plotTi', unitId:'plotTiUnit', key:'Ti', quantity:'temperature' },
    { id:'plotV', unitId:'plotVUnit', key:'V', quantity:'speed' },
    { id:'plotZ', key:'Z', quantity:'dimensionless', integer:true },
    { id:'plotMu', key:'mu', quantity:'dimensionless' },
  ]);

  function escapeXml(value) {
    return String(value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[character]));
  }

  function csvCell(value) {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function downloadTextFile(filename, text, type = 'text/plain;charset=utf-8') {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  // Downloaded figures always use the light colours, so that they can go straight into a paper or a slide.
  const plotColors = {
    light:{ text:'#14283b', grid:'#e3e9ec', axis:'#8fa3b1', frame:'#5d7485', surface:'#ffffff', series:['#00897a','#c25a1f','#5f55bd'] },
    dark:{ text:'#e8f0f4', grid:'#263945', axis:'#6f8796', frame:'#8ba2b1', surface:'#14212b', series:['#1fa394','#d0733a','#8a80e4'] },
  };
  const plotFont = "'DM Sans','Segoe UI',Arial,sans-serif";
  const plotSymbolFont = "'Alfvenica Math','STIX Two Text','Times New Roman',serif";
  function plotSymbol(semanticId, size) {
    return `<tspan font-family="${plotSymbolFont}">${MathDisplay.svgSymbol(semanticSymbol(semanticId), size)}</tspan>`;
  }
  function plotWidth(id, minimum, maximum) {
    const width = $(id).clientWidth;
    return width ? Math.round(Math.min(maximum, Math.max(minimum, width))) : maximum;
  }


  function canonicalUnitLabel(quantity) {
    return Units.canonicalQuantities[quantity] ? Units.canonicalQuantities[quantity].unit : unitLabel(quantity);
  }

  function plotStateSummary(except) {
    return [...PlotRegistry.variables.map(variable => [variable.key, variable.semanticId, variable.quantity]),
      ['Z', PlotRegistry.stateSemanticIds.Z, 'dimensionless'], ['mu', PlotRegistry.stateSemanticIds.mu, 'dimensionless']]
      .filter(([key]) => key !== except)
      .map(([key, semanticId, quantity]) => {
        const value = quantity === 'dimensionless' ? state.plotValues[key] : toDisplay(quantity, state.plotValues[key]);
        const unit = quantity === 'dimensionless' ? '' : ` ${unitLabel(quantity)}`;
        return `<span class="nowrap">${MathDisplay.symbol(semanticSymbol(semanticId))} = ${formatNumber(value)}${unit}</span>`;
      }).join(', ');
  }

  function plotStateMetadata(values = state.plotValues) {
    return {
      ion_density_m3:values.ni,
      magnetic_field_T:values.B,
      electron_temperature_eV:values.Te,
      ion_temperature_eV:values.Ti,
      bulk_speed_m_s:values.V,
      ion_charge_state:values.Z,
      ion_to_proton_mass_ratio:values.mu,
    };
  }

  function renderPlotPresets() {
    $('plotPresetSelect').innerHTML = presets.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
  }

  function renderPlotStateInputs() {
    const massRatio = semanticSymbol(PlotRegistry.stateSemanticIds.mu);
    const massRatioLabel = document.querySelector('[data-plot-mass-ratio-label]');
    const massRatioSymbol = document.querySelector('[data-plot-mass-ratio-symbol]');
    const massRatioRelation = document.querySelector('[data-plot-mass-ratio-relation]');
    if (!massRatioLabel || !massRatioSymbol || !massRatioRelation) throw new Error('Plot mass-ratio presentation is missing');
    massRatioLabel.textContent = massRatio.canonicalName;
    massRatioSymbol.innerHTML = MathDisplay.symbol(massRatio);
    massRatioRelation.innerHTML = MathDisplay.inline('m_i/m_p');
    document.querySelectorAll('[data-plot-symbol]').forEach(element => {
      element.innerHTML = MathDisplay.symbol(semanticSymbol(PlotRegistry.stateSemanticIds[element.dataset.plotSymbol]));
    });
    document.querySelector('[data-plot-neutrality]').innerHTML = MathDisplay.inline('n_e=Z n_i');
    for (const definition of plotInputDefinitions) {
      const input = $(definition.id);
      const value = definition.quantity === 'dimensionless' ? state.plotValues[definition.key] : toDisplay(definition.quantity,state.plotValues[definition.key]);
      input.value = Number.isFinite(value) ? Number(value.toPrecision(10)) : '';
      if (definition.unitId) $(definition.unitId).textContent = unitLabel(definition.quantity);
    }
    renderSweepRangeInputs();
  }

  function readPlotStateInput(event) {
    const definition = plotInputDefinitions.find(item => item.id === event.target.id);
    if (!definition) return;
    const displayed = Number(event.target.value);
    if (event.target.value.trim() === '' || !Number.isFinite(displayed)) return;
    const canonical = definition.quantity === 'dimensionless' ? displayed : toCanonical(definition.quantity,displayed);
    state.plotValues[definition.key] = canonical; // renderPlots says when a value is not possible
    $('plotPresetSelect').value = 'none';
    showPlotOrigin('');
    schedulePlotRender();
  }

  function applyPlotPreset() {
    const preset = presets.find(item => item.id === $('plotPresetSelect').value);
    if (!preset || preset.id === 'none') return;
    showPlotOrigin('');
    for (const key of ['ni','B','Te','Ti','V','Z','mu']) {
      if (Object.prototype.hasOwnProperty.call(preset.values,key)) state.plotValues[key] = preset.values[key];
    }
    renderPlotStateInputs();
    renderPlots();
  }

  function resetPlotState() {
    state.plotValues = { ...PlotRegistry.defaultState };
    showPlotOrigin('');
    state.plotSweep = { variable:'ni', min:0.1e6, max:100e6, spacing:'log', family:'length', outputs:['lambdaDe','de','di'], yScale:'log' };
    $('plotPresetSelect').value = 'none';
    renderPlotControls();
    renderPlotStateInputs();
    renderPlots();
  }

  function schedulePlotRender() {
    cancelAnimationFrame(schedulePlotRender.frame);
    schedulePlotRender.frame = requestAnimationFrame(renderPlots);
  }

  function niceLinearTicks(minimum, maximum, count = 5) {
    if (minimum === maximum) return [minimum];
    const span = maximum - minimum;
    const rough = span / Math.max(1,count - 1);
    const power = 10 ** Math.floor(Math.log10(Math.abs(rough)));
    const fraction = rough / power;
    const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
    const step = niceFraction * power;
    const start = Math.floor(minimum / step) * step;
    const end = Math.ceil(maximum / step) * step;
    const ticks = [];
    for (let value = start, guard = 0; value <= end + step * 0.5 && guard < 20; value += step, guard += 1) ticks.push(Number(value.toPrecision(12)));
    return ticks;
  }

  function logTicks(minimum, maximum, maximumTicks = 7) {
    const low = Math.floor(Math.log10(minimum));
    const high = Math.ceil(Math.log10(maximum));
    const span = high - low;
    const step = Math.max(1,Math.ceil(span / Math.max(1,maximumTicks - 1)));
    const ticks = [];
    for (let exponent = low; exponent <= high; exponent += step) ticks.push(10 ** exponent);
    if (ticks[ticks.length - 1] < maximum && high % step !== low % step) ticks.push(10 ** high);
    return ticks;
  }

  function rangeWithPadding(values, logarithmic) {
    const finite = values.filter(Number.isFinite).filter(value => !logarithmic || value > 0);
    if (!finite.length) throw new RangeError(logarithmic ? 'No positive values are available for a logarithmic axis.' : 'No finite values are available to plot.');
    let minimum = Math.min(...finite), maximum = Math.max(...finite);
    if (minimum === maximum) {
      if (logarithmic) { minimum /= 2; maximum *= 2; }
      else { const pad = Math.abs(minimum || 1) * 0.15; minimum -= pad; maximum += pad; }
    } else if (logarithmic) {
      const low = Math.log10(minimum), high = Math.log10(maximum), pad = (high - low) * 0.05;
      minimum = 10 ** (low - pad); maximum = 10 ** (high + pad);
    } else {
      const pad = (maximum - minimum) * 0.06;
      minimum -= pad; maximum += pad;
    }
    return { minimum, maximum };
  }

  function axisTransform(minimum, maximum, start, end, logarithmic) {
    const low = logarithmic ? Math.log10(minimum) : minimum;
    const high = logarithmic ? Math.log10(maximum) : maximum;
    return value => {
      const transformed = logarithmic ? Math.log10(value) : value;
      return start + (transformed - low) / (high - low) * (end - start);
    };
  }

  function hierarchySvg(title, description, metrics, quantity, width = 560, colors = plotColors.light) {
    const rowHeight = 44, top = 14, bottom = 58, left = 62, right = 22;
    const height = top + bottom + metrics.length * rowHeight;
    const displayRows = metrics.map(item => ({ ...item, displayValue:toDisplay(quantity,item.value) }));
    const rawValues = displayRows.map(item => item.displayValue).filter(value => Number.isFinite(value) && value > 0);
    const minimum = 10 ** Math.floor(Math.log10(Math.min(...rawValues)));
    const maximum = 10 ** Math.ceil(Math.log10(Math.max(...rawValues)));
    const x = axisTransform(minimum,maximum,left,width-right,true);
    const ticks = logTicks(minimum,maximum,width < 460 ? 5 : 7).filter(tick => tick >= minimum && tick <= maximum);
    const unit = unitLabel(quantity);
    const stateMeta = escapeXml(JSON.stringify({ type:'characteristic-scale hierarchy', quantity, state:plotStateMetadata() }));
    const base = height - bottom;
    const grid = ticks.map(tick => {
      const position = x(tick);
      return `<line x1="${position.toFixed(2)}" y1="${top}" x2="${position.toFixed(2)}" y2="${base}" stroke="${colors.grid}"/><text x="${position.toFixed(2)}" y="${base+21}" text-anchor="middle" fill="${colors.text}" font-size="14">${escapeXml(tickLabel(tick))}</text>`;
    }).join('');
    const rows = displayRows.map((item,index) => {
      const y = top + index * rowHeight + rowHeight / 2;
      const position = x(item.displayValue);
      const toLeft = position > width - right - 95;
      return `<line x1="${left}" y1="${y.toFixed(2)}" x2="${position.toFixed(2)}" y2="${y.toFixed(2)}" stroke="${colors.series[0]}" stroke-width="2" stroke-opacity="0.35"/><text x="${left-12}" y="${(y+5).toFixed(2)}" text-anchor="end" fill="${colors.text}" font-size="17">${plotSymbol(item.semanticId,17)}</text><circle cx="${position.toFixed(2)}" cy="${y.toFixed(2)}" r="5.5" fill="${colors.series[0]}"/><text x="${(position+(toLeft?-11:11)).toFixed(2)}" y="${(y+(toLeft?-8:5)).toFixed(2)}" text-anchor="${toLeft?'end':'start'}" fill="${colors.text}" font-size="14" stroke="${colors.surface}" stroke-width="4" paint-order="stroke">${escapeXml(formatNumber(item.displayValue,4))}</text>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="${plotFont}" role="img" aria-label="${escapeXml(title)}"><title>${escapeXml(title)}</title><desc>${escapeXml(description)}</desc><metadata>${stateMeta}</metadata><rect width="${width}" height="${height}" fill="${colors.surface}"/>${grid}${rows}<line x1="${left}" y1="${base}" x2="${width-right}" y2="${base}" stroke="${colors.axis}"/><text x="${(left+width-right)/2}" y="${height-10}" text-anchor="middle" fill="${colors.text}" font-size="14">${quantity === 'frequency' ? 'Frequency' : 'Length'} (${escapeXml(unit)})</text></svg>`;
  }

  function tickLabel(tick) {
    const label = tick === 1e4 ? '1 × 10⁴' : formatNumber(tick,3);
    return label.startsWith('1 × ') ? label.slice(4) : label;
  }

  function hierarchyCsv(metrics, quantity) {
    const unit = unitLabel(quantity);
    const factor = quantityDef(quantity).factor;
    const meta = plotStateMetadata();
    const headers = ['name','symbol','display_value','display_unit','canonical_si_value','canonical_si_unit',...Object.keys(meta)];
    const canonicalUnit = canonicalUnitLabel(quantity);
    const rows = metrics.map(item => [item.label,item.symbol,item.value*factor,unit,item.value,canonicalUnit,...Object.values(meta)]);
    return [headers,...rows].map(row => row.map(csvCell).join(',')).join('\n');
  }

  function hierarchyTable(metrics, quantity) {
    const unit = unitLabel(quantity);
    return `<table class="plot-data-table"><thead><tr><th>Quantity</th><th>Symbol</th><th>Value (${unit})</th></tr></thead><tbody>${metrics.map(item => `<tr><td>${item.label}</td><td>${MathDisplay.symbol(semanticSymbol(item.semanticId))}</td><td>${formatNumber(toDisplay(quantity,item.value),6)}</td></tr>`).join('')}</tbody></table>`;
  }

  function renderHierarchyPlots() {
    const frequencyMetrics = PlotRegistry.evaluateMany(PlotRegistry.hierarchy.frequencies,state.plotValues);
    const lengthMetrics = PlotRegistry.evaluateMany(PlotRegistry.hierarchy.lengths,state.plotValues);
    const colors = plotColors[state.theme] || plotColors.light;
    const figures = {
      frequency:['Characteristic frequencies','Plasma frequencies of the chosen state on a logarithmic scale.',frequencyMetrics,'frequency'],
      length:['Characteristic lengths','Debye, gyroradius and inertial lengths of the chosen state on a logarithmic scale.',lengthMetrics,'length'],
    };
    $('frequencyHierarchyPlot').innerHTML = hierarchySvg(...figures.frequency,plotWidth('frequencyHierarchyPlot',270,620),colors);
    $('lengthHierarchyPlot').innerHTML = hierarchySvg(...figures.length,plotWidth('lengthHierarchyPlot',270,620),colors);
    $('frequencyHierarchyTable').innerHTML = hierarchyTable(frequencyMetrics,'frequency');
    $('lengthHierarchyTable').innerHTML = hierarchyTable(lengthMetrics,'length');
    state.plotCache.hierarchy = {
      frequency:{ svg:hierarchySvg(...figures.frequency), csv:hierarchyCsv(frequencyMetrics,'frequency') },
      length:{ svg:hierarchySvg(...figures.length), csv:hierarchyCsv(lengthMetrics,'length') },
    };
  }

  function renderPlotControls() {
    $('sweepVariable').innerHTML = PlotRegistry.variables.map(variable => `<option value="${variable.key}">${variable.label}</option>`).join('');
    $('sweepVariable').value = state.plotSweep.variable;
    $('sweepSpacing').value = state.plotSweep.spacing;
    $('sweepYScale').value = state.plotSweep.yScale;
    $('plotFamily').innerHTML = PlotRegistry.familyOrder.map(family => `<option value="${family}">${PlotRegistry.familyLabels[family]}</option>`).join('');
    $('plotFamily').value = state.plotSweep.family;
    renderOutputSelectors();
  }

  function renderOutputSelectors() {
    const familyMetrics = PlotRegistry.metrics.filter(metric => metric.family === state.plotSweep.family);
    const optionMarkup = (selected,allowNone) => `${allowNone?'<option value="">None</option>':''}${familyMetrics.map(metric => `<option value="${metric.id}"${metric.id===selected?' selected':''}>${metric.label}</option>`).join('')}`;
    $('plotOutput1').innerHTML = optionMarkup(state.plotSweep.outputs[0] || familyMetrics[0]?.id,false);
    $('plotOutput2').innerHTML = optionMarkup(state.plotSweep.outputs[1] || '',true);
    $('plotOutput3').innerHTML = optionMarkup(state.plotSweep.outputs[2] || '',true);
    state.plotSweep.outputs = [$('plotOutput1').value,$('plotOutput2').value,$('plotOutput3').value].filter(Boolean);
  }

  function currentSweepVariable() {
    return PlotRegistry.variables.find(variable => variable.key === state.plotSweep.variable) || PlotRegistry.variables[0];
  }

  function renderSweepRangeInputs() {
    if (!$('sweepMin')) return;
    const variable = currentSweepVariable();
    $('sweepMin').value = Number(toDisplay(variable.quantity,state.plotSweep.min).toPrecision(10));
    $('sweepMax').value = Number(toDisplay(variable.quantity,state.plotSweep.max).toPrecision(10));
    $('sweepMinUnit').textContent = unitLabel(variable.quantity);
    $('sweepMaxUnit').textContent = unitLabel(variable.quantity);
  }

  function resetSweepRangeForVariable() {
    const variable = currentSweepVariable();
    let center = state.plotValues[variable.key];
    if (variable.key === 'V' && center <= 0) center = 400e3;
    state.plotSweep.min = center / 10;
    state.plotSweep.max = center * 10;
    if (variable.key === 'V' && state.plotSweep.spacing === 'linear') state.plotSweep.min = 0;
    renderSweepRangeInputs();
  }

  function readSweepControls() {
    state.plotSweep.variable = $('sweepVariable').value;
    state.plotSweep.spacing = $('sweepSpacing').value;
    state.plotSweep.family = $('plotFamily').value;
    state.plotSweep.yScale = $('sweepYScale').value;
    const variable = currentSweepVariable();
    state.plotSweep.min = toCanonical(variable.quantity,Number($('sweepMin').value));
    state.plotSweep.max = toCanonical(variable.quantity,Number($('sweepMax').value));
    state.plotSweep.outputs = [$('plotOutput1').value,$('plotOutput2').value,$('plotOutput3').value].filter(Boolean);
    state.plotSweep.outputs = [...new Set(state.plotSweep.outputs)];
  }

  function sampleRange(minimum,maximum,spacing,count = 81) {
    if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || maximum <= minimum) throw new RangeError('“To” must be larger than “From”.');
    if (spacing === 'log') {
      if (minimum <= 0) throw new RangeError('A logarithmic scale needs a “From” value above zero.');
      const low = Math.log10(minimum), high = Math.log10(maximum);
      return Array.from({length:count},(_,index)=>10 ** (low + (high-low)*index/(count-1)));
    }
    return Array.from({length:count},(_,index)=>minimum + (maximum-minimum)*index/(count-1));
  }

  function linePlotSvg(data, variable, outputs, xScale, yScale, width = 980, colors = plotColors.light) {
    const narrow = width < 640;
    const legendRow = 24, right = narrow ? 16 : 26, bottom = 62;
    const top = 16 + outputs.length * legendRow;
    const height = top + bottom + (narrow ? 270 : 350);
    const xValues = data.map(row => toDisplay(variable.quantity,row.x));
    const allY = data.flatMap(row => row.values.map(item => toDisplay(item.quantity,item.value)));
    const xLog = xScale === 'log', yLog = yScale === 'log';
    const xRange = { minimum:Math.min(...xValues), maximum:Math.max(...xValues) };
    const yRange = rangeWithPadding(allY,yLog);
    const yTicks = (yLog ? fullLogTicks(yRange.minimum,yRange.maximum,7) : niceLinearTicks(yRange.minimum,yRange.maximum,6)).filter(tick => tick >= yRange.minimum && tick <= yRange.maximum);
    // Room for the longest number on the vertical axis, and for its title.
    const left = Math.max(narrow ? 58 : 74, 36 + 8 * Math.max(...yTicks.map(tick => tickLabel(tick).length)));
    const x = axisTransform(xRange.minimum,xRange.maximum,left,width-right,xLog);
    const y = axisTransform(yRange.minimum,yRange.maximum,height-bottom,top,yLog);
    const inside = range => tick => tick >= range.minimum * (1 - 1e-9) && tick <= range.maximum * (1 + 1e-9);
    const xTicks = (xLog ? fullLogTicks(xRange.minimum,xRange.maximum,narrow ? 5 : 8) : niceLinearTicks(xRange.minimum,xRange.maximum,narrow ? 4 : 7)).filter(inside(xRange));
    const text = (content,attributes) => `<text fill="${colors.text}" ${attributes}>${content}</text>`;
    const xGrid = xTicks.map(tick => `<line x1="${x(tick).toFixed(2)}" y1="${top}" x2="${x(tick).toFixed(2)}" y2="${height-bottom}" stroke="${colors.grid}"/>${text(escapeXml(tickLabel(tick)),`x="${Math.min(x(tick),width-3-4*tickLabel(tick).length).toFixed(2)}" y="${height-bottom+21}" text-anchor="middle" font-size="14"`)}`).join('');
    const yGrid = yTicks.map(tick => `<line x1="${left}" y1="${y(tick).toFixed(2)}" x2="${width-right}" y2="${y(tick).toFixed(2)}" stroke="${colors.grid}"/>${text(escapeXml(tickLabel(tick)),`x="${left-8}" y="${(y(tick)+4.5).toFixed(2)}" text-anchor="end" font-size="14"`)}`).join('');
    const dash = ['', '9 5', '3 5'];
    const stroke = index => `stroke="${colors.series[index]}" stroke-width="2.25"${dash[index]?` stroke-dasharray="${dash[index]}"`:''}`;
    const paths = outputs.map((output,seriesIndex) => {
      let pen = 'M';
      const path = data.map(row => {
        const item = row.values.find(value => value.id === output.id);
        const displayY = item ? toDisplay(output.quantity,item.value) : NaN;
        if (!Number.isFinite(displayY) || (yLog && displayY <= 0)) { pen = 'M'; return ''; }
        const point = `${pen}${x(toDisplay(variable.quantity,row.x)).toFixed(2)},${y(displayY).toFixed(2)}`;
        pen = 'L';
        return point;
      }).filter(Boolean).join(' ');
      return `<path d="${path}" fill="none" stroke-linejoin="round" ${stroke(seriesIndex)}/>`;
    }).join('');
    const legend = outputs.map((output,index) => {
      const row = 18 + index * legendRow;
      const start = narrow ? 4 : left;
      return `<line x1="${start}" y1="${row}" x2="${start+30}" y2="${row}" ${stroke(index)}/>${text(`${plotSymbol(output.semanticId,17)}<tspan dx="8">${escapeXml(output.label)}</tspan>`,`x="${start+38}" y="${row+5}" font-size="14"`)}`;
    }).join('');
    const withUnit = (label,quantity) => { const unit = unitLabel(quantity); return escapeXml(unit && unit !== 'dimensionless' ? `${label} (${unit})` : label); };
    const yNames = { frequency:'Frequency', length:'Length', speed:'Speed', dimensionless:'Value', pressure:'Pressure' };
    const metadata = escapeXml(JSON.stringify({ type:'parameter-dependence sweep', varied_variable:variable.key, x_scale:xScale, y_scale:yScale, outputs:outputs.map(item=>item.id), baseline_state:plotStateMetadata() }));
    const title = `${outputs.map(item=>item.label).join(', ')} against ${variable.label.toLowerCase()}`;
    const middle = (top+height-bottom)/2;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="${plotFont}" role="img" aria-label="${escapeXml(title)}" data-left="${left}" data-right="${width-right}" data-top="${top}" data-base="${height-bottom}"><title>${escapeXml(title)}</title><desc>All other values are held fixed.</desc><metadata>${metadata}</metadata><rect width="${width}" height="${height}" fill="${colors.surface}"/>${xGrid}${yGrid}<path d="M${left},${top}V${height-bottom}H${width-right}" fill="none" stroke="${colors.axis}"/>${paths}${legend}${text(withUnit(variable.label,variable.quantity),`x="${(left+width-right)/2}" y="${height-12}" text-anchor="middle" font-size="14"`)}${text(withUnit(yNames[state.plotSweep.family],outputs[0].quantity),`x="15" y="${middle}" text-anchor="middle" font-size="14" transform="rotate(-90 15 ${middle})"`)}</svg>`;
  }

  // Powers of ten, with steps between them when the range is short.
  function fullLogTicks(minimum, maximum, maximumTicks) {
    if (Math.log10(maximum / minimum) > 1.99) return logTicks(minimum,maximum,maximumTicks);
    const choices = [[1,2,5],[1,3],[1]].map(steps => {
      const ticks = [];
      for (let exponent = Math.floor(Math.log10(minimum)); exponent <= Math.ceil(Math.log10(maximum)); exponent += 1) {
        for (const step of steps) ticks.push(Number((step * 10 ** exponent).toPrecision(3)));
      }
      return ticks.filter(tick => tick >= minimum && tick <= maximum);
    });
    return choices.find(ticks => ticks.length <= maximumTicks && ticks.length > 1) || choices[0];
  }

  // Moving over the plot shows the values at the nearest calculated point.
  function bindSweepReadout(rows, variable, outputs) {
    const host = $('sweepPlot'), svg = host.querySelector('svg');
    const box = document.createElement('div');
    box.className = 'plot-readout';
    box.hidden = true;
    const line = document.createElementNS('http://www.w3.org/2000/svg','line');
    const edge = name => Number(svg.dataset[name]);
    line.setAttribute('y1',edge('top')); line.setAttribute('y2',edge('base'));
    line.setAttribute('class','plot-crosshair'); line.setAttribute('visibility','hidden');
    svg.append(line);
    host.append(box);
    const log = state.plotSweep.spacing === 'log';
    const at = axisTransform(toDisplay(variable.quantity,rows[0].x),toDisplay(variable.quantity,rows[rows.length-1].x),edge('left'),edge('right'),log);
    const positions = rows.map(row => at(toDisplay(variable.quantity,row.x)));
    const hide = () => { box.hidden = true; line.setAttribute('visibility','hidden'); };
    const show = event => {
      const frame = svg.getBoundingClientRect();
      const scale = svg.viewBox.baseVal.width / frame.width;
      const pointer = (event.clientX - frame.left) * scale;
      if (pointer < edge('left') - 8 || pointer > edge('right') + 8) { hide(); return; }
      const index = positions.reduce((best,position,i) => Math.abs(position-pointer) < Math.abs(positions[best]-pointer) ? i : best,0);
      const reading = (semanticId,quantity,value) => {
        const unit = unitLabel(quantity);
        return `<span>${MathDisplay.symbol(semanticSymbol(semanticId))} = <strong>${formatNumber(toDisplay(quantity,value),4)}</strong>${unit && unit !== 'dimensionless' ? ` ${escapeXml(unit)}` : ''}</span>`;
      };
      box.innerHTML = reading(variable.semanticId,variable.quantity,rows[index].x) + outputs.map(output => reading(output.semanticId,output.quantity,rows[index].values.find(value => value.id === output.id).value)).join('');
      box.hidden = false;
      line.setAttribute('x1',positions[index]); line.setAttribute('x2',positions[index]); line.setAttribute('visibility','visible');
      const place = positions[index] / scale;
      box.style.left = `${place > frame.width / 2 ? Math.max(0,place - box.offsetWidth - 12) : place + 12}px`;
      box.style.top = `${edge('top') / scale + 8}px`;
    };
    svg.addEventListener('pointermove',show);
    svg.addEventListener('pointerdown',show);
    svg.addEventListener('pointerleave',hide);
  }

  function sweepCsv(data,variable,outputs) {
    const metadataKeys = { ni:'ion_density_m3', B:'magnetic_field_T', Te:'electron_temperature_eV', Ti:'ion_temperature_eV', V:'bulk_speed_m_s' };
    const meta = plotStateMetadata();
    delete meta[metadataKeys[variable.key]];
    const headers = ['varied_input','varied_symbol','display_value','display_unit','canonical_value','canonical_unit'];
    for (const output of outputs) headers.push(`${output.id}_display_value`,`${output.id}_display_unit`,`${output.id}_canonical_si_value`,`${output.id}_canonical_si_unit`);
    headers.push(...Object.keys(meta).map(key=>`fixed_${key}`));
    const rows = data.map(row => {
      const values = [variable.label,variable.symbol,toDisplay(variable.quantity,row.x),unitLabel(variable.quantity),row.x,canonicalUnitLabel(variable.quantity)];
      for (const output of outputs) {
        const item = row.values.find(value=>value.id===output.id);
        values.push(item ? toDisplay(output.quantity,item.value) : '',unitLabel(output.quantity),item ? item.value : '',canonicalUnitLabel(output.quantity));
      }
      values.push(...Object.values(meta));
      return values;
    });
    return [headers,...rows].map(row=>row.map(csvCell).join(',')).join('\n');
  }

  function sweepDataTable(data,variable,outputs) {
    const column = item => { const unit = unitLabel(item.quantity); return `<th>${MathDisplay.symbol(semanticSymbol(item.semanticId))}${unit && unit !== 'dimensionless' ? ` (${unit})` : ''}</th>`; };
    const head = `<tr>${[variable,...outputs].map(column).join('')}</tr>`;
    const body = data.map(row=>`<tr><td>${formatNumber(toDisplay(variable.quantity,row.x),6)}</td>${outputs.map(output=>{const item=row.values.find(value=>value.id===output.id);return `<td>${item?formatNumber(toDisplay(output.quantity,item.value),6):'—'}</td>`;}).join('')}</tr>`).join('');
    return `<table class="plot-data-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
  }

  function renderSweepPlot() {
    readSweepControls();
    if (!state.plotSweep.outputs.length) throw new RangeError('Choose at least one curve.');
    const outputs = state.plotSweep.outputs.map(id=>PlotRegistry.metricMap[id]).filter(Boolean);
    if (!outputs.length) throw new RangeError('The selected plotted quantities are unavailable.');
    if (outputs.some(output=>output.family!==state.plotSweep.family)) throw new RangeError('All plotted quantities must belong to the selected physical family.');
    const variable = currentSweepVariable();
    if (state.plotSweep.spacing === 'log' && state.plotSweep.min <= 0) throw new RangeError('A logarithmic scale needs a “From” value above zero.');
    if (variable.positive && state.plotSweep.min <= 0) throw new RangeError(`${variable.label} must stay above zero.`);
    const samples = sampleRange(state.plotSweep.min,state.plotSweep.max,state.plotSweep.spacing);
    const rows = samples.map(sample => {
      const values = { ...state.plotValues, [variable.key]:sample };
      return { x:sample, values:PlotRegistry.evaluateMany(outputs.map(output=>output.id),values) };
    });
    const nonPositive = rows.some(row=>row.values.some(item=>item.value<=0));
    if (state.plotSweep.yScale === 'log' && nonPositive) {
      $('sweepWarning').textContent = 'Zero and negative values cannot be shown on a logarithmic scale. Choose a linear vertical scale to see them.';
      $('sweepWarning').hidden = false;
    } else $('sweepWarning').hidden = true;
    const { spacing, yScale } = state.plotSweep;
    $('sweepPlot').innerHTML = linePlotSvg(rows,variable,outputs,spacing,yScale,plotWidth('sweepPlot',270,1080),plotColors[state.theme] || plotColors.light);
    bindSweepReadout(rows,variable,outputs);
    $('sweepDataTable').innerHTML = sweepDataTable(rows,variable,outputs);
    $('plotConfigSummary').innerHTML = `Held fixed: ${plotStateSummary(variable.key)}.`;
    state.plotCache.sweep = { svg:linePlotSvg(rows,variable,outputs,spacing,yScale), csv:sweepCsv(rows,variable,outputs) };
  }

  function plotErrorText(error) {
    const names = { ni:'Ion density', B:'Magnetic field', Te:'Electron temperature', Ti:'Ion temperature', V:'Bulk-flow speed', Z:'Ion charge state', mu:'Ion-to-proton mass ratio' };
    return `${String(error.message).replace(/^(ni|B|Te|Ti|V|Z|mu)\b/,key => names[key]).replace('must be greater than zero','must be above zero').replace('must be non-negative','cannot be negative').replace('must be a positive integer','must be a whole number above zero').replace(/\.$/,'')}. The plots still show the last valid values.`;
  }

  function renderPlots() {
    if (!$('plotsView')) return;
    try {
      PlotRegistry.canonicalState(state.plotValues);
      $('plotStateError').hidden = true;
      renderHierarchyPlots();
      renderSweepPlot();
    } catch (error) {
      $('plotStateError').textContent = plotErrorText(error);
      $('plotStateError').hidden = false;
    }
  }

  function renderPlotsPage() {
    renderPlotPresets();
    renderPlotControls();
    renderPlotStateInputs();
    renderPlots();
  }

  function bindPlotEvents() {
    plotInputDefinitions.forEach(definition => $(definition.id).addEventListener('input',readPlotStateInput));
    $('plotPresetSelect').addEventListener('change',applyPlotPreset);
    $('resetPlotState').addEventListener('click',resetPlotState);
    $('sweepVariable').addEventListener('change',event=>{state.plotSweep.variable=event.target.value;resetSweepRangeForVariable();schedulePlotRender();});
    $('sweepSpacing').addEventListener('change',event=>{state.plotSweep.spacing=event.target.value;if(event.target.value==='log'&&state.plotSweep.min<=0)resetSweepRangeForVariable();schedulePlotRender();});
    $('plotFamily').addEventListener('change',event=>{state.plotSweep.family=event.target.value;state.plotSweep.outputs=[...PlotRegistry.defaultSelections[state.plotSweep.family]];renderOutputSelectors();schedulePlotRender();});
    ['sweepMin','sweepMax'].forEach(id=>$(id).addEventListener('input',event=>{if(event.target.value.trim()!=='')schedulePlotRender();}));
    ['sweepYScale','plotOutput1','plotOutput2','plotOutput3'].forEach(id=>$(id).addEventListener('change',schedulePlotRender));
    $('explorer').addEventListener('toggle',()=>{if($('explorer').open)schedulePlotRender();});
    let plotViewWidth = window.innerWidth;
    window.addEventListener('resize',()=>{if(window.innerWidth!==plotViewWidth){if(state.view==='plots')schedulePlotRender();if(state.view==='data')spacecraft.render();}plotViewWidth=window.innerWidth;});
    $('frequencyCsv').addEventListener('click',()=>downloadTextFile('alfvenica-characteristic-frequencies.csv',state.plotCache.hierarchy.frequency.csv,'text/csv;charset=utf-8'));
    $('frequencySvg').addEventListener('click',()=>downloadTextFile('alfvenica-characteristic-frequencies.svg',state.plotCache.hierarchy.frequency.svg,'image/svg+xml;charset=utf-8'));
    $('lengthCsv').addEventListener('click',()=>downloadTextFile('alfvenica-characteristic-lengths.csv',state.plotCache.hierarchy.length.csv,'text/csv;charset=utf-8'));
    $('lengthSvg').addEventListener('click',()=>downloadTextFile('alfvenica-characteristic-lengths.svg',state.plotCache.hierarchy.length.svg,'image/svg+xml;charset=utf-8'));
    $('sweepCsv').addEventListener('click',()=>{if(state.plotCache.sweep)downloadTextFile('alfvenica-parameter-sweep.csv',state.plotCache.sweep.csv,'text/csv;charset=utf-8');});
    $('sweepSvg').addEventListener('click',()=>{if(state.plotCache.sweep)downloadTextFile('alfvenica-parameter-sweep.svg',state.plotCache.sweep.svg,'image/svg+xml;charset=utf-8');});
  }

  // Medians of a spacecraft interval become the plasma state of every calculator.
  function useInCalculators(values, withoutElectrons, scalesOf = '') {
    state.plasma.clear();
    values.forEach(([semanticId, value]) => rememberPlasmaValue(semanticId, value));
    if (scalesOf) { openScales(`Medians of ${scalesOf}.`); return; }
    setView('calculator');
    selectFormula(state.formulaId);
    showToast(withoutElectrons ? 'The medians are now in all calculators. The electron temperature was not measured: please enter your own.' : 'The medians are now in all calculators.');
  }
  // The page with all scales starts from the values that the calculators already have.
  function openScales(origin = 'These are your values from the calculators.') {
    const known = Object.entries(PlotRegistry.stateSemanticIds).filter(([, semanticId]) => state.plasma.has(semanticId));
    // Whatever is not known goes back to its example value, so nothing stays from an earlier interval.
    state.plotValues = { ...PlotRegistry.defaultState, ...Object.fromEntries(known.map(([key, semanticId]) => [key, state.plasma.get(semanticId)])) };
    $('plotPresetSelect').value = 'none';
    setView('plots');
    const names = { ni:'ion density', B:'magnetic field', Te:'electron temperature', Ti:'ion temperature', V:'flow speed' };
    const missing = Object.keys(names).filter(key => !known.some(([item]) => item === key)).map(key => names[key]);
    if (known.some(([key]) => names[key])) {
      const list = missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}` : missing[0];
      showPlotOrigin(`${origin}${missing.length ? ` The ${list} ${missing.length > 1 ? 'are' : 'is'} not known: the ${missing.length > 1 ? 'values' : 'value'} below ${missing.length > 1 ? 'are examples' : 'is an example'}, so please enter your own.` : ''}`);
    }
  }
  function showPlotOrigin(text) { $('plotOrigin').textContent = text; $('plotOrigin').hidden = !text; }
  function hellingerContour(id, beta) {
    try { return formulaById(`hellinger-${id}`).calculate({ beta, A:1 })[0].value; } catch { return NaN; }
  }
  const spacecraft = window.AlfvenicaSpacecraftPage.create({
    $, escapeXml, toDisplay, unitLabel, formatNumber, plotSymbol, plotSymbolFont, plotColors, plotFont, plotWidth, copyText, downloadTextFile, showToast, useInCalculators,
    axisTransform, rangeWithPadding, niceLinearTicks, fullLogTicks, tickLabel, meta:Meta, hellinger:hellingerContour,
    symbolHtml: semanticId => MathDisplay.symbol(semanticSymbol(semanticId)), theme: () => state.theme, recallWay: () => storage.get('alfvenica-way', ''), keepWay: way => storage.set('alfvenica-way', way), updateUrl: () => updateViewUrl('data', 'replace'),
  });

  function viewFromUrl() {
    const view = new URLSearchParams(location.search).get('view');
    if (view === 'validation') return 'about'; // links to the former Validation page
    if (validViews.has(view)) return view;
    if (formulaById(location.hash.slice(1))) return 'calculator'; // the address of a calculator is /#name
    return location.hash ? state.view : 'data';
  }

  function updateViewUrl(view, mode = 'push') {
    const url = new URL(location.href);
    ['sc', 'from', 'to', 'rows', 'show', 'w1', 'w2', 'with', 'shift'].forEach(name => url.searchParams.delete(name));
    if (view === 'data') Object.entries(spacecraft.urlParameters()).forEach(([name, value]) => url.searchParams.set(name, value));
    if (view === 'calculator') {
      url.searchParams.delete('view');
      url.hash = state.formulaId || '';
    } else {
      url.searchParams.set('view', view);
      url.hash = '';
    }
    const next = `${url.pathname}${url.search.replaceAll('%3A', ':')}${url.hash}`;
    const current = `${location.pathname}${location.search}${location.hash}`;
    if (next === current) return;
    history[mode === 'replace' ? 'replaceState' : 'pushState'](null, '', next);
  }

  // Pages outside the menu: where each one leads back to, and how far down that page was.
  const parents = { wind:'data', examples:'plots', plots:'calculator' };
  const places = {};
  const menuPage = view => parents[view] ? menuPage(parents[view]) : view;
  function goBack() {
    const parent = parents[state.view];
    setView(parent, { scroll:false });
    window.scrollTo({ top: places[parent] || 0, behavior: 'instant' });
  }

  function setView(view, { updateUrl = true, scroll = true } = {}) {
    if (!validViews.has(view)) view = 'data';
    if (view !== state.view) places[state.view] = window.scrollY;
    if (view === 'plots' && (state.view === 'data' || state.view === 'calculator')) parents.plots = state.view;
    state.view = view;
    if (view !== 'calculator') closeSearchSuggestions();
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.dataset.viewSection === view || v.id === `${view}View`));
    document.querySelectorAll('.nav-button').forEach(b => b.classList.toggle('active', b.dataset.view === menuPage(view)));
    $('plotsView').querySelector('[data-back]').textContent = parents.plots === 'data' ? '← Back to Spacecraft data' : '← Back to the calculator';
    if (view === 'plots') renderPlotsPage();
    if (view === 'examples') renderExamples();
    if (view === 'data') spacecraft.render();
    if (view === 'notation') renderNotation();
    if (updateUrl) updateViewUrl(view);
    if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderExamples() {
    $('exampleGrid').innerHTML = examples.map(example => {
      const q = P.plasmaState(example.state);
      const row = (semanticId, quantity, value) => {
        const shown = formatQuantity(quantity, value);
        return `<tr><td>${semanticSymbol(semanticId).canonicalName}</td><td>${MathDisplay.symbol(semanticSymbol(semanticId))} = ${shown.value}${shown.unit ? ` ${shown.unit}` : ''}</td></tr>`;
      };
      const given = [
        ['ion-number-density', 'density', example.state.niCm3 * 1e6], ['magnetic-field-magnitude', 'magneticField', example.state.BnT * 1e-9],
        ['electron-temperature', 'temperature', example.state.TeEv], ['ion-temperature', 'temperature', example.state.TiEv],
        ['bulk-flow-speed', 'speed', example.state.VswKms * 1e3],
      ].map(([semanticId, quantity, value]) => `<span class="nowrap">${MathDisplay.symbol(semanticSymbol(semanticId))} = ${formatNumber(toDisplay(quantity, value))} ${unitLabel(quantity)}</span>`).join(', ');
      const table = [
        row('ion-cyclotron-frequency', 'frequency', q.fci), row('ion-inertial-length', 'length', q.di),
        row('ion-gyroradius', 'length', q.rhoI), row('ion-sound-gyroradius', 'length', q.rhoS),
        row('total-electron-ion-plasma-beta', 'dimensionless', q.betaTotal), row('alfven-mach-number', 'dimensionless', q.machA),
      ].join('');
      return `<article class="card example-card"><h2>${example.title}</h2><p>${example.description}</p><p class="example-given">${given}</p><table class="example-table"><tbody>${table}</tbody></table><button class="button" type="button" data-example-preset="${example.preset}">Use these values</button></article>`;
    }).join('');
    $('exampleGrid').querySelectorAll('[data-example-preset]').forEach(button => button.addEventListener('click', () => {
      setView('calculator');
      selectFormula('kinetic-break-frequencies');
      $('presetSelect').value = button.dataset.examplePreset;
      applyPreset();
    }));
  }

  // The tables of the documentation come from the program itself, so they always agree with it.
  function renderDocs() {
    $('docsSources').innerHTML = spacecraft.sourceTable();
    $('docsEquations').innerHTML = `<table class="craft-table docs-equations"><thead><tr><th>Quantity</th><th>Equation</th></tr></thead><tbody>${[
      ['Proton beta', 'species-beta'], ['Alfvén speed', 'alfven-speed'], ['Mach numbers', 'mach-numbers'], ['Proton gyrofrequency', 'ion-gyrofrequency'], ['Proton inertial length', 'ion-inertial-length'], ['Proton gyroradius', 'ion-gyroradius'],
    ].map(([name, id]) => `<tr><td><a href="?view=calculator#${id}" data-formula="${id}">${name}</a></td><td><div class="docs-equation">${MathDisplay.equation(formulaById(id))}</div></td></tr>`).join('')}</tbody></table>`;
    $('docsEquations').querySelectorAll('[data-formula]').forEach(link => link.addEventListener('click', event => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      selectFormula(link.dataset.formula, false);
      setView('calculator');
    }));
  }

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    $('themeToggle').textContent = state.theme === 'light' ? 'Dark' : 'Light';
    document.querySelector('meta[name="theme-color"]').setAttribute('content', state.theme === 'light' ? '#f7f6f2' : '#0e171f');
  }

  function init() {
    applyTheme();
    $('unitSystem').value = state.unitSystem;
    state.formulaId = location.hash.slice(1) && formulaById(location.hash.slice(1)) ? location.hash.slice(1) : 'total-beta';
    state.view = viewFromUrl();
    renderCategories();
    renderPresets();
    renderFormulaList();
    renderFormula();
    renderPlotPresets();
    renderPlotControls();
    renderPlotStateInputs();
    bindPlotEvents();
    window.AlfvenicaWindWorkbench.init();
    spacecraft.bind();
    renderDocs();
    document.querySelector('[data-symbol-glossary-search]').addEventListener('input', renderSymbolGlossary);
    setView(state.view, { updateUrl: false, scroll: false });
    if (state.view === 'data') spacecraft.openFromUrl(location.search);
    // The address of a section of the documentation.
    if (state.view === 'docs' && /^#docs-[a-z]+$/.test(location.hash)) {
      const toSection = () => $(location.hash.slice(1))?.scrollIntoView();
      toSection();
      document.fonts?.ready.then(toSection); // the text moves once more when its font has arrived
    }

    $('formulaSearch').addEventListener('input', event => {
      state.search = event.target.value;
      if (state.search.trim() && state.category !== 'All formulas') {
        state.category = 'All formulas';
        renderCategories();
      }
      renderFormulaList();
      renderSearchSuggestions();
    });
    $('formulaSearch').addEventListener('focus', renderSearchSuggestions);
    $('formulaSearch').addEventListener('keydown', onSearchKeydown);
    $('categorySelect').addEventListener('change', e => { state.category = e.target.value; renderCategories(); renderFormulaList(); });
    $('unitSystem').addEventListener('change', e => { state.unitSystem = Units.hasSystem(e.target.value) ? e.target.value : 'space'; storage.set('alfvenica-units', state.unitSystem); renderFormula(); renderPlotStateInputs(); if (state.view === 'plots') renderPlots(); if (state.view === 'examples') renderExamples(); if (state.view === 'data') spacecraft.render(); if (state.view === 'notation') renderNotation(); });
    $('themeToggle').addEventListener('click', () => { state.theme = state.theme === 'light' ? 'dark' : 'light'; storage.set('alfvenica-theme', state.theme); applyTheme(); if (state.view === 'plots') renderPlots(); if (state.view === 'data') spacecraft.render(); });
    $('resetInputs').addEventListener('click', resetInputs);
    $('presetSelect').addEventListener('change', applyPreset);
    $('browseToggle').addEventListener('click', () => setBrowseOpen(!$('browsePanel').classList.contains('open')));
    $('copyResults').addEventListener('click', copyResults);
    $('copyLatex').addEventListener('click', copyLatex);
    document.querySelector('[data-download-calculation-record]').addEventListener('click', downloadCalculationRecord);
    $('copyCitation').addEventListener('click', copyCitation);
    $('copyBibtex').addEventListener('click', copyBibtex);
    $('openScales').addEventListener('click', () => openScales());
    $('brandButton').addEventListener('click', () => setView('data'));
    document.querySelectorAll('.nav-button').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
    document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', goBack));
    // Links between pages of the toolkit do not load it again, so data and values stay. A new tab works as usual.
    document.querySelectorAll('a[href^="?view="]:not([data-formula])').forEach(link => link.addEventListener('click', event => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      setView(new URLSearchParams(link.getAttribute('href')).get('view'));
    }));
    window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (formulaById(id)) selectFormula(id, false); });
    window.addEventListener('popstate', () => {
      const id = location.hash.slice(1);
      if (formulaById(id)) selectFormula(id, false);
      setView(viewFromUrl(), { updateUrl: false, scroll: false });
      if (state.view === 'data') spacecraft.openFromUrl(location.search);
    });
    document.addEventListener('pointerdown', event => {
      if (!event.target.closest('.global-search')) closeSearchSuggestions();
    });
    document.addEventListener('keydown', e => {
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) {
        e.preventDefault();
        if (state.view !== 'calculator') setView('calculator');
        requestAnimationFrame(() => $('formulaSearch').focus());
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
}());
