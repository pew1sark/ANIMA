-- =====================================================================
-- 0150 · ANIMA-2026 sigue abriendo la puerta
--
-- La 0149 deja fuera a propósito el código `ANIMA-2026`, porque es público.
-- Pero ya hay enlaces repartidos con él (/app/?invitacion=ANIMA-2026 y los
-- antiguos de umbral.html), y sin esta fila dejarían de servir el mismo día
-- en que se aplique la 0149.
--
-- Se carga sin tope ni vencimiento: es lo que vale hoy, ni más ni menos. La
-- diferencia es que ahora vive en la base y se puede apagar sin publicar nada:
--
--   update public.studio_invitaciones set activa = false
--    where codigo = 'ANIMA-2026';
--
-- Va justo después de la 0149. `do nothing` para que volver a correrla no
-- reactive el código si ya se apagó.
-- =====================================================================

insert into public.studio_invitaciones (codigo, nota)
values ('ANIMA-2026', 'Enlace original de STUDIO, repartido antes de la 0149')
on conflict (codigo) do nothing;
