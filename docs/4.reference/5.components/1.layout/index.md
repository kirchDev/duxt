---
title: Layout
description: The three components that frame a page — the navbar, the footer and the site notices.
icon: lucide:layout-panel-top
---

What surrounds the documentation on every page. The navbar and the footer take no
prop at all: they read
[`useDuxtConfig()`](/reference/composables/config-and-content/use-duxt-config),
so what they draw is what the config says.

The sidebar, with the sections, search and the version in its head, is
[`DuxtSidebar`](/reference/components/navigation/duxt-sidebar), filed with the
navigation — it names the parts of the documentation tree, which is navigating,
not framing.

::page-cards
::
