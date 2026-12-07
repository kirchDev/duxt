---
title: Tirar a base de SEO do pacote Nuxt SEO
description: A camada instala o @nuxtjs/seo e entrega-lhe as etiquetas de head e os dados estruturados que antes escrevia à mão, guardando apenas as regras que dependem de versões e traduções.
status: accepted
date: 2026-09-08
navigation: false
---

::callout{type="info"}
**Substituído em parte por**
[ADR-0012](/adr/0012-load-the-nuxt-seo-modules-by-name): a escolha dos módulos e
a sua configuração mantêm-se; são carregados pelo nome em vez de através do
pacote.
::

## Contexto

A camada já distribuía três dos módulos do Nuxt SEO — robots, sitemap e imagem OG
—, escolhidos um a um à medida que cada necessidade surgia. Tudo o que eles não
cobrem estava escrito à mão: uma ligação canónica, um bloco `og:`/`twitter:` por
página e um `@graph` de JSON-LD montado dentro de um literal de modelo em
`[...slug].vue`.

Funcionava e era invisível. É aí que está o problema: nada disso estava coberto
por um teste, porque o SEO vive no HTML renderizado e não na lógica, e os testes
deste repositório cobrem deliberadamente apenas lógica pura. A página inicial — a
que mais provavelmente é partilhada — não tinha cartão social nenhum, a página de
erro era indexável e sete idiomas eram publicados sem um único `og:locale`. Cada
uma dessas falhas era uma omissão que ninguém conseguia ver.

A metade escrita à mão era também a que cresce. Os dados estruturados são uma
especificação de superfície ampla e com validadores próprios; cada nó acrescentado
à mão é um nó cuja forma é preciso acertar lendo a especificação.

## Decisão

A camada depende do `@nuxtjs/seo` e carrega-o como um único módulo, no lugar onde
estavam os três módulos nomeados — antes do `@nuxt/content`, porque a integração
do sitemap com o Content assim o exige.

O pacote é um alias, não um invólucro: a sua própria documentação afirma que «não
contém lógica própria». O que traz são os quatro módulos que faltavam —
`nuxt-schema-org` para o grafo, `nuxt-seo-utils` para a canónica automática e as
etiquetas sociais derivadas, `nuxt-link-checker`, e `nuxt-site-config` como o
único sítio de onde se lê `site.url` — mais o painel partilhado de devtools, que
dá conta dos que estiverem instalados.

Continua escrito à mão aquilo que os módulos não podem saber: a canónica de uma
página versionada aponta para a versão atual e não para a página que está a ser
renderizada, e `noindex` decorre de uma versão ser antiga ou de uma página ser
servida num idioma para o qual não foi traduzida.

## Consequências

Cada consumidor da camada instala sete módulos onde instalava três. É o preço da
decisão, e é pago também por sítios que não usem nenhum dos quatro novos.

Publicar uma `Organization` exige um facto que a camada não deve inventar, pelo
que fica à espera de uma nova chave `duxt.organization` e permanece ausente até
que um consumidor a preencha — a mesma postura da ADR-0005.

## Alternativas consideradas

**Manter os três módulos e acrescentar só o `nuxt-schema-org`.** A alteração mais
estreita, descartada pela canónica: a regra de versão e a canónica automática têm
de ser conciliadas de qualquer forma, e fazê-lo sem o `nuxt-seo-utils` significa
manter o bloco `og:`/`twitter:` escrito à mão que já tinha sido esquecido em duas
páginas.

**Escrever os dados estruturados à mão e mantê-los.** Funcionava, não tinha
dependência, e foi descartado porque o grafo já era a parte com mais
probabilidade de estar errada e menos de dar nas vistas — e porque uma segunda
página a pedir um segundo nó teria significado uma segunda cópia da identidade do
sítio embutida nela.

**Deixar o verificador de ligações partir a compilação.** Descartado porque dois
guardiões sobre uma mesma regra deixam o mais permissivo decidir quando uma
compilação parte. A verificação que percebe as versões e os recuos de idioma
desta camada é a sua própria.
