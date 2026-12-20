// Single-model check: SAM (Meta / Muse Spark 1.3) is the only primary
// model. Asserts the provider-target list has exactly one entry, the chat
// has no model picker UI at all (no dropdown, no label, no picker JS),
// the dead Grok stack and the old native-Gemini stack stay gone, and the
// history-records KV cache helper exists. The Gemini Hydrogen backup
// (Drew's order, 2026-12-13) is a failover-only request path, not a
// second primary: section 7 pins its shape.
// Runs under plain node.
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');

let pass = 0, fail = 0;
function eq(actual, expected, label) {
  if (actual === expected) { pass++; console.log('ok: ' + label); }
  else { fail++; console.error('FAIL: ' + label + ' (got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected) + ')'); }
}

function fnBody(name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('function missing from bundle: ' + name);
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    if (src[i] === '}') { depth--; if (!depth) break; }
  }
  return src.slice(start, i + 1);
}

// 1. Exactly one provider target: meta
const targets = fnBody('airtableProviderTargets');
eq((targets.match(/provider: "/g) || []).length, 1, 'airtableProviderTargets lists exactly one provider');
eq(targets.includes('provider: "meta"'), true, 'airtableProviderTargets targets meta');
eq(targets.includes('"grok"'), false, 'airtableProviderTargets has no grok target');
eq(targets.includes('"gemini"'), false, 'airtableProviderTargets has no gemini target');

// 2. No model picker UI at all: no dropdown, no options, no static label,
//    no picker JS. Single model only, nothing to show or switch.
//    (Changelog history entries may still describe the old picker.)
const clEndIdx = src.indexOf('\n];', src.indexOf('var CHANGELOG = ['));
const postChangelog = clEndIdx >= 0 ? src.slice(clEndIdx + 3) : src;
eq(postChangelog.includes('model-picker'), false, 'no model-picker markup/CSS outside changelog');
eq(postChangelog.includes('toggleModelPicker'), false, 'toggleModelPicker removed');
eq(postChangelog.includes('function setProvider('), false, 'setProvider removed');
eq(postChangelog.includes('model-picker-label'), false, 'no picker label element outside changelog');

// 3. Dead model stacks stay gone (function definitions; changelog history
//    may name them). The Hydrogen backup is NOT the old native stack: it
//    reuses TOOLS_OPENAI through the OpenAI-compatible endpoint, so
//    TOOLS_GEMINI stays deleted and there is still no callGemini.
for (const dead of ['callGemini', 'callGrok', 'requestGrok']) {
  eq(src.includes('function ' + dead + '('), false, 'dead function removed: ' + dead);
}
eq(src.includes('var TOOLS_GEMINI'), false, 'TOOLS_GEMINI removed');

// 4. No user-facing multi-model copy remains outside changelog history
eq(postChangelog.includes('whichever you picked'), false, 'no "whichever you picked" copy outside changelog');

// 5. Replica provider check is constant now
const isPub = fnBody('isPublicReplicaProvider');
eq(isPub.includes('return true'), true, 'isPublicReplicaProvider is constant true');

// 6. History-records KV cache helper exists and is wired in
eq(src.includes('async function fetchGradedHistoryRecords(env, provider)'), true, 'fetchGradedHistoryRecords exists');
const fph = fnBody('fetchPredictionHistory');
eq(fph.includes('fetchGradedHistoryRecords(env, provider)'), true, 'fetchPredictionHistory uses the cached helper');
eq(fph.includes('history:graded:'), false, 'cache key lives in the helper, not the caller');
eq(src.includes('expirationTtl: 600'), true, 'history cache has a 10-minute TTL');

// 7. Gemini Hydrogen backup (Drew's order, 2026-12-13; removed
//    2026-12-18, restored on Drew's order 2026-12-19): failover only.
//    Present, pointed at Hydrogen on the OpenAI-compatible endpoint, and
//    wired into the chat handler behind the Meta key loop \u2014 while Meta
//    stays the default request function inside callMeta.
eq(src.includes('var GEMINI_MODEL = "gemini-4-hydrogen"'), true, 'GEMINI_MODEL is gemini-4-hydrogen');
eq(src.includes('var GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"'), true, 'GEMINI_URL is the OpenAI-compatible endpoint');
eq(src.includes('async function requestGemini(apiKey, messages, noTools)'), true, 'requestGemini exists');
eq(src.includes('function geminiApiKeys(env)'), true, 'geminiApiKeys exists');
const cmBody = fnBody('callMeta');
eq(cmBody.includes('requestFn || requestMeta'), true, 'callMeta defaults to requestMeta');
eq(src.indexOf('const geminiKeys = geminiApiKeys(env);') > src.indexOf('const callModel = callMeta;'), true, 'backup is tried after the Meta key loop');
eq(src.includes('callMeta(key, augmentedMessage, env, requestGemini)'), true, 'backup runs the same callMeta loop on requestGemini');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
