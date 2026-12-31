'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
function render() {
  require('./build-research-browser.js').build();
  let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  const inlineAsset = (text, file, type) => text.replaceAll(file, `data:${type};base64,${fs.readFileSync(path.join(root, file)).toString('base64')}`);
  // The replacement is a function so that "$" in the code is never read as a pattern.
  html = html.replace('  <link rel="stylesheet" href="styles.css">', () => `  <style>\n${inlineAsset(css, 'assets/fonts/alfvenica-math.woff2', 'font/woff2')}\n  </style>`);
  html = inlineAsset(html, 'assets/favicon.svg', 'image/svg+xml');
  for (const file of ['release-metadata.js', 'plasma-physics.js', 'unit-registry.js', 'symbol-registry.js', 'formula-registry.js', 'domain-guardrails.js', 'plot-registry.js', 'formula-insights.js', 'validation.js', 'reproducible-export.js', 'search.js', 'math-display.js', 'page-text.js', 'research-browser.js', 'wind-workbench.js', 'spacecraft-data.js', 'spacecraft-example.js', 'spectrum.js', 'boundary.js', 'statistics.js', 'data-file.js', 'spacecraft-page.js', 'app.js']) {
    const code = fs.readFileSync(path.join(root, file), 'utf8').replace(/<\/script/gi, '<\\/script');
    html = html.replace(`  <script src="${file}" defer></script>`, () => `  <script>\n${code}\n  </script>`);
  }
  return html;
}
function build() {
  const html = render(), output = path.join(root, 'alfvenica_standalone.html');
  fs.writeFileSync(output, html);
  console.log(`Built ${path.basename(output)} (${Math.round(Buffer.byteLength(html) / 1024)} KiB)`);
  return html;
}
if (require.main === module) build();
module.exports = Object.freeze({ render, build });
