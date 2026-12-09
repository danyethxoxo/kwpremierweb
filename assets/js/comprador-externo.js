(function () {
 'use strict';
 var permitido=false,conexion,leyendo,cache=new Map();
 function nodo(tag,texto,clase){var el=document.createElement(tag);if(texto)el.textContent=texto;if(clase)el.className=clase;return el;}
 async function api(datos){
  var r=await window.kwSupabase.functions.invoke('comprador-externo',{body:datos});
  if(r.error||r.data?.error)throw new Error(r.data?.error||'No se pudo consultar la búsqueda externa.');return r.data;
 }
 function fecha(v){return v?new Date(v).toLocaleString('es-MX',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';}
 async function configurar(){
  var overlay=nodo('div','','modal-overlay comprador-externo-modal');
  var caja=nodo('form','','modal-box'),titulo=nodo('h2','Conectar SerpApi'),estado=nodo('p','Dos búsquedas por perfil cada 24 horas. Tope compartido: 240 búsquedas al mes.'+(conexion?.perfiles_activos?' Hay '+conexion.perfiles_activos+' perfiles activos en KWEB: hasta '+(2*conexion.perfiles_activos)+' consultas al día.':''));
  caja.setAttribute('role','dialog');caja.setAttribute('aria-modal','true');caja.setAttribute('aria-label','Conectar SerpApi');
  var etiqueta=nodo('label',conexion?.configurado?'Nueva clave (opcional)':'Clave de SerpApi'),clave=nodo('input');
  clave.type='password';clave.autocomplete='off';clave.spellcheck=false;clave.maxLength=64;clave.setAttribute('aria-label','Clave de SerpApi');etiqueta.append(clave);
  var enlace=nodo('a','Obtener clave en SerpApi');enlace.href='https://serpapi.com/manage-api-key';enlace.target='_blank';enlace.rel='noopener noreferrer';
  var habilitar=nodo('label'),check=nodo('input');check.type='checkbox';check.checked=conexion?.activo||!conexion?.configurado;habilitar.append(check,document.createTextNode('Activar búsqueda diaria'));
  var aviso=nodo('p','','comprador-externo-error');aviso.setAttribute('role','alert');
  var acciones=nodo('div','','modal-actions'),cancelar=nodo('button','Cancelar','btn-modal-cancelar'),guardar=nodo('button','Guardar','btn-modal-confirmar');
  cancelar.type='button';guardar.type='submit';acciones.append(cancelar,guardar);caja.append(titulo,estado,etiqueta,enlace,habilitar,aviso,acciones);overlay.append(caja);document.body.append(overlay);overlay.style.display='flex';
  var anterior=document.activeElement;
  function cerrar(){clave.value='';overlay.remove();anterior?.focus();document.removeEventListener('keydown',teclado);}
  function teclado(e){if(e.key==='Escape'&&!guardar.disabled)cerrar();if(e.key==='Tab'){var controles=[...caja.querySelectorAll('input,a,button')].filter(el=>!el.disabled),primero=controles[0],ultimo=controles[controles.length-1];if(e.shiftKey&&document.activeElement===primero){e.preventDefault();ultimo.focus();}else if(!e.shiftKey&&document.activeElement===ultimo){e.preventDefault();primero.focus();}}}
  document.addEventListener('keydown',teclado);cancelar.onclick=cerrar;clave.focus();
  caja.onsubmit=async function(e){e.preventDefault();var valor=clave.value.trim();if(valor&&!/^[a-f0-9]{64}$/i.test(valor)){aviso.textContent='Revisa la clave de SerpApi.';return;}
   guardar.disabled=cancelar.disabled=true;aviso.textContent='';clave.value='';
   try{await api({accion:'configurar',clave:valor,activo:check.checked});valor='';conexion=await api({accion:'estado'});cache.clear();cerrar();document.querySelectorAll('[data-externo-perfil]').forEach(el=>{if(!el.hidden)cargar(el,el.dataset.externoPerfil);});}
   catch(error){aviso.textContent=error.message;}finally{valor='';guardar.disabled=cancelar.disabled=false;}
  };
 }
 async function cargar(caja,id,forzar,intento){
  if(!permitido)return;
  caja.replaceChildren();
  var aviso=nodo('p','Consultando búsqueda externa…','comprador-externo-estado');aviso.setAttribute('role','status');caja.append(aviso);
  try{
   var previo=cache.get(id),r=!forzar&&previo&&Date.now()-previo.fecha<60000?previo.datos:await api({accion:'estado',perfil_id:id});cache.set(id,{fecha:Date.now(),datos:r});
   if(!caja.isConnected)return;
   var e=r.busqueda||{},usadas=Number(r.usadas)||0;
   aviso.textContent=!r.configurado?(r.administrador?'Conecta SerpApi para buscar en Google.':'La búsqueda en Google aún no está habilitada.'):!r.activo?'Búsqueda externa pausada.':usadas>=r.cuota?'Cuota mensual agotada.':e.estado==='pausado'?'Perfil pausado.':e.estado==='procesando'?'Buscando en Google…':e.ultimo_error||(!e.calculado_at?'Primera búsqueda pendiente.':'Última búsqueda: '+fecha(e.calculado_at));
   if(e.criterios_pendientes&&e.calculado_at)caja.append(nodo('p','Los requisitos cambiaron. Los resultados anteriores se renovarán en la próxima búsqueda.','comprador-externo-nota'));
   if(e.proxima_revision&&e.intento_at)caja.append(nodo('p','Próxima revisión: '+fecha(e.proxima_revision),'comprador-externo-nota'));
   if(!r.configurado&&r.administrador){var conectar=nodo('button','Conectar SerpApi','btn-modal-confirmar');conectar.type='button';conectar.onclick=configurar;caja.append(conectar);}
   var filas=Array.isArray(r.resultados)?r.resultados:[];
   if(e.estado==='listo'&&!filas.length)caja.append(nodo('p','No hay anuncios de Inmuebles24 con precio, moneda y operación identificados que cumplan tu presupuesto.','comprador-externo-nota'));
   if(caja._resultados)caja._resultados(filas);
   if(r.configurado&&r.activo&&['pendiente','procesando'].includes(e.estado)&&(intento||0)<6){clearTimeout(caja._revision);caja._revision=setTimeout(function(){if(caja.isConnected&&!caja.parentElement.hidden)cargar(caja,id,true,(intento||0)+1);},45000);}
  }catch(error){aviso.textContent=error.message;var reintentar=nodo('button','Reintentar','btn-modal-cancelar');reintentar.type='button';reintentar.onclick=()=>cargar(caja,id);caja.append(reintentar);}
 }
 async function iniciar(){
  if(leyendo)return;leyendo=true;
  try{var u=await window.kwSession.usuarioInicial(window.kwSupabase);if(!u.data?.user)return;
   conexion=await api({accion:'estado'});permitido=true;
   var acciones=document.getElementById('comprador-acciones');
   if(acciones&&conexion.administrador){var boton=nodo('button','','kw-btn-icono');boton.type='button';boton.id='comprador-externo-configurar';boton.setAttribute('aria-label','Búsqueda externa');boton.title='Búsqueda externa';boton.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M10 7v6M7 10h6"/></svg>';boton.onclick=configurar;acciones.prepend(boton);}
   document.querySelectorAll('[data-externo-perfil]').forEach(el=>{el.hidden=false;if(!el.parentElement.hidden)cargar(el,el.dataset.externoPerfil);});
  }catch{/* Un fallo del proveedor no bloquea las coincidencias KW. */}
 }
 window.kwCompradorExterno={preparar:function(panel,acciones,id,recibir){
  var caja=nodo('section','','comprador-externo');caja.dataset.externoPerfil=id;caja.hidden=!permitido;caja._resultados=recibir;panel.append(caja);
  return function(){if(permitido)cargar(caja,id);};
 },pintar:function(f,padre){
  var d=f.datos||{},u;try{u=new URL(f.url);if(u.protocol!=='https:'||!['www.inmuebles24.com','inmuebles24.com'].includes(u.hostname)||u.port||u.username||u.password)return;}catch{return;}
  var card=nodo('article','','match-prop match-externo comprador-externo-card'),frente=nodo('div','','match-frente'),foto=nodo('div','','match-foto');
  var link=nodo('a');link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label',d.titulo||'Ver propiedad en Inmuebles24');
  var imagen;try{imagen=new URL(d.imagen_url);if(imagen.protocol!=='https:'||imagen.username||imagen.password||imagen.port||imagen.searchParams.has('api_key')||!['serpapi.com','naventcdn.com','gstatic.com','googleusercontent.com'].some(h=>imagen.hostname===h||imagen.hostname.endsWith('.'+h)))imagen=null;}catch{imagen=null;}
  if(imagen){var img=nodo('img');img.src=imagen.href;img.alt=d.titulo||'';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.onerror=function(){img.remove();link.append(nodo('span','Foto no disponible'));};link.append(img);}else link.append(nodo('span','Foto no disponible'));
  var marca=nodo('span','','match-origen-i24'),logo=nodo('img');logo.src='/assets/img/portales-inmuebles24.png';logo.alt='Inmuebles24';marca.append(logo);foto.append(link,marca);
  if(['venta','renta'].includes(d.operacion))foto.append(nodo('span',d.operacion==='renta'?'Renta':'Venta','match-badge'));
  var body=nodo('div','','match-body'),titulo=nodo('a',d.titulo||'Ver anuncio','match-titulo');titulo.href=u.href;titulo.target='_blank';titulo.rel='noopener noreferrer';titulo.title=d.titulo||'Ver anuncio';
  var precio=Number(d.precio)>0?new Intl.NumberFormat('es-MX',{style:'currency',currency:d.moneda==='USD'?'USD':'MXN',maximumFractionDigits:0}).format(d.precio)+(d.moneda==='USD'?' USD':''):'Precio a consultar';
  var caracteristicas=[Number(d.recamaras)>0?d.recamaras+' rec.':'',Number(d.banos)>0?d.banos+' baños':'',Number(d.estacionamientos)>0?d.estacionamientos+' estac.':'',Number(d.superficie_m2)>0?d.superficie_m2+' m²':''].filter(Boolean).join(' · ');
  body.append(nodo('div',precio,'match-precio'),titulo,nodo('div',d.ubicacion||'','match-ubic'),nodo('div',caracteristicas||'Características por confirmar','match-datos'),nodo('div','Disponibilidad por confirmar','match-pie'));
  var ver=nodo('a','Ver en Inmuebles24','match-ver');ver.href=u.href;ver.target='_blank';ver.rel='noopener noreferrer';body.append(ver);frente.append(foto,body);card.append(frente);padre.append(card);
 },configurar:configurar};
 if(document.documentElement.classList.contains('kw-auth-ok'))iniciar();else window.addEventListener('kw-auth-ready',iniciar,{once:true});
})();
