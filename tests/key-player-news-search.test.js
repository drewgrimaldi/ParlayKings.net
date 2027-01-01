// Key-player news search (Drew's order, 2026-12-31): the matchup research
// search is focused on the key players the simulation prices through and
// runs BEFORE the Monte Carlo loop. A current-news story that names a key
// player and carries an explicit out signal in the same headline or
// sentence marks him news-out. The matchup is NEVER declined over it
// (Drew's correction): the player is marked out of the pool inside
// fetchTeamRosterRaw (applyNewsOutMarks), the same usage selection that
// picked him identifies the fill-in, and the Monte Carlo runs on the
// players actually playing. Softer signals (questionable / doubtful /
// game-time decision) never mark a player out — those stories ride into
// the writer's context as a KEY PLAYER NEWS block. Fail-open: no story,
// no mark, simulation proceeds exactly as before.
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
  src.match(/const KEY_PLAYER_OUT_PATTERNS = \[[\s\S]*?\];/)[0]
].join('\n');
const keyPlayerOutSignal = eval(constDecls + '\n(' + extractFn('keyPlayerOutSignal') + ')');
const selectKeyPlayerStories = eval('(function(){\n' + constDecls + '\n' + extractFn('keyPlayerOutSignal') + '\n' + extractFn('selectKeyPlayerStories') + '\nreturn selectKeyPlayerStories;\n})()');
const formatKeyPlayerStories = eval('(' + extractFn('formatKeyPlayerStories') + ')');
const poolKit = eval('(function(){\n' + extractFn('isRosterIrDesignated') + '\n' + extractFn('isPlayerOutStatus') + '\n' + extractFn('applyNewsOutMarks') + '\n' + extractFn('dropUnavailablePlayers') + '\nreturn { applyNewsOutMarks, dropUnavailablePlayers };\n})()');

const art = (headline, description, published) => ({ headline, description, published, categories: [] });

// --- keyPlayerOutSignal: hard-out phrases only ---
check('ruled out is a hard out', keyPlayerOutSignal('Demary ruled out for Thursday') === true);
check('will not play is a hard out', keyPlayerOutSignal('He will not play tonight') === true);
check('opted out is a hard out', keyPlayerOutSignal('Baugh opted out to prepare for the draft') === true);
check('opt-out noun is a hard out', keyPlayerOutSignal('Another opt-out for the Trojans') === true);
check('season-ending is a hard out', keyPlayerOutSignal('a season-ending knee injury') === true);
check('injured reserve is a hard out', keyPlayerOutSignal('placed on injured reserve') === true);
check('surgery is a hard out', keyPlayerOutSignal('will undergo surgery on his left hand') === true);
check('out + injury in one clause is a hard out', keyPlayerOutSignal('remains out with a hand injury') === true);
check('questionable is NOT a hard out', keyPlayerOutSignal('Jennings is questionable with an ankle injury') === false);
check('doubtful is NOT a hard out', keyPlayerOutSignal('Raphael is doubtful for the bowl') === false);
check('game-time decision is NOT a hard out', keyPlayerOutSignal('a game-time decision') === false);
check('lights-out shooting is NOT a hard out', keyPlayerOutSignal('He was lights out from three') === false);
check('plain form story is NOT a hard out', keyPlayerOutSignal('Demary poured in 15 points in the win') === false);

// --- selectKeyPlayerStories: naming, scoping, suffix names ---
const demaryOut = art("UConn's Silas Demary Jr. ruled out after hand surgery",
  'Silas Demary Jr. will undergo surgery and miss several weeks. Junior County starts in his place.', '2026-12-30T10:00:00Z');
let stories = selectKeyPlayerStories([demaryOut], ['Silas Demary Jr.']);
check('story naming the key player is selected', stories.length === 1);
check('headline out signal marks the player out', stories.length === 1 && stories[0].out === true);
check('name with Jr. suffix matches (letter-boundary, not \\b)', stories.length === 1 && stories[0].name === 'Silas Demary Jr.');

const formStory = art('Silas Demary Jr. pours in 15 as UConn rolls',
  'Silas Demary Jr. added 6 assists in the win.', '2026-12-30T10:00:00Z');
stories = selectKeyPlayerStories([formStory], ['Silas Demary Jr.']);
check('form story is selected but not out', stories.length === 1 && stories[0].out === false);

const otherPlayer = art('Braylon Mullins scores 19 for UConn',
  'Mullins led the Huskies with 19 points.', '2026-12-30T10:00:00Z');
stories = selectKeyPlayerStories([otherPlayer], ['Silas Demary Jr.']);
check('story naming only another player is not selected', stories.length === 0);

// Same-sentence scoping: the signal must share a sentence with the name.
const teammateOut = art('UConn shorthanded again',
  'Silas Demary Jr. watched from the bench in street clothes. His backup was ruled out of the second half after a fall.', '2026-12-30T10:00:00Z');
stories = selectKeyPlayerStories([teammateOut], ['Silas Demary Jr.']);
check('signal in a different sentence does not mark him out', stories.length === 1 && stories[0].out === false);

const descOut = art('UConn prepares for Butler',
  'The Huskies will go without their lead guard. Silas Demary Jr. is sidelined with a hand injury and remains out.', '2026-12-30T10:00:00Z');
stories = selectKeyPlayerStories([descOut], ['Silas Demary Jr.']);
check('signal sharing a sentence with the name marks him out', stories.length === 1 && stories[0].out === true);

const questionable = art('Jennings questionable for Sun Bowl',
  'Kevin Jennings is questionable with an ankle injury and a game-time decision.', '2026-12-30T10:00:00Z');
stories = selectKeyPlayerStories([questionable], ['Kevin Jennings']);
check('questionable story selected, not out', stories.length === 1 && stories[0].out === false);

// Per-player cap and out-first ordering.
const many = [
  art('Kevin Jennings throws for 300 in win', 'Jennings was sharp.', '2026-12-29T10:00:00Z'),
  art('Kevin Jennings questionable', 'Kevin Jennings is questionable.', '2026-12-30T09:00:00Z'),
  art('Kevin Jennings ruled out of Sun Bowl', 'Kevin Jennings ruled out.', '2026-12-30T08:00:00Z'),
  art('Kevin Jennings speaks to media', 'Jennings talked Tuesday.', '2026-12-28T10:00:00Z')
];
stories = selectKeyPlayerStories(many, ['Kevin Jennings'], 2);
check('per-player cap holds at 2', stories.length === 2);
check('out story sorts first', stories.length === 2 && stories[0].out === true);

// --- formatKeyPlayerStories ---
check('empty stories format to empty string', formatKeyPlayerStories([]) === '');
const block = formatKeyPlayerStories([{ name: 'Kevin Jennings', headline: 'Jennings questionable', desc: 'Ankle.', when: 0, out: false }]);
check('block carries the KEY PLAYER NEWS header', block.includes('KEY PLAYER NEWS'));
check('block names the player and headline', block.includes('Kevin Jennings') && block.includes('Jennings questionable'));
check('block carries the questionable instruction', block.includes('do not build the writeup around him'));
check('block says the replacement was searched, researched, and priced in', block.includes('his replacement was searched, researched, and priced into the Monte Carlo in his place'));
check('block never mentions declining', !/declin/i.test(block));

// --- applyNewsOutMarks + the pool: priced without him, fill-in remains ---
const mkPlayer = (name, injuries) => ({ fullName: name, displayName: name, injuries: injuries || [] });
let pool = [mkPlayer('Silas Demary Jr.'), mkPlayer('Junior County'), mkPlayer('Braylon Mullins')];
let marked = poolKit.applyNewsOutMarks(pool.map((p) => ({ ...p })), ['Silas Demary Jr.']);
check('news-out player is marked Out on his roster entry', marked[0].injuries[0].status === 'Out');
check('teammates are untouched by the mark', marked[1].injuries.length === 0 && marked[2].injuries.length === 0);
let priced = poolKit.dropUnavailablePlayers(marked);
check('pool drops the news-out player — the game is priced without him', priced.length === 2 && priced.every((p) => p.fullName !== 'Silas Demary Jr.'));
check('the fill-in stays in the pool to be priced', priced.some((p) => p.fullName === 'Junior County'));
let casePool = poolKit.applyNewsOutMarks([mkPlayer('Silas Demary Jr.')], ['silas demary jr.']);
check('marking is case-insensitive', casePool[0].injuries[0].status === 'Out');
let noop = poolKit.applyNewsOutMarks([mkPlayer('Silas Demary Jr.')], []);
check('no names, no marks', noop[0].injuries.length === 0);
let nullNoop = poolKit.applyNewsOutMarks([mkPlayer('Silas Demary Jr.')], null);
check('null names, no marks', nullNoop[0].injuries.length === 0);
let otherTeam = poolKit.applyNewsOutMarks([mkPlayer('Silas Demary Jr.')], ['Kevin Jennings']);
check('a name from another matchup does not mark him', otherTeam[0].injuries.length === 0);

// --- Wiring: the check runs in runMatchupSimulation BEFORE the core ---
const wrapperStart = src.indexOf('async function runMatchupSimulation(');
const coreCall = src.indexOf('runMatchupSimulationCore(args, env)', wrapperStart);
const checkCall = src.indexOf('fetchKeyPlayerResearch(args.league', wrapperStart);
check('wrapper calls fetchKeyPlayerResearch', checkCall !== -1);
check('key-player check runs before runMatchupSimulationCore (before the Monte Carlo loop)', checkCall !== -1 && coreCall !== -1 && checkCall < coreCall);
check('wrapper hands the out names to the core — no decline anywhere', src.slice(wrapperStart, coreCall).includes('args.keyPlayerOutNames = mergeOutNames(args.keyPlayerOutNames, kp.outNames)') && !src.includes('CANNOT_VERIFY: Current coverage reports a key player'));
check('key-player news block is prepended to the writer context', src.includes('${keyPlayerNewsText ? `${keyPlayerNewsText}'));
check('MLB key players come from probable pitchers', src.slice(wrapperStart, coreCall).includes('getMLBProbablePitchers(args.teamA, args.teamB, args.eventDate, env)'));
check('soccer key players come from top scorers', src.slice(wrapperStart, coreCall).includes('getSoccerStarFactors(env, args.teamA, args.teamB)'));
check('roster-gate rosters feed the key-player selection', src.slice(wrapperStart, coreCall).includes('getKeyPlayerFactor(args.league, gateA, env)'));
check('core prices the marked pool at all four branch roster fetches', (src.match(/fetchTeamRosterRaw\(league, teamA, env, keyPlayerOutNames\)/g) || []).length === 4);
check('fetchTeamRosterRaw marks before it drops', src.includes('const markedPool = applyNewsOutMarks(constructedPool, newsOutNames)') && src.indexOf('applyNewsOutMarks(constructedPool, newsOutNames)') < src.indexOf('dropUnavailablePlayers(markedPool)'));
check('writer rosters exclude the out player too', src.includes('getTeamRoster({ league: args.league, team: args.teamA, newsOutNames: args.keyPlayerOutNames }, env)'));
check('news-out probable MLB starter is nulled and a rotation replacement is determined', src.includes('mlbOutA = pitchers.pitcherA.name; pitchers.pitcherA = null') && src.includes('getMlbRotationReplacement(teamA, env, keyPlayerOutNames)'));
check('out probable NHL starter falls back to the fill-in and records the swap', src.includes('fillIn.replacedOutName = confirmed.name'));

console.log(`key-player-news-search: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
