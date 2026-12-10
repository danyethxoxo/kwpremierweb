import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('../',import.meta.url));
const sdk=fs.readFileSync(path.join(root,'tests/contrato-comercial-browser.test.mjs'),'utf8').split('const sdk=`')[1].split('`;')[0];
test('Master abre PROFECO finalizado de otro asesor y permite descargar sin modificarlo',async()=>{
 const browser=await chromium.launch(process.platform==='win32'?{channel:'chrome'}:{});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:1000}});
  const row={id:'11111111-1111-4111-8111-111111111111',tipo_documento:'contrato_profeco',user_id:'otro-asesor',nombre_archivo:'Contrato PROFECO de prueba',estado:'finalizado',folio:'PROF-QA',revision:0,datos:{'f-num-clientes':'1','f-con-fecha':'2026-12-09',clientes:[{nombre:'Cliente de prueba'}]}};
  await ctx.addInitScript(rows=>sessionStorage.setItem('qaRows',JSON.stringify(rows)),[row]);
  let html=fs.readFileSync(path.join(root,'hub/admin.html'),'utf8');
  let main=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].find(m=>m[1].includes('function initAdmin'))[1];
  main=main.slice(0,main.lastIndexOf("  if (document.documentElement.classList.contains('kw-auth-ok'))"))+`
   window.qaDocumentos=rows=>{documentosCache=rows;renderDocumentosPanel();let el=document.getElementById('documentos-cont');while(el){el.style.setProperty('display','block','important');el=el.parentElement;}document.documentElement.classList.add('kw-auth-ok');};`;
  html=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
  await ctx.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.pathname.endsWith('/auth-guard.js'))return route.fulfill({body:sdk,contentType:'application/javascript'});
   if(u.hostname!=='kw.local'||u.pathname.endsWith('/kw-session.js'))return route.fulfill({body:''});
   if(u.pathname==='/hub/admin.html')return route.fulfill({body:html,contentType:'text/html'});
   const f=path.join(root,decodeURIComponent(u.pathname));return route.fulfill({status:fs.existsSync(f)?200:404,body:fs.existsSync(f)?fs.readFileSync(f):'',contentType:f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'application/octet-stream'});
  });
  const page=await ctx.newPage();await page.goto('https://kw.local/hub/admin.html');
  await page.addScriptTag({content:fs.readFileSync(path.join(root,'assets/js/kw-ui.js'),'utf8')});
  await page.addScriptTag({content:main});
  await page.evaluate(row=>qaDocumentos([row,{...row,id:'22222222-2222-4222-8222-222222222222',tipo_documento:'contrato_comercial',nombre_archivo:'Contrato Comercial de prueba'}]),row);
  const titulo=page.locator('#documentos-cont a.documento-titulo').first();
  assert.equal(await titulo.getAttribute('href'),'../documentos/contratos/profeco.html?doc='+row.id);
  assert.match(await page.locator('#documentos-cont').textContent(),/Contrato PROFECO/);
  assert.match(await page.locator('#documentos-cont a.documento-titulo').nth(1).getAttribute('href'),/contratos\/comercial\.html\?doc=/);
  await page.locator('#documentos-cont .documento-menu-btn').first().click();
  assert.equal(await page.getByRole('link',{name:'Ver y descargar',exact:true}).first().getAttribute('href'),await titulo.getAttribute('href'));
  const popup=page.waitForEvent('popup');await titulo.click();const doc=await popup;
  await doc.waitForFunction(()=>typeof documentoActualId!=='undefined'&&documentoActualId==='11111111-1111-4111-8111-111111111111');
  assert.equal(await doc.locator('#f-cli0-nombre').inputValue(),'Cliente de prueba');
  assert.equal(await doc.locator('#f-cli0-nombre').isDisabled(),true);
  await doc.addScriptTag({url:'https://kw.local/assets/vendor/jspdf/jspdf-4.2.1.umd.min.js'});
  const descarga=doc.waitForEvent('download');await doc.evaluate(()=>downloadPDF());
  const archivo=await descarga;assert.match(archivo.suggestedFilename(),/\.pdf$/i);
  fs.mkdirSync(path.join(root,'artifacts/admin-documentos'),{recursive:true});await archivo.saveAs(path.join(root,'artifacts/admin-documentos/profeco-master.pdf'));
  assert.equal(await doc.evaluate(()=>qaRows.length),1);assert.equal(await doc.evaluate(()=>qaRows[0].estado),'finalizado');
 }finally{await browser.close();}
});
