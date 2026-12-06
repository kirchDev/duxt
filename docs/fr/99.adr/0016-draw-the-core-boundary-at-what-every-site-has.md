---
title: Tracer la limite du cœur à ce que tout site possède
description: Une fonctionnalité quitte le cœur pour ses propres dépendances ou un format que seuls certains sites lisent, jamais pour sa taille.
status: accepted
date: 2026-12-02
navigation: false
---

# ADR-0016 — Tracer la limite du cœur à ce que tout site possède

## Contexte

Plusieurs types de section et fournisseurs avaient quitté `@kirchdev/duxt` pour des paquets à eux, et chaque extraction était plaidée depuis zéro. Le changelog a reposé la question (#158). Il est volumineux, mais n’apporte aucune dépendance propre et s’appuie sur des parties du cœur que tout site versionné utilise : les contributeurs git, les tags de composant, le sélecteur de version, la bannière de cycle de vie et le flux. Sans règle écrite, chaque nouveau type de section aurait rouvert le même débat, et la taille seule continuait de suggérer des extractions qui auraient coûté plus de coutures qu’elles n’en épargnaient.

## Décision

Nous garderons une fonctionnalité dans le cœur quand elle repose sur ce que tout site de documentation possède : Markdown, git et des versions. Une fonctionnalité quitte le cœur quand elle apporte des dépendances que le cœur ne porterait pas autrement, ou quand elle lit un format ou un service tiers que seuls certains sites utilisent. Le nombre de lignes n’est pas un critère.

Une fonctionnalité part par les coutures qui existent déjà : les contributions de build, `sectionTypes` et le hook de recherche. Nous n’ouvrirons pas de nouvelle couture publique dans le seul but de permettre une extraction.

Une dépendance chargée à la demande et utilisée directement par le contenu Markdown, comme Mermaid, ne compte pas contre le cœur.

Au moment de la décision, la règle a gardé dans le cœur le changelog, la route RSS, les versions, la recherche, `llms.txt` et MCP. La route RSS sert toute section que le flux nomme, pas seulement un changelog. MCP apporte une boîte à outils propre, et la règle lit cette dépendance d’après ce qu’elle sert : les pages de chaque site, à tout agent, une capacité que tout site possède et non un format que seuls certains lisent. Elle a fait sortir les adaptateurs OpenAPI, Bruno et Terraform/OpenTofu (#129), là où les fournisseurs de recherche et le wiki étaient déjà partis.

## Conséquences

La question a une réponse qu’un relecteur peut vérifier d’après les dépendances et les entrées d’une fonctionnalité, plutôt que d’après sa taille. Le cœur porte du code qu’un site sans, par exemple, changelog n’utilise jamais ; la couture des contributions l’empêche seulement d’y générer des pages. Une fonctionnalité que la règle déplacerait, mais qu’aucune couture existante ne peut porter, reste dans le cœur jusqu’à ce qu’une couture se justifie d’elle-même ; une extraction peut donc attendre un travail de conception sans rapport.

## Alternatives envisagées

**Extraire le changelog dans son propre paquet.** Cela réduirait le cœur, mais exigerait de nouvelles coutures dans le versionnage, les métadonnées git et le flux, pour un paquet sans dépendances propres.

**N’extraire que la route RSS**, la seule pièce toujours enregistrée. Elle a perdu parce que le flux sert toute section nommée, pas le seul changelog.
