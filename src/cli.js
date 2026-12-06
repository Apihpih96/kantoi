#!/usr/bin/env node
// Usage:
//   node src/cli.js "paste the WhatsApp/SMS message here"
//   node src/cli.js --sample parcel-poslaju
//   node src/cli.js --samples                 (run every sample, summary table)
//   node src/cli.js "msg" --paid 500 --bank Maybank --what "dah transfer RM500 tadi"
//   node src/cli.js "msg" --json | --report | --no-balas
import './env.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runPipeline } from './pipeline.js';
import { isOnline } from './serv.js';

const here = dirname(fileURLToPath(import.meta.url));
const samples = JSON.parse(readFileSync(join(here, '..', 'samples', 'samples.json'), 'utf8'));

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const VALUE_FLAGS = ['--paid', '--bank', '--what', '--at', '--sample'];
const positional = args.filter((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(args[i - 1]));

const C = process.stdout.isTTY ? { r: '\x1b[31m', y: '\x1b[33m', g: '\x1b[32m', b: '\x1b[1m', d: '\x1b[2m', x: '\x1b[0m', c: '\x1b[36m' } : { r: '', y: '', g: '', b: '', d: '', x: '', c: '' };
const tierColor = (t) => (t === 'BAHAYA' ? C.r : t === 'HATI_HATI' ? C.y : C.g);

async function main() {
  if (flag('samples')) {
    console.log(`${C.b}id                     expected            got                 tier       score  ok${C.x}`);
    let ok = 0;
    let fellBack = 0;
    let spent = 0;
    const fbErrors = new Set();
    for (const s of samples) {
      const r = await runPipeline(s.text, { includeBalas: false });
      spent += r.totals.costUSD || 0;
      for (const t of r.trace || []) if (t.mocked === 'fallback') { fellBack++; fbErrors.add(String(t.error || t.note || '').slice(0, 90)); }
      const pass = r.scan.scamType.scam_type === s.expectedType && r.scan.tier.risk_tier === s.expectedTier;
      ok += pass;
      console.log(`${s.id.padEnd(22)} ${s.expectedType.padEnd(19)} ${r.scan.scamType.scam_type.padEnd(19)} ${tierColor(r.scan.tier.risk_tier)}${r.scan.tier.risk_tier.padEnd(10)}${C.x} ${String(r.scan.features.score.score).padStart(5)}  ${pass ? '✓' : '✗'}`);
    }
    const mode = !isOnline() ? 'OFFLINE MOCK decisions' : fellBack ? `LIVE, but ${fellBack} SERV node call(s) FELL BACK to rule-based mocks` : 'LIVE';
    console.log(`\n${ok}/${samples.length} match expected (${mode})${isOnline() ? ` · SERV cost ≈ $${spent.toFixed(4)}` : ''}`);
    if (isOnline() && fellBack) {
      for (const e of fbErrors) console.log(`${C.y}  fallback reason: ${e}${C.x}`);
      process.exitCode = 1;
    }
    if (ok < samples.length) process.exitCode = 1;
    return;
  }

  let message = positional[0];
  if (opt('sample')) {
    message = samples.find((s) => s.id === opt('sample'))?.text;
    if (!message) { console.error(`Unknown sample "${opt('sample')}". Samples: ${samples.map((s) => s.id).join(', ')}`); process.exit(1); }
  }
  if (message === '-') message = readFileSync(0, 'utf8'); // read the message from stdin
  if (!message || !message.trim()) {
    console.error('Usage: node src/cli.js "message" [--paid 500 --bank Maybank --what "..."] [--json|--report|--no-balas]\n       node src/cli.js --sample <id> | --samples');
    console.error(`Samples: ${samples.map((s) => s.id).join(', ')}`);
    process.exit(1);
  }
  const situation = {};
  if (opt('paid') !== undefined) {
    const amt = Number(String(opt('paid')).replace(/^rm/i, '').replace(/,/g, ''));
    if (!Number.isFinite(amt) || amt < 0) { console.error(`--paid needs an amount in RM, e.g. --paid 500 (got "${opt('paid')}")`); process.exit(1); }
    situation.moneyTransferred = true; if (amt > 0) situation.amountRM = amt;
  }
  if (opt('bank')) situation.bankName = opt('bank');
  if (opt('what')) situation.text = opt('what');
  if (opt('at')) situation.transferredAt = opt('at');

  const r = await runPipeline(message, { situation: Object.keys(situation).length ? situation : null, includeBalas: !flag('no-balas') });
  if (flag('json')) { console.log(JSON.stringify(r, (k, v) => (k === '_meta' ? undefined : v), 2)); return; }
  if (flag('report')) { console.log(r.lapor?.report ?? 'Nothing to report — message looks legit.'); return; }

  const v = r.scan.card;
  console.log(`\n${C.d}mode: ${r.mode} · models: small=${r.models.small} large=${r.models.large} decision=${r.models.decision}${C.x}`);
  console.log(`\n${tierColor(v.tier)}${C.b}  ${v.stamp}  ${v.tierLabel.bm} / ${v.tierLabel.en}  ${C.x}  ${v.scamLabel.emoji} ${v.scamLabel.en} (conf ${v.confidence}) · score ${v.score}/100`);
  console.log(`\n${C.b}${v.headline.bm}${C.x}\n${v.explanation.bm}\n\n${C.b}${v.headline.en}${C.x}\n${v.explanation.en}`);
  console.log(`\n${C.b}Red flags:${C.x}`); v.redFlags.forEach((f) => console.log(`  +${f.pts}  ${f.why}`));
  if (r.scan.tier.guardrails.length) console.log(`${C.d}  guardrail: ${r.scan.tier.guardrails.join('; ')}${C.x}`);
  if (r.lapor) {
    console.log(`\n${C.b}LAPOR → ${r.lapor.route.route}${C.x}`); r.lapor.steps.en.forEach((s) => console.log(`  • ${s}`));
    if (r.lapor.pack.semakMuleChecklist.length) console.log(`  Semak Mule: ${r.lapor.pack.semakMuleChecklist.join(' | ')}`);
  }
  if (r.kongsi) {
    console.log(`\n${C.b}KONGSI (forward to family group):${C.x}\n${r.kongsi.whatsapp}`);
    if (r.kongsi.balas) console.log(`\n${C.b}Balas Pakcik 🧓:${C.x} ${r.kongsi.balas}\n${C.d}${r.kongsi.balasNote}${C.x}`);
  }
  console.log(`\n${C.b}Graph trace${C.x} (${r.totals.graphs} graphs, ${r.totals.nodes} nodes: ${r.totals.script} script / ${r.totals.decision} decision / ${r.totals.agent} agent · $${r.totals.costUSD})`);
  for (const t of r.trace) console.log(`  ${C.c}${t.graph.padEnd(12)}${C.x} ${t.type.padEnd(22)} ${t.id.padEnd(28)} ${String(t.ms).padStart(7)}ms${t.mocked ? `  ${C.y}[${t.mocked === true ? 'MOCK' : 'FALLBACK'}]${C.x}` : ''}${t.error ? ` ${C.r}${t.error}${C.x}` : ''}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
