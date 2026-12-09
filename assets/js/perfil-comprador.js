(function () {
  'use strict';
  var form = document.getElementById('comprador-form');
  var lista = document.getElementById('clientes');
  var mensaje = document.getElementById('mensaje');
  var guardar = document.getElementById('guardar');
  var nuevo = document.getElementById('nuevo');
  var mas = document.getElementById('mas');
  var esFormulario = document.body.dataset.vistaComprador === 'formulario';
  var clienteEditar = new URLSearchParams(location.search).get('id');
  var perfilDesdeCorreo = esFormulario ? null : new URLSearchParams(location.search).get('perfil');
  // La campana comparte el renglón de acciones, como en Firmas Digitales.
  function ubicarCampana() {
    var slot = document.getElementById('notif-bell-slot');
    var acciones = matchMedia('(max-width:1023px)').matches ? document.querySelector('header.kw-header .kw-header-sueltos') : document.getElementById('comprador-acciones');
    if (!acciones) return;
    if (slot && slot.parentNode !== acciones) acciones.prepend(slot);
  }
  var observadorHeader = new MutationObserver(ubicarCampana);
  observadorHeader.observe(document.body, { childList: true, subtree: true });
  ubicarCampana();
  matchMedia('(max-width:1023px)').addEventListener('change', ubicarCampana);
  var perfiles = [], editando = null, ocupado = false, cargando = false;
  var tipos = ['Casa','Departamento','Terreno','Oficina','Local comercial','Bodega','Duplex','Nave industrial','Edificio','Rancho'];
  var textos = ['nombre','telefono','correo','operacion','moneda','estado','notas'];
  var numeros = ['precio_min','precio_max','recamaras_min','banos_min','estacionamientos_min','superficie_min','umbral_match'];
  function formatearPresupuesto(valor) {
    var partes = String(valor).replace(/,/g,'').replace(/[^0-9.]/g,'').split('.');
    var entero = partes.shift().replace(/^0+(?=\d)/,'');
    var decimal = partes.length ? '.' + partes.join('').slice(0,2) : '';
    return entero.replace(/\B(?=(\d{3})+(?!\d))/g,',') + decimal;
  }
  ['precio_min','precio_max'].forEach(function (campo) {
    var input = form.elements[campo];
    input.addEventListener('input',function () {
      var antes = input.value, posicion = input.selectionStart;
      var caracteres = antes.slice(0,posicion).replace(/,/g,'').length;
      input.value = formatearPresupuesto(antes);
      var cursor = 0, contados = 0;
      while (cursor < input.value.length && contados < caracteres) { if (input.value[cursor] !== ',') contados++; cursor++; }
      input.setSelectionRange(cursor,cursor);
    });
    input.addEventListener('blur',function () {
      if (input.value) input.value = formatearPresupuesto(String(Number(input.value.replace(/,/g,''))));
    });
  });
  tipos.forEach(function (tipo) {
    var label = document.createElement('label'), input = document.createElement('input');
    input.type = 'checkbox'; input.name = 'tipos'; input.value = tipo;
    label.append(input, document.createTextNode(tipo)); document.getElementById('tipos').append(label);
  });
  var ubicaciones = [], inventarioMatches = null, errorMatches = false, sitioAsesor = '', cacheMatches = new Map();
  var indiceCiudad = new Map(), catalogoIndexado = null;
  var estadosServidor = new Map(), sondeoEstado = null;
  var abiertos = new Set(), vistasMatches = new Map();
  var municipiosElegidos = [], coloniasElegidas = [];
  var categorias = [{nivel:80,clave:'fuertes',titulo:'Compatibles · 80% o más'},{nivel:-2,clave:'otras_caracteristicas',titulo:'Misma zona y presupuesto, otras características'},{nivel:-3,clave:'otro_presupuesto',titulo:'Misma zona, hasta 10% más'},{nivel:-4,clave:'zonas_cercanas',titulo:'Zonas cercanas · hasta 2 km'},{nivel:-1,clave:'otras_zonas',titulo:'Similares en otras zonas'}];
  function indexarInventario(filas) {
    if (catalogoIndexado === filas) return;
    catalogoIndexado = filas; indiceCiudad.clear(); cacheMatches.clear();
    filas.forEach(function (p) {
      if (p.estatus !== 'publicada') return;
      var clave = p.operacion + '|' + normalizarBusqueda(p.estado).trim();
      if (!indiceCiudad.has(clave)) indiceCiudad.set(clave,[]);
      indiceCiudad.get(clave).push(p);
    });
  }
  var etiquetas = [], entradaEtiqueta = document.getElementById('agregar-etiqueta');
  function pintarEtiquetas() {
    var caja = document.getElementById('etiquetas');
    caja.querySelectorAll('.etiqueta').forEach(function (el) { el.remove(); });
    etiquetas.forEach(function (texto,indice) {
      var chip = document.createElement('span'); chip.className = 'etiqueta'; chip.append(document.createTextNode(texto));
      var quitar = document.createElement('button'); quitar.type = 'button'; quitar.textContent = '×'; quitar.setAttribute('aria-label','Quitar ' + texto);
      quitar.addEventListener('click',function () { if (!ocupado) { etiquetas.splice(indice,1); pintarEtiquetas(); } });
      chip.append(quitar); caja.insertBefore(chip,entradaEtiqueta);
    });
    form.elements.notas.value = etiquetas.join('\n');
  }
  function agregarEtiqueta() {
    var texto = entradaEtiqueta.value.trim().replace(/\s+/g,' ');
    if (!texto) return;
    if (!etiquetas.some(function (t) { return normalizarBusqueda(t) === normalizarBusqueda(texto); })) {
      if (etiquetas.concat(texto).join('\n').length > 2000) throw new Error('Las etiquetas no pueden superar 2,000 caracteres.');
      etiquetas.push(texto);
    }
    entradaEtiqueta.value = ''; pintarEtiquetas();
  }
  entradaEtiqueta.addEventListener('keydown',function (e) {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!ocupado) { try { agregarEtiqueta(); } catch (error) { avisar(error.message,true); } } }
  });
  function normalizarBusqueda(texto) { return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(); }
  function prepararBusquedaUbicacion() {
    ['estado','municipio','colonias'].forEach(function (campo) {
      var select = form.elements[campo], caja = select.closest('.kw-select');
      if (!caja) return;
      var existente = caja.querySelector('.catalogo-buscar');
      if (existente) { existente.actualizarCatalogo(); return; }
      var btn = caja.querySelector('.kw-select-btn'), menu = caja.querySelector('.kw-select-menu');
      caja.classList.add('catalogo-select');
      var buscar = document.createElement('input'); buscar.type = 'text'; buscar.className = 'catalogo-buscar'; buscar.autocomplete = 'off';
      buscar.setAttribute('role','combobox'); buscar.setAttribute('aria-autocomplete','list'); buscar.setAttribute('aria-label','Buscar ' + campo);
      menu.id = 'comprador-ubicacion-' + campo; buscar.setAttribute('aria-controls',menu.id); btn.tabIndex = -1;
      var limpiar = document.createElement('button'); limpiar.type = 'button'; limpiar.className = 'catalogo-limpiar'; limpiar.textContent = '×'; limpiar.setAttribute('aria-label','Borrar ' + campo);
      function filtrar() {
        var texto = normalizarBusqueda(buscar.value);
        var coincidencias = globalThis.kwBusquedaPortal?.preparar(texto);
        menu.querySelectorAll('.kw-select-opcion').forEach(function (op) {
          op.hidden = !(coincidencias?.coincide(op.textContent) ?? normalizarBusqueda(op.textContent).includes(texto));
        });
        limpiar.hidden = !select.value && !buscar.value;
      }
      buscar.actualizarCatalogo = function () {
        var abierto = caja.classList.contains('abierto');
        if (caja.classList.contains('deshabilitado') !== select.disabled) caja.classList.toggle('deshabilitado',select.disabled);
        buscar.setAttribute('aria-expanded',String(abierto)); buscar.disabled = select.disabled; limpiar.disabled = select.disabled;
        var opcion = select.options[select.selectedIndex]; buscar.placeholder = opcion ? opcion.textContent : 'Seleccionar';
        if (!abierto) buscar.value = '';
        filtrar();
      };
      function abrir() { if (!caja.classList.contains('abierto')) btn.click(); filtrar(); }
      buscar.addEventListener('click',function (e) { e.stopPropagation(); abrir(); });
      buscar.addEventListener('input',function (e) { e.stopPropagation(); abrir(); });
      buscar.addEventListener('keydown',function (e) {
        e.stopPropagation();
        if (e.key === 'ArrowDown' || e.key === 'Enter') {
          e.preventDefault(); abrir(); var primera = menu.querySelector('.kw-select-opcion:not([hidden]):not([disabled])'); if (primera) primera.focus();
        } else if ((e.key === 'Escape' || e.key === 'Tab') && caja.classList.contains('abierto')) btn.click();
      });
      limpiar.addEventListener('click',function (e) { e.stopPropagation(); select.value = ''; buscar.value = ''; if (caja.classList.contains('abierto')) btn.click(); select.dispatchEvent(new Event('change',{bubbles:true})); buscar.actualizarCatalogo(); buscar.focus(); });
      select.addEventListener('change',function () { buscar.value = ''; buscar.actualizarCatalogo(); });
      menu.addEventListener('click',function (e) { if (e.target.closest('.kw-select-opcion')) buscar.focus(); });
      caja.append(buscar,limpiar); buscar.actualizarCatalogo();
    });
  }
  new MutationObserver(prepararBusquedaUbicacion).observe(form,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  function vista(editor) {
    document.getElementById('vista-formulario').hidden = !editor;
    document.getElementById('vista-clientes').hidden = editor;
    document.getElementById('abrir-cliente').hidden = editor;
    window.scrollTo(0, 0);
  }
  function actualizarPrecios() {
    var renta = form.elements.operacion.value === 'renta';
    document.getElementById('campo-precio-min').hidden = renta;
    document.getElementById('fila-presupuesto').classList.toggle('operacion-renta',renta);
    form.elements.precio_min.disabled = renta;
    document.getElementById('precio-max-titulo').textContent = renta ? 'Renta mensual máxima *' : 'Presupuesto máximo *';
  }
  function opciones(campo, valores, vacio) {
    var select = form.elements[campo], anterior = select.value;
    select.replaceChildren(new Option(vacio, ''));
    Array.from(new Set(valores.filter(Boolean))).sort(function (a,b) { return a.localeCompare(b,'es'); }).forEach(function (v) { select.add(new Option(v,v)); });
    if (anterior && !Array.from(select.options).some(function (o) { return o.value === anterior; })) select.add(new Option(anterior,anterior));
    select.value = anterior;
    select.dispatchEvent(new Event('change', { bubbles: false }));
  }
  var actualizandoUbicacion = false;
  function pintarZonas() {
    ['municipio','colonias'].forEach(function (campo) {
      var select = form.elements[campo], caja = document.getElementById('zonas-' + campo);
      if (!caja) { caja = document.createElement('div'); caja.id = 'zonas-' + campo; caja.className = 'comprador-zonas'; select.closest('.campo').append(caja); }
      caja.replaceChildren();
      var valores = campo === 'municipio' ? municipiosElegidos : coloniasElegidas;
      valores.forEach(function (valor,indice) {
        var texto = campo === 'municipio' ? valor : valor.colonia + ' · ' + valor.municipio;
        var chip = document.createElement('span'); chip.className = 'etiqueta'; chip.append(document.createTextNode(texto));
        var quitar = document.createElement('button'); quitar.type = 'button'; quitar.textContent = '×'; quitar.setAttribute('aria-label','Quitar ' + texto);
        quitar.addEventListener('click',function () {
          if (ocupado) return;
          valores.splice(indice,1);
          if (campo === 'municipio') coloniasElegidas = coloniasElegidas.filter(function(c) { return municipiosElegidos.includes(c.municipio); });
          refrescarUbicacion();
        });
        chip.append(quitar); caja.append(chip);
      });
    });
  }
  function opcionesLugar(campo, filas, columna) {
    var select = form.elements[campo], mapa = new Map();
    select.replaceChildren(new Option(campo === 'municipio' ? 'Agregar alcaldía / municipio' : 'Agregar colonia',''));
    filas.forEach(function (p) {
      if (!p[columna]) return;
      var clave = columna === 'colonia' ? JSON.stringify({estado:p.estado,municipio:p.municipio,colonia:p.colonia}) : p.municipio;
      mapa.set(clave,p);
    });
    Array.from(mapa.entries()).sort(function (a,b) { return a[1][columna].localeCompare(b[1][columna],'es'); }).forEach(function (par) {
      var clave = par[0], p = par[1];
      var elegida = campo === 'municipio' ? municipiosElegidos.includes(clave) : coloniasElegidas.some(function(c) { return c.estado === p.estado && c.municipio === p.municipio && c.colonia === p.colonia; });
      if (elegida) return;
      var texto = [p[columna],columna === 'colonia' ? p.municipio : ''].filter(Boolean).join(' · ');
      var option = new Option(texto,clave); option.dataset.estado = p.estado; option.dataset.municipio = p.municipio; select.add(option);
    });
    select.value = ''; select.dispatchEvent(new Event('change'));
  }
  function refrescarUbicacion() {
    if (actualizandoUbicacion) return;
    actualizandoUbicacion = true;
    var estado = form.elements.estado.value;
    opciones('estado',ubicaciones.map(function(p) { return p.estado; }),'Seleccionar ciudad');
    var filas = ubicaciones.filter(function(p) { return p.estado === estado; });
    opcionesLugar('municipio',filas,'municipio');
    opcionesLugar('colonias',filas.filter(function(p) { return !municipiosElegidos.length || municipiosElegidos.includes(p.municipio); }),'colonia');
    form.elements.municipio.disabled = form.elements.colonias.disabled = !estado;
    form.elements.municipio.dispatchEvent(new Event('change'));
    form.elements.colonias.dispatchEvent(new Event('change'));
    actualizandoUbicacion = false;
    window.kwUI.selects(); prepararBusquedaUbicacion(); pintarZonas();
  }
  async function cargarUbicaciones() {
    try {
      var respuesta = await window.kwSupabase.rpc('propiedades_inventario_catalogo',{p_campo:'colonia'});
      if (respuesta.error) throw respuesta.error;
      ubicaciones = respuesta.data || []; refrescarUbicacion();
    } catch (e) { avisar('No se pudieron cargar las ubicaciones. Recarga para intentar de nuevo.',true); }
  }
  function animacionCarga(elemento,compacta) {
    elemento.replaceChildren(); elemento.setAttribute('aria-label','Cargando');
    var loader = document.createElement('div'); loader.className = 'kw-loader' + (compacta ? ' comprador-loader-mini' : ''); loader.setAttribute('aria-hidden','true');
    ['uno','dos','tres'].forEach(function (clase) { var circulo = document.createElement('div'); circulo.className = 'circle ' + clase; loader.append(circulo); }); elemento.append(loader);
  }
  var revisionMatches = 0;
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && !esFormulario && Array.from(estadosServidor.values()).some(function (e) { return e.pendiente; })) cargarInventarioMatches();
  });
  async function cargarInventarioMatches() {
    if (esFormulario) return;
    var revision = ++revisionMatches;
    errorMatches = false;
    if (!perfiles.length) { inventarioMatches = []; pintar(); return; }
    try {
      var res = await window.kwSupabase.from('comprador_estados').select('perfil_id,total,niveles,pendiente,motivo,calculado_at,ultimo_error').in('perfil_id',perfiles.map(function (p) { return p.id; }));
      if (res.error) throw res.error;
      if (revision !== revisionMatches) return;
      var anterior = JSON.stringify(Array.from(estadosServidor.values()));
      estadosServidor.clear(); res.data.forEach(function (e) { estadosServidor.set(e.perfil_id,e); });
      inventarioMatches = []; errorMatches = false;
      if (anterior !== JSON.stringify(Array.from(estadosServidor.values()))) pintar();
      var pendientes = res.data.some(function (e) { return e.pendiente; });
      res.data.filter(function(e) { return e.calculado_at && (!e.pendiente || e.motivo === 'inventario'); }).slice(0,2).forEach(function(e) {
        var nivel = categorias.map(function(c) { return c.nivel; }).find(function(n) { return e.niveles[n] > 0; });
        if (nivel != null) window.kwCompradorCargas.pagina(window.kwSupabase,e.perfil_id,e.calculado_at,nivel,0).catch(function() {});
      });
      clearTimeout(sondeoEstado);
      if (pendientes) sondeoEstado = setTimeout(function () { if (!document.hidden) cargarInventarioMatches(); },5000);
    } catch (e) { if (revision !== revisionMatches) return; console.error('Error al cargar coincidencias:',e); errorMatches = true; pintar(); }
  }
  form.elements.estado.addEventListener('change',function () {
    if (actualizandoUbicacion) return;
    municipiosElegidos = []; coloniasElegidas = []; refrescarUbicacion();
  });
  form.elements.municipio.addEventListener('change',function () {
    if (actualizandoUbicacion || !this.value) return;
    if (!municipiosElegidos.includes(this.value)) municipiosElegidos.push(this.value);
    coloniasElegidas = coloniasElegidas.filter(function(c) { return municipiosElegidos.includes(c.municipio); });
    refrescarUbicacion();
  });
  form.elements.colonias.addEventListener('change',function () {
    if (actualizandoUbicacion || !this.value) return;
    var colonia = JSON.parse(this.value);
    if (!coloniasElegidas.some(function(c) { return c.estado === colonia.estado && c.municipio === colonia.municipio && c.colonia === colonia.colonia; })) coloniasElegidas.push(colonia);
    refrescarUbicacion();
  });
  form.elements.operacion.addEventListener('change', actualizarPrecios);
  ['recamaras_min','banos_min','estacionamientos_min','superficie_min'].forEach(function (key) {
    var input = form.elements[key], caja = document.createElement('div'); caja.className = 'cantidad';
    input.setAttribute('data-kw-no','');
    input.parentNode.insertBefore(caja,input); caja.append(input);
    [-1,1].forEach(function (signo) {
      var btn = document.createElement('button'); btn.type = 'button'; btn.textContent = signo < 0 ? '−' : '+';
      btn.setAttribute('aria-label', (signo < 0 ? 'Disminuir ' : 'Aumentar ') + input.parentNode.parentNode.firstChild.textContent);
      btn.addEventListener('click', function () {
        if (ocupado) return;
        var paso = key === 'banos_min' ? .5 : key === 'superficie_min' ? 10 : 1;
        input.value = Math.max(0,Math.min(Number(input.max),Math.round(((Number(input.value)||0)+signo*paso)*100)/100));
        input.dispatchEvent(new Event('change',{bubbles:true}));
      });
      if (signo < 0) caja.prepend(btn); else caja.append(btn);
    });
  });
  function avisar(texto, error) { mensaje.textContent = texto; mensaje.classList.toggle('error', Boolean(error)); }
  function resetear() {
    form.reset(); editando = null; municipiosElegidos = []; coloniasElegidas = [];
    etiquetas = []; entradaEtiqueta.value = ''; pintarEtiquetas();
    document.getElementById('titulo-formulario').textContent = 'Nuevo perfil';
    guardar.textContent = 'Guardar perfil'; nuevo.textContent = 'Limpiar';
    actualizarPrecios(); refrescarUbicacion();
    form.elements.operacion.dispatchEvent(new Event('change'));
    form.elements.moneda.dispatchEvent(new Event('change'));
  }
  function datos() {
    agregarEtiqueta();
    var d = {};
    textos.forEach(function (key) { d[key] = form.elements[key].value.trim(); });
    numeros.forEach(function (key) { var valor = form.elements[key].value.replace(/,/g,''); d[key] = valor === '' ? null : Number(valor); });
    d.tipos = Array.from(form.querySelectorAll('input[name=tipos]:checked')).map(function (input) { return input.value; });
    d.municipios = municipiosElegidos.slice(); d.colonias_seleccionadas = coloniasElegidas.slice();
    d.municipio = municipiosElegidos[0] || ''; d.colonias = coloniasElegidas.length === 1 ? coloniasElegidas[0].colonia : '';
    d.umbral_match = Math.max(80,d.umbral_match || 80);
    d.avisos_campana = true;
    d.avisos_correo = form.elements.avisos_correo ? form.elements.avisos_correo.checked : true;
    if (d.operacion === 'renta') d.precio_min = null;
    if (!d.telefono && !d.correo) throw new Error('Registra al menos un teléfono o correo del cliente.');
    if (d.nombre.length < 2 || d.estado.length < 2) throw new Error('Completa el nombre y el estado.');
    if (!d.tipos.length) throw new Error('Selecciona al menos un tipo de inmueble.');
    if (d.municipios.length > 50 || d.colonias_seleccionadas.length > 200) throw new Error('Selecciona hasta 50 municipios y 200 colonias por perfil.');
    if (!Number.isFinite(d.precio_max) || d.precio_max <= 0 || d.precio_max > 100000000000) throw new Error('Ingresa un presupuesto máximo válido, mayor que cero.');
    if (d.precio_min !== null && (!Number.isFinite(d.precio_min) || d.precio_min < 0 || d.precio_min > 100000000000)) throw new Error('Ingresa un presupuesto mínimo válido.');
    if (d.precio_min !== null && d.precio_min > d.precio_max) throw new Error('El presupuesto mínimo no puede superar al máximo.');
    return d;
  }
  function agregarTexto(padre, tag, texto) { var el = document.createElement(tag); el.textContent = texto; padre.append(el); return el; }
  function pintarPropiedad(resultado, padre, cliente) {
    var p = resultado.propiedad, match = resultado.match;
    var card = document.createElement('article'); card.className = 'match-prop';
    var tono = Math.max(0,Math.min(120,(match.porcentaje-50)*2.4));
    card.style.setProperty('--match-color','hsl(' + tono + ', 58%, 40%)');
    var foto = document.createElement('div'); foto.className = 'match-foto';
    var enlace = p.enlace_kw || 'https://www.kwmexico.mx/propiedades/' + encodeURIComponent(p.fuente_id);
    enlace = window.kwSitioAsesor.personalizar(enlace,sitioAsesor);
    var link = document.createElement('a'); link.href = enlace; link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', p.titulo || 'Ver propiedad');
    var original = p.imagenes && p.imagenes[0], urlFoto = p.miniatura_url || original;
    if (urlFoto && /^https:\/\//i.test(urlFoto)) { var img = document.createElement('img'); img.src = urlFoto; img.loading = 'lazy'; img.decoding = 'async'; img.alt = p.titulo || ''; img.addEventListener('error',function () { if (original && img.src !== original) img.src = original; else { img.remove(); agregarTexto(link,'span','Foto no disponible'); } }); link.append(img); }
    else agregarTexto(link,'span','Foto no disponible');
    foto.append(link); window.kwCompradorAcciones.agregar(foto,p,function() { return window.kwSitioAsesor.personalizar(p.enlace_kw || enlace,sitioAsesor); }); var badge = agregarTexto(foto,'span',p.operacion === 'renta' ? 'Renta' : 'Venta'); badge.className = 'match-badge';
    agregarTexto(foto,'span',match.categoria === 'fuertes' ? match.porcentaje + '% compatible' : 'Alternativa').className = 'match-score';
    var body = document.createElement('div'); body.className = 'match-body';
    var precio = agregarTexto(body,'div',Number(p.precio) > 0 ? new Intl.NumberFormat('es-MX',{style:'currency',currency:p.moneda || 'MXN',maximumFractionDigits:0}).format(p.precio) : 'Precio a consultar'); precio.className = 'match-precio';
    var titulo = agregarTexto(body,'a',p.titulo); titulo.className = 'match-titulo'; titulo.style.display = 'block'; titulo.href = enlace; titulo.target = '_blank'; titulo.rel = 'noopener noreferrer';
    titulo.title = p.titulo || 'Ver propiedad';
    agregarTexto(body,'div',[p.colonia,p.municipio].filter(Boolean).join(', ')).className = 'match-ubic';
    if (match.categoria === 'zonas_cercanas' && p.distancia_km != null) agregarTexto(body,'div','Aprox. ' + Number(p.distancia_km).toFixed(1) + ' km de una zona elegida').className = 'match-ubic';
    agregarTexto(body,'div',[p.recamaras != null ? p.recamaras + ' rec.' : '',p.banos != null ? p.banos + ' baños' : '',p.m2_construccion ? p.m2_construccion + ' m²' : p.m2_terreno ? p.m2_terreno + ' m²' : ''].filter(Boolean).join(' · ')).className = 'match-datos';
    var pie = document.createElement('div'); pie.className = 'match-pie'; agregarTexto(pie,'span',p.market_center || ''); var autor = agregarTexto(pie,/^\d+$/.test(p.asesor_kw_id || '') ? 'a' : 'span',p.asesor_nombre || '');
    if (autor.tagName === 'A') { autor.href = 'https://kw.com/es-419/agent/' + encodeURIComponent(String(p.asesor_nombre || '').toLowerCase().replace(/[^a-z0-9]+/g,'-')) + '/' + p.asesor_kw_id; autor.target = '_blank'; autor.rel = 'noopener noreferrer'; } body.append(pie);
    var interior = document.createElement('div'); interior.className = 'match-giro';
    var frente = document.createElement('div'); frente.className = 'match-frente';
    var desglose = document.createElement('div'); desglose.className = 'match-atras'; desglose.inert = true;
    var encabezadoCompatibilidad=document.createElement('div');encabezadoCompatibilidad.className='match-desglose-head';desglose.append(encabezadoCompatibilidad);
    agregarTexto(encabezadoCompatibilidad,'h3',match.categoria === 'fuertes' ? 'Compatibilidad' : 'Alternativa');
    if(match.categoria === 'fuertes' && Number.isFinite(Number(match.porcentaje))){
      var porcentaje=Math.max(0,Math.min(100,Number(match.porcentaje)));
      agregarTexto(encabezadoCompatibilidad,'strong',porcentaje+'%').className='match-desglose-score';
      var barra=document.createElement('div');barra.className='match-desglose-barra';barra.setAttribute('role','meter');barra.setAttribute('aria-label','Compatibilidad');barra.setAttribute('aria-valuemin','0');barra.setAttribute('aria-valuemax','100');barra.setAttribute('aria-valuenow',String(porcentaje));var avance=document.createElement('span');avance.style.width=porcentaje+'%';barra.append(avance);encabezadoCompatibilidad.append(barra);
    }
    var detalleCriterios = document.createElement('div'); detalleCriterios.className = 'match-criterios'; desglose.append(detalleCriterios);
    window.kwCompradorResumen(cliente,p,match.criterios).forEach(function (c) {
      var grupo = document.createElement('div'); grupo.className = 'criterio-resumen';
      var icono=document.createElement('span');icono.className='criterio-icono';icono.setAttribute('aria-hidden','true');
      var trazos={Presupuesto:'<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>',Zona:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',Cercanía:'<circle cx="12" cy="12" r="8"/><path d="m15 9-2 4-4 2 2-4Z"/>',Características:'<path d="M3 18v-7h18v7M3 15h18M5 11V6h14v5M9 8v3M15 8v3"/>',Tamaño:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 7h10v10M17 7 7 17"/>'};
      icono.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(trazos[c.nombre]||'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>')+'</svg>';
      var contenido=document.createElement('div');agregarTexto(contenido,'strong',c.nombre);agregarTexto(contenido,'p',c.detalle);grupo.append(icono,contenido);detalleCriterios.append(grupo);
    });
    var ver = agregarTexto(body,'button','Ver compatibilidad'); ver.type = 'button'; ver.className = 'match-ver';
    var volver = agregarTexto(desglose,'button','Ver propiedad'); volver.type = 'button'; volver.className = 'match-ver';
    function girar(atras) {
      card.classList.toggle('girada',atras); frente.inert = atras; desglose.inert = !atras;
      frente.setAttribute('aria-hidden',String(atras)); desglose.setAttribute('aria-hidden',String(!atras));
      (atras ? volver : ver).focus({preventScroll:true});
    }
    ver.addEventListener('click',function () { girar(true); }); volver.addEventListener('click',function () { girar(false); });
    desglose.setAttribute('aria-hidden','true'); frente.append(foto,body); interior.append(frente,desglose); card.append(interior); padre.append(card);
  }
  function pintar() {
    lista.replaceChildren();
    if (!perfiles.length) agregarTexto(lista, 'p', 'Todavía no tienes perfiles. Crea el primero con el formulario.');
    var tabla = document.createElement('div'); tabla.className = 'clientes-tabla'; tabla.setAttribute('aria-label','Mis clientes');
    var tbody = document.createElement('div'); tabla.append(tbody); if (perfiles.length) lista.append(tabla);
    perfiles.forEach(function (p) {
      var fila = document.createElement('article'), celda = document.createElement('div'); fila.className = 'comprador-cliente'; fila.append(celda); tbody.append(fila);
      var contenedor = document.createElement('div'); contenedor.className = 'cliente';
      var card = document.createElement('div'); card.className = 'cliente-info';
      var identidad = document.createElement('div'); identidad.className = 'cliente-identidad'; card.append(identidad);
      var nombreCliente = agregarTexto(identidad,'h3',p.nombre); nombreCliente.className = p.activo ? 'cliente-activo' : 'cliente-inactivo';
      nombreCliente.setAttribute('aria-label',p.nombre + (p.activo ? ', búsqueda activa' : ', búsqueda inactiva'));
      function iconoDato(nombre) {
        var icono=document.createElement('span');icono.className='cliente-dato-icono';icono.setAttribute('aria-hidden','true');
        var trazos={telefono:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 3 5.2 2 2 0 0 1 5 3h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.9L8.5 10.8a16 16 0 0 0 4.7 4.7l1.4-1.4a2 2 0 0 1 1.9-.6l2.8.5a2 2 0 0 1 1.7 2Z"/>',correo:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',ubicacion:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>'};
        icono.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+trazos[nombre]+'</svg>';return icono;
      }
      [[p.telefono,'telefono'],[p.correo,'correo']].forEach(function(dato){
        if(!dato[0])return;var contacto=document.createElement('span');contacto.className='cliente-contacto';contacto.append(iconoDato(dato[1]));agregarTexto(contacto,'span',dato[0]);identidad.append(contacto);
      });
      var resumen=document.createElement('div');resumen.className='cliente-resumen';card.append(resumen);
      var etiquetasCliente = document.createElement('div'); etiquetasCliente.className = 'cliente-etiquetas';
      var monto = new Intl.NumberFormat('es-MX', { style: 'currency', currency: p.moneda, maximumFractionDigits: 0 });
      resumen.append(etiquetasCliente);
      [p.operacion === 'venta' ? 'Compra' : 'Renta',p.tipos.join(', '),
        (p.precio_min == null ? 'Hasta ' : monto.format(p.precio_min) + ' a ') + monto.format(p.precio_max) + ' ' + p.moneda]
        .filter(Boolean).forEach(function (texto) { agregarTexto(etiquetasCliente,'span',texto).className = 'cliente-etiqueta'; });
      var zonas=window.kwCompradorMatches.zonas(p);
      var detalleZona=[zonas.municipios.join(', '),zonas.colonias.map(function(c){return c.colonia+(c.municipio?' ('+c.municipio+')':'');}).join(', ')].filter(Boolean).join(' · ');
      if(p.estado||detalleZona){var ubicacion=document.createElement('div');ubicacion.className='cliente-ubicacion';ubicacion.append(iconoDato('ubicacion'));var textoZona=document.createElement('span');if(p.estado)agregarTexto(textoZona,'span',p.estado).className='cliente-entidad';if(p.estado&&detalleZona)textoZona.append(document.createTextNode(' · '));textoZona.append(document.createTextNode(detalleZona));ubicacion.append(textoZona);resumen.append(ubicacion);}
      var requisitos=[p.recamaras_min?p.recamaras_min+' recámaras':'',p.banos_min?p.banos_min+' baños':'',p.estacionamientos_min?p.estacionamientos_min+' estacionamientos':'',p.superficie_min?p.superficie_min+' m² mínimo':'',p.notas].filter(Boolean).join(' · ');
      if(requisitos)agregarTexto(resumen,'div',requisitos).className='cliente-requisitos';
      var acciones = document.createElement('div'); acciones.className = 'acciones';
      var estadoGuardado = estadosServidor.get(p.id), listo = p.activo && estadoGuardado && (!estadoGuardado.pendiente || (estadoGuardado.calculado_at && estadoGuardado.motivo === 'inventario'));
      var coincidencias = [];
      var fuertes = listo ? Number(estadoGuardado.niveles[80] || 0) : 0;
      var alternativas = listo ? Math.max(0,estadoGuardado.total - fuertes) : 0;
      var desplegar = agregarTexto(acciones,'button',!p.activo ? 'Búsqueda pausada' : listo ? fuertes + ' compatibles' + (alternativas ? ' · ' + alternativas + ' alternativas' : '') : errorMatches ? 'Reintentar' : ''); desplegar.type = 'button'; desplegar.className = 'btn-coincidencias'; desplegar.disabled = !listo && !errorMatches; desplegar.setAttribute('aria-expanded','false'); if (!listo && !errorMatches && p.activo) animacionCarga(desplegar,true);
      if(listo){desplegar.replaceChildren();agregarTexto(desplegar,'span',fuertes+' compatibles').className='cliente-compatibles-cantidad';if(alternativas)agregarTexto(desplegar,'span',alternativas+' alternativas').className='cliente-alternativas-cantidad';desplegar.setAttribute('aria-label',fuertes+' compatibles'+(alternativas?', '+alternativas+' alternativas':''));}
      var filaMatches = document.createElement('section'), celdaMatches = document.createElement('div'); filaMatches.className = 'comprador-coincidencias'; filaMatches.hidden = true; filaMatches.id = 'coincidencias-' + p.id; filaMatches.append(celdaMatches); fila.append(filaMatches); desplegar.setAttribute('aria-controls',filaMatches.id);
      var externos=[],refrescarExternos=null;
      var abrirExternos = window.kwCompradorExterno ? window.kwCompradorExterno.preparar(filaMatches,acciones,p.id,function(filas){externos=filas;if(refrescarExternos)refrescarExternos();}) : null;
      if(abrirExternos && p.activo && !listo){desplegar.disabled=false;desplegar.setAttribute('aria-label','Ver coincidencias');desplegar.title='Ver coincidencias';}
      var animacionPanel=null, cuadroPanel=0;
      function transicionPanel(abrir,inmediata) {
        var estilo=getComputedStyle(filaMatches),oculto=filaMatches.hidden;
        var inicio={height:oculto?'0px':filaMatches.getBoundingClientRect().height+'px',paddingTop:oculto?'0px':estilo.paddingTop,paddingBottom:oculto?'0px':estilo.paddingBottom,borderTopWidth:oculto?'0px':estilo.borderTopWidth,opacity:oculto?0:estilo.opacity};
        cancelAnimationFrame(cuadroPanel);if(animacionPanel){animacionPanel.cancel();animacionPanel=null;}
        filaMatches.hidden=false;filaMatches.inert=!abrir;filaMatches.dataset.despliegue=abrir?'abriendo':'cerrando';
        if(!abrir&&filaMatches.contains(document.activeElement))desplegar.focus({preventScroll:true});
        if(inmediata||matchMedia('(prefers-reduced-motion: reduce)').matches||!filaMatches.animate){filaMatches.hidden=!abrir;filaMatches.style.overflow='';delete filaMatches.dataset.despliegue;return;}
        cuadroPanel=requestAnimationFrame(function(){
          if(!filaMatches.isConnected)return;
          var final=getComputedStyle(filaMatches);
          var destino=abrir?{height:(filaMatches.scrollHeight+parseFloat(final.borderTopWidth||0))+'px',paddingTop:final.paddingTop,paddingBottom:final.paddingBottom,borderTopWidth:final.borderTopWidth,opacity:1}:{height:'0px',paddingTop:'0px',paddingBottom:'0px',borderTopWidth:'0px',opacity:0};
          filaMatches.style.overflow='hidden';
          var animacion=filaMatches.animate([inicio,destino],{duration:260,easing:'cubic-bezier(.22,.61,.36,1)',fill:'both'});animacionPanel=animacion;
          animacion.onfinish=function(){if(animacionPanel!==animacion)return;filaMatches.hidden=!abrir;animacion.cancel();animacionPanel=null;filaMatches.style.overflow='';delete filaMatches.dataset.despliegue;};
        });
      }
      function alternarMatches(inmediata) {
        if (errorMatches) { cargarInventarioMatches(); if(!abrirExternos)return; }
        var abrir=desplegar.getAttribute('aria-expanded')!=='true';desplegar.setAttribute('aria-expanded',String(abrir));transicionPanel(abrir,inmediata===true);
        if (abrir) { abiertos.add(p.id); if(abrirExternos) abrirExternos(); } else abiertos.delete(p.id);
        if (!abrir || celdaMatches.childNodes.length) return;
        if(!listo)estadoGuardado={niveles:{},total:0};
        var niveles = categorias.map(function(c) { return c.nivel; });
        var vistaGuardada = vistasMatches.get(p.id) || {}, modulo = Math.max(0,niveles.indexOf(vistaGuardada.nivel)), limite = vistaGuardada.offset || 0;
        var tabs = document.createElement('div'); tabs.className = 'match-niveles'; tabs.setAttribute('aria-label','Filtrar por compatibilidad'); var toolbar = document.createElement('div'); toolbar.className = 'match-toolbar'; celdaMatches.append(toolbar); toolbar.append(tabs);
        var botones = niveles.map(function (nivel,indice) {
          var boton = agregarTexto(tabs,'button',categorias[indice].titulo + ' · ' + (estadoGuardado.niveles[nivel] || 0)); boton.type = 'button';
          boton.addEventListener('click',function () { modulo = indice; limite = 0; pagina(); }); return boton;
        });
        var nav = document.createElement('div'); nav.className = 'match-paginacion'; toolbar.append(nav);
        var estadoPagina = agregarTexto(nav,'p',''); estadoPagina.setAttribute('role','status');
        var controles = document.createElement('div'); controles.className = 'acciones'; nav.append(controles);
        var anterior = agregarTexto(controles,'button','‹'), siguiente = agregarTexto(controles,'button','›'); anterior.type = siguiente.type = 'button'; anterior.setAttribute('aria-label','Propiedades anteriores'); siguiente.setAttribute('aria-label','Más propiedades');
        [anterior,siguiente].forEach(function(b,i) {
          b.replaceChildren();
          var svg = document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
          var path = document.createElementNS('http://www.w3.org/2000/svg','path'); path.setAttribute('d',i ? 'm9 5 7 7-7 7' : 'm15 5-7 7 7 7');
          svg.append(path); b.append(svg);
        });
        var grid = document.createElement('div'); grid.className = 'matches-grid'; var carrusel = document.createElement('div'); carrusel.className = 'match-carrusel'; celdaMatches.append(carrusel); carrusel.append(anterior,grid,siguiente);
        var solicitudPagina = 0, porPagina = 1;
        function capacidad() { return Math.max(1,Math.floor((grid.clientWidth+12)/252)); }
        function cantidadGrupo(nivel){return Number(estadoGuardado.niveles[nivel]||0)+(nivel===80?externos.length:0);}
        function actualizarFlechas() {
          if (grid.getAttribute('aria-busy') === 'true') return;
          anterior.disabled = limite === 0 && grid.scrollLeft < 2;
          siguiente.disabled = limite+porPagina >= cantidadGrupo(niveles[modulo]);
        }
        grid.addEventListener('scroll',actualizarFlechas,{passive:true});
        var observador = new ResizeObserver(function () {
          if (!grid.isConnected) { observador.disconnect(); return; }
          if (!grid.clientWidth) return;
          var nueva = capacidad();
          if (nueva !== porPagina) { limite = Math.floor(limite/nueva)*nueva; pagina(); }
          else actualizarFlechas();
        }); observador.observe(grid);
        async function pagina() {
          var solicitud = ++solicitudPagina, nivel = niveles[modulo], offset = limite, cantidadKW = Number(estadoGuardado.niveles[nivel] || 0), cantidad = cantidadGrupo(nivel);
          porPagina = capacidad(); grid.style.setProperty('--match-columnas',String(porPagina));
          vistasMatches.set(p.id,{nivel:nivel,offset:offset});
          botones.forEach(function (b,i) { b.classList.toggle('seleccionado',i===modulo); b.setAttribute('aria-pressed',String(i===modulo)); });
          grid.replaceChildren();
          if (!cantidad) { grid.setAttribute('aria-busy','false'); agregarTexto(grid,'p',nivel === 80 ? 'No hay coincidencias de 80% o más que respeten tus requisitos. Puedes explorar las alternativas.' : 'No hay alternativas en este grupo.').className = 'kw-vacio'; estadoPagina.textContent = '0 propiedades'; anterior.disabled = siguiente.disabled = true; return; }
          animacionCarga(estadoPagina,true); anterior.disabled = siguiente.disabled = true; grid.setAttribute('aria-busy','true');
          for(var i=0;i<Math.min(porPagina,cantidad-offset);i++) { var skeleton = document.createElement('div'); skeleton.className = 'match-skeleton'; skeleton.setAttribute('aria-hidden','true'); grid.append(skeleton); }
          try {
            var filas = offset<cantidadKW ? await window.kwCompradorCargas.grupo(window.kwSupabase,p.id,estadoGuardado.calculado_at,nivel,offset,Math.min(porPagina,cantidadKW-offset)) : [];
            var filasExternas=nivel===80?externos.slice(Math.max(0,offset-cantidadKW),Math.max(0,offset-cantidadKW)+Math.max(0,porPagina-Math.min(porPagina,Math.max(0,cantidadKW-offset)))):[];
            if (solicitud !== solicitudPagina || !grid.isConnected) return;
            grid.replaceChildren();
            filas.forEach(function (r) { pintarPropiedad({propiedad:r.propiedad,match:{porcentaje:r.porcentaje,criterios:r.criterios,categoria:r.categoria || categorias[modulo].clave}},grid,p); });
            filasExternas.forEach(function(f){window.kwCompradorExterno.pintar(f,grid);});
            if (!filas.length && !filasExternas.length) agregarTexto(grid,'p','Estas propiedades ya no están disponibles. Las coincidencias se actualizarán automáticamente.').className = 'kw-vacio';
            estadoPagina.textContent = (offset+1) + ' a ' + (offset+filas.length+filasExternas.length) + ' de ' + cantidad;
            actualizarFlechas();
            if (offset+porPagina < cantidadKW) window.kwCompradorCargas.grupo(window.kwSupabase,p.id,estadoGuardado.calculado_at,nivel,offset+porPagina,Math.min(porPagina,cantidadKW-offset-porPagina)).catch(function () {});
          } catch (error) {
            if (solicitud !== solicitudPagina || !grid.isConnected) return;
            grid.replaceChildren(); estadoPagina.textContent = 'La carga no se completó.';
            var aviso = document.createElement('div'); aviso.className = 'match-error'; aviso.setAttribute('role','alert'); grid.append(aviso);
            agregarTexto(aviso,'p','No pudimos cargar esta página. Tu cliente y sus preferencias están guardados.');
            var reintentar = agregarTexto(aviso,'button','Volver a intentar'); reintentar.type = 'button'; reintentar.addEventListener('click',pagina);
            anterior.disabled = offset === 0; siguiente.disabled = offset+porPagina >= cantidad;
          } finally { if (solicitud === solicitudPagina) { grid.setAttribute('aria-busy','false'); actualizarFlechas(); } }
        }
        refrescarExternos=function(){botones[0].textContent=externos.length?'KW e Inmuebles24 · '+cantidadGrupo(80):categorias[0].titulo+' · '+(estadoGuardado.niveles[80]||0);if(niveles[modulo]===80)pagina();};
        anterior.addEventListener('click',function () { limite = Math.max(0,limite-porPagina); pagina(); });
        siguiente.addEventListener('click',function () { limite += porPagina; pagina(); }); pagina();
      }
      desplegar.addEventListener('click',alternarMatches);
      if (listo && abiertos.has(p.id)) alternarMatches(true);
      if (listo && perfilDesdeCorreo === p.id) {
        if (!abiertos.has(p.id)) alternarMatches(true);
        perfilDesdeCorreo = null;
        requestAnimationFrame(function () { fila.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}); });
      }
      var menu = document.createElement('details'); menu.className = 'cliente-menu'; agregarTexto(menu,'summary','⋮').setAttribute('aria-label','Acciones de ' + p.nombre);
      var opcionesMenu = document.createElement('div'); menu.append(opcionesMenu); acciones.append(menu);
      if (p.activo && estadoGuardado && estadoGuardado.ultimo_error) {
        var recuperar = agregarTexto(opcionesMenu,'button','Reintentar búsqueda'); recuperar.type = 'button';
        recuperar.addEventListener('click',async function () {
          recuperar.disabled = true;
          try { var resultado = await window.kwSupabase.functions.invoke('matches-comprador',{body:{perfil_id:p.id}}); if (resultado.error) throw resultado.error; await cargarInventarioMatches(); }
          catch (e) { avisar('No se pudo completar la búsqueda. Se reintentará automáticamente.',true); }
          finally { recuperar.disabled = false; }
        });
      }
      var editar = agregarTexto(opcionesMenu, 'button', 'Editar'); editar.type = 'button';
      editar.dataset.editarCliente = p.id;
      editar.addEventListener('click', function () {
        if (!esFormulario) { location.href = '/hub/cliente-formulario.html?id=' + encodeURIComponent(p.id); return; }
        if (ocupado) return;
        resetear(); editando = p.id;
        textos.concat(numeros).forEach(function (key) {
          var input = form.elements[key], valor = p[key] == null ? '' : p[key];
          if (input.tagName === 'SELECT' && valor && !Array.from(input.options).some(function (o) { return o.value === valor; })) input.add(new Option(valor,valor));
          input.value = key === 'precio_min' || key === 'precio_max' ? formatearPresupuesto(valor) : valor;
        });
        var zonasPerfil = window.kwCompradorMatches.zonas(p); municipiosElegidos = zonasPerfil.municipios.slice(); coloniasElegidas = zonasPerfil.colonias.slice();
        form.elements.umbral_match.value = Math.max(80,Number(p.umbral_match) || 80);
        etiquetas = String(p.notas || '').split(/[\n,;]+/).map(function (t) { return t.trim(); }).filter(Boolean); pintarEtiquetas();
        if (form.elements.avisos_correo) form.elements.avisos_correo.checked = p.avisos_correo;
        form.querySelectorAll('input[name=tipos]').forEach(function (input) { input.checked = p.tipos.includes(input.value); });
        document.getElementById('titulo-formulario').textContent = 'Editar perfil';
        guardar.textContent = 'Guardar cambios'; nuevo.textContent = 'Limpiar';
        actualizarPrecios(); refrescarUbicacion();
        form.elements.operacion.dispatchEvent(new Event('change'));
        form.elements.moneda.dispatchEvent(new Event('change')); vista(true);
        avisar(p.activo ? '' : 'Este perfil está pausado. Puedes reactivarlo en la tarjeta.'); form.elements.nombre.focus();
      });
      var pausar = agregarTexto(opcionesMenu, 'button', p.activo ? 'Pausar' : 'Reactivar'); pausar.type = 'button';
      pausar.addEventListener('click', async function () {
        if (ocupado) return;
        pausar.disabled = true;
        try {
          var res = await window.kwSupabase.from('perfiles_comprador').update({ activo: !p.activo }).eq('id', p.id).select('id,activo').single();
          if (res.error) throw res.error;
          p.activo = res.data.activo; pintar(); cargarInventarioMatches();
        } catch (error) { avisar('No se pudo cambiar el estado del perfil. Intenta de nuevo.', true); }
        finally { pausar.disabled = false; }
      });
      contenedor.append(card,acciones); celda.append(contenedor);
    });
  }
  async function cargar(adicional) {
    if (cargando) return;
    cargando = true; mas.disabled = true; if (!perfiles.length) animacionCarga(lista,false);
    try {
      var desde = adicional ? perfiles.length : 0;
      var consulta = window.kwSupabase.from('perfiles_comprador').select('*').order('created_at', { ascending: false }).order('id').range(desde, desde + 49);
      if (esFormulario && clienteEditar) consulta = consulta.eq('id',clienteEditar);
      var res = await consulta;
      if (res.error) throw res.error;
      perfiles = adicional ? perfiles.concat(res.data) : res.data;
      if (!adicional && perfilDesdeCorreo && !perfiles.some(function(p){return p.id===perfilDesdeCorreo;})) {
        const destino = await window.kwSupabase.from('perfiles_comprador').select('*').eq('id',perfilDesdeCorreo).maybeSingle();
        if (!destino.error && destino.data) perfiles.unshift(destino.data);
      }
      pintar(); mas.hidden = res.data.length < 50;
      if (!esFormulario) cargarInventarioMatches();
      if (esFormulario && clienteEditar) {
        var editarBoton = lista.querySelector('[data-editar-cliente]');
        if (editarBoton) editarBoton.click(); else avisar('El cliente no existe o no pertenece a tu cuenta.',true);
      }
    } catch (error) {
      if (!perfiles.length) lista.textContent = 'No se pudieron cargar tus perfiles. Recarga para intentar de nuevo.';
      avisar('No se pudieron cargar los perfiles. Los datos del formulario se conservan.', true);
    } finally { cargando = false; mas.disabled = false; }
  }
  form.addEventListener('submit', async function (event) {
    event.preventDefault(); if (ocupado) return;
    var payload;
    try { payload = datos(); } catch (error) { avisar(error.message, true); return; }
    ocupado = true; guardar.disabled = true; nuevo.disabled = true;
    var controles = Array.from(form.querySelectorAll('input,select,textarea')); controles.forEach(function (el) { el.disabled = true; });
    animacionCarga(guardar,true); avisar('');
    try {
      var query = window.kwSupabase.from('perfiles_comprador');
      var res = await (editando ? query.update(payload).eq('id', editando) : query.insert(payload)).select('*').single();
      if (res.error) throw res.error;
      var indice = perfiles.findIndex(function (p) { return p.id === res.data.id; });
      if (indice === -1) perfiles.unshift(res.data); else perfiles[indice] = res.data;
      // Guardar el cliente y calcular su búsqueda son operaciones distintas:
      // si el cálculo falla, el worker programado lo reintentará sin duplicar al cliente.
      window.kwSupabase.functions.invoke('matches-comprador',{body:{perfil_id:res.data.id}}).catch(function () { /* El worker programado completa el cálculo. */ });
      location.href = '/hub/perfil-comprador.html';
    } catch (error) { avisar('No se pudo guardar el perfil. Revisa tu conexión e intenta de nuevo; tus datos siguen en el formulario.', true); }
    finally {
      ocupado = false; guardar.disabled = false; nuevo.disabled = false;
      controles.forEach(function (el) { el.disabled = false; }); actualizarPrecios(); guardar.textContent = editando ? 'Guardar cambios' : 'Guardar perfil';
    }
  });
  nuevo.addEventListener('click', function () { if (!ocupado) { resetear(); avisar(''); } });
  mas.addEventListener('click', function () { cargar(true); });
  document.getElementById('abrir-cliente').addEventListener('click', function () { location.href = '/hub/cliente-formulario.html'; });
  document.getElementById('cerrar-form').addEventListener('click', function () { if (!ocupado) location.href = '/hub/perfil-comprador.html'; });
  document.addEventListener('click',function (e) { document.querySelectorAll('.cliente-menu[open]').forEach(function (menu) { if (!menu.contains(e.target)) menu.open = false; }); });
  async function cargarSitio() {
    try {
      var usuario = await (window.kwSession && window.kwSession.usuarioInicial ? window.kwSession.usuarioInicial(window.kwSupabase) : window.kwSupabase.auth.getUser());
      if (!usuario.data.user) return;
      var perfil = await (window.kwSession && window.kwSession.perfilInicial ? window.kwSession.perfilInicial(window.kwSupabase) : window.kwSupabase.from('profiles').select('sitio_web').eq('id',usuario.data.user.id).single());
      if (!perfil.error) sitioAsesor = perfil.data.sitio_web || '';
    } catch (e) { /* Sin sitio personal se conserva el enlace general. */ }
  }

  if (window.kwBusquedaIA) window.kwBusquedaIA.registrar('comprador', {
    preparar: async function(c) {
      if(ocupado)throw new Error('Espera a que termine el guardado.');
      if(!ubicaciones.length)await cargarUbicaciones();
      if(!ubicaciones.length)throw new Error('No pudimos comprobar las ubicaciones. Intenta de nuevo.');
      if(c.superficie_min>10000000)throw new Error('Revisa la superficie indicada.');
      if(c.requisitos.some(function(t){return t.length>100;}))throw new Error('Describe las características en frases más cortas.');
      return window.kwBusquedaIA.resolver(c,ubicaciones,true);
    },
    aplicar: async function(c) {
      if(ocupado)throw new Error('Espera a que termine el guardado.');
      var nuevasEtiquetas=Array.from(new Set(etiquetas.concat(c.requisitos)));
      if(nuevasEtiquetas.join('\n').length>2000)throw new Error('Las características superan 2,000 caracteres. Revisa las etiquetas.');
      ['operacion','moneda'].forEach(function(k){if(c[k]){form.elements[k].value=c[k];form.elements[k].dispatchEvent(new Event('change',{bubbles:true}));}});
      ['precio_min','precio_max','recamaras_min','banos_min','estacionamientos_min','superficie_min'].forEach(function(k){
        if(c[k]!=null){form.elements[k].value=k.indexOf('precio_')===0?formatearPresupuesto(c[k]):c[k];form.elements[k].dispatchEvent(new Event('input',{bubbles:true}));}
      });
      if(c.tipos.length)form.querySelectorAll('input[name=tipos]').forEach(function(input){input.checked=c.tipos.includes(input.value);});
      if(c.estados.length){
        form.elements.estado.value=c.estados[0];
        municipiosElegidos=c.municipios.slice();
        coloniasElegidas=c.lugares.map(function(p){return {estado:p.estado,municipio:p.municipio,colonia:p.colonia};});
        refrescarUbicacion();
      }
      etiquetas=nuevasEtiquetas;pintarEtiquetas();actualizarPrecios();
    }
  });

  function iniciar() { vista(esFormulario); if (!esFormulario || clienteEditar) cargar(false); cargarSitio(); if (esFormulario) cargarUbicaciones(); }
  if (document.documentElement.classList.contains('kw-auth-ok')) iniciar();
  else window.addEventListener('kw-auth-ready', iniciar, { once: true });
})();
