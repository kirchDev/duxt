---
title: Manter a pesquisa por coleção do Content como padrão
description: Um único índice sobre todas as fontes foi medido contra a pesquisa de um índice por coleção do Content e não é o padrão da camada; o hook de compilação transforma-o antes numa camada fornecedora.
status: accepted
date: 2026-09-12
navigation: false
---

## Contexto

A pesquisa é um índice por coleção. `useDuxtSearch()` chama o
`useSearchCollection()` do Content uma vez por fonte ativa, o que descarrega o
`sql_dump.txt` dessa coleção e constrói um índice FTS5 no navegador sobre SQLite
em WASM. Desta única forma decorrem três queixas:

- **A carga cresce com o modelo.** Um despejo por coleção ativa, e as coleções
  multiplicam-se como fontes × versões × idiomas. O multi-fonte é a proposta do
  duxt, e a pesquisa paga-a linearmente.
- **As fontes não podem ser classificadas umas contra as outras.** Cada base de
  dados classifica dentro de si própria, por isso `interleave()` alterna as
  listas por fonte: a posição é a única coisa comparável que existe.
- **Sem tolerância a gralhas no caminho principal.** O FTS5 casa termos e
  prefixos, nunca aproximações, pelo que `useFuzzySearch()` mantém um segundo
  índice sobre as mesmas secções e carrega a cada falha.

O [Pagefind](https://pagefind.app/) responde em princípio às três: um índice
fatiado do qual o navegador só busca uma parte, uma lista classificada única com
filtros e — como padrão do Starlight — a resposta do projeto mais comparável. A
sua API de Node aceita registos em vez de HTML compilado, pelo que
`addCustomRecord` consome `duxt:search:records` diretamente e a camada nunca tem
de exigir uma estratégia de renderização aos sites que a estendem.

Foi medido em vez de discutido, sobre o conteúdo real de `www/`: 33 coleções,
2.918 páginas, **11.937 registos** em cinco idiomas e quatro versões.
`scripts/search-index-bench.ts` calculou os números abaixo, e
`tests/search-index-bench.test.ts` fixa a regra pela qual foram lidos.

Ver [a medição](https://github.com/kirchDev/duxt/blob/dev/apps/www/scripts/search-index-bench.md).

## Decisão

**A pesquisa por coleção do Content mantém-se como padrão da camada.** O
Pagefind não é adotado como aquilo que o duxt entrega.

Dos três problemas, um índice único resolve um por inteiro, outro apenas dentro
de um idioma, e o terceiro agrava-o — acrescentando ainda uma lei de crescimento
do número de ficheiros que colide com a plataforma onde o próprio site da camada
é publicado. Um padrão muda-se por um ganho claro, não por uma troca, e dois em
três é uma forma diferente, não uma melhor.

**O Pagefind continua disponível, como camada e não como padrão.**
`duxt:search:records` foi aberto exatamente para isto, e a medição confirmou que
o contrato não precisa de adaptação: `url`, `title`, `content`, `source`,
`version` e `locale` correspondem campo a campo a `addCustomRecord`, e os
filtros que saem são as identidades de fonte e as etiquetas de versão que o duxt
já calcula. Quem quiser um índice único escreve
`extends: ['@kirchdev/duxt', 'duxt-pagefind']` e paga o número de ficheiros de
forma consciente.

**A regra sobrevive ao candidato.** `searchIndexVerdict`, em
`scripts/search-index-bench.ts`, enuncia as seis condições que um substituto tem
de cumprir — carga sensivelmente menor, fontes classificadas em conjunto,
tolerância a gralhas preservada, apenas em tempo de compilação, binários que
cubram `engines` e saída dentro do limite de ficheiros do deploy — e devolve
aquelas que um candidato falha. O «não» deste ADR é um valor que essa função
devolve.

## Consequências

Os leitores mantêm uma pesquisa que descarrega mais e depois responde offline, e
mantêm a tolerância a gralhas que o Fuse dá. A queixa sobre a carga fica por
resolver: quem reúne muitas fontes continua a pagar por coleção ativa, e essa é
a razão mais forte para voltar ao assunto.

Voltar ao assunto é barato e os termos estão escritos. Se o Pagefind ganhasse
correspondência difusa, ou emitisse fragmentos em menos ficheiros, duas
condições inverter-se-iam; um candidato que indexasse todos os idiomas num único
espaço pesquisável inverteria uma terceira. Corram de novo o banco de ensaio em
vez de reargumentar o caso — e registem um novo ADR que substitua este, porque
estes registos são apenas acrescentados.

Nada disto restringe um serviço externo. O Meilisearch e o Typesense respondem
às três queixas e nunca foram candidatos a *padrão*, porque um padrão não pode
exigir a um consumidor que opere ou compre um serviço; consomem o mesmo hook.
