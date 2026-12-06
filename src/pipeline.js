// The three graphs chained: Kantoi Scan → Lapor → Kongsi.
// Scan's typed output is the input contract for the other two, so each graph can also be
// compiled and run on its own in the SERV console (Graph Sharding) and wired together.
import { runScan } from './graphs/scan.js';
import { runLapor } from './graphs/lapor.js';
import { runKongsi } from './graphs/kongsi.js';
import { isOnline } from './serv.js';
import { MODELS } from './models.js';
import { isSuspicious } from './graphs/scan.js';

export { runScan, runLapor, runKongsi };

// Keep only the situation fields Lapor understands, with the right types (input may come from the web).
export function cleanSituation(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  const out = {};
  for (const k of ['moneyTransferred', 'sharedCredentials', 'installedApp']) if (s[k] === true) out[k] = true;
  const amt = Number(s.amountRM);
  if (s.amountRM != null && s.amountRM !== '' && Number.isFinite(amt) && amt > 0) out.amountRM = +amt.toFixed(2);
  for (const k of ['bankName', 'transferredAt', 'text']) if (typeof s[k] === 'string' && s[k].trim()) out[k] = s[k].trim().slice(0, k === 'text' ? 2000 : 60);
  return Object.keys(out).length ? out : null;
}

export async function runPipeline(message, { situation = null, includeBalas = true, forceAll = false } = {}) {
  const t0 = Date.now();
  situation = cleanSituation(situation);
  const scan = await runScan(String(message ?? ''));
  const isScam = isSuspicious(scan);
  // Graph-level routing (code): only spend tokens on Lapor/Kongsi when there is something to report/share.
  // A user who already paid, shared a code or installed an app gets Lapor even if the message itself looks clean.
  const somethingHappened = Boolean(situation && (situation.moneyTransferred || situation.sharedCredentials || situation.installedApp || situation.text));
  const lapor = forceAll || isScam || somethingHappened ? await runLapor(scan, situation || {}) : null;
  const kongsi = forceAll || isScam ? await runKongsi(scan, { includeBalas }) : null;
  const trace = [...scan.trace, ...(lapor?.trace || []), ...(kongsi?.trace || [])];
  const count = (pred) => trace.filter(pred).length;
  return {
    mode: isOnline() ? 'LIVE (SERV)' : 'OFFLINE MOCK',
    models: MODELS,
    scan, lapor, kongsi, trace,
    totals: {
      graphs: 1 + (lapor ? 1 : 0) + (kongsi ? 1 : 0),
      nodes: trace.length,
      script: count((t) => t.type === 'SCRIPT'),
      decision: count((t) => t.type.startsWith('DECISION')),
      agent: count((t) => t.type.startsWith('AGENT')),
      costUSD: +trace.reduce((s, t) => s + (t.costUSD || 0), 0).toFixed(6),
      ms: Date.now() - t0,
      mocked: trace.some((t) => t.mocked),
    },
  };
}
