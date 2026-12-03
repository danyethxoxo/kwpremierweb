import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../deployment/kweb-worker.mjs';
const env = { ASSETS: { fetch: async request => new Response(new URL(request.url).pathname, {headers:{'content-type':'text/html'}}) } };
test('clean routes resolve root and nested HTML assets without changing query strings', async () => {
 for(const route of ['/portal','/hub/firmas','/documentos/contratos/renta']) {
  const response=await worker.fetch(new Request('https://kweb.com.mx'+route+'?doc=abc'),env);
  assert.equal(await response.text(),route+'.html');
  assert.equal(response.headers.get('cache-control'),'no-store');
 }
});
test('legacy URLs redirect permanently with query and fragment', async () => {
 const response=await worker.fetch(new Request('https://kweb.com.mx/hub/firmas.html?doc=abc#detalle'),env);
 assert.equal(response.status,308);
 assert.equal(response.headers.get('location'),'https://kweb.com.mx/hub/firmas?doc=abc#detalle');
});
test('assets keep their paths and home opens the clean portal URL', async () => {
 assert.equal(await (await worker.fetch(new Request('https://kweb.com.mx/assets/js/drawer.js'),env)).text(),'/assets/js/drawer.js');
 assert.equal((await worker.fetch(new Request('https://kweb.com.mx/'),env)).headers.get('location'),'https://kweb.com.mx/portal');
});
test('public pages stay on KW Premier with clean URLs', async () => {
 const response=await worker.fetch(new Request('https://kweb.com.mx/staff?mc=1'),env);
 assert.equal(response.headers.get('location'),'https://www.kwpremieroficial.com/staff?mc=1');
});
test('detail URLs move IDs into the path and retain referrals', async () => {
 const response=await worker.fetch(new Request('https://kweb.com.mx/propiedad?id=abc-123&ref=agent1'),env);
 assert.equal(response.headers.get('location'),'https://kweb.com.mx/propiedad/abc-123?ref=agent1');
 const profile=await worker.fetch(new Request('https://kweb.com.mx/micrositio?id=agent1'),env);
 assert.equal(profile.headers.get('location'),'https://kweb.com.mx/asesor/agent1');
});
test('pretty detail paths resolve the original templates', async () => {
 for(const [route,template] of [['/propiedad/abc-123','/propiedad.html'],['/asesor/agent1','/micrositio.html']]) {
  assert.equal(await (await worker.fetch(new Request('https://kweb.com.mx'+route),env)).text(),template);
 }
});
