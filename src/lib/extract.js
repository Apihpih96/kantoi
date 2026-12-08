// SCRIPT nodes for graph 1 "Kantoi Scan" — deterministic, testable, zero tokens.
import { LEXICON, BRANDS, SHORTENERS, RISKY_TLDS, FOREIGN_CC, BANK_WORDS, SCAM_TYPES } from './lexicon.js';

// ---------- normalize ----------
export const MAX_CHARS = 4000;
// zero-width / invisible / bidi-override chars scammers use to dodge filters or disguise links
const INVISIBLE_RE = /[\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
export function normalizeMessage(raw) {
  let text = String(raw ?? '')
    .normalize('NFKC')
    .replace(INVISIBLE_RE, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u00A0\u3000]+/g, ' ')
    .trim();
  const truncated = text.length > MAX_CHARS;
  if (truncated) {
    text = text.slice(0, MAX_CHARS);
    if (/[\uD800-\uDBFF]$/.test(text)) text = text.slice(0, -1); // don't leave half an emoji
  }
  return { text, lower: text.toLowerCase(), chars: text.length, truncated };
}

// ---------- URLs & lookalike domains ----------
// Bare domains (no scheme) are only recognised for these TLDs. The TLD must not be followed
// by more letters ("google.community" is not "google.com").
export const BARE_TLDS = 'com|my|net|org|gov|edu|top|xyz|cc|vip|icu|shop|store|info|online|site|website|live|link|club|app|io|me|ly|id|asia|click|buzz|cfd|sbs|work|support|gd|at|gy|biz|pro|cyou|fun|space|tech|today|monster|rest|lol|tk|ml|ga|cf|gq|sg|cn|hk|uk|co|in|ph|th|vn';
const URL_RE = new RegExp(`\\b((?:https?:\\/\\/|www\\.)[^\\s<>"'\\u3000-\\u303F\\uFF00-\\uFFEF]+|[a-z0-9][a-z0-9-]*(?:\\.[a-z0-9-]+)*\\.(?:${BARE_TLDS})(?![a-z0-9-])(?::\\d+)?(?:\\/[^\\s<>"'\\u3000-\\u303F\\uFF00-\\uFFEF]*)?)`, 'gi');
const SECOND_LEVEL = ['com.my', 'gov.my', 'org.my', 'net.my', 'edu.my', 'co.uk', 'com.sg', 'com.cn', 'com.hk', 'co.id', 'com.ph', 'co.th', 'com.vn', 'com.au'];

function hostOf(url) {
  const withProto = /^https?:\/\//i.test(url) ? url : `http://${url}`;
  try { return new URL(withProto).hostname.toLowerCase().replace(/\.$/, ''); } catch {
    // WHATWG URL rejects malformed punycode (xn--…) hosts; keep them — a broken IDN is itself a red flag
    const m = withProto.match(/^https?:\/\/(?:[^@/?#]*@)?([a-z0-9.-]+)/i);
    return m && m[1].includes('.') ? m[1].toLowerCase().replace(/\.$/, '') : '';
  }
}
// suffix match on label boundaries: "x.t.me" is t.me, "att.me" is not
const isHostOrSub = (host, d) => host === d || host.endsWith(`.${d}`);
export function registrable(host) {
  const parts = host.split('.');
  const last2 = parts.slice(-2).join('.');
  return SECOND_LEVEL.includes(last2) ? parts.slice(-3).join('.') : last2;
}
// undo the usual homoglyph tricks: rn→m, vv→w, 0→o, 1→l, 3→e, 5→s, drop hyphens
export function deconfuse(s) {
  return s.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/-/g, '');
}
export function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

export function checkDomain(host) {
  const reg = registrable(host);
  const flags = [];
  let brand = null;
  let official = false;
  for (const b of BRANDS) {
    if (b.official.some((o) => isHostOrSub(host, o))) { official = true; brand = b; break; }
  }
  if (!official) {
    const squashed = deconfuse(host);
    const rl = deconfuse(reg.split('.')[0]);
    for (const b of BRANDS) {
      const tokenHit = b.tokens.some((t) => squashed.includes(deconfuse(t)));
      // typosquat of the official first label; short labels only tolerate 1 edit ("basil" is not "hasil")
      const nearHit = b.official.some((o) => {
        const ol = o.split('.')[0];
        if (ol.length < 6 || rl === ol) return false;
        return levenshtein(rl, ol) <= (ol.length >= 8 ? 2 : 1);
      });
      if (tokenHit || nearHit) { brand = b; flags.push(`lookalike:${b.brand}`); break; }
    }
  }
  const tld = host.split('.').pop();
  if (RISKY_TLDS.includes(tld)) flags.push(`risky-tld:.${tld}`);
  if (SHORTENERS.includes(host) || SHORTENERS.includes(reg)) flags.push('shortener');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) flags.push('raw-ip');
  if (host.includes('xn--')) flags.push('punycode');
  if (['wa.me', 'whatsapp.com', 'chat.whatsapp.com', 'api.whatsapp.com', 'wa.link'].some((d) => isHostOrSub(host, d))) flags.push('whatsapp-redirect');
  if (['t.me', 'telegram.me', 'telegram.org'].some((d) => isHostOrSub(host, d))) flags.push('telegram-redirect');
  return { host, registrable: reg, official, brand: brand?.brand ?? null, brandType: brand?.type ?? null, flags };
}

export function urlSpans(text) {
  return [...text.matchAll(URL_RE)].map((m) => [m.index, m.index + m[0].length]);
}
export function extractUrls(text) {
  const seen = new Set();
  const urls = [];
  for (const m of text.matchAll(URL_RE)) {
    const url = m[0].replace(/[).,!?:;'"\]}>]+$/, '');
    const bare = !/^(https?:\/\/|www\.)/i.test(url);
    if (/^\d+(\.\d+)+$/.test(url)) continue; // "RM1.50" style false positives
    const prev = text[m.index - 1] || '';
    const next = text[m.index + m[0].length] || '';
    if (prev === '@' || next === '@') continue; // e-mail address, not a link
    // "tuntut.Info", "No.ID": a missing space after a full stop, not a domain
    if (bare && /^[A-Z][a-z]+$/.test(url.split('/')[0].split('.').pop())) continue;
    const host = hostOf(url);
    if (!host || !host.includes('.') || seen.has(url)) continue;
    seen.add(url);
    const isApk = /\.apk(\?|#|$)/i.test(url);
    const d = checkDomain(host);
    urls.push({ url, ...d, isApk, flags: isApk ? [...d.flags, 'apk-download'] : d.flags });
  }
  return urls;
}

// ---------- phones & bank accounts ----------
const NUM_RE = /(?<![\w.])(\+?\d[\d\s()-]{6,20}\d)(?![\w])/g;

// MyKad: YYMMDD-PB-###G with a real month/day
const validIcDate = (d) => { const mm = +d.slice(2, 4); const dd = +d.slice(4, 6); return mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31; };
const IC_CTX_RE = /(\bic\b|\bi\/c\b|mykad|kad pengenalan|\bkp\b|nric|身份证|大马卡)[^\d]{0,12}$/i;
const REF_CTX_RE = /(ref|rujukan|order|pesanan|invoice|inv|resit|receipt|tracking|tracking no|no\. siri|serial|transaction id|txn|id transaksi|booking|tiket|ticket|单号|订单)[^\d]{0,15}$/i;

export function classifyNumber(raw, before = '') {
  const plus = raw.trim().startsWith('+');
  const d = raw.replace(/\D/g, '');
  const ctx = before.toLowerCase();
  // bank words only count when they sit right before the number, not anywhere in the last 40 chars
  const near = ctx.slice(-25);
  const bankCtx = BANK_WORDS.some((w) => near.includes(w));
  const compact = raw.replace(/\s/g, '');
  if (d.length === 12 && validIcDate(d) && (/^\d{6}-\d{2}-\d{4}$/.test(compact) || IC_CTX_RE.test(ctx))) return { kind: 'ic_number', digits: d };
  if (/^1[38]00\d{6,7}$/.test(d)) return { kind: 'phone', digits: d, region: 'MY', line: 'toll-free/hotline', e164: d };
  if (plus || /^00/.test(d)) {
    const n = d.replace(/^00/, '');
    if (n.startsWith('60')) return phoneMY(n.slice(2), raw);
    const cc = ['852', '853', '855', '856', '880', '971', '234', '233'].find((c) => n.startsWith(c)) || ['44', '62', '63', '65', '66', '84', '86', '95', '92', '91'].find((c) => n.startsWith(c)) || (n.startsWith('1') ? '1' : n.slice(0, 2));
    return { kind: 'phone', digits: n, region: 'FOREIGN', country: FOREIGN_CC[cc] || `+${cc}`, e164: `+${n}` };
  }
  if (bankCtx && d.length >= 10 && d.length <= 16) return { kind: 'bank_account', digits: d };
  if (/^60(1\d{8,9}|[3-9]\d{7,8})$/.test(d)) return phoneMY(d.slice(2), raw);
  if (/^0(1\d{8,9}|[3-9]\d{7,8})$/.test(d)) return phoneMY(d.slice(1), raw);
  if (d.length >= 10 && d.length <= 16 && !REF_CTX_RE.test(ctx)) return { kind: 'bank_account', digits: d, guessed: true };
  return null;
}
function phoneMY(national) {
  const mobile = national.startsWith('1');
  return { kind: 'phone', digits: `0${national}`, region: 'MY', line: mobile ? 'mobile' : 'landline', e164: `+60${national}` };
}

export function extractNumbers(text) {
  const phones = [];
  const accounts = [];
  const ics = [];
  const seen = new Set();
  // wa.me/60123456789 links carry a phone number too
  for (const m of text.matchAll(/wa\.me\/(\d{8,15})/gi)) {
    const c = classifyNumber(`+${m[1]}`);
    if (c && !seen.has(c.digits)) { seen.add(c.digits); phones.push({ raw: m[0], ...c, via: 'wa.me link' }); }
  }
  const spans = urlSpans(text);
  for (const m of text.matchAll(NUM_RE)) {
    const raw = m[1].trim();
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 3);
    // skip things that are part of a URL, an amount, a date or a time
    if (spans.some(([a, b]) => m.index >= a && m.index < b)) continue;
    if (/(\brm|\bmyr|\busd|\$|令吉)\s?$/i.test(before)) continue;
    if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}\b/.test(raw) || /^[:.]\d/.test(after)) continue;
    const c = classifyNumber(raw, before);
    if (!c || seen.has(c.digits)) continue;
    seen.add(c.digits);
    const item = { raw, ...c };
    if (c.kind === 'phone') phones.push(item);
    else if (c.kind === 'bank_account') accounts.push(item);
    else if (c.kind === 'ic_number') ics.push(item);
  }
  return { phones, accounts, ics };
}

// ---------- money ----------
const RM_RE = /(?:\bRM|\bMYR|令吉)\s?(\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+(?!\d|[.,]\d)|\d+)(?:\.(\d{1,2}))?\s?(k|juta|mil|million|ribu)?\b/gi;
export function extractMoney(text) {
  const amounts = [];
  for (const m of text.matchAll(RM_RE)) {
    // "RM12.990": a dot used as the thousands separator (12,990), not RM12
    let v = parseFloat(`${m[1].replace(/[,.]/g, '')}.${m[2] || 0}`);
    const mult = (m[3] || '').toLowerCase();
    if (mult === 'k' || mult === 'ribu') v *= 1e3;
    if (mult === 'juta' || mult === 'mil' || mult === 'million') v *= 1e6;
    amounts.push({ raw: m[0].trim(), valueRM: v });
  }
  for (const m of text.matchAll(/(?<![\d.,])(\d[\d,]*(?:\.\d+)?)\s?(?:ringgit\b|令吉)/gi)) {
    amounts.push({ raw: m[0].trim(), valueRM: parseFloat(m[1].replace(/,/g, '')) });
  }
  // crypto only: USD is a foreign currency (love scams quote it), not a crypto payment
  const crypto = [
    ...[...text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s?(usdt|usdc|btc|eth|bnb|trx)\b/gi)].map((m) => ({ raw: m[0], value: parseFloat(m[1].replace(/,/g, '')), unit: m[2].toUpperCase() })),
    ...[...text.matchAll(/\b(usdt|usdc|btc|eth|bnb|trx)\s?(\d[\d,]*(?:\.\d+)?)/gi)].map((m) => ({ raw: m[0], value: parseFloat(m[2].replace(/,/g, '')), unit: m[1].toUpperCase() })),
  ];
  const foreign = [...text.matchAll(/\b(?:usd|us\$|sgd|s\$)\s?(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s?(?:usd|sgd)\b/gi)].map((m) => m[0]);
  const max = amounts.reduce((a, b) => Math.max(a, Number.isFinite(b.valueRM) ? b.valueRM : 0), 0);
  return { amounts, crypto, foreignCurrency: foreign, maxRM: max };
}

// ---------- APK & lexicon ----------
export function detectApk(text, urls) {
  const apkUrls = urls.filter((u) => u.isApk).map((u) => u.url);
  const mentions = /\b(apk|fail \.?apk|install (the )?app|muat turun aplikasi|下载app|安装)\b/i.test(text) || /下载|安装/.test(text);
  return { apkUrls, mentionsApk: Boolean(mentions && /apk|aplikasi|app|下载|安装/i.test(text)), present: apkUrls.length > 0 || /\.apk\b/i.test(text) };
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function matchLexicon(lower) {
  const hits = [];
  const seen = new Set();
  for (const e of LEXICON) {
    if (seen.has(e.term)) continue;
    const found = e.lang === 'zh' ? lower.includes(e.term) : new RegExp(`(^|[^a-z0-9])${esc(e.term)}($|[^a-z0-9])`, 'i').test(lower);
    if (found) { seen.add(e.term); hits.push(e); }
  }
  const langs = {
    zh: /[\u4e00-\u9fff]/.test(lower),
    bm: /\b(anda|akaun|sila|segera|bayaran|untuk|dengan|tidak|kami|dan|yang)\b/.test(lower),
    en: /\b(the|your|you|please|account|click|and|to)\b/.test(lower),
  };
  return { hits, byCat: groupBy(hits, 'cat'), langs: Object.keys(langs).filter((k) => langs[k]) };
}
// "Never share your PIN/OTP" is advice, not a request — don't score it as a credential ask.
const NEG_WORDS = String.raw`never|do not|don't|dont|jangan|jgn|tidak akan|tak akan|tidak boleh|we will never|kami tidak akan|请勿|切勿|不要|勿|不会|绝不|千万不要`;
const ADVICE_RE = new RegExp(String.raw`(${NEG_WORDS})\s*(\w+\s){0,4}?(share|kongsi|berikan|beri|bagi|dedahkan|minta|ask|give|send|tell|reveal|disclose|hantar|分享|透露|提供|告诉|发送|给)` + '|' + String.raw`(请勿|切勿|不要|勿|绝不|千万不要)[^。！？\n]{0,10}(分享|透露|提供|告诉|发送|给)`, 'i');
const ASK_RE = /(?<![a-z])(enter|masukkan|key in|key-in|type|taip|isi|provide|give|send|forward|tell|reply with|hantar|balas dengan|beri|berikan|bagi|bagitahu|sebut|输入|提供|回复|发送|告诉)\s*(\S+\s){0,4}?(tac|otp|pin|password|kata laluan|kod|验证码|密码)/gi;
const NEG_CLAUSE_RE = new RegExp(`(${NEG_WORDS})`, 'i');
// A real ask is an ASK_RE match whose own clause is not negated: "Jangan berikan kod TAC" / "never give your OTP"
// is advice, "Jangan kongsi dengan sesiapa, sila berikan kod TAC" still asks for the code.
function hasRealAsk(text) {
  const re = new RegExp(ASK_RE.source, 'gi');
  for (let m; (m = re.exec(text));) {
    re.lastIndex = m.index + 1; // overlapping: "beritahu sesiapa, berikan kod TAC" must also try "berikan kod TAC"
    const clause = text.slice(Math.max(0, m.index - 60), m.index).split(/[.!?。！？;；,，:：\n]/).pop();
    if (!NEG_CLAUSE_RE.test(clause)) return true;
  }
  return false;
}
// Sentence-level: a credential word is dropped only if EVERY sentence it appears in is safety
// advice. "Jangan kongsi dengan sesiapa. Sila berikan kod TAC" keeps its credential hit.
const termIn = (sentence, h) => (h.lang === 'zh' ? sentence.includes(h.term) : new RegExp(`(^|[^a-z0-9])${esc(h.term)}($|[^a-z0-9])`, 'i').test(sentence));
// A bank's own one-time-code SMS ("Your TAC is 482913 … do not share") or a "password changed" notice
// mentions a credential without asking for it.
const DELIVERY_RE = /((?<![a-z])(tac|otp|pin|kod tac|kod pengesahan|code|kod)(?![a-z])|验证码)[^.\n。！？]{0,30}?(?<!\d)\d{4,8}(?!\d)/i;
const NOTICE_RE = /(password|kata laluan|pin)\s+(anda\s+|you\s+)?(was|has been|have been|telah|berjaya|sudah)\s+(\w+\s+)?(changed|reset|updated|ditukar|dikemas ?kini)/i;
export function dropSafetyAdvice(lex, lower) {
  if (!lex.byCat.credential) return lex;
  const sentences = lower.split(/(?<=[.!?。！？;；])\s*|\n+/).filter(Boolean);
  const benign = (s) => (ADVICE_RE.test(s) || DELIVERY_RE.test(s) || NOTICE_RE.test(s)) && !hasRealAsk(s);
  if (!sentences.some(benign)) return lex;
  if (hasRealAsk(lower)) return lex; // it ALSO asks you to type/give the code — keep scoring it
  const hits = lex.hits.filter((h) => h.cat !== 'credential' || sentences.some((s) => termIn(s, h) && !benign(s)));
  if (hits.length === lex.hits.length) return lex;
  return { ...lex, hits, byCat: groupBy(hits, 'cat'), adviceDetected: true };
}

// ---------- advance-fee (prize that must be paid for) ----------
// A prize addressed to the reader ("anda menang", "you have won", 中奖), not just "tahniah"/"congratulations",
// which also open wedding wishes, receipts and family chat.
const PRIZE_RE = /\b((anda|awak|kamu|tuan|puan)\s+(telah\s+|sudah\s+|dah\s+)?(menang|memenangi|terpilih)|pemenang|cabutan bertuah|hadiah (wang )?tunai|tuntut hadiah|you('ve|\s+have|\s+are|\s+were)?\s+(won|the winner|a winner|been selected)|winner|lucky draw|grand prize|claim your (prize|reward|gift))\b|中奖|抽奖|得奖|获奖|奖品|奖金/i;
// A fee demanded from the reader. Negated fees ("tiada caj", "free of charge", 无需付款), receipts
// ("deposit … telah diterima", "has been received") and the sender paying ("kami akan transfer") don't count.
const FEE_NOUN_RE = /\b(yuran|caj|cukai|duti|cagaran|deposit|fees?|tax|duty|clearance|processing|insurance|insurans)\b|手续费|费用|税|押金|保证金|运费|服务费/i;
const PAY_VERB_RE = /\b(bayar|membayar|bayaran|pay|transfer|pindahkan|bank[- ]?in|top[- ]?up)\b|支付|付款|付费|转账|汇款|缴/i;
const AMOUNT_RE = /(\brm|\bmyr|令吉|ringgit|\$|usd|usdt)\s?\d|\d\s?(ringgit|令吉|元|usdt)/i;
const NOT_A_FEE_RE = new RegExp([
  String.raw`\b(tiada|tanpa|tak perlu|tidak perlu|tidak dikenakan|no|zero|without|no need to|don'?t need to|do not need to|not required to)\s+(sebarang\s+|any\s+)?(bayaran|caj|yuran|kos|fees?|charges?|payment|cost|pay|bayar|membayar)\b`,
  String.raw`\bfree of charge\b`,
  String.raw`\b(kami|we)\s+(akan|will)\s+(\S+\s+)?(transfer|pindahkan|bayar|pay|send|hantar|kreditkan|credit)\b`,
  String.raw`(无需|不需要?|不用|毋须|免)(任何)?(支付|付款|付费|缴费|手续费|费用|运费|付)`,
  String.raw`我们将`,
].join('|'), 'gi');
const RECEIPT_RE = /\b(diterima|telah dibayar|sudah dibayar|dah bayar|has been (paid|received)|have (paid|received)|already paid|received your|thank you for your (payment|deposit))\b|已收到|已付|已支付|已缴/i;
export function prizeFeeAsk(text) {
  if (!PRIZE_RE.test(text)) return false;
  const sentences = String(text).split(/(?<=[.!?。！？;；])\s*|\n+/).filter(Boolean);
  return sentences.some((raw) => {
    if (RECEIPT_RE.test(raw)) return false;
    const s = raw.replace(NOT_A_FEE_RE, ' ');
    const fee = FEE_NOUN_RE.test(s);
    const pay = PAY_VERB_RE.test(s);
    return (fee && (pay || AMOUNT_RE.test(s))) || (pay && AMOUNT_RE.test(s));
  });
}
const groupBy = (arr, k) => arr.reduce((o, x) => ((o[x[k]] ||= []).push(x.term), o), {});

// ---------- rule-based red-flag score ----------
export function redFlagScore(f) {
  const reasons = [];
  let s = 0;
  const add = (pts, why) => { s += pts; reasons.push({ pts, why }); };

  const lookalikes = f.urls.filter((u) => u.flags.some((x) => x.startsWith('lookalike')));
  if (lookalikes.length) add(Math.min(40, 30 * lookalikes.length), `Lookalike domain: ${lookalikes.map((u) => `${u.host} (pretending to be ${u.brand})`).join(', ')}`);
  if (f.apk.present) add(30, 'Asks you to install an .apk file (common malware that steals SMS/TAC)');
  if (f.urls.some((u) => u.flags.includes('shortener'))) add(10, 'Link hidden behind a URL shortener');
  if (f.urls.some((u) => u.flags.some((x) => x.startsWith('risky-tld')))) add(10, 'Link uses a cheap throwaway domain ending');
  if (f.urls.some((u) => u.flags.includes('raw-ip'))) add(15, 'Link uses a raw IP address instead of a name');
  if (f.urls.some((u) => u.flags.includes('punycode'))) add(25, 'Link uses a disguised (punycode) domain that can look like a real one');
  if (f.urls.some((u) => u.flags.includes('whatsapp-redirect') || u.flags.includes('telegram-redirect'))) add(6, 'Pushes you to chat on WhatsApp/Telegram with a stranger');
  const foreign = f.numbers.phones.filter((p) => p.region === 'FOREIGN');
  if (foreign.length) add(10, `Foreign phone number: ${foreign.map((p) => `${p.e164} (${p.country})`).join(', ')}`);
  const lex = f.lexicon.byCat;
  const easyMoney = /\d+\s?%\s?(weekly|daily|monthly|a week|a day|per week|per day|seminggu|sehari|sebulan|setiap hari|每周|每天|每月)/i.test(f.text);
  const upfrontFee = /(fee|caj|yuran|手续费|bayar dahulu|pay first|clearance|deposit)/i.test(f.text) && f.money.maxRM > 0;
  if (f.numbers.accounts.length && (f.money.maxRM > 0 || lex.money)) add(15, 'Asks for money to be sent to a personal bank account');
  if (lex.credential) add(25, `Asks for secret codes / passwords: ${lex.credential.join(', ')}`);
  if (lex.secrecy) add(10, 'Tells you to keep it secret from family or the bank');
  if (lex.threat) add(Math.min(18, 6 * lex.threat.length), `Threats or scare words: ${lex.threat.slice(0, 4).join(', ')}`);
  if (lex.urgency) add(Math.min(14, 4 * lex.urgency.length), `Pressure to act fast: ${lex.urgency.slice(0, 4).join(', ')}`);
  if (lex.lure) add(Math.min(15, 4 * lex.lure.length), `Bait: ${lex.lure.slice(0, 4).join(', ')}`);
  if (lex.romance) add(Math.min(15, 5 * lex.romance.length), `Sweet-talk from someone asking for money: ${lex.romance.slice(0, 3).join(', ')}`);
  if (easyMoney) add(15, 'Promises a fixed % return per day/week — no real investment does that');
  if (upfrontFee) add(10, 'Wants a fee paid first before you "receive" something');
  if ((lex.lure?.length || 0) >= 2 && f.money.maxRM > 0 && !upfrontFee) add(8, 'Easy money promise with a ringgit figure');
  if (f.money.crypto.length) add(8, 'Mentions crypto / USDT payments');
  if (f.numbers.ics.length) add(5, 'Contains an IC number (scammers use stolen data to look official)');
  const allOfficial = f.urls.length > 0 && f.urls.every((u) => u.official);
  if (allOfficial && !lex.credential && !f.numbers.accounts.length) add(-15, 'Only links to official domains');
  const score = Math.max(0, Math.min(100, s));
  const tierHint = score >= 60 ? 'BAHAYA' : score >= 25 ? 'HATI_HATI' : 'SELAMAT';
  return { score, tierHint, reasons };
}

// rule-based prior over scam types — passed to the Jev decision as evidence
export function typePrior(f) {
  const w = Object.fromEntries(SCAM_TYPES.map((t) => [t, 0]));
  for (const h of f.lexicon.hits) for (const t of h.tags) w[t] += h.w;
  for (const u of f.urls) if (u.brandType && !u.official) w[u.brandType] += 15;
  if (f.apk.present) { w.PARCEL_COURIER += 4; w.BANK_TAC_PHISHING += 4; }
  if (f.money.crypto.length) w.INVESTMENT_CRYPTO += 10;
  const ranked = Object.entries(w).filter(([t]) => t !== 'LEGIT_NOT_SCAM').sort((a, b) => b[1] - a[1]);
  return ranked.map(([type, weight]) => ({ type, weight })).filter((r) => r.weight > 0);
}

export function extractAll(raw) {
  const n = normalizeMessage(raw);
  const urls = extractUrls(n.text);
  const numbers = extractNumbers(n.text);
  const money = extractMoney(n.text);
  const apk = detectApk(n.text, urls);
  const lexicon = dropSafetyAdvice(matchLexicon(n.lower), n.lower);
  const f = { text: n.text, urls, numbers, money, apk, lexicon };
  return { ...f, score: redFlagScore(f), prior: typePrior(f) };
}
