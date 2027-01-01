// Roster construction (Drew's order, restated 2027-01-01 12:34 PM ET):
// the pool is BUILT from who is playing — not filtered from the full
// roster. "Every sport that has a roster needs to be on the active
// playing roster for that game. Not a filter that filters out players.
// We just want a roster of exactly who is playing in the game."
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

// --- buildPlayingPool: positive membership only ---
const buildPlayingPool = eval('(' + extractFn('buildPlayingPool') + ')');
const P = (id, name) => ({ id, fullName: name });
const roster = [P('5089314', 'Hank Brown'), P('5093886', 'Kamari Moulton'), P('5155048', 'L.J. Phillips Jr.')];
const evidence = new Set(['5089314', '5155048']);
const built = buildPlayingPool(roster, evidence);
check('construction keeps only players in the playing evidence', JSON.stringify(built.map(p => p.fullName)) === JSON.stringify(['Hank Brown', 'L.J. Phillips Jr.']));
check('the feed-silent out player (Moulton shape) does not exist in the pool', !built.some(p => p.fullName === 'Kamari Moulton'));
check('null evidence -> null (no roster, no simulation)', buildPlayingPool(roster, null) === null);
check('empty evidence -> null', buildPlayingPool(roster, new Set()) === null);
check('non-array pool -> null', buildPlayingPool(null, evidence) === null);
check('numeric ids match string evidence', buildPlayingPool([P(42, 'Num Id')], new Set(['42'])).length === 1);

// --- extractSummaryRosterIds: soccer summary rosters section ---
const extractSummaryRosterIds = eval('(' + extractFn('extractSummaryRosterIds') + ')');
const soccerSummary = { rosters: [
  { team: { id: '364' }, roster: [{ athlete: { id: '11' } }, { athlete: { id: '12' } }] },
  { team: { id: '999' }, roster: [{ athlete: { id: '77' } }] },
] };
const sids = extractSummaryRosterIds(soccerSummary, '364');
check('soccer roster ids are team-scoped', sids.has('11') && sids.has('12') && !sids.has('77') && sids.size === 2);
check('soccer extractor tolerates junk', extractSummaryRosterIds(null, '364').size === 0 && extractSummaryRosterIds({}, '364').size === 0);

// --- league coverage ---
const m = src.match(/var CONSTRUCTED_ROSTER_LEAGUES = (\{[^}]*\})/);
check('CONSTRUCTED_ROSTER_LEAGUES declared', !!m);
const leagues = eval('(' + m[1] + ')');
for (const k of ['NFL', 'CFB', 'NBA', 'WNBA', 'CBB', 'NHL', 'MLB']) check('construction covers ' + k, leagues[k] === true);

// --- wiring pins ---
check('fetchTeamRosterRaw constructs the pool', src.includes('constructedPool = buildPlayingPool(pool, playingIds);'));
check('no evidence -> return null (fail-closed)', src.includes('if (!constructedPool) return null;'));
check('old gate wiring is gone from fetchTeamRosterRaw', !src.includes('applyPlayingGate(pool, playingIds, key)'));
check('news marks apply to the constructed pool', src.includes('applyNewsOutMarks(constructedPool, newsOutNames)'));
check('removedPlayers reports everyone not in the final pool', src.includes('const removedPlayers = pool.filter((p) => !availableSet.has(p))'));
check('MLB window is 6 games', src.includes('key === "MLB" ? 6 : 3'));
check('playing-evidence fetch takes a window count', src.includes('async function fetchRecentPlayingIds(path, teamId, env = null, count = 3)'));
check('soccer evidence uses the summary rosters extractor', src.includes('extractSummaryRosterIds(sum, teamId)'));
check('goalie: pool absence alone no longer marks him unavailable', src.includes('const unavailable = newsOut || (inPool && isPlayerOut(inPool));') && !src.includes('poolPlayers.length > 0 && !inPool'));

console.log(`roster-construction: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
