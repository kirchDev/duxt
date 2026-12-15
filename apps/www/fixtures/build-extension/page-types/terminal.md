---
title: Terminal fixture
description: Written sessions and a recording, rendered in the checks and never on duxt.app.
type: docs
---

## Written steps

::terminal{title="gitignore-sync"}
---
steps:
  - prompt: ~/projects $
  - command: gitignore-sync init
  - output: "\e[34mℹ\e[0m Found: Node, Nuxt"
  - confirm: Use them?
    answer: true
  - message: Anything else?
    multiselect: [macOS, Linux, VS Code]
    pick: [macOS, VS Code]
  - frames:
      - Writing .gitignore …
      - "\e[32m✔\e[0m .gitignore written"
    delay: 300
---
::

## A table, a picker and a new prompt

::terminal{title="forgemap"}
---
steps:
  - prompt: ~/projects $
  - command: forgemap status
  - output: |
      \e[1mgithub.com\e[0m
        ├ acme/api   \e[34mmain\e[0m         \e[32mclean\e[0m      \e[2m2 hours ago\e[0m
        ├ acme/web   \e[34mfeat/search\e[0m  \e[33m3 changed\e[0m  \e[2myesterday\e[0m
        └ acme/docs  \e[34mmain\e[0m         \e[30;42mclean\e[0m      \e[2m5 days ago\e[0m
  - command: forgemap cd
  - message: Which repository?
    select: [acme/api, acme/web, acme/docs]
    pick: acme/docs
  - prompt: ~/projects/github.com/acme/docs $
---
::

## Recording

::terminal{title="forgemap, recorded" cast="/fixture-assets/terminal.cast" maxPause="1"}
::

## A recording that is not there

::terminal{title="Missing recording" cast="/fixture-assets/missing.cast"}
::
