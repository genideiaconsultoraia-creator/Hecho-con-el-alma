// API del pesebre. Deploy: ver 03-tecnico/pesebre-backend/desplegar.mjs (verify_jwt desactivado: es pública).
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { crearServidor, type Db } from './handler.ts';

const clave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const sb = createClient(Deno.env.get('SUPABASE_URL')!, clave, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

const db: Db = {
  async buscarPorWhatsapp(campana, whatsapp) { return ok(await sb.from('hcea_interesados').select('id,reenvios').eq('campana', campana).eq('whatsapp', whatsapp).maybeSingle()); },
  async insertar(fila) {
    const r = await sb.from('hcea_interesados').insert(fila).select('id').single();
    if (r.error?.code === '23505') return 'duplicado';
    return ok(r) as { id: string };
  },
  async actualizar(id, cambios) { ok(await sb.from('hcea_interesados').update(cambios).eq('id', id)); },
  async listar(campana) { return ok(await sb.from('hcea_interesados').select('*').eq('campana', campana).order('creado_en', { ascending: false }).limit(1000)) ?? []; },
  async evento(fila) { ok(await sb.from('hcea_eventos').insert(fila)); },
  async contarEventos(ip, tipos, desde) {
    const r = await sb.from('hcea_eventos').select('id', { count: 'exact', head: true }).eq('ip_hash', ip).in('tipo', tipos).gte('creado_en', desde);
    ok(r); return r.count ?? 0;
  },
  async sesiones(campana) {
    const todas: { tipo: string; sesion: string }[] = [];
    for (let desde = 0; desde < 50_000; desde += 1000) {
      const lote = ok(await sb.from('hcea_eventos').select('tipo,sesion').eq('campana', campana).eq('es_prueba', false)
        .in('tipo', ['vista', 'cta', 'inicio_form', 'envio']).order('id').range(desde, desde + 999)) ?? [];
      todas.push(...lote);
      if (lote.length < 1000) break;
    }
    return todas;
  },
  async acceso(hash) {
    const a = ok(await sb.from('hcea_accesos').select('nombre,activo').eq('hash', hash).maybeSingle());
    if (!a?.activo) return null;
    ok(await sb.from('hcea_accesos').update({ ultimo_uso: new Date().toISOString() }).eq('hash', hash));
    return { nombre: a.nombre };
  },
  async inversion(campana) { return Number(ok(await sb.from('hcea_ajustes').select('inversion_usd').eq('campana', campana).maybeSingle())?.inversion_usd ?? 0); },
  async guardarInversion(campana, usd) { ok(await sb.from('hcea_ajustes').upsert({ campana, inversion_usd: usd, actualizado_en: new Date().toISOString() })); },
};

Deno.serve(crearServidor(db, clave));
