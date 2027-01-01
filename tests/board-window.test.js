// Board window (Drew's order, 2027-01-01): the board shows the last two
// days and loads only those in full. Tallies (season record, 30-day band
// rates) must come out IDENTICAL from the trimmed slice as from the full
// log, or the window would silently change the numbers on the page.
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
const boardDateKey = eval('(' + extractFn('boardDateKey') + ')');
const landingAddDays = eval('(' + extractFn('landingAddDays') + ')');
const boardConfPct = eval('(' + extractFn('boardConfPct') + ')');
const boardWindowFromRecords = eval('(' + extractFn('boardWindowFromRecords') + ')');
const boardBandRates = eval('(' + extractFn('boardBandRates') + ')');
const boardSeasonRecord = eval('(' + extractFn('boardSeasonRecord') + ')');

const rec = (date, result, conf, i) => ({
  id: 'r' + i,
  fields: {
    'Event Date': date, 'Result': result, 'Confidence %': conf,
    'League': 'NBA', 'Bet Label': 'A vs B ' + i, 'Picked Winner': 'A',
    'Notes': 'FULL WRITEUP '.repeat(50) + i
  }
});
const all = [];
let i = 0;
for (let d = 0; d < 40; d++) {
  const date = landingAddDays('2027-01-01', -d);
  const n = 3 + (d % 4);
  for (let k = 0; k < n; k++) {
    const results = ['Win', 'Loss', 'Push', 'Pending'];
    all.push(rec(date, results[(d + k) % 4], 0.52 + ((d * 7 + k * 13) % 40) / 100, i++));
  }
}
all.push({ id: 'bad', fields: { 'Result': 'Win' } }); // no date at all
const win = boardWindowFromRecords(all, '2027-01-01');
check('full holds only today + yesterday', win.full.every((r) => {
  const ed = boardDateKey(r.fields);
  return ed === '2027-01-01' || ed === '2026-12-31';
}));
check('full count matches the two days', win.full.length === all.filter((r) => {
  const ed = boardDateKey(r.fields || {});
  return ed === '2027-01-01' || ed === '2026-12-31';
}).length);
check('trimmed keeps one entry per record', win.trimmed.length === all.length);
check('trimmed carries exactly the six tally fields', win.trimmed.every((r) =>
  JSON.stringify(Object.keys(r.fields).sort()) ===
  JSON.stringify(['Bet Label', 'Confidence %', 'Event Date', 'League', 'Picked Winner', 'Result'])));
check('trimmed drops the writeups', win.trimmed.every((r) => !('Notes' in r.fields)));
const bandsOf = (rs) => JSON.stringify({ b: [...boardBandRates(rs, '2027-01-01').bands.entries()].sort((a, b2) => a[0] - b2[0]), o: boardBandRates(rs, '2027-01-01').overall });
check('band rates identical from trimmed', bandsOf(all) === bandsOf(win.trimmed));
check('season record identical from trimmed', JSON.stringify(boardSeasonRecord(all)) === JSON.stringify(boardSeasonRecord(win.trimmed)));
console.log(`board-window: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
