/* Alfvenica release metadata shared by the interface and automated checks. */
(function initReleaseMetadata(root, factory) {
  const metadata = factory();
  if (typeof module === 'object' && module.exports) module.exports = metadata;
  root.AlfvenicaRelease = metadata;
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildReleaseMetadata() {
  'use strict';

  return Object.freeze({
    applicationName: 'Alfvenica',
    version: '2.3.1',
    releaseStatus: 'RELEASED',
    releaseDate: '2026-12-30',
    releaseTag: 'v2.3.1',
    validationDate: '2026-12-30',
    constantsRevision: 'NIST CODATA 2022',
    constantsSourceLabel: 'NIST CODATA 2022 constants',
    constantsSourceUrl: 'https://physics.nist.gov/cuu/Constants/',
    sourceCommit: null,
    sourceCommitStatus: 'UNAVAILABLE_NOT_EMBEDDED',
    buildKind: 'browser-source-or-generated-standalone',
    physicsCoreBaseline: '9ad37ae',
    physicsCoreBaselineStatus: 'V1_1_0_RELEASED_FROZEN',
    physicsCoreChangeSet: 'SCIENTIFIC_RESOLUTION_PASS_1_SD_10',
    physicsCoreSha256: 'e6b039b9f18428a761fe4fd2b5616f1530ec26e875436ae616988aa52fac4756',
    formulaSmokeCount: 70,
    plotMetricCount: 28,
    htmlIdCount: 272,
    repositoryUrl: 'https://github.com/mkchettri8/alfvenica',
    versionDoi: null,
    versionDoiStatus: 'PENDING',
    versionDoiUrl: null,
    zenodoRecordUrl: null,
    // Zenodo keeps 2.0.0 and later under this DOI for all versions; v1.1.0 is a separate record.
    conceptDoi: '10.5281/zenodo.23061642',
    baseApplicationVersion: '1.1.0',
    baseVersionDoi: '10.5281/zenodo.22061119',
    physicsBaselineUrl: 'https://github.com/mkchettri8/alfvenica/commit/9ad37ae88fddba4cf898099cf96b821a75829ee9',
    ciUrl: 'https://github.com/mkchettri8/alfvenica/actions/workflows/tests.yml',
    formulaAuditUrl: 'https://github.com/mkchettri8/alfvenica/blob/main/FORMULA_AUDIT.md',
    scientificIssueUrl: 'https://github.com/mkchettri8/alfvenica/issues/new?template=scientific_correction.yml',
    citation: 'Chettri, M. K. (2026). Alfvenica: Interactive Space Plasma Toolkit (Version 2.3.1) [Computer software]. https://doi.org/10.5281/zenodo.23061642',
    bibtex: '@software{chettri_alfvenica_2026_v2_3_1,\n  author  = {Chettri, Mani K},\n  title   = {Alfvenica: Interactive Space Plasma Toolkit},\n  version = {2.3.1},\n  year    = {2026},\n  doi     = {10.5281/zenodo.23061642},\n  url     = {https://github.com/mkchettri8/alfvenica}\n}',
  });
}));
