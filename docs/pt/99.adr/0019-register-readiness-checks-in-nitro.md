---
title: Registrar verificações de prontidão no Nitro
description: As camadas Nuxt adicionam verificações em tempo de execução por meio de um hook Nitro tipado.
status: accepted
date: 2026-12-13
---

## Contexto

As camadas opcionais Meilisearch e Typesense gerenciam a configuração de seus serviços. O operador autoriza as sondas explicitamente. A solicitação e o prazo são conhecidos em tempo de execução.

## Decisão

O Nitro chama `duxt:health:checks` uma vez por solicitação de prontidão. Meilisearch e Typesense registram suas verificações se a opção estiver habilitada. A camada de teste de extensões registra sua própria verificação para `check:extensions`.

O núcleo executa as funções, controla o prazo e agrega os status para montar a resposta. Cada função recebe o evento H3 e um sinal de cancelamento. Os motivos são registrados no log do servidor.

## Consequências

Uma falha no serviço de busca contribui com `warn`. Uma falha no Content contribui com `fail`. A sonda de atividade funciona de forma independente.
