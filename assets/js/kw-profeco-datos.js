(function(global){
 'use strict';
 const texto=v=>String(v??'').replace(/\s+/g,' ').trim();
 function nombre(v){return texto(v).toLocaleLowerCase('es-MX').split(' ').map((p,i)=>i&&['de','del','la','las','los','y'].includes(p)?p:p.replace(/(^|[-.])\p{L}/gu,l=>l.toLocaleUpperCase('es-MX'))).join(' ');}
 function direccion(v){return texto(v).replace(/\bC\s*\.?\s*P\s*\.?\s*[:.]?\s*(\d{5})(?!\d)/gi,'C.P. $1').replace(/[.,;\s]+$/,'');}
 function ciudad(v){return nombre(direccion(v).replace(/^de\s+la\s+/i,'').replace(/^(?:ciudad\s+de\s+)+(?=ciudad\s+de)/i,'')).replace(/^ciudad de m[eé]xico$/i,'Ciudad de México');}
 function notario(v){return texto(v).replace(/^(?:(?:Licenciado|Licenciada|Lic\.)\s*)+/i,m=>/^Licenciada/i.test(m)?'Licenciada ':'Lic. ');}
 function tituloNotario(v){const n=notario(v);return /^(?:Lic\.|Licenciad[oa])\b/i.test(n)||/^Lic\.\s/i.test(n)?n:n?'Licenciado '+n:'';}
 function genero(c){if(c.genero==='femenino'||c.genero==='masculino')return c.genero;const civil=texto(c.civil);if(/^(SOLTERA|CASADA|DIVORCIADA|VIUDA)(?:\s|$)/i.test(civil))return 'femenino';if(/^(SOLTERO|CASADO|DIVORCIADO|VIUDO)(?:\s|$)/i.test(civil))return 'masculino';return '';}
 function civil(c){const g=genero(c);let s=texto(c.civil).replace(/[.,;]+$/,'');if(!g)return s;return s.replace(/\b(SOLTER|CASAD|DIVORCIAD|VIUD)[OA](?:\(A\))?/gi,(_,raiz)=>raiz+(g==='femenino'?'A':'O'));}
 function folios(v){return String(v??'').split(/\r?\n|;|\s+y\s+(?=\d)/i).map(v=>texto(v).replace(/[.,;]+$/,'')).filter(Boolean);}
 function unir(lista){return lista.length>1?lista.slice(0,-1).join(', ')+' y '+lista.at(-1):lista[0]||'';}
 function asignar(el,v){if(!el)return;const s=String(v??'');if(el.tagName==='SELECT'&&s&&!Array.from(el.options).some(o=>o.value===s)){const op=new Option(s,s);op.dataset.profecoAnterior='1';el.add(op);}el.value=s;}
 function escala(v){const s=String(v??'').replace(/,/g,'').trim();if(!/^\d+(?:\.\d{1,2})?$/.test(s))return null;const [a,b='']=s.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
 function pagos(a,b,completo=false){const x=escala(a),y=escala(b);if(x===null||y===null)return completo||(texto(a)&&x===null)||(texto(b)&&y===null)?'Captura ambos porcentajes de pago, con un máximo de dos decimales.':'';if(x>10000||y>10000||x+y!==10000)return 'Los porcentajes del contrato privado y la escrituración deben sumar exactamente 100 %.';return '';}
 function porcentajes(raiz){const w=document.createTreeWalker(raiz,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode()))n.nodeValue=n.nodeValue.replace(/(\d)\s*%/g,'$1 %').replace(/\bC\s*\.?\s*P\s*\.?\s*[:.]?\s*(\d{5})(?!\d)/gi,'C.P. $1');}
 const precision=v=>{const s=texto(v).replace(/,/g,'');return /^\d+(?:\.\d{1,2})?$/.test(s)&&Number.isSafeInteger(Math.round(Number(s)*100));};
 global.kwProfecoDatos={texto,nombre,direccion,ciudad,notario,tituloNotario,genero,civil,folios,unir,asignar,pagos,porcentajes,precision};
})(window);
