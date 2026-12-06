---
title: Publicar el registro de cambios una sola vez
description: El registro de cambios se construye una vez a partir de la versión por defecto y se sirve sin versión; las copias por versión redirigen.
status: accepted
date: 2026-12-04
navigation: false
---

# ADR-0017 — Publicar el registro de cambios una sola vez

## Contexto

Desde septiembre de 2026, una sección de registro de cambios se publicaba por versión de la documentación: cada versión leía su propio `CHANGELOG.md` y lo servía dentro de esa versión, así que `/v2.x/releases` estaba junto a `/v2.x/guides`, y cada versión tenía que traer el fichero. El objetivo era que quien cambia de versión se quedara en el registro. En la práctica, la lista de versiones publicadas llevaba su propio selector de versión, que pregunta «¿qué versión de las versiones?» en la página que es la lista de versiones (#220).

## Decisión

Construiremos una sección de registro de cambios una sola vez, a partir del `CHANGELOG.md` de la versión por defecto, y la serviremos en una URL sin versión. El tipo `changelog` vuelve a ser `global`. Las URL de las copias por versión responden con un 301: la página de una versión publicada a la misma, y todo aquello para lo que el registro no tiene página a su resumen, en el idioma del lector. Ninguna clave de configuración recupera las copias.

## Consecuencias

Un registro de cambios solo crece, así que el fichero de la versión por defecto ya contiene cada versión que tenía una copia anterior; no se pierde nada que un lector pudiera abrir antes. El selector de versión desaparece del registro por la regla que ya lo oculta donde hay una sola versión. Una versión que no es la por defecto ya no necesita un `CHANGELOG.md`. Un lector de una versión antigua que abre el registro sale del espacio de URL de esa versión, y el conmutador ya no lo mantiene en el registro al cambiar de versión. Retirar las páginas por versión es un cambio incompatible para los sitios que las enlazaban, suavizado por las redirecciones.

## Alternativas consideradas

**Ocultar el selector solo en las secciones de registro de cambios.** Mantiene cada copia por versión y su obligación en la compilación, y añade a la barra lateral y a la hoja móvil un caso especial para un solo tipo de sección.

**Una opción por sección para apagar el selector.** Configuración pública nueva para un problema que solo tiene el registro de cambios, y que después nunca podría retirarse.
