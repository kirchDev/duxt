---
title: Comparison fixture
description: Every kind of comparison cell, rendered in the checks and never on duxt.app.
type: docs
---

## Products

::comparison{highlight="acme"}

| Feature                         | [![](/favicon.svg) acme](https://example.com/acme) | ![](/favicon.svg) other                                                                    | A third product |  One more product |
| :------------------------------ | :------------------------------------------------- | :----------------------------------------------------------------------------------------- | :-------------: | ----------------: |
| Offline                         | :yes                                               | :no                                                                                        |       :no       |              :yes |
| Automatic updates of everything | :yes[Every night.]                                 | :partly[only with `--auto`, see [the installation](~/getting-started/installation)]        | :yes, since 2.0 | :no[Not planned.] |
| Details                         |                                                    |                                                                                            |                 |                   |
| Licence                         | MIT                                                | GPL                                                                                        |       MIT       |       Proprietary |
| Configuration                   | `acme.config.ts`                                   | A longer text in a cell, which wraps instead of making the column as wide as the sentence. |        –        |                 – |
| Data retention                  | :unknown                                           | :unknown[No public retention policy.]                                                      |    :unknown     |          :unknown |

::

## Unknown highlight

::comparison{highlight="nobody"}

|         | one  | two |
| ------- | ---- | --- |
| Offline | :yes | :no |

::
