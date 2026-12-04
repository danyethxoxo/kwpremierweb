(function(global){
 'use strict';
 function crear(consultar, normalizar, ahora){
  var cache=new Map(), pendientes=new Map(), ttl=120000;
  ahora=ahora||Date.now;
  function contexto(p){return {p_campo:p.p_campo,p_mc:p.p_mc||null,p_estado:p.p_estado||null,p_municipio:p.p_municipio||null};}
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
     return {data:data,error:null};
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
