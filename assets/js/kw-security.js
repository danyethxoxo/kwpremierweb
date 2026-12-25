// Public configuration only. Secrets belong in Supabase Edge secrets.
(function () {
  'use strict';
  var API_ORIGIN = 'https://iloetojomzqtadkithtv.supabase.co';
  var nativeFetch = window.fetch.bind(window);
  var KWEB_ACTIVO = true;
  var KWEB_ORIGIN = 'https://kweb.com.mx';
  var HOSTS_PREMIER = ['kwpremieroficial.com', 'www.kwpremieroficial.com'];
  var HOSTS_KWEB = ['kweb.com.mx', 'www.kweb.com.mx'];
  var esKweb = HOSTS_KWEB.includes(location.hostname);
  if (esKweb && typeof document !== 'undefined') {
    function tituloKweb() {
      var titulo = document.title.trim(), anterior;
      do {
        anterior = titulo;
        titulo = titulo
          .replace(/\s*(?:[·|:\-\u2013\u2014]\s*)?(?:KW\s*Premier|KWEB)\s*$/i, '')
          .replace(/^(?:KW\s*Premier|KWEB)\s*[·|:\-\u2013\u2014]\s*/i, '').trim();
      } while (anterior !== titulo);
      if (titulo === 'Firmas Digitales') titulo = 'Firmas digitales';
      titulo = titulo || 'KWEB';
      if (document.title !== titulo) document.title = titulo;
    }
    function marcaKweb(root) {
      var selector = '#drawer .logo img, .kw-lateral-logo img, body > header .logo img, body > main.card > img.logo, #pantalla-carga > img, #kw-cargando > img';
      var images = root.matches && root.matches(selector) ? [root] : root.querySelectorAll(selector);
      images.forEach(function (img) {
        if (img.getAttribute('src') !== '/assets/img/kweb-logo-ui.png') img.setAttribute('src', '/assets/img/kweb-logo-ui.png');
        img.alt = 'KWEB';
        if (img.parentElement.hasAttribute('aria-label')) img.parentElement.setAttribute('aria-label', 'KWEB');
      });
      if (root !== document) return;
      var iconos = document.querySelectorAll('link[rel~="icon"]');
      if (!iconos.length) {
        var icono = document.createElement('link'); icono.rel = 'icon'; document.head.appendChild(icono);
        iconos = [icono];
      }
      iconos.forEach(function (icon) { icon.href = '/assets/img/kweb-favicon.png?v=20261119transparente'; icon.type = 'image/png'; icon.sizes = '64x64'; });
      var sub = document.getElementById('form-sub');
      if (sub && sub.textContent === 'Accede con tu cuenta de KW Premier.') sub.textContent = 'Accede a KWEB.';
    }
    function iniciarMarca() {
      tituloKweb();
      marcaKweb(document);
      new MutationObserver(function (changes) {
        changes.forEach(function (change) {
          change.addedNodes.forEach(function (node) {
            if (node.nodeType === 1 && (node.tagName === 'IMG' || node.childElementCount)) marcaKweb(node);
          });
        });
      }).observe(document.body, { childList: true, subtree: true });
      new MutationObserver(tituloKweb).observe(document.head, { childList: true, subtree: true, characterData: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarMarca, { once: true });
    else iniciarMarca();
  }
  function rutaSistema(path) {
    return /^\/(hub|documentos|kwpremierweb|propiedad|asesor)\//.test(path) ||
      /^\/(activar-mfa|asesores|completar-registro|gps-publico|login|micrositio|perfil|portal|propiedad|propiedades|restablecer-password)(?:\.html)?$/.test(path);
  }
  window.kwDominios = Object.freeze({ app: KWEB_ORIGIN, publico: 'https://www.kwpremieroficial.com', activo: KWEB_ACTIVO, esKweb: esKweb });
  if (KWEB_ACTIVO && HOSTS_PREMIER.includes(location.hostname) && rutaSistema(location.pathname || '/')) {
    location.replace(KWEB_ORIGIN + location.pathname + (location.search || '') + (location.hash || ''));
    return;
  }
  if (location.protocol === 'http:' &&
      HOSTS_PREMIER.concat(HOSTS_KWEB).includes(location.hostname)) {
    location.replace('https://' + location.host + location.pathname + location.search + location.hash);
  }

  // Keep the post-login destination in this tab instead of exposing it in the URL.
  if (/^\/login(?:\.html)?$/.test(location.pathname)) {
    var loginParams = new URLSearchParams(location.search);
    var loginDestination = loginParams.get('redirect');
    if (loginDestination && /^\/(?![\/\\])/.test(loginDestination) && !/[\r\n\\]/.test(loginDestination)) {
      try {
        sessionStorage.setItem('kw-login-destination', loginDestination);
        loginParams.delete('redirect');
        history.replaceState(history.state, '', '/login' + (loginParams.toString() ? '?' + loginParams : '') + location.hash);
      } catch (error) { /* Preserve the URL fallback when storage is unavailable. */ }
    }
  }
  // Canonical URLs and links on the two production sites.
  if (typeof document !== 'undefined' && HOSTS_PREMIER.concat(HOSTS_KWEB).includes(location.hostname)) {
    function cleanUrl(value) {
      var url = new URL(value, location.href);
      if (HOSTS_PREMIER.concat(HOSTS_KWEB).includes(url.hostname)) {
        url.pathname = url.pathname.replace(/\.html$/, '');
        // Tracking parameters are not part of the destination or referral.
        Array.from(url.searchParams.keys()).forEach(function (key) {
          if (/^utm_/i.test(key) || /^(fbclid|gclid|msclkid)$/i.test(key) || url.searchParams.get(key) === '') url.searchParams.delete(key);
        });
        var id = url.searchParams.get('id');
        if (['/propiedad', '/micrositio'].includes(url.pathname) && /^[a-zA-Z0-9_-]+$/.test(id || '')) {
          url.hostname = 'kweb.com.mx';
          url.pathname = (url.pathname === '/micrositio' ? '/asesor/' : '/propiedad/') + id;
          url.searchParams.delete('id');
        }
      }
      return url.href;
    }
    // Detail routes are redirected by the server before page scripts read their ID.
    if (!['/propiedad', '/propiedad.html', '/micrositio', '/micrositio.html'].includes(location.pathname)) {
      var canonical = cleanUrl(location.href);
      if (canonical !== location.href) history.replaceState(history.state, '', canonical);
    }
    function cleanLinks(root) {
      var links = Array.from(root.querySelectorAll('a[href]'));
      if (root.matches && root.matches('a[href]')) links.unshift(root);
      links.forEach(function (link) {
        var raw = link.getAttribute('href');
        if (!raw || /^(?:#|mailto:|tel:|javascript:)/i.test(raw)) return;
        var clean = cleanUrl(link.href);
        if (clean !== link.href) link.href = clean;
      });
    }
    function initCleanLinks() {
      cleanLinks(document);
      var pendingRoots = new Set();
      var frame = 0;
      new MutationObserver(function (records) {
        records.forEach(function (record) {
          if (record.type === 'attributes') pendingRoots.add(record.target);
          else record.addedNodes.forEach(function (node) { if (node.nodeType === 1) pendingRoots.add(node); });
        });
        if (!pendingRoots.size || frame) return;
        frame = requestAnimationFrame(function () {
          frame = 0;
          var roots = Array.from(pendingRoots); pendingRoots.clear();
          roots.forEach(function (root) { if (root.isConnected) cleanLinks(root); });
        });
      }).observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['href']});
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initCleanLinks, {once:true});
    else initCleanLinks();
  }

  // Passed explicitly to Supabase, never patches the browser's global fetch.
  window.kwSecureFetch = function (input, init) {
    var metodo = String((init && init.method) || (input instanceof Request && input.method) || 'GET').toUpperCase();
    if ((metodo === 'GET' || metodo === 'HEAD') && !(input instanceof Request) &&
        !(init && init.signal) && typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
      init = Object.assign({}, init, { signal: AbortSignal.timeout(20000) });
    }
    var raw = input instanceof Request ? input.url : String(input);
    var url = new URL(raw, location.href);
    if (url.origin === API_ORIGIN && url.pathname.startsWith('/rest/v1/')) {
      url.pathname = url.pathname.replace('/rest/v1/', '/functions/v1/data-gateway/');
      input = input instanceof Request ? new Request(url.href, input) : url.href;
    }
    var datosPlataforma = url.origin === API_ORIGIN && url.pathname.startsWith('/functions/v1/data-gateway/');
    var lecturaDatos = datosPlataforma && (
      /^(GET|HEAD)$/.test(metodo) ||
      (metodo === 'POST' && /^\/functions\/v1\/data-gateway\/rpc\/propiedades_inventario_(pagina|mapa|catalogo)$/.test(url.pathname))
    );
    if (datosPlataforma) {
      var cabeceras = new Headers((init && init.headers) || (input instanceof Request ? input.headers : undefined));
      cabeceras.set('x-region', 'us-west-2');
      var regional = Object.assign({}, init, { headers: cabeceras });
      var respaldo = input instanceof Request ? input.clone() : input;
      var signal = regional.signal || (input instanceof Request ? input.signal : undefined);
      function alternativa() {
        var originales = new Headers(cabeceras); originales.delete('x-region');
        return nativeFetch(respaldo, Object.assign({}, init, { headers: originales }));
      }
      // Solo lecturas: un intento alternativo ante indisponibilidad, nunca escrituras.
      return nativeFetch(input, regional).then(function (respuesta) {
        if (!lecturaDatos || ![502,503,504].includes(respuesta.status) || (signal && signal.aborted)) return respuesta;
        if (respuesta.body) respuesta.body.cancel().catch(function () {});
        return alternativa();
      }, function (error) {
        if (!lecturaDatos || (signal && signal.aborted) || error.name === 'AbortError' || error.name === 'TimeoutError') throw error;
        return alternativa();
      });
    }
    return nativeFetch(input, init);
  };
  window.kwSecurity = Object.freeze({
    escapeHtml: function (value) {
      return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    safeUrl: function (value, internalOnly) {
      try {
        var url = new URL(String(value || ''), location.origin);
        if (internalOnly) {
          if (esKweb && HOSTS_PREMIER.includes(url.hostname) && url.protocol === 'https:' && !url.username && !url.password) url = new URL(url.pathname + url.search + url.hash, location.origin);
          return url.origin === location.origin && /^https?:$/.test(url.protocol) ? url.href : '';
        }
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
      } catch (e) { return ''; }
    },
    notificationUrl: function (value, tipo) {
      const seguro = window.kwSecurity.safeUrl(value, true);
      if (!seguro) return '';
      const url = new URL(seguro);
      if (tipo === 'resena') return location.origin + '/hub/resenas.html';
      if (url.pathname.startsWith('/kwpremierweb/')) url.pathname = url.pathname.slice('/kwpremierweb'.length);
      return url.href;
    },
    validPassword: function (value) {
      return typeof value === 'string' && value.length >= 12 &&
        new TextEncoder().encode(value).length <= 72 && !/[\x00-\x1f\x7f]/.test(value);
    },
    validEmail: function (value) {
      return typeof value === 'string' && value.length <= 254 &&
        /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(value);
    },
    setupOtpInput: function (input, options) {
      if (!input || !input.parentNode) return null;
      if (input._kwOtpInput) return input._kwOtpInput;
      options = options || {};
      var length = Number(options.length || input.maxLength || 6);
      if (!Number.isInteger(length) || length < 4 || length > 8) length = 6;

      var wrapper = document.createElement('div');
      wrapper.className = 'otp-inputs';
      wrapper.setAttribute('role', 'group');
      wrapper.setAttribute('aria-label', options.label || input.getAttribute('aria-label') || 'Código de verificación');
      var cells = [];
      for (var i = 0; i < length; i += 1) {
        var cell = document.createElement('input');
        cell.className = 'otp-cell';
        cell.type = 'text';
        cell.inputMode = 'numeric';
        cell.pattern = '[0-9]*';
        cell.autocomplete = i === 0 ? 'one-time-code' : 'off';
        cell.maxLength = 1;
        cell.setAttribute('aria-label', 'Dígito ' + (i + 1) + ' de ' + length);
        cell.setAttribute('enterkeyhint', 'done');
        wrapper.appendChild(cell);
        cells.push(cell);
      }

      input.type = 'hidden';
      input.value = '';
      input.required = false;
      input.removeAttribute('autocomplete');
      input.removeAttribute('placeholder');
      input.tabIndex = -1;
      input.setAttribute('aria-hidden', 'true');
      input.setAttribute('data-otp-value', 'true');
      input.parentNode.insertBefore(wrapper, input);

      function value() {
        return cells.map(function (cell) { return cell.value; }).join('');
      }

      function sync() {
        input.value = value();
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }

      function complete() {
        var code = value();
        if (code.length === length && typeof options.onComplete === 'function') options.onComplete(code);
      }

      function setValue(raw, shouldFocus) {
        var digits = String(raw == null ? '' : raw).replace(/\D/g, '').slice(0, length);
        cells.forEach(function (cell, index) { cell.value = digits[index] || ''; });
        sync();
        if (shouldFocus) {
          var focusIndex = digits.length >= length ? length - 1 : digits.length;
          cells[focusIndex].focus();
          cells[focusIndex].select();
        }
        complete();
      }

      cells.forEach(function (cell, index) {
        cell.addEventListener('input', function () {
          var digits = cell.value.replace(/\D/g, '');
          if (digits.length > 1) {
            setValue(value().slice(0, index) + digits, true);
            return;
          }
          cell.value = digits;
          sync();
          if (digits && index < length - 1) cells[index + 1].focus();
          complete();
        });
        cell.addEventListener('paste', function (event) {
          var pasted = event.clipboardData ? event.clipboardData.getData('text') : '';
          var digits = pasted.replace(/\D/g, '');
          if (!digits) return;
          event.preventDefault();
          setValue(value().slice(0, index) + digits, true);
        });
        cell.addEventListener('keydown', function (event) {
          if (event.key === 'Backspace') {
            if (!cell.value && index > 0) {
              cells[index - 1].value = '';
              cells[index - 1].focus();
            } else {
              cell.value = '';
            }
            sync();
            event.preventDefault();
          } else if (event.key === 'Delete') {
            cell.value = '';
            sync();
            event.preventDefault();
          } else if (event.key === 'ArrowLeft' && index > 0) {
            cells[index - 1].focus();
            event.preventDefault();
          } else if (event.key === 'ArrowRight' && index < length - 1) {
            cells[index + 1].focus();
            event.preventDefault();
          } else if (event.key === 'Enter') {
            complete();
          }
        });
        cell.addEventListener('focus', function () { cell.select(); });
      });

      input._kwOtpInput = {
        focus: function () { cells[0].focus(); },
        clear: function () { setValue('', false); },
        setValue: function (raw) { setValue(raw, true); },
        value: value,
      };
      return input._kwOtpInput;
    },
    focusOtpInput: function (input) {
      if (input && input._kwOtpInput) input._kwOtpInput.focus();
      else if (input) input.focus();
    },
    clearOtpInput: function (input) {
      if (input && input._kwOtpInput) input._kwOtpInput.clear();
      else if (input) input.value = '';
    },
    authErrorMessage: function (error, context) {
      var code = String(error && (error.code || error.name || '') || '').toLowerCase();
      var raw = String(error && (error.message || error.error_description || error.error || '') || '').trim();
      var normalized = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      var yaEspanol = /^(tu |se |no |el |la |las |los |escribe |codigo|contrase|correo|demasiados|limite|espera|configura|cuenta|este enlace|sesion|metodo|configuracion|origen|servicio)/.test(normalized);
      if (yaEspanol && raw) return raw;

      if (code === 'invalid_credentials' || /invalid login credentials|invalid credentials/.test(normalized)) {
        return 'El correo o la contraseña no son correctos.';
      }
      if (code === 'email_not_confirmed' || /email not confirmed|correo.*confirm/.test(normalized)) {
        return 'Confirma tu correo electrónico antes de iniciar sesión.';
      }
      if (code === 'user_banned' || /user is banned|usuario.*bloquead/.test(normalized)) {
        return 'Esta cuenta está temporalmente bloqueada. Contacta a administración.';
      }
      if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || /rate limit|too many requests|email rate limit|demasiados intentos/.test(normalized)) {
        return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
      }
      if (code === 'same_password' || /same password|different password|nueva contrasena.*diferente/.test(normalized)) {
        return 'La nueva contraseña debe ser diferente a la anterior.';
      }
      if (code === 'weak_password' || /password.*(weak|short|characters|breached)|contrasena.*(debil|corta)/.test(normalized)) {
        return 'La contraseña no cumple con los requisitos de seguridad.';
      }
      if (code === 'otp_expired' || code === 'access_denied' || /otp.*(expired|invalid)|token.*(expired|invalid)|link.*(expired|invalid)/.test(normalized)) {
        return 'El enlace ya venció o no es válido. Solicita uno nuevo.';
      }
      if (/redirect.*(not allowed|unauthorized)|not authorized.*redirect/.test(normalized)) {
        return 'No se pudo abrir el enlace de recuperación. Contacta a administración.';
      }
      if (code === 'session_not_found' || /auth session missing|session.*(missing|not found|expired)/.test(normalized)) {
        return 'La sesión ya venció. Solicita un nuevo enlace e inténtalo otra vez.';
      }
      if (/captcha|verification failed/.test(normalized)) {
        return 'No se pudo validar la solicitud. Inténtalo nuevamente.';
      }

      var fallback = {
        login: 'No se pudo iniciar sesión. Inténtalo de nuevo.',
        recovery: 'No se pudo enviar el enlace. Inténtalo de nuevo.',
        reset: 'No se pudo actualizar la contraseña. Inténtalo de nuevo.',
        invite: 'No se pudo completar el registro. Inténtalo de nuevo.',
        mfa: 'No se pudo completar la verificación. Inténtalo de nuevo.',
      };
      return fallback[context] || 'Ocurrió un error. Inténtalo de nuevo.';
    }
  });
})();
