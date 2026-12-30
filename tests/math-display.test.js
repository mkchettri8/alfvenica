'use strict';
/* The formulas drawn on the page must say the same thing as the calculation. Each displayed equation is read back,
   evaluated with the calculator's own inputs, and compared with the calculator's own results. */
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const P = require(path.join(root, 'plasma-physics.js'));
global.PlasmaPhysics = P;
const Symbols = require(path.join(root, 'symbol-registry.js'));
const Formulas = require(path.join(root, 'formula-registry.js'));
const M = require(path.join(root, 'math-display.js'));

const C = P.constants;
const e = C.elementaryCharge, kB = C.boltzmannConstant;

// δE and ΔB are one name, not a product.
function joinDifferences(node) {
  if (!node || typeof node !== 'object') return node;
  const copy = { ...node };
  for (const key of ['top', 'bottom', 'body', 'base', 'sub', 'sup']) if (copy[key]) copy[key] = joinDifferences(copy[key]);
  if (copy.items) {
    const items = copy.items.map(joinDifferences);
    copy.items = [];
    for (let index = 0; index < items.length; index += 1) {
      const next = items[index + 1];
      if (items[index].type === 'id' && 'δΔ'.includes(items[index].text) && next && ['id', 'script'].includes(next.type)) {
        const joined = next.type === 'id' ? { ...next, text:items[index].text + next.text } : { ...next, base:{ ...next.base, text:items[index].text + next.base.text } };
        copy.items.push(joined); index += 1;
      } else copy.items.push(items[index]);
    }
  }
  return copy;
}
const read = latex => joinDifferences(M.parse(latex));
const name = node => M.plainText.fromNode(node);
function evaluate(node, env) {
  const value = item => evaluate(item, env);
  switch (node.type) {
    case 'number': return Number(node.text);
    case 'id': assert.ok(node.text in env, `No value for ${node.text}`); return env[node.text];
    case 'root': return Math.sqrt(value(node.body));
    case 'fraction': return value(node.top) / value(node.bottom);
    case 'fence': {
      if (node.open === '|') return Math.abs(value({ type:'row', items:node.items }));
      const comma = node.items.findIndex(item => item.type === 'operator' && item.text === ',');
      if (comma < 0) return value({ type:'row', items:node.items });
      return [node.items.slice(0, comma), node.items.slice(comma + 1)].map(items => value({ type:'row', items }));
    }
    case 'script': {
      const named = node.sub ? name({ type:'script', base:node.base, sub:node.sub, sup:null }) : null;
      const base = node.sub ? (assert.ok(named in env, `No value for ${named}`), env[named]) : value(node.base);
      return node.sup ? base ** value(node.sup) : base;
    }
    case 'row': {
      let sum = 0, product = null, sign = 1, divide = false, call = null, callPower = 1;
      const close = () => { if (product !== null) sum += sign * product; product = null; sign = 1; };
      for (const item of node.items) {
        if (item.type === 'operator') {
          if (item.text === '+') close();
          else if (item.text === '−') { close(); sign = -1; }
          else if (item.text === '/') divide = true;
          else if (item.text === '×') product *= Math.sin(env['θ_{EB}']); // the size of a cross product
          else throw new Error(`Cannot evaluate ${item.text}`);
          continue;
        }
        const base = item.type === 'script' ? item.base : item;
        if (base.type === 'function') { call = base.text; callPower = item.sup ? value(item.sup) : 1; continue; }
        let factor = value(item);
        if (call) {
          factor = (call === 'max' ? Math.max(...factor) : { cos:Math.cos, ln:Math.log, exp:Math.exp }[call](factor)) ** callPower;
          call = null; callPower = 1;
        }
        product = product === null ? factor : divide ? product / factor : product * factor;
        divide = false;
      }
      close();
      return sum;
    }
    default: throw new Error(`Cannot evaluate ${node.type}`);
  }
}
const split = (node, signs) => {
  const parts = [[]];
  for (const item of node.items) if (item.type === 'operator' && signs.includes(item.text)) parts.push([]); else parts[parts.length - 1].push(item);
  return parts.map(items => ({ type:'row', items }));
};

function environment(formula, inputs, outputs) {
  const env = { e, 'm_e':C.electronMass, 'm_p':C.protonMass, 'μ_0':C.vacuumPermeability, 'ε_0':C.vacuumPermittivity, c:C.speedOfLight, 'k_B':kB, 'π':Math.PI };
  const put = (semanticId, quantity, value) => {
    const symbol = Symbols.get(semanticId);
    const key = M.plainText(M.symbolLatex(symbol));
    if (key === 'η_{coll}') env['η'] = value;
    env[key] = quantity === 'temperature' ? value * e / kB : value;
  };
  for (const input of formula.inputs) put(input.semanticId, input.quantity, inputs[input.key]);
  for (const output of outputs) if (output.semanticId && !(M.plainText(M.symbolLatex(Symbols.get(output.semanticId))) in env)) put(output.semanticId, output.quantity, output.value);
  const { B, ni, ne, Te, Ti, Z = 1, mu = 1 } = inputs;
  const missing = (key, make) => { if (!(key in env)) { try { const value = make(); if (Number.isFinite(value)) env[key] = value; } catch (_) { /* not part of this calculator */ } } };
  missing('m_i', () => P.ionMass(mu));
  missing('ρ', () => ni * P.ionMass(mu));
  missing('Ω_{ce}', () => P.electronGyroAngular(B));
  missing('Ω_{ci}', () => P.ionGyroAngular(B, Z, mu));
  missing('ω_{pe}', () => P.electronPlasmaAngular(ne));
  missing('ω_{pi}', () => P.ionPlasmaAngular(ni, Z, mu));
  missing('v_{Te}', () => P.electronThermalSpeed(Te));
  missing('v_{Ti}', () => P.ionThermalSpeed(Ti, mu));
  missing('c_s', () => P.ionSoundSpeed(Te, Z, mu));
  missing('λ_{De}', () => P.electronDebyeLength(Te, ne));
  const { kperp, theta } = inputs;
  const outputValue = id => outputs.find(output => output.semanticId === id)?.value;
  missing('q_s', () => env['|q_s|/e'] * e);
  missing('|q_s|', () => env['|q_s|/e'] * e);
  missing('L_n', () => inputs.Ln);
  missing('a', () => (3 / (4 * Math.PI * inputs.ns)) ** (1 / 3));
  missing('v_A', () => P.alfvenSpeed(B, ni, mu));
  missing('v_f', () => P.magnetosonicSpeeds(P.alfvenSpeed(B, ni, mu), P.mhdSoundSpeed(Te, Ti, Z, mu), theta).fast);
  missing('ρ_i', () => P.ionGyroradius(Ti, B, Z, mu));
  missing('ρ_s', () => P.ionSoundGyroradius(Te, B, Z, mu));
  missing('d_i', () => P.ionInertialLength(ni, Z, mu));
  missing('d_e', () => P.electronInertialLength(ne));
  missing('x', () => outputValue('kaw-resonant-speed-ratio'));
  missing('ℓ', () => outputValue('inverse-wavenumber-scale') ?? outputValue('ion-inertial-length'));
  // ln Λ is written with Λ, so Λ itself is the exponential of the stored logarithm.
  for (const [key, stored] of [['Λ_{ei}', 'ln Λ_{ei}'], ['Λ_{ii}', 'ln Λ_{ii}']]) if (stored in env) env[key] = Math.exp(env[stored]);
  if (formula.id === 'mach-numbers') env['c_s'] = P.mhdSoundSpeed(Te, Ti, Z, mu);
  if (formula.id.startsWith('coulomb-log')) {
    // The larger of the 90-degree and quantum cutoffs, written out again here from the definitions.
    const between = formula.id === 'coulomb-log-ei';
    const mi = P.ionMass(mu), charge = between ? Z : Z * Z, hbar = C.reducedPlanckConstant;
    const reduced = between ? C.electronMass * mi / (C.electronMass + mi) : mi / 2;
    const speed = Math.sqrt(between ? 2 * Te * e / C.electronMass + 2 * Ti * e / mi : 4 * Ti * e / mi);
    env['b_{90}'] = charge * e * e / (4 * Math.PI * C.vacuumPermittivity * reduced * speed ** 2);
    env['b_{quantum}'] = hbar / (2 * reduced * speed);
    env['b_{min}'] = Math.max(env['b_{90}'], env['b_{quantum}']);
    env['λ_D'] = between ? P.totalDebyeLength(ne, Te, ne / Z, Ti, Z) : NaN;
    env['λ_{Di}'] = Math.sqrt(C.vacuumPermittivity * Ti * e / (inputs.ni * Z * Z * e * e));
  }
  return env;
}
// The same quantities from the calculation code, to compare with the "where" definitions.
function calculated(key, inputs) {
  const { B, ni, ne, ns, n, Te, Ti, Tpar, Tperp, Z = 1, mu = 1 } = inputs;
  const gamma = inputs.gamma ?? inputs.gammaE;
  const sound = () => P.ionSoundSpeed(Te, Z, mu, gamma);
  const soundRadius = gamma === undefined ? () => P.ionSoundGyroradius(Te, B, Z, mu) : () => P.ionSoundGyroradius(Te, B, Z, mu, gamma);
  const density = ns ?? n;
  return {
    'ρ':() => ni * P.ionMass(mu), 'Ω_{ce}':() => P.electronGyroAngular(B), 'Ω_{ci}':() => P.ionGyroAngular(B, Z, mu),
    'ω_{pe}':() => P.electronPlasmaAngular(ne), 'ω_{pi}':() => P.ionPlasmaAngular(ni, Z, mu),
    'v_{Te}':() => P.electronThermalSpeed(Te), 'v_{Ti}':() => P.ionThermalSpeed(Ti, mu), 'c_s':() => Ti === undefined ? sound() : P.mhdSoundSpeed(Te, Ti, Z, mu),
    'v_A':() => P.alfvenSpeed(B, ni, mu), 'λ_{De}':() => P.electronDebyeLength(Te, ne),
    'σ':() => B * B / (C.vacuumPermeability * ni * P.ionMass(mu) * C.speedOfLight ** 2),
    'ρ_i':() => P.ionGyroradius(Ti, B, Z, mu), 'ρ_s':soundRadius,
    'd_e':() => P.electronInertialLength(ne), 'd_i':() => P.ionInertialLength(ni, Z, mu),
    'β_e':() => P.speciesBeta(ne, Te, B), 'β_∥':() => P.speciesBeta(density, Tpar, B), 'β_⊥':() => P.speciesBeta(density, Tperp, B),
  }[key]();
}
const near = (actual, expected, tolerance, message) => {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected), `${message}: ${actual} against ${expected}`);
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(Math.abs(actual), Math.abs(expected)), `${message}: ${actual} against ${expected}`);
};

// Relations that are not a plain "left = right" are compared with the result they describe.
const special = {
  'total-debye-length'(env, inputs, output, sides) {
    const term = { type:'row', items:sides[1].items.slice(1) };
    const sum = [['n_e', 'T_e', 1], ['n_i', 'T_i', inputs.Z]].reduce((total, [n, T, charge]) =>
      total + evaluate(term, { ...env, 'n_s':env[n], 'T_s':env[T], 'q_s':charge * e }), 0);
    return [[sum, output('combined-debye-length') ** -2]];
  },
  'magnetosonic-speeds'(env, inputs, output, sides, latex) {
    const branch = sign => evaluate(split(read(latex.replace('\\pm', sign)), ['='])[1], env);
    return [[branch('+'), output('fast-magnetosonic-speed') ** 2], [branch('-'), output('slow-magnetosonic-speed') ** 2, 1e-6]];
  },
  'electron-magnetization-ratio':(env, inputs, output, sides) => [[evaluate(sides[0], env), output('electron-cyclotron-to-plasma-frequency-ratio')]],
  'kinetic-break-frequencies':(env, inputs, output, sides) => [
    ['d_e', 'electron-inertial-convected-frequency'], ['d_i', 'ion-inertial-convected-frequency'],
    ['ρ_i', 'ion-gyroradius-convected-frequency'], ['ρ_s', 'ion-sound-gyroradius-convected-frequency'],
  ].map(([length, id]) => [evaluate(sides[1], { ...env, 'ℓ':env[length] }), output(id)]),
  'kaw-normalizations'(env, inputs, output, sides, latex) {
    const id = { '\\rho_i':'ion-gyroradius', '\\rho_s':'ion-sound-gyroradius', d_i:'ion-inertial-length', d_e:'electron-inertial-length' }[latex.replace(/^k_\\perp\s*/, '')];
    return [[evaluate(sides[0], env), output(`perpendicular-wavenumber-${id}-product`)]];
  },
  'kaw-landau-accessibility'(env, inputs, output, sides, latex) {
    return latex.startsWith('f_M') ? [[evaluate(sides[1], { ...env, e:Math.E }), output('kaw-maxwellian-factor')]] : null;
  },
  'kaw-parallel-electric-field':(env, inputs, output, sides) => [[evaluate(sides[1], env), output('kaw-parallel-to-perpendicular-electric-field-ratio')]],
  'fluid-firehose':(env, inputs, output, sides) => [[evaluate(sides[0], env), output('fluid-firehose-criterion')]],
  'fluid-mirror':(env, inputs, output, sides) => [[evaluate(sides[1], env), output('fluid-mirror-criterion')]],
};

// The default state, then helium ions at an oblique angle with every other input changed.
const changed = input => input.key === 'Z' ? 2 : input.key === 'mu' ? 4 : input.quantity === 'angle' ? 0.7 : input.default * (1.2 + 0.07 * (input.key.length % 3));
let compared = 0;
for (const formula of Formulas.formulas) {
  for (const choose of [input => input.default, changed]) {
    const inputs = Object.fromEntries(formula.inputs.map(input => [input.key, choose(input)]));
    const outputs = formula.calculate(inputs);
    const env = environment(formula, inputs, outputs);
    const output = id => { const found = outputs.find(item => item.semanticId === id); assert.ok(found, `${formula.id}: no result ${id}`); return found.value; };
    for (const latex of M.relationsOf(formula)) {
      const sides = split(read(latex), ['=', '≈', '>']);
      const pairs = special[formula.id]?.(env, inputs, output, sides, latex)
        ?? sides.slice(1).map(side => [evaluate(sides[0], env), evaluate(side, env)]);
      assert.ok(pairs.length, `${formula.id}: displayed relation is not checked: ${latex}`);
      for (const [shown, calculated, tolerance = 1e-9] of pairs) { near(shown, calculated, tolerance, `${formula.id}: ${latex}`); compared += 1; }
    }
  }
}

// The "where" line under an equation must agree with the calculation code as well.
let defined = 0;
for (const formula of Formulas.formulas) {
  const inputs = Object.fromEntries(formula.inputs.map(input => [input.key, changed(input)]));
  const env = environment(formula, inputs, formula.calculate(inputs));
  for (const latex of M.whereOf(formula)) {
    const [left, right] = split(read(latex), ['=']);
    const key = name(left);
    const local = { ...env };
    if (formula.id.startsWith('coulomb-log')) {
      const between = formula.id === 'coulomb-log-ei', mi = env['m_i'];
      Object.assign(local, { 'ℏ':C.reducedPlanckConstant, 'm_r':between ? env['m_e'] * mi / (env['m_e'] + mi) : mi / 2 });
      const squared = between ? 2 * inputs.Te * e / env['m_e'] + 2 * inputs.Ti * e / mi : 4 * inputs.Ti * e / mi;
      local['v_r'] = Math.sqrt(squared);
      near(evaluate(left, local), evaluate(right, local), 1e-9, `${formula.id}: ${latex}`);
    } else if (key === 'S') near(evaluate(right, local), P.lundquistNumber(inputs.L, inputs.vA, inputs.eta), 1e-9, `${formula.id}: ${latex}`);
    else near(evaluate(right, local), calculated(key, inputs), 1e-9, `${formula.id}: ${latex}`);
    defined += 1;
  }
}

// Every symbol, equation and unit must be drawable, in MathML and as plain HTML, without code-like leftovers.
const texts = [];
for (const formula of Formulas.formulas) texts.push(M.equation(formula), M.whereLine(formula), ...M.relationsOf(formula).map(M.mathml));
for (const symbol of Object.values(Symbols.symbols)) {
  texts.push(M.symbol(symbol), M.mathml(M.symbolLatex(symbol)), M.svgSymbol(symbol, 13));
  for (const unit of new Set([symbol.canonicalSiUnit, ...symbol.acceptedDisplayUnits])) texts.push(M.unit(unit));
}
// The same formula written on one line (older browsers, "Copy values", list symbols) is read back again:
// with one value for each name, both forms must give the same number, so no bracket can be lost.
const commands = new Map();
for (const latex of [...Formulas.formulas.map(M.formulaLatex), ...Formulas.formulas.flatMap(M.whereOf)]) {
  for (const [command] of latex.matchAll(/\\[A-Za-z]+/g)) {
    if (/^\\(frac|sqrt|mathrm|mathbf|quad|left|right|sum|space)$/.test(command)) continue;
    const drawn = M.plainText(command).trim();
    if (drawn && !commands.has(drawn)) commands.set(drawn, command);
  }
}
function fromLine(line) {
  let text = line;
  for (let start = text.indexOf('√'); start >= 0; start = text.indexOf('√')) {
    let end = start + 1;
    if (text[end] === '(') { for (let depth = 0; end < text.length; end += 1) { if (text[end] === '(') depth += 1; if (text[end] === ')' && (depth -= 1) === 0) break; } end += 1; }
    else end += text.slice(end).match(/^[A-Za-zΑ-ωℓ0-9.]+?(?:_(?:\{[^}]*\}|.))?(?:\^(?:\{[^}]*\}|.))?(?![_^0-9.])/)[0].length;
    text = `${text.slice(0, start)}\\sqrt{${text.slice(start + 1, end)}}${text.slice(end)}`;
  }
  text = text.replace(/−/g, '-').replace(/∗/g, '*').replace(/\bKn\b/g, () => '\\mathrm{Kn}');
  for (const [drawn, command] of [...commands].sort((one, other) => other[0].length - one[0].length)) {
    const word = /^[a-z]+$/.test(drawn);
    text = text.replace(new RegExp(word ? `(?<![A-Za-z\\\\])${drawn}(?![a-z])` : drawn, 'g'), () => `${command} `);
  }
  return text;
}
const nameValue = key => [...key].reduce((total, character) => (total * 31 + character.codePointAt(0)) % 9973, 7) / 9973 + 0.6;
const anyValue = new Proxy({}, { has:() => true, get:(_, key) => typeof key === 'string' ? nameValue(key) : undefined });
let lines = 0;
for (const formula of Formulas.formulas) {
  for (const latex of [...M.relationsOf(formula), ...M.whereOf(formula)]) {
    const plainLatex = latex.replaceAll('\\sum_s', '').replaceAll('\\sum', '').replaceAll('\\pm', '+').replaceAll('\\mathbf', '');
    const sidesOf = source => split(read(source), ['=', '≈', '>']).map(side => evaluate(side, anyValue));
    const direct = sidesOf(plainLatex), again = sidesOf(fromLine(M.plainText(plainLatex)));
    assert.equal(again.length, direct.length, `${formula.id}: ${latex}`);
    direct.forEach((value, index) => near(again[index], value, 1e-12, `${formula.id}: one-line form of ${latex} reads ${M.plainText(plainLatex)}`));
    lines += 1;
  }
}

// The short texts of the page: one for every calculator, symbol, unit choice and warning, and none left over.
const PageText = require('../page-text.js');
const sameKeys = (actual, expected, label) => assert.deepEqual([...actual].sort(), [...expected].sort(), `${label}: page texts and registry differ`);
sameKeys(Object.keys(PageText.calculators), Formulas.formulas.map(formula => formula.id), 'Calculators');
sameKeys(Object.keys(PageText.symbols), Object.keys(Symbols.symbols), 'Symbols');
sameKeys(Object.keys(PageText.unitSystems), require('../unit-registry.js').systemIds, 'Unit systems');
sameKeys(Object.keys(PageText.warnings), Object.values(require('../domain-guardrails.js').definitions).filter(item => item.active !== false && PageText.warnings[item.id]).map(item => item.id), 'Warnings');
const pageSentences = [
  ...Object.values(PageText.calculators).flatMap(item => [item.line, item.note, item.about, ...item.assumes]),
  ...Object.values(PageText.symbols).flat(), ...PageText.conventions.flat(), ...Object.values(PageText.warnings),
].filter(Boolean);
for (const sentence of pageSentences) {
  assert.doesNotMatch(sentence, /quarantin|implement|provenance|canonical|registry|pending/i, `Internal wording on the page: ${sentence}`);
  texts.push(M.prose(sentence));
}
for (const [id, semanticId] of Object.entries(PageText.mainResult)) {
  const formula = Formulas.formulas.find(item => item.id === id);
  const results = formula.calculate(Object.fromEntries(formula.inputs.map(input => [input.key, input.default])));
  assert.ok(results.some(result => result.semanticId === semanticId), `${id}: main result is not calculated`);
}
for (const text of texts) {
  const visible = text.replace(/<[^>]*>/g, '');
  assert.doesNotMatch(visible, /[_\\{}^]|undefined|NaN/, `Code-like text left in: ${visible}`);
  const open = (text.match(/<[a-z]/g) || []).length, close = (text.match(/<\/[a-z]|\/>/g) || []).length;
  assert.equal(open, close, `Unbalanced markup: ${text}`);
}
assert.equal(M.unit('erg cm^-2 s^-1'), 'erg cm⁻² s⁻¹');
assert.equal(M.unit('ohm m'), 'Ω m');
assert.throws(() => M.parse('\\unknown{x}'), /Unknown LaTeX command/);

console.log(`Alfvenica display checks passed: ${compared} displayed relations of ${Formulas.formulas.length} calculators give the calculated values, ${lines} equations keep their value on one line, ${defined} "where" definitions agree with the calculation code, and ${Object.keys(Symbols.symbols).length} symbols are drawn without code-like text.`);
