// Player web availability search (Drew's order, 2027-01-01 evening):
// every key player is searched on the live web before the Monte
// Carlo; a two-source, clause-attached hard-out verdict marks him
// out. Plus the CBB Tip-Off sheet matcher and the DNP extractor rule
// (in playing-roster-gate.test.js). Fixtures only — no network.
const fs = require("fs");
const src = fs.readFileSync(__dirname + "/../src/index.js", "utf8");
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log("ok - " + name); }
  else { fail++; console.log("FAIL: " + name); }
}
function sliceFn(name) {
  const start = src.indexOf("function " + name);
  let i = src.indexOf("{", start), depth = 0, j = i;
  for (; j < src.length; j++) { if (src[j] === "{") depth++; else if (src[j] === "}") { depth--; if (depth === 0) break; } }
  return src.slice(start, j + 1);
}
function sliceConst(name) {
  const start = src.indexOf("const " + name);
  const end = src.indexOf("];", start);
  return src.slice(start, end + 2);
}
const code = [
  sliceConst("KEY_PLAYER_OUT_PATTERNS"),
  sliceFn("keyPlayerOutSignal"),
  sliceFn("teamMentionTokens"),
  src.slice(src.indexOf("// === PLAYER WEB SEARCH (BEGIN) ==="), src.indexOf("// === PLAYER WEB SEARCH (END) ===")),
  "global.__x = { parseWebSearchResults, parseLiteSearchResults, webOutVerdict, signalAttaches, tipoffOutNamesFromText };"
].join("\n");
eval(code);
const X = global.__x;

// --- parseWebSearchResults (DuckDuckGo HTML) ---
const ddgHtml = `<div class="result"><h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.espn.com%2Fstory">Kamari Moulton out for season</a></h2><a class="result__snippet" href="#">Iowa running back Kamari Moulton is out.</a></div>
<div class="result"><h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fsi.com%2Fnews">Moulton news</a></h2><a class="result__snippet" href="#">More coverage.</a></div>`;
const blocks = X.parseWebSearchResults(ddgHtml);
check("ddg parser pairs titles/snippets/domains", blocks.length === 2 && blocks[0].domain === "espn.com" && blocks[1].domain === "si.com" && blocks[0].title.includes("Kamari Moulton"));

// --- parseLiteSearchResults ---
const liteHtml = `<tr><td><a class="result-link" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fapnews.com%2Fx">Title One</a></td></tr><tr><td class="result-snippet">Snippet one.</td></tr>`;
const lite = X.parseLiteSearchResults(liteHtml);
check("lite parser works", lite.length === 1 && lite[0].domain === "apnews.com" && lite[0].snippet === "Snippet one.");

// --- webOutVerdict ---
const outBlock = (domain, text) => ({ title: text, snippet: "", domain });
const twoSources = [
  outBlock("espn.com", "Iowa running back Kamari Moulton is out for the season"),
  outBlock("si.com", "Kamari Moulton ruled out as Iowa prepares for the bowl")
];
check("two independent out sources mark him out", X.webOutVerdict(twoSources, "Kamari Moulton", "Iowa Hawkeyes").out === true);
check("one source is never enough", X.webOutVerdict(twoSources.slice(0, 1), "Kamari Moulton", "Iowa Hawkeyes").out === false);
check("same domain twice is still one source", X.webOutVerdict([twoSources[0], { title: "Kamari Moulton out for the season, per Iowa", snippet: "", domain: "espn.com" }], "Kamari Moulton", "Iowa Hawkeyes").out === false);
const conflicted = [
  ...twoSources,
  outBlock("apnews.com", "Kamari Moulton will play Saturday for Iowa")
];
check("a playing signal in the same results vetoes the mark", X.webOutVerdict(conflicted, "Kamari Moulton", "Iowa Hawkeyes").out === false);
const teammateClause = [
  outBlock("espn.com", "Iowa running back Kamari Moulton is out for the season"),
  outBlock("si.com", "Kamari Moulton ruled out as Iowa prepares for the bowl"),
  outBlock("usatoday.com", "During the game that L.J. Phillips Jr. returned from a concussion, the Iowa Hawkeyes faced another injury, this one to guard Kamari Moulton")
];
check("a teammate's 'returned' in another clause does not veto", X.webOutVerdict(teammateClause, "Kamari Moulton", "Iowa Hawkeyes").out === true);
check("questionable never marks out", X.webOutVerdict([outBlock("espn.com", "Iowa lists Kamari Moulton as questionable"), outBlock("si.com", "Kamari Moulton a game-time decision for Iowa")], "Kamari Moulton", "Iowa Hawkeyes").out === false);
check("a hit without his team does not count", X.webOutVerdict([outBlock("espn.com", "Kamari Moulton is out for the season"), outBlock("si.com", "Kamari Moulton ruled out")], "Kamari Moulton", "Iowa Hawkeyes").out === false);

// --- tipoffOutNamesFromText ---
const sheet = "Player Pos Status Note Source Shon Tupuola Murray State F out indefinitely Listed out indefinitely with an undisclosed injury. Action Network 2027-01-01 Other Game Player Pos Status Note Source Roman Domon Murray State F questionable Listed as questionable with a minor knock. Local source 2027-01-01";
const sheetOuts = X.tipoffOutNamesFromText(sheet, ["Shon Tupuola", "Roman Domon", "Nobody Here"]);
check("tipoff sheet: out indefinitely marks out", sheetOuts.includes("Shon Tupuola"));
check("tipoff sheet: questionable does not mark out", !sheetOuts.includes("Roman Domon"));
check("tipoff sheet: absent name does not mark out", !sheetOuts.includes("Nobody Here"));

console.log(`\nplayer-web-search: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
