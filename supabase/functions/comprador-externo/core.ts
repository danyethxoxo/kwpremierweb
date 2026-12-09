type Criterios = Record<string, unknown>;
function texto(v: unknown, max = 160): string {
 return String(v || '').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0,max);
}
function lista(v: unknown): string[] { return Array.isArray(v) ? v.map(x=>texto(x,80)).filter(Boolean) : []; }
export function consultas(c: Criterios): string[] {
 const estado=texto(c.estado,80), municipios=lista(c.municipios);
 if(!estado && !municipios.length && !c.municipio) return [];
 const colonias=Array.isArray(c.colonias_seleccionadas)?c.colonias_seleccionadas.map(x=>texto((x as Record<string,unknown>)?.colonia,80)).filter(Boolean):[];
 const zonas=colonias.length?colonias:municipios.length?municipios:c.municipio?[texto(c.municipio,80)]:[estado];
 const tipos=lista(c.tipos), operacion=c.operacion==='renta'?'renta':'venta';
 const presupuesto=Number(c.precio_max)>0?'hasta '+Number(c.precio_max)+' '+(c.moneda==='USD'?'USD':'MXN'):'';
 const fijo=['site:inmuebles24.com/propiedades/',tipos[0]||'inmueble',operacion,estado,presupuesto];
 const requisitos=[Number(c.recamaras_min)>0?Number(c.recamaras_min)+' recámaras':'',
  Number(c.estacionamientos_min)>0?Number(c.estacionamientos_min)+' estacionamientos':''];
 // Dos estrategias complementarias. El presupuesto no es un filtro fiable en texto libre.
 return [...new Set([
  [...fijo,zonas[0],...requisitos].filter(Boolean).join(' '),
  ['site:inmuebles24.com/propiedades/',tipos[1]||tipos[0]||'inmueble',operacion,estado,zonas[1]||zonas[0],
   Number(c.precio_max)>0?'hasta '+Number(c.precio_max)+' '+(c.moneda==='USD'?'USD':'MXN'):''].filter(Boolean).join(' '),
 ])].slice(0,2);
}
export function cumplePerfil(d:Record<string,unknown>,c:Criterios):boolean {
 const precio=Number(d.precio),maximo=Number(c.precio_max),minimo=c.precio_min==null?0:Number(c.precio_min);
 if(!Number.isFinite(precio)||precio<=0||!Number.isFinite(maximo)||maximo<=0||!Number.isFinite(minimo)||minimo<0)return false;
 if(precio>maximo||precio<minimo)return false;
 if(!['MXN','USD'].includes(String(c.moneda))||d.moneda!==c.moneda)return false;
 if(!['venta','renta'].includes(String(c.operacion))||d.operacion!==c.operacion)return false;
 return true;
}
export function urlAnuncio(v: unknown): string | null {
 try { const u=new URL(String(v));
  if(u.protocol!=='https:' || !['inmuebles24.com','www.inmuebles24.com'].includes(u.hostname)||u.port||u.username||u.password) return null;
  if(!/^\/propiedades\/(?:clasificado\/)?[^?#]+-\d{6,}\.html$/i.test(u.pathname))return null;
  u.hostname='www.inmuebles24.com';u.hash='';u.search='';return u.href;
 }catch{return null;}
}
export function imagenAnuncio(v: unknown): string | null {
 try {const u=new URL(String(v));
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.searchParams.has('api_key'))return null;
  if(!['serpapi.com','naventcdn.com','gstatic.com','googleusercontent.com'].some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))return null;
  return u.href;
 }catch{return null;}
}
export function detallesAnuncio(titulo: unknown,resumen: unknown): Record<string,unknown> {
 const s=texto(resumen,700), t=texto(titulo,220), contenido=t+' '+s;
 function conteo(unidad:string):number|null {
  const valores=[...contenido.matchAll(new RegExp('(?<![\\d.,/])([1-9]\\d?)\\s*(?:'+unidad+')\\b','gi'))].map(m=>Number(m[1]));
  const distintos=[...new Set(valores)];return distintos.length===1?distintos[0]:null;
 }
 const precios=[...s.matchAll(/(?:\b(MN|MXN|USD|US\$)|([$]))\s*\$?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d{4,}(?:\.\d{1,2})?)(?![\d,])/gi)]
  .filter(m=>!/(?:mantenimiento|cuota|enganche|anticipo|desde)\s*[:.]?\s*$/i.test(s.slice(Math.max(0,m.index!-30),m.index)))
  .map(m=>({precio:Number(m[3].replace(/,/g,'')),moneda:m[1]?/^US/i.test(m[1])?'USD':'MXN':null}));
 const distintos=[...new Map(precios.map(p=>[p.moneda+':'+p.precio,p])).values()];
 const areas=[...s.matchAll(/(?<![\d.,])([1-9]\d*(?:\.\d+)?)\s*m(?:²|2)(?!\d)/gi)]
  .filter(m=>!/^\s*(?:de\s+)?(?:balc[oó]n|terraza|jard[ií]n|patio|roof)/i.test(s.slice(m.index!+m[0].length)))
  .map(m=>Number(m[1]));
 const areasUnicas=[...new Set(areas)];
 return {precio:distintos.length===1?distintos[0].precio:null,moneda:distintos.length===1?distintos[0].moneda:null,
  recamaras:conteo('rec[aá]maras?|rec[.]?'),banos:conteo('ba[nñ]os?'),estacionamientos:conteo('estacionamientos?|estac[.]?'),
  superficie_m2:areasUnicas.length===1?areasUnicas[0]:null,
  operacion:/\brenta\b/i.test(t)&&! /\bventa\b/i.test(t)?'renta':/\bventa\b/i.test(t)&&! /\brenta\b/i.test(t)?'venta':null};
}
export function resultados(respuestas: unknown[]): Record<string, unknown>[] {
 const vistos=new Set<string>(), salida:Record<string,unknown>[]=[];
 for(const respuesta of respuestas){
  const r=respuesta as Record<string,unknown>;
  for(const item of Array.isArray(r.organic_results)?r.organic_results:[]){
   const x=item as Record<string,unknown>,url=urlAnuncio(x.link);
   if(!url||vistos.has(url))continue;
   const titulo=texto(x.title,220);if(!titulo)continue;
   vistos.add(url);salida.push({url,titulo,resumen:texto(x.snippet,700),imagen_url:imagenAnuncio(x.thumbnail)||imagenAnuncio(x.original_image),fuente:'Inmuebles24',
    orden:salida.length,verificado:false,...detallesAnuncio(titulo,x.snippet)});
   if(salida.length===10)return salida;
  }
 }
 return salida;
}
export async function buscarGoogle(clave:string,q:string,fetcher:typeof fetch=fetch):Promise<unknown>{
 const url=new URL('https://serpapi.com/search.json');
 url.search=new URLSearchParams({engine:'google',q,api_key:clave,google_domain:'google.com.mx',gl:'mx',hl:'es',num:'10'}).toString();
 // Una peticion por credito reservado. No reintentar errores que pueden haber consumido cuota.
 const r=await fetcher(url,{signal:AbortSignal.timeout(25000),redirect:'error'});
 if(!r.ok){await r.body?.cancel();throw new Error('Busqueda no disponible');}
 const body=await r.json() as Record<string,unknown>;
 if(body.error||body.search_metadata && (body.search_metadata as Record<string,unknown>).status==='Error')throw new Error('Busqueda no disponible');
 if(!Array.isArray(body.organic_results) && !body.search_information)throw new Error('Respuesta de busqueda invalida');
 return body;
}
export async function validarCuenta(clave:string,fetcher:typeof fetch=fetch):Promise<void>{
 const url=new URL('https://serpapi.com/account.json');url.searchParams.set('api_key',clave);
 const r=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!r.ok){await r.body?.cancel();throw new Error('No se pudo verificar SerpApi');}
 const body=await r.json() as Record<string,unknown>;
 if(body.error||typeof body.account_id!=='string'||body.account_status!=='Active')throw new Error('No se pudo verificar SerpApi');
 // La respuesta incluye credenciales y correo. No devolver ni registrar ese objeto.
}
