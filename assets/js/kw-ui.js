// Comportamiento de los componentes compartidos (ver kw-base.css?v=20261030kwred).
//
// Se incluye al final del <body>, después del contenido:
//
//   <script src="/assets/js/kw-ui.js"></script>
//
// Hace tres cosas, solas, sin que la página tenga que llamar a nada:
//
//   1. Cambia cada <select> por un desplegable dibujado por nosotros.
//   2. Prende las pestañas con la pastilla que se desliza.
//   3. Mantiene marcados los chips de opción (radio y casilla).
//
// La regla que se respeta en todo el archivo: el elemento original
// nunca se quita. El <select> sigue ahí (invisible) guardando el valor
// y disparando "change", y los <input type="radio"> siguen siendo los
// que mandan. Por eso el código que ya existía en cada página no se
// entera de nada: sigue leyendo .value y escuchando onchange igual que
// siempre. Y si este archivo no carga, la página se ve más simple pero
// funciona completa.

(function (global) {
  'use strict';

  var FLECHA = '<svg class="kw-select-flecha" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  var CHECK = '<svg class="kw-select-opcion-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>';

  function esc(t) {
    var d = document.createElement('div');
    d.textContent = t == null ? '' : t;
    return d.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // ═════════════════════════════════════════════════════════════
  // Selector desplegable
  // ═════════════════════════════════════════════════════════════

  var abiertoAhora = null;   // solo un menú abierto a la vez

  function cerrarAbierto() {
    if (!abiertoAhora) return;
    abiertoAhora.classList.remove('abierto');
    var btn = abiertoAhora.querySelector('.kw-select-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    abiertoAhora = null;
  }

  // Un select dentro de un flex o un grid trae medidas puestas por la
  // página (por ejemplo "flex:1" o "grid-column:span 2"). Como el que
  // ahora ocupa ese lugar es el envoltorio, hay que pasárselas o la
  // fila se descuadra.
  function heredarMedidas(select, caja) {
    var c = getComputedStyle(select);
    ['flex-grow', 'flex-shrink', 'flex-basis', 'grid-column', 'grid-row',
     'min-width', 'max-width', 'margin-bottom'].forEach(function (prop) {
      var v = c.getPropertyValue(prop);
      if (v && v !== 'auto' && v !== 'normal' && v !== '0px' && v !== 'none') {
        caja.style.setProperty(prop, v);
      }
    });
  }

  function textoDe(select) {
    var op = select.options[select.selectedIndex];
    return op ? op.textContent : '';
  }

  // Un valor vacío casi siempre es el "Todos …" de un filtro: se pinta
  // apagado para que se note de un vistazo si el filtro está puesto.
  function pintarValor(caja, select) {
    var span = caja.querySelector('.kw-select-valor');
    if (!span) return;
    span.textContent = textoDe(select);
    span.classList.toggle('vacio', select.value === '');
  }

  function pintarMenu(caja, select) {
    var menu = caja.querySelector('.kw-select-menu');
    if (!menu) return;
    menu.innerHTML = Array.prototype.map.call(select.options, function (op, i) {
      // Una opción hidden es el texto que se ve antes de elegir, no una
      // respuesta posible. El menú enseña únicamente opciones reales.
      if (op.hidden) return '';
      return '<button type="button" role="option" class="kw-select-opcion' +
        (i === select.selectedIndex ? ' elegida' : '') + '" data-i="' + i + '"' +
        ' aria-selected="' + (i === select.selectedIndex ? 'true' : 'false') + '"' +
        (op.disabled ? ' disabled' : '') + '>' +
        '<span class="kw-select-opcion-texto">' + esc(op.textContent) + '</span>' + CHECK +
      '</button>';
    }).join('');
  }

  function elegir(caja, select, i) {
    if (select.matches(':disabled')) return;
    if (i < 0 || i >= select.options.length) return;
    if (select.options[i].disabled) return;
    var cambio = select.selectedIndex !== i;
    select.selectedIndex = i;
    pintarValor(caja, select);
    pintarMenu(caja, select);
    // El "change" es lo que hace que el código de la página se entere;
    // el <select> por sí solo no lo dispara cuando se cambia por código.
    if (cambio) select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function resaltar(caja, i) {
    var ops = caja.querySelectorAll('.kw-select-opcion');
    ops.forEach(function (o) { o.classList.remove('resaltada'); });
    var op = caja.querySelector('.kw-select-opcion[data-i="' + i + '"]');
    if (op) {
      op.classList.add('resaltada');
      op.scrollIntoView({ block: 'nearest' });
    }
  }

  function indiceResaltado(caja) {
    var op = caja.querySelector('.kw-select-opcion.resaltada');
    return op ? Number(op.dataset.i) : -1;
  }

  function abrir(caja, select) {
    if (select.matches(':disabled')) return;
    cerrarAbierto();

    // Si de este lado de la pantalla ya no queda espacio abajo, el menú
    // se abre hacia arriba en vez de salirse.
    var r = caja.getBoundingClientRect();
    var abajo = window.innerHeight - r.bottom;
    caja.classList.toggle('hacia-arriba', abajo < 300 && r.top > abajo);

    pintarMenu(caja, select);
    caja.classList.add('abierto');
    caja.querySelector('.kw-select-btn').setAttribute('aria-expanded', 'true');
    abiertoAhora = caja;
    resaltar(caja, select.selectedIndex);
    acomodarAncho(caja, r);
  }

  // El menú puede ser más ancho que su campo. En una barra de filtros
  // apretada el campo mide poco y las opciones largas se partían en dos
  // renglones o no se alcanzaban a leer; abierto no hay razón para
  // limitarlo al ancho de abajo, porque va flotando encima de todo.
  //
  // Se hace aquí y no solo en el CSS porque hay que ver de qué lado cae:
  // creciendo siempre hacia la derecha, el último filtro del renglón se
  // saldría de la pantalla. Cuando no cabe, se ancla por la derecha.
  function acomodarAncho(caja, r) {
    var menu = caja.querySelector('.kw-select-menu');
    if (!menu) return;

    menu.style.left = '';
    menu.style.right = '';
    if (menu.scrollWidth <= Math.ceil(r.width)) return;

    // Lo que se pasa del ancho del campo se reparte a los dos lados, en
    // vez de crecer todo hacia la derecha: colgado de una sola orilla,
    // el menú se veía descuadrado del filtro que lo abrió.
    menu.style.right = 'auto';
    var sobra = menu.offsetWidth - r.width;
    var corrimiento = sobra / 2;

    // Y sin salirse de la pantalla por ninguno de los dos lados: si de un
    // lado no cabe, se recorre lo que se pueda y crece del otro.
    if (r.left - corrimiento < 8) corrimiento = r.left - 8;
    if (r.right + (sobra - corrimiento) > window.innerWidth - 8) {
      corrimiento = sobra - (window.innerWidth - 8 - r.right);
    }
    corrimiento = Math.max(0, Math.min(sobra, corrimiento));
    menu.style.left = (-corrimiento) + 'px';
  }

  function armarSelect(select) {
    if (select.multiple || select.dataset.kwListo) return;
    select.dataset.kwListo = '1';

    var caja = document.createElement('div');
    caja.className = 'kw-select';
    heredarMedidas(select, caja);

    select.parentNode.insertBefore(caja, select);
    caja.appendChild(select);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kw-select-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span class="kw-select-valor"></span>' + FLECHA;

    var menu = document.createElement('div');
    menu.className = 'kw-select-menu';
    menu.setAttribute('role', 'listbox');

    caja.appendChild(btn);
    caja.appendChild(menu);

    // La etiqueta del <label for="..."> sigue sirviendo para abrirlo.
    if (select.id) {
      var lbl = document.querySelector('label[for="' + select.id + '"]');
      if (lbl) lbl.addEventListener('click', function (e) { e.preventDefault(); btn.focus(); abrir(caja, select); });
    }

    pintarValor(caja, select);
    function sincronizarEstado() {
      var disabled = select.matches(':disabled');
      caja.classList.toggle('deshabilitado', disabled);
      btn.disabled = disabled;
      if (disabled && abiertoAhora === caja) cerrarAbierto();
      var etiqueta = select.labels && select.labels[0];
      var textoEtiqueta = '';
      if (etiqueta) {
        var copia = etiqueta.cloneNode(true);
        copia.querySelectorAll('select,input,textarea,button,.kw-select-menu,.kw-select-valor,svg').forEach(function (el) { el.remove(); });
        textoEtiqueta = copia.textContent.trim();
      }
      var nombre = select.getAttribute('aria-label') || textoEtiqueta || select.title;
      if (nombre) btn.setAttribute('aria-label', nombre + ': ' + textoDe(select));
    }
    sincronizarEstado();

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (caja.classList.contains('abierto')) cerrarAbierto();
      else abrir(caja, select);
    });

    menu.addEventListener('click', function (e) {
      var op = e.target.closest('.kw-select-opcion');
      if (!op) return;
      e.stopPropagation();
      elegir(caja, select, Number(op.dataset.i));
      cerrarAbierto();
      btn.focus();
    });

    btn.addEventListener('keydown', function (e) {
      var abiertoYa = caja.classList.contains('abierto');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!abiertoYa) return abrir(caja, select);
        var visibles = Array.prototype.map.call(
          caja.querySelectorAll('.kw-select-opcion:not([disabled])'),
          function (op) { return Number(op.dataset.i); });
        if (!visibles.length) return;
        var i = indiceResaltado(caja);
        var pos = visibles.indexOf(i);
        if (pos < 0) pos = e.key === 'ArrowDown' ? -1 : 0;
        pos = (pos + (e.key === 'ArrowDown' ? 1 : -1) + visibles.length) % visibles.length;
        resaltar(caja, visibles[pos]);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!abiertoYa) return abrir(caja, select);
        var sel = indiceResaltado(caja);
        if (sel >= 0) elegir(caja, select, sel);
        cerrarAbierto();
      } else if (e.key === 'Escape' && abiertoYa) {
        e.preventDefault();
        cerrarAbierto();
      } else if (e.key === 'Tab' && abiertoYa) {
        cerrarAbierto();
      }
    });

    // Las páginas rellenan sus filtros con innerHTML después de traer
    // los datos ("Todos los asesores" + uno por asesor). Si no se mira
    // ese cambio, el desplegable se queda con la lista vieja.
    new MutationObserver(function () {
      pintarValor(caja, select);
      sincronizarEstado();
      if (caja.classList.contains('abierto')) pintarMenu(caja, select);
    }).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['value', 'disabled'] });

    // Y cuando el valor lo cambia el propio código de la página.
    select.addEventListener('change', function () { pintarValor(caja, select); sincronizarEstado(); });
  }

  function armarSelects(raiz) {
    asociarEtiquetas(raiz);
    (raiz || document).querySelectorAll('select:not([data-kw-listo]):not([data-kw-no])')
      .forEach(armarSelect);
  }

  document.addEventListener('click', cerrarAbierto);
  window.addEventListener('resize', cerrarAbierto);

  // ═════════════════════════════════════════════════════════════
  // Pestañas
  // ═════════════════════════════════════════════════════════════

  function panelesDe(tabs) {
    var id = tabs.getAttribute('data-kw-tabs');
    return id ? document.getElementById(id) : tabs.parentNode.querySelector('.kw-tabpanels');
  }

  function moverIndicador(tabs) {
    var ind = tabs.querySelector('.kw-tabs-indicador');
    var act = tabs.querySelector('.kw-tab.activo');
    if (!ind || !act || !act.offsetWidth) return;
    ind.style.width = act.offsetWidth + 'px';
    ind.style.transform = 'translateX(' + (act.offsetLeft - tabs.clientLeft) + 'px)';
    ind.classList.add('listo');
  }

  function activar(tabs, nombre) {
    var botones = Array.prototype.slice.call(tabs.querySelectorAll('.kw-tab'));
    var destino = botones.findIndex(function (b) { return b.dataset.tab === nombre; });
    if (destino < 0) return;
    var actual = botones.findIndex(function (b) { return b.classList.contains('activo'); });

    botones.forEach(function (b, i) {
      b.classList.toggle('activo', i === destino);
      b.setAttribute('aria-selected', i === destino ? 'true' : 'false');
    });

    var cont = panelesDe(tabs);
    if (cont) {
      // La dirección del deslizamiento sale de hacia qué lado te
      // moviste, para que se sienta como avanzar y regresar.
      cont.dataset.dir = (actual >= 0 && destino < actual) ? 'izq' : 'der';
      cont.querySelectorAll('.kw-tabpanel').forEach(function (p) {
        // Solo los paneles de ESTAS pestañas. Un panel puede traer
        // dentro otras pestañas con sus propios paneles (Asesores, en el
        // Panel), y sin este freno las de afuera los apagaban todos al
        // cambiar de sección: el nombre de una pestaña de adentro nunca
        // coincide con el de una de afuera.
        if (p.closest('.kw-tabpanels') !== cont) return;
        p.classList.toggle('activo', p.dataset.panel === nombre);
      });
    }
    moverIndicador(tabs);
  }

  function armarTabs(tabs) {
    if (tabs.dataset.kwListo) return;
    tabs.dataset.kwListo = '1';
    tabs.setAttribute('role', 'tablist');

    var ind = document.createElement('div');
    ind.className = 'kw-tabs-indicador';
    tabs.insertBefore(ind, tabs.firstChild);

    tabs.querySelectorAll('.kw-tab').forEach(function (b) {
      b.setAttribute('role', 'tab');
      b.addEventListener('click', function () { activar(tabs, b.dataset.tab); });
    });

    var inicial = tabs.querySelector('.kw-tab.activo') || tabs.querySelector('.kw-tab');
    if (inicial) activar(tabs, inicial.dataset.tab);

    // Mientras la página está oculta (esperando la sesión) las pestañas
    // miden cero y la pastilla no sabría dónde ponerse. Al aparecer,
    // esto la reacomoda sin que nadie tenga que avisarle.
    if (global.ResizeObserver) {
      new ResizeObserver(function () { moverIndicador(tabs); }).observe(tabs);
    }
    window.addEventListener('resize', function () { moverIndicador(tabs); });
  }

  function armarTodasLasTabs(raiz) {
    (raiz || document).querySelectorAll('[data-kw-tabs]:not([data-kw-listo])').forEach(armarTabs);
  }

  // ═════════════════════════════════════════════════════════════
  // Campos de fecha y calendario propio
  // ═════════════════════════════════════════════════════════════
  // El input conserva hacia el código el valor ISO (aaaa-mm-dd), pero
  // enseña la fecha como dd/mm/aaaa. Así las pantallas no cambian cómo
  // guardan sus datos y el usuario deja de ver el calendario del navegador.

  var calendarioAbierto = null;
  var calendarioInput = null;
  var MESES_CAL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function isoFecha(f) {
    return f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') + '-' +
      String(f.getDate()).padStart(2, '0');
  }

  function leerISO(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    if (!m) return null;
    var f = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(f) ? null : f;
  }

  function fechaVisible(v) {
    var f = leerISO(v);
    return f ? String(f.getDate()).padStart(2, '0') + '/' +
      String(f.getMonth() + 1).padStart(2, '0') + '/' + f.getFullYear() : '';
  }

  function cerrarCalendario(devolverFoco) {
    if (!calendarioAbierto) return;
    calendarioAbierto.remove();
    if (calendarioInput) calendarioInput.setAttribute('aria-expanded', 'false');
    var anterior = calendarioInput;
    calendarioAbierto = null;
    calendarioInput = null;
    if (devolverFoco && anterior) anterior.focus();
  }

  function abrirCalendario(inp) {
    if (inp.disabled || inp.closest('fieldset:disabled')) return;
    if (calendarioInput === inp) return;
    cerrarCalendario(false);

    var elegida = leerISO(inp.value);
    var vista = elegida || new Date();
    vista = new Date(vista.getFullYear(), vista.getMonth(), 1);
    var caja = document.createElement('div');
    caja.className = 'kw-calendario';
    caja.setAttribute('role', 'dialog');
    caja.setAttribute('aria-label', 'Elegir fecha');
    document.body.appendChild(caja);
    // El calendario repinta sus botones al cambiar de mes. Detener aquí
    // el clic evita que llegue al listener del documento con el botón
    // anterior ya separado del DOM y parezca un clic exterior.
    caja.addEventListener('click', function (e) { e.stopPropagation(); });
    calendarioAbierto = caja;
    calendarioInput = inp;
    inp.setAttribute('aria-expanded', 'true');

    function mover(meses) {
      vista = new Date(vista.getFullYear(), vista.getMonth() + meses, 1);
      pintar();
    }

    function pintar() {
      var anio = vista.getFullYear(), mes = vista.getMonth();
      var primero = (new Date(anio, mes, 1).getDay() + 6) % 7;
      var cuantos = new Date(anio, mes + 1, 0).getDate();
      var hoy = isoFecha(new Date());
      var min = inp.getAttribute('min') || '';
      var max = inp.getAttribute('max') || '';
      var dias = '';
      for (var vacio = 0; vacio < primero; vacio++) dias += '<span class="kw-cal-vacio"></span>';
      for (var dia = 1; dia <= cuantos; dia++) {
        var valor = anio + '-' + String(mes + 1).padStart(2, '0') + '-' + String(dia).padStart(2, '0');
        var apagado = (min && valor < min) || (max && valor > max);
        dias += '<button type="button" class="kw-cal-dia' +
          (valor === hoy ? ' hoy' : '') + (valor === inp.value ? ' elegido' : '') +
          '" data-fecha="' + valor + '"' + (apagado ? ' disabled' : '') + '>' + dia + '</button>';
      }
      caja.innerHTML =
        '<div class="kw-cal-cabeza">' +
          '<button type="button" data-mover="-12" aria-label="Año anterior">«</button>' +
          '<button type="button" data-mover="-1" aria-label="Mes anterior">‹</button>' +
          '<strong>' + MESES_CAL[mes] + ' ' + anio + '</strong>' +
          '<button type="button" data-mover="1" aria-label="Mes siguiente">›</button>' +
          '<button type="button" data-mover="12" aria-label="Año siguiente">»</button>' +
        '</div>' +
        '<div class="kw-cal-semana"><span>Lu</span><span>Ma</span><span>Mi</span><span>Ju</span><span>Vi</span><span>Sá</span><span>Do</span></div>' +
        '<div class="kw-cal-dias">' + dias + '</div>' +
        '<div class="kw-cal-pie"><button type="button" data-limpiar>Limpiar</button><button type="button" data-hoy>Hoy</button></div>';

      caja.querySelectorAll('[data-mover]').forEach(function (b) {
        b.addEventListener('click', function () { mover(Number(b.dataset.mover)); });
      });
      caja.querySelectorAll('[data-fecha]').forEach(function (b) {
        b.addEventListener('click', function () {
          inp.value = b.dataset.fecha;
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
          cerrarCalendario(false);
        });
      });
      caja.querySelector('[data-hoy]').addEventListener('click', function () {
        inp.value = isoFecha(new Date());
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        cerrarCalendario(false);
      });
      caja.querySelector('[data-limpiar]').addEventListener('click', function () {
        inp.value = '';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        cerrarCalendario(false);
      });
    }

    pintar();
    var r = inp.getBoundingClientRect();
    var arriba = r.bottom + 7;
    if (arriba + caja.offsetHeight > window.innerHeight - 8 && r.top > caja.offsetHeight + 15) {
      arriba = r.top - caja.offsetHeight - 7;
    }
    caja.style.top = Math.max(8, arriba) + 'px';
    caja.style.left = Math.max(8, Math.min(r.left, window.innerWidth - caja.offsetWidth - 8)) + 'px';
  }

  function armarFecha(inp) {
    if (inp.dataset.kwFecha) return;
    inp.dataset.kwFecha = '1';
    var texto = inp.getAttribute('data-texto') || 'Elige una fecha';
    var descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    var valor = descriptor.get.call(inp);

    inp.type = 'text';
    inp.readOnly = true;
    inp.classList.add('kw-fecha-personalizada');
    inp.setAttribute('role', 'button');
    inp.setAttribute('aria-haspopup', 'dialog');
    inp.setAttribute('aria-expanded', 'false');
    inp.placeholder = texto;

    function pintarValor() {
      descriptor.set.call(inp, fechaVisible(valor));
    }
    Object.defineProperty(inp, 'value', {
      configurable: true,
      get: function () { return valor; },
      set: function (v) { valor = String(v || ''); pintarValor(); },
    });
    pintarValor();

    inp.addEventListener('click', function (e) {
      e.stopPropagation();
      if (calendarioInput === inp) cerrarCalendario(false);
      else abrirCalendario(inp);
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault(); abrirCalendario(inp);
      } else if (e.key === 'Escape') cerrarCalendario(false);
    });
  }

  function armarFechas(raiz) {
    (raiz || document).querySelectorAll('input[type="date"]:not([data-kw-fecha]):not([data-kw-no])')
      .forEach(armarFecha);
  }

  document.addEventListener('click', function (e) {
    if (calendarioAbierto && !e.target.closest('.kw-calendario')) cerrarCalendario(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') cerrarCalendario(false);
  });
  window.addEventListener('resize', function () { cerrarCalendario(false); });
  window.addEventListener('scroll', function () { cerrarCalendario(false); }, true);

  // ═════════════════════════════════════════════════════════════
  // Campos numéricos
  // ═════════════════════════════════════════════════════════════
  // Los spinners verticales del navegador cambian entre sistemas y son
  // muy pequeños. Se sustituyen por menos/más, alineados horizontalmente.
  function armarNumero(inp) {
    if (inp.dataset.kwNumero) return;
    inp.dataset.kwNumero = '1';

    var caja = document.createElement('div');
    caja.className = 'kw-numero';
    inp.parentNode.insertBefore(caja, inp);
    caja.appendChild(inp);

    var controles = document.createElement('span');
    controles.className = 'kw-numero-controles';
    controles.innerHTML =
      '<button type="button" data-restar aria-label="Disminuir">−</button>' +
      '<button type="button" data-sumar aria-label="Aumentar">+</button>';
    caja.appendChild(controles);

    function mover(sube) {
      if (inp.disabled || inp.readOnly) return;
      try {
        if(inp.dataset.kwPaso){
          var nuevo=(Number(inp.value)||0)+(sube?1:-1)*Number(inp.dataset.kwPaso);
          if(inp.min!=='')nuevo=Math.max(Number(inp.min),nuevo);
          if(inp.max!=='')nuevo=Math.min(Number(inp.max),nuevo);
          inp.value=String(Math.round(nuevo*100)/100);
        }else sube ? inp.stepUp() : inp.stepDown();
      }
      catch (e) {
        var paso = Number(inp.step) || 1;
        inp.value = (Number(inp.value) || 0) + (sube ? paso : -paso);
      }
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      inp.focus();
    }
    controles.querySelector('[data-restar]').addEventListener('click', function () { mover(false); });
    controles.querySelector('[data-sumar]').addEventListener('click', function () { mover(true); });
  }

  function armarNumeros(raiz) {
    (raiz || document).querySelectorAll('input[type="number"]:not([data-kw-numero]):not([data-kw-no])')
      .forEach(armarNumero);
  }

  // ═════════════════════════════════════════════════════════════
  // Confirmar sin salirse (el botón se voltea y pregunta)
  // ═════════════════════════════════════════════════════════════

  var confirmandoAhora = null;

  function cerrarConfirmacion() {
    if (!confirmandoAhora) return;
    confirmandoAhora.classList.remove('abierto');
    confirmandoAhora.style.width = '';
    confirmandoAhora = null;
  }

  function armarConfirmar(btn) {
    if (btn.dataset.kwListo) return;
    btn.dataset.kwListo = '1';

    var pregunta = btn.getAttribute('data-kw-confirmar') || '¿Seguro?';

    // Lo que el botón hacía se guarda para ejecutarlo hasta el "Sí".
    // Quien lo haya conectado con addEventListener no aparece aquí; para
    // esos se avisa con el evento "kw-confirmado".
    var accion = btn.onclick;
    btn.onclick = null;

    // Un botón que ocupaba todo el renglón lo debe seguir ocupando: si
    // el envoltorio se encoge a su contenido, el botón se achica y la
    // pregunta no cabe.
    var ocupabaTodo = btn.offsetWidth >= (btn.parentNode.clientWidth - 2);

    var caja = document.createElement('span');
    caja.className = 'kw-confirmar';
    if (ocupabaTodo) caja.classList.add('bloque');
    btn.parentNode.insertBefore(caja, btn);
    caja.appendChild(btn);
    btn.classList.add('kw-confirmar-frente');

    var atras = document.createElement('span');
    atras.className = 'kw-confirmar-atras';
    atras.innerHTML =
      '<span class="kw-confirmar-pregunta">' + esc(pregunta) + '</span>' +
      '<button type="button" class="kw-confirmar-si">Sí</button>' +
      '<button type="button" class="kw-confirmar-no">No</button>';
    caja.appendChild(atras);

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (btn.disabled) return;
      cerrarConfirmacion();
      confirmandoAhora = caja;

      if (ocupabaTodo) { caja.classList.add('abierto'); return; }

      // El reverso pide más ancho que el frente. Se mide con
      // "max-content" porque, al estar pegado a las cuatro orillas,
      // preguntarle su ancho a secas devuelve el del frente.
      var ancho = caja.offsetWidth;
      caja.style.width = ancho + 'px';
      // Se le suelta la orilla derecha mientras se mide; pegado a las
      // cuatro, el ancho que reporta es el del frente.
      atras.style.width = 'max-content';
      atras.style.right = 'auto';
      var necesita = atras.offsetWidth + 2;
      atras.style.width = '';
      atras.style.right = '';
      // Nunca más ancho que donde vive: en celular una pregunta larga
      // se salía de la pantalla y empujaba la página de lado.
      var tope = caja.parentNode ? caja.parentNode.clientWidth : necesita;
      requestAnimationFrame(function () {
        caja.style.width = Math.min(Math.max(ancho, necesita), tope) + 'px';
        caja.classList.add('abierto');
      });
    });

    atras.querySelector('.kw-confirmar-no').addEventListener('click', function (e) {
      e.stopPropagation();
      cerrarConfirmacion();
    });

    atras.querySelector('.kw-confirmar-si').addEventListener('click', function (e) {
      e.stopPropagation();
      cerrarConfirmacion();
      if (accion) accion.call(btn, e);
      btn.dispatchEvent(new CustomEvent('kw-confirmado', { bubbles: true }));
    });
  }

  function armarConfirmaciones(raiz) {
    (raiz || document).querySelectorAll('[data-kw-confirmar]:not([data-kw-listo])')
      .forEach(armarConfirmar);
  }

  document.addEventListener('click', cerrarConfirmacion);

  // ═════════════════════════════════════════════════════════════
  // Chips de opción (radio y casilla)
  // ═════════════════════════════════════════════════════════════
  // Para los navegadores que todavía no entienden :has(), que es quien
  // pinta el chip elegido desde el CSS.

  function pintarChips(raiz) {
    (raiz || document).querySelectorAll('.kw-chip input').forEach(function (input) {
      var chip = input.closest('.kw-chip');
      if (chip) chip.classList.toggle('elegido', input.checked);
    });
  }

  document.addEventListener('change', function (e) {
    if (e.target.closest && e.target.closest('.kw-chip')) pintarChips();
  });

  // ═════════════════════════════════════════════════════════════
  // Cerrar modales con animación
  // ═════════════════════════════════════════════════════════════
  // Cada página prende y apaga sus modales con style.display, así que
  // la salida no puede ser una transition: hay que esperar a que la
  // animación termine y hasta entonces esconderlo. Esto lo hace por
  // todas, para no repetir el mismo setTimeout en cada pantalla.

  function cerrarModal(el, despues) {
    var caja = typeof el === 'string' ? document.getElementById(el) : el;
    if (!caja || caja.style.display === 'none') return;

    function terminar() {
      caja.classList.remove('cerrando');
      caja.style.display = 'none';
      if (typeof despues === 'function') despues();
    }

    caja.classList.add('cerrando');
    // Se escucha el fin de la animación en vez de contar milisegundos a
    // mano; el respaldo por tiempo es por si el navegador la salta
    // (reduce-motion, pestaña en segundo plano) y nunca avisa.
    var listo = false;
    function unaVez() { if (listo) return; listo = true; terminar(); }
    caja.addEventListener('animationend', unaVez, { once: true });
    setTimeout(unaVez, 400);
  }

  // ═════════════════════════════════════════════════════════════
  // Avisos y confirmaciones (reemplazan al alert()/confirm() del navegador)
  // ═════════════════════════════════════════════════════════════
  // El cuadro nativo no tiene nada del diseño del sitio, y en modo oscuro
  // del sistema sale negro con letras blancas sin que la página lo pida.
  // Este arma el mismo .modal-overlay/.modal-box/.modal-actions que ya
  // usa cada página a mano para sus confirmaciones, pero por JS, para no
  // repetir el HTML del modal en cada pantalla nueva.

  var numeroAviso = 0;
  function avisoBase(mensaje, opciones) {
    var origen = document.activeElement;
    var idAviso = 'kw-aviso-' + (++numeroAviso);
    opciones = opciones || {};
    return new Promise(function (resolver) {
      var overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.style.display = 'flex';

      var caja = document.createElement('div');
      caja.className = 'modal-box';
      caja.setAttribute('role', 'alertdialog');
      caja.setAttribute('aria-modal', 'true');
      caja.setAttribute('aria-label', opciones.titulo || (opciones.esConfirmacion ? 'Confirmación' : 'Aviso'));
      caja.setAttribute('aria-describedby', idAviso);

      if (opciones.titulo) {
        var h3 = document.createElement('h3');
        h3.textContent = opciones.titulo;
        caja.appendChild(h3);
      }

      var p = document.createElement('p');
      p.className = 'kw-aviso-msg';
      p.id = idAviso;
      p.textContent = mensaje;
      caja.appendChild(p);

      var acciones = document.createElement('div');
      acciones.className = 'modal-actions';

      var resuelto = false;
      function cerrar(valor) {
        if (resuelto) return;
        resuelto = true;
        document.removeEventListener('keydown', porTecla);
        cerrarModal(overlay, function () { overlay.remove(); });
        if (origen && origen.isConnected && origen.focus) origen.focus({preventScroll:true});
        resolver(valor);
      }

      function porTecla(e) {
        if (!caja.contains(document.activeElement)) return;
        if (e.key === 'Tab') {
          e.preventDefault();
          (btnCancelar && document.activeElement === btnConfirmar ? btnCancelar : btnConfirmar).focus();
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          cerrar(opciones.esConfirmacion ? false : undefined);
        }
      }

      if (opciones.esConfirmacion) {
        var btnCancelar = document.createElement('button');
        btnCancelar.type = 'button';
        btnCancelar.className = 'btn-modal-cancelar';
        btnCancelar.textContent = opciones.textoCancelar || 'Cancelar';
        btnCancelar.addEventListener('click', function () { cerrar(false); });
        acciones.appendChild(btnCancelar);
      }

      var btnConfirmar = document.createElement('button');
      btnConfirmar.type = 'button';
      btnConfirmar.className = 'btn-modal-confirmar';
      btnConfirmar.textContent = opciones.textoConfirmar || (opciones.esConfirmacion ? 'Confirmar' : 'Aceptar');
      btnConfirmar.addEventListener('click', function () { cerrar(opciones.esConfirmacion ? true : undefined); });
      acciones.appendChild(btnConfirmar);

      caja.appendChild(acciones);
      overlay.appendChild(caja);

      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) cerrar(opciones.esConfirmacion ? false : undefined);
      });

      document.body.appendChild(overlay);
      document.addEventListener('keydown', porTecla);
      (btnCancelar || btnConfirmar).focus();
    });
  }

  function kwAlert(mensaje, opciones) {
    return avisoBase(mensaje, Object.assign({}, opciones, { esConfirmacion: false }));
  }

  function kwConfirm(mensaje, opciones) {
    return avisoBase(mensaje, Object.assign({}, opciones, { esConfirmacion: true }));
  }

  // Los iconitos que acompañan a cada dato dentro de una tarjeta.
  // Van aquí y no en cada página porque son los mismos en todas.
  var TRAZO = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"';
  var ICONOS = {
    persona: '<svg ' + TRAZO + '><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    correo: '<svg ' + TRAZO + '><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg>',
    telefono: '<svg ' + TRAZO + '><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    calendario: '<svg ' + TRAZO + '><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    reloj: '<svg ' + TRAZO + '><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    etiqueta: '<svg ' + TRAZO + '><path d="M20.59 13.41 12 22l-9-9V3h10l7.59 7.59a2 2 0 0 1 0 2.82z"/><path d="M7 7h.01"/></svg>',
    documento: '<svg ' + TRAZO + '><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>',
    escudo: '<svg ' + TRAZO + '><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    ojo: '<svg ' + TRAZO + '><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    maletin: '<svg ' + TRAZO + '><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>',
    palomita: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    flecha: '<svg class="kw-fila-flecha" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  };

  // ── Lista de tarjetas que se abren ─────────────────────────────
  // Picar el renglón lo abre o lo cierra, y solo queda uno abierto a
  // la vez: si se abren todos la lista se estira de golpe y se pierde
  // el lugar donde uno iba leyendo.
  function acordeon(raiz) {
    var cont = raiz || document;
    var cabezas = cont.querySelectorAll('.kw-fila-cabeza');
    for (var i = 0; i < cabezas.length; i++) {
      (function (btn) {
        if (btn.dataset.kwAcordeon) return;
        btn.dataset.kwAcordeon = '1';
        btn.setAttribute('aria-expanded', 'false');
        btn.addEventListener('click', function () {
          var fila = btn.closest('.kw-fila');
          if (!fila) return;
          var seAbre = !fila.classList.contains('abierta');
          var abiertas = cont.querySelectorAll('.kw-fila.abierta');
          for (var j = 0; j < abiertas.length; j++) {
            abiertas[j].classList.remove('abierta');
            var c = abiertas[j].querySelector('.kw-fila-cabeza');
            if (c) c.setAttribute('aria-expanded', 'false');
          }
          fila.classList.toggle('abierta', seAbre);
          btn.setAttribute('aria-expanded', seAbre ? 'true' : 'false');
        });
      })(cabezas[i]);
    }
  }

  // ── Pantalla de "abriendo…" ────────────────────────────────────
  // Las acciones rapidas no muestran un velo ni esperan una animacion.

  function cargando(texto) {
    var velo = document.createElement('div');
    velo.className = 'kw-cargando-pantalla';
    velo.setAttribute('role', 'status');
    velo.setAttribute('aria-live', 'polite');
    velo.setAttribute('aria-label', texto || 'Cargando');
    velo.innerHTML = '<div class="kw-loader" aria-hidden="true"><div class="circle uno"></div><div class="circle dos"></div><div class="circle tres"></div></div>';
    var cerrado = false;
    var mostrar = setTimeout(function () {
      if (!cerrado) document.body.appendChild(velo);
    }, 120);
    return function cerrar() {
      if (cerrado) return;
      cerrado = true;
      clearTimeout(mostrar);
      if (velo.parentNode) velo.parentNode.removeChild(velo);
    };
  }

  // Vuelve a disparar la animación de entrada de un elemento (quitar y
  // poner la clase a secas no basta: el navegador junta los dos cambios
  // en el mismo cuadro y no la ve reiniciarse).
  function entraDesdeAbajo(el) {
    if (!el) return;
    el.classList.remove('kw-entra-abajo');
    void el.offsetWidth;
    el.classList.add('kw-entra-abajo');
  }

  // ── Tarjetas que se pliegan ────────────────────────────────────
  // Solo hacen algo en celular: en escritorio el CSS las deja siempre
  // abiertas, así que aquí ni se escucha el clic para que la marca de
  // "abierta" no quede diciendo una cosa distinta a lo que se ve.
  var ANCHO_PLEGABLE = '(max-width: 700px)';

  function plegables(raiz) {
    var cont = raiz || document;
    var tarjetas = cont.querySelectorAll('.kw-card-plegable');
    for (var i = 0; i < tarjetas.length; i++) {
      (function (tarjeta) {
        if (tarjeta.dataset.kwPlegable) return;
        tarjeta.dataset.kwPlegable = '1';
        var btn = tarjeta.querySelector('.kw-card-head-btn');
        var cuerpo = tarjeta.querySelector('.kw-card-cuerpo > div');
        if (!btn) return;

        function pintar() {
          var enCelular = window.matchMedia(ANCHO_PLEGABLE).matches;
          btn.setAttribute('aria-expanded',
            (!enCelular || tarjeta.classList.contains('abierta')) ? 'true' : 'false');
        }

        btn.addEventListener('click', function () {
          if (!window.matchMedia(ANCHO_PLEGABLE).matches) return;
          var seAbre = !tarjeta.classList.contains('abierta');
          tarjeta.classList.toggle('abierta', seAbre);
          if (cuerpo && !seAbre) cuerpo.classList.remove('termino');
          pintar();
        });

        // Al acabar de abrirse se suelta el recorte, para que el menú de
        // un desplegable de adentro no salga cortado.
        if (cuerpo) {
          cuerpo.parentNode.addEventListener('transitionend', function (e) {
            if (e.propertyName !== 'grid-template-rows') return;
            cuerpo.classList.toggle('termino', tarjeta.classList.contains('abierta'));
          });
        }

        window.addEventListener('resize', pintar);
        pintar();
      })(tarjetas[i]);
    }
  }

  // ═════════════════════════════════════════════════════════════

  function asociarEtiquetas(raiz) {
    (raiz || document).querySelectorAll('label:not([for])').forEach(function (label) {
      if (label.querySelector('input,select,textarea')) return;
      var grupo = label.closest('.field,.acuerdo-field,.campo,.kw-campo-filtro') || label.parentElement;
      var controles = grupo.querySelectorAll('input[id]:not([type="hidden"]),select[id],textarea[id]');
      if (controles.length === 1) label.htmlFor = controles[0].id;
    });
  }

  function iniciar(raiz) {
    var principal = document.querySelector('main');
    if (principal && !document.querySelector('.kw-saltar-contenido')) {
      if (!principal.id) principal.id = 'kw-principal';
      if (!principal.hasAttribute('tabindex')) principal.tabIndex = -1;
      var salto = document.createElement('a');
      salto.className = 'kw-saltar-contenido';
      salto.href = '#' + principal.id;
      salto.textContent = 'Saltar al contenido';
      salto.onclick = function(e) { e.preventDefault(); principal.focus(); };
      document.body.prepend(salto);
    }
    asociarEtiquetas(raiz);
    plegables(raiz);
    armarSelects(raiz);
    armarFechas(raiz);
    armarNumeros(raiz);
    armarTodasLasTabs(raiz);
    armarConfirmaciones(raiz);
    pintarChips(raiz);
  }

  /* ── Colgar un menú de su botón sin que se salga de la pantalla ──
     Los menús (.kw-menu) se pegan a la derecha de su botón, que es lo
     que se quiere en escritorio. En el celular eso los saca por la
     orilla: por la derecha si el botón está a la derecha, y por la
     izquierda si está a la izquierda, así que no hay un lado bueno que
     se pueda dejar fijo en la hoja de estilos. Se mide dónde quedó y se
     corre lo que se haya salido, ni un pixel más.

     Se llama al ABRIRLO, no antes: un menú escondido no tiene medidas. */
  function colgarMenu(boton, menu) {
    if (!boton || !menu) return;
    menu.style.right = '';
    var m = menu.getBoundingClientRect();
    var margen = 10;
    var corrimiento = 0;
    if (m.left < margen) corrimiento = margen - m.left;
    else if (m.right > global.innerWidth - margen) corrimiento = (global.innerWidth - margen) - m.right;
    if (corrimiento) menu.style.right = (-corrimiento) + 'px';
  }

  /* Menús de las listas de documentos.
     Estas listas viven dentro de columnas que tienen su propio scroll y
     algunas filas entran con animación. Si el menú se queda dentro de una
     fila, cualquier transform o stacking context de un ancestro puede
     convertir un position:fixed en una coordenada relativa a otra zona.
     Al abrirlo lo colgamos temporalmente de body, lo medimos contra el
     botón y al cerrarlo lo devolvemos a su sitio para que el repintado de
     la lista no deje nodos huérfanos. */
  var listaMenuAbierto = null;

  function restaurarMenuLista(menu) {
    if (!menu) return;
    menu.hidden = true;
    var boton = menu._kwListaBoton;
    if (boton) boton.setAttribute('aria-expanded', 'false');

    var padre = menu._kwListaPadre;
    if (padre && document.documentElement.contains(padre) && menu.parentNode === document.body) {
      var siguiente = menu._kwListaSiguiente;
      if (siguiente && siguiente.parentNode === padre) padre.insertBefore(menu, siguiente);
      else padre.appendChild(menu);
    } else if (menu.parentNode === document.body && (!padre || !document.documentElement.contains(padre))) {
      menu.remove();
    }

    menu.style.top = '';
    menu.style.left = '';
    menu.style.removeProperty('position');
    menu._kwListaBoton = null;
    menu._kwListaPadre = null;
    menu._kwListaSiguiente = null;
  }

  function cerrarMenusLista() {
    document.querySelectorAll('.lista-item-menu:not([hidden])').forEach(restaurarMenuLista);
    listaMenuAbierto = null;
  }

  function colocarMenuLista(boton, menu) {
    var r = boton.getBoundingClientRect();
    var margen = 8;
    var alto = menu.offsetHeight;
    var ancho = menu.offsetWidth;
    var top = r.bottom + 6;
    if (top + alto > global.innerHeight - margen) top = r.top - alto - 6;
    top = Math.max(margen, Math.min(top, global.innerHeight - alto - margen));
    var left = r.right - ancho;
    left = Math.max(margen, Math.min(left, global.innerWidth - ancho - margen));
    menu.style.top = top + 'px';
    menu.style.left = left + 'px';
  }

  function abrirMenuLista(boton, menu) {
    if (!boton || !menu) return;
    if (listaMenuAbierto === menu && !menu.hidden) {
      cerrarMenusLista();
      return;
    }
    cerrarMenusLista();
    menu._kwListaBoton = boton;
    menu._kwListaPadre = menu.parentNode;
    menu._kwListaSiguiente = menu.nextSibling;
    document.body.appendChild(menu);
    menu.style.setProperty('position', 'fixed', 'important');
    menu.style.top = '0px';
    menu.style.left = '0px';
    menu.hidden = false;
    colocarMenuLista(boton, menu);
    listaMenuAbierto = menu;
  }

  global.kwUI = {
    iniciar: iniciar,
    colgarMenu: colgarMenu,
    abrirMenuLista: abrirMenuLista,
    cerrarMenusLista: cerrarMenusLista,
    selects: armarSelects,
    fechas: armarFechas,
    numeros: armarNumeros,
    tabs: armarTodasLasTabs,
    confirmaciones: armarConfirmaciones,
    chips: pintarChips,
    acordeon: acordeon,
    plegables: plegables,
    cargando: cargando,
    entraDesdeAbajo: entraDesdeAbajo,
    iconos: ICONOS,
    cerrarModal: cerrarModal,
    alert: kwAlert,
    confirm: kwConfirm,
    activarTab: function (nombre, tabs) {
      var t = tabs || document.querySelector('[data-kw-tabs]');
      if (t) activar(t, nombre);
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { iniciar(); });
  } else {
    iniciar();
  }
})(window);
