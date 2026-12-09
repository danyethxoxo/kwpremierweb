import http from 'node:http';
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const root=process.cwd();
const server=http.createServer((req,res)=>{const file=resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root)||!existsSync(file)){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'})[extname(file)]||'application/octet-stream');res.end(readFileSync(file));});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base=process.env.KWP_QA_ORIGIN || `http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
mkdirSync('outputs/comprador',{recursive:true});
const fixture={id:'11111111-1111-4111-8111-111111111111',nombre:'Cliente prueba',telefono:'5555555555',correo:'',operacion:'venta',moneda:'MXN',tipos:['Casa'],precio_max:7000000,estado:'Ciudad de México',municipio:'Benito Juárez',colonias:'',municipios:['Benito Juárez','Coyoacán'],colonias_seleccionadas:[{estado:'Ciudad de México',municipio:'Benito Juárez',colonia:'Del Valle Centro'},{estado:'Ciudad de México',municipio:'Coyoacán',colonia:'Del Carmen'}],umbral_match:80,activo:true,avisos_correo:true};
const mock=`
document.documentElement.classList.add('kw-auth-ok');
window.qaPerfil=${JSON.stringify(fixture)};
window.qaPerfil.notas='Roof garden, Alberca, Terraza, Jardín, Vigilancia, Patio, Estudio';
if(new URLSearchParams(location.search).has('referencia'))Object.assign(window.qaPerfil,{nombre:'Diana Omana',correo:'diana.omana@example.com',precio_min:7000000,precio_max:9000000,municipios:['Coyoacán','Iztacalco','Benito Juárez','Miguel Hidalgo'],colonias_seleccionadas:[],recamaras_min:3,banos_min:2,notas:'Roof garden'});
window.qaPendiente=new URLSearchParams(location.search).has('pendiente');
window.kwSupabase={
 channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){},
 functions:{invoke:async(name,{body}={})=>({data:name==='comprador-externo'?{configurado:true,activo:true,administrador:false,cuota:240,usadas:2,...(body?.perfil_id?{busqueda:{estado:'listo',calculado_at:'2026-12-09T18:00:00Z'},resultados:[{url:'https://www.inmuebles24.com/propiedades/casa-12345678.html',datos:{titulo:'Casa encontrada en Google',resumen:'Tres recamaras. Datos por confirmar.'}}]}:{})}:{ok:true}})},
 auth:{getUser:async()=>({data:{user:{id:'qa'}}}),getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
 rpc(name,args){
  if(name==='propiedades_inventario_catalogo')return Promise.resolve({data:[{estado:'Ciudad de México',municipio:'Benito Juárez',colonia:'Del Valle Centro'},{estado:'Ciudad de México',municipio:'Coyoacán',colonia:'Del Carmen'},{estado:'Ciudad de México',municipio:'Cuauhtémoc',colonia:'Roma Norte'}]});
  const data=name==='comprador_matches_pagina'?Array.from({length:Math.max(0,Math.min(4,(args.p_nivel===80?12:1)-args.p_offset))},(_,i)=>({porcentaje:args.p_nivel===80?100:79,criterios:[],propiedad:{distancia_km:args.p_nivel===-4?0.6:null,id:'propiedad-'+(args.p_offset+i),titulo:'Casa de prueba '+(args.p_offset+i),estatus:'publicada',tipo:'Casa',operacion:'venta',precio:6500000,moneda:'MXN',colonia:'Del Valle Centro',municipio:'Benito Juárez',estado:'Ciudad de México',recamaras:3,banos:2,imagenes:[]}})):[];
  return {abortSignal:async()=>({data})};
 },
 from(table){let payload;const data=()=>table==='profiles'?{role:'master',nombre:'QA',sitio_web:''}:table==='perfiles_comprador'?[window.qaPerfil]:table==='comprador_estados'?[{perfil_id:window.qaPerfil.id,total:16,niveles:{'-4':1,80:12,'-1':1,'-2':1,'-3':new URLSearchParams(location.search).has('vacio')?0:1},pendiente:window.qaPendiente,calculado_at:window.qaPendiente?null:'2026-10-14',motivo:'perfil'}]:[];
 const q=new Proxy({}, {get(t,k){if(k==='then')return(ok,bad)=>Promise.resolve({data:payload?{...window.qaPerfil,...payload}:data(),error:null}).then(ok,bad);if(k==='insert'||k==='update')return p=>{payload=p;window.qaRegistrar(p);return q};if(k==='single')return async()=>({data:table==='profiles'?data():payload?{...window.qaPerfil,...payload}:window.qaPerfil,error:null});return()=>q}});return q;}
};`;
const results=[];
try {
 for(const width of [1920,1440,390]) {
  const context=await browser.newContext({viewport:{width,height:1000}});
  const guardados=[];await context.exposeFunction('qaRegistrar',p=>guardados.push(p));
  await context.route('https://**/*',r=>new URL(r.request().url()).origin===new URL(base).origin ? r.continue() : r.abort());
  await context.route('**/auth-guard.js*',r=>r.fulfill({contentType:'application/javascript',body:mock}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.message);});page.setDefaultTimeout(12000);
  await page.goto(base+'/hub/cliente-formulario.html',{waitUntil:'load'});
  await page.waitForFunction(()=>document.querySelector('select[name=estado]').options.length>1);
  await page.fill('[name=nombre]','Nuevo comprador');await page.fill('[name=telefono]','5555555555');await page.fill('[name=precio_max]','7000000');await page.check('[name=tipos][value=Casa]');
  // Usar los controles visibles, incluida su búsqueda, para agregar y quitar zonas.
  async function elegir(campo,texto) {
   const caja=page.locator('select[name='+campo+']').locator('..');
   await caja.locator('.catalogo-buscar').click();
   await caja.locator('.kw-select-opcion:visible').filter({hasText:texto}).first().click();
  }
  await elegir('estado','Ciudad de México');
  await elegir('municipio','Benito Juárez');await elegir('municipio','Coyoacán');
  await elegir('colonias','Del Valle Centro');await elegir('colonias','Del Carmen');
  assert.equal(await page.locator('#zonas-municipio .etiqueta').count(),2);
  assert.equal(await page.locator('#zonas-colonias .etiqueta').count(),2);
  await page.screenshot({path:`outputs/comprador/formulario-${width}.png`,fullPage:true});
  await page.click('#guardar');await page.waitForURL('**/hub/perfil-comprador.html');
  assert.deepEqual(guardados[0].municipios,['Benito Juárez','Coyoacán']);
  assert.equal(guardados[0].colonias_seleccionadas.length,2);
  assert.equal(guardados[0].umbral_match,80);
  for(const campo of ['recamaras_min','banos_min','estacionamientos_min','superficie_min']) assert.equal(guardados[0][campo],null);
  await page.locator('.btn-coincidencias').click();await page.locator('.match-prop').first().waitFor();
  await page.waitForFunction(()=>document.querySelector('.match-niveles button')?.textContent.includes('KW e Inmuebles24'));
  assert.equal(await page.locator('[data-externo-toggle]').count(),0);
  await page.waitForFunction(()=>!document.querySelector('.comprador-coincidencias').dataset.despliegue);
  await page.locator('.btn-coincidencias').click();assert.equal(await page.locator('.comprador-coincidencias').getAttribute('data-despliegue'),'cerrando');
  await page.waitForFunction(()=>document.querySelector('.comprador-coincidencias').hidden);
  await page.locator('.btn-coincidencias').click();assert.equal(await page.locator('.comprador-coincidencias').getAttribute('data-despliegue'),'abriendo');
  await page.waitForFunction(()=>!document.querySelector('.comprador-coincidencias').dataset.despliegue);
  await page.mouse.move(0,0);await page.waitForTimeout(200);const borde=await page.locator('.match-prop').first().evaluate(el=>getComputedStyle(el).borderColor);
  await page.locator('.match-prop').first().hover();await page.waitForTimeout(200);assert.notEqual(await page.locator('.match-prop').first().evaluate(el=>getComputedStyle(el).borderColor),borde);
  await page.mouse.move(0,0);await page.waitForTimeout(200);assert.equal(await page.locator('.match-prop').first().evaluate(el=>getComputedStyle(el).borderColor),borde);
  const capacidad=await page.locator('.matches-grid').evaluate(el=>Number(el.style.getPropertyValue('--match-columnas')));
  assert.equal(await page.locator('.match-prop').count(),capacidad);
  if(width===1920)assert(capacidad>4);
  const hueco=await page.locator('.matches-grid').evaluate(el=>el.getBoundingClientRect().right-el.lastElementChild.getBoundingClientRect().right);
  assert(Math.abs(hueco)<2,'las tarjetas llenan el ancho');
  while(await page.getByRole('button',{name:'Más propiedades',exact:true}).isEnabled()){
   await page.getByRole('button',{name:'Más propiedades',exact:true}).click();
   await page.waitForFunction(()=>document.querySelector('.matches-grid').getAttribute('aria-busy')==='false');
  }
  assert.equal(await page.locator('.matches-grid .match-externo').count(),1);
  assert.equal(await page.locator('.match-externo .match-score').count(),0);
  assert.equal(await page.locator('.match-origen-i24 img').getAttribute('alt'),'Inmuebles24');
  await page.waitForFunction(()=>document.querySelector('.match-origen-i24 img')?.naturalWidth>0);
  const logoBox=await page.locator('.match-origen-i24').boundingBox(),photoBox=await page.locator('.match-externo .match-foto').boundingBox();
  assert(Math.abs(photoBox.x+photoBox.width-logoBox.x-logoBox.width-10)<2);
  assert(Math.abs(photoBox.y+photoBox.height-logoBox.y-logoBox.height-10)<2);
  await page.screenshot({path:`outputs/comprador/i24-${width}.png`,fullPage:true});
  while(await page.getByRole('button',{name:'Propiedades anteriores',exact:true}).isEnabled()){
   await page.getByRole('button',{name:'Propiedades anteriores',exact:true}).click();
   await page.waitForFunction(()=>document.querySelector('.matches-grid').getAttribute('aria-busy')==='false');
  }
  const alineados=await page.evaluate(()=>Math.abs(document.querySelector('.match-niveles button').getBoundingClientRect().left-document.querySelector('.match-prop').getBoundingClientRect().left)<2);
  assert(alineados,'filtros alineados con las propiedades');
  assert(await page.locator('.btn-coincidencias').evaluate(el=>el.querySelector('.cliente-alternativas-cantidad').getBoundingClientRect().top>el.querySelector('.cliente-compatibles-cantidad').getBoundingClientRect().top),'alternativas en segunda linea');
  for(const boton of await page.locator('.match-carrusel > button').all()) {
   const b=await boton.boundingBox(),svg=await boton.locator('svg').boundingBox();
   assert(Math.abs(b.x+b.width/2-svg.x-svg.width/2)<1);assert(Math.abs(b.y+b.height/2-svg.y-svg.height/2)<1);
   assert(b.x>=0&&b.x+b.width<=width);
  }
  await page.screenshot({path:`outputs/comprador/tarjetas-${width}.png`,fullPage:true});
  await page.locator('.match-prop').first().getByRole('button',{name:'Ver compatibilidad',exact:true}).click();
  assert.equal(await page.locator('.match-prop').first().getByRole('meter',{name:'Compatibilidad'}).getAttribute('aria-valuenow'),'100');
  assert(await page.locator('.match-prop').first().locator('.criterio-icono').count()>=4);
  const criterios=page.locator('.match-prop').first().locator('.match-criterios');
  assert(await criterios.evaluate(el=>el.scrollHeight>el.clientHeight),'desglose con contenido desplazable');
  await criterios.hover();await page.mouse.wheel(0,250);await page.waitForTimeout(250);
  assert(await criterios.evaluate(el=>el.scrollTop>0),'la rueda desplaza el desglose');
  await page.screenshot({path:`outputs/comprador/desglose-${width}.png`,fullPage:true});
  await page.locator('.match-prop').first().getByRole('button',{name:'Ver propiedad',exact:true}).click();
  await page.getByRole('button',{name:'Más propiedades',exact:true}).click();
  await page.waitForFunction(n=>document.querySelector('.match-paginacion p').textContent.startsWith((n+1)+' a '),capacidad);
  assert.match(await page.locator('.match-titulo').first().innerText(),new RegExp(' '+capacidad+'$'));
  await page.getByRole('button',{name:'Propiedades anteriores',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.match-paginacion p').textContent.startsWith('1 a '));
  assert.match(await page.locator('.match-niveles button').nth(1).innerText(),/Misma zona y presupuesto/);
  assert.match(await page.locator('.match-niveles button').nth(3).innerText(),/Zonas cercanas/);
  assert.match(await page.locator('.match-niveles button').nth(4).innerText(),/Similares en otras zonas/);
  assert.match(await page.locator('.match-score').first().innerText(),/100% compatible/);
  await page.getByRole('button',{name:'Similares en otras zonas'}).click();await page.locator('.match-prop').first().waitFor();
  assert.equal(await page.locator('.match-score').innerText(),'Alternativa');
  await page.getByRole('button',{name:/Zonas cercanas/}).click();await page.locator('.match-prop').waitFor();
  assert.match(await page.locator('.match-body').innerText(),/0.6 km/);
  assert.equal(await page.locator('.catalogo-estado').count(),0);
  assert.equal(await page.locator('#notif-bell-slot').count(),1);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow horizontal');
  await page.screenshot({path:`outputs/comprador/coincidencias-${width}.png`,fullPage:true});
  await page.goto(base+'/hub/cliente-formulario.html?id='+fixture.id);await page.waitForFunction(()=>document.querySelector('#guardar').textContent==='Guardar cambios');
  assert.equal(await page.locator('#zonas-municipio .etiqueta').count(),2);
  assert.equal(await page.locator('#zonas-colonias .etiqueta').count(),2);
  await page.getByRole('button',{name:'Quitar Coyoacán',exact:true}).click();
  assert.equal(await page.locator('#zonas-colonias .etiqueta').count(),1);
  await page.goto(base+'/hub/perfil-comprador.html?referencia=1');await page.locator('.cliente h3').waitFor();
  assert.equal(await page.locator('.cliente h3').textContent(),'Diana Omana');
  assert.match(await page.locator('.cliente-etiquetas').textContent(),/7,000,000.*9,000,000/);
  assert.match(await page.locator('.cliente-ubicacion').textContent(),/Coyoacán, Iztacalco, Benito Juárez, Miguel Hidalgo/);
  assert.match(await page.locator('.cliente-requisitos').textContent(),/3 recámaras.*2 baños.*Roof garden/);
  assert(await page.locator('.cliente-info').evaluate(el=>el.scrollWidth<=el.clientWidth),'resumen sin scroll');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'tarjeta sin desbordes');
  if(width>700)assert(await page.locator('.cliente-identidad').evaluate(el=>el.getBoundingClientRect().right<el.parentElement.querySelector('.cliente-resumen').getBoundingClientRect().left));
  await page.locator('.cliente-menu summary').click();assert(await page.getByRole('button',{name:'Editar',exact:true}).isVisible());await page.locator('.cliente-menu summary').click();
  await page.screenshot({path:`outputs/comprador/resumen-${width}.png`,fullPage:true});
  await page.goto(base+'/hub/perfil-comprador.html?vacio=1');await page.locator('.btn-coincidencias').click();await page.waitForFunction(()=>!document.querySelector('.comprador-coincidencias').dataset.despliegue);
  await page.getByRole('button',{name:/Misma zona, hasta 10% más/}).click();await page.getByText('No hay alternativas en este grupo.',{exact:true}).waitFor();
  assert(await page.locator('.matches-grid > .kw-vacio').evaluate(el=>{const s=getComputedStyle(el);return s.borderTopWidth==='0px'&&s.textAlign==='center';}));
  await page.screenshot({path:`outputs/comprador/vacio-${width}.png`,fullPage:true});
  await page.evaluate(()=>{const b=document.querySelector('.btn-coincidencias');b.click();b.click();b.click();});await page.waitForFunction(()=>document.querySelector('.comprador-coincidencias').hidden);
  await page.emulateMedia({reducedMotion:'reduce'});await page.locator('.btn-coincidencias').click();assert.equal(await page.locator('.comprador-coincidencias').getAttribute('data-despliegue'),null);await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(base+'/hub/perfil-comprador.html?perfil='+fixture.id);
  await page.waitForFunction(()=>document.querySelector('.btn-coincidencias')?.getAttribute('aria-expanded')==='true');
  await page.locator('.match-giro').first().waitFor();
  await page.goto(base+'/hub/perfil-comprador.html?pendiente=1');
  await page.locator('.btn-coincidencias .kw-loader').waitFor();
  assert.equal(await page.locator('.kw-loader').count(),1);
  assert.equal(await page.locator('.btn-coincidencias').isEnabled(),true);
  await page.locator('.btn-coincidencias').click();
  await page.locator('.comprador-coincidencias .comprador-externo-card').waitFor();
  assert.equal(await page.locator('.catalogo-estado').count(),0);
  assert.deepEqual(errors,[]);results.push({width,ok:true});await context.close();
 }
 writeFileSync('outputs/comprador/qa.json',JSON.stringify(results,null,2));console.log(results);
} finally {await browser.close();server.close();}

