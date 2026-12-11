---
title: Documentación de duxt
description: Una capa de Nuxt que convierte la carpeta docs de un repositorio en un sitio de documentación versionado y multirrepositorio.
icon: lucide:book-open-text
navigation: false
---

duxt es una capa de Nuxt para sitios de documentación. Extiéndela, pon Markdown en `docs/` y tendrás un sitio de documentación con navegación, índice, búsqueda, tema, `llms.txt` y un servidor MCP.

```ts [nuxt.config.ts]
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt']
});
```

Para una sola carpeta `docs/`, esa línea es toda la configuración. No escribes ninguna colección, ningún layout ni ningún `content.config.ts`. La [instalación](/getting-started/installation) te lleva desde ahí hasta un sitio en marcha.

Instala duxt, escribe Markdown y vuelve por la función que necesites. Cada función tiene una página, con su índice a la derecha.

## Primeros pasos

El camino de una carpeta vacía a un sitio en marcha, cómo se combina la configuración, cómo está construido duxt y cómo se compara con otras herramientas.

::page-cards{path="/getting-started"}
::

## Escribir páginas

Páginas, Markdown y los componentes que escribes en él.

::page-cards{path="/writing"}
::

## Fuentes y versiones

Repositorios, versiones, idiomas y ediciones.

::page-cards{path="/sources"}
::

## Documentación de API y más

OpenAPI, Bruno, changelogs, proveedores de Terraform, wikis y tus propios tipos de sección.

::page-cards{path="/content-types"}
::

## Personalizar

Tema, navegación, atajos de teclado y capas de extensión.

::page-cards{path="/customization"}
::

## Comentarios y analítica

Comentarios sobre páginas, eventos de analítica, consentimiento y PostHog.

::page-cards{path="/analytics"}
::

## Búsqueda, SEO e IA

SEO, `llms.txt` y MCP, Typesense y Meilisearch.

::page-cards{path="/discovery"}
::

## Compilar y desplegar

Despliegue, caché, comprobaciones de compilación, devtools, bases de datos y paquetes de contenido.

::page-cards{path="/operations"}
::

## Referencia

Claves de configuración, frontmatter, opciones de fuente, componentes Markdown y de la capa, composables, rutas y la CLI.

::page-cards{path="/reference"}
::

## Acerca de duxt

Iconos, marca, créditos y seguridad de dependencias.

::page-cards{path="/about"}
::

## Contribuir

Cómo se organiza, se comprueba, se ramifica, se publica y se despliega el repositorio de duxt.

::page-cards{path="/contributing"}
::

::callout{type="info" title="¿Has encontrado un error?"}
Si algo en estas páginas está mal o desactualizado, [abre un issue](https://github.com/kirchDev/duxt/issues).
::
