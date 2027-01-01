// News-search widening (Drew's order, 2027-01-01 — "whatever is more
// helpful"): every player in both constructed pools is searched, not
// just the priced/featured names. Pool hits are team-scoped and
// out-only; priced/featured names keep the original behavior.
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
const selectKeyPlayerStories = eval('(function(){\n' + constDecls + '\n' + extractFn('keyPlayerOutSignal') + '\n' + extractFn('selectKeyPlayerStories') + '\nreturn selectKeyPlayerStories;\n})()');
const teamMentionTokens = eval('(' + extractFn('teamMentionTokens') + ')');
// selectKeyPlayerStories references KEY_PLAYER_OUT_PATTERNS via keyPlayerOutSignal's closure-free body:
// keyPlayerOutSignal reads the module-level const; provide it for the eval scope.
const story = (headline, description, published) => ({ headline, description: description || '', published: published || '2027-01-01T10:00:00Z', categories: [] });

const poolOpts = {
  poolNames: new Set(['zion williamson']),
  teamTokensByName: { 'zion williamson': teamMentionTokens('New Orleans Pelicans') },
};

// 1. Pool player, out story, NO team mention -> excluded (could be another club's player)
let s = selectKeyPlayerStories([story('Zion Williamson ruled out against the Lakers')], ['Zion Williamson'], 2, poolOpts);
check('pool out story without team mention is excluded', s.length === 0);

// 2. Pool player, out story WITH team mention -> included and out
s = selectKeyPlayerStories([story("Zion Williamson ruled out for Pelicans' game against the Lakers")], ['Zion Williamson'], 2, poolOpts);
check('pool out story with team mention is included', s.length === 1 && s[0].out === true);

// 3. Pool player, softer story with team mention -> INCLUDED (Drew's correction: not out-only)
s = selectKeyPlayerStories([story('Pelicans list Zion Williamson as questionable for Friday')], ['Zion Williamson'], 2, poolOpts);
check('pool questionable story rides into context', s.length === 1 && s[0].out === false);

// 3b. Pool player, one out + one softer story -> the out story takes the single slot
s = selectKeyPlayerStories([
  story('Pelicans list Zion Williamson as questionable for Friday', '', '2027-01-01T11:00:00Z'),
  story("Zion Williamson ruled out for Pelicans' game against the Lakers", '', '2027-01-01T09:00:00Z'),
], ['Zion Williamson'], 2, poolOpts);
check('pool slot goes to the out story', s.length === 1 && s[0].out === true);

// 4. Pool player, two out stories -> capped at one
s = selectKeyPlayerStories([
  story("Zion Williamson ruled out for Pelicans' game against the Lakers", '', '2027-01-01T09:00:00Z'),
  story('Pelicans announce Zion Williamson will not play Friday', '', '2027-01-01T11:00:00Z'),
], ['Zion Williamson'], 2, poolOpts);
check('pool out stories capped at one', s.length === 1);

// 5. Priced/featured name (not in the pool set): original behavior, no team mention needed
s = selectKeyPlayerStories([story('Gunner Stockton ruled out for the Peach Bowl')], ['Gunner Stockton'], 2, poolOpts);
check('featured out story without team mention still included', s.length === 1 && s[0].out === true);

// 6. Featured name, softer story still rides along (writer guidance)
s = selectKeyPlayerStories([story('Gunner Stockton listed as questionable', 'Gunner Stockton is a game-time decision for Georgia.')], ['Gunner Stockton'], 2, poolOpts);
check('featured questionable story still included, not out', s.length === 1 && s[0].out === false);

// 7. No opts at all: legacy behavior unchanged
s = selectKeyPlayerStories([story('Zion Williamson ruled out against the Lakers')], ['Zion Williamson']);
check('no opts -> legacy inclusion', s.length === 1 && s[0].out === true);

// --- teamMentionTokens ---
check('tokens: full, nickname, place', JSON.stringify(teamMentionTokens('New Orleans Pelicans')) === JSON.stringify(['new orleans pelicans', 'pelicans', 'new orleans']));
check('tokens: two-word team', JSON.stringify(teamMentionTokens('Iowa Hawkeyes')) === JSON.stringify(['iowa hawkeyes', 'hawkeyes']));
check('tokens: empty', teamMentionTokens('').length === 0 && teamMentionTokens(null).length === 0);

// --- wiring pins ---
check('research call passes pool opts', src.includes('env, { poolNames, teamTokensByName })'));
check('research signature takes opts', src.includes('async function fetchKeyPlayerResearch(league, names, env = {}, optsIn)'));
check('selector signature takes opts', src.includes('function selectKeyPlayerStories(articles, names, perPlayerLimit = 2, optsIn)'));
check('wrapper widens from both gate pools', src.includes('for (const [gate, teamName] of [[gateA, args.teamA], [gateB, args.teamB]])'));

console.log(`news-search-widening: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
