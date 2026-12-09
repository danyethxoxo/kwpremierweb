import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const source=fs.readFileSync(new URL('../supabase/functions/comprador-externo/core.ts',import.meta.url),'utf8');
const core=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const migration=fs.readFileSync(new URL('../supabase/migrations/20261209201913_comprador_busqueda_externa_serpapi.sql',import.meta.url),'utf8').split('-- SCHEDULE:')[0];
const ampliacion=fs.readFileSync(new URL('../supabase/migrations/20261209215219_comprador_externo_compartido.sql',import.meta.url),'utf8').split('-- SEED:')[0];
const uid='11111111-1111-4111-8111-111111111111',otro='22222222-2222-4222-8222-222222222222',perfil='33333333-3333-4333-8333-333333333333';

test('consultas usan solo requisitos, no datos personales, y anuncian una fuente fija',()=>{
 const qs=core.consultas({nombre:'PRIVADO',correo:'privado@example.com',telefono:'5550000000',notas:'NO ENVIAR',tipos:['Departamento'],operacion:'venta',estado:'CDMX',municipios:['Benito Juarez'],recamaras_min:2,precio_max:5000000});
 assert.equal(qs.length,2);assert.ok(qs.every(q=>q.startsWith('site:inmuebles24.com/propiedades/')));
 assert.equal(qs.join(' ').includes('PRIVADO'),false);assert.equal(qs.join(' ').includes('privado@example.com'),false);assert.equal(qs.join(' ').includes('NO ENVIAR'),false);
 assert.equal(core.consultas({tipos:['Casa']}).length,0);
});

test('deduplica anuncios y rechaza dominios falsos, indices, redirecciones y contenido ejecutable',()=>{
 const url='https://inmuebles24.com/propiedades/departamento-12345678.html?utm_source=google';
 const rows=core.resultados([{organic_results:[{link:url,title:'<b>Departamento</b>',snippet:'Dos recamaras'},
 {link:url.replace('inmuebles24.com','www.inmuebles24.com'),title:'Duplicado'},
 {link:'https://inmuebles24.com.evil.test/propiedades/casa-12345678.html',title:'Falso'},
 {link:'https://www.inmuebles24.com/departamentos-en-venta.html',title:'Indice'},
 {link:'javascript:alert(1)',title:'No'},
 {link:'https://www.inmuebles24.com:8443/propiedades/casa-12345678.html',title:'Otro puerto'}]}]);
 assert.equal(rows.length,1);assert.equal(rows[0].url,'https://www.inmuebles24.com/propiedades/departamento-12345678.html');
 assert.equal(rows[0].titulo,'Departamento');assert.equal(rows[0].precio,null);assert.equal(rows[0].verificado,false);
});
test('presupuesto estricto: 20000 acepta el limite y rechaza excesos, divisas, operaciones y datos desconocidos',()=>{
 const perfil={precio_max:20000,precio_min:null,moneda:'MXN',operacion:'renta'};
 const base={precio:20000,moneda:'MXN',operacion:'renta'};
 assert.equal(core.cumplePerfil(base,perfil),true);
 assert.equal(core.cumplePerfil({...base,precio:19999},perfil),true);
 for(const precio of [20000.01,25000,200000,null,undefined,NaN,Infinity,0,-1])assert.equal(core.cumplePerfil({...base,precio},perfil),false);
 assert.equal(core.cumplePerfil({...base,moneda:'USD'},perfil),false);
 assert.equal(core.cumplePerfil({...base,moneda:null},perfil),false);
 assert.equal(core.cumplePerfil({...base,operacion:'venta'},perfil),false);
 assert.equal(core.cumplePerfil({...base,operacion:null},perfil),false);
 assert.equal(core.cumplePerfil({...base,precio:15000},{...perfil,precio_min:18000}),false);
 const qs=core.consultas({...perfil,estado:'Ciudad de México',tipos:['Departamento']});
 assert.ok(qs.every(q=>q.includes('20000 MXN')));
});
test('la API vuelve a filtrar la cache con el presupuesto del servidor y conserva el control de propietario',async()=>{
 const codigo=fs.readFileSync(new URL('../supabase/functions/comprador-externo/index.ts',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
 let handler,perfilLeido=false,denegar=false;
 const guardados=[{datos:{precio:20000,moneda:'MXN',operacion:'renta'}},{datos:{precio:25000,moneda:'MXN',operacion:'renta'}},{datos:{precio:null,moneda:'MXN',operacion:'renta'}},{datos:{precio:10000,moneda:'USD',operacion:'renta'}}];
 const admin={rpc:async()=>denegar?{error:{message:'No autorizado'}}:{data:{resultados:guardados,busqueda:{estado:'listo'}}},from:()=>{perfilLeido=true;const q={select:()=>q,eq:()=>q,single:async()=>({data:{precio_max:20000,moneda:'MXN',operacion:'renta'}})};return q;}};
 new Function('createClient','secureServe','buscarGoogle','consultas','resultados','validarCuenta','cumplePerfil','Deno',stripTypeScriptTypes(codigo))(()=>admin,(_opciones,h)=>{handler=h;},core.buscarGoogle,core.consultas,core.resultados,core.validarCuenta,core.cumplePerfil,{env:{get:()=>''}});
 const req=()=>new Request('https://kw.local/comprador-externo',{method:'POST',body:JSON.stringify({accion:'estado',perfil_id:perfil,precio_max:99999999})});
 const r=await handler(req(),{userId:uid});assert.equal(r.status,200);
 const body=await r.json();assert.equal(body.resultados.length,1);assert.equal(body.resultados[0].datos.precio,20000);assert.equal(body.descartados_presupuesto,3);
 denegar=true;perfilLeido=false;
 const rechazado=await handler(req(),{userId:otro});assert.equal(rechazado.status,503);assert.equal(perfilLeido,false);
 assert.equal((await rechazado.json()).resultados,undefined);
});

test('un fallo de proveedor consume como maximo una solicitud, sin reintentos ocultos',async()=>{
 let calls=0;
 await assert.rejects(()=>core.buscarGoogle('test','consulta',async()=>{calls++;return new Response('Error',{status:429});}));
 assert.equal(calls,1);
});
test('conserva miniaturas de Google y rechaza imagenes con dominios falsos o claves',()=>{
 const thumb='https://img10.naventcdn.com/avisos/casa.jpg';
 assert.equal(core.imagenAnuncio(thumb),thumb);
 for(const url of ['javascript:alert(1)','https://naventcdn.com.evil.test/foto.jpg','https://127.0.0.1/a','https://serpapi.com/x?api_key=secreto'])assert.equal(core.imagenAnuncio(url),null);
 const filas=core.resultados([{organic_results:[{link:'https://www.inmuebles24.com/propiedades/casa-12345678.html',title:'Casa',thumbnail:thumb}]}]);
 assert.equal(filas[0].imagen_url,thumb);
});
test('la conexion verifica la cuenta y no devuelve correo ni clave del proveedor',async()=>{
 const validado=await core.validarCuenta('test',async()=>Response.json({account_id:'qa',account_status:'Active',api_key:'no-devolver',account_email:'privado@example.com'}));
 assert.equal(validado,undefined);
 await assert.rejects(()=>core.validarCuenta('test',async()=>Response.json({error:'Invalid API key'})));
});
test('separa datos explicitos del resumen sin inferir precios ni resolver valores ambiguos',()=>{
 const d=core.detallesAnuncio('Casa en venta','Casa · 342m² · 4 recámaras · 2 estacionamientos venta MN 16,800,000 … 3 baños 2 estac.');
 assert.deepEqual(d,{precio:16800000,moneda:'MXN',recamaras:4,banos:3,estacionamientos:2,superficie_m2:342,operacion:'venta'});
 const incompleto=core.detallesAnuncio('Departamento','Cuenta con 141 m2 y 12 m2 de balcón. Tiene 3 recámaras.');
 assert.equal(incompleto.precio,null);assert.equal(incompleto.superficie_m2,141);assert.equal(incompleto.recamaras,3);assert.equal(incompleto.banos,null);
 assert.equal(core.detallesAnuncio('Casa','Cuota: MN 4,500').precio,null);
 assert.equal(core.detallesAnuncio('Casa','Mantenimiento MN 4,500').precio,null);
 assert.equal(core.detallesAnuncio('Casa','Desde MN 4,500,000').precio,null);
 assert.equal(core.detallesAnuncio('Casa','Venta $ 6,500,000').precio,6500000);
 assert.equal(core.detallesAnuncio('Casa','Venta $ 6,500,000').moneda,null);
 assert.equal(core.detallesAnuncio('Casa','Venta US$ 500,000').moneda,'USD');
 assert.equal(core.detallesAnuncio('Casa','2 recámaras o 3 recámaras, 1/2 baño').recamaras,null);
 assert.equal(core.detallesAnuncio('Casa','2 recámaras o 3 recámaras, 1/2 baño').banos,null);
});

test('persistencia: cuota atomica, 24 horas, resultados anteriores, revisiones y aislamiento',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema private;create schema vault;
 grant usage on schema auth,private to authenticated;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function public.mfa_sesion_autorizada() returns boolean language sql stable as $$select coalesce(current_setting('test.mfa',true),'true')<>'false'$$;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
 insert into auth.users values('${uid}','dani.guerrero@kwmexico.mx',now(),null,null),('${otro}','otro@example.com',now(),null,null);
 create table perfiles_comprador(id uuid primary key,asesor_id uuid references auth.users,nombre text,activo boolean default true,estado text,tipos text[],operacion text,precio_max numeric);
 alter table perfiles_comprador enable row level security;grant select on perfiles_comprador to authenticated;
 create policy propio on perfiles_comprador for select to authenticated using(asesor_id=auth.uid());
 create table vault.secrets(id uuid primary key default gen_random_uuid(),name text,decrypted_secret text);
 create view vault.decrypted_secrets as select * from vault.secrets;
 create function vault.create_secret(s text,n text,d text) returns uuid language plpgsql as $$declare x uuid;begin insert into vault.secrets(name,decrypted_secret) values(n,s) returning id into x;return x;end$$;
 create function vault.update_secret(i uuid,s text) returns void language sql as $$update vault.secrets set decrypted_secret=s where id=i$$;`);
 await db.exec(migration);
 await db.exec(ampliacion);
 const rpc=async(action,datos={},user=null,id=null)=>(await db.query(`select comprador_externo_backend($1,$2,$3,$4) as r`,[action,user,id,JSON.stringify(datos)])).rows[0].r;
 await db.query('insert into perfiles_comprador(id,asesor_id,nombre,estado,tipos,operacion,precio_max) values($1,$2,$3,$4,$5,$6,$7)',[perfil,uid,'Privado','CDMX',['Casa'],'venta',5000000]);
 assert.equal(await rpc('tomar'),null);
 await rpc('configurar',{clave:'a'.repeat(64),activo:true},uid);
 const job=await rpc('tomar');assert.equal(job.perfil_id,perfil);assert.equal(job.criterios.nombre,undefined);assert.equal(await rpc('tomar'),null);
 const identidad={trabajo:job.trabajo,revision:job.revision};
 assert.equal((await rpc('credito',identidad,null,perfil)).permitido,true);
 assert.equal((await rpc('credito',identidad,null,perfil)).permitido,true);
 assert.equal((await rpc('credito',identidad,null,perfil)).permitido,false);
 const resultado={url:'https://www.inmuebles24.com/propiedades/casa-12345678.html',titulo:'Casa',orden:0};
 await rpc('terminar',{...identidad,estado:'listo',resultados:[resultado]},null,perfil);
 const estado=await rpc('estado',{},uid,perfil);assert.equal(estado.usadas,2);assert.equal(estado.resultados.length,1);assert.equal(JSON.stringify(estado).includes('a'.repeat(64)),false);
 assert.equal((await rpc('estado',{},otro)).administrador,false);
 await assert.rejects(()=>rpc('configurar',{activo:false},otro),/privilege/);
 await assert.rejects(()=>rpc('estado',{},otro,perfil),/privilege/);
 assert.equal(await rpc('tomar'),null);
 const segundo='44444444-4444-4444-8444-444444444444';
 await db.query('insert into perfiles_comprador(id,asesor_id,nombre,estado,tipos,operacion,precio_max) values($1,$2,$3,$4,$5,$6,$7)',[segundo,otro,'Otro privado','CDMX',['Casa'],'venta',4000000]);
 const jobOtro=await rpc('tomar');assert.equal(jobOtro.perfil_id,segundo);
 const firmaOtro={trabajo:jobOtro.trabajo,revision:jobOtro.revision};
 assert.equal((await rpc('credito',firmaOtro,null,segundo)).permitido,true);
 await rpc('terminar',{...firmaOtro,estado:'listo',resultados:[resultado]},null,segundo);
 assert.equal((await rpc('estado',{},otro,segundo)).resultados.length,1);
 assert.equal((await rpc('estado',{},uid,perfil)).usadas,3);
 await db.exec(`update perfiles_comprador set precio_max=6000000 where id='${perfil}'`);
 assert.equal(await rpc('tomar'),null);assert.equal((await rpc('terminar',{...identidad,estado:'listo',resultados:[]},null,perfil)).obsoleto,true);
 await db.exec(`update comprador_externo_estados set proxima_revision=now()-interval '1 second' where perfil_id='${perfil}'`);
 const siguiente=await rpc('tomar');await rpc('terminar',{trabajo:siguiente.trabajo,revision:siguiente.revision,estado:'error'},null,perfil);
 assert.equal((await rpc('estado',{},uid,perfil)).resultados.length,1);
 await db.exec(`update private.comprador_externo_consumo set consultas=240;update comprador_externo_estados set proxima_revision=now()-interval '1 second'`);
 assert.equal(await rpc('tomar'),null);
 await db.exec(`set role authenticated;select set_config('test.uid','${uid}',false)`);
 assert.equal((await db.query('select * from comprador_externo_resultados')).rows.length,1);
 await assert.rejects(()=>db.query(`select comprador_externo_backend('estado','${uid}')`),/permission denied/);
 await assert.rejects(()=>db.query(`select * from private.comprador_externo_config`),/permission denied/);
 await db.exec(`select set_config('test.uid','${otro}',false)`);
 assert.equal((await db.query('select * from comprador_externo_resultados')).rows.length,1);
 assert.equal((await db.query('select * from comprador_externo_resultados')).rows[0].perfil_id,segundo);
 await db.exec(`select set_config('test.uid','${uid}',false);select set_config('test.mfa','false',false)`);
 assert.equal((await db.query('select * from comprador_externo_resultados')).rows.length,0);
 }finally{await db.close();}
});
