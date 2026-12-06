// npm test — runs fully offline (SCRIPT nodes real, DECISION/AGENT nodes mocked).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
process.env.KANTOI_OFFLINE = '1'; // force offline even if a key is set

const { extractUrls, extractNumbers, extractMoney, matchLexicon, dropSafetyAdvice, checkDomain, extractAll } = await import('../src/lib/extract.js');
const { runPipeline, runScan, runLapor, runKongsi } = await import('../src/pipeline.js');
const { stripUnsafe, LIMITS } = await import('../src/graphs/kongsi.js');
const { routeGuardrail } = await import('../src/graphs/lapor.js');
const samples = JSON.parse(readFileSync(new URL('../samples/samples.json', import.meta.url), 'utf8'));

test('lookalike domains vs official domains', () => {
  assert.equal(checkDomain('www.maybank2u.com.my').official, true);
  assert.equal(checkDomain('www.tngdigital.com.my').official, true);
  assert.match(checkDomain('rnaybank2u-secure.com').flags.join(), /lookalike:Maybank/);
  assert.match(checkDomain('poslaju-my.top').flags.join(), /lookalike:Pos Malaysia/);
  assert.match(checkDomain('lhdn-ezhasil-refund.cc').flags.join(), /lookalike:LHDN/);
  assert.match(checkDomain('poslaju-my.top').flags.join(), /risky-tld/);
  assert.ok(checkDomain('bit.ly').flags.includes('shortener'));
});

test('URL + .apk extraction', () => {
  const u = extractUrls('Klik https://poslaju-my.top/track?id=1 atau www.example.com/app.apk.');
  assert.equal(u.length, 2);
  assert.ok(u[1].isApk);
  assert.equal(extractUrls('Harga RM1.50 sahaja').length, 0);
});

test('phones: +60 local vs foreign, accounts, IC', () => {
  const n = extractNumbers('Call 012-345 6789 or +855 12 345 678. Maybank acc 5140 1234 5678. IC 750812-10-5566. Hotline 1-300-88-6688');
  const my = n.phones.find((p) => p.region === 'MY' && p.line === 'mobile');
  assert.equal(my.e164, '+60123456789');
  const f = n.phones.find((p) => p.region === 'FOREIGN');
  assert.equal(f.country, 'Cambodia');
  assert.equal(n.accounts[0].digits, '514012345678');
  assert.equal(n.ics.length, 1);
  assert.ok(n.phones.some((p) => p.line === 'toll-free/hotline'));
});

test('RM amounts incl. commas, k, ringgit', () => {
  const m = extractMoney('Bayar RM1,286.40 atau RM2k atau 500 ringgit, 令吉 88');
  assert.deepEqual(m.amounts.map((a) => a.valueRM).sort((a, b) => a - b), [88, 500, 1286.4, 2000]);
});

test('trilingual scare words + safety-advice negation', () => {
  const lex = matchLexicon('akaun anda disekat segera! urgent 冻结 验证码');
  assert.ok(lex.byCat.threat.includes('disekat') && lex.byCat.threat.includes('冻结'));
  assert.ok(lex.byCat.credential.includes('验证码'));
  const advice = 'never share your pin or otp with anyone';
  assert.equal(dropSafetyAdvice(matchLexicon(advice), advice).byCat.credential, undefined);
  const both = 'never share your otp. please enter your otp here';
  assert.ok(dropSafetyAdvice(matchLexicon(both), both).byCat.credential);
});

test('rule score separates every scam sample from every legit sample', () => {
  const scores = samples.map((s) => ({ s, score: extractAll(s.text).score.score }));
  const minScam = Math.min(...scores.filter((x) => x.s.expectedType !== 'LEGIT_NOT_SCAM').map((x) => x.score));
  const maxLegit = Math.max(...scores.filter((x) => x.s.expectedType === 'LEGIT_NOT_SCAM').map((x) => x.score));
  assert.ok(minScam > maxLegit, `minScam ${minScam} <= maxLegit ${maxLegit}`);
  assert.ok(samples.length >= 10);
});

test('offline pipeline classifies all samples and marks mocks', async () => {
  for (const s of samples) {
    const r = await runPipeline(s.text, { includeBalas: true });
    assert.equal(r.mode, 'OFFLINE MOCK');
    assert.equal(r.scan.scamType.scam_type, s.expectedType, s.id);
    assert.equal(r.scan.tier.risk_tier, s.expectedTier, s.id);
    assert.ok(r.trace.filter((t) => t.type === 'SCRIPT').every((t) => t.mocked === false));
    assert.ok(r.trace.filter((t) => t.type !== 'SCRIPT').every((t) => t.mocked === true), 'LLM nodes must be flagged as mock');
    assert.ok(r.scan.explain.headline_en.startsWith('[MOCK]'));
    if (s.expectedType === 'LEGIT_NOT_SCAM') { assert.equal(r.lapor, null); assert.equal(r.kongsi, null); }
    else { assert.ok(r.lapor && r.kongsi); assert.equal(r.totals.graphs, 3); }
  }
});

test('Lapor: money transferred always routes to 997 (guardrail beats Jev)', async () => {
  const scan = await runScan(samples.find((s) => s.id === 'macau-police').text);
  const l = await runLapor(scan, { text: 'saya dah transfer RM3,000 tadi', bankName: 'Maybank' });
  assert.equal(l.route.route, 'CALL_997_NOW');
  assert.equal(l.signals.amountRM, 3000);
  assert.match(l.report, /997/);
  assert.match(l.report, /514012345678/);
  assert.match(l.report, /semakmule\.rmp\.gov\.my/);
  const forced = routeGuardrail({ moneyTransferred: true, isScam: true }, { route: 'REPORT_AND_BLOCK', confidence: 0.6 });
  assert.equal(forced.route, 'CALL_997_NOW');
  const cred = routeGuardrail({ sharedCredentials: true, isScam: true }, { route: 'BLOCK_AND_IGNORE', confidence: 0.6 });
  assert.equal(cred.route, 'CALL_BANK_NOW');
});

test('Kongsi: cards are link/number-free, length-capped, banter gated', async () => {
  for (const s of samples.filter((x) => x.expectedType !== 'LEGIT_NOT_SCAM')) {
    const scan = await runScan(s.text);
    const k = await runKongsi(scan, { includeBalas: true });
    for (const L of ['bm', 'en', 'zh']) {
      const body = k.cards[L].split('\n— ')[0];
      assert.ok(body.length <= LIMITS.card, `${s.id} ${L} too long`);
      assert.doesNotMatch(body, /https?:\/\/|www\.|\.top\b|\.cc\b|bit\.ly/i);
      assert.doesNotMatch(body, /\d{7,}/);
    }
    assert.ok(k.balas.length <= LIMITS.balas);
    if (['POLICE_MACAU_CALL', 'LOVE_SCAM'].includes(s.expectedType)) assert.equal(k.balas, '', `${s.id} must not banter`);
  }
  const dirty = stripUnsafe('Go to https://bit.ly/x or pos-laju.top now, call +60 12-345 6789, acc 5140 1234 5678, IC 750812-10-5566, mail a@b.com');
  assert.doesNotMatch(dirty.text, /bit\.ly|pos-laju|345|5140|750812|a@b/);
});
