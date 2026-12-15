-- Campaña del pesebre de Blanquillo. Proyecto Supabase propio de Hecho con el Alma.
-- RLS activado y sin políticas: solo la función (service role) puede leer o escribir.
create table if not exists public.hcea_interesados (
  id uuid primary key default gen_random_uuid(),
  campana text not null,
  nombre text not null,
  whatsapp text not null,
  email text,
  motivaciones text[] not null default '{}',
  motivo_extra text,
  importe_declarado numeric(12,2),
  moneda text not null default 'UYU',
  prefiere_conversar boolean not null default false,
  nivel_interes text not null,
  comentarios text,
  consentimiento boolean not null,
  consentimiento_version text not null,
  creado_en timestamptz not null default now(),
  utm jsonb not null default '{}',
  ad_id text,
  ip_hash text,
  es_prueba boolean not null default false,
  estado text not null default 'nuevo',
  responsable text,
  ultimo_contacto date,
  proximo_seguimiento date,
  importe_confirmado numeric(12,2),
  observaciones text,
  resultado text,
  reenvios jsonb not null default '[]',
  unique (campana, whatsapp)
);

create table if not exists public.hcea_eventos (
  id bigint generated always as identity primary key,
  campana text not null,
  tipo text not null,
  sesion text not null,
  utm jsonb not null default '{}',
  ip_hash text,
  es_prueba boolean not null default false,
  creado_en timestamptz not null default now()
);
create index if not exists hcea_eventos_campana on public.hcea_eventos (campana, tipo);
create index if not exists hcea_eventos_ip on public.hcea_eventos (ip_hash, creado_en);

-- Claves del panel: solo se guarda el sha256.
create table if not exists public.hcea_accesos (
  hash text primary key,
  nombre text not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  ultimo_uso timestamptz
);

create table if not exists public.hcea_ajustes (
  campana text primary key,
  inversion_usd numeric(10,2) not null default 0,
  actualizado_en timestamptz not null default now()
);

alter table public.hcea_interesados enable row level security;
alter table public.hcea_eventos enable row level security;
alter table public.hcea_accesos enable row level security;
alter table public.hcea_ajustes enable row level security;
revoke all on public.hcea_interesados, public.hcea_eventos, public.hcea_accesos, public.hcea_ajustes from anon, authenticated;
