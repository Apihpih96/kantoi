// HTTP server tests on an ephemeral port. Fully offline.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
process.env.KANTOI_OFFLINE = '1';

const { server, MAX_BODY_BYTES } = await import('../src/server.js');
let base;
before(() => new Promise((r) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => new Promise((r) => server.close(r)));

// raw request so paths like /../ are sent unnormalised
function raw(method, path, { body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(base);
    const req = request({ host: u.hostname, port: u.port, method, path, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}
const post = (body, headers = { 'content-type': 'application/json' }) => raw('POST', '/api/check', { body, headers });

test('index is served with a CSP that only allows the page\'s own script hash', async () => {
  const r = await raw('GET', '/');
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /text\/html/);
  assert.match(r.headers['content-security-policy'], /script-src 'sha256-[A-Za-z0-9+/=]+'/);
  assert.doesNotMatch(r.headers['content-security-policy'], /script-src[^;]*unsafe-inline/);
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
});

test('path traversal and unknown paths are 404, never file contents', async () => {
  for (const p of ['/../package.json', '/..%2f..%2fetc%2fpasswd', '/public/../src/serv.js', '/%2e%2e/%2e%2e/etc/passwd', '/index.html/../../.env', '//etc/passwd']) {
    const r = await raw('GET', p);
    assert.equal(r.status, 404, p);
    assert.doesNotMatch(r.text, /root:|"dependencies"|SERV_API_KEY/);
  }
});

test('XSS-y message comes back as JSON data only (rendered with textContent by the page)', async () => {
  const xss = '<img src=x onerror=alert(1)><script>alert("kantoi")</script> RM500 ke akaun Maybank 5140 1234 5678 segera';
  const r = await post(JSON.stringify({ message: xss }));
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /application\/json/);
  const j = JSON.parse(r.text);
  assert.equal(j.scan.features.text, xss); // echoed as data, not markup
  assert.ok(!('_meta' in j.scan.scamType));
});

test('bad requests get 4xx, not 500', async () => {
  assert.equal((await post('{not json')).status, 400);
  assert.equal((await post('null')).status, 400);
  assert.equal((await post('[1,2]')).status, 400);
  assert.equal((await post(JSON.stringify({ message: { $gt: '' } }))).status, 400);
  assert.equal((await post(JSON.stringify({ message: '   ' }))).status, 400);
  assert.equal((await post(JSON.stringify({ message: 'hi' }), { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await raw('GET', '/api/check')).status, 405);
  assert.equal((await raw('DELETE', '/')).status, 405);
});

test('oversized body gets 413', async () => {
  const big = JSON.stringify({ message: 'x'.repeat(MAX_BODY_BYTES + 10) });
  const r = await post(big, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(big) }).catch((e) => ({ status: 'reset', e }));
  assert.ok(r.status === 413 || r.status === 'reset', `got ${r.status}`);
});

test('multi-byte UTF-8 (中文 + emoji) survives chunked upload', async () => {
  const msg = '恭喜您！您中奖了 🎁 请点击链接领取 RM8,888，先付手续费 RM188 到账号 Hong Leong 2290 1188 7766。'.repeat(20);
  const body = Buffer.from(JSON.stringify({ message: msg }), 'utf8');
  const r = await new Promise((resolve, reject) => {
    const u = new URL(base);
    const req = request({ host: u.hostname, port: u.port, method: 'POST', path: '/api/check', headers: { 'content-type': 'application/json', 'content-length': body.length } }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    for (let i = 0; i < body.length; i += 7) req.write(body.subarray(i, i + 7)); // split inside multi-byte chars
    req.end();
  });
  assert.equal(r.status, 200);
  const j = JSON.parse(r.text);
  assert.ok(!j.scan.features.text.includes('\uFFFD'), 'no mojibake');
  assert.equal(j.scan.scamType.scam_type, 'PRIZE_LUCKY_DRAW');
});

test('junk situation fields are ignored, not crashed on', async () => {
  const r = await post(JSON.stringify({ message: 'Pay RM50 to akaun 1234567890 now', situation: { amountRM: 'lots', moneyTransferred: 'yes', text: 7 } }));
  assert.equal(r.status, 200);
  const j = JSON.parse(r.text);
  assert.equal(j.lapor?.signals.amountRM ?? null, null);
});
