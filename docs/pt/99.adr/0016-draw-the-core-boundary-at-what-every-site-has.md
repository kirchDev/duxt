---
title: Traçar o limite do núcleo no que todo o site tem
description: Uma funcionalidade sai do núcleo pelas suas próprias dependências ou por um formato que só alguns sites leem, nunca pelo tamanho.
status: accepted
date: 2026-12-02
navigation: false
---

# ADR-0016 — Traçar o limite do núcleo no que todo o site tem

## Contexto

Vários tipos de secção e fornecedores tinham saído de `@kirchdev/duxt` para pacotes próprios, e cada extração foi argumentada do zero. O changelog voltou a levantar a questão (#158). É extenso, mas não traz nenhuma dependência própria e apoia-se em partes do núcleo que todo o site versionado usa: os contribuidores do git, as tags de componente, o seletor de versão, o aviso de ciclo de vida e o feed. Sem uma regra escrita, cada novo tipo de secção teria reaberto a mesma discussão, e o tamanho por si só continuava a sugerir extrações que custariam mais costuras do que poupavam.

## Decisão

Manteremos uma funcionalidade no núcleo quando assenta no que todo o site de documentação tem: Markdown, git e versões. Uma funcionalidade sai do núcleo quando traz dependências que o núcleo de outro modo não carregaria, ou quando lê um formato ou um serviço de terceiros que só alguns sites usam. O número de linhas não é critério.

Uma funcionalidade sai pelas costuras que já existem: as contribuições de build, `sectionTypes` e o hook de pesquisa. Não abriremos uma nova costura pública só para que algo possa ser extraído.

Uma dependência carregada a pedido e usada diretamente pelo conteúdo Markdown, como o Mermaid, não conta contra o núcleo.

Quando se decidiu, a regra manteve no núcleo o changelog, a rota RSS, as versões, a pesquisa, `llms.txt` e o MCP. A rota RSS serve qualquer secção que o feed nomeie, não só um changelog. O MCP traz um toolkit próprio, e a regra lê essa dependência pelo que ela serve: as páginas de cada site, a qualquer agente, uma capacidade que todo o site tem e não um formato que só alguns leem. Enviou para fora os adaptadores de OpenAPI, Bruno e Terraform/OpenTofu (#129), para onde os fornecedores de pesquisa e a wiki já tinham ido.

## Consequências

A questão tem uma resposta que um revisor pode verificar pelas dependências e entradas de uma funcionalidade, em vez do tamanho. O núcleo carrega código que um site sem, por exemplo, changelog nunca usa; a costura de contribuições apenas impede que gere páginas lá. Uma funcionalidade que a regra moveria, mas que nenhuma costura existente consegue carregar, fica no núcleo até que uma costura se justifique por si; uma extração pode assim esperar por trabalho de design alheio.

## Alternativas consideradas

**Extrair o changelog para um pacote próprio.** Reduziria o núcleo, mas exige novas costuras no versionamento, nos metadados do git e no feed, para um pacote sem dependências próprias.

**Extrair só a rota RSS**, a única peça sempre registada. Perdeu porque o feed serve qualquer secção nomeada, não só o changelog.
