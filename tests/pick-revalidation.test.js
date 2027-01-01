// Pre-start pick revalidation (Drew's order, 2027-01-01 evening):
// the model re-checks its own pending picks before they start; a
// writeup that names a player confirmed out voids the pick. These
// tests cover the pure pieces — named-player extraction from a
// writeup and the void decision. Fixtures only — no network.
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
const blockStart = src.indexOf("// === PRE-START PICK REVALIDATION (BEGIN) ===");
const blockEnd = src.indexOf("// === PRE-START PICK REVALIDATION (END) ===");
check("revalidation block present", blockStart >= 0 && blockEnd > blockStart);
const code = [
  sliceFn("escapeRegExp"),
  src.slice(blockStart, blockEnd),
  "global.__x = { namedPlayersInWriteup, revalidationOuts, nameAppearsInText };"
].join("\n");
eval(code);
const X = global.__x;

// --- the Malkin case (real writeup text from the 2027-01-01 record) ---
const wildPensWriteup = "Pittsburgh answers through Sidney Crosby taking every hard matchup draw as the tilt center with Evgeni Malkin driving second-line creation right behind him and Bryan Rust finishing off the wing, while Minnesota counters in front of confirmed starter Jesper Wallstedt at .904. Malkin slows a power play down with Karlsson walking the line.";
const universe = [
  { name: "Evgeni Malkin", team: "Pittsburgh Penguins" },
  { name: "Sidney Crosby", team: "Pittsburgh Penguins" },
  { name: "Bryan Rust", team: "Pittsburgh Penguins" },
  { name: "Erik Karlsson", team: "Pittsburgh Penguins" },
  { name: "Jesper Wallstedt", team: "Minnesota Wild" },
  { name: "Kirill Kaprizov", team: "Minnesota Wild" }
];
const named = X.namedPlayersInWriteup(wildPensWriteup, universe).map((p) => p.name);
check("full names found (Malkin, Crosby, Rust, Wallstedt)", ["Evgeni Malkin", "Sidney Crosby", "Bryan Rust", "Jesper Wallstedt"].every((n) => named.includes(n)));
check("Karlsson found by unique last name", named.includes("Erik Karlsson"));
check("player not in the writeup is not named (Kaprizov)", !named.includes("Kirill Kaprizov"));

// --- ambiguous last names never match ---
const twoKarlssons = [
  { name: "Erik Karlsson", team: "Pittsburgh Penguins" },
  { name: "William Karlsson", team: "Vegas Golden Knights" }
];
const amb = X.namedPlayersInWriteup("Karlsson walking the line all night.", twoKarlssons);
check("ambiguous last name matches nobody", amb.length === 0);

// --- word boundaries: Clarkson is not Clark ---
const clarkU = [{ name: "Ty Clark III", team: "Wake Forest Demon Deacons" }];
check("Clarkson does not name Clark", X.namedPlayersInWriteup("Clarkson carried the load.", clarkU).length === 0);
check("full name names him", X.namedPlayersInWriteup("Ty Clark III grinding early downs.", clarkU).map((p) => p.name).includes("Ty Clark III"));

// --- the void decision ---
const malkinNamed = [{ name: "Evgeni Malkin", team: "Pittsburgh Penguins" }];
check("designation out voids", X.revalidationOuts(malkinNamed, { "Pittsburgh Penguins": new Set(["evgeni malkin"]) }, [], []).length === 1);
check("web out (two-source verdict upstream) voids", X.revalidationOuts([{ name: "Stephon Castle", team: "San Antonio Spurs" }], {}, ["Stephon Castle"], []).length === 1);
check("sheet out voids", X.revalidationOuts([{ name: "Shon Tupuola", team: "Murray State Racers" }], {}, [], ["Shon Tupuola"]).length === 1);
check("no signal, no void", X.revalidationOuts(malkinNamed, { "Pittsburgh Penguins": new Set() }, [], []).length === 0);
check("other team's designation does not touch him", X.revalidationOuts(malkinNamed, { "Minnesota Wild": new Set(["evgeni malkin"]) }, [], []).length === 0);
const both = X.revalidationOuts(malkinNamed, { "Pittsburgh Penguins": new Set(["evgeni malkin"]) }, ["Evgeni Malkin"], []);
check("one entry per player even with two signals", both.length === 1 && both[0].via === "the ESPN injury report");

// --- wiring: revalidation runs inside the alert pass, before held
//     pick alerts release; the hold release drops voided records ---
const passBody = src.slice(src.indexOf("async function runAlertPass"), src.indexOf("async function processBgJobs"));
check("revalidation runs in the alert pass before hold release", passBody.indexOf("runPickRevalidation(env, kv)") >= 0 && passBody.indexOf("runPickRevalidation(env, kv)") < passBody.indexOf("runPickHoldRelease(env, kv)"));
check("hold release filters voided record ids", src.includes("voidedIds.has(pid[1])"));
check("fresh web search option exists", src.includes("optsIn && optsIn.fresh"));
check("board builders skip Void", (src.match(/landingResultOf\(\(r && r\.fields\) \|\| \{\}\) === "Void"/g) || []).length === 2);
check("payload counts skip Void", src.includes('if (r === "Void") continue;'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
