// Featured-player search scope + operator outs + ESPN cache clear
// (Drew's orders, 2027-01-01, after the Cotton Bowl writeup featured
// Iowa RB Kamari Moulton — out since October, listed out on the
// official CFP availability report — because the key-player news
// search only ever searched the quarterback, the one player the sim
// prices in football).
// 1) getFeaturedFootballPlayers identifies the featured RB and WR/TE
//    by current-season usage so the wrapper searches them too.
// 2) run_matchup_simulation accepts knownOutPlayers; the wrapper
//    merges them into keyPlayerOutNames BEFORE the core runs.
// 3) The ESPN caches moved to a versioned key namespace
//    (ESPN_CACHE_EPOCH) — bumping it orphans every old entry, which
//    is the cache clear Drew ordered for the rerun.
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

// --- mergeOutNames: pure union behavior ---
const mergeOutNames = eval('(' + extractFn('mergeOutNames') + ')');
check('merge unions both lists', JSON.stringify(mergeOutNames(['A B'], ['C D'])) === JSON.stringify(['A B', 'C D']));
check('merge dedupes case-insensitively', JSON.stringify(mergeOutNames(['Kamari Moulton'], ['kamari moulton'])) === JSON.stringify(['Kamari Moulton']));
check('merge trims and drops blanks', JSON.stringify(mergeOutNames(['  X Y '], ['', '  '])) === JSON.stringify(['X Y']));
check('merge tolerates non-arrays', JSON.stringify(mergeOutNames(null, undefined)) === JSON.stringify([]));
check('merge keeps existing order first', JSON.stringify(mergeOutNames(['B'], ['A', 'B'])) === JSON.stringify(['B', 'A']));

// --- featured football players helper ---
check('getFeaturedFootballPlayers defined', src.includes('async function getFeaturedFootballPlayers('));
const feat = extractFn('getFeaturedFootballPlayers');
check('featured helper is NFL/CFB only', feat.includes('key !== "NFL" && key !== "CFB"'));
check('featured helper selects RB by rushingAttempts', feat.includes('"rushingAttempts"') && feat.includes('"RB"'));
check('featured helper selects WR/TE by receptions', feat.includes('"receptions"') && feat.includes('"WR", "TE"'));
check('featured helper skips feed-designated outs', feat.includes('!isPlayerOut(p)'));
check('featured helper is fail-open (try/catch)', feat.includes('catch (err)'));

// --- wrapper wiring ---
check('wrapper calls featured helper for both teams', src.includes('getFeaturedFootballPlayers(args.league, gateA, env)') && src.includes('getFeaturedFootballPlayers(args.league, gateB, env)'));
check('featured wiring gated to NFL/CFB', src.includes('if (gateKey === "NFL" || gateKey === "CFB")'));
check('featured names pushed into keyNames', src.includes('keyNames.push({ name: n, team: args.teamA })') && src.includes('keyNames.push({ name: n, team: args.teamB })'));

// --- operator outs ---
check('schema exposes knownOutPlayers', src.includes('knownOutPlayers: { type: "array", items: { type: "string" }'));
check('wrapper reads args.knownOutPlayers', src.includes('Array.isArray(args.knownOutPlayers)'));
check('operator outs merged before the core', src.includes('args.keyPlayerOutNames = mergeOutNames(args.keyPlayerOutNames, operatorOutNames)'));
check('news outs merged, never overwritten', src.includes('args.keyPlayerOutNames = mergeOutNames(args.keyPlayerOutNames, kp.outNames)'));
check('outLower built from the merged list', src.includes('new Set(args.keyPlayerOutNames.map('));
check('operator note reaches the writer context', src.includes('OPERATOR-CONFIRMED OUT (verified by the operator against the official availability report'));

// --- ESPN cache clear ---
check('ESPN_CACHE_EPOCH defined', src.includes('const ESPN_CACHE_EPOCH = "2027-01-01-b";'));
check('espnCacheKey uses the epoch namespace', src.includes('sam-tool-cache.internal/espn/${ESPN_CACHE_EPOCH}/'));
check('getEspnCached matches on the versioned key', src.includes('caches.default.match(espnCacheKey(url))'));
check('putEspnCached puts on the versioned key', src.includes('caches.default.put(espnCacheKey(url), cachedResponse)'));
check('news feed cache carries the epoch', src.includes('sam-tool-cache.internal/espn-news/${ESPN_CACHE_EPOCH}/'));

console.log(`featured-player-search: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
