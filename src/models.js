// Model routing for Kantoi! — one place to see which node runs on what.
// Prices: USD per 1M tokens, from https://docs.openserv.ai/serv-reasoning/models.md
// (checked 2026-12-05; prices include SERV Reasoning).

export const PRICES = {
  'gpt-6-luna': { in: 0.13, out: 0.65 },
  'gpt-5.4-nano': { in: 0.25, out: 1.6 },
  'gpt-5.4-mini': { in: 1.0, out: 6.0 },
  'gpt-5.4': { in: 3.25, out: 20.0 },
  'claude-haiku-5-5': { in: 0.12, out: 0.6 },
  'claude-sonnet-5.5': { in: 2.4, out: 12.0 },
};

const env = (k, d) => (typeof process !== 'undefined' && process.env[k]) || d;

// SMALL  — cheapest capable model: short, well-bounded writing (auntie explanation, report summary).
// LARGE  — tone-sensitive trilingual copywriting (Kongsi warning card + Balas Pakcik).
// DECISION — in the SERV console these nodes are sharded to Jev (pick-from-list + confidence).
//            Locally we emulate Jev with the cheapest model + an enum-only JSON schema.
export const MODELS = {
  small: env('KANTOI_SMALL_MODEL', 'gpt-6-luna'),
  large: env('KANTOI_LARGE_MODEL', 'gpt-5.4-mini'),
  decision: env('KANTOI_DECISION_MODEL', 'gpt-6-luna'),
};

export function costUSD(model, usage) {
  const base = String(model).replace(/-serv-.*$/, '');
  const p = PRICES[base];
  if (!p || !usage) return 0;
  const inTok = usage.prompt_tokens ?? usage.input_tokens ?? 0;
  const outTok = usage.completion_tokens ?? usage.output_tokens ?? 0;
  return (inTok * p.in + outTok * p.out) / 1e6;
}
