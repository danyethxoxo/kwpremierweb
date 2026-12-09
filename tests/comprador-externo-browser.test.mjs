import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url);
const uid='2bd46b9a-68d8-476c-844c-27f10097816e';
const script=fs.readFileSync(new URL('assets/js/comprador-externo.js',root),'utf8');
async function preparar(page,owner=true){
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<html class="kw-auth-ok"><body><div id="comprador-acciones"></div><article id="perfil" hidden><div id="acciones"></div></article></body></html>'}));
 await page.goto('https://kw.local/prueba');
 for(const f of ['kw-base.css','kw-claro.css','kw-avisos.css','comprador-externo.css'])await page.addStyleTag({path:new URL('assets/css/'+f,root).pathname.replace(/^\/(\w:)/,'$1')});
 await page.addScriptTag({content:`window.calls=[];window.config={administrador:${owner},configurado:false,activo:false,cuota:240,usadas:0};window.kwSession={usuarioInicial:async()=>({data:{user:{id:${JSON.stringify(owner?uid:'otro')}}}})};window.kwSupabase={functions:{invoke:async(name,{body})=>{calls.push(body);if(body.accion==='configurar'){window.guardado=body;config.configurado=true;config.activo=body.activo;return {data:{ok:true}};}return {data:body.perfil_id?{...config,busqueda:{estado:'listo',calculado_at:'2026-12-09T18:00:00Z'},resultados:window.resultados||[]}:config};}}};`});
 await page.addScriptTag({content:script});
 await page.evaluate(()=>{var panel=document.getElementById('perfil'),grid=document.createElement('div');grid.id='grid';panel.append(grid);window.abrirExterno=kwCompradorExterno.preparar(panel,document.getElementById('acciones'),'perfil-qa',filas=>{grid.replaceChildren();filas.forEach(f=>kwCompradorExterno.pintar(f,grid));});});
}
test('piloto conecta con campo seguro y muestra resultados en desktop y movil sin ejecutar busquedas',async()=>{
 const browser=await chromium.launch(process.platform==='win32'?{channel:'chrome'}:{});
 try{const page=await browser.newPage({viewport:{width:1440,height:900}});const errores=[];page.on('pageerror',e=>errores.push(e.message));await preparar(page);
  await page.getByRole('button',{name:'Búsqueda externa',exact:true}).click();
  await page.getByLabel('Clave de SerpApi',{exact:true}).fill('a'.repeat(64));
  await page.getByRole('button',{name:'Guardar',exact:true}).click();
  await page.waitForFunction(()=>window.guardado?.activo===true);
  assert.equal(await page.locator('.comprador-externo-modal').count(),0);
  await page.evaluate(()=>{resultados=[{url:'https://www.inmuebles24.com/propiedades/casa-12345678.html',encontrado_at:'2026-12-09T18:00:00Z',datos:{titulo:'<img src=x onerror=alert(1)> Casa de prueba',resumen:'Texto de Google que no debe aparecer como descripcion',precio:16800000,moneda:'MXN',recamaras:4,banos:3,estacionamientos:2,superficie_m2:342,operacion:'venta'}},{url:'javascript:alert(1)',datos:{titulo:'Falso'}}];});
  await page.reload();await preparar(page);
  await page.evaluate(()=>{config={configurado:true,activo:true,cuota:240,usadas:2};resultados=[{url:'https://www.inmuebles24.com/propiedades/casa-12345678.html',encontrado_at:'2026-12-09T18:00:00Z',datos:{titulo:'<img src=x onerror=alert(1)> Casa de prueba',resumen:'Texto de Google que no debe aparecer como descripcion',precio:16800000,moneda:'MXN',recamaras:4,banos:3,estacionamientos:2,superficie_m2:342,operacion:'venta'}}];});
  await page.evaluate(()=>{document.getElementById('perfil').hidden=false;abrirExterno();});await page.locator('.comprador-externo-card').waitFor();
  assert.equal(await page.locator('.comprador-externo-card .match-foto > a img').count(),0);
  assert.equal(await page.locator('.match-origen-i24 img').getAttribute('alt'),'Inmuebles24');
  assert.match(await page.locator('.match-precio').textContent(),/16,800,000/);
  assert.equal(await page.locator('.match-datos').textContent(),'4 rec. · 3 baños · 2 estac. · 342 m²');
  assert.equal(await page.locator('.comprador-externo-card').getByText('Texto de Google que no debe aparecer como descripcion',{exact:true}).count(),0);
  assert.equal(await page.locator('.comprador-externo-card .match-titulo').getAttribute('href'),'https://www.inmuebles24.com/propiedades/casa-12345678.html');
  fs.mkdirSync(new URL('artifacts/comprador-externo/',root),{recursive:true});
  for(const width of [1440,390,320]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:new URL('artifacts/comprador-externo/perfil-'+width+'.png',root).pathname.replace(/^\/(\w:)/,'$1'),fullPage:true});}
  assert.equal(await page.evaluate(()=>calls.some(c=>c.accion==='procesar')),false);
  assert.deepEqual(errores,[]);
 }finally{await browser.close();}
});
test('otras cuentas ven las tarjetas en el mismo panel sin controles para cambiar la clave',async()=>{
 const browser=await chromium.launch(process.platform==='win32'?{channel:'chrome'}:{});
 try{const page=await browser.newPage();await preparar(page,false);
  assert.equal(await page.locator('[data-externo-toggle]').count(),0);
  assert.equal(await page.locator('#comprador-externo-configurar').count(),0);
  await page.evaluate(()=>{config.configurado=true;config.activo=true;resultados=[{url:'https://www.inmuebles24.com/propiedades/casa-12345678.html',datos:{titulo:'Casa para otra cuenta'}}];document.getElementById('perfil').hidden=false;abrirExterno();});
  await page.locator('.comprador-externo-card').waitFor();
  assert.equal(await page.getByRole('button',{name:'Conectar SerpApi',exact:true}).count(),0);
  assert.equal(await page.evaluate(()=>calls.some(c=>c.accion==='configurar'||c.accion==='procesar')),false);
 }finally{await browser.close();}
});
