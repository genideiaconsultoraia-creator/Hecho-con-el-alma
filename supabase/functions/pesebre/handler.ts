// Lógica de la API del pesebre, sin depender de Supabase (se prueba con un db en memoria).
export const CAMPANA = 'pesebre-blanquillo-2026-12';
export const CONSENTIMIENTO_VERSION = '2026-12-14';
export const MOTIVACIONES = ['historia_papa', 'significado', 'valor_artesanal', 'para_mi_hogar', 'regalo', 'otro'];
export const NIVELES = ['quiero_comprarla', 'segun_precio', 'quiero_info'];
export const ESTADOS = ['nuevo', 'pendiente_contacto', 'contactado', 'en_conversacion', 'interes_confirmado',
  'importe_confirmado', 'pendiente_decision', 'participante_remate', 'venta_concretada', 'no_interesado', 'sin_respuesta'];
const EVENTOS = ['vista', 'cta', 'inicio_form', 'envio'];
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const MAX_REGISTROS_HORA = 5;
const MAX_EVENTOS_HORA = 120;
const MAX_FALLOS_HORA = 10;

export interface Db {
  buscarPorWhatsapp(campana: string, whatsapp: string): Promise<Record<string, any> | null>;
  insertar(fila: Record<string, any>): Promise<{ id: string } | 'duplicado'>;
  actualizar(id: string, cambios: Record<string, any>): Promise<void>;
  listar(campana: string): Promise<Record<string, any>[]>;
  evento(fila: Record<string, any>): Promise<void>;
  contarEventos(ipHash: string, tipos: string[], desde: string): Promise<number>;
  sesiones(campana: string): Promise<{ tipo: string; sesion: string }[]>;
  acceso(hash: string): Promise<{ nombre: string } | null>;
  inversion(campana: string): Promise<number>;
  guardarInversion(campana: string, usd: number): Promise<void>;
}

export class ErrorApi extends Error {
  status: number; campo?: string;
  constructor(status: number, mensaje: string, campo?: string) { super(mensaje); this.status = status; this.campo = campo; }
}

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, max) : '');

export async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Devuelve el número en formato internacional (solo dígitos) o null. Sin prefijo se asume Uruguay. */
export function normalizarWhatsapp(v: unknown): string | null {
  const t = texto(v, 40);
  if (!/^\+?[\d\s().-]+$/.test(t)) return null;
  let d = t.replace(/\D/g, '');
  if (t.startsWith('+')) { /* ya trae prefijo */ }
  else if (d.startsWith('00')) d = d.slice(2);
  else if (/^09\d{7}$/.test(d)) d = '598' + d.slice(1);
  else if (/^9\d{7}$/.test(d)) d = '598' + d;
  else if (!/^5989\d{7}$/.test(d)) return null;
  if (d.startsWith('598')) return /^5989\d{7}$/.test(d) ? d : null;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

function leerUtm(v: any) {
  const out: Record<string, string> = {};
  for (const k of UTM) { const t = texto(v?.[k], 120); if (t) out[k] = t; }
  return out;
}

export function validarInteres(b: any) {
  const nombre = texto(b.nombre, 120);
  if (nombre.length < 3 || !/\s/.test(nombre)) throw new ErrorApi(400, 'Escribí tu nombre y apellido.', 'nombre');
  const whatsapp = normalizarWhatsapp(b.whatsapp);
  if (!whatsapp) throw new ErrorApi(400, 'Revisá el número de WhatsApp. Si no es de Uruguay, empezá con + y el código de país.', 'whatsapp');
  const email = texto(b.email, 160).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ErrorApi(400, 'Revisá el correo.', 'email');
  const motivaciones = Array.isArray(b.motivaciones) ? [...new Set<string>(b.motivaciones.filter((m: unknown) => MOTIVACIONES.includes(m as string)))] : [];
  if (!motivaciones.length) throw new ErrorApi(400, 'Elegí al menos un motivo.', 'motivaciones');
  const prefiere = b.prefiere_conversar === true;
  let importe: number | null = null;
  const crudo = texto(String(b.importe ?? ''), 20);
  if (!prefiere && crudo) {
    const n = Number(crudo.replace(/[$\sU.]/gi, '').replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0 || n > 10_000_000) throw new ErrorApi(400, 'Escribí el importe en pesos, solo números.', 'importe');
    importe = Math.round(n);
  }
  if (!prefiere && importe === null) throw new ErrorApi(400, 'Indicá un importe o marcá que preferís conversarlo.', 'importe');
  if (!NIVELES.includes(b.nivel_interes)) throw new ErrorApi(400, 'Elegí tu nivel de interés.', 'nivel_interes');
  if (b.consentimiento !== true) throw new ErrorApi(400, 'Necesitamos tu autorización para escribirte.', 'consentimiento');
  const utm = leerUtm(b.utm);
  return {
    nombre, whatsapp, email: email || null, motivaciones, motivo_extra: texto(b.motivo_extra, 600) || null,
    importe_declarado: importe, moneda: 'UYU', prefiere_conversar: prefiere, nivel_interes: b.nivel_interes,
    comentarios: texto(b.comentarios, 1000) || null, consentimiento: true, consentimiento_version: CONSENTIMIENTO_VERSION,
    utm, ad_id: texto(b.ad_id, 40).replace(/\D/g, '') || null,
    es_prueba: /^prueba\b/i.test(nombre) || utm.utm_campaign === 'prueba',
  };
}

const horaAtras = () => new Date(Date.now() - 3600_000).toISOString();

async function autenticar(db: Db, clave: string, ipHash: string) {
  if (await db.contarEventos(ipHash, ['acceso_fallido'], horaAtras()) >= MAX_FALLOS_HORA) throw new ErrorApi(429, 'Demasiados intentos. Probá en una hora.');
  const acceso = clave.length >= 20 ? await db.acceso(await sha256(clave)) : null;
  if (!acceso) {
    await db.evento({ campana: CAMPANA, tipo: 'acceso_fallido', sesion: '-', ip_hash: ipHash });
    throw new ErrorApi(401, 'Clave incorrecta.');
  }
  return acceso.nombre;
}

const fecha = (v: unknown) => { const t = texto(v, 10); if (!t) return null; if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new ErrorApi(400, 'Fecha inválida.'); return t; };

function cambiosPanel(c: any) {
  const out: Record<string, any> = {};
  if ('estado' in c) { if (!ESTADOS.includes(c.estado)) throw new ErrorApi(400, 'Estado inválido.'); out.estado = c.estado; }
  for (const [k, max] of [['responsable', 60], ['observaciones', 4000], ['resultado', 500]] as const) if (k in c) out[k] = texto(c[k], max) || null;
  for (const k of ['ultimo_contacto', 'proximo_seguimiento']) if (k in c) out[k] = fecha(c[k]);
  if ('importe_confirmado' in c) {
    const n = c.importe_confirmado === '' || c.importe_confirmado === null ? null : Number(c.importe_confirmado);
    if (n !== null && (!Number.isFinite(n) || n < 0 || n > 10_000_000)) throw new ErrorApi(400, 'Importe inválido.');
    out.importe_confirmado = n;
  }
  return out;
}

export async function manejar(db: Db, b: any, ctx: { ipHash: string; clave: string }): Promise<Record<string, unknown>> {
  const accion = b?.accion;

  if (accion === 'evento') {
    const sesion = texto(b.sesion, 40);
    if (!EVENTOS.includes(b.tipo) || !sesion) throw new ErrorApi(400, 'Evento inválido.');
    if (await db.contarEventos(ctx.ipHash, EVENTOS, horaAtras()) >= MAX_EVENTOS_HORA) return { ok: true };
    const utm = leerUtm(b.utm);
    await db.evento({ campana: CAMPANA, tipo: b.tipo, sesion, utm, ip_hash: ctx.ipHash, es_prueba: utm.utm_campaign === 'prueba' });
    return { ok: true };
  }

  if (accion === 'interes') {
    // Trampa para bots: campo oculto o formulario completado en menos de 3 segundos. Se responde sin guardar.
    if (texto(b.sitio_web, 200) || !(Number(b.demora_ms) >= 3000)) throw new ErrorApi(400, 'No pudimos procesar el envío. Probá de nuevo en unos segundos.');
    const datos = validarInteres(b);
    if (await db.contarEventos(ctx.ipHash, ['registro'], horaAtras()) >= MAX_REGISTROS_HORA) throw new ErrorApi(429, 'Recibimos varios envíos seguidos. Probá más tarde o escribinos por WhatsApp.');
    await db.evento({ campana: CAMPANA, tipo: 'registro', sesion: texto(b.sesion, 40) || '-', ip_hash: ctx.ipHash, es_prueba: datos.es_prueba });
    const res = await db.insertar({ campana: CAMPANA, ip_hash: ctx.ipHash, ...datos });
    if (res !== 'duplicado') return { ok: true, id: res.id };
    // Ya estaba: no se pisa nada de lo cargado; el envío nuevo queda anotado para las socias.
    const previo = await db.buscarPorWhatsapp(CAMPANA, datos.whatsapp);
    if (!previo) throw new ErrorApi(500, 'No pudimos guardar tus datos. Probá de nuevo.');
    const { consentimiento_version: _v, moneda: _m, es_prueba: _p, utm: _u, ...nuevo } = datos;
    await db.actualizar(previo.id, { reenvios: [...(previo.reenvios ?? []), { fecha: new Date().toISOString(), ...nuevo }].slice(-5) });
    return { ok: true, id: previo.id };
  }

  const quien = await autenticar(db, ctx.clave, ctx.ipHash);

  if (accion === 'panel_datos') {
    const [interesados, sesiones, inversion] = await Promise.all([db.listar(CAMPANA), db.sesiones(CAMPANA), db.inversion(CAMPANA)]);
    const unicas = (t: string) => new Set(sesiones.filter((s) => s.tipo === t).map((s) => s.sesion)).size;
    return {
      ok: true, quien, inversion_usd: inversion,
      interesados: interesados.map(({ ip_hash: _ip, ...f }) => f),
      embudo: { vista: unicas('vista'), cta: unicas('cta'), inicio_form: unicas('inicio_form'), envio: unicas('envio') },
    };
  }
  if (accion === 'panel_actualizar') {
    const id = texto(b.id, 40);
    const cambios = cambiosPanel(b.cambios ?? {});
    if (!id || !Object.keys(cambios).length) throw new ErrorApi(400, 'No hay cambios para guardar.');
    await db.actualizar(id, cambios);
    return { ok: true };
  }
  if (accion === 'panel_inversion') {
    const usd = Number(b.inversion_usd);
    if (!Number.isFinite(usd) || usd < 0 || usd > 100_000) throw new ErrorApi(400, 'Importe inválido.');
    await db.guardarInversion(CAMPANA, usd);
    return { ok: true };
  }
  throw new ErrorApi(400, 'Acción desconocida.');
}

const ORIGENES = ['https://www.hechoconelalma.shop', 'https://hechoconelalma.shop'];

export function crearServidor(db: Db, sal: string, extra: string[] = []) {
  const permitidos = [...ORIGENES, ...extra];
  return async (req: Request): Promise<Response> => {
    const origen = req.headers.get('origin') ?? '';
    const h: Record<string, string> = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (permitidos.includes(origen)) {
      h['Access-Control-Allow-Origin'] = origen;
      h['Access-Control-Allow-Headers'] = 'content-type, x-clave';
      h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    }
    const json = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status, headers: h });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (req.method !== 'POST') return json(405, { error: 'Método no permitido.' });
    if (origen && !permitidos.includes(origen)) return json(403, { error: 'Origen no permitido.' });
    try {
      const crudo = await req.text();
      if (crudo.length > 20_000) throw new ErrorApi(413, 'Envío demasiado grande.');
      let b: unknown;
      try { b = JSON.parse(crudo); } catch { throw new ErrorApi(400, 'Envío inválido.'); }
      // cf-connecting-ip lo pone la red de Supabase y el visitante no lo puede falsear.
      const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'sin-ip';
      return json(200, await manejar(db, b, { ipHash: await sha256(sal + ip), clave: req.headers.get('x-clave') ?? '' }));
    } catch (e) {
      if (e instanceof ErrorApi) return json(e.status, { error: e.message, campo: e.campo });
      console.error('pesebre', e instanceof Error ? e.message : e);
      return json(500, { error: 'Algo falló. Probá de nuevo en unos minutos.' });
    }
  };
}
