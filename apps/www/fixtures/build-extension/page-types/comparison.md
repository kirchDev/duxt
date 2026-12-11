---
title: Comparison fixture
description: Every kind of comparison cell, rendered in the checks and never on duxt.app.
type: comparison
---

Compare the tools by capability, then check support in the second table.

## Products

::comparison{highlight="acme"}

| Feature                         | [![](/favicon.svg) acme](https://example.com/acme) | ![](/favicon.svg) other                                                                    |              A third product              |                              One more product |
| :------------------------------ | :------------------------------------------------- | :----------------------------------------------------------------------------------------- | :---------------------------------------: | --------------------------------------------: |
| Offline                         | :yes                                               | :no                                                                                        | :no [Source](https://example.com/offline) | :yes[[Source](https://example.com/available)] |
| Automatic updates of everything | :yes[Every night.]                                 | :partly[only with `--auto`, see [the installation](~/getting-started/installation)]        |              :yes, since 2.0              |                             :no[Not planned.] |
| Details                         |                                                    |                                                                                            |                                           |                                               |
| Licence                         | MIT                                                | GPL                                                                                        |                    MIT                    |                                   Proprietary |
| Configuration                   | `acme.config.ts`                                   | A longer text in a cell, which wraps instead of making the column as wide as the sentence. |                     –                     |                                             – |
| Data retention                  | :unknown                                           | :unknown[No public retention policy.]                                                      |                 :unknown                  |                                      :unknown |

::

## Support

::comparison{highlight="nobody"}

|               | one  | two |
| ------------- | ---- | --- |
| Email support | :yes | :no |

::
