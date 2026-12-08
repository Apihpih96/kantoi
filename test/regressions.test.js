// Regression tests for the second bug sweep (advance-fee rule, safety-advice texts, punycode,
// Lapor situation parsing, Kongsi stripping, .env parsing). Fully offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.KANTOI_OFFLINE = '1';

const { runPipeline } = await import('../src/pipeline.js');
const { runScan, applyTierGuardrail } = await import('../src/graphs/scan.js');
const { runLapor, situationSignals } = await import('../src/graphs/lapor.js');
const { stripUnsafe } = await import('../src/graphs/kongsi.js');
const { extractAll, extractUrls, prizeFeeAsk } = await import('../src/lib/extract.js');
const { parseEnv } = await import('../src/env.js');

const tierOf = async (msg) => (await runPipeline(msg)).scan.tier;
const ADVANCE_FEE = /advance-fee/;
// what the guardrail does when the tier model says SELAMAT and the type model says "legit"
const guardOnSelamat = (msg) => applyTierGuardrail(extractAll(msg), { scam_type: 'LEGIT_NOT_SCAM', confidence: 0.9 }, { risk_tier: 'SELAMAT', confidence: 0.9 });

test('advance-fee: README example and EN / 中文 variants are BAHAYA', async () => {
  for (const msg of [
    'Tahniah! Anda menang RM5,000. Bayar yuran RM99 ke akaun CIMB 8001 2345 6789',
    'Congratulations! You have won RM5,000. Pay a processing fee of RM99 to CIMB account 8001 2345 6789',
    '恭喜！您中奖了RM5,000。请支付手续费RM99到CIMB户口 8001 2345 6789',
  ]) {
    assert.ok(prizeFeeAsk(msg), msg);
    const t = await tierOf(msg);
    assert.equal(t.risk_tier, 'BAHAYA', msg);
    // the guardrail alone must get there even if both models say "legit / SELAMAT"
    const g = guardOnSelamat(msg);
    assert.equal(g.risk_tier, 'BAHAYA', msg);
    assert.ok(g.guardrails.some((x) => ADVANCE_FEE.test(x)), msg);
  }
});

test('advance-fee: a free prize (no fee) is not raised by that rule, in BM / EN / 中文', async () => {
  for (const msg of [
    'Tahniah! Anda menang hadiah cabutan bertuah. Hadiah akan dihantar percuma, tiada caj.',
    'Congratulations! You have won a lucky draw prize. No fees, delivered free of charge.',
    '恭喜您中奖了！奖品免费寄送，无需支付任何费用。',
  ]) {
    assert.equal(prizeFeeAsk(msg), false, msg);
    const g = guardOnSelamat(msg);
    assert.ok(!g.guardrails.some((x) => ADVANCE_FEE.test(x)), msg);
    assert.notEqual(g.risk_tier, 'BAHAYA', msg);
    assert.notEqual((await tierOf(msg)).risk_tier, 'BAHAYA', msg);
  }
});

test('advance-fee: "congratulations" receipts and gifts are not advance-fee', async () => {
  for (const msg of ['Congratulations! Your deposit of RM300 has been received', 'Congratulations on your new job! I will transfer RM200']) {
    assert.equal(prizeFeeAsk(msg), false, msg);
    assert.ok(!guardOnSelamat(msg).guardrails.some((x) => ADVANCE_FEE.test(x)), msg);
    assert.notEqual((await tierOf(msg)).risk_tier, 'BAHAYA', msg);
  }
});

test("a bank's own safety advice (BM / EN / 中文) is not BAHAYA", async () => {
  for (const msg of ['Jangan berikan kod TAC anda kepada sesiapa', 'Never give your OTP or PIN to anyone', '请勿向任何人提供验证码']) {
    const r = await runPipeline(msg);
    assert.notEqual(r.scan.tier.risk_tier, 'BAHAYA', msg);
    assert.ok(!r.scan.features.lexicon.byCat.credential, `${msg}: credential hit should be dropped`);
  }
});

test('OTP delivery SMS is not BAHAYA; asking for the code back is', async () => {
  const delivery = 'Your TAC is 482913 for transfer to account ending 1234. Do not share this TAC with anyone.';
  assert.notEqual((await tierOf(delivery)).risk_tier, 'BAHAYA');
  assert.equal((await tierOf('Your TAC is 123456. Please reply with the TAC')).risk_tier, 'BAHAYA');
  assert.equal((await tierOf('Jangan kongsi dengan sesiapa. Sila berikan kod TAC yang anda terima.')).risk_tier, 'BAHAYA');
});

test('punycode hosts are kept and flagged, even when WHATWG URL rejects them', () => {
  for (const msg of ['Sila log masuk http://xn--mybnk-0ra.com/login segera', 'go to xn--maybank2u-xyz.com now', 'http://xn--a.com/x']) {
    const [u] = extractUrls(msg);
    assert.ok(u, `${msg}: link should be extracted`);
    assert.ok(u.host.startsWith('xn--'), msg);
    assert.ok(u.flags.includes('punycode'), msg);
  }
  const f = extractAll('Sila log masuk http://xn--mybnk-0ra.com/login segera');
  assert.ok(f.score.reasons.some((r) => /punycode/.test(r.why)));
});

test('Lapor: "asked for RM3000, not transferred yet" does not claim a transfer', async () => {
  const scan = await runScan('Tahniah! Anda menang RM5,000. Bayar yuran RM99 ke akaun CIMB 8001 2345 6789');
  const situation = { text: 'Dia minta RM3000, saya belum transfer' };
  const s = situationSignals(scan, situation);
  assert.equal(s.moneyTransferred, false);
  assert.equal(s.amountRM, null);
  const l = await runLapor(scan, situation);
  assert.notEqual(l.route.route, 'CALL_997_NOW');
  assert.doesNotMatch(l.report, /Money transferred: YES/);
  assert.doesNotMatch(l.summary.summary_en, /transferred RM ?3,?000/i);
});

test('Lapor: a future transferredAt gives no negative hours', async () => {
  const scan = await runScan('Tahniah! Anda menang RM5,000. Bayar yuran RM99 ke akaun CIMB 8001 2345 6789');
  const future = new Date(Date.now() + 30 * 24 * 36e5).toISOString();
  const s = situationSignals(scan, { moneyTransferred: true, amountRM: 99, transferredAt: future });
  assert.equal(s.hoursSince, null);
  assert.equal(s.within24h, null);
  const l = await runLapor(scan, { moneyTransferred: true, amountRM: 99, transferredAt: future });
  assert.doesNotMatch(l.report, /Hours since transfer: -/);
  assert.doesNotMatch(l.report, /Hours since transfer/);
  // a real past time still works
  const past = situationSignals(scan, { moneyTransferred: true, transferredAt: new Date(Date.now() - 2 * 36e5).toISOString() });
  assert.ok(past.hoursSince >= 1.9 && past.hoursSince <= 2.1);
  assert.equal(past.within24h, true);
});

test('Lapor: a bank name alone on a clean message does not trigger Lapor', async () => {
  const r = await runPipeline('Jom makan tengah hari esok pukul 1?', { situation: { bankName: 'Maybank' } });
  assert.equal(r.scan.tier.risk_tier, 'SELAMAT');
  assert.equal(r.lapor, null);
  assert.equal(r.kongsi, null);
});

test('Kongsi stripUnsafe: emails are removed whole, and every extractor TLD counts as a link', () => {
  const e = stripUnsafe('Email ali.baba@maybank-help.my or scam@gmail.com.');
  assert.doesNotMatch(e.text, /ali|baba|maybank-help|gmail|@/);
  assert.match(e.text, /\.$/); // the sentence's full stop survives
  for (const host of ['tng-ewallet.sbs', 'pos-laju.cfd', 'lhdn-refund.today', 'claim.monster', 'pdrm.tk', 'kerja.fun', 'x.website', 'pos[.]cfd']) {
    const s = stripUnsafe(`Klik ${host} sekarang`);
    assert.equal(s.text, 'Klik [pautan dibuang] sekarang', host);
  }
  // ordinary sentences are left alone
  assert.equal(stripUnsafe('Jangan klik. Mereka scam.').text, 'Jangan klik. Mereka scam.');
});

test('.env parser: quotes, inline comments, export and blanks', () => {
  const env = parseEnv([
    '# comment',
    'A=plain',
    'B="quoted value" # trailing comment',
    "C='single' # c",
    'D=unquoted # comment',
    'E="has # inside"',
    'export F=exported',
    'G=',
    'H=abc#notacomment',
    '  I = spaced  ',
  ].join('\n'));
  assert.deepEqual(env, { A: 'plain', B: 'quoted value', C: 'single', D: 'unquoted', E: 'has # inside', F: 'exported', H: 'abc#notacomment', I: 'spaced' });
});

// Third sweep: "known scam script" guardrail must not fire on legit messages that merely score ≥ 30 on money/urgency.
test('known-scam-script guardrail: needs the rules to agree on the type, not just a high-confidence model', async () => {
  const conf = (t) => ({ scam_type: t, confidence: 0.95 });
  const hedged = { risk_tier: 'HATI_HATI', confidence: 0.7 };
  const KNOWN = /known scam script/;
  // legit messages: family asking for school fees (score ≥ 30), real job ad, bank promo, loan-agent style
  for (const msg of [
    'Mak, tolong transfer RM300 segera ke akaun Maybank adik 1122 3344 5566. Yuran exam kena bayar hari ini, kalau tak nanti tak boleh ambil peperiksaan. Terima kasih mak',
    'Dad urgent pls transfer RM800 to my account 1234 5678 9012 today, my car broke down and workshop needs payment now. Will explain later',
    'We are hiring! Part-time barista at our KL cafe, RM10/hour, flexible shifts. Walk in for interview at Jalan Bukit Bintang.',
    'CIMB: Get up to RM200 cashback when you spend RM1,000 with your CIMB card this month. T&C apply. cimb.com.my',
    'Tahniah! Anda layak menerima cashback RM50 daripada Maybank. Belanja RM500 dengan kad debit sebelum 31 Dis. T&C. www.maybank2u.com.my',
  ]) {
    const f = extractAll(msg);
    for (const t of ['LOVE_SCAM', 'JOB_TASK_SCAM', 'INVESTMENT_CRYPTO', 'PRIZE_LUCKY_DRAW']) {
      const g = applyTierGuardrail(f, conf(t), hedged);
      assert.ok(!g.guardrails.some((x) => KNOWN.test(x)), `${t}: ${msg}`);
      assert.notEqual(g.risk_tier, 'BAHAYA', `${t}: ${msg}`);
    }
    assert.notEqual((await tierOf(msg)).risk_tier, 'BAHAYA', msg);
  }
  // the family message really does score ≥ 30 — this is the case the old rule escalated
  assert.ok(extractAll('Mak, tolong transfer RM300 segera ke akaun Maybank adik 1122 3344 5566. Yuran exam kena bayar hari ini, kalau tak nanti tak boleh ambil peperiksaan. Terima kasih mak').score.score >= 30);
});

test('known-scam-script guardrail: still fires on the real scripts (job task, love scam) when the tier model hedges', async () => {
  const samples = JSON.parse((await import('node:fs')).readFileSync(new URL('../samples/samples.json', import.meta.url), 'utf8'));
  for (const id of ['job-like-video', 'love-oilrig']) {
    const s = samples.find((x) => x.id === id);
    const g = applyTierGuardrail(extractAll(s.text), { scam_type: s.expectedType, confidence: 0.92 }, { risk_tier: 'HATI_HATI', confidence: 0.6 });
    assert.equal(g.risk_tier, 'BAHAYA', id);
    // and a mismatched (wrong-type) confident model does not trigger it on its own
    const w = applyTierGuardrail(extractAll(s.text), { scam_type: 'POLICE_MACAU_CALL', confidence: 0.92 }, { risk_tier: 'HATI_HATI', confidence: 0.6 });
    assert.ok(!w.guardrails.some((x) => /known scam script/.test(x)), id);
  }
});

// ---------- 2026-12-08 fixes ----------
const { extractMoney, extractNumbers } = await import('../src/lib/extract.js');

test('punycode: a disguised login link is never SELAMAT, and with a login ask it is BAHAYA', async () => {
  const msg = 'Sila log masuk di https://xn--80ak6aa92e.com untuk sahkan akaun anda';
  assert.equal(guardOnSelamat(msg).risk_tier, 'BAHAYA');
  assert.notEqual(await tierOf(msg), 'SELAMAT');
  assert.ok(extractAll('Tengok ni http://xn--pple-43d.com').score.score >= 25);
});

test('phones: +1 (415) 555-0100 style numbers with brackets are detected', () => {
  const p = extractNumbers('Hi dear, call me at +1 (415) 555-0100 for the job').phones;
  assert.equal(p.length, 1);
  assert.equal(p[0].e164, '+14155550100');
  assert.equal(p[0].region, 'FOREIGN');
  assert.equal(extractNumbers('Hubungi (03) 2612 6000').phones[0]?.e164, '+60326126000');
  assert.ok(!stripUnsafe('Call +1 (415) 555-0100 now').text.includes('555'));
});

test('money: RM12.990 is twelve thousand, RM1.50 is still one fifty', () => {
  const v = (t) => extractMoney(t).amounts.map((a) => a.valueRM);
  assert.deepEqual(v('Bayar RM12.990 sekarang'), [12990]);
  assert.deepEqual(v('RM12.990.'), [12990]);
  assert.deepEqual(v('RM1.50 sahaja'), [1.5]);
  assert.deepEqual(v('RM2.50 di http://x.top'), [2.5]);
  assert.deepEqual(v('RM12,990.00'), [12990]);
});
