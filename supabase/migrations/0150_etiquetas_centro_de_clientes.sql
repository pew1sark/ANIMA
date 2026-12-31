-- =====================================================================
-- 0150 · Etiquetas en el Centro de clientes (ANIMA STUDIO)
--
-- El Alma le pone etiquetas propias a cada persona («urgente», «volver a
-- llamar», «empresa»…) para reubicarla, filtrar y hacer seguimiento.
-- Se guardan en cada envío de esa persona: STUDIO junta en pantalla los
-- envíos que comparten teléfono, correo o nombre, y deja el mismo juego de
-- etiquetas en todos. Nada se fusiona ni se borra en la base.
--
-- Solo agrega una columna con valor por defecto: las filas que ya están
-- quedan con la lista vacía y la política client_leads_own (dueño del
-- Alma) sigue cubriendo leer y escribir la columna nueva.
-- =====================================================================

alter table public.client_leads
  add column if not exists tags text[] not null default '{}'::text[];

-- Pocas y cortas: así siguen cabiendo en la fila de la lista.
-- (Un CHECK no admite subconsultas: la regla va en una función inmutable.)
create or replace function public.lead_tags_validas(t text[])
returns boolean language sql immutable set search_path = '' as $$
  select cardinality(t) <= 12
     and not exists (select 1 from unnest(t) x where x is null or length(x) = 0 or length(x) > 30);
$$;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'client_leads_tags_limite'
                 and conrelid = 'public.client_leads'::regclass) then
    alter table public.client_leads add constraint client_leads_tags_limite
      check (public.lead_tags_validas(tags));
  end if;
end $$;

-- Filtrar por etiqueta sin recorrer toda la tabla.
create index if not exists client_leads_tags on public.client_leads using gin (tags);

comment on column public.client_leads.tags is
  'Etiquetas que el Alma le pone a la persona en el Centro de clientes (mismo juego en todos sus envíos).';
