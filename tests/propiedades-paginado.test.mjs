import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import vm from 'node:vm';
test('pagina de propiedades conserva filtros, total, orden y separacion entre paginas',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
   create function auth.uid() returns uuid language sql stable as $$select '11111111-1111-4111-8111-111111111111'::uuid$$;
   create function is_staff_or_above() returns boolean language sql stable as $$select false$$;
   create function propiedad_tipos_filtro(text,text) returns text[] language sql immutable as $$select array[$1]$$;
   create table propiedades(id uuid primary key,fuente text,fuente_id text,titulo text,descripcion text,operacion text,estatus text,tipo text,precio numeric,moneda text,
    recamaras int,banos numeric,estacionamientos int,m2_construccion numeric,m2_terreno numeric,calle text,colonia text,municipio text,estado text,cp text,pais text,
    imagenes jsonb,miniatura_url text,caracteristicas jsonb,asesor_id uuid,asesor_nombre text,market_center text,created_at timestamptz default now()-interval '2 days',updated_at timestamptz,enlace_kw text,asesor_kw_id text,lat numeric,lng numeric);
   alter table propiedades enable row level security;
   create policy select_publicadas on propiedades for select to authenticated using(true);
   create policy inventario on propiedades for select to authenticated using(position('propiedades_inventario' in current_setting('request.path',true))>0);
   grant usage on schema auth,public to authenticated;
   grant select on propiedades to authenticated;
   create view propiedades_inventario with(security_invoker=true) as select p.* from propiedades p;
   grant select on propiedades_inventario to authenticated;
   insert into propiedades(id,fuente,titulo,operacion,estatus,tipo,precio,estado,municipio,imagenes,updated_at)
    select gen_random_uuid(),'kwmexico','Casa '||n,'venta',case when n<=45 then 'publicada' else 'suspendida' end,'Casa',n*1000,
     case when n%2=0 then 'Jalisco' else 'CDMX' end,'Municipio','[]',now()-n*interval '1 minute' from generate_series(1,50) n;`);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261003205838_propiedades_permisos_por_consulta.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../supabase/migrations/20261003212106_propiedades_filtros_vacios.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../supabase/migrations/20261005050009_propiedades_filtros_multiples.sql',import.meta.url),'utf8'));
  const mapaSql=readFileSync(new URL('../supabase/migrations/20261013220814_propiedades_mapa.sql',import.meta.url),'utf8');
  await db.exec(mapaSql);
  await db.exec(mapaSql);
  const poligonoSql=readFileSync(new URL('../supabase/migrations/20261013224502_propiedades_poligono.sql',import.meta.url),'utf8');
  await db.exec(poligonoSql);await db.exec(poligonoSql);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261013235443_propiedades_mapa_operacion.sql',import.meta.url),'utf8'));
  const operacionSql=readFileSync(new URL('../supabase/migrations/20261014155225_propiedades_operacion_por_texto.sql',import.meta.url),'utf8');
  await db.exec(operacionSql);await db.exec(operacionSql);
  const preciosSql=readFileSync(new URL('../supabase/migrations/20261020190403_precios_pines_mapa.sql',import.meta.url),'utf8');
  await db.exec(preciosSql);await db.exec(preciosSql);
  const antiguedadSql=readFileSync(new URL('../supabase/migrations/20261101000000_propiedades_antiguedad_tarjetas.sql',import.meta.url),'utf8');
  await db.exec(antiguedadSql);await db.exec(antiguedadSql);
  await db.exec("update propiedades set lat=19+replace(titulo,'Casa ','')::numeric*.001,lng=-99;update propiedades set lat=null where titulo='Casa 45';update propiedades set lng=-190 where titulo='Casa 44'");
  await db.exec("set request.path='/rpc/propiedades_inventario_pagina';set role authenticated");
  const page=async(filters={},n=1)=>(await db.query('select propiedades_inventario_pagina($1,$2) r',[JSON.stringify(filters),n])).rows[0].r;
  const first=await page({estatus:'publicada'}),second=await page({estatus:'publicada'},2),last=await page({estatus:'publicada'},3);
  const vacios=await page({estatus:'publicada',minimo:0,maximo:0,recamaras:0,recamarasMax:0,banos:0,estacionamientos:0,m2Min:0,m2Max:0});
  assert.equal(vacios.total,45);assert.equal(vacios.data.length,20);
  assert.equal(first.total,45);assert.equal(first.data.length,20);assert.equal(last.data.length,5);
  assert.ok(first.data.every(p=>p.created_at && new Date(p.created_at)<new Date(p.updated_at)),'la fecha de alta no se sustituye por la ultima actualizacion');
  assert.equal(new Set(first.data.concat(second.data).map(p=>p.id)).size,40);
  const filtered=await page({estatus:'publicada',estado:'CDMX',minimo:10000,maximo:19000,tipo:'Casa',orden:'precio-desc'});
  assert.equal(filtered.total,5);assert.equal(Number(filtered.data[0].precio),19000);
  assert(filtered.data.every(p=>p.estado==='CDMX' && p.estatus==='publicada'));
  assert.equal((await page({estatus:'inactiva'})).total,5);
  assert.equal((await page({texto:'Casa 45'})).total,1);
  assert.equal((await page({estatus:'publicada',estado:['CDMX','Jalisco'],tipo:['Casa','Departamento']})).total,45);
  assert.equal((await page({estatus:'publicada',estado:['CDMX'],municipio:['Municipio','Otro']})).total,23);
  assert.equal((await page({estatus:'publicada',estado:[]})).total,45);
  const mapa=async(filters={})=>(await db.query('select propiedades_inventario_mapa($1) r',[JSON.stringify(filters)])).rows[0].r;
  const todos=await mapa({estatus:'publicada'});
  assert.equal(todos.total,45);assert.equal(todos.ubicadas,43);assert.equal(todos.puntos.length,43);
  assert(todos.puntos.every(p=>p.length===6&&p[3]==='venta'&&Number(p[4])>0),'indice compacto con precio y moneda, sin fotos ni datos de contacto');
  await db.exec("reset role;update propiedades set operacion='renta' where titulo='Casa 1';set role authenticated");
  const rentas=await mapa({operacion:['renta']});
  assert.equal(rentas.puntos.length,1);assert.equal(rentas.puntos[0][3],'renta');
  const zona={estatus:'publicada',zona:[19,-100,19.010,-98]};
  assert.equal((await page(zona)).total,10);assert.equal((await mapa(zona)).puntos.length,10);
  for(const filtros of [{texto:'Casa 45'},{estado:['CDMX']},{minimo:10000,maximo:19000},{estatus:'inactiva'},{operacion:['renta']},{tipo:['Casa'],estado:['Jalisco']}]) {
    assert.equal((await page(filtros)).total,(await mapa(filtros)).total,'filtros compartidos con el mapa');
  }
  await db.exec("reset role;update propiedades set estado='Michoacán de Ocampo' where titulo='Casa 1';update propiedades set lat=19.8,lng=-98.2 where titulo='Casa 2';set role authenticated");
  assert.equal((await page({texto:'michoacan'})).total,1,'busqueda sin acentos');
  const trazo={estatus:'publicada',zona:[19,-100,20,-98],poligono:[[-100,19],[-98,19],[-100,20]]};
  assert.equal((await page(trazo)).total,42,'el triangulo excluye puntos dentro de su rectangulo pero fuera del dibujo');
  assert.equal((await mapa(trazo)).total,42);
  await db.exec(`reset role;
   update propiedades set operacion=null,titulo='VENTA DE CASA',descripcion='Ideal para generar ingresos por renta' where titulo='Casa 3';
   update propiedades set operacion=null,titulo='Propiedad sin titulo comercial',descripcion='Departamento en alquiler mensual' where titulo='Casa 4';
   update propiedades set operacion=null,titulo='Casa en venta o renta' where titulo='Casa 5';
   update propiedades set operacion=null,titulo='Casa por confirmar',descripcion='Excelente rentabilidad cerca de restaurantes' where titulo='Casa 6';
   set role authenticated;`);
  const ventasTexto=await page({texto:'VENTA DE CASA',operacion:['venta']});
  assert.equal(ventasTexto.total,1);assert.equal(ventasTexto.data[0].operacion,'venta');
  assert.equal((await mapa({texto:'VENTA DE CASA',operacion:['venta']})).puntos[0][3],'venta');
  const rentaTexto=await page({texto:'Propiedad sin titulo comercial',operacion:['renta']});
  assert.equal(rentaTexto.total,1);assert.equal(rentaTexto.data[0].operacion,'renta');
  assert.equal((await mapa({texto:'Propiedad sin titulo comercial',operacion:['renta']})).puntos[0][3],'renta');
  for(const op of ['venta','renta']){
   const conjunta=await page({texto:'Casa en venta o renta',operacion:[op]});
   assert.equal(conjunta.total,1);assert.deepEqual(conjunta.data[0].operaciones_filtro,['venta','renta']);
   assert.equal((await mapa({texto:'Casa en venta o renta',operacion:[op]})).puntos[0][3],'mixto');
  }
  assert.equal((await page({texto:'Casa por confirmar'})).data[0].operacion,null);
  assert.equal((await mapa({texto:'Casa por confirmar'})).puntos[0][3],null);
  for(const op of ['venta','renta']){
   assert.equal((await page({texto:'Casa por confirmar',operacion:[op]})).total,1);
   assert.equal((await mapa({texto:'Casa por confirmar',operacion:[op]})).puntos[0][3],null);
  }
  for(const invalido of [[],[[1,2],[2,3]],[[0,0],[1,1],[2,2]],[[0,0],[181,2],[3,2]],'texto',Array.from({length:201},()=>[0,0])]){
    await assert.rejects(db.query('select propiedad_poligono($1)',[JSON.stringify(invalido)]));
  }
  await db.exec('reset role;create policy restriccion_mfa on propiedades as restrictive for select to authenticated using(false);set role authenticated');
  assert.equal((await mapa({})).total,0,'el mapa respeta las restricciones RLS');
  assert.equal((await page({})).total,0);
  await db.exec('reset role;drop policy restriccion_mfa on propiedades;set role authenticated');
  await db.exec('reset role;set role anon');
  await assert.rejects(page({estatus:'publicada'}));
  await assert.rejects(mapa({}));
 }finally{await db.close();}
});
test('carga de propiedades reintenta fallos transitorios y traduce el total del RPC',async()=>{
 const html=readFileSync(new URL('../propiedades.html',import.meta.url),'utf8');
 const source=html.slice(html.indexOf('  var controladorCargaServidor'),html.indexOf('  function opcionesCatalogoActualizadas'));
 let calls=0;const sb={rpc:()=>({abortSignal:async()=>++calls===1?{status:503,error:{code:'57014'}}:{data:{data:[{id:'propiedad'}],total:7401}}})};
 const scope=vm.createContext({sb,solicitudPaginaServidor:1,AbortController,setTimeout,clearTimeout});vm.runInContext(source,scope);
 const r=await scope.consultaPaginaServidor(1,{estatus:'publicada'});assert.equal(calls,2);assert.equal(r.count,7401);assert.equal(r.data[0].id,'propiedad');
});

test('formulario sin números envía filtros nulos al servidor',()=>{
 const html=readFileSync(new URL('../propiedades.html',import.meta.url),'utf8');
 const source=html.slice(html.indexOf('  var seleccionesMultiples ='),html.indexOf('  function filtrosServidorActuales()'));
 const scope=vm.createContext({window:{},alcancePropiedades:'todas',val:()=>'',num:()=>0,ubicacionColonia:()=>null});vm.runInContext(source,scope);
 const filtros=scope.leerFiltrosServidor();
 for(const campo of ['minimo','maximo','recamaras','recamarasMax','banos','estacionamientos','m2Min','m2Max']) assert.equal(filtros[campo],null);
 scope.seleccionesMultiples['f-asesor']=[{valor:'Asesor A'},{valor:'Asesor B'}];
 assert.deepEqual(Array.from(scope.leerFiltrosServidor().asesor),['Asesor A','Asesor B']);
});
