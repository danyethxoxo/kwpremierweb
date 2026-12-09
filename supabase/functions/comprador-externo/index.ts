import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.117.0';
import {secureServe} from '../_shared/security.ts';
import {buscarGoogle,consultas,resultados,validarCuenta,cumplePerfil} from './core.ts';

const webhook=Deno.env.get('WEBHOOK_SECRET');
secureServe({name:'comprador-externo',auth:req=>req.headers.has('x-webhook-secret')?'service':'user',maxBytes:4096,userLimit:30},async(req,context)=>{
 if(req.method!=='POST')return Response.json({error:'Metodo no permitido'},{status:405});
 const servicio=req.headers.has('x-webhook-secret');
 if(servicio&&(!webhook||req.headers.get('x-webhook-secret')!==webhook))return Response.json({error:'No autorizado'},{status:401});
 const body=await req.json().catch(()=>({}));
 const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SERVICE_ROLE_KEY')||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
 async function rpc(accion:string,usuario:string|null=null,perfil:string|null=null,datos:Record<string,unknown>={}){
  const r=await admin.rpc('comprador_externo_backend',{p_accion:accion,p_usuario:usuario,p_perfil:perfil,p_datos:datos});
  if(r.error)throw new Error('No se pudo completar la operacion');return r.data;
 }
 try{
  if(!servicio){
   if(body.accion==='estado'){
    if(body.perfil_id&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.perfil_id))return Response.json({error:'Perfil invalido'},{status:400});
    const estado=await rpc('estado',context.userId!,body.perfil_id||null);
    if(body.perfil_id){
     const perfil=await admin.from('perfiles_comprador').select('precio_min,precio_max,moneda,operacion').eq('id',body.perfil_id).eq('asesor_id',context.userId!).single();
     if(perfil.error||!perfil.data)throw new Error('Perfil no disponible');
     const guardados=Array.isArray(estado.resultados)?estado.resultados:[];
     estado.resultados=guardados.filter((r:{datos:Record<string,unknown>})=>cumplePerfil(r.datos||{},perfil.data));
     estado.descartados_presupuesto=guardados.length-estado.resultados.length;
    }
    return Response.json(estado);
   }
   if(body.accion==='configurar'){
    const estado=await rpc('estado',context.userId!);
    if(!estado.administrador)return Response.json({error:'Solo el administrador puede configurar la conexion'},{status:403});
    if(body.clave&&!/^[a-f0-9]{64}$/i.test(body.clave))return Response.json({error:'Revisa la clave de SerpApi'},{status:400});
    if(body.clave){try{await validarCuenta(body.clave);}catch{return Response.json({error:'No se pudo verificar la clave en SerpApi. Revisa tu cuenta e intenta de nuevo.'},{status:502});}}
    return Response.json(await rpc('configurar',context.userId!,null,{clave:body.clave||'',activo:body.activo===true}));
   }
   return Response.json({error:'Accion invalida'},{status:400});
  }
  if(body.accion!=='procesar')return Response.json({error:'Accion invalida'},{status:400});
  // Un perfil por ejecucion: limite de duracion y equidad entre perfiles.
  const job=await rpc('tomar');if(!job)return Response.json({ok:true,procesados:0});
  const identidad={trabajo:job.trabajo,revision:job.revision};
  try{
   const queries=consultas(job.criterios);if(!queries.length)throw new Error('Requisitos insuficientes');
   const respuestas:unknown[]=[];
   for(const q of queries){
    const permiso=await rpc('credito',null,job.perfil_id,identidad);
    if(permiso.obsoleto)return Response.json({ok:true,procesados:0});
    if(!permiso.permitido){await rpc('terminar',null,job.perfil_id,{...identidad,estado:'limite'});return Response.json({ok:true,procesados:0,limite:true});}
    respuestas.push(await buscarGoogle(permiso.clave,q));
   }
   const fin=await rpc('terminar',null,job.perfil_id,{...identidad,estado:'listo',resultados:resultados(respuestas).filter(d=>cumplePerfil(d,job.criterios))});
   return Response.json({ok:true,procesados:fin.obsoleto?0:1});
  }catch{
   await rpc('terminar',null,job.perfil_id,{...identidad,estado:'error'});
   return Response.json({ok:false,error:'No se pudo completar la busqueda; se conservan los resultados anteriores'},{status:502});
  }
 }catch{return Response.json({error:'No se pudo completar la operacion'},{status:503});}
});
