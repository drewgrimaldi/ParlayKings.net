// Playing-roster gate (Drew's order, 2027-01-01): the Monte Carlo must
// run on a roster of who is playing that day. The old pool was the full
// roster minus the players ESPN's injury feed marks out — it kept Iowa
// RB Kamari Moulton (out since October, feed silent) through two runs.
// The gate marks any gated player who appears in none of the team's
// last three box scores as Out inside fetchTeamRosterRaw, before the
// pool is built, so every consumer prices the players actually playing.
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

// --- recentCompletedEventIdsFromSchedules ---
const recentIds = eval('(' + extractFn('recentCompletedEventIdsFromSchedules') + ')');
const ev = (id, date, completed) => ({ id, date, competitions: [{ status: { type: { completed } } }] });
const schedA = { events: [ev('1', '2026-11-01T17:00Z', true), ev('2', '2026-11-08T17:00Z', true), ev('3', '2026-11-15T17:00Z', false)] };
const schedB = { events: [ev('2', '2026-11-08T17:00Z', true), ev('4', '2026-12-19T17:00Z', true), ev('5', '2027-01-01T17:00Z', false)] };
check('merges season types and dedupes', JSON.stringify(recentIds([schedA, schedB], 3)) === JSON.stringify(['4', '2', '1']));
check('excludes uncompleted events', !recentIds([schedA, schedB], 10).includes('3') && !recentIds([schedA, schedB], 10).includes('5'));
check('honors the count', recentIds([schedA, schedB], 2).length === 2);
check('tolerates junk payloads', JSON.stringify(recentIds([null, {}, { events: null }], 3)) === JSON.stringify([]));

// --- extractBoxscorePlayerIds ---
const extractIds = eval('(' + extractFn('extractBoxscorePlayerIds') + ')');
const summary = { boxscore: { players: [
  { team: { id: '2294' }, statistics: [
    { athletes: [{ athlete: { id: '5089314' }, stats: ['12', '3'] }, { athlete: { id: '5155048' }, stats: ['7', '1'] }] },
    { athletes: [{ athlete: { id: '111' }, stats: ['2'] }, { athlete: { id: '777' }, stats: [] }] },
  ] },
  { team: { id: '2633' }, statistics: [
    { athletes: [{ athlete: { id: '999' }, stats: ['9'] }] },
  ] },
] } };
const ids = extractIds(summary, '2294');
check('collects only the target team', ids.has('5089314') && ids.has('5155048') && ids.has('111') && !ids.has('999'));
check('a DNP listing (empty stat line) does NOT count as playing', !ids.has('777'));
check('empty on junk', extractIds(null, '2294').size === 0 && extractIds({}, '2294').size === 0);

// --- applyPlayingGate ---
const isPlayerOut = eval('(' + extractFn('isPlayerOut') + ')');
const PLAYING_GATE_FOOTBALL_POSITIONS = { QB: true, RB: true, WR: true, TE: true, K: true, PK: true };
const applyGate = eval('(' + extractFn('applyPlayingGate') + ')');
const mk = (id, pos) => ({ id, position: { abbreviation: pos }, injuries: [] });
const playing = new Set(['qb1', 'rb1', 'wr1', 'g1']);
const fbPool = [mk('qb1', 'QB'), mk('rbX', 'RB'), mk('rb1', 'RB'), mk('wr1', 'WR'), mk('deX', 'DE')];
applyGate(fbPool, playing, 'CFB');
check('football: absent RB is marked out (the Moulton case)', isPlayerOut(fbPool[1]));
check('football: playing QB/RB/WR stay in', !isPlayerOut(fbPool[0]) && !isPlayerOut(fbPool[2]) && !isPlayerOut(fbPool[3]));
check('football: non-gated positions untouched', !isPlayerOut(fbPool[4]));
const bbPool = [mk('g1', 'G'), mk('gX', 'G'), mk('cX', 'C')];
applyGate(bbPool, playing, 'NBA');
check('basketball: whole roster gated', !isPlayerOut(bbPool[0]) && isPlayerOut(bbPool[1]) && isPlayerOut(bbPool[2]));
const alreadyOut = [{ id: 'z', position: { abbreviation: 'RB' }, injuries: [{ status: 'Questionable' }] }];
applyGate(alreadyOut, playing, 'CFB');
check('a non-out designation is replaced only for gated absentees', alreadyOut[0].injuries[0].status === 'Out');
const noopPool = [mk('rbX', 'RB')];
applyGate(noopPool, null, 'CFB');
applyGate(noopPool, new Set(), 'CFB');
check('fail-open: null or empty playing set marks nothing', !isPlayerOut(noopPool[0]));

// --- wiring pins ---
check('gate leagues constant present', src.includes('PLAYING_GATE_LEAGUES'));
check('fetchRecentPlayingIds defined', src.includes('async function fetchRecentPlayingIds('));
check('gate fetches box scores via summary endpoint', src.includes('/summary?event=${eid}'));
check('construction wired inside fetchTeamRosterRaw before the pool drop',
  src.indexOf('constructedPool = buildPlayingPool(pool, playingIds);') > src.indexOf('async function fetchTeamRosterRaw(') &&
  src.indexOf('constructedPool = buildPlayingPool(pool, playingIds);') < src.indexOf('const markedPool = applyNewsOutMarks(constructedPool, newsOutNames);'));

console.log(`playing-roster-gate: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
