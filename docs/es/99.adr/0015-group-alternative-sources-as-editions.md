---
title: Agrupar fuentes alternativas como ediciones
description: Marcar fuentes existentes como la misma documentación en otro lenguaje o stack, un grupo por sitio.
status: accepted
date: 2026-12-03
navigation: false
---

# ADR-0015 — Agrupar fuentes alternativas como ediciones

## Contexto

Un framework documentado en varios lenguajes (PHP, Go, Rust) necesita un sitio en el que cada lenguaje sea su propio árbol, con sus propias versiones y navegación, y en el que un lector pueda pasar a la página equivalente en otro lenguaje. duxt sirve varios repositorios y versiones, pero nada indica que dos fuentes sean la misma documentación para otro stack. Un selector, las páginas equivalentes y la búsqueda limitada a una edición necesitan ese dato. En duxt, «idioma» ya significa la locale, y `flavor` ya está ocupado en una fuente.

## Decisión

Agrupamos fuentes existentes como ediciones bajo una única clave de primer nivel, `editions`. Una edición hace referencia a una fuente por el `slug` que esta ya reclama, y no añade ningún tipo nuevo de fuente ni ningún hook nuevo. Un sitio tiene un solo grupo. Cada edición se sirve bajo su propio prefijo, también la primera, para que ninguna parezca la principal. La primera entrada es la edición principal, y una URL sin prefijo de edición redirige (301) a la misma ruta en ella. La compilación rechaza una edición que no nombra ninguna fuente, una fuente listada dos veces y una fuente de edición sin `slug`, y registra la edición de cada colección en el manifiesto resuelto.

## Consecuencias

Etiqueta, orden y edición principal viven en una sola lista en lugar de repartirse entre las entradas de fuente. Un sitio sin ediciones se compila y se sirve exactamente como antes. Añadir ediciones a un sitio existente mueve su árbol principal bajo un prefijo; la redirección mantiene vivos los enlaces antiguos, a costa de una regla de ruta por página. Un segundo eje, como lenguaje × plataforma, queda fuera de alcance hasta que un consumidor lo necesite, porque sería un producto cruzado de colecciones.
