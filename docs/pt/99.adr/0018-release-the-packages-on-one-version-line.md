---
title: Publicar os pacotes numa só linha de versões
description: A camada e as suas camadas complementares partilham uma linha de versões ligada e um pull request de publicação; só os pacotes alterados são publicados.
status: accepted
date: 2026-12-07
navigation: false
---

Substitui em parte
[ADR-0011](/adr/0011-host-the-provider-layers-in-a-turborepo-monorepo): o
monorepo, a sua estrutura e as etiquetas por componente mantêm-se; os pacotes
partilham uma linha de versões e o release-me substitui o release-please.

## Contexto

O ADR-0011 fez de cada pacote a sua própria unidade de publicação e rejeitou uma
versão partilhada, porque voltaria a publicar pacotes sem alterações com um
número novo. As camadas complementares são compiladas e testadas contra a camada
na mesma verificação, e cada uma levava um número que nada dizia da camada com
que foi publicada.

## Decisão

Publicamos `@kirchdev/duxt` e as suas camadas complementares como uma família
ligada com o release-me. Uma publicação toma a versão mais alta da família mais
o incremento, e só os pacotes alterados são publicados. Todos passam por um
único pull request de publicação. Cada pacote mantém a sua própria etiqueta
`<name>@vX.Y.Z`.

## Consequências

Os pacotes publicados em conjunto levam o mesmo número, por isso uma versão diz
quais pertencem à mesma publicação. Um pacote sem alterações não volta a ser
publicado, e era essa a objeção a uma versão partilhada. Um pacote salta
portanto números, e uma falha nas suas publicações não significa nada.

Uma camada complementar pode ser publicada sem a camada, por isso a versão mais
recente da família nem sempre é uma versão da camada. O que procurar a última
publicação tem de ler as etiquetas de toda a família.

O trusted publisher de cada pacote no npm nomeia o ficheiro do workflow de
publicação, por isso mudar-lhe o nome para a publicação até o npm ser alterado
também.

## Alternativas consideradas

**Versões independentes**, como no ADR-0011. Cada número é exato para o seu
pacote, e nenhum diz com que publicação da camada saiu.

**Uma versão fixa para todos os pacotes.** A mais simples de ler, mas volta a
publicar pacotes que ninguém alterou.
