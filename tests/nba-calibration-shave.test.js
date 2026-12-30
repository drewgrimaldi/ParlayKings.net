// NBA calibration shave (approved by Drew 2026-12-02 on the calibration
// brief; implemented 2026-12-30 on Drew's order): the NBA 70s band is
// the model's persistent leak - the 2026-12-29 brief measured the 70s
// band at -16.3 (n=94) while the 60s band ran +5.3. NBA published
// confidence takes a down-only shave of 3 points at 70% or above, after
// band calibration and before the 80+ band cap. 50s and 60s bands
// untouched - no shave was approved for them.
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
  src.match(/const NBA_CALIBRATION_SHAVE_70PLUS_PTS = \d+;/)[0]
].join('\n');
const applyNbaCalibrationShave = eval(constDecls + '\n(' + extractFn('applyNbaCalibrationShave') + ')');
// 70+ band: 3-point shave.
check('75 shaves to 72', applyNbaCalibrationShave(75) === 72);
check('70 shaves to 67', applyNbaCalibrationShave(70) === 67);
check('85 shaves to 82 (80+ cap applies after)', applyNbaCalibrationShave(85) === 82);
check('99 shaves to 96', applyNbaCalibrationShave(99) === 96);
// 60s band: untouched - it ran +5.3 in the Dec 29 brief.
check('69 unchanged', applyNbaCalibrationShave(69) === 69);
check('65 unchanged', applyNbaCalibrationShave(65) === 65);
check('60 unchanged', applyNbaCalibrationShave(60) === 60);
// 50s band: untouched - no shave was approved for it.
check('59 unchanged', applyNbaCalibrationShave(59) === 59);
check('55 unchanged', applyNbaCalibrationShave(55) === 55);
check('51 stays 51', applyNbaCalibrationShave(51) === 51);
// Exact 50 is sacred: the 50/50 rule owns it.
check('exact 50 untouched (50/50 rule owns it)', applyNbaCalibrationShave(50) === 50);
check('non-number passes through', applyNbaCalibrationShave(null) === null && applyNbaCalibrationShave(undefined) === undefined);
check('never raises a number', [51, 55, 59, 60, 69, 70, 80, 99].every((n) => applyNbaCalibrationShave(n) <= n));
// Wiring: NBA picks only, after band calibration, before the 80+ cap.
check('wired for NBA picks only',
  src.includes('normalizeLeague(pick.league) === "NBA"') &&
  src.includes('applyNbaCalibrationShave(preShave)'));
check('wired after band calibration',
  src.indexOf('applyNbaCalibrationShave(preShave)') > src.indexOf('applyBandCalibration(rawConfidence, finalCalibrationParams)'));
check('wired before the 80+ band cap',
  src.indexOf('applyNbaCalibrationShave(preShave)') < src.indexOf('applyTopBandConfidenceCap(preCap)'));
console.log(`nba-calibration-shave: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
