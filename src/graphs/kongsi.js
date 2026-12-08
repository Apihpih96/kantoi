// GRAPH 3 — "Kongsi" (share)
// SCRIPT sanitize facts → SCRIPT banter pre-check → DECISION·JEV banter gate → AGENT·large trilingual card
// → SCRIPT enforce (strip links / numbers / PII, clamp length, add official footer) → SCRIPT WhatsApp text
import { createRun } from '../runtime.js';
import { callStructured } from '../serv.js';
import { MODELS } from '../models.js';
import { labelFor } from '../lib/lexicon.js';
import { BARE_TLDS } from '../lib/extract.js';
import { isSuspicious } from './scan.js';
import { mockBanterGate, mockKongsi } from '../lib/mocks.js';

export const LIMITS = { card: 420, balas: 300 };
export const FOOTER = {
  bm: 'Dah tertipu? Telefon 997 (NSRC). Semak akaun/nombor: Semak Mule PDRM.',
  en: 'Been scammed? Call 997 (NSRC). Check accounts/numbers: PDRM Semak Mule.',
  zh: '已被骗？请拨打997（NSRC）。查询户口/号码：PDRM Semak Mule。',
};

export const KONGSI_PROMPTS = {
  banter: `You are the safety gate for "Balas Pakcik", a joke reply that wastes a scammer's time in Kantoi!.
Pick exactly ONE: OK_TO_REPLY or DO_NOT_REPLY.
Choose DO_NOT_REPLY when replying could put the user at risk or cause distress: police/court impersonation with threats, love scams (the user may be emotionally involved), anything where the scammer already holds the user's IC number or personal data, sextortion or threats of violence, or a message that is not actually a scam. Otherwise OK_TO_REPLY. Return confidence between 0 and 1.`,
  card: `You are the copywriter for Kantoi! Kongsi, which turns a detected scam into a warning for a Malaysian family WhatsApp group.
Write card_bm (Bahasa Melayu), card_en (English) and card_zh (Simplified Chinese). Each card: one emoji-led title line, then 2-3 short lines naming the scam type and the top red flags in everyday words, then one line saying what to do. Tone: caring older cousin, a little humour is fine, never mocking victims. Each card under 380 characters. Never include links, domain names, phone numbers, bank account numbers, names or IC numbers, even masked.
If allow_balas is true, also write balas_pakcik: a cheeky, harmless reply in Malaysian-English/BM rojak from a confused, chatty pakcik that wastes the scammer's time (stalling, comic misunderstanding, kampung details that are obviously fake). It must not include any real-looking personal data, numbers, addresses, links, insults, threats, or anything illegal, and it must not agree to pay. Under 280 characters. If allow_balas is false, return an empty string for balas_pakcik.`,
};

const SCHEMAS = {
  banter: {
    type: 'object',
    properties: { banter: { type: 'string', enum: ['OK_TO_REPLY', 'DO_NOT_REPLY'] }, confidence: { type: 'number' } },
    required: ['banter', 'confidence'], additionalProperties: false,
  },
  card: {
    type: 'object',
    properties: { card_bm: { type: 'string' }, card_en: { type: 'string' }, card_zh: { type: 'string' }, balas_pakcik: { type: 'string' } },
    required: ['card_bm', 'card_en', 'card_zh', 'balas_pakcik'], additionalProperties: false,
  },
};

// ---------- SCRIPT: facts with every identifier removed ----------
export function sanitizeFacts(scan) {
  const f = scan.features;
  const flags = [];
  const push = (bm, en, zh) => flags.push({ bm, en, zh });
  for (const u of f.urls.filter((x) => x.brand && !x.official)) push(`pautan palsu menyamar ${u.brand}`, `fake ${u.brand} link`, `冒充${u.brand}的假链接`);
  if (f.apk.present) push('suruh pasang fail .apk', 'asks you to install an .apk file', '要求安装.apk文件');
  if (f.lexicon.byCat.credential) push('minta kod TAC/OTP/PIN', 'asks for your TAC/OTP/PIN', '索取验证码/密码');
  if (f.numbers.accounts.length) push('suruh pindah duit ke akaun peribadi', 'wants money sent to a personal account', '要求转账到私人户口');
  const foreign = [...new Set(f.numbers.phones.filter((p) => p.region === 'FOREIGN').map((p) => p.country))];
  if (foreign.length) push(`nombor luar negara (${foreign.join(', ')})`, `foreign number (${foreign.join(', ')})`, `海外号码（${foreign.join('、')}）`);
  if (f.lexicon.byCat.secrecy) push('suruh rahsiakan daripada keluarga', 'tells you to keep it secret', '叫你保密');
  if (f.lexicon.byCat.threat) push('ugut tangkap / sekat akaun', 'threatens arrest or account block', '威胁逮捕或冻结户口');
  if (f.score.reasons.some((r) => r.why.startsWith('Promises a fixed %'))) push('janji untung tetap setiap minggu', 'promises fixed weekly profit', '保证每周固定回报');
  if (f.score.reasons.some((r) => r.why.startsWith('Wants a fee'))) push('minta bayar yuran dulu', 'asks for a fee first', '要求先付手续费');
  if (f.money.crypto.length) push('minta bayar guna kripto/USDT', 'wants crypto/USDT payment', '要求用加密货币付款');
  return { scamType: scan.scamType.scam_type, label: labelFor(scan.scamType.scam_type, scan.tier.risk_tier), tier: scan.tier.risk_tier, flagsGeneric: flags.slice(0, 5) };
}

// ---------- SCRIPT: hard output rules ----------
// Same TLD list the extractor recognises, so anything Scan would read as a link is also stripped here.
// Also matches defanged forms ("pos-laju[.]top").
const LINK_RE = new RegExp(String.raw`\b((?:https?:\/\/|www\.)\S+|[a-z0-9-]+(?:\[?\.\]?[a-z0-9-]+)*\[?\.\]?(?:${BARE_TLDS})(?![a-z0-9-])(?:\/\S*)?)`, 'gi');
// Emails go first: run after LINK_RE, "ali@x.my" would become "ali@[pautan dibuang]" and leak the user name.
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\[?\.\]?[a-z0-9-]+)+/gi;
const PII_RES = [
  /\b\d{6}-\d{2}-\d{4}\b/g, // MyKad IC
  /\+?\d[\d\s()-]{6,}\d/g, // phone / account numbers (7+ digits)
];
export function stripUnsafe(text) {
  let out = String(text || '');
  const removed = [];
  out = out.replace(EMAIL_RE, (m) => { removed.push(m); return '[•••]'; });
  out = out.replace(LINK_RE, (m) => { removed.push(m); return '[pautan dibuang]'; });
  for (const re of PII_RES) out = out.replace(re, (m) => { removed.push(m); return '[•••]'; });
  // collapse spaces but keep the card's line structure (title line, body lines)
  const clean = out.replace(/[ \t]{2,}/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text: clean, removed };
}
const noHalfSurrogate = (s) => (/[\uD800-\uDBFF]$/.test(s) ? s.slice(0, -1) : s);
export function clamp(text, max) {
  if (text.length <= max) return text;
  const cut = noHalfSurrogate(text.slice(0, max));
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('\n'));
  return (lastStop > max * 0.5 ? cut.slice(0, lastStop + 1) : `${noHalfSurrogate(cut.slice(0, max - 1))}…`).trim();
}
export function enforceCard(draft, allowBalas) {
  const report = { removed: [], clamped: [] };
  const out = {};
  for (const lang of ['bm', 'en', 'zh']) {
    const s = stripUnsafe(draft[`card_${lang}`]);
    report.removed.push(...s.removed);
    const c = clamp(s.text, LIMITS.card);
    if (c.length < s.text.length) report.clamped.push(`card_${lang}`);
    out[lang] = `${c}\n— ${FOOTER[lang]}`;
  }
  let balas = '';
  if (allowBalas && draft.balas_pakcik) {
    const s = stripUnsafe(draft.balas_pakcik);
    report.removed.push(...s.removed);
    balas = clamp(s.text, LIMITS.balas);
    if (balas.length < s.text.length) report.clamped.push('balas_pakcik');
  }
  return { cards: out, balas, report };
}

export function whatsappText(cards, label) {
  return [`*${label.emoji} KANTOI! — ${label.en}*`, '', cards.bm, '', cards.en, '', cards.zh].join('\n');
}

export async function runKongsi(scan, { includeBalas = true, run = createRun('Kongsi') } = {}) {
  const facts = await run.script('sanitize_facts', () => sanitizeFacts(scan));

  // code short-circuit: no banter decision needed if the user opted out or it isn't a scam
  const pre = await run.script('banter_precheck', () => ({
    needDecision: includeBalas && facts.scamType !== 'LEGIT_NOT_SCAM' && facts.tier !== 'SELAMAT' && isSuspicious(scan),
    scammerHasIC: scan.features.numbers.ics.length > 0,
  }));
  let gate = { banter: 'DO_NOT_REPLY', confidence: 1, skipped: true };
  if (pre.needDecision) {
    gate = await run.decision('decide_banter_gate', () => callStructured({
      node: 'decide_banter_gate', model: MODELS.decision, schemaName: 'banter_gate',
      system: KONGSI_PROMPTS.banter, schema: SCHEMAS.banter, maxTokens: 600,
      input: { scam_type: facts.scamType, risk_tier: facts.tier, red_flags: facts.flagsGeneric.map((x) => x.en), scammer_has_ic_number: pre.scammerHasIC },
      mock: () => mockBanterGate(facts.scamType),
    }));
    if (pre.scammerHasIC && gate.banter === 'OK_TO_REPLY') gate = { ...gate, banter: 'DO_NOT_REPLY', guardrail: 'scammer holds IC data → no banter' };
  }
  const allowBalas = gate.banter === 'OK_TO_REPLY';

  const draft = await run.agent('write_warning_card', () => callStructured({
    node: 'write_warning_card', model: MODELS.large, schemaName: 'kongsi_card',
    system: KONGSI_PROMPTS.card, schema: SCHEMAS.card, maxTokens: 2500,
    input: { scam_type: facts.label.en, risk_tier: facts.tier, red_flags: facts.flagsGeneric, allow_balas: allowBalas },
    mock: () => mockKongsi(facts, allowBalas),
  }));

  const enforced = await run.script('enforce_length_strip_links', () => enforceCard(draft, allowBalas));
  const whatsapp = await run.script('format_whatsapp', () => whatsappText(enforced.cards, facts.label));
  return {
    graph: 'Kongsi', facts, gate, cards: enforced.cards, balas: enforced.balas, enforcement: enforced.report, whatsapp,
    balasNote: allowBalas ? 'Fun only: any reply tells the scammer your number is active. Safest is block & report.' : null,
    trace: run.trace, totals: run.totals(),
  };
}
