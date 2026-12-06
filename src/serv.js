// Thin SERV Reasoning client used by every DECISION and AGENT node.
// - POST https://inference-api.openserv.ai/v1/chat/completions (OpenAI-compatible), plain fetch,
//   so it runs on Node 18/20/22 with zero dependencies (same request body the OpenAI SDK sends)
// - every request carries a system prompt (SERV requires one)
// - every request uses JSON-schema structured output (strict) so nodes exchange typed data,
//   and the reply is validated against that schema before any node uses it
// - optional SERV Tools: serv_prompt_guard (untrusted scam text goes in) and serv_shadow_agent
// - OFFLINE MODE: with no SERV_API_KEY, nodes return a clearly-marked mock built by the caller.
// - a failed / non-JSON / off-schema reply falls back to the same rule-based mock, flagged FALLBACK
//   (set KANTOI_STRICT=1 to throw instead).
import { costUSD } from './models.js';

export const SERV_BASE_URL = 'https://inference-api.openserv.ai/v1';
const baseUrl = () => (process.env.SERV_BASE_URL || SERV_BASE_URL).replace(/\/+$/, '');
const TIMEOUT_MS = () => Number(process.env.KANTOI_TIMEOUT_MS) || 90_000; // shadow agent can take a while

export function isOnline() {
  return Boolean(process.env.SERV_API_KEY) && process.env.KANTOI_OFFLINE !== '1';
}

export function servTools({ guard, shadow }) {
  const tools = [];
  if (guard) tools.push({ type: 'function', function: { name: 'serv_prompt_guard' } });
  if (shadow) {
    const maxIterations = Math.min(10, Math.max(1, Math.trunc(shadow.maxIterations ?? 2))); // SERV accepts 1..10
    tools.push({
      type: 'function',
      function: {
        name: 'serv_shadow_agent',
        description: 'Enable SERV shadow-agent validation.',
        parameters: {
          type: 'object',
          properties: {
            hint: { type: 'string', default: String(shadow.hint || '').slice(0, 2000) }, // SERV max 2,000 chars
            max_iterations: { type: 'integer', default: maxIterations },
          },
        },
      },
    });
  }
  return tools;
}

export function buildRequest({ model, system, input, schema, schemaName, guard = false, shadow = null, reasoningEffort = null, maxTokens = 900 }) {
  const req = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: typeof input === 'string' ? input : JSON.stringify(input, null, 2) },
    ],
    response_format: { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } },
    max_completion_tokens: maxTokens,
  };
  const tools = servTools({ guard, shadow });
  if (tools.length) req.tools = tools;
  if (reasoningEffort) req.reasoning_effort = reasoningEffort;
  return req;
}

class ServError extends Error {
  constructor(message, status) { super(message); this.name = 'ServError'; this.status = status; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RETRYABLE = new Set([408, 409, 429, 500, 502, 503, 504]); // 502 = prompt guard could not be armed / shadow validator failed

async function postOnce(req) {
  const res = await fetch(`${baseUrl()}/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.SERV_API_KEY}`, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(req),
    signal: AbortSignal.timeout(TIMEOUT_MS()),
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* HTML error page, proxy text, empty body … */ }
  if (!res.ok) {
    const msg = body?.error?.message || body?.message || (typeof body?.error === 'string' ? body.error : '') || text.replace(/\s+/g, ' ').slice(0, 160) || res.statusText;
    const err = new ServError(`SERV HTTP ${res.status}: ${msg}`, res.status);
    err.retryAfter = Number(res.headers.get('retry-after')) || 0;
    throw err;
  }
  if (!body || typeof body !== 'object') throw new ServError(`SERV returned a non-JSON body (${res.headers.get('content-type') || 'no content-type'}): ${text.slice(0, 120)}`, res.status);
  return body;
}

/** POST /chat/completions with one retry on transient errors. Exported for tests. */
export async function postChat(req, { retries = 1 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await postOnce(req);
    } catch (err) {
      const transient = err.name === 'TimeoutError' || err.name === 'AbortError' || err.name === 'TypeError' /* network */ || RETRYABLE.has(err.status);
      if (attempt >= retries || !transient) throw err;
      await sleep(Math.min(5000, (err.retryAfter || 0) * 1000 || 600 * (attempt + 1)));
    }
  }
}

// Minimal validator for the small strict schemas the nodes use (object / string+enum / number / array of strings).
export function validateAgainst(schema, data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'reply is not a JSON object';
  for (const key of schema.required || []) if (!(key in data)) return `missing "${key}"`;
  for (const [key, def] of Object.entries(schema.properties || {})) {
    if (!(key in data)) continue;
    const v = data[key];
    if (def.type === 'string' && typeof v !== 'string') return `"${key}" is not a string`;
    if (def.type === 'number' && (typeof v !== 'number' || !Number.isFinite(v))) return `"${key}" is not a number`;
    if (def.type === 'array' && (!Array.isArray(v) || v.some((x) => typeof x !== (def.items?.type || 'string')))) return `"${key}" is not an array of ${def.items?.type || 'string'}`;
    if (def.enum && !def.enum.includes(v)) return `"${key}"=${JSON.stringify(v).slice(0, 40)} is not one of the allowed values`;
  }
  return null;
}

function addUsage(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (typeof v === 'number') out[k] = (typeof a[k] === 'number' ? a[k] : 0) + v;
  return out;
}

function tidy(schema, data) {
  const out = {};
  for (const key of Object.keys(schema.properties || {})) if (key in data) out[key] = data[key];
  if (typeof out.confidence === 'number') out.confidence = Math.min(1, Math.max(0, out.confidence));
  return out;
}

/**
 * Run one LLM-backed node.
 * @returns {Promise<{data:any, meta:object}>}
 */
export async function callStructured({
  node, model, system, input, schema, schemaName,
  guard = false, shadow = null, reasoningEffort = null, maxTokens = 900, mock,
}) {
  if (!system) throw new Error(`[${node}] SERV requires a system prompt on every request`);
  const t0 = Date.now();

  if (!isOnline()) {
    const data = mock();
    return { data, meta: { node, model, mocked: true, note: 'OFFLINE MOCK — set SERV_API_KEY for live SERV output', ms: Date.now() - t0, usage: null, costUSD: 0 } };
  }

  const strict = process.env.KANTOI_STRICT === '1';
  const fallback = (extra) => {
    if (strict) throw new Error(`[${node}] ${extra.error || extra.note}`);
    return { data: mock(), meta: { node, model, mocked: 'fallback', ms: Date.now() - t0, usage: null, costUSD: 0, ...extra } };
  };

  const req = buildRequest({ model, system, input, schema, schemaName, guard, shadow, reasoningEffort, maxTokens });
  let res;
  try {
    res = await postChat(req);
  } catch (err) {
    return fallback({ error: String(err?.message || err).trim().slice(0, 300) });
  }

  // The prompt guard sometimes refuses scam-heavy (but harmless) inputs on one pass and accepts them on the next: retry once.
  // Both passes are billed, so usage/cost below are the SUM of every reply actually received.
  // A guard refusal can arrive as message.refusal, a content_filter stop, no content, or plain prose with finish=stop
  // (same test as guardBlocked below). A 'length' truncation is not a refusal and is not retried.
  const parses = (c) => { try { JSON.parse(c.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); return true; } catch { return false; } };
  const looksRefused = (r) => {
    const ch = r?.choices?.[0];
    const c = ch?.message?.content;
    if (ch?.message?.refusal || ch?.finish_reason === 'content_filter') return true;
    if (!guard) return false;
    return typeof c !== 'string' || (ch?.finish_reason === 'stop' && !parses(c));
  };
  let usage = res.usage || null;
  let cost = costUSD(model, usage);
  let retried = false;
  if (looksRefused(res)) {
    try {
      const second = await postChat(req, { retries: 0 });
      res = second; retried = true;
      usage = addUsage(usage, second.usage);
      cost += costUSD(model, second.usage);
    } catch { /* keep the first reply; it falls back below */ }
  }
  const choice = res.choices?.[0];
  const finish = choice?.finish_reason ?? 'none';
  const content = typeof choice?.message?.content === 'string' ? choice.message.content : '';
  const refusal = choice?.message?.refusal;
  let data;
  try {
    data = JSON.parse(content.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    // Prompt-guard refusals and content-filter stops come back as prose; a 'length' stop is truncation.
    const guardBlocked = Boolean(refusal) || finish === 'content_filter' || (guard && finish === 'stop');
    return fallback({ guardBlocked, ...(retried ? { retried } : {}), note: `Non-JSON reply (finish_reason=${finish})${retried ? ' after a refusal retry' : ''}; used rule-based fallback`, raw: String(refusal || content).slice(0, 300), usage, costUSD: cost });
  }
  const problem = validateAgainst(schema, data);
  if (problem) return fallback({ ...(retried ? { retried } : {}), note: `Reply did not match schema (${problem}); used rule-based fallback`, raw: content.slice(0, 300), usage, costUSD: cost });
  return { data: tidy(schema, data), meta: { node, model, mocked: false, ms: Date.now() - t0, usage, costUSD: cost, ...(retried ? { retried } : {}) } };
}
