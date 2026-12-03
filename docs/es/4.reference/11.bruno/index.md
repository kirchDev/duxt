---
title: Colecciones Bruno
description: Una colección Bruno como referencia centrada en peticiones con un archivo descargable.
icon: lucide:send
---

Una fuente apunta a una carpeta de archivos `.bru` y duxt crea un resumen, una
página por carpeta, una por petición y un archivo de la versión e idioma que se
están viendo.

Es deliberadamente más limitada que [OpenAPI](/reference/openapi): Bruno es un
artefacto de cliente con peticiones, carpetas, cabeceras, cuerpos, scripts y
entornos, pero sin esquemas de respuesta ni componentes reutilizables. duxt
publica lo que dice la colección sin inventar una conversión a OpenAPI.

::callout{type="info"}
Necesita el complemento [Referencia de API](/add-ons/api-reference):
`extends: ['@kirchdev/duxt', '@kirchdev/duxt-api-reference']`.
::

::page-cards
::
