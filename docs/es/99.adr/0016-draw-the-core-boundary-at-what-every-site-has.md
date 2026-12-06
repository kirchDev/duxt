---
title: Trazar el límite del núcleo en lo que tiene todo sitio
description: Una funcionalidad sale del núcleo por sus propias dependencias o por un formato que solo leen algunos sitios, nunca por su tamaño.
status: accepted
date: 2026-12-02
navigation: false
---

# ADR-0016 — Trazar el límite del núcleo en lo que tiene todo sitio

## Contexto

Varios tipos de sección y proveedores habían salido de `@kirchdev/duxt` hacia paquetes propios, y cada extracción se argumentó desde cero. El changelog volvió a plantear la pregunta (#158). Es extenso, pero no trae ninguna dependencia propia y se apoya en partes del núcleo que usa todo sitio versionado: los colaboradores de git, las etiquetas de componente, el selector de versión, el aviso de ciclo de vida y el feed. Sin una regla escrita, cada nuevo tipo de sección habría reabierto la misma discusión, y el tamaño por sí solo seguía sugiriendo extracciones que habrían costado más costuras de las que ahorraban.

## Decisión

Mantendremos una funcionalidad en el núcleo cuando se apoye en lo que tiene todo sitio de documentación: Markdown, git y versiones. Una funcionalidad sale del núcleo cuando trae dependencias que el núcleo no llevaría de otro modo, o cuando lee un formato o un servicio de terceros que solo usan algunos sitios. El número de líneas no es un criterio.

Una funcionalidad sale por las costuras que ya existen: las contribuciones de build, `sectionTypes` y el hook de búsqueda. No abriremos una nueva costura pública solo para que algo pueda extraerse.

Una dependencia cargada bajo demanda y usada directamente por el contenido Markdown, como Mermaid, no cuenta contra el núcleo.

Cuando se decidió, la regla mantuvo en el núcleo el changelog, la ruta RSS, las versiones, la búsqueda, `llms.txt` y MCP. La ruta RSS sirve cualquier sección que nombre el feed, no solo un changelog. MCP trae un toolkit propio, y la regla lee esa dependencia por lo que sirve: las páginas propias de cada sitio, a cualquier agente, una capacidad que tiene todo sitio y no un formato que solo leen algunos. Sacó los adaptadores de OpenAPI, Bruno y Terraform/OpenTofu (#129), adonde ya habían ido los proveedores de búsqueda y la wiki.

## Consecuencias

La pregunta tiene una respuesta que un revisor puede comprobar contra las dependencias y entradas de una funcionalidad, en vez de su tamaño. El núcleo lleva código que un sitio sin, por ejemplo, changelog nunca usa; la costura de contribuciones solo evita que genere páginas allí. Una funcionalidad que la regla movería, pero que ninguna costura existente puede llevar, se queda en el núcleo hasta que una costura se justifique por sí misma, así que una extracción puede esperar a trabajo de diseño ajeno.

## Alternativas consideradas

**Extraer el changelog a su propio paquete.** Reduciría el núcleo, pero exige nuevas costuras en el versionado, los metadatos de git y el feed, para un paquete sin dependencias propias.

**Extraer solo la ruta RSS**, la única pieza siempre registrada. Perdió porque el feed sirve cualquier sección nombrada, no solo el changelog.
