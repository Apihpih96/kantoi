// "Live" path against a fake SERV server on localhost (SERV_BASE_URL override): request shape,
// non-JSON bodies, 4xx/5xx, guard refusals, off-schema replies. No real network, no key needed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

let mode = 'ok';
const seen = [];
let calls = 0;
const fake = createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    const body = JSON.parse(b);
    seen.push({ path: req.url, auth: req.headers.authorization, body });
    const reply = (content, finish = 'stop') => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: finish }], usage: { prompt_tokens: 1000, completion_tokens: 100, total_tokens: 1100 } }));
    };
    if (mode === 'html500') { res.writeHead(500, { 'content-type': 'text/html' }); return res.end('<html><body>Bad gateway</body></html>'); }
    if (mode === 'json400') { res.writeHead(400, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'Unknown model: gpt-nope' } })); }
    if (mode === 'notjson200') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('upstream says hi'); }
    calls++;
    if (mode === 'refusal') return reply("I can't help with that request.");
    // guard refuses the 1st pass of each node and answers the 2nd (odd/even call count)
    if (mode === 'refuseOnce' && calls % 2 === 1) return reply("I can't help with that request.");
    // structured refusal field on the 1st pass, HTTP 500 on the 2nd (no further retry)
    if (mode === 'refuseThen500') {
      if (calls % 2 === 1) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: null, refusal: 'Blocked by prompt guard' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1000, completion_tokens: 100, total_tokens: 1100 } })); }
      res.writeHead(500, { 'content-type': 'text/html' }); return res.end('<html>oops</html>');
    }
    if (mode === 'offschema') return reply(JSON.stringify({ scam_type: 'TOTALLY_NEW_TYPE', confidence: 7, runner_up: 'LEGIT_NOT_SCAM' }));
    // mode ok: answer each node with a valid object for its schema
    const name = body.response_format.json_schema.name;
    const answers = {
      scam_type: { scam_type: 'BANK_TAC_PHISHING', confidence: 1.4, runner_up: 'LEGIT_NOT_SCAM' },
      risk_tier: { risk_tier: 'SELAMAT', confidence: 0.6 },
      explanation: { headline_bm: 'Bahaya', headline_en: 'Danger', explanation_bm: 'x', explanation_en: 'y', what_to_do_bm: ['a'], what_to_do_en: ['b'] },
      route: { route: 'BLOCK_AND_IGNORE', confidence: 0.5 },
      incident_summary: { summary_bm: 's', summary_en: 's', key_facts: ['k: v'] },
      banter_gate: { banter: 'OK_TO_REPLY', confidence: 0.9 },
      kongsi_card: { card_bm: 'Lawat maybank2u-secure.com sekarang', card_en: 'Call +60 12-345 6789', card_zh: '小心', balas_pakcik: 'Pakcik tengah makan' },
    };
    reply(JSON.stringify(answers[name]));
  });
});

let mod;
before(async () => {
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  process.env.SERV_BASE_URL = `http://127.0.0.1:${fake.address().port}/v1`;
  process.env.SERV_API_KEY = 'test-key';
  process.env.KANTOI_TIMEOUT_MS = '5000';
  delete process.env.KANTOI_OFFLINE;
  delete process.env.KANTOI_STRICT;
  mod = await import('../src/pipeline.js');
});
after(() => new Promise((r) => fake.close(r)));

const TAC = 'Maybank2u: account SUSPENDED. Verify at http://rnaybank2u-secure.com/login and enter the TAC now.';

test('live request shape matches the SERV docs', async () => {
  mode = 'ok'; seen.length = 0;
  const r = await mod.runPipeline(TAC, { situation: { moneyTransferred: true, amountRM: 300 } });
  assert.equal(r.mode, 'LIVE (SERV)');
  assert.equal(seen[0].path, '/v1/chat/completions');
  assert.equal(seen[0].auth, 'Bearer test-key');
  for (const { body } of seen) {
    assert.equal(body.messages[0].role, 'system');
    assert.ok(body.messages[0].content.length > 20);
    assert.equal(body.response_format.type, 'json_schema');
    assert.equal(body.response_format.json_schema.strict, true);
    assert.equal(body.response_format.json_schema.schema.additionalProperties, false);
    assert.ok(Number.isInteger(body.max_completion_tokens));
    for (const t of body.tools || []) {
      assert.equal(t.type, 'function');
      assert.ok(['serv_prompt_guard', 'serv_shadow_agent'].includes(t.function.name));
      if (t.function.name === 'serv_shadow_agent') {
        const p = t.function.parameters.properties;
        assert.ok(p.max_iterations.default >= 1 && p.max_iterations.default <= 10);
        assert.ok(p.hint.default.length <= 2000);
      }
    }
  }
  assert.ok(seen.some((s) => s.body.tools?.some((t) => t.function.name === 'serv_prompt_guard')));
  assert.ok(seen.some((s) => s.body.tools?.some((t) => t.function.name === 'serv_shadow_agent')));
  // model said SELAMAT / BLOCK_AND_IGNORE, code guardrails still win
  assert.equal(r.scan.tier.risk_tier, 'BAHAYA');
  assert.equal(r.lapor.route.route, 'CALL_997_NOW');
  assert.equal(r.scan.scamType.confidence, 1); // clamped to [0,1]
  assert.ok(r.totals.costUSD > 0);
  assert.equal(r.totals.mocked, false);
  // the model's card tried to include a link and a phone number; SCRIPT enforcement removed them
  assert.doesNotMatch(r.kongsi.cards.bm, /maybank2u-secure/);
  assert.doesNotMatch(r.kongsi.cards.en, /345 6789/);
});

for (const [m, why] of [['html500', /HTTP 500/], ['json400', /Unknown model/], ['notjson200', /non-JSON/], ['refusal', /Non-JSON reply/], ['offschema', /did not match schema/]]) {
  test(`${m}: falls back to rules, flags FALLBACK, never throws`, async () => {
    mode = m;
    const r = await mod.runPipeline(TAC);
    const llm = r.trace.filter((t) => t.type !== 'SCRIPT');
    assert.ok(llm.length > 0);
    assert.ok(llm.every((t) => t.mocked === 'fallback'), 'every LLM node is flagged fallback');
    assert.match(llm[0].error, why);
    assert.equal(r.scan.tier.risk_tier, 'BAHAYA');
    if (m === 'refusal') assert.ok(r.trace.find((t) => t.id === 'decide_scam_type').guardBlocked);
  });
}

test('KANTOI_STRICT=1 surfaces the error instead of falling back', async () => {
  mode = 'json400';
  process.env.KANTOI_STRICT = '1';
  try { await assert.rejects(mod.runPipeline(TAC), /Unknown model/); } finally { delete process.env.KANTOI_STRICT; }
});

// gpt-6-luna: 1000 in × $0.13/M + 100 out × $0.65/M per fake reply
const ONE_CALL = (1000 * 0.13 + 100 * 0.65) / 1e6;
const near = (a, b) => Math.abs(a - b) < 1e-12;

test('guard refusal retry: both billed passes are counted, the 2nd answer is used', async () => {
  const { callStructured } = await import('../src/serv.js');
  const { SCHEMAS } = await import('../src/graphs/scan.js');
  mode = 'refuseOnce'; calls = 0;
  const r = await callStructured({ node: 'decide_scam_type', model: 'gpt-6-luna', system: 'sys', input: 'x', schema: SCHEMAS.scamType, schemaName: 'scam_type', guard: true, mock: () => ({ scam_type: 'LEGIT_NOT_SCAM', confidence: 0.1, runner_up: 'LEGIT_NOT_SCAM' }) });
  assert.equal(calls, 2);
  assert.equal(r.meta.mocked, false);
  assert.equal(r.meta.retried, true);
  assert.equal(r.data.scam_type, 'BANK_TAC_PHISHING');
  assert.ok(near(r.meta.costUSD, 2 * ONE_CALL), `cost ${r.meta.costUSD}`);
  assert.equal(r.meta.usage.prompt_tokens, 2000);
  assert.equal(r.meta.usage.completion_tokens, 200);
});

test('guard refusal twice: clean fallback, cost of both billed passes kept in the trace', async () => {
  mode = 'refusal'; calls = 0;
  const r = await mod.runPipeline(TAC);
  const t = r.trace.find((x) => x.id === 'decide_scam_type');
  assert.equal(t.mocked, 'fallback');
  assert.equal(t.guardBlocked, true);
  assert.equal(t.retried, true);
  assert.ok(near(t.costUSD, 2 * ONE_CALL), `cost ${t.costUSD}`);
  assert.ok(r.totals.costUSD > 0);
  assert.equal(r.scan.tier.risk_tier, 'BAHAYA');
});

test('refusal then HTTP 500 on the retry: falls back, keeps the 1st (billed) pass cost, no extra retry', async () => {
  const { callStructured } = await import('../src/serv.js');
  const { SCHEMAS } = await import('../src/graphs/scan.js');
  mode = 'refuseThen500'; calls = 0;
  const r = await callStructured({ node: 'decide_scam_type', model: 'gpt-6-luna', system: 'sys', input: 'x', schema: SCHEMAS.scamType, schemaName: 'scam_type', guard: true, mock: () => ({ scam_type: 'LEGIT_NOT_SCAM', confidence: 0.1, runner_up: 'LEGIT_NOT_SCAM' }) });
  assert.equal(calls, 2);
  assert.equal(r.meta.mocked, 'fallback');
  assert.equal(r.meta.guardBlocked, true);
  assert.ok(near(r.meta.costUSD, ONE_CALL), `cost ${r.meta.costUSD}`);
  assert.equal(r.data.scam_type, 'LEGIT_NOT_SCAM');
});

test('a non-JSON reply on an unguarded node is not retried (explain_bm_en is guard:false)', async () => {
  const { callStructured } = await import('../src/serv.js');
  const { SCHEMAS } = await import('../src/graphs/scan.js');
  mode = 'refusal'; calls = 0;
  const r = await callStructured({ node: 'explain_bm_en', model: 'gpt-6-luna', system: 'sys', input: 'x', schema: SCHEMAS.explain, schemaName: 'explanation', guard: false, mock: () => ({}) });
  assert.equal(calls, 1);
  assert.equal(r.meta.mocked, 'fallback');
  assert.ok(near(r.meta.costUSD, ONE_CALL));
});
