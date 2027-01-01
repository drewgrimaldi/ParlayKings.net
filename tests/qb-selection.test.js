// QB SELECTION (2027-01-01): the priced quarterback must be the man
// actually playing. Two data-layer defects priced backups in the Jan 1
// bowl writeups: (1) CFB overview splits are labeled by season year, so
// the strict usage read silently returned null and the minimum-usage
// gate never fired — 1-attempt and 3-attempt backups outranked the
// starters on raw rating; (2) Georgia's roster payload does not contain
// Gunner Stockton at all, so the priced QB now falls back to the
// passing leader of the team's last three box scores.
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "src", "index.js"), "utf8");

function extractFn(name) {
  const start = src.indexOf(`function ${name}(`);
  assert(start >= 0, `${name} not found`);
  let i = src.indexOf("{", start), depth = 0, j = i;
  for (; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}") { depth--; if (depth === 0) { j++; break; } }
  }
  return src.slice(start, j);
}
eval(extractFn("extractPassingAttempts"));

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log("ok -", name); } catch (e) { fail++; console.log("FAIL -", name, e.message); } }

const georgiaSummary = {
  boxscore: { players: [
    { team: { id: "61" }, statistics: [
      { name: "passing", labels: ["C/ATT", "YDS", "AVG", "TD", "INT", "QBR"], athletes: [
        { athlete: { id: "4685578", displayName: "Gunner Stockton" }, stats: ["20/25", "255", "10.2", "1", "0", "97.1"] },
        { athlete: { id: "5079679", displayName: "Ryan Puglisi" }, stats: ["2/4", "30", "7.5", "0", "0", "80.0"] }
      ]},
      { name: "rushing", labels: ["CAR", "YDS"], athletes: [
        { athlete: { id: "4685578", displayName: "Gunner Stockton" }, stats: ["7", "40"] }
      ]}
    ]},
    { team: { id: "2294" }, statistics: [
      { name: "passing", labels: ["C/ATT", "YDS"], athletes: [
        { athlete: { id: "5089314", displayName: "Hank Brown" }, stats: ["18/30", "200"] }
      ]}
    ]}
  ]}
};

t("attempts come from the C/ATT slash, right team only", () => {
  const m = extractPassingAttempts(georgiaSummary, 61);
  assert.strictEqual(m.get("4685578").attempts, 25);
  assert.strictEqual(m.get("4685578").name, "Gunner Stockton");
  assert.strictEqual(m.get("5079679").attempts, 4);
  assert(!m.has("5089314"), "opponent QB must not appear");
});
t("rushing group is not counted as passing", () => {
  const m = extractPassingAttempts(georgiaSummary, "61");
  assert.strictEqual(m.get("4685578").attempts, 25);
});
t("missing boxscore returns an empty map", () => {
  assert.strictEqual(extractPassingAttempts({}, 61).size, 0);
  assert.strictEqual(extractPassingAttempts(null, 61).size, 0);
});
t("strict overview lookup falls back to the newest year split", () => {
  assert(src.includes("yearSplits"), "year-split fallback missing");
  assert(src.includes('/^\\d{4}$/.test(String(s.displayName || ""))'), "year-split matcher missing");
});
t("box-score passing leader + shared event-id helpers exist", () => {
  assert(src.includes("async function fetchBoxscorePassingLeader("), "leader helper missing");
  assert(src.includes("async function fetchRecentCompletedEventIds("), "event-id helper missing");
});
t("QB factor falls back to the box-score leader below the usage bar", () => {
  const seg = src.slice(src.indexOf("async function getKeyPlayerFactor("), src.indexOf("async function getSpecificKeyPlayerFactor("));
  assert(seg.includes("fetchBoxscorePassingLeader(sportPath, rosterData.team?.id, env)"), "leader not wired into the QB factor");
  assert(seg.includes("(top.usage || 0) < minUsage"), "usage-bar condition missing");
});
t("playing gate reuses the shared event-id helper", () => {
  const at = src.indexOf("async function fetchRecentPlayingIds(");
  const seg = src.slice(at, at + 1600);
  assert(seg.includes("fetchRecentCompletedEventIds(path, teamId, env, count)"), "gate does not use the shared helper");
});
t("ESPN cache epoch bumped for the fresh bowl run", () => {
  assert(src.includes('const ESPN_CACHE_EPOCH = "2027-01-01-b";'), "epoch not bumped");
});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
