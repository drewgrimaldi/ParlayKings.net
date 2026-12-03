// NFL confidence deflation: added 2026-10-18 (an extra 5-point
// down-only shave on NFL published confidence, after the calibration
// review flagged the NFL as a leak), REMOVED 2026-11-23 on Drew's
// order (changelog: NFL CONFIDENCE SHAVE REMOVED — with a full season
// of graded data behind the band calibration, NFL confidence logs
// exactly as calibrated, the same as every other league).
// This suite pins the removal: the constant, the function, and the
// application site stay out of the bundle.
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../src/index.js', 'utf8');
let passed = 0, failed = 0;
const check = (name, cond) => { if (cond) passed++; else { failed++; console.log('FAIL:', name); } };
check('deflation constant absent', !src.includes('NFL_CONFIDENCE_DEFLATION_PTS'));
check('deflation function absent', !src.includes('applyNflConfidenceDeflation'));
check('no deflation application after band calibration', !src.includes('applyNflConfidenceDeflation(preDeflation)'));
console.log(`nfl-deflation: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
