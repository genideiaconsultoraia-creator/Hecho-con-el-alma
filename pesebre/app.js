(function () {
  'use strict';
  var C = window.PESEBRE, $ = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams(location.search), inicio = Date.now();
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
    a.addEventListener('click', function () { if (!hechos.cta) pixel('trackCustom', 'pesebre_cta'); medir('cta'); });
  });

  var form = $('form'), error = $('error'), boton = $('enviar');
  form.addEventListener('input', function () { if (!hechos.inicio_form) pixel('trackCustom', 'pesebre_inicio_form'); medir('inicio_form'); });
  $('conversar').addEventListener('change', function () { $('importe').disabled = this.checked; if (this.checked) $('importe').value = ''; });

  function mostrar(msg, campo) {
    error.textContent = msg;
    error.hidden = false;
    var caja = campo && form.querySelector('[data-campo="' + campo + '"]');
    if (!caja) return;
    caja.classList.add('invalido');
    var p = document.createElement('p');
    p.className = 'error aqui'; p.textContent = msg;
    caja.appendChild(p);
    caja.scrollIntoView({ block: 'center' });
    var i = caja.querySelector('input,textarea'); if (i) i.focus({ preventScroll: true });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    error.hidden = true;
    form.querySelectorAll('.error.aqui').forEach(function (p) { p.remove(); });
    form.querySelectorAll('.invalido').forEach(function (c) { c.classList.remove('invalido'); });
    var f = new FormData(form);
    boton.disabled = true; boton.textContent = 'Enviando…';
    api({
      accion: 'interes', sesion: sesion, utm: utm, ad_id: adId, demora_ms: Date.now() - inicio, sitio_web: f.get('sitio_web'),
      nombre: f.get('nombre'), whatsapp: f.get('whatsapp'), email: f.get('email'), motivaciones: f.getAll('motivaciones'),
      motivo_extra: f.get('motivo_extra'), importe: f.get('importe'), prefiere_conversar: f.get('prefiere_conversar') === 'on',
      nivel_interes: f.get('nivel_interes'), comentarios: f.get('comentarios'), consentimiento: f.get('consentimiento') === 'on'
    }).then(function (j) {
      // La conversión se informa solo cuando el registro quedó guardado. No viaja ningún dato del formulario.
      var enviado; try { enviado = localStorage.getItem('pesebre_lead'); localStorage.setItem('pesebre_lead', j.id); } catch (e) {}
      if (enviado !== j.id) pixel('track', 'Lead', j.id);
      medir('envio');
      $('bloque-form').hidden = true;
      $('gracias').hidden = false;
      $('gracias').focus({ preventScroll: true });
      $('gracias').scrollIntoView({ block: 'start' });
      $('fijo').hidden = true;
    }).catch(function (e) { mostrar(e.message, e.campo); })
      .then(function () { boton.disabled = false; boton.textContent = 'Registrar mi interés'; });
  });

  // Botón fijo en celular: aparece al pasar la portada y se esconde sobre el formulario.
  if ('IntersectionObserver' in window) {
    var visto = {};
    var obs = new IntersectionObserver(function (es) {
      es.forEach(function (e) { visto[e.target.id || 'hero'] = e.isIntersecting; });
      $('fijo').classList.toggle('ver', !visto.hero && !visto.interes);
    });
    obs.observe(document.querySelector('.hero')); obs.observe($('interes'));
  }
})();
