// Market anchor tests (2026-10-13; rewritten 2026-12-10).
//
// Drew's order 2026-12-10: the small window is gone and the model plays
// the game. The market price is information in front of the model before
// it decides; on every game the model itself answers whether the market
// is right or the simulation and the data are. Nothing at logging moves
// the pick — no dissent bars, no flip to the favorite, no anchor note.
// marketAnchorDecision survives only as the shadow guard's reference
// judge (shadow mode, changes nothing), so its pure-function checks
// stay. The historical diagnostics checks also stay: records from the
// anchor era still carry their flip notes and must keep classifying.
//
// Layers pinned here:
//  - marketAnchorDecision: the pure decision function (shadow use only).
//  - Wiring: the logger NEVER applies it to the pick — no flip block,
//    no anchor note assignment inside _logBetToAirtableInner.
//  - Prompt: THE GAME instruction carries the new rule; the old MARKET
//    ANCHOR rule and its 45% / 10-point bars are absent.
//  - Private diagnostics: flips / sided / dissent tokens for the hidden
//    TRACK RECORD context (historical records).

const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../src/index.js', 'utf8');

let passed = 0, failed = 0;
function check(label, cond) {
  if (cond) { passed++; }
  else { failed++; console.log('FAIL: ' + label); }
}

function extractFn(name) {
  // Brace counting that ignores braces inside strings, template
  // literals, and comments — a naive counter breaks on any function
  // whose body contains a "{" or "}" literal (bit the suite 2026-10-15).
  const start = src.indexOf('function ' + name + '(');
  if (start === -1) throw new Error('missing function ' + name);
  let i = src.indexOf('{', start), depth = 0;
  let quote = null, lineComment = false, blockComment = false;
  for (; i < src.length; i++) {
    const c = src[i], n = src[i + 1];
    if (lineComment) { if (c === '\n') lineComment = false; continue; }
    if (blockComment) { if (c === '*' && n === '/') { blockComment = false; i++; } continue; }
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '/' && n === '/') { lineComment = true; i++; continue; }
    if (c === '/' && n === '*') { blockComment = true; i++; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  throw new Error('unbalanced ' + name);
}

eval(extractFn('marketAnchorDecision'));
eval(extractFn('anchorPrefix'));
eval(extractFn('normalizeConfPct'));
eval(extractFn('extractFinalScoreFromNotes'));
eval(extractFn('parseScoreMargin'));
eval(extractFn('extractOddsSnapshotFromNotes'));
eval(extractFn('privateDiagForRecord'));

const pick = (confidence, winner) => ({ confidence, winner: winner || 'Dog Team' });
const snap = (winnerImplied, otherImplied, otherName) => ({
  winnerImplied, otherImplied, otherName: otherName == null ? 'Favorite Team' : otherName
});

// --- the pure gate ---
check('no snapshot -> keep', marketAnchorDecision(pick(58), null).action === 'keep');
check('missing other implied -> keep', marketAnchorDecision(pick(58), { winnerImplied: 41, otherImplied: null, otherName: 'Fav' }).action === 'keep');
check('sided with the favorite -> keep', (() => { const d = marketAnchorDecision(pick(61), snap(63, 37)); return d.action === 'keep' && d.sided === true; })());
check('exactly 50 implied -> keep (sided)', marketAnchorDecision(pick(55), snap(50, 50)).action === 'keep');
check('dissent zone: 47 implied, gap 8 -> keep', (() => { const d = marketAnchorDecision(pick(55), snap(47, 53)); return d.action === 'keep' && d.dissent === true && d.gap === 8; })());
check('dissent zone edge: 46 implied, gap 10 -> keep', marketAnchorDecision(pick(56), snap(46, 54)).action === 'keep');
check('dissent floor: exactly 45 implied, gap 9 -> keep', marketAnchorDecision(pick(54), snap(45, 55)).action === 'keep');
check('gap 13 on a 47 dog -> flip', (() => { const d = marketAnchorDecision(pick(60), snap(47, 53)); return d.action === 'flip' && d.favName === 'Favorite Team' && d.favImplied === 53; })());
check('44 implied dog -> flip even with a modest gap', marketAnchorDecision(pick(52), snap(44, 56)).action === 'flip');
check('long shot: 58 claimed on a 34 dog -> flip', marketAnchorDecision(pick(58), snap(34, 66)).action === 'flip');
check('flip needs a named favorite', marketAnchorDecision(pick(58), snap(34, 66, '')).action === 'keep');
check('fraction confidence is normalized (0.57 vs 47 -> gap 10, keep)', marketAnchorDecision(pick(0.57), snap(47, 53)).action === 'keep');
check('fraction confidence flip case (0.62 vs 41 -> flip)', marketAnchorDecision(pick(0.62), snap(41, 59)).action === 'flip');

// --- prefix helper ---
check('anchorPrefix passes through without a note', anchorPrefix('pre', {}) === 'pre');
check('anchorPrefix appends the note', anchorPrefix('pre', { _anchorNote: 'NOTE' }).includes('NOTE'));

// --- wiring in the logging layer: the gate must NOT run here ---
const innerStart = src.indexOf('async function _logBetToAirtableInner');
const innerEnd = src.indexOf('async function fetchGradedHistoryRecords', innerStart);
const inner = src.slice(innerStart, innerEnd);
check('logger never applies the decision to the pick', !inner.includes('marketAnchorDecision(pick, _snap)'));
check('no flip block in the logger', !inner.includes('_dec.action === "flip"') && !inner.includes("_dec.action === 'flip'"));
check('no flip note stamped in the logger', !inner.includes('pick follows the market favorite') && !inner.includes('pick follows the Polymarket favorite'));
check('no anchor note or flip context assigned in the logger', !inner.includes('pick._anchorNote =') && !inner.includes('pick._anchorFlip ='));
check('shadow guard still runs in the logger', inner.includes('shadowGuardDecision('));
check('all three Notes call sites carry the anchor prefix', (src.match(/notesWithReplyAndOdds\(anchorPrefix\(/g) || []).length === 3);

// --- prompt rule ---
check('prompt carries THE GAME rule', src.includes('THE GAME — MARKET VS. SIMULATION: when a market price is available for the matchup in front of you, it is information, not an order'));
check('prompt states the market base rate', src.includes('right roughly 63 to 65% of the time'));
check('prompt states the pick stands', src.includes('your pick stands exactly as you make it'));
check('old MARKET ANCHOR rule is gone from the prompt', !src.includes('MARKET ANCHOR: when a market line is available for the matchup in front of you'));
check('old 45% / 10-point dissent bars are gone from the prompt', !src.includes('your side at least a 45% implied chance (a near-even game, not a long shot)') && !src.includes('present the market\'s implied price as the pick\'s basis — never state a below-50 sim split'));

// --- private diagnostics ---
const flipNotes = 'Auto-logged from ai.grimaldi.tv (SAM 1.6) \u00B7 Market anchor: pick follows the market favorite Favorite Team (59% implied); the sim had Dog Team at 62% (market 41% implied), outside the dissent zone. \u00B7 Q: test\n---FULL-REPLY---\nx\n---ODDSLINE---{"bookmakerTitle":"DK","winnerPrice":140,"winnerImplied":41,"otherName":"Favorite Team","otherPrice":-160,"otherImplied":59}';
const flipDiag = privateDiagForRecord({ fields: { Notes: flipNotes, Result: 'Loss', 'Confidence %': 0.59 } });
check('priv flags an anchor flip with the sim numbers', flipDiag.includes('market_anchor_flip(sim_conf=62 dog_impl=41)'));
check('a flipped pick is NOT also labeled a dissent', !flipDiag.includes('market: dissent'));

const sidedNotes = 'notes\n---ODDSLINE---{"bookmakerTitle":"DK","winnerPrice":-170,"winnerImplied":63,"otherName":"Other Team","otherPrice":150,"otherImplied":40}';
const sidedDiag = privateDiagForRecord({ fields: { Notes: sidedNotes, Result: 'Win', 'Confidence %': 0.6 } });
check('priv labels a sided pick', sidedDiag.includes('market: sided(impl=63)'));

const dissentNotes = 'notes\n---ODDSLINE---{"bookmakerTitle":"DK","winnerPrice":110,"winnerImplied":47,"otherName":"Favorite Team","otherPrice":-130,"otherImplied":53}';
const dissentDiag = privateDiagForRecord({ fields: { Notes: dissentNotes, Result: 'Win', 'Confidence %': 0.55 } });
check('priv labels a kept dissent with its gap', dissentDiag.includes('market: dissent(impl=47 gap=8)'));

console.log(`market-anchor: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
