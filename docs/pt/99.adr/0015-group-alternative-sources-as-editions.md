---
title: Agrupar fontes alternativas como edições
description: Marcar fontes existentes como a mesma documentação noutra linguagem ou stack, um grupo por site.
status: accepted
date: 2026-12-03
navigation: false
---

# ADR-0015 — Agrupar fontes alternativas como edições

## Contexto

Um framework documentado em várias linguagens (PHP, Go, Rust) precisa de um site em que cada linguagem seja a sua própria árvore, com versões e navegação próprias, e em que um leitor possa passar para a página correspondente noutra linguagem. O duxt serve vários repositórios e versões, mas nada diz que duas fontes são a mesma documentação para outra stack. Um seletor, páginas correspondentes e uma pesquisa limitada a uma edição precisam desse facto. No duxt, «idioma» já significa a locale, e `flavor` já está ocupado numa fonte.

## Decisão

Agrupamos fontes existentes como edições sob uma única chave de primeiro nível, `editions`. Uma edição refere-se a uma fonte pelo `slug` que esta já reclama, e não acrescenta nenhum tipo novo de fonte nem nenhum hook novo. Um site tem um só grupo. Cada edição é servida sob o seu próprio prefixo, incluindo a primeira, para que nenhuma pareça a principal. A primeira entrada é a edição principal, e um URL sem prefixo de edição redireciona (301) para o mesmo caminho nela. A compilação rejeita uma edição que não nomeia nenhuma fonte, uma fonte listada duas vezes e uma fonte de edição sem `slug`, e regista a edição de cada coleção no manifesto resolvido.

## Consequências

Rótulo, ordem e edição principal vivem numa só lista em vez de espalhados pelas entradas de fonte. Um site sem edições compila e serve exatamente como antes. Acrescentar edições a um site existente move a sua árvore principal para debaixo de um prefixo; o redirecionamento mantém os links antigos a funcionar, ao custo de uma regra de rota por página. Um segundo eixo, como linguagem × plataforma, fica fora de alcance até um consumidor precisar dele, porque seria um produto cartesiano de coleções.
