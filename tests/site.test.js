'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const requiredFiles = ['styles.css', 'release-metadata.js', 'plasma-physics.js', 'unit-registry.js', 'symbol-registry.js', 'formula-registry.js', 'domain-guardrails.js', 'plot-registry.js', 'formula-insights.js', 'validation.js', 'reproducible-export.js', 'search.js', 'math-display.js', 'page-text.js', 'app.js'];
for (const file of requiredFiles) assert.ok(fs.existsSync(path.join(root, file)), `Missing local asset: ${file}`);
for (const file of ['assets/fonts/alfvenica-math.woff2', 'assets/fonts/OFL.txt']) assert.ok(fs.existsSync(path.join(root, file)), `Missing font file: ${file}`);
assert.match(fs.readFileSync(path.join(root, 'styles.css'), 'utf8'), /url\('assets\/fonts\/alfvenica-math\.woff2'\)/, 'Equation font is not used');
const Meta = require(path.join(root, 'release-metadata.js'));
const packageMetadata = require(path.join(root, 'package.json'));
const manifestMetadata = JSON.parse(fs.readFileSync(path.join(root, 'site.webmanifest'), 'utf8'));
const P = require(path.join(root, 'plasma-physics.js'));
global.PlasmaPhysics = P;

const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'HTML IDs must be unique');
assert.equal(ids.length, Meta.htmlIdCount, 'Displayed HTML identifier count is stale');
const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const formulaSource = fs.readFileSync(path.join(root, 'formula-registry.js'), 'utf8');
const literalLookups = [...appSource.matchAll(/\$\('([^']+)'\)/g)].map(match => match[1]);
for (const id of literalLookups) assert.ok(ids.includes(id), `app.js references missing HTML ID: ${id}`);

assert.ok(ids.includes('environmentBar'), 'Environment preset container missing');
const Units = require(path.join(root, 'unit-registry.js'));
assert.deepEqual(Units.outputDefinition('space','time',0), {unit:'s',factor:1}, 'Zero-time formatting guard missing');
assert.match(appSource, /function presetChangesForFormula\(/, 'Preset compatibility mapping missing');
assert.match(appSource, /No preset values apply to this calculator/, 'Preset no-op guard missing');
assert.match(appSource, /hellingerFormulaIds\.has\(formula\.id\).*input\.key === 'beta'/s, 'Hellinger beta preset derivation missing');
assert.match(appSource, /new URLSearchParams\(location\.search\)\.get\('view'\)/, 'View URL persistence missing');
assert.match(appSource, /addEventListener\('popstate'/, 'Back-forward view restoration missing');
assert.match(appSource, /url\.hash = ''/, 'Non-calculator views must remove stale formula hashes');
assert.match(appSource, /ArrowDown.*ArrowUp/s, 'Autocomplete arrow-key handling missing');
assert.match(appSource, /chooseSearchSuggestion/, 'Autocomplete selection handling missing');
assert.match(appSource, /const Symbols = window\.PlasmaSymbolRegistry/, 'Canonical symbol registry is not loaded by the UI');
assert.match(appSource, /function renderSymbolsAndDefinitions\(formula\)/, 'Generated per-calculator symbol renderer missing');
assert.match(appSource, /Symbols\.formulaSymbols\(formula\)/, 'Per-calculator definitions do not resolve through canonical semantic IDs');
assert.match(appSource, /renderSymbolsAndDefinitions\(formula\);\s*calculate\(\);/, 'Every rendered calculator must render its semantic definitions');
assert.match(appSource, /function renderNotation\(\)/, 'Notation & Conventions renderer missing');
assert.match(appSource, /const Units = window\.PlasmaUnitRegistry/, 'Unit registry is not loaded by the UI');
assert.match(appSource, /const Guardrails = window\.PlasmaDomainGuardrails/, 'Domain guardrail registry is not loaded by the UI');
assert.match(appSource, /const Exporter = window\.AlfvenicaReproducibleExport/, 'Reproducible export module is not loaded by the UI');
assert.match(appSource, /Exporter\.createRecord\(\{[\s\S]*canonicalInputs: currentValues\(formula\)[\s\S]*unitSystemId: state\.unitSystem/, 'Calculator export does not capture canonical state and selected unit mode');
assert.match(appSource, /Exporter\.filename\(formula\.id, exportedAt\)/, 'Calculator export filename is not formula/timestamp specific');
assert.match(appSource, /Guardrails\.evaluate\(formula, values, results\)/, 'Structured calculator guardrails are not evaluated');
assert.match(appSource, /const preflightWarnings = Guardrails\.evaluate\(formula, values, \[\]\)/, 'Mathematical-domain warnings are not evaluated before a formula can reject an input');
assert.match(appSource, /renderWarnings\(preflightWarnings\)/, 'Preflight mathematical-domain warning is discarded after formula rejection');
assert.match(appSource, /Search\.findSymbolMatches\(Symbols, input\.value\)/, 'Canonical glossary search is not wired to the notation view');
assert.match(appSource, /ion_to_proton_mass_ratio:values\.mu/, 'Plot files do not name the mass ratio correctly');
assert.doesNotMatch(appSource, /ion_mass_number/, 'Plot files call the mass ratio a mass number');
// When only one density is known, each calculator gets the other one from n_e = Z n_i, also when it asks for one density only.
{
  const source = appSource.match(/ {2}function carryPlasmaValues\(formula\) \{[\s\S]*?\n {2}\}\n/)[0];
  const carried = (known, asked) => {
    const values = {}, state = { plasma: new Map(Object.entries(known)) };
    new Function('state', 'currentValues', 'plasmaQuantities', `${source}; return carryPlasmaValues;`)(state, () => values, new Set(['electron-number-density', 'ion-number-density', 'ion-charge-state']))({ inputs: asked.map(id => ({ semanticId: id, key: id, min: 0, default: 5 })) });
    return [values, state.neutral];
  };
  assert.deepEqual(carried({ 'ion-number-density': 7, 'ion-charge-state': 2 }, ['electron-number-density']), [{ 'electron-number-density': 14 }, 'n_e=Z n_i']);
  assert.deepEqual(carried({ 'electron-number-density': 8, 'ion-charge-state': 2 }, ['ion-number-density']), [{ 'ion-number-density': 4 }, 'n_e=Z n_i']);
  assert.deepEqual(carried({ 'ion-number-density': 7, 'electron-number-density': 6 }, ['electron-number-density']), [{ 'electron-number-density': 6 }, '']);
  assert.deepEqual(carried({ 'ion-number-density': 7 }, ['ion-number-density']), [{ 'ion-number-density': 7 }, '']);
}
// Plasma scales: a quantity that an interval does not have goes back to its example value and is not kept from the interval before.
{
  const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8').match(/ {2}function openScales\(origin[\s\S]*?\n {2}\}\n/)[0];
  const quantities = { stateSemanticIds: { Te: 'electron-temperature', B: 'magnetic-field-magnitude' }, defaultState: { Te: 12, B: 5e-9 } };
  const state = { plasma: new Map([['magnetic-field-magnitude', 4e-9]]), plotValues: { Te: 47, B: 2e-8 } };
  new Function('state', 'PlotRegistry', '$', 'setView', 'showPlotOrigin', 'renderPlots', `${source}; openScales();`)(state, quantities, () => ({}), () => {}, () => {}, () => {});
  assert.deepEqual(state.plotValues, { Te: 12, B: 4e-9 });
}
// A shock needs a Mach number of 1 or more.
assert.equal(require(path.join(root, 'formula-registry.js')).formulas.find(item => item.id === 'shock-compression').inputs.find(input => input.key === 'M').min, 1);
// The known events stand in groups that open one at a time, and the group of the event on the page is open.
{
  const page = fs.readFileSync(path.join(root, 'spacecraft-page.js'), 'utf8');
  assert.match(page, /<details name="known-events"><summary><h2>/);
  assert.match(page, /button\.closest\('details'\)\.open = true/);
  // The date on every button lies inside the interval that the button loads.
  const events = [...page.matchAll(/\{ id: '(\w+)', source: [^\n]*?from: '([\d-]+)[^\n]*?to: '([\d-]+)[^\n]*?menu: '[^']+', date: '([^']+)'/g)];
  assert.equal(events.length, 16);
  for (const [, id, from, to, date] of events) {
    const [day, month, year] = date.split(' ');
    const written = `${year}-${String('JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(month) / 3 + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
    assert.ok(written >= from && written <= to, `${id}: ${written} is outside ${from} to ${to}`);
  }
}
// Cross helicity lies between −1 and 1, so its panel never has a logarithmic axis.
assert.match(fs.readFileSync(path.join(root, 'spacecraft-page.js'), 'utf8'), /const log = id !== 'waves' && minimum > 0/);
assert.doesNotMatch(formulaSource, /Ion mass number/i, 'Formula input metadata still exposes the incorrect mu term');
assert.doesNotMatch(html, /Ion mass number/i, 'Public HTML still exposes the incorrect mu term');
assert.match(appSource, /Reduced-model regime: kinetic-Alfvén ordering/, 'Cautious KAW ordering label missing');
assert.doesNotMatch(appSource, /Numerically verified against reference values/, 'Old independent-reference wording remains in the validation UI');

for (const file of requiredFiles) {
  const escaped = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.match(html, new RegExp(`(?:href|src)="${escaped}"`), `index.html does not reference ${file}`);
}

assert.match(html, /<link rel="canonical" href="https:\/\/alfvenica\.org\/">/, 'Alfvenica canonical URL missing');
assert.doesNotMatch(html, /\b\d+\s+formulas?\b/i, 'Formula count should not be displayed in the interface');
assert.doesNotMatch(html, /MathJax|Chart\.js|chart\.umd/i, 'Unexpected heavy runtime dependency');
assert.match(html, /role="combobox"[^>]+aria-autocomplete="list"[^>]+aria-controls="searchSuggestions"/, 'Accessible autocomplete combobox missing');
assert.match(html, /id="searchSuggestions"[^>]+role="listbox"/, 'Autocomplete listbox missing');
assert.match(html, /data-symbol-definitions[^>]+aria-label="Symbols and definitions"/, 'Per-calculator Symbols & Definitions section missing');
assert.match(html, /<tbody data-symbol-definitions-body><\/tbody>/, 'Generated definition rows have no UI target');
assert.match(html, /data-view="notation"/, 'Notation navigation entry missing');
assert.match(html, /data-view-section="notation"[^>]+aria-label="Notation and conventions"/, 'Dedicated Notation & Conventions view missing');
assert.match(html, /data-notation-sections/, 'Generated canonical convention sections have no UI target');
assert.match(html, /data-symbol-glossary-search/, 'Searchable symbol glossary control missing');
assert.match(html, /data-symbol-glossary-body/, 'Complete symbol glossary has no UI target');
assert.match(html, /CGS-oriented \(mixed\)/, 'Mixed CGS selector is not qualified');
assert.match(html, /data-unit-system-guide/, 'Generated unit-system guidance has no UI target');
assert.match(html, /data-calculation-warnings[^>]+aria-live="polite"/, 'Accessible calculation warning container missing');
assert.match(html, /data-download-calculation-record[^>]*>Download record<\/button>/, 'Reproducible calculation-record download is missing');
assert.match(html, /JSON record includes canonical inputs and outputs, formula provenance, display units, and active applicability warnings\./, 'Calculation-record scope is not explained in the UI');
assert.match(html, /data-plot-mass-ratio-label/, 'Plot mass-ratio name is not registry-driven');
assert.match(html, /data-plot-mass-ratio-relation/, 'Plot mass-ratio relation is not registry-driven');
assert.doesNotMatch(html, /mkchettri\.in\/alfvenica/, 'Obsolete visible citation URL remains');
assert.doesNotMatch(html, /data-view="validation"|id="validationView"|\?view=validation/, 'The removed Validation page is still linked');
assert.match(html, /<a href="https:\/\/github\.com\/mkchettri8\/alfvenica\/blob\/main\/FORMULA_AUDIT\.md">formula audit<\/a>/, 'About page does not link the formula audit');
assert.match(html, /actions\/workflows\/tests\.yml">automatic tests<\/a>/, 'About page does not link the automatic tests');
assert.doesNotMatch(html, /\b(?:A_REFERENCE|B_IDENTITY|C_UNIT|D_PROPERTY|E_DOMAIN|F_REGRESSION|P_PROVENANCE)\b/, 'Internal validation codes are visible in public HTML');
assert.match(html, /Version 2\.3\.1 · Released 30 December 2026/, 'v2.3.1 release identity is missing');
assert.doesNotMatch(html, /DOI pending/i, 'The page still says that a DOI is pending');
assert.doesNotMatch(html, /release candidate/i, 'Current UI describes v2.3.1 as a release candidate');
assert.doesNotMatch(html, /tag[^<\n]*pending/i, 'Current UI says the v2.3.1 tag is pending');
assert.doesNotMatch(html, /<strong>Last validated<\/strong>/, 'Ambiguous last-validated release label remains');
assert.doesNotMatch(html, /Evidence record date|evidence record dated/i, 'Invented evidence-record date remains');
assert.doesNotMatch(packageMetadata.description, /^Validated\b/i, 'package.json overstates validation status');
assert.doesNotMatch(manifestMetadata.description, /^Validated\b/i, 'Web manifest overstates validation status');

const plainText = value => value.replace(/<[^>]+>/g, ' ').replace(/[\r\n*]+/g, ' ').replace(/\s+/g, ' ').trim();
assert.ok(plainText(html).includes(Meta.citation), 'Website citation differs from release metadata');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
assert.ok(plainText(readme).includes(Meta.citation), 'README citation differs from release metadata');
assert.doesNotMatch(readme, /is a validated, unit-explicit/i, 'README retains an unqualified validated claim');
assert.match(readme, /6 `A_REFERENCE`, 10 `B_IDENTITY`, 1 `C_UNIT`, 5\s+`E_DOMAIN`, and 21 `F_REGRESSION`/, 'README evidence inventory is inaccurate');
assert.equal(packageMetadata.scripts['test:reference'], 'node tests/reference.test.js', 'Reference test script missing');
assert.equal(packageMetadata.scripts['generate:reference'], 'node tests/reference/generate-reference-benchmarks.js', 'Reference generator script missing');
assert.equal(packageMetadata.scripts['test:export'], 'node tests/export.test.js', 'Export/provenance test script missing');
assert.equal(packageMetadata.scripts['test:release'], 'node tests/release.test.js', 'Release-audit script missing');
const formulaAudit = fs.readFileSync(path.join(root, 'FORMULA_AUDIT.md'), 'utf8');
for (const validationClass of ['A_REFERENCE','B_IDENTITY','C_UNIT','D_PROPERTY','E_DOMAIN','F_REGRESSION','P_PROVENANCE']) {
  assert.ok(formulaAudit.includes(validationClass), `Formula audit omits ${validationClass}`);
}
assert.match(formulaAudit, /org\.alfvenica\.reproducible-calculation-record/, 'Formula audit omits reproducible-record schema');
assert.match(formulaAudit, /source commit is explicitly unavailable/, 'Formula audit fabricates or omits source-commit limitation');
assert.match(readme, /Reproducible calculation records/, 'README omits calculation-record documentation');
assert.match(readme, /does not establish scientific\s+correctness/, 'README overstates export provenance');
assert.equal(Meta.applicationName, 'Alfvenica', 'Application provenance name missing');
assert.equal(Meta.constantsRevision, 'NIST CODATA 2022', 'Constants revision metadata missing');
assert.equal(Meta.sourceCommit, null, 'An unverified source commit is exposed');
assert.equal(Meta.sourceCommitStatus, 'UNAVAILABLE_NOT_EMBEDDED', 'Unavailable source commit is not explicit');
assert.equal(Meta.releaseStatus, 'RELEASED', 'Released status is missing');
assert.equal(Meta.releaseDate, '2026-12-30', 'Release date is missing');
assert.equal(Meta.releaseTag, 'v2.3.1', 'Release tag is missing');
const decisionLog = fs.readFileSync(path.join(root, 'SCIENTIFIC_DECISION_LOG.md'), 'utf8');
for (let index = 1; index <= 10; index += 1) assert.match(decisionLog, new RegExp(`SD-${String(index).padStart(2, '0')}`), `Scientific decision SD-${index} missing`);
for (const field of ['Calculator/formula ID', 'Production functions', 'Current implementation', 'Current reference metadata', 'Why quarantined', 'Decision required', 'Would a scientific change alter results?', 'Affected surfaces', 'Source needed', 'Priority', 'Recommended action']) {
  assert.ok(decisionLog.includes(field), `Scientific decision log omits ${field}`);
}
assert.match(decisionLog, /Scientific Resolution Pass 1 changed only the SD-10 production formula/, 'Decision dossier does not isolate the approved scientific change');
const pass2Statuses = {
  'SD-07':'RESOLVED_SCOPE',
  'SD-08':'RESOLVED_TERMINOLOGY',
  'SD-09':'RESOLVED_SOURCE_SEMANTICS',
};
for (const [id,status] of Object.entries(pass2Statuses)) {
  const start = decisionLog.indexOf(`## ${id}`);
  const end = decisionLog.indexOf('\n## ', start + 1);
  const section = decisionLog.slice(start, end === -1 ? undefined : end);
  assert.ok(section.includes('**Status:** `' + status + '`'), `${id}: resolved status missing`);
  assert.match(section, /\*\*Resolution date:\*\* `2026-08-22`/, `${id}: resolution date missing`);
}
assert.doesNotMatch(decisionLog, /\*\*Status:\*\* `OPEN`/, 'A scientific decision remains open');
const citationCff = fs.readFileSync(path.join(root, 'CITATION.cff'), 'utf8');
assert.match(citationCff, new RegExp(`version: ${Meta.version.replace(/\./g, '\\.')}`), 'CITATION.cff version mismatch');
assert.match(citationCff, /^date-released: 2026-12-30$/m, 'CITATION.cff release date mismatch');
assert.doesNotMatch(citationCff, /^doi:/m, 'Unminted v2.3.1 version DOI was invented');
assert.match(citationCff, /value: 10\.5281\/zenodo\.23061642/, 'CITATION.cff omits the DOI for all versions');
assert.equal(packageMetadata.version, Meta.version, 'package.json version mismatch');
assert.match(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), new RegExp(`## ${Meta.version.replace(/\./g, '\\.')}`), 'Changelog version missing');
const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
assert.ok(jsonLdMatch, 'SoftwareApplication JSON-LD missing');
const jsonLd = JSON.parse(jsonLdMatch[1]);
assert.equal(jsonLd['@type'], 'SoftwareApplication', 'Unexpected JSON-LD type');
assert.equal(jsonLd.softwareVersion, Meta.version, 'JSON-LD version mismatch');
assert.equal(jsonLd.dateModified, Meta.validationDate, 'JSON-LD audit date mismatch');
const identityMatch = html.match(/<aside class="about-identity"[^>]*>([\s\S]*?)<\/aside>/);
assert.ok(identityMatch, 'Understated project identity presentation missing');
const identityHtml = identityMatch[1];
assert.equal(plainText(identityHtml), 'Alfvenica · Developed and maintained by Mani K Chettri Version 2.3.1 · Released 30 December 2026 · Source tag v2.3.1 DOI for all versions 10.5281/zenodo.23061642', 'About identity/release text differs from the approved wording');
assert.match(identityHtml, /<a href="https:\/\/mkchettri\.in\/">Mani K Chettri<\/a>/, 'Maintainer website link missing or incorrect');
assert.match(identityHtml, /<a href="https:\/\/github\.com\/mkchettri8\/alfvenica\/releases\/tag\/v2\.3\.1">v2\.3\.1<\/a>/, 'Source-tag link missing or incorrect');
assert.doesNotMatch(identityHtml, /22061119/, 'v1.1.0 DOI is presented as the v2.3.1 DOI');
const footerMatch = html.match(/<footer class="site-footer">([\s\S]*?)<\/footer>/);
assert.ok(footerMatch, 'Global footer missing');
assert.equal(plainText(footerMatch[1]), 'Alfvenica · Developed and maintained by Mani K Chettri', 'Global footer differs from the approved authorship line');
assert.equal((footerMatch[1].match(/<span>/g) || []).length, 1, 'Global footer contains extra content');
assert.doesNotMatch(html, /Author and independence/, 'Old authorship heading remains');
assert.doesNotMatch(html, /final-year PhD candidate/, 'Old PhD-candidate biography remains');
assert.doesNotMatch(html, /Sikkim University/, 'Old institutional affiliation remains in the authorship presentation');
assert.match(html, /ChatGPT and Codex \(OpenAI\), Claude \(Anthropic\) and Gemini \(Google\) assisted with software development, documentation, testing, and technical consistency checks\./, 'Current AI disclosure is missing');
assert.match(html, /All AI-assisted outputs incorporated into Alfvenica were reviewed and verified by the author against the source code, scientific references, and numerical tests, as applicable\./, 'AI author-review statement is missing');
assert.ok(html.includes(Meta.formulaAuditUrl), 'Formula-audit link missing');
assert.ok(html.includes(Meta.ciUrl), 'CI link missing');
assert.ok(html.includes('scientific_correction.yml'), 'Scientific issue route missing');

const workflow = fs.readFileSync(path.join(root, '.github/workflows/tests.yml'), 'utf8');
assert.match(workflow, /actions\/checkout@v5/, 'Checkout action is not on the Node-24 runtime');
assert.match(workflow, /actions\/setup-node@v5/, 'Setup-node action is not on the Node-24 runtime');
assert.match(workflow, /node-version: 24/, 'CI is not testing Node.js 24');

const Registry = require(path.join(root, 'formula-registry.js'));
global.PlasmaFormulaRegistry = Registry;
const Guardrails = require(path.join(root, 'domain-guardrails.js'));
global.PlasmaDomainGuardrails = Guardrails;
const PlotRegistry = require(path.join(root, 'plot-registry.js'));
const Insights = require(path.join(root, 'formula-insights.js'));
const Validation = require(path.join(root, 'validation.js'));
const permittedValidationClasses = new Set(['A_REFERENCE','B_IDENTITY','C_UNIT','D_PROPERTY','E_DOMAIN','F_REGRESSION','P_PROVENANCE']);
for (const record of Validation.run()) assert.ok(permittedValidationClasses.has(record.validationClass), `${record.name}: invalid semantic validation class`);
for (const record of Validation.run()) assert.ok(record.pass, `${record.name}: validation check failed`);
const formulaIds = new Set(Registry.formulas.map(formula => formula.id));
assert.ok(PlotRegistry.metrics.length >= 20, 'Plot registry is unexpectedly small');
assert.equal(Object.keys(Insights.insights).length, Registry.formulas.length, 'Every formula must have one interpretation record');
for (const formula of Registry.formulas) {
  const insight = Insights.insights[formula.id];
  assert.ok(insight, `${formula.id}: physical interpretation missing`);
  assert.ok(insight.significance.length >= 100, `${formula.id}: physical significance is too brief`);
  assert.ok(insight.interpretation.length >= 80, `${formula.id}: result interpretation is too brief`);
  assert.ok(insight.uses.length >= 2, `${formula.id}: research uses missing`);
  assert.ok(insight.related.length >= 2, `${formula.id}: related calculators missing`);
  assert.equal(new Set(insight.related).size, insight.related.length, `${formula.id}: duplicate related calculator`);
  assert.ok(!insight.related.includes(formula.id), `${formula.id}: cannot relate to itself`);
  for (const relatedId of insight.related) assert.ok(formulaIds.has(relatedId), `${formula.id}: unknown related calculator ${relatedId}`);
  assert.ok(formula.references.length > 0, `${formula.id}: at least one reference is required`);
  for (const reference of formula.references) {
    assert.match(reference.url, /^https:\/\//, `${formula.id}: reference must use HTTPS`);
    assert.ok(reference.label.length > 5, `${formula.id}: reference label is too short`);
  }
}

assert.doesNotMatch(html, /class="nav-button[^>]*data-view="plots"/, 'Plasma scales are reached from the calculators and the data, not from the menu');
assert.ok(ids.includes('openScales') && ids.includes('craftScales') && ids.includes('plotsView'), 'A way to the plasma scales is missing');
assert.ok(ids.includes('frequencyHierarchyPlot') && ids.includes('sweepPlot'), 'Plot containers missing');
const standalone = fs.readFileSync(path.join(root, 'alfvenica_standalone.html'), 'utf8');
for (const file of requiredFiles) {
  const escaped = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.doesNotMatch(standalone, new RegExp(`(?:href|src)="${escaped}"`), `Standalone output still depends on ${file}`);
}
assert.ok(standalone.includes(Meta.citation), 'Standalone citation differs from release metadata');
// Spacecraft data page
{
  const pageSource = fs.readFileSync(path.join(root, 'spacecraft-page.js'), 'utf8');
  const wanted = new Set([...pageSource.matchAll(/field\('([A-Za-z0-9]+)'\)/g)].map(match => `craft${match[1]}`));
  for (const id of wanted) assert.ok(ids.includes(id), `spacecraft-page.js references missing HTML ID: ${id}`);
  assert.ok(html.includes('data-view="data"') && html.includes('href="?view=wind"'), 'The Spacecraft data page or the link to prepared files is missing');
  // The first page is the Spacecraft data page, also before the scripts run; the menu starts with it.
  assert.deepEqual([...html.matchAll(/class="nav-button[^"]*" type="button" data-view="([a-z]+)"/g)].map(match => match[1]), ['data', 'calculator', 'notation', 'docs', 'about'], 'Unexpected order of the menu');
  assert.match(html, /<section class="view active" data-view-section="data"/, 'The first page is not the Spacecraft data page');
  assert.equal((html.match(/class="view active"/g) || []).length, 1, 'More than one page is open at the start');
  // The About page says that the figures are drawn without a library, so every script must be a file of the site.
  const about = html.slice(html.indexOf('id="aboutView"'), html.indexOf('</main>'));
  assert.deepEqual([...about.matchAll(/<h2>([^<]+)<\/h2>/g)].map(match => match[1]), ['Sources and privacy', 'AI-assisted development', 'Corrections and contributions', 'How to cite'], 'Unexpected sections on the About page');
  // The documentation: its sections, and a link in the contents for each of them in the same order.
  const docs = html.slice(html.indexOf('id="docsView"'), html.indexOf('id="aboutView"'));
  const contents = [...docs.matchAll(/<li><a href="#(docs-[a-z]+)">([^<]+)<\/a><\/li>/g)].map(match => [match[1], match[2]]);
  assert.deepEqual([...docs.matchAll(/<section id="(docs-[a-z]+)"[^>]*>\s*<h2>([^<]+)<\/h2>/g)].map(match => [match[1], match[2]]), contents, 'The contents of the documentation do not agree with its sections');
  assert.equal(contents.length, 12);
  assert.match(docs, /own code, written in JavaScript, without a plotting library\./);
  assert.match(docs, /It does not calculate wavelets and does not show particle distributions\./);
  // Every button and heading that the documentation quotes exists on the page.
  const named = [...docs.matchAll(/“([^”]+)”/g)].map(match => match[1]), everywhere = html.replace(docs, '') + pageSource;
  for (const name of named) assert.ok(everywhere.includes(name.replace(/ 1$/, '')), `The documentation names “${name}”, which is not on the page`);
  assert.ok([...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].every(match => /^[a-z-]+\.js$/.test(match[1]) && fs.existsSync(path.join(root, match[1]))), 'A script comes from outside the site');
  // Two equal ways to begin; the spacecraft comes before the times; the choices about the figure stand above it.
  const order = ['craftOwn', 'craftKnown', 'craftSource', 'craftFrom', 'craftTo', 'craftQuality', 'craftLoad', 'craftExample', 'craftQuantities', 'craftSecond', 'craftFigure', 'craftCounts', 'craftCompare'].map(id => html.indexOf(`id="${id}"`));
  assert.ok(order.every((place, index) => place > 0 && (index === 0 || place > order[index - 1])), 'Unexpected order of the page');
  const scripts = [...html.matchAll(/<script src="([^"]+)" defer>/g)].map(match => match[1]);
  const standalone = fs.readFileSync(path.join(root, 'build-standalone.js'), 'utf8');
  for (const script of scripts) assert.ok(standalone.includes(`'${script}'`), `${script} is missing in the one-file version`);
}
console.log(`Alfvenica site checks passed: ${ids.length} unique HTML IDs, ${Registry.formulas.length} interpreted calculators, and ${PlotRegistry.metrics.length} plot metrics.`);
