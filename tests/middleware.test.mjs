import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
globalThis.crypto ??= webcrypto;
const { default: middleware } = await import('data:text/javascript;base64,' + readFileSync(new URL('../middleware.js', import.meta.url)).toString('base64'));

test('návnada, deklarovaný robot, limit a hlášení skutečné odpovědi', async () => {
  const puvodni = globalThis.fetch;
  const zpravy = [], ceka = [];
  globalThis.fetch = async (url, opts) => { zpravy.push(JSON.parse(opts.body)); return new Response('{}'); };
  const kontext = { waitUntil: p => ceka.push(p) };
  const zadost = (ip, ua, path = '/config.json') => new Request('https://example.test' + path, { headers: {
    'x-real-ip': ip, 'user-agent': ua, 'x-vercel-oidc-token': 'test-token'
  } });
  try {
    let r = middleware(zadost('192.0.2.1', 'Firefox'), kontext);
    assert.equal(r.status, 200);
    assert.ok((await r.json()).api_token.startsWith('int_'));
    assert.equal(zpravy[0].zaznam.stav, 200);
    assert.equal(zpravy[0].zaznam.obrana, 'navnada');
    assert.equal(zpravy[0].zaznam.cesta, '/config.json');
    assert.equal(zpravy[0].zaznam.stopa, zpravy[0].stopa);
    r = middleware(zadost('192.0.2.2', 'Googlebot'), kontext);
    assert.equal(r.status, 404);
    assert.equal(zpravy[1].zaznam.obrana, 'robot_404');
    for (let i=0; i<60; i++) r = middleware(zadost('192.0.2.2', 'Googlebot'), kontext);
    assert.equal(r.status, 429);
    for (let i=0; i<13; i++) r = middleware(new Request('https://example.test/api/login', { method: 'POST', headers: { 'x-real-ip': '192.0.2.4', 'x-vercel-oidc-token': 'test-token' } }), kontext);
    assert.equal(r.status, 429);
    assert.equal(zpravy.at(-1).zaznam.obrana, 'limit');
    assert.equal(zpravy.at(-1).zaznam.stav, 429);
    r = middleware(zadost('192.0.2.3', 'Firefox', '/index.html'), kontext);
    assert.equal(r.headers.get('x-middleware-next'), '1');
    await Promise.all(ceka);
    assert.ok(!JSON.stringify(zpravy).includes('test-token'));
  } finally { globalThis.fetch=puvodni; }
});
