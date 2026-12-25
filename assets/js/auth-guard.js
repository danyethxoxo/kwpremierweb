// Guardia de sesión compartida - se incluye al inicio de cada página
// protegida junto con el cliente de Supabase (CDN). Si no hay sesión
// activa, redirige a login.html. La protección real de los datos vive
// en las políticas de RLS de Supabase, no en este script: esto solo
// evita que alguien sin sesión vea el HTML del sitio por casualidad.
//
// Pide contraseña cada 24 horas. El servidor conserva la confianza del
// dispositivo/IP mientras no transcurran cinco días sin actividad.
//
// Y pone la pantalla de carga mientras comprueba: cada página protegida
// se esconde hasta saber si hay sesión, y sin esto lo que se ve
// entretanto es un blanco.
(function () {
  // El sitio se publica en / (GitHub Pages de proyecto,
  // no dominio propio) - si eso cambia algún día, ajustar solo aquí.
  var BASE_PATH = '';
  var SUPABASE_URL = 'https://iloetojomzqtadkithtv.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_ZvaIC0_lkd6OQ0VMihOvjA_BIgpbClq';
  var ACTIVITY_KEY = 'kw_last_activity';
  var ultimaActividad = 0;
  var ultimaComprobacion = 0;
  var comprobacionPendiente = null;
  var sesionPreparada = false;
  var avisoConexion = null;
  function quitarAvisoConexion() {
    if (avisoConexion && avisoConexion.parentNode) avisoConexion.parentNode.removeChild(avisoConexion);
    avisoConexion = null;
  }

  function getDeviceToken() {
    return window.kwSession.deviceToken();
  }
  window.kwGetDeviceToken = getDeviceToken;

  // ── Pantalla de carga ──────────────────────────────────────
  // Se arma desde aquí, y no desde el HTML de cada página, para que
  // aparezca desde el primer instante y sin tener que tocar 20 archivos.
  //
  // El `visibility: visible` es a propósito: las páginas protegidas
  // esconden el body entero mientras se comprueba la sesión, y un hijo
  // sí puede volver a hacerse visible aunque su padre no lo esté.
  var capaCargando = null;
  var cargaTerminada = false;

  function montarCargando() {
    if (capaCargando) return;
    cargaTerminada = false;

    if (!document.getElementById('kw-cargando-estilo')) {
      var estilo = document.createElement('style');
      estilo.id = 'kw-cargando-estilo';
      estilo.textContent = [
        'html.kw-montando body{visibility:hidden!important}',
        '#kw-cargando{position:fixed;inset:0;z-index:9999;visibility:visible;',
        'display:flex;align-items:center;justify-content:center;',
        'background:#f6f7f9;transition:opacity 90ms ease}',
        '#kw-cargando.kw-saliendo{opacity:0;pointer-events:none}',
        '#kw-cargando img{width:150px;max-width:52vw;height:auto;display:block;',
        'animation:kw-latido 1.9s ease-in-out infinite}',
        '#kw-cargando.kw-saliendo img{animation:none;',
        'opacity:0}',
        '@keyframes kw-latido{0%,100%{opacity:0.5;transform:scale(0.97)}',
        '50%{opacity:1;transform:scale(1)}}',
        '@media (prefers-reduced-motion:reduce){#kw-cargando img{animation:none;opacity:1}}',
      ].join('');
      (document.head || document.documentElement).appendChild(estilo);
    }

    var capa = document.createElement('div');
    capa.id = 'kw-cargando';
    capa.setAttribute('role', 'status');
    capa.setAttribute('aria-label', 'Cargando');
    var esKweb = window.kwDominios ? window.kwDominios.esKweb : ['kweb.com.mx', 'www.kweb.com.mx'].includes(location.hostname);
    capa.innerHTML = '<img src="' + BASE_PATH + (esKweb ? '/assets/img/kweb-logo-ui.png" alt="KWEB' : '/assets/img/logo-kw-premier.png" alt="KW Premier') + '" />';
    capaCargando = capa;

    // Este archivo va en el <head>, así que casi siempre corre antes de
    // que exista el <body>. Se espera cuadro por cuadro a que aparezca,
    // en vez de escuchar "DOMContentLoaded": ese evento no llega si el
    // documento ya terminó de armarse, y entonces la capa nunca se
    // ponía. Si mientras tanto ya se comprobó la sesión, se abandona.
    (function poner() {
      if (cargaTerminada || capaCargando !== capa) return;
      if (document.body) { document.body.appendChild(capa); return; }
      requestAnimationFrame(poner);
    })();
  }

  function quitarCargando() {
    // Se marca aunque la capa todavía no esté puesta: la sesión se
    // comprueba rápido y puede resolverse antes de que el documento
    // termine de armarse. Sin esto, la capa se montaba después de que
    // ya se había pedido quitarla, y se quedaba puesta para siempre.
    cargaTerminada = true;
    var capa = capaCargando;
    capaCargando = null;
    if (!capa) return;
    capa.classList.add('kw-saliendo');
    setTimeout(function () { if (capa.parentNode) capa.parentNode.removeChild(capa); }, 100);
  }

  if (document.readyState === 'loading') {
    document.documentElement.classList.add('kw-montando');
    document.addEventListener('DOMContentLoaded', function () {
      requestAnimationFrame(function () {
        document.documentElement.classList.remove('kw-montando');
        if (document.documentElement.classList.contains('kw-auth-ok')) quitarCargando();
      });
    }, { once: true });
  }
  montarCargando();
  // Por si esta pantalla es lo único que llega a cargar: quien la use
  // desde fuera puede quitarla a mano.
  window.kwQuitarCargando = quitarCargando;

  // ── Sesión ─────────────────────────────────────────────────

  function redirectToLogin() {
    quitarAvisoConexion();
    document.documentElement.classList.remove('kw-auth-ok');
    var here = location.pathname + location.search;
    try {
      sessionStorage.setItem('kw-login-destination', here);
      location.replace(BASE_PATH + '/login');
    } catch (error) {
      location.replace(BASE_PATH + '/login?redirect=' + encodeURIComponent(here));
    }
  }

  function marcarActividad() {
    if (Date.now() - ultimaActividad < 60000) return;
    ultimaActividad = Date.now();
    try { localStorage.setItem(ACTIVITY_KEY, String(Date.now())); } catch (e) {}
    if (Date.now() - ultimaComprobacion >= 5 * 60 * 1000) comprobarSesion();
  }

  if (!window.supabase || !window.supabase.createClient || !window.kwSession) {
    mostrarErrorConexion();
    return;
  }

  window.kwSupabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: window.kwSecureFetch } });
  if (window.kwSupabase.auth.onAuthStateChange) window.kwSupabase.auth.onAuthStateChange(function (evento) {
    if (['SIGNED_OUT', 'SIGNED_IN', 'USER_UPDATED', 'PASSWORD_RECOVERY'].includes(evento) && window.kwSession.limpiarInicio) {
      window.kwSession.limpiarInicio(window.kwSupabase);
    }
  });

  // Un problema de conexión conserva la sesión y permite reintentar.
  // El contenido sigue oculto hasta recibir autorización del servidor.
  function mostrarErrorConexion(error) {
    if (window.kwSession && window.kwSession.limpiarInicio && window.kwSupabase) window.kwSession.limpiarInicio(window.kwSupabase);
    var temporal = !error || !error.status || error.status >= 500;
    if (temporal && sesionPreparada && document.documentElement.classList.contains('kw-auth-ok')) {
      quitarCargando();
      if (!avisoConexion) {
        avisoConexion = document.createElement('div');
        avisoConexion.id = 'kw-conexion-aviso';
        avisoConexion.setAttribute('role', 'status');
        avisoConexion.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:9998;max-width:calc(100vw - 32px);padding:16px;background:#fff;border:1px solid #ddd;border-radius:14px;color:#333;font-size:14px';
        var texto = document.createElement('span');
        texto.textContent = 'Conexión interrumpida. ';
        var reintentar = document.createElement('button');
        reintentar.type = 'button';reintentar.textContent = 'Reintentar';
        reintentar.style.cssText = 'border:0;background:none;color:#CE011F;text-decoration:underline;cursor:pointer;font:inherit';
        reintentar.addEventListener('click', comprobarSesion);
        avisoConexion.append(texto, reintentar);
        document.body.appendChild(avisoConexion);
      }
      return;
    }
    quitarAvisoConexion();
    document.documentElement.classList.remove('kw-auth-ok');
    montarCargando();
    var capa = capaCargando;
    capa.replaceChildren();
    var caja = document.createElement('div');
    caja.style.cssText = 'max-width:340px;padding:24px;text-align:center;background:white;border-radius:16px;color:#333';
    var mensaje = document.createElement('p');
    mensaje.textContent = 'No pudimos comprobar tu sesión. Revisa la conexión y vuelve a intentar.';
    var boton = document.createElement('button');
    boton.textContent = 'Reintentar';
    boton.type = 'button';
    boton.style.cssText = 'margin-top:16px;padding:10px 20px;border:0;border-radius:20px;background:#CE011F;color:white;cursor:pointer';
    boton.addEventListener('click', function () {
      boton.disabled = true;
      if (!window.kwSupabase) return location.reload();
      comprobarSesion();
    });
    caja.append(mensaje, boton);
    capa.appendChild(caja);
  }

  function comprobarSesion() {
    if (comprobacionPendiente) return comprobacionPendiente;
    if (window.kwSession.limpiarInicio) window.kwSession.limpiarInicio(window.kwSupabase);
    var timer;
    var limite = new Promise(function (_, reject) {
      timer = setTimeout(function () { reject(new Error('Tiempo de comprobacion agotado')); }, 25000);
    });
    comprobacionPendiente = Promise.race([window.kwSession.mfaState(window.kwSupabase), limite]).then(async function (estado) {
      if (estado.sin_sesion) return redirectToLogin();
      if (estado.requiere_login) {
        var salida = await window.kwSupabase.auth.signOut({ scope: 'local' });
        if (salida.error) throw salida.error;
        return redirectToLogin();
      }
      if (estado.requerido === true && estado.activo !== true) {
        location.replace(BASE_PATH + (estado.requiere_alta ? '/completar-registro.html' : '/activar-mfa.html'));
        return;
      }
      if (estado.activo === true && estado.verificado !== true) return redirectToLogin();
      ultimaComprobacion = Date.now();
      if (window.kwSession.prepararInicio) window.kwSession.prepararInicio(window.kwSupabase, estado);
      continuarConSesion();
    }).catch(mostrarErrorConexion).finally(function () { clearTimeout(timer); comprobacionPendiente = null; });
    return comprobacionPendiente;
  }
  window.kwRevisarSesion = comprobarSesion;
  comprobarSesion();

  function continuarConSesion() {
    quitarAvisoConexion();
    document.documentElement.classList.add('kw-auth-ok');
    if (!document.documentElement.classList.contains('kw-montando')) quitarCargando();
    if (sesionPreparada) return;
    sesionPreparada = true;
    marcarActividad();
    window.dispatchEvent(new CustomEvent('kw-auth-ready'));

    ['click', 'keydown', 'mousemove', 'scroll', 'touchstart'].forEach(function (evt) {
      document.addEventListener(evt, marcarActividad, { passive: true });
    });
    setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      window.kwSupabase.auth.getSession().then(function (result) {
        var session = result.data && result.data.session;
        if (!session || window.kwSession.loginExpired(session) ||
            (Date.now() - ultimaActividad < 60000 && Date.now() - ultimaComprobacion >= 5 * 60 * 1000)) comprobarSesion();
      }).catch(mostrarErrorConexion);
    }, 60 * 1000);
  }

  window.addEventListener('pageshow', function (event) {
    if (event.persisted) {
      document.documentElement.classList.remove('kw-auth-ok');
      montarCargando();
      comprobarSesion();
    }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      ultimaActividad = Date.now();
      if (Date.now() - ultimaComprobacion >= 15000) comprobarSesion();
    }
  });
  window.addEventListener('online', comprobarSesion);

  window.kwLogout = function () {
    if (window.kwSession.limpiarInicio) window.kwSession.limpiarInicio(window.kwSupabase);
    try { localStorage.removeItem(ACTIVITY_KEY); } catch (e) {}
    montarCargando();
    window.kwSupabase.auth.signOut({ scope: 'local' }).then(function () {
      location.replace(BASE_PATH + '/login.html');
    });
  };
})();
