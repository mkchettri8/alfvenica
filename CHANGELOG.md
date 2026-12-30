# Changelog

All notable changes to Alfvenica are recorded here.

## 2.2.0 — 2026-12-30

No formula, constant or calculated number of the 70 calculators changed.

### Added

- Spacecraft page: public data of Wind, ACE, OMNI, Parker Solar Probe, Solar
  Orbiter and MMS 1 come directly from NASA CDAWeb, without a file upload. The
  page shows the time series, the plasma parameters with their 10th and 90th
  percentiles, and how many measurements were left out and why.
- Two time windows can be compared, for example before and after a shock.
- Proton temperature anisotropy against parallel beta for Wind and MMS, with the
  contours of Hellinger et al. (2006).
- Medians can be used in all calculators. Results can be kept as a link, a CSV
  file, a figure (SVG) and a methods text with the dataset DOIs.
- Tests with recorded CDAWeb files, compared with the CfA Interplanetary Shock
  Database, a published MMS interval and the values in OMNI.

### Changed

- The former Wind data page, for files prepared by the user, is linked at the end
  of the Spacecraft page.
- The citation uses the DOI for all versions, 10.5281/zenodo.23061642.

### Fixed

- `release-metadata.js` named the all-versions DOI of the separate v1.1.0 record.

The release source tag is `v2.2.0`.

## 2.1.0 — 2026-12-30

No formula, constant or calculated number changed.

### Changed

- Equations and symbols are drawn as mathematics on every page, with the
  definitions behind them (for example the sound speed with γ = 5/3 in the
  Mach-number and magnetosonic calculators) written under the equation.
- Descriptions, assumptions, notes and warnings are shorter and in plain words.
  Exported records keep their full wording, apart from the two corrected
  definitions named below.
- The opening banner, repeated notices, category column and internal labels were
  removed, so that the calculator is the first thing on the page.
- The Validation page was removed. The same checks run automatically after every
  change, and `FORMULA_AUDIT.md` describes them.
- Darker and larger text, a new phone layout, and plots that stay readable on a
  phone, show values under the pointer and update while values are changed.
  Downloaded figures always have a white background.
- Values of the plasma state are kept when another calculator is opened.
- "Copy values" also copies the inputs.

### Fixed

- An invalid or empty input no longer leaves the previous result on the page.
- The Doppler calculator asks for the angle between the wavevector and the flow,
  which the formula uses; it was described as the angle to the magnetic field,
  also in the exported record.
- A result that is zero at the chosen angle is shown as 0 instead of rounding
  noise such as 4 × 10⁻¹⁷.
- The magnetization σ is described as twice the ratio of magnetic to rest-mass
  energy density, which is what the formula calculates.
- The Parker Solar Probe example no longer gives a distance of 0.3 AU, because
  its field of 500 nT belongs much closer to the Sun.

The release source tag is `v2.1.0`. Zenodo DOI: https://doi.org/10.5281/zenodo.25779045

## 2.0.0 — 2026-09-30

### Wind research pathway and reproducibility

- Added a reproducible Wind `WI_H1_SWE` H1 workflow for two tested intervals,
  with explicit source identities, fit-flag quality handling, and row accounting.
- Added replayable analysis bundles with calculation, implementation-provenance,
  and runtime comparison outcomes.
- Kept nonlinear density-fit precision, interval variation, and equal-time
  sensitivity separate from unavailable full measurement uncertainty.
- Improved the research-facing calculator and Wind workbench presentation and
  expanded reproduction instructions, source conventions, and known limits.

The release source tag is `v2.0.0`. Zenodo DOI: https://doi.org/10.5281/zenodo.23061643. The
v1.1.0 DOI below identifies only the previous release.

## 1.1.0 — 2026-08-22

### Publication and scientific hardening

- Introduced an evidence taxonomy that separates independent references,
  analytical identities, unit anchors, applicability domains, implementation
  regressions, and provenance controls without treating them as equivalent.
- Added independently generated NRL/CODATA reference benchmarks and scientific
  mutation-sensitivity testing with an explicit required-kill gate.
- Added the canonical symbol registry, generated Symbols & Definitions tables,
  and the searchable Notation & Conventions view.
- Independently exercised all display-unit families, separated characteristic
  collision rates from cyclic and angular frequencies, and documented the
  limitations of the CGS-oriented mixed display mode.
- Added structured applicability warnings for unambiguous Coulomb-logarithm,
  nonrelativistic Alfvén-speed, and source-verified Hellinger fit domains.
- Added versioned reproducible calculation records with deterministic canonical
  state serialization, registry-resolved provenance, active warnings, and
  explicit legacy `ion_mass_number` compatibility.
- Closed SD-01 through SD-10 with explicit publication decisions. Clarified the
  scope and terminology of collision rates, collisional resistive transport,
  Coulomb-log estimates, reduced Alfvén models, lower-hybrid approximation,
  Hall/magnetization parameters, and scalar Alfvénicity diagnostics.
- Corrected the reduced low-FLR KAW parallel electric-field ratio to
  `|E_parallel/E_perp|=|k_parallel k_perp|rho_s^2`; this is the only deliberate
  numerical-physics change since v1.0.1.

The `v1.1.0` tag establishes immutable source provenance.

Zenodo DOI: https://doi.org/10.5281/zenodo.22061119

## 1.0.1 — 2026-08-10

### Credibility and usability hardening

- Moved formula search into the upper calculator introduction and added live,
  ranked autocomplete with accent-insensitive matching and keyboard, pointer, and
  touch selection.
- Separated external numerical benchmarks, analytical identities, domain
  safeguards, and default-execution smoke tests in the validation report.
- Added visible version, validation-date, physics-core baseline, formula-audit,
  and public-CI provenance.
- Standardised the citation across the website, README, release metadata, and
  `CITATION.cff`; added Copy citation and Copy BibTeX controls.
- Added `SoftwareApplication` JSON-LD metadata.
- Added primary references to the simplified long-wavelength mirror criterion.
- Reworded KAW/inertial regime classifications as reduced-model orderings rather
  than definitive wave identification.
- Expanded About with project purpose, research motivation, authorship,
  independence, funding status, AI-assisted-development disclosure, limitations,
  and invitations for corrections, contributions, feedback, and collaboration.
- Added formula-specific scientific-issue links and a more reproducible scientific
  correction template.
- Removed irrelevant formula fragments from non-calculator view URLs.
- Updated GitHub Actions to the Node-24-based v5 actions and Node.js 24.
- Added search tests and stricter release-metadata, citation, provenance, and
  validation-category checks.

The canonical numerical physics implementation is unchanged from version 1.0.0.

## 1.0.0 — 2026-08-05

### Public identity and release infrastructure

- Renamed the project from PLASMAform to **Alfvenica**.
- Established `alfvenica.org` as the canonical project address.
- Prepared a dedicated public GitHub repository with citation metadata, contribution guidance, security policy, issue templates, automated tests, and GitHub Pages files.
- Preserved the validated calculation engine, formula registry, scientific interpretations, plotting tools, examples, validation report, and light/dark visual system from PLASMAform 3.2.0.
- No scientific formula or numerical implementation was changed during the rename.
- Prevented misleading preset confirmations on calculators without compatible environment inputs.
- Added physically defined preset derivation for the four Hellinger proton-anisotropy contours.
- Corrected the zero-duration display from `0 μs` to `0 s`.
- Added linkable and refresh-stable Plots, Examples, Validation, and About views through the `view` URL parameter.

## Earlier development history

The scientific and interface history before the public Alfvenica name is documented in [`HISTORY_PLASMAFORM.md`](HISTORY_PLASMAFORM.md).
