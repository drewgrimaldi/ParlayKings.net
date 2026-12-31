// Replacement determination (Drew's order, 2026-12-31, ~4:44 PM ET):
// "If the key player is OUT then the replacement needs to be searched
// and researched and then priced into the monte carlo simulations."
// When a key player is out, the replacement is searched in the same
// current coverage that reported him out (extractReplacementName),
// verified against the team's real roster by the caller, researched
// on his own numbers, and priced into the Monte Carlo in the out
// player's place (choosePricedReplacement precedence: coverage-named
// first, usage leader at the role second, neither = the matchup
// declines). Soccer takes the next available scorer on the club
// (pickSoccerReplacement over the ranked list resolveSoccerStarsBy-
// Competition now returns). Determined swaps print in the sim output
// via formatReplacementLine.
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
  src.match(/const REPLACEMENT_NAME_PATTERNS = \[[\s\S]*?\];/)[0],
  src.match(/var SOCCER_STAR_LEAGUE_AVG_GPG = [^;]+;/)[0],
  src.match(/var SOCCER_STAR_SCALE_DIVISOR = [^;]+;/)[0],
  src.match(/var SOCCER_STAR_MIN_MATCHES = [^;]+;/)[0]
].join('\n');
const extractReplacementName = eval(constDecls + '\n(' + extractFn('extractReplacementName') + ')');
const choosePricedReplacement = eval('(' + extractFn('choosePricedReplacement') + ')');
const pickSoccerReplacement = eval('(' + extractFn('pickSoccerReplacement') + ')');
const formatReplacementLine = eval('(' + extractFn('formatReplacementLine') + ')');
const soccerKit = eval('(function(){\n' + constDecls + '\n' +
  extractFn('stripDiacritics') + '\n' + extractFn('matchName') + '\n' +
  extractFn('soccerScorerToStar') + '\n' + extractFn('resolveSoccerStarsByCompetition') +
  '\nreturn resolveSoccerStarsByCompetition;\n})()');

// --- extractReplacementName: coverage names the fill-in ---
check('starts in his place (Demary/County story)',
  extractReplacementName('Silas Demary Jr. will undergo surgery and miss several weeks. Junior County starts in his place.') === 'Junior County');
check('will start (bowl QB change)',
  extractReplacementName('Matt Zollers will start for Missouri against Baylor on Friday.') === 'Matt Zollers');
check('takes over at quarterback',
  extractReplacementName('Brett Brown takes over at quarterback for the Tigers.') === 'Brett Brown');
check('gets the nod after a lowercase lead-in',
  extractReplacementName('With Lacy out, sophomore back Jayden Reed gets the nod.') === 'Jayden Reed');
check('steps in',
  extractReplacementName('Trendon Watford steps in for the Pelicans tonight.') === 'Trendon Watford');
check('plain form story names no replacement',
  extractReplacementName('Silas Demary Jr. poured in 15 points in the win.') === null);
check('team-schedule sentence is not a name',
  extractReplacementName('The team will start its homestand on Tuesday.') === null);
check('empty text yields null', extractReplacementName('') === null);
check('out signal alone yields null',
  extractReplacementName('Zion Williamson has been ruled out for Thursday with lower back pain.') === null);

// --- choosePricedReplacement: precedence ---
const named = { name: 'Junior County', factor: 0.97, out: false };
const usage = { name: 'Next Man', factor: 1.05, out: false };
check('coverage-named replacement is priced first',
  choosePricedReplacement(named, usage).factor === named && choosePricedReplacement(named, usage).basis === 'named');
check('usage leader is the fallback when nobody is named',
  choosePricedReplacement(null, usage).factor === usage && choosePricedReplacement(null, usage).basis === 'usage');
check('an out named factor never prices — usage leader instead',
  choosePricedReplacement({ name: 'Also Out', factor: 1, out: true }, usage).factor === usage);
check('neither determinable returns no factor (the decline case)',
  choosePricedReplacement(null, null).factor === null && choosePricedReplacement(null, null).basis === 'none');
check('an out usage factor never prices',
  choosePricedReplacement(null, { name: 'Out Guy', factor: 1, out: true }).factor === null);

// --- pickSoccerReplacement: next available scorer on the club ---
const saka = { name: 'Bukayo Saka' }, martinelli = { name: 'Gabriel Martinelli' }, odegaard = { name: 'Martin Odegaard' };
const clubList = [saka, martinelli, odegaard];
check('top scorer out -> next scorer on the club',
  pickSoccerReplacement(clubList, new Set(['bukayo saka'])) === martinelli);
check('two out -> third scorer',
  pickSoccerReplacement(clubList, new Set(['bukayo saka', 'gabriel martinelli'])) === odegaard);
check('nobody out -> the star himself (no swap needed upstream)',
  pickSoccerReplacement(clubList, new Set()) === saka);
check('whole list out -> null (no fabricated factor)',
  pickSoccerReplacement(clubList, new Set(['bukayo saka', 'gabriel martinelli', 'martin odegaard'])) === null);
check('empty list -> null', pickSoccerReplacement([], new Set()) === null);
check('array out-set accepted too',
  pickSoccerReplacement(clubList, ['bukayo saka']) === martinelli);

// --- resolveSoccerStarsByCompetition: ranked lists ride along ---
const scorer = (name, teamName, goals, played) => ({ player: { name }, team: { name: teamName }, goals, playedMatches: played });
const compScorers = [{ code: 'PL', scorers: [
  scorer('Bukayo Saka', 'Arsenal FC', 12, 20),
  scorer('Erling Haaland', 'Manchester City FC', 18, 19),
  scorer('Gabriel Martinelli', 'Arsenal FC', 8, 20),
  scorer('Martin Odegaard', 'Arsenal FC', 6, 18)
] }];
const stars = soccerKit(compScorers, 'arsenal', 'manchester city');
check('star A is the club top scorer', stars && stars.starA && stars.starA.name === 'Bukayo Saka');
check('list A carries the club scorers in order',
  Array.isArray(stars.listA) && stars.listA.map((s) => s.name).join('|') === 'Bukayo Saka|Gabriel Martinelli|Martin Odegaard');
check('list B is only the other club', Array.isArray(stars.listB) && stars.listB.length === 1 && stars.listB[0].name === 'Erling Haaland');
check('replacement from the resolved list skips the out star',
  pickSoccerReplacement(stars.listA, new Set(['bukayo saka'])).name === 'Gabriel Martinelli');

// --- formatReplacementLine ---
const line = formatReplacementLine([{ team: 'UConn', out: 'Silas Demary Jr.', in: 'Junior County', statLabel: 'PPG', value: 11.2, basis: 'named as the replacement in current coverage' }]);
check('line names team, out player, replacement, stat, basis',
  line.includes('UConn') && line.includes('Silas Demary Jr.') && line.includes('Junior County') && line.includes('PPG: 11.2') && line.includes('named as the replacement'));
check('line instructs the writer', line.includes('Do not present an out player as playing'));
check('no records -> empty line', formatReplacementLine([]) === '' && formatReplacementLine(null) === '');

console.log(`replacement-determination: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
