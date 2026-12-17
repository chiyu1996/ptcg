const test=require('node:test');
const assert=require('node:assert/strict');
const {APP_URL,isAppUrl,serviceUrl,externalUrl}=require('./urls.cjs');
test('desktop origin is stable while the internal API port can change',()=>{
  assert.equal(APP_URL,'pokemart://app/');
  for(const port of [3001,5188,49152]){
    assert.equal(serviceUrl('pokemart://app/api/sets/SV8a?lang=ja',`http://127.0.0.1:${port}`),`http://127.0.0.1:${port}/api/sets/SV8a?lang=ja`);
    assert.equal(serviceUrl('pokemart://app/assets/game.js',`http://127.0.0.1:${port}`),`http://127.0.0.1:${port}/assets/game.js`);
  }
});
test('protocol forwarding cannot select a remote host, credentials or a different application',()=>{
  for(const url of ['file:///C:/test','https://app/','pokemart://other/api/health','pokemart://user:secret@app/','pokemart://app:80/','not a url']){
    assert.equal(isAppUrl(url),false);assert.equal(serviceUrl(url,'http://127.0.0.1:1234'),undefined);
  }
  assert.equal(new URL(serviceUrl('pokemart://app//example.com/path','http://127.0.0.1:1234')).origin,'http://127.0.0.1:1234');
});
test('external links accept ordinary websites and exclude executable or local protocols',()=>{
  assert.equal(externalUrl('https://tcgdex.dev/'),'https://tcgdex.dev/');
  for(const url of ['javascript:alert(1)','file:///C:/Windows','cmd:run','data:text/html,test','pokemart://app/','https://user:secret@example.com'])assert.equal(externalUrl(url),undefined);
});
