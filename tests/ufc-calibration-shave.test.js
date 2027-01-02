// UFC calibration shave (approved by Drew 2026-12-06; implemented
// 2027-01-01 on Drew's order): UFC published confidence takes a
// down-only shave of 3 points at 70% or above, after band calibration
// and before the 80+ band cap, mirroring the NBA shave. 50s and 60s
// bands untouched - no shave was approved for them.
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../src/index.js', 'utf8');
let passed = 0, failed = 0;
const check = (name, cond) => { if (cond) passed++; else { failed++; console.log('FAIL:', name); } };
function extractFn(name) {
  const start = src.indexOf('function ' + name + '(');
  if (start === -1) throw new Error('missing function ' + name);
  let depth = 0, end = -1;
  for (let i = src.indexOf('{', start); i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (!depth) { end = i + 1; break; } }
  }
  return src.slice(start, end);
}
const constDecls = [
  src.match(/const UFC_CALIBRATION_SHAVE_70PLUS_PTS = \d+;/)[0]
].join('\n');
const applyUfcCalibrationShave = eval(constDecls + '\n(' + extractFn('applyUfcCalibrationShave') + ')');
check('75 shaves to 72', applyUfcCalibrationShave(75) === 72);
check('70 shaves to 67', applyUfcCalibrationShave(70) === 67);
check('85 shaves to 82 (80+ cap applies after)', applyUfcCalibrationShave(85) === 82);
check('99 shaves to 96', applyUfcCalibrationShave(99) === 96);
check('69 unchanged', applyUfcCalibrationShave(69) === 69);
check('65 unchanged', applyUfcCalibrationShave(65) === 65);
check('60 unchanged', applyUfcCalibrationShave(60) === 60);
check('59 unchanged', applyUfcCalibrationShave(59) === 59);
check('55 unchanged', applyUfcCalibrationShave(55) === 55);
check('51 stays 51', applyUfcCalibrationShave(51) === 51);
check('exact 50 untouched (50/50 rule owns it)', applyUfcCalibrationShave(50) === 50);
check('non-number passes through', applyUfcCalibrationShave(null) === null && applyUfcCalibrationShave(undefined) === undefined);
check('never raises a number', [51, 55, 59, 60, 69, 70, 80, 99].every((n) => applyUfcCalibrationShave(n) <= n));
check('wired for UFC picks only',
  src.includes('normalizeLeague(pick.league) === "UFC"') &&
  src.includes('applyUfcCalibrationShave(preShave)'));
check('wired after band calibration',
  src.indexOf('applyUfcCalibrationShave(preShave)') > src.indexOf('applyBandCalibration(rawConfidence, finalCalibrationParams)'));
check('wired before the 80+ band cap',
  src.indexOf('applyUfcCalibrationShave(preShave)') < src.indexOf('applyTopBandConfidenceCap(preCap)'));
console.log(`ufc-calibration-shave: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
