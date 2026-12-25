(function(global){
 'use strict';
 function porZona(filtros){return ['zona','poligono','estado','municipio','colonia','texto'].some(function(key){var value=filtros[key];return Array.isArray(value)?value.length>0:!!value;});}
 async function cargarTodas(primera,total,tamano,consultar,vigente,agregar){
  var filas=primera.slice();
  for(var pagina=2;filas.length<total;pagina++){
   if(!vigente()) throw new Error('Solicitud sustituida');
   var respuesta=await consultar(pagina);
   if(!vigente()) throw new Error('Solicitud sustituida');
   if(respuesta.error)throw respuesta.error;
   var lote=respuesta.data||[];
   if(!lote.length)throw new Error('No se completó la carga de resultados');
   if(agregar) agregar(lote,filas.length);
   filas.push(...lote);
   if(lote.length<tamano&&filas.length<total)throw new Error('No se completó la carga de resultados');
  }
  return filas;
 }
 global.kwResultadosZona={porZona:porZona,cargarTodas:cargarTodas};
})(window);
