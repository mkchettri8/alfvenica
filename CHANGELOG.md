# Changelog

All notable changes to Alfvenica are recorded here.

## 2.4.0 — 2027-01-01

No constant and no calculation of the 70 calculators changed. This version adds analyses to
the Spacecraft data page. They were already on the website, but without a version number.

### Added

- “Download data”: a file with only the values that are needed for further work. The data
  (plasma, fast magnetic field or fluctuations), the time, the quantities and the format
  can be chosen. CSV and DAT files carry a description of every column, its unit, the
  meaning of its time and its source. Every file is read again and compared with the page
  before it is saved. It replaces the former CSV file of the measurements; the names of
  the columns are new, and missing values are written as NaN.
- The medians of the first and the second half of the time can be shown below each median.
- A figure of the shock angle and the shock speed for shorter and longer windows, with a
  CSV file of all five methods.
- A button that also uses Wind fits with uncertain values of the alpha particles, when
  the strict rule leaves out more than half of the data.
- A table of other tools in the Documentation.
- A scatter plot of any two quantities, with the correlations of Pearson and Spearman.
- Shock analysis from two windows: the normal of the shock with magnetic coplanarity,
  velocity coplanarity and three mixed methods, its angle to the magnetic field, its
  speed and its Mach numbers, with a drawing of the field and the flow. The results are
  tested against artificial shocks, the shock database of the Center for Astrophysics
  and Trotta et al. (2023).
- Minimum variance analysis of the fast magnetic field, with the field along the three
  directions, two hodograms, and the change of the directions with the window. It is
  tested against the directions published by Burch et al. (2016).
- A Documentation page with a first analysis, the data sources, the methods and
  equations, comparisons with published results, and what to cite.
- The power spectrum of the magnetic field, from the fast field data of Wind, ACE, Parker
  Solar Probe, Solar Orbiter and MMS. It is drawn for the interval or for each window,
  with the proton gyrofrequency, inertial length and gyroradius marked, and dragging
  across the curve measures a slope. The figure and the values can be saved.
- The data files have the perpendicular electron temperature of MMS.

### Fixed

- The saved times keep the microseconds of the archive instead of only the milliseconds.
- “Show all plasma scales” no longer keeps the electron temperature of an earlier
  interval when the new one has none.
- The shock calculator does not accept a Mach number below 1.
- An exported record says, like the page, when a point lies outside the range of a
  Hellinger fit. At low beta the page says that there is no firehose threshold.
- The note on the lower-hybrid frequency no longer says that the ions are magnetized.
- For Solar Orbiter, minutes without plasma values of good quality are counted as such.
- Times in short intervals are given with seconds.
- The message when CDAWeb cannot be reached no longer blames only the internet connection
  of the reader.
- The documentation gives the right reason why the speed of the shock at Solar Orbiter
  differs from the published one: the windows, not the averages of one minute.

### Removed

- The 95% interval of each median, which was on the website for one day. Within a few
  hours the solar wind often gives too few independent measurements, and a short record
  does not show how many there are. Tests with artificial data showed that the interval
  was then often wrong.

### Changed

- The About page is shorter. How to use Alfvenica and what it does not do are now
  explained in the documentation, and the section on why it was built is gone.
- The known events stand in four groups, and one group is open at a time. Every event
  is a button with its name and its date, and the chosen event is dark.

## 2.3.1 — 2026-12-30

No constant and no calculation of the 70 calculators changed. Two formulas are now written
with the absolute value that was always calculated.

### Changed

- The About page explains how the data are treated and how the figures are made, and
  names the analysis methods that Alfvenica does not have.
- Several sentences are clearer, on the first page, the About page and the page for
  prepared Wind files.

### Fixed

- Every calculator refuses a value outside the range of its input and says which one.
  Before, 27 inputs of 21 calculators accepted such values: an adiabatic index below 1
  gave a negative shock compression, and a negative flow speed a negative Mach number.
- Messages about an empty field use the same name as the field.
- A calculator that asks only for the electron density takes over the measured
  density (n_e = Z n_i). Before, it kept its first value after “Use these medians in
  the calculators”.
- The page Plasma scales refuses an ion charge state that is not a whole number.
  Before, it rounded the number without saying so.
- The Hellinger et al. (2006) calculators say nothing about growth outside the range
  of the fit (parallel beta 0.01 to 30, anisotropy 0.1 to 10).
- The kinetic or inertial Alfvén regime names its use for charge states above 1. The
  formulas of the E × B drift and of the Landau resonance show the absolute value that
  is calculated, and the lower-hybrid assumptions no longer call the ions magnetized.
- Files of Plasma scales call the mass ratio `ion_to_proton_mass_ratio`, not
  `ion_mass_number`.
- The figure of cross helicity and residual energy failed for short intervals in which
  all values were positive and very different.
- In the CSV file, the columns `window_1` and `window_2` say which measurements belong to
  the marked windows. The column `used` alone did not.
- After zooming in, the position of MMS belongs to the interval shown.
- Shares below 1% or above 99% are no longer written as 1% or 99%.
- The largest change of the field strength is described as what it is: a change between
  the medians of five values before and after, at about the given time. A single missing
  measurement at this place is named.
- MMS measurements with a negative parallel electron temperature are left out, the value
  998 that OMNI writes for a beta above 1000 is not taken as a beta, and durations are
  rounded to whole seconds.
- When only the SYM-H index is available, the text no longer says that the magnetic field
  is shown.
- The privacy text on the About page names everything that a request to CDAWeb holds:
  also the variables and any averaging. It also says that the text fonts come from
  Google Fonts.
- Three references now give their article number: King and Papitashvili (2005),
  Hellinger et al. (2006) and Chané et al. (2012).
- The description of the magnetosheath event gives the measured ratio of the proton
  gyroradius to the proton inertial length, typically two to four, not “several”.
- Two details for screen readers: the order of the headings in the list of known
  events, and the name of the button at the top left.

The release source tag is `v2.3.1`. Zenodo DOI: https://doi.org/10.5281/zenodo.25799004

## 2.3.0 — 2026-12-30

Withdrawn on the same day and replaced by 2.3.1, which contains everything listed here.
The measured density did not reach the calculators that ask only for the electron density.

No formula, constant or calculated number of the 70 calculators changed.

### Added

- Known events on the Spacecraft data page, from published papers: shocks and
  storms, unusual solar wind, Parker Solar Probe and Solar Orbiter intervals, and
  MMS intervals in the magnetosheath, at the magnetopause, in the tail and in the
  plasma sheet boundary layer. Each event links to its paper.
- MMS 1 in burst mode, and a second quality rule for thin, hot plasma.
- Times can be written in several natural forms, such as `21 Jan 2012 04:00`. The
  end can be a duration, such as `6 hours`.
- The figure also shows the components of the magnetic field and of the flow, the
  cross helicity and residual energy, and SYM-H for OMNI. The reader chooses what
  is shown.
- “What the data show”: short sentences counted from the values.
- A second spacecraft in the same figure and table, with a time shift that the
  user chooses.
- Earlier, later and zoom. The position of the spacecraft is shown.
- References for the event, the instruments and the methods, also as BibTeX.
- Where no plasma values can be used, the magnetic field is still shown.

### Changed

- alfvenica.org opens on Spacecraft data; the calculators are the second page. Links to
  a calculator, such as `/#total-beta`, work as before.
- The first page shows a finished example at once: the interplanetary shock of
  21 January 2012, from Wind data that are stored with the toolkit. It also works
  without internet and when CDAWeb is slow.
- On a wide screen the form stands beside the results and stays in view.
- The first page says in a few sentences what Alfvenica is. The About page explains in
  six steps how to use it.
- Two equal ways to begin stand side by side: “Your interval”, with the spacecraft first,
  and “Known events”, a list in which one click loads an event.
- The data of the known events are stored with the site, so an event opens at once, also
  when CDAWeb is slow. Every other interval is asked from CDAWeb.
- The choice of quantities and the second spacecraft stand above the figure. A link to
  the page also keeps the chosen quantities.
- Every panel of the figure has a fine frame with tick marks. The downloaded figure is
  183 mm wide, with 7-point text and lettered panels, ready for a journal.
- The Plots page is no longer in the menu. Its scales are now “Plasma scales”,
  opened from a calculator or from the measured medians.
- The page “Spacecraft” is now called “Spacecraft data”.
- The magnetic field of Parker Solar Probe is turned to RTN with the orientation
  given in the same data set.
- Errors, warnings and notes are shown in one calm style, as a soft card with a thin
  outline.
- The CSV file holds every measurement shown in the figure. The column `used` marks
  those that enter the medians.
- The choice of measurements is now called “Data quality”, in plain words and with a
  short explanation. The methods text gives the exact flags.

### Fixed

- Marking a window in the figure no longer selects the text of the page.
- The pages outside the menu (Plasma scales, example states and prepared Wind files)
  have a button that leads back. Opening them no longer loads the page again, so
  data and values stay.
- A measurement whose quality flag is missing is left out.
- The caption of the anisotropy figure names the angular gyrofrequency and the
  range for which Hellinger et al. (2006) give the contours.

The source tag `v2.3.0` remains. The GitHub release and the Zenodo record
(10.5281/zenodo.25797820) were removed; please cite 2.3.1.

## 2.2.0 — 2026-12-30

Withdrawn on the same day and replaced by 2.3.1, which contains everything listed here.
The measured density did not reach the calculators that ask only for the electron density.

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

The source tag `v2.2.0` remains. The GitHub release and the Zenodo record
(10.5281/zenodo.25780103) were removed; please cite 2.3.1.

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
