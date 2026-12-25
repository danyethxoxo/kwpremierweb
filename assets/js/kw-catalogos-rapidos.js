(function(global){
 'use strict';
 function crear(consultar, normalizar, ahora){
  var cache=new Map(), pendientes=new Map(), ttl=300000;
  ahora=ahora||Date.now;
  function contexto(p){
   var campo=p.p_campo;
   // Each catalog only depends on the filters used by its server query.
   return {p_campo:campo,
    p_mc:campo==='asesor_nombre'?(p.p_mc||null):null,
    p_estado:['municipio','colonia'].includes(campo)?(p.p_estado||null):null,
    p_municipio:['estado','colonia'].includes(campo)?(p.p_municipio||null):null};
  }
  return async function(parametros){
   var p=contexto(parametros),key=JSON.stringify(p),guardado=cache.get(key);
   if(guardado&&ahora()-guardado.fecha<ttl)return {data:guardado.data,error:null};
   if(p.p_campo==='colonia'){
    for(var entry of cache.values()){
     var base=entry.parametros;
     if(ahora()-entry.fecha>=ttl||base.p_campo!=='colonia'||base.p_mc!==p.p_mc)continue;
     if(base.p_estado&&normalizar(base.p_estado)!==normalizar(p.p_estado||''))continue;
     if(base.p_municipio&&normalizar(base.p_municipio)!==normalizar(p.p_municipio||''))continue;
     var data=entry.data.filter(function(row){return (!p.p_estado||normalizar(row.estado||'')===normalizar(p.p_estado))&&(!p.p_municipio||normalizar(row.municipio||'')===normalizar(p.p_municipio));});
     if(data.length)return {data:data,error:null};
    }
   }
   if(pendientes.has(key))return pendientes.get(key);
   var promesa=Promise.resolve().then(function(){return consultar(p);}).then(function(r){
    if(!r.error&&Array.isArray(r.data))cache.set(key,{data:r.data,fecha:ahora(),parametros:p});
    return r;
   }).finally(function(){pendientes.delete(key);});
   pendientes.set(key,promesa);return promesa;
  };
 }
 global.kwCatalogosRapidos={crear:crear};
})(window);
