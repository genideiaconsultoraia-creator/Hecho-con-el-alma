(function () {
  'use strict';
  var C = window.PESEBRE, $ = function (id) { return document.getElementById(id); };
  var ESTADOS = { nuevo: 'Nuevo interesado', pendiente_contacto: 'Pendiente de contacto', contactado: 'Contactado', en_conversacion: 'En conversación', interes_confirmado: 'Interés de compra confirmado', importe_confirmado: 'Importe confirmado', pendiente_decision: 'Pendiente de decisión comercial', participante_remate: 'Participante confirmado del remate', venta_concretada: 'Venta concretada', no_interesado: 'No interesado', sin_respuesta: 'Sin respuesta' };
  var NIVELES = { quiero_comprarla: 'Quiere comprarla', segun_precio: 'Depende del precio', quiero_info: 'Quiere más información' };
  var MOTIVOS = { historia_papa: 'Historia y vínculo con el Papa', significado: 'Significado personal', valor_artesanal: 'Valor artístico y artesanal', para_mi_hogar: 'Para su hogar', regalo: 'Para regalar', otro: 'Otro' };
  var CALIFICADOS = ['interes_confirmado', 'importe_confirmado', 'pendiente_decision', 'participante_remate', 'venta_concretada'];
  var datos = null, clave = '';
  try { clave = sessionStorage.getItem('pesebre_clave') || ''; } catch (e) {}

  function el(tag, texto, clase) { var n = document.createElement(tag); if (texto != null) n.textContent = texto; if (clase) n.className = clase; return n; }
  function pesos(n) { return n == null ? '—' : '$U ' + Math.round(n).toLocaleString('es-UY'); }
  function usd(n) { return n == null ? '—' : 'US$ ' + n.toFixed(2); }
  function mensaje(n) {
    return '¡Hola, ' + n.split(' ')[0] + '! ¿Cómo estás?\n\nTe escribimos desde Hecho con el Alma. Vimos que registraste tu interés en adquirir la réplica del pesebre de Blanquillo.\n\nNos encantaría conversar contigo, contarte un poquito más sobre la historia de esta obra y conocer qué fue lo que más te llamó la atención.\n\n¿Tenés unos minutos para conversar?';
  }
  function fallo(t) { $('error').textContent = t || ''; $('error').hidden = !t; }

  function api(cuerpo) {
    if (!C.api) return Promise.reject(new Error('El panel todavía no está conectado a la base de datos.'));
    return fetch(C.api, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-clave': clave }, body: JSON.stringify(cuerpo) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error); e.status = r.status; throw e; } return j; }); });
  }
  function salir() { try { sessionStorage.removeItem('pesebre_clave'); } catch (e) {} clave = ''; datos = null; $('lista').textContent = ''; $('panel').hidden = true; $('entrar').hidden = false; }
  function cargar() {
    fallo('');
    return api({ accion: 'panel_datos' }).then(function (d) {
      datos = d;
      try { sessionStorage.setItem('pesebre_clave', clave); } catch (e) {}
      $('entrar').hidden = true; $('panel').hidden = false;
      $('saludo').textContent = 'Hola, ' + d.quien + '.';
      $('inversion').value = d.inversion_usd;
      indicadores(); lista();
    }).catch(function (e) { if (e.status === 401) salir(); fallo(e.message); });
  }

  function reales() { return datos.interesados.filter(function (x) { return !x.es_prueba; }); }
  function indicadores() {
    var r = reales();
    var dec = r.map(function (x) { return x.importe_declarado; }).filter(function (n) { return n != null; }).map(Number).sort(function (a, b) { return a - b; });
    var conf = r.map(function (x) { return x.importe_confirmado; }).filter(function (n) { return n != null; }).map(Number);
    var m = dec.length ? (dec.length % 2 ? dec[(dec.length - 1) / 2] : (dec[dec.length / 2 - 1] + dec[dec.length / 2]) / 2) : null;
    var calificados = r.filter(function (x) { return CALIFICADOS.indexOf(x.estado) >= 0; }).length;
    var pendientes = r.filter(function (x) { return x.estado === 'nuevo' || x.estado === 'pendiente_contacto'; }).length;
    var inv = Number(datos.inversion_usd) || 0, e = datos.embudo;
    var envios = r.reduce(function (t, x) { return t + 1 + (x.reenvios || []).length; }, 0);
    var t = [
      ['Registros enviados', envios], ['Contactos únicos', r.length], ['Pendientes de contacto', pendientes],
      ['Contactados', r.filter(function (x) { return x.ultimo_contacto || ['nuevo', 'pendiente_contacto'].indexOf(x.estado) < 0; }).length],
      ['Interés confirmado', calificados], ['Con importe confirmado', conf.length],
      ['Declarado: promedio', pesos(dec.length ? dec.reduce(function (a, b) { return a + b; }, 0) / dec.length : null)],
      ['Declarado: mediana', pesos(m)], ['Declarado: máximo', pesos(dec.length ? dec[dec.length - 1] : null)],
      ['Confirmado: máximo', pesos(conf.length ? Math.max.apply(null, conf) : null)],
      ['Visitas a la página', e.vista], ['Tocaron el botón', e.cta], ['Empezaron el formulario', e.inicio_form],
      ['Conversión de la página', e.vista ? (100 * e.envio / e.vista).toFixed(1) + ' %' : '—'],
      ['Inversión acumulada', usd(inv)], ['Costo por registro', usd(inv && r.length ? inv / r.length : null)],
      ['Costo por comprador calificado', usd(inv && calificados ? inv / calificados : null)]
    ];
    $('indicadores').textContent = '';
    t.forEach(function (x) { var c = el('div', null, 't'); c.append(el('b', String(x[1])), el('span', x[0])); $('indicadores').appendChild(c); });
    var cuenta = {};
    r.forEach(function (x) { x.motivaciones.forEach(function (k) { cuenta[k] = (cuenta[k] || 0) + 1; }); });
    var orden = Object.keys(cuenta).sort(function (a, b) { return cuenta[b] - cuenta[a]; });
    $('motivos').textContent = orden.length ? 'Motivaciones: ' + orden.map(function (k) { return MOTIVOS[k] + ' (' + cuenta[k] + ')'; }).join(' · ') : '';
  }

  function filtrados() {
    var q = $('buscar').value.toLowerCase(), n = $('f-nivel').value, e = $('f-estado').value;
    return datos.interesados.filter(function (x) {
      return (!n || x.nivel_interes === n) && (!e || x.estado === e) && (!q || (x.nombre + ' ' + x.whatsapp).toLowerCase().indexOf(q) >= 0);
    });
  }
  function copiar(texto, boton) {
    navigator.clipboard.writeText(texto).then(function () { var a = boton.textContent; boton.textContent = 'Copiado'; setTimeout(function () { boton.textContent = a; }, 1200); });
  }
  function boton(texto, accion, clase) { var b = el('button', texto, 'mini' + (clase ? ' ' + clase : '')); b.type = 'button'; b.addEventListener('click', function () { accion(b); }); return b; }
  function control(rotulo, nodo, ancho) { var l = el('label', rotulo, ancho ? 'ancho' : ''); l.appendChild(nodo); return l; }
  function entrada(tipo, valor) { var i = el(tipo === 'textarea' ? 'textarea' : 'input'); if (tipo !== 'textarea') i.type = tipo; i.value = valor == null ? '' : valor; return i; }

  function ficha(x) {
    var a = el('article');
    a.appendChild(el('h3', x.nombre));
    var et = el('p'); et.append(el('span', ESTADOS[x.estado] || x.estado, 'etiqueta'), ' ', el('span', NIVELES[x.nivel_interes], 'etiqueta'));
    if (x.es_prueba) et.append(' ', el('span', 'PRUEBA', 'etiqueta'));
    a.appendChild(et);
    a.appendChild(el('p', '+' + x.whatsapp + (x.email ? ' · ' + x.email : '')));
    a.appendChild(el('p', 'Declarado: ' + (x.prefiere_conversar ? 'prefiere conversarlo' : pesos(x.importe_declarado)) + ' · Confirmado: ' + pesos(x.importe_confirmado)));
    a.appendChild(el('p', 'Motivos: ' + x.motivaciones.map(function (k) { return MOTIVOS[k]; }).join(', ') + (x.motivo_extra ? ' — ' + x.motivo_extra : '')));
    if (x.comentarios) a.appendChild(el('p', 'Comentario: ' + x.comentarios));
    a.appendChild(el('p', new Date(x.creado_en).toLocaleString('es-UY') + ' · ' + ((x.utm && (x.utm.utm_content || x.utm.utm_source)) || 'sin etiqueta') + (x.responsable ? ' · A cargo: ' + x.responsable : '') + (x.proximo_seguimiento ? ' · Seguir el ' + x.proximo_seguimiento.split('-').reverse().join('/') : '')));
    if (x.reenvios && x.reenvios.length) {
      var u = x.reenvios[x.reenvios.length - 1];
      a.appendChild(el('p', 'Volvió a completar el formulario (' + x.reenvios.length + '). Último: ' + NIVELES[u.nivel_interes] + ', ' + (u.prefiere_conversar ? 'prefiere conversar' : pesos(u.importe_declarado)) + (u.comentarios ? ' — ' + u.comentarios : '')));
    }
    var acc = el('div', null, 'acciones');
    var wa = el('a', 'Abrir WhatsApp', 'mini lleno');
    wa.href = 'https://wa.me/' + x.whatsapp + '?text=' + encodeURIComponent(mensaje(x.nombre)); wa.target = '_blank'; wa.rel = 'noopener noreferrer';
    acc.append(wa, boton('Copiar mensaje', function (b) { copiar(mensaje(x.nombre), b); }), boton('Copiar contacto', function (b) { copiar(x.nombre + '\n+' + x.whatsapp + (x.email ? '\n' + x.email : ''), b); }));
    a.appendChild(acc);

    var d = el('details'); d.appendChild(el('summary', 'Seguimiento'));
    var g = el('div', null, 'edicion');
    var estado = el('select');
    Object.keys(ESTADOS).forEach(function (k) { var o = el('option', ESTADOS[k]); o.value = k; estado.appendChild(o); });
    estado.value = x.estado;
    var resp = entrada('text', x.responsable), imp = entrada('number', x.importe_confirmado), ult = entrada('date', x.ultimo_contacto), prox = entrada('date', x.proximo_seguimiento), obs = entrada('textarea', x.observaciones), res = entrada('text', x.resultado);
    g.append(control('Estado', estado), control('Socia responsable', resp), control('Importe confirmado ($U)', imp), control('Último contacto', ult), control('Próximo seguimiento', prox), control('Resultado comercial', res), control('Observaciones internas', obs, true));
    d.append(g, boton('Guardar', function (b) {
      var c = { estado: estado.value, responsable: resp.value, importe_confirmado: imp.value, ultimo_contacto: ult.value, proximo_seguimiento: prox.value, observaciones: obs.value, resultado: res.value };
      b.disabled = true;
      api({ accion: 'panel_actualizar', id: x.id, cambios: c }).then(cargar).catch(function (e) { b.disabled = false; fallo(e.message); alert(e.message); });
    }, 'lleno'));
    a.appendChild(d);
    return a;
  }
  function lista() {
    var f = filtrados();
    $('lista').textContent = '';
    if (!f.length) $('lista').appendChild(el('p', datos.interesados.length ? 'Nadie coincide con el filtro.' : 'Todavía no hay registros.'));
    f.forEach(function (x) { $('lista').appendChild(ficha(x)); });
  }

  function exportar() {
    var cols = ['id', 'creado_en', 'campana', 'nombre', 'whatsapp', 'email', 'motivaciones', 'motivo_extra', 'importe_declarado', 'moneda', 'prefiere_conversar', 'nivel_interes', 'comentarios', 'consentimiento', 'utm', 'ad_id', 'estado', 'responsable', 'ultimo_contacto', 'proximo_seguimiento', 'importe_confirmado', 'observaciones', 'resultado', 'es_prueba'];
    var celda = function (v) {
      if (v == null) return '""';
      var s = typeof v === 'object' ? JSON.stringify(v) : String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita fórmulas al abrir en Excel
      return '"' + s.replace(/"/g, '""') + '"';
    };
    var csv = '﻿' + [cols.join(',')].concat(filtrados().map(function (x) { return cols.map(function (c) { return celda(x[c]); }).join(','); })).join('\r\n');
    var a = el('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'interesados-pesebre.csv'; a.click();
    URL.revokeObjectURL(a.href);
  }

  [['f-nivel', 'Todos los niveles', NIVELES], ['f-estado', 'Todos los estados', ESTADOS]].forEach(function (x) {
    var s = $(x[0]), o = el('option', x[1]); o.value = ''; s.appendChild(o);
    Object.keys(x[2]).forEach(function (k) { var p = el('option', x[2][k]); p.value = k; s.appendChild(p); });
    s.addEventListener('change', lista);
  });
  $('buscar').addEventListener('input', lista);
  $('csv').addEventListener('click', exportar);
  $('actualizar').addEventListener('click', cargar);
  $('salir').addEventListener('click', salir);
  $('guardar-inversion').addEventListener('click', function () { api({ accion: 'panel_inversion', inversion_usd: $('inversion').value }).then(cargar).catch(function (e) { fallo(e.message); }); });
  $('entrar').addEventListener('submit', function (ev) { ev.preventDefault(); clave = $('clave').value.trim(); $('clave').value = ''; cargar(); });
  if (clave) cargar();
})();
