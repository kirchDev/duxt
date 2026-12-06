---
title: Publicar o registo de alterações uma só vez
description: O registo de alterações é construído uma vez a partir da versão predefinida e servido sem versão; as cópias por versão redirecionam.
status: accepted
date: 2026-12-04
navigation: false
---

# ADR-0017 — Publicar o registo de alterações uma só vez

## Contexto

Desde setembro de 2026, uma secção de registo de alterações era publicada por versão da documentação: cada versão lia o seu próprio `CHANGELOG.md` e servia-o dentro dessa versão, de modo que `/v2.x/releases` ficava ao lado de `/v2.x/guides`, e cada versão tinha de trazer o ficheiro. O objetivo era que quem muda de versão ficasse no registo. Na prática, a lista de versões publicadas tinha o seu próprio seletor de versão, que pergunta «que versão das versões?» na página que é a lista de versões (#220).

## Decisão

Vamos construir uma secção de registo de alterações uma só vez, a partir do `CHANGELOG.md` da versão predefinida, e servi-la num URL sem versão. O tipo `changelog` volta a ser `global`. Os URLs das cópias por versão respondem com um 301: a página de uma versão publicada para a mesma, e tudo aquilo para que o registo não tem página para a sua visão geral, no idioma do leitor. Nenhuma chave de configuração traz as cópias de volta.

## Consequências

Um registo de alterações só cresce, por isso o ficheiro da versão predefinida já contém cada versão que uma cópia mais antiga tinha; nada do que um leitor podia abrir se perde. O seletor de versão desaparece do registo pela regra que já o esconde onde há uma só versão. Uma versão que não é a predefinida já não precisa de um `CHANGELOG.md`. Um leitor de uma versão mais antiga que abre o registo sai do espaço de URLs dessa versão, e o seletor já não o mantém no registo quando muda de versão. Retirar as páginas por versão é uma alteração incompatível para os sites que as ligavam, atenuada pelos redirecionamentos.

## Alternativas consideradas

**Esconder o seletor só nas secções de registo de alterações.** Mantém cada cópia por versão e a sua obrigação na compilação, e acrescenta à barra lateral e à folha móvel um caso especial para um único tipo de secção.

**Uma opção por secção para desligar o seletor.** Configuração pública nova para um problema que só o registo de alterações tem, e que depois nunca poderia ser retirada.
