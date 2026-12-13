---
title: Registrar comprobaciones de disponibilidad en Nitro
description: Las capas Nuxt aportan comprobaciones en tiempo de ejecución mediante un hook tipado de Nitro.
status: accepted
date: 2026-12-13
---

## Contexto

Las capas opcionales de Meilisearch y Typesense administran la configuración de sus servicios. El operador autoriza las sondas de forma explícita. La solicitud y su plazo se conocen en tiempo de ejecución.

## Decisión

Nitro ejecuta `duxt:health:checks` una vez por cada solicitud de disponibilidad. Meilisearch y Typesense registran sus funciones cuando se activa la opción. La capa de prueba de extensiones registra su propia comprobación para `check:extensions`.

El núcleo ejecuta las funciones, controla el plazo y prepara el estado y la respuesta. Cada función recibe el evento H3 y una señal de cancelación. Los motivos se escriben en el registro del servidor.

## Consecuencias

Un fallo del servicio de búsqueda aporta `warn`. Un fallo de Content aporta `fail`. La sonda de vida funciona de forma independiente.
