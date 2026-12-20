(function () {
  'use strict';
  var C = window.PESEBRE, $ = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams(location.search);
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (C.revision) $('aviso').hidden = false;

  function guardar(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function leer(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }

  var utm = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (k) { if (q.get(k)) utm[k] = q.get(k).slice(0, 120); });
  var adId = q.get('ad_id') || '';
  if (Object.keys(utm).length) { guardar('pesebre_utm', JSON.stringify(utm)); guardar('pesebre_ad', adId); }
  else { try { utm = JSON.parse(leer('pesebre_utm') || '{}'); } catch (e) { utm = {}; } adId = leer('pesebre_ad') || ''; }

  var sesion = leer('pesebre_sesion') || (Math.random().toString(36).slice(2) + Date.now().toString(36));
  guardar('pesebre_sesion', sesion);
  var prueba = utm.utm_campaign === 'prueba' || local;

  // Pixel de Meta. autoConfig apagado para que no lea botones ni campos del formulario.
  if (C.pixel && !prueba) {
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    fbq('set', 'autoConfig', false, C.pixel);
    fbq('init', C.pixel);
    fbq('track', 'PageView');
  }
  function pixel(tipo, nombre, id) { if (window.fbq) fbq(tipo, nombre, { content_name: 'pesebre-blanquillo' }, id ? { eventID: id } : undefined); }

  function api(cuerpo) {
    if (!C.api) return Promise.reject(new Error('El registro todavía no está habilitado. Escribinos por WhatsApp.'));
    return fetch(C.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), keepalive: cuerpo.accion === 'evento' })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) { var e = new Error(j.error || 'Algo falló. Probá de nuevo.'); e.campo = j.campo; throw e; }
          return j;
        });
      }, function () { throw new Error('No hay conexión. Revisá internet y probá de nuevo.'); });
  }
  var hechos = {};
  function medir(tipo) {
    if (hechos[tipo]) return;
    hechos[tipo] = true;
    api({ accion: 'evento', tipo: tipo, sesion: sesion, utm: utm }).catch(function () {});
  }

  medir('vista');
  document.querySelectorAll('[data-cta]').forEach(function (a) {
    a.addEventListener('click', function () { if (!hechos.cta) { pixel('trackCustom', 'pesebre_cta'); pixel('track', 'Contact'); } medir('cta'); });
  });

  // Botón fijo en celular: aparece al pasar la portada y se esconde sobre el bloque de contacto.
  if ('IntersectionObserver' in window) {
    var visto = {};
    var obs = new IntersectionObserver(function (es) {
      es.forEach(function (e) { visto[e.target.id || 'hero'] = e.isIntersecting; });
      $('fijo').classList.toggle('ver', !visto.hero && !visto.interes);
    });
    obs.observe(document.querySelector('[data-cta="hero"]')); obs.observe($('interes'));
  }
})();
