---
title: Documentação
description: Uma camada Nuxt que transforma a pasta docs de um repositório num site de documentação versionado e multirrepositório.
icon: lucide:book-open-text
navigation: false
---

Tudo o que o duxt faz, em quatro partes. Comece pela esquerda se for novo, ou
escolha a parte que veio procurar.

## Começar

::page-cards{path="/getting-started"}
::

## Conceitos

As páginas de introdução levam-te do nada até um site a funcionar. Estas
explicam o que são as peças, onde ficam as junções e porque cada uma é feita
como é.

::page-cards{path="/concepts"}
::

## Guias

Cada página aqui completa uma tarefa e termina com uma lista de verificação. O
modelo por trás delas está nos [Conceitos](/concepts/layers); cada chave que definem
está na [Referência](/reference/configuration).

::page-cards{path="/guides"}
::

## Referência

O que quem a consome pode escrever, invocar ou substituir. **Um nome
documentado aqui faz parte da superfície pública**: renomeá-lo é uma alteração
incompatível da camada, que é o que torna estas páginas dignas de confiança.

::page-cards{path="/reference"}
::

### Composables

Importados automaticamente, como qualquer composable numa camada Nuxt — sem
linha de import.

Cada página nomeia a assinatura, o que vem de volta, e a única coisa a seu
respeito que o tipo de retorno não torna óbvia.

#### Configuração e conteúdo

Começa por aqui num componente substituído: estas cinco respondem a «o que diz
este site» e «de que faz parte esta página».

#### Caminhos e versões

O caminho de uma página de documentação e um URL não são a mesma string: o URL
transporta o locale, o repositório e a versão. Estas quatro são a junção entre
eles.

#### Experiência de leitura

Tudo o que faz o site comportar-se como um sítio onde alguém está a ler, e não
como um conjunto de documentos.

### Componentes — Página

A proveniência, o controlo de cópia, o bloco de feedback e o cartão à volta de
um bloco de código.

### Endpoints

É tudo gerado a partir das mesmas coleções que as páginas apresentam, por isso
nada disto pode divergir do que está publicado.

Tudo o que um modelo lê, e porque existem dois ficheiros llms, está em
[Leitores automáticos](/concepts/machine-readers).

## Extensões

Uma extensão é uma camada Nuxt publicada ao lado do duxt e não dentro dele. Um
site que a quer acrescenta-a a `extends` ao lado de `@kirchdev/duxt`; um site
que não a usa não transporta nada do seu código. Cada página instala uma. Aquilo
em que assentam está em [Hooks](/reference/hooks).

::page-cards{path="/add-ons"}
::

Duas coisas não estão aqui de propósito. Como contribuir para o próprio duxt
está em
[`CONTRIBUTING.md`](https://github.com/kirchDev/duxt/blob/main/CONTRIBUTING.md),
e as decisões por trás da camada estão registadas nas
[Decisões de arquitetura](/adr/decision-log).

Aquilo em que a camada assenta, e aquilo de que partiu, está nos
[Créditos](/credits).
