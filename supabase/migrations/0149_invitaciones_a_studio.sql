-- =====================================================================
-- 0149 · Invitaciones a STUDIO que decide la base
--
-- Hasta aquí, el enlace de invitación era `/app/?invitacion=ANIMA-2026`, y
-- el código vivía escrito en el navegador (acceso.service.ts). El repo es
-- público, así que el código también lo era. Peor: la comprobación era solo
-- de pantalla. `auth.signUp` está abierto y handle_new_user le daba un Alma
-- a cualquier cuenta nueva, así que con o sin código se entraba igual.
--
-- Lo que cambia:
--   · Los códigos viven en `studio_invitaciones`. Solo el Creador (o un
--     administrador de la plataforma) los ve y los crea. Cada uno puede
--     tener un tope de usos y una fecha de vencimiento, y se puede apagar.
--   · handle_new_user solo despierta un Alma si la cuenta trae un código
--     vigente en su metadata (`invitacion`), y lo gasta en el mismo paso.
--     Sin código, la cuenta existe pero no tiene puerta: /app/ muestra
--     «sin acceso». No se lanza error porque el disparador corre en TODA
--     alta de auth.users —invitaciones de empresa, cuentas creadas a mano
--     desde el panel— y tumbarlas todas sería peor que el problema.
--   · Las dos excepciones de 0093 (origen=company, invitación de empresa
--     pendiente) siguen igual y van primero.
--   · `ANIMA-2026` NO se carga: ya es público y hay que darlo por quemado.
-- =====================================================================

begin;

-- ── 1 · Los códigos ─────────────────────────────────────────────────
-- Tabla de plataforma, no de una empresa: por eso no lleva company_id. La
-- protege el rol de Creador, igual que el plan de las Almas (0141).
create table if not exists public.studio_invitaciones (
  codigo      text primary key
              check (codigo = upper(codigo) and length(codigo) between 6 and 40),
  nota        text,                         -- para quién o para qué campaña
  max_usos    integer check (max_usos is null or max_usos > 0),  -- null = sin tope
  usos        integer not null default 0 check (usos >= 0),
  vence_en    timestamptz,                  -- null = no vence
  activa      boolean not null default true,
  creada_por  uuid references auth.users(id) on delete set null default auth.uid(),
  creada_en   timestamptz not null default now()
);

comment on table public.studio_invitaciones is
  'Códigos del enlace /app/?invitacion=CÓDIGO. Sin uno vigente, una cuenta nueva no recibe Alma.';

-- Quién entró con qué código: para saber qué enlace funcionó y a quién
-- apagárselo si se filtró.
create table if not exists public.studio_invitacion_usos (
  id        bigint generated always as identity primary key,
  codigo    text not null references public.studio_invitaciones(codigo) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  usado_en  timestamptz not null default now(),
  unique (user_id)
);

create index if not exists studio_invitacion_usos_codigo_idx
  on public.studio_invitacion_usos(codigo);

alter table public.studio_invitaciones    enable row level security;
alter table public.studio_invitacion_usos enable row level security;

drop policy if exists studio_invitaciones_creador on public.studio_invitaciones;
create policy studio_invitaciones_creador on public.studio_invitaciones
  for all to authenticated
  using      (public.is_creator() or public.is_platform_admin())
  with check (public.is_creator() or public.is_platform_admin());

-- Los usos solo se leen: los escribe handle_new_user, nadie más.
drop policy if exists studio_invitacion_usos_creador on public.studio_invitacion_usos;
create policy studio_invitacion_usos_creador on public.studio_invitacion_usos
  for select to authenticated
  using (public.is_creator() or public.is_platform_admin());

revoke all on public.studio_invitaciones, public.studio_invitacion_usos from anon;

-- ── 2 · ¿Este código sirve? ─────────────────────────────────────────
-- Única excepción a «revoke execute from anon»: quien la llama todavía no
-- tiene cuenta, y la pantalla tiene que saber si abrir «Crear cuenta» o no.
-- Solo responde sí o no, no gasta el código y no dice por qué falla. Contra
-- probar códigos a ciegas, la defensa es que se generan al azar (abajo).
create or replace function public.invitacion_studio_vigente(p_codigo text)
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $fn$
  select exists (
    select 1 from public.studio_invitaciones i
     where i.codigo = upper(trim(coalesce(p_codigo, '')))
       and i.activa
       and (i.vence_en is null or i.vence_en > now())
       and (i.max_usos is null or i.usos < i.max_usos)
  );
$fn$;

revoke all on function public.invitacion_studio_vigente(text) from public;
grant execute on function public.invitacion_studio_vigente(text) to anon, authenticated;

-- ── 3 · Crear un enlace ─────────────────────────────────────────────
-- Genera el código en la base para que nadie tenga que inventarlo (los
-- inventados se adivinan). 10 caracteres sin 0/O/1/I: se pueden dictar.
create or replace function public.crear_invitacion_studio(
  p_nota text default null,
  p_max_usos integer default null,
  p_dias integer default null
)
returns text
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
  v_abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_cod text;
  v_bytes bytea;
  i int;
begin
  -- coalesce: un NULL de cualquiera de las dos no puede abrir la puerta.
  if not coalesce(public.is_creator() or public.is_platform_admin(), false) then
    raise exception 'Solo el Creador crea invitaciones.' using errcode = '42501';
  end if;
  loop
    v_bytes := extensions.gen_random_bytes(10);
    v_cod := 'STUDIO-';
    for i in 0..9 loop
      v_cod := v_cod || substr(v_abc, (get_byte(v_bytes, i) % length(v_abc)) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.studio_invitaciones where codigo = v_cod);
  end loop;
  insert into public.studio_invitaciones (codigo, nota, max_usos, vence_en)
  values (v_cod, nullif(trim(p_nota), ''), p_max_usos,
          case when p_dias is null then null else now() + make_interval(days => p_dias) end);
  return v_cod;
end $fn$;

revoke all on function public.crear_invitacion_studio(text, integer, integer) from public, anon;
grant execute on function public.crear_invitacion_studio(text, integer, integer) to authenticated;

-- ── 4 · El Alma solo despierta con invitación ───────────────────────
-- Igual a 0093 salvo el bloque marcado «0149».
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_name text := coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1));
  v_country text := nullif(new.raw_user_meta_data->>'country','');
  v_codigo text := upper(trim(coalesce(new.raw_user_meta_data->>'invitacion', '')));
  v_rank integer; v_council boolean := false; v_alma uuid;
begin
  -- La cuenta nace para trabajar en una empresa: ni Alma, ni insignias, ni un
  -- eco en el Árbol contando que despertó alguien que nunca cruzó nada.
  if new.raw_user_meta_data->>'origen' = 'company' then
    return new;
  end if;

  -- Lo mismo si la están esperando con una invitación a una empresa. Esto no
  -- depende de que quien crea la cuenta se acuerde de marcarla.
  if exists (
    select 1 from public.user_invitations i
     where lower(i.email) = lower(new.email)
       and i.used_at is null
       and i.expires_at > now()
  ) then
    return new;
  end if;

  -- 0149 · Sin un código vigente no hay Alma. El UPDATE gasta el uso y
  -- comprueba en la misma sentencia, así que dos altas a la vez no pueden
  -- pasarse del tope.
  update public.studio_invitaciones
     set usos = usos + 1
   where codigo = v_codigo
     and activa
     and (vence_en is null or vence_en > now())
     and (max_usos is null or usos < max_usos);
  if not found then
    return new;
  end if;
  insert into public.studio_invitacion_usos (codigo, user_id) values (v_codigo, new.id)
    on conflict (user_id) do nothing;

  select count(*) into v_rank from public.almas where coalesce(is_founding,false) = false;
  v_council := (v_rank < 50);
  insert into public.almas (user_id, name, role, level, xp, essence, affinity, country, council, bio)
  values (new.id, v_name, 'Creador', 'EMBER', 0, 0,
    nullif(new.raw_user_meta_data->>'affinity',''), v_country, v_council,
    'Una nueva Alma en ANIMA. Aquí empieza tu trayectoria.')
  returning id into v_alma;
  insert into public.soul_timeline (user_id, event_type, title, description)
  values (new.id, 'despertar', 'Tu Alma despertó.', 'Bienvenida a ANIMA.');
  insert into public.soul_badges (user_id, code) values (new.id, 'explorador') on conflict do nothing;
  if v_council then
    insert into public.soul_badges (user_id, code) values (new.id, 'alma_fundadora') on conflict do nothing;
  end if;
  insert into public.echoes (alma_id, alma_name, country, kind, text)
  values (v_alma, split_part(v_name,' ',1), v_country, 'despertar',
          '✦ ' || split_part(v_name,' ',1) || ' despertó' || coalesce(' en ' || v_country, ''));
  return new;
end;
$function$;

comment on function public.handle_new_user() is
  'Despierta un Alma solo si la cuenta trae un código vigente de studio_invitaciones (y lo gasta). Nunca a cuentas de empresa: origen=company o invitación de empresa vigente.';

commit;
