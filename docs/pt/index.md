---
title: Documentação do duxt
description: Uma camada Nuxt que transforma a pasta docs de um repositório num site de documentação versionado e com vários repositórios.
icon: lucide:book-open-text
navigation: false
---

O duxt é uma camada Nuxt para sites de documentação. Estende-a, coloca Markdown em `docs/` e tens um site de documentação com navegação, índice, pesquisa, tema, `llms.txt` e um servidor MCP.

```ts [nuxt.config.ts]
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt']
});
```

Para uma única pasta `docs/`, essa linha é toda a configuração. Não escreves nenhuma coleção, nenhum layout nem nenhum `content.config.ts`. A [instalação](/getting-started/installation) leva-te daí até um site a funcionar.

Instala o duxt, escreve Markdown e volta quando precisares de uma funcionalidade. Cada funcionalidade tem uma página, com o índice à direita.

## Começar

O caminho de uma pasta vazia até um site a funcionar, como a configuração se junta, como o duxt é construído e como se compara com outras ferramentas.

::page-cards{path="/getting-started"}
::

## Escrever páginas

Páginas, Markdown e os componentes que escreves nele.

::page-cards{path="/writing"}
::

## Fontes e versões

Repositórios, versões, idiomas e edições.

::page-cards{path="/sources"}
::

## Documentação de API e mais

OpenAPI, Bruno, changelogs, providers Terraform, wikis e os teus próprios tipos de secção.

::page-cards{path="/content-types"}
::

## Personalizar

Tema, navegação, atalhos de teclado e camadas de extensão.

::page-cards{path="/customization"}
::

## Feedback e análise

Feedback sobre páginas, eventos de análise, consentimento e PostHog.

::page-cards{path="/analytics"}
::

## Pesquisa, SEO e IA

SEO, `llms.txt` e MCP, Typesense e Meilisearch.

::page-cards{path="/discovery"}
::

## Compilar e implementar

Implementação, cache, verificações de compilação, devtools, bases de dados e pacotes de conteúdo.

::page-cards{path="/operations"}
::

## Referência

Chaves de configuração, frontmatter, opções de fonte, componentes Markdown e da camada, composables, rotas e a CLI.

::page-cards{path="/reference"}
::

## Sobre o duxt

Ícones, marca, créditos e segurança das dependências.

::page-cards{path="/about"}
::

## Contribuir

Como o repositório do duxt está organizado, verificado, ramificado, lançado e implementado.

::page-cards{path="/contributing"}
::

::callout{type="info" title="Encontraste um erro?"}
Se algo nestas páginas estiver errado ou desatualizado, [abre um issue](https://github.com/kirchDev/duxt/issues).
::
