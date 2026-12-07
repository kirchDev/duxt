---
title: Publicar los paquetes en una sola línea de versiones
description: La capa y sus capas complementarias comparten una línea de versiones enlazada y un pull request de publicación; solo se publican los paquetes modificados.
status: accepted
date: 2026-12-07
navigation: false
---

Reemplaza en parte
[ADR-0011](/adr/0011-host-the-provider-layers-in-a-turborepo-monorepo): el
monorepo, su estructura y las etiquetas por componente se mantienen; los
paquetes comparten una línea de versiones y release-me sustituye a
release-please.

## Contexto

ADR-0011 hizo de cada paquete su propia unidad de publicación y rechazó una
versión compartida, porque volvería a publicar paquetes sin cambios con un
número nuevo. Las capas complementarias se compilan y prueban contra la capa en
la misma verificación, y cada una llevaba un número que no decía nada de la capa
con la que se publicó.

## Decisión

Publicamos `@kirchdev/duxt` y sus capas complementarias como una familia
enlazada con release-me. Una publicación toma la versión más alta de la familia
más el incremento, y solo se publican los paquetes que cambiaron. Todos pasan
por un único pull request de publicación. Cada paquete conserva su propia
etiqueta `<name>@vX.Y.Z`.

## Consecuencias

Los paquetes publicados juntos llevan el mismo número, así que una versión dice
cuáles pertenecen a una misma publicación. Un paquete sin cambios no se vuelve a
publicar, que era la objeción a una versión compartida. Por eso un paquete se
salta números, y un hueco en sus publicaciones no significa nada.

Una capa complementaria puede publicarse sin la capa, así que la versión más
reciente de la familia no siempre es una versión de la capa. Lo que busque la
última publicación tiene que leer las etiquetas de toda la familia.

El trusted publisher de cada paquete en npm nombra el archivo del workflow de
publicación, así que renombrarlo detiene la publicación hasta cambiar también
npm.

## Alternativas consideradas

**Versiones independientes**, como en ADR-0011. Cada número es exacto para su
paquete, y ninguno dice con qué publicación de la capa salió.

**Una versión fija para todos los paquetes.** La más fácil de leer, pero vuelve
a publicar paquetes que nadie cambió.
