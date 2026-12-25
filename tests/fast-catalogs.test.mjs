import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const ctx={window:{}};vm.runInNewContext(fs.readFileSync('assets/js/kw-catalogos-rapidos.js','utf8'),ctx);const crear=ctx.window.kwCatalogosRapidos.crear;const norm=v=>String(v).toLowerCase();
test('colonias already loaded are filtered locally by alcaldia',async()=>{let calls=0;const run=crear(async()=>{calls++;return {data:[{estado:'CDMX',municipio:'Benito Juarez',colonia:'Del Valle'},{estado:'CDMX',municipio:'Coyoacan',colonia:'Centro'}]}},norm);await run({p_campo:'colonia'});const r=await run({p_campo:'colonia',p_estado:'CDMX',p_municipio:'Benito Juarez'});assert.equal(calls,1);assert.equal(r.data.length,1);assert.equal(r.data[0].colonia,'Del Valle')});
test('identical concurrent calls share a request and different market centers stay separate',async()=>{let calls=0;const run=crear(async()=>{calls++;return {data:[]}},norm);await Promise.all([run({p_campo:'asesor_nombre',p_mc:'a'}),run({p_campo:'asesor_nombre',p_mc:'a'})]);assert.equal(calls,1);await run({p_campo:'asesor_nombre',p_mc:'b'});assert.equal(calls,2)});
test('failures are retried and expired data is refreshed',async()=>{let time=0,calls=0;const run=crear(async()=>{calls++;return calls===1?{error:'offline'}:{data:[]}},norm,()=>time);await run({p_campo:'estado'});await run({p_campo:'estado'});assert.equal(calls,2);time=300001;await run({p_campo:'estado'});assert.equal(calls,3)});
test('unrelated selections reuse global MC and property type catalogs',async()=>{let calls=0;const run=crear(async()=>{calls++;return {data:[]}},norm);await run({p_campo:'market_center',p_estado:'CDMX',p_municipio:'Benito Juarez'});await run({p_campo:'market_center',p_estado:'Jalisco',p_municipio:'Guadalajara'});assert.equal(calls,1);await run({p_campo:'tipos_filtro',p_mc:'a'});await run({p_campo:'tipos_filtro',p_mc:'b'});assert.equal(calls,2)});
test('borough catalog ignores selected borough but keeps the selected city',async()=>{let calls=0;const run=crear(async()=>{calls++;return {data:[]}},norm);await run({p_campo:'municipio',p_estado:'CDMX',p_municipio:'Benito Juarez'});await run({p_campo:'municipio',p_estado:'CDMX',p_municipio:'Coyoacan'});assert.equal(calls,1);await run({p_campo:'municipio',p_estado:'Jalisco'});assert.equal(calls,2)});

test('an empty broad catalog does not suppress a more specific neighborhood query', async()=>{
  let calls=0;
  const run=crear(async p=>{calls++; return {data:p.p_municipio?[{colonia:'Del Valle Sur'}]:[]}},norm);
  await run({p_campo:'colonia'});
  const response=await run({p_campo:'colonia',p_municipio:'Benito Juarez'});
  assert.equal(response.data[0].colonia,'Del Valle Sur');
  assert.equal(calls,2);
});
