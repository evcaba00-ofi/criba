-- =====================================================================
-- Criba — tabla `revisiones` con RLS (directriz D-04)
-- Se puede pegar tal cual en el SQL Editor de Supabase. Es idempotente:
-- ejecutarla dos veces no da error ni duplica nada.
-- No contiene claves ni datos de ningún usuario (D-01).
-- =====================================================================

-- gen_random_uuid() viene de pgcrypto (en Supabase ya está activada;
-- en Postgres 13+ también es nativa). Se deja por si acaso.
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Tabla
-- Cada fila es una revisión de una entrega. `user_id` toma por defecto
-- el usuario de la sesión, así la app no necesita enviarlo.
-- Los checks limitan tamaños para que nadie llene la base de datos.
-- ---------------------------------------------------------------------
create table if not exists public.revisiones (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null default auth.uid()
                          references auth.users (id) on delete cascade,
  candidato   text        not null
                          check (char_length(candidato) between 1 and 200),
  url_app     text        not null
                          check (char_length(url_app) between 1 and 2048),
  url_repo    text        not null
                          check (char_length(url_repo) between 1 and 2048),
  notas       text
                          check (notas is null or char_length(notas) <= 5000),
  -- Array de comprobaciones: [{ id, titulo, estado, mensaje, evidencia }]
  resultado   jsonb       not null default '[]'::jsonb
                          check (jsonb_typeof(resultado) = 'array'),
  -- Puntuación ya convertida a escala 0–10 (ok=1, aviso=0,5, fallo=0; sobre 8 → sobre 10)
  puntuacion  numeric     not null
                          check (puntuacion >= 0 and puntuacion <= 10),
  semaforo    text        not null
                          check (semaforo in ('verde', 'ambar', 'rojo')),
  created_at  timestamptz not null default now()
);

comment on table public.revisiones is
  'Revisiones de entregas de pruebas técnicas. Cada revisor solo ve las suyas (RLS).';

-- ---------------------------------------------------------------------
-- 2. Índice para el listado: revisiones del usuario, la más reciente arriba
-- ---------------------------------------------------------------------
create index if not exists revisiones_user_id_created_at_idx
  on public.revisiones (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 3. Privilegios
-- La app solo trabaja con usuarios con sesión (rol `authenticated`).
-- Se quitan todos los permisos a `anon` (visitante sin sesión) como
-- segunda barrera: aunque RLS ya le impediría ver filas, así ni siquiera
-- puede consultar la tabla a través de la API pública.
-- A `authenticated` también se le quita todo y luego se le dan solo los
-- cuatro permisos que usa la app (leer, crear, editar, borrar). Así pierde
-- TRUNCATE (que se salta RLS), REFERENCES y TRIGGER, que Supabase concede
-- por defecto. Quitar todo y conceder lo justo deja claro el resultado
-- final y se puede ejecutar varias veces sin error.
-- ---------------------------------------------------------------------
revoke all on table public.revisiones from anon;
revoke all on table public.revisiones from authenticated;
grant select, insert, update, delete on table public.revisiones to authenticated;

-- ---------------------------------------------------------------------
-- 4. Row Level Security
-- Con RLS activado, sin políticas nadie (salvo service_role) ve nada.
-- Las políticas abren solo las filas del propio usuario.
-- `(select auth.uid())` se evalúa una vez por consulta y no por fila,
-- como recomienda Supabase por rendimiento.
-- ---------------------------------------------------------------------
alter table public.revisiones enable row level security;

-- Leer: solo mis revisiones
drop policy if exists "revisiones_select_propias" on public.revisiones;
create policy "revisiones_select_propias"
  on public.revisiones
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Crear: solo puedo crear filas a mi nombre
drop policy if exists "revisiones_insert_propias" on public.revisiones;
create policy "revisiones_insert_propias"
  on public.revisiones
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- Actualizar (p. ej. volver a ejecutar la revisión): solo mis filas,
-- y no puedo pasarlas a otro usuario
drop policy if exists "revisiones_update_propias" on public.revisiones;
create policy "revisiones_update_propias"
  on public.revisiones
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Borrar: solo mis filas
drop policy if exists "revisiones_delete_propias" on public.revisiones;
create policy "revisiones_delete_propias"
  on public.revisiones
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
