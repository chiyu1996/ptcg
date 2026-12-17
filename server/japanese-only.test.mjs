import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './index.mjs';

test('HTTP catalog defaults to Japanese and rejects removed languages before accessing the catalog', async t => {
  const calls = [];
  const catalog = {
    async getSets(language) { calls.push(['sets',language]); return {sets:[],source:'test'}; },
    async getSet(id,language) { calls.push([id,language]); return {set:{id,language},cards:[],source:'test'}; },
  };
  const server = createApp({catalog}).listen(0);
  t.after(() => server.close());
  await new Promise(r => server.once('listening',r));
  const base = `http://localhost:${server.address().port}`;
  for (const route of ['/api/sets','/api/sets/S6a','/api/sets?lang=ja','/api/sets/SV8a?lang=ja']) {
    assert.equal((await fetch(base+route)).status,200);
  }
  assert.deepEqual(calls,[['sets','ja'],['S6a','ja'],['sets','ja'],['SV8a','ja']]);
  for (const route of ['/api/sets?lang=zh-tw','/api/sets/SV8a?lang=zh-tw','/api/sets?lang=en','/api/sets?lang=ja&lang=zh-tw']) {
    const response = await fetch(base+route);
    assert.equal(response.status,400);
    assert.match(response.headers.get('content-type'),/application\/json/);
    assert.match((await response.json()).error,/仅提供日文卡池/);
  }
  assert.equal(calls.length,4);
});
