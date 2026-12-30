/* Draws formulas, symbols and units from the LaTeX stored in the registries. Presentation only: nothing here is used in a calculation. */
(function initMathDisplay(root, factory) {
  const display = factory();
  if (typeof module === 'object' && module.exports) module.exports = display;
  root.AlfvenicaMath = display;
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildMathDisplay() {
  'use strict';

  const letters = {
    alpha:'α', beta:'β', gamma:'γ', delta:'δ', epsilon:'ε', eta:'η', theta:'θ', lambda:'λ', mu:'μ', nu:'ν', pi:'π',
    rho:'ρ', sigma:'σ', tau:'τ', chi:'χ', omega:'ω', ell:'ℓ', hbar:'ℏ',
    Gamma:'Γ', Delta:'Δ', Lambda:'Λ', Omega:'Ω',
  };
  const marks = { perp:'⊥', parallel:'∥', infty:'∞' };
  const operators = { pm:'±', times:'×', approx:'≈' };
  const functions = new Set(['cos', 'ln', 'max', 'exp']);
  const relations = new Set(['=', '≈', '>', '<']);
  const breaks = new Set(['+', '−', '±', '×', ',', ...relations]);
  const closing = { '(':')', '[':']', '|':'|' };
  // Subscripts that are abbreviated words are upright; single letters and pairs of indices (ce, pe, Te, ei) are italic.
  const shortWords = new Set(['in', 'sc', 'pl', 'th', 'ph']);

  // Symbols whose stored LaTeX carries a longer identifier than the letter used in the equation.
  const equationLetter = {
    'system-scale-length':'L', 'current-sheet-length':'L', 'current-sheet-thickness':'L',
    'current-sheet-crossing-thickness':'L', 'target-scalar-pressure':'p',
  };
  // Relations that are completed or written with the same symbol as the result below them.
  const completed = {
    'plasma-coupling':'\\Gamma=q_s^2/(4\\pi\\epsilon_0akT_s),\\quad a=(\\frac{3}{4\\pi n_s})^{1/3}',
    'knudsen-number':'\\mathrm{Kn}=\\lambda_{mfp}/L',
    'coulomb-log-ei':'\\ln\\Lambda_{ei}=\\ln(\\lambda_D/b_{min}),\\quad b_{min}=\\max(b_{90},b_{quantum})',
    'fluid-mirror':'C=\\beta_\\perp(T_\\perp/T_\\parallel-1)>1',
    'electron-ion-collision-frequency':'\\nu_{ei}=\\frac{4\\sqrt{2\\pi}n_eZe^4\\ln\\Lambda_{ei}}{3(4\\pi\\epsilon_0)^2m_e^{1/2}(kT_e)^{3/2}}',
    'ion-ion-collision-frequency':'\\nu_{ii}=\\frac{4\\sqrt{\\pi}n_iZ^4e^4\\ln\\Lambda_{ii}}{3(4\\pi\\epsilon_0)^2m_i^{1/2}(kT_i)^{3/2}}',
    'hellinger-proton-cyclotron':'A_{th}=1+0.43/(\\beta_{\\parallel p}+0.0004)^{0.42}',
    'hellinger-mirror':'A_{th}=1+0.77/(\\beta_{\\parallel p}+0.016)^{0.76}',
    'hellinger-parallel-firehose':'A_{th}=1-0.47/(\\beta_{\\parallel p}-0.59)^{0.53}',
    'hellinger-oblique-firehose':'A_{th}=1-1.4/(\\beta_{\\parallel p}+0.11)',
  };

  // Quantities in an equation that are worked out from the inputs. Each one is checked against the calculation in tests/math-display.test.js.
  const definitions = {
    rho:'\\rho=n_im_i',
    Oce:'\\Omega_{ce}=|e|B/m_e',
    Oci:'\\Omega_{ci}=Z|e|B/m_i',
    wpe:'\\omega_{pe}=\\sqrt{n_ee^2/(\\epsilon_0m_e)}',
    wpi:'\\omega_{pi}=\\sqrt{n_iZ^2e^2/(\\epsilon_0m_i)}',
    vTe:'v_{Te}=\\sqrt{kT_e/m_e}',
    vTi:'v_{Ti}=\\sqrt{kT_i/m_i}',
    cs:'c_s=\\sqrt{\\gamma ZkT_e/m_i}',
    // The Mach-number and magnetosonic calculators use 5/3 for both species; the calculators without a γ input use isothermal electrons in ρ_s.
    csMhd:'c_s=\\sqrt{\\frac53(ZkT_e+kT_i)/m_i}',
    vA:'v_A=B/\\sqrt{\\mu_0n_im_i}',
    lDe:'\\lambda_{De}=\\sqrt{\\epsilon_0kT_e/(n_ee^2)}',
    sigma:'\\sigma=B^2/(\\mu_0n_im_ic^2)',
    rhoI:'\\rho_i=v_{Ti}/\\Omega_{ci}',
    rhoS:'\\rho_s=\\sqrt{ZkT_e/m_i}/\\Omega_{ci}',
    de:'d_e=c/\\omega_{pe}',
    di:'d_i=c/\\omega_{pi}',
    betaE:'\\beta_e=2\\mu_0n_ekT_e/B^2',
    betaPar:'\\beta_\\parallel=2\\mu_0n_skT_\\parallel/B^2',
    betaPerp:'\\beta_\\perp=2\\mu_0n_skT_\\perp/B^2',
    S:'S=\\mu_0Lv_A/\\eta',
    b90ei:'b_{90}=Ze^2/(4\\pi\\epsilon_0m_rv_r^2)',
    b90ii:'b_{90}=Z^2e^2/(4\\pi\\epsilon_0m_rv_r^2)',
    bq:'b_{quantum}=\\hbar/(2m_rv_r)',
    mrei:'m_r=m_em_i/(m_e+m_i)',
    mrii:'m_r=m_i/2',
    vrei:'v_r^2=2kT_e/m_e+2kT_i/m_i',
    vrii:'v_r^2=4kT_i/m_i',
  };
  const where = {
    'upper-hybrid-frequency':['wpe', 'Oce'], 'lower-hybrid-frequency':['Oci', 'Oce', 'wpe'],
    'electron-gyroradius':['vTe', 'Oce'], 'ion-gyroradius':['vTi', 'Oci'],
    'electron-inertial-length':['wpe'], 'ion-inertial-length':['wpi'],
    'ion-sound-gyroradius':['cs', 'Oci'], 'debye-sphere-population':['lDe'],
    'alfven-speed':['rho'], 'relativistic-alfven-speed':['sigma'], 'magnetosonic-speeds':['vA', 'csMhd'],
    'dynamic-pressure':['rho'], 'mach-numbers':['vA', 'csMhd'], 'magnetization-parameter':['rho'],
    'electron-magnetization-ratio':['Oce', 'wpe'], 'electron-hall-parameter':['Oce'], 'ion-hall-parameter':['Oci'],
    'coulomb-log-ei':['b90ei', 'bq', 'mrei', 'vrei'], 'coulomb-log-ii':['b90ii', 'bq', 'mrii', 'vrii'],
    'electron-mean-free-path':['vTe'], 'ion-mean-free-path':['vTi'], 'sweet-parker':['S'], alfvenicity:['rho'],
    'kinetic-break-frequencies':['de', 'di', 'rhoI', 'rhoS'], 'kaw-regime':['betaE'],
    'kaw-normalizations':['rhoI', 'rhoS', 'di', 'de'], 'kaw-dispersion':['vA', 'rhoS', 'de'],
    'kaw-landau-accessibility':['vTe'], 'kaw-parallel-electric-field':['rhoS'],
    'fluid-firehose':['betaPar', 'betaPerp'], 'fluid-mirror':['betaPerp'],
  };

  function escape(value) {
    return String(value).replace(/[&<>"]/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[character]));
  }

  /* ---------- reading ---------- */

  function tokenize(latex) {
    const tokens = [];
    const pattern = /\\([a-zA-Z]+)|\\([;,])|(\d+(?:\.\d+)?)|([A-Za-z])|([{}_^()[\]|=+\-/<>,*])|(\s+)/gy;
    let end = 0;
    for (let match = pattern.exec(latex); match; match = pattern.exec(latex)) {
      end = pattern.lastIndex;
      if (match[1]) tokens.push({ kind:'command', text:match[1] });
      else if (match[2]) tokens.push({ kind:'command', text:'space' });
      else if (match[3]) tokens.push({ kind:'number', text:match[3] });
      else if (match[4]) tokens.push({ kind:'letter', text:match[4] });
      else if (match[5]) tokens.push({ kind:'sign', text:match[5] });
    }
    if (end !== latex.length) throw new Error(`Unreadable LaTeX at position ${end}: ${latex}`);
    return tokens;
  }

  function parse(latex) {
    const tokens = tokenize(latex);
    let index = 0;
    const peek = () => tokens[index];
    const isSign = text => peek() && peek().kind === 'sign' && peek().text === text;
    const expect = text => { if (!isSign(text)) throw new Error(`Expected ${text} in ${latex}`); index += 1; };

    function group() { expect('{'); const items = row('}'); expect('}'); return { type:'row', items }; }
    function argument() {
      if (isSign('{')) return group();
      const token = peek();
      // \frac12 means one over two: each digit is one argument.
      if (token.kind === 'number' && token.text.length > 1) {
        tokens.splice(index, 1, { kind:'number', text:token.text[0] }, { kind:'number', text:token.text.slice(1) });
      }
      return atom();
    }
    function script() {
      if (isSign('{')) return group();
      return argument();
    }
    function words(node) {
      // A braced subscript made only of letters is one name, e.g. min or ce.
      const pieces = [];
      let run = '';
      const flush = () => { if (run) { pieces.push(name(run)); run = ''; } };
      for (const item of node.items) {
        if (item.type === 'id' && /^[A-Za-z]$/.test(item.text) && !item.upright) run += item.text;
        else { flush(); pieces.push(item); }
      }
      flush();
      return { type:'row', items:pieces };
    }
    function name(run) {
      if (run.length > 2 || shortWords.has(run)) return { type:'id', text:run, upright:true };
      return run.length === 1 ? { type:'id', text:run } : { type:'row', items:[...run].map(text => ({ type:'id', text })) };
    }
    function scripts(base) {
      let sub = null, sup = null;
      while (isSign('_') || isSign('^')) {
        const down = isSign('_');
        index += 1;
        const value = script();
        if (down) sub = value.type === 'row' ? words(value) : value; else sup = value;
      }
      return sub || sup ? { type:'script', base, sub, sup } : base;
    }
    function atom() {
      const token = tokens[index];
      if (!token) throw new Error(`Unexpected end of ${latex}`);
      index += 1;
      if (token.kind === 'number') return { type:'number', text:token.text };
      if (token.kind === 'letter') return { type:'id', text:token.text };
      if (token.kind === 'command') {
        const text = token.text;
        if (letters[text]) return { type:'id', text:letters[text], upright:/^[A-Z]/.test(text) };
        if (marks[text]) return { type:'id', text:marks[text], upright:true };
        if (operators[text]) return { type:'operator', text:operators[text] };
        if (functions.has(text)) return { type:'function', text };
        if (text === 'frac') return { type:'fraction', top:argument(), bottom:argument() };
        if (text === 'sqrt') return { type:'root', body:argument() };
        if (text === 'mathrm') return { type:'id', text:group().items.map(item => item.text).join(''), upright:true };
        if (text === 'mathbf') return { type:'id', text:argument().text, bold:true };
        if (text === 'sum') return { type:'operator', text:'∑' };
        if (text === 'quad' || text === 'space') return { type:'space', wide:text === 'quad' };
        throw new Error(`Unknown LaTeX command \\${text} in ${latex}`);
      }
      if (closing[token.text]) {
        const items = row(closing[token.text]);
        expect(closing[token.text]);
        return { type:'fence', open:token.text, close:closing[token.text], items };
      }
      if (token.text === '*') return { type:'id', text:'∗', upright:true };
      if ('=+-/<>,'.includes(token.text)) return { type:'operator', text:token.text === '-' ? '−' : token.text };
      throw new Error(`Unexpected ${token.text} in ${latex}`);
    }
    function row(until) {
      const items = [];
      while (index < tokens.length && !(until && isSign(until))) items.push(scripts(atom()));
      return items;
    }

    const items = row(null);
    return { type:'row', items };
  }

  const isBreak = item => item.type === 'space' || (item.type === 'operator' && breaks.has(item.text));
  const isPlainParenthesis = item => item.type === 'fence' && item.open === '(';
  const unwrap = items => items.length === 1 && isPlainParenthesis(items[0]) ? items[0].items : items;
  const baseOf = item => item.type === 'script' ? item.base : item;

  // a/(b c) is drawn as a stacked fraction on the main line and under a root; smaller places keep the slash.
  function stacked(node) {
    if (node.type === 'root') return { type:'root', body:stacked(node.body) };
    if (node.type !== 'row') return node;
    const items = [];
    for (let index = 0; index < node.items.length; index += 1) {
      const item = node.items[index];
      if (item.type === 'operator' && item.text === '/') {
        let start = items.length;
        while (start > 0 && !isBreak(items[start - 1])) start -= 1;
        const top = items.splice(start);
        const bottom = [node.items[index += 1]];
        const following = node.items[index + 1];
        if (baseOf(bottom[0]).text === 'f' && following && isPlainParenthesis(following)) { bottom.push(following); index += 1; }
        items.push({ type:'fraction', top:{ type:'row', items:unwrap(top) }, bottom:{ type:'row', items:unwrap(bottom) } });
      } else items.push(stacked(item));
    }
    return { type:'row', items };
  }

  /* ---------- drawing ---------- */

  const bold = text => String.fromCodePoint(0x1D400 + text.charCodeAt(0) - 65);

  function mathml(node) {
    switch (node.type) {
      case 'row': return node.items.length === 1 ? mathml(node.items[0]) : `<mrow>${mathmlItems(node.items)}</mrow>`;
      case 'number': return `<mn>${node.text}</mn>`;
      case 'id': return node.bold ? `<mi>${bold(node.text)}</mi>` : `<mi${node.upright && node.text.length === 1 ? ' mathvariant="normal"' : ''}>${escape(node.text)}</mi>`;
      case 'function': return `<mi>${node.text}</mi>`;
      case 'operator': return `<mo${node.text === '/' ? ' lspace="0.06em" rspace="0.06em" stretchy="false"' : ''}>${escape(node.text)}</mo>`;
      case 'space': return `<mspace width="${node.wide ? '1.2em' : '0.6em'}"/>`;
      case 'fraction': return `<mfrac>${mathml(node.top)}${mathml(node.bottom)}</mfrac>`;
      case 'root': return `<msqrt>${mathml(node.body)}</msqrt>`;
      case 'fence': {
        const pad = node.open === '|' ? '0.12em' : '0';
        return `<mrow><mo form="prefix" lspace="${pad}" rspace="${pad}">${node.open}</mo>${mathmlItems(node.items)}<mo form="postfix" lspace="${pad}" rspace="${pad}">${node.close}</mo></mrow>`;
      }
      case 'script': {
        const base = mathml(node.base);
        if (node.sub && node.sup) return `<msubsup>${base}${mathml(node.sub)}${mathml(node.sup)}</msubsup>`;
        return node.sub ? `<msub>${base}${mathml(node.sub)}</msub>` : `<msup>${base}${mathml(node.sup)}</msup>`;
      }
      default: throw new Error(`Cannot draw ${node.type}`);
    }
  }
  const thinSpace = '<mspace width="0.17em"/>';
  function mathmlItems(items) {
    return items.map((item, index) => {
      const previous = items[index - 1], next = items[index + 1];
      const isName = baseOf(item).type === 'function';
      const before = previous && !isBreak(previous) && previous.type !== 'operator' && item.type !== 'operator' && item.type !== 'space'
        && (isName || item.type === 'fraction' || previous.type === 'root' || previous.type === 'fraction');
      const gap = isName && next && !(next.type === 'fence' && next.open === '(') && !isBreak(next);
      return `${before ? thinSpace : ''}${mathml(item)}${gap ? thinSpace : ''}`;
    }).join('');
  }

  const spaced = new Set(['=', '≈', '>', '<', '+', '±', '×']);
  // One walk for every text-like output; `write` decides how letters, subscripts and superscripts look.
  function linear(node, write) {
    const items = list => list.map((item, index) => {
      if (item.type === 'operator') {
        if (item.text === '−') return index === 0 || isBreak(list[index - 1]) ? '−' : ' − ';
        if (item.text === ',') return ',';
        return spaced.has(item.text) ? ` ${escape(item.text)} ` : escape(item.text);
      }
      const isName = baseOf(item).type === 'function';
      const next = list[index + 1];
      const gap = isName && next && !(next.type === 'fence' && next.open === '(') && !isBreak(next) ? ' ' : '';
      const before = isName && index > 0 && !isBreak(list[index - 1]) && list[index - 1].type !== 'operator' ? ' ' : '';
      const factor = item.type === 'fraction' && [list[index - 1], next].some(other => other && other.type !== 'operator' && other.type !== 'space');
      const afterRoot = item.type === 'root' && next && next.type !== 'operator' && next.type !== 'space' ? '\u2009' : '';
      return before + (factor ? `(${linear(item, write)})` : linear(item, write)) + gap + afterRoot;
    }).join('');
    const isShort = part => part.type === 'row' ? part.items.length === 1 && isShort(part.items[0]) : part.type === 'id' || part.type === 'number' || part.type === 'script';
    const isSum = value => value.type === 'row' && value.items.some((item, index) => index > 0 && item.type === 'operator' && item.text !== '/');
    const part = value => isShort(value) ? linear(value, write) : `(${linear(value, write)})`;
    switch (node.type) {
      case 'row': return items(node.items);
      case 'number': case 'function': return node.text;
      case 'id': return write.letter(node);
      case 'operator': return escape(node.text);
      case 'space': return write.space(node);
      case 'fraction': return `${isSum(node.top) ? `(${linear(node.top, write)})` : linear(node.top, write)}/${part(node.bottom)}`;
      case 'root': return `√${part(node.body)}`;
      case 'fence': return `${node.open}${items(node.items)}${node.close}`;
      case 'script': return linear(node.base, write) + (node.sub ? write.sub(node.sub) : '') + (node.sup ? write.sup(node.sup) : '');
      default: throw new Error(`Cannot write ${node.type}`);
    }
  }
  const html = {
    letter: node => node.bold ? `<b>${node.text}</b>` : node.upright ? escape(node.text) : `<i>${escape(node.text)}</i>`,
    space: () => '&ensp;',
    sub: node => `<sub>${linear(node, html)}</sub>`,
    sup: node => `<sup>${linear(node, html)}</sup>`,
  };
  const plain = {
    letter: node => node.text,
    space: () => ' ',
    sub: node => { const text = linear(node, plain); return text.length === 1 ? `_${text}` : `_{${text}}`; },
    sup: node => { const text = linear(node, plain); return text.length === 1 ? `^${text}` : `^{${text}}`; },
  };
  function svgWriter(size) {
    const small = (size * 0.74).toFixed(1);
    const shift = (node, distance) => {
      const text = linear(node, { ...svg, sub:inner => linear(inner, plain), sup:inner => linear(inner, plain) });
      return `<tspan dy="${distance}" font-size="${small}">${text}</tspan><tspan dy="${-distance}">\u200b</tspan>`;
    };
    const svg = {
      letter: node => node.upright || node.bold ? escape(node.text) : `<tspan font-style="italic">${escape(node.text)}</tspan>`,
      space: () => ' ',
      sub: node => shift(node, Number((size * 0.24).toFixed(1))),
      sup: node => shift(node, Number((-size * 0.36).toFixed(1))),
    };
    return svg;
  }

  let forceText = false;
  const drawsMathml = () => !forceText && typeof MathMLElement !== 'undefined';

  // k is also the wavenumber, so the Boltzmann constant is always shown as k_B, as in the symbol table.
  const withBoltzmann = latex => latex.replace(/k(?=T)/g, 'k_B');

  function inline(latex) {
    const node = parse(withBoltzmann(latex));
    return drawsMathml() ? `<math>${mathml(node)}</math>` : `<span class="math-text">${linear(node, html)}</span>`;
  }
  // These calculators accept any resistivity, so their equations and inputs use the general symbol.
  const anyResistivity = new Set(['lundquist-number', 'magnetic-reynolds-number', 'sweet-parker']);
  function symbolLatex(symbol, formulaId) {
    if (symbol.id === 'electrical-resistivity' && anyResistivity.has(formulaId)) return '\\eta';
    return equationLetter[symbol.id] || symbol.latex;
  }
  function symbol(entry, formulaId) { return inline(symbolLatex(entry, formulaId)); }
  function svgSymbol(entry, size) { return linear(parse(symbolLatex(entry)), svgWriter(size)); }
  function formulaLatex(formula) { return withBoltzmann(completed[formula.id] || formula.latex); }
  function relationsOf(formula) { return formulaLatex(formula).split(/,\\quad\s*|,\\;/); }
  function whereOf(formula) { return (where[formula.id] || []).map(key => withBoltzmann(definitions[key])); }
  function whereLine(formula) { return whereOf(formula).map(inline).join('<span class="equation-comma">, </span>'); }
  function equation(formula) {
    return relationsOf(formula).map(latex => {
      const node = parse(latex);
      const drawn = drawsMathml() ? `<math display="block">${mathml(stacked(node))}</math>` : `<span class="math-text">${linear(node, html)}</span>`;
      return `<span class="equation-part">${drawn}</span>`;
    }).join('');
  }

  // Symbols inside sentences: "ω_pe/Ω_ce", "S^{−1/2}", "√(k_B T/m)" or a single letter such as "γ = 5/3".
  // A capital A is left as a word, except in "mass number A"; "s⁻¹" stays a unit.
  const symbolInText = /([A-Za-zα-ωΑ-Ωℓ])_(?:\{([^}]+)\}|([A-Za-z0-9∥⊥]{1,8}))|\^\{([^}]+)\}|([α-ωΓΔΛΣΩℓ])|(?<=mass number )(A)(?![A-Za-z])|(?<![A-Za-zÀ-ÿ0-9&;'’._-])([B-HJ-Zb-z])(?![A-Za-zÀ-ÿ'’⁻-])|(?<=[δρ])([vbVEB])(?![A-Za-z])/g;
  function prose(text) {
    const letterIn = letter => /[ΓΔΛΣΩ]/.test(letter) ? letter : `<i>${letter}</i>`;
    return escape(text).replace(symbolInText, (_, letter, braced, bare, raised, greek, massNumber, latin, joined) => {
      if (raised) return `<sup>${raised}</sup>`;
      const single = greek || massNumber || latin || joined;
      if (single) return `<span class="math-text">${letterIn(single)}</span>`;
      const sub = (braced || bare).split(/(,|∥|⊥)/).filter(Boolean)
        .map(piece => /^[A-Za-z]+$/.test(piece) && piece.length < 3 && !shortWords.has(piece) ? `<i>${piece}</i>` : piece).join('');
      return `<span class="math-text">${letterIn(letter)}<sub>${sub}</sub></span>`;
    }).replace(/<\/span> (?=<span class="math-text">)/g, '</span>\u202f');
  }

  const unitNames = { ohm:'Ω', microsecond:'µs', deg:'°', day:'d' };
  const raised = { '-':'⁻', 0:'⁰', 1:'¹', 2:'²', 3:'³', 4:'⁴' };
  function unit(text) {
    return text.split(' ').map(piece => {
      const [name, power] = piece.split('^');
      return (unitNames[name] || name) + (power ? [...power].map(character => raised[character]).join('') : '');
    }).join(' ');
  }

  return Object.freeze({
    parse, stacked, inline, symbol, svgSymbol, equation, relationsOf, whereOf, whereLine, formulaLatex, prose, unit,
    plainText: Object.assign(latex => linear(parse(latex), plain).replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&'), { fromNode:node => linear(node, plain) }),
    symbolLatex,
    mathml: latex => mathml(parse(latex)),
    asText(run) { forceText = true; try { return run(); } finally { forceText = false; } },
  });
}));
