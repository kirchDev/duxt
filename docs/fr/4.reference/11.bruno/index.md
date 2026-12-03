---
title: Collections Bruno
description: Une collection Bruno publiée en référence centrée sur les requêtes, avec une archive téléchargeable.
icon: lucide:send
---

Une source pointe vers un dossier de fichiers `.bru` et duxt crée un aperçu,
une page par dossier, une page par requête et une archive de la version et de la
langue affichées.

Cette référence est volontairement plus mince que
[OpenAPI](/reference/openapi) : Bruno est un artefact client avec requêtes,
dossiers, en-têtes, corps, scripts et environnements, sans schémas de réponse ni
composants réutilisables. duxt publie ce que dit la collection sans inventer une
conversion OpenAPI.

::callout{type="info"}
Nécessite l’extension [Référence d’API](/add-ons/api-reference) :
`extends: ['@kirchdev/duxt', '@kirchdev/duxt-api-reference']`.
::

::page-cards
::
