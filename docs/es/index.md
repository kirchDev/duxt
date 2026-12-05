---
title: Documentación
description: Una capa de Nuxt que convierte la carpeta docs de un repositorio en un sitio de documentación versionado y multirrepositorio.
icon: lucide:book-open-text
navigation: false
---

Todo lo que hace duxt, en cuatro partes. Empieza por la izquierda si es tu
primera vez, o ve directamente a la parte que buscas.

## Primeros pasos

::page-cards{path="/getting-started"}
::

## Conceptos

Las páginas de inicio te llevan de cero a un sitio en marcha. Estas explican qué
son las piezas, dónde están las costuras y por qué cada una está construida como
está.

::page-cards{path="/concepts"}
::

## Guías

Cada página de aquí completa una tarea y termina con una lista de comprobación.
El modelo que hay detrás está en [Conceptos](/concepts/layers); cada clave que definen
está en la [Referencia](/reference/configuration).

::page-cards{path="/guides"}
::

## Referencia

Lo que quien la consume puede escribir, invocar o sobrescribir. **Un nombre
documentado aquí forma parte de la superficie pública**: renombrarlo es un
cambio incompatible de la capa, que es lo que hace que valga la pena depender de
estas páginas.

::page-cards{path="/reference"}
::

### Composables

Se importan automáticamente, como todo composable de una capa Nuxt — sin línea
de import.

Cada página nombra la firma, qué devuelve y lo único que no resulta obvio a
partir del tipo de retorno.

#### Configuración y contenido

Empieza aquí en un componente reemplazado: estos cinco responden a «qué dice
este sitio» y «de qué forma parte esta página».

#### Rutas y versiones

Una ruta de documentación y una URL no son la misma cadena: la URL lleva el
locale, el repositorio y la versión. Estos cuatro son la costura entre ambas.

#### Experiencia de lectura

Todo lo que hace que el sitio se comporte como un lugar en el que alguien lee y
no como un conjunto de documentos.

### Componentes — Página

La procedencia, el control de copiar, el bloque de opiniones y la tarjeta
alrededor de un bloque de código.

### Endpoints

Todo ello se genera a partir de las mismas colecciones desde las que se
representan las páginas, así que nada de ello puede desviarse de lo publicado.

Todo lo que lee un modelo, y por qué hay dos archivos llms, está en
[Lectores automáticos](/concepts/machine-readers).

## Complementos

Un complemento es una capa de Nuxt publicada junto a duxt, no dentro de él. Un
sitio que lo quiere lo añade a `extends` junto a `@kirchdev/duxt`; un sitio que
no lo usa no carga nada de su código. Cada página instala uno. Aquello sobre lo
que se construyen está en [Hooks](/reference/hooks).

::page-cards{path="/add-ons"}
::

Dos cosas no están aquí a propósito. Cómo contribuir a duxt está en
[`CONTRIBUTING.md`](https://github.com/kirchDev/duxt/blob/main/CONTRIBUTING.md),
y las decisiones detrás de la capa están registradas en
[Decisiones de arquitectura](/adr/decision-log).

Sobre qué se construye la capa, y después de qué se construyó, está en
[Créditos](/credits).
