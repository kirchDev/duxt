# Changelog

# 0.35.0 (2027-01-02)

## Features

- **code:** copy only commands from console sessions ([faa56ed](https://github.com/kirchdev/duxt/commit/faa56ed9a226a1f337c87c0da7fffa0b01e907de))

# 0.34.0 (2027-01-02)

## Features

- **theme:** add a shareable theme editor with live site previews ([a3ea28f](https://github.com/kirchdev/duxt/commit/a3ea28f4a81986675e23c28cc0340c064ed8b4be))

# 0.33.1 (2027-01-01)

## Bug fixes

- **content:** colour a block of code the same on every page ([53864df](https://github.com/kirchdev/duxt/commit/53864df0200492b13d9baa8c1b2cbfa785ba1d1d))
- **content:** leave drafts out of published content bundles ([2bfccc3](https://github.com/kirchdev/duxt/commit/2bfccc3fc52a0c0d9cc717d00e0ba6472244aed2))

## Performance

- **content:** read each Markdown text once per build ([6595ba1](https://github.com/kirchdev/duxt/commit/6595ba18f80c63ade76efadf3e7566c94f6c726e))

# 0.33.0 (2027-01-01)

## Breaking changes

- **sources:** cache only the folders of public sources ([694d5f6](https://github.com/kirchdev/duxt/commit/694d5f62211b34609e055d277c67be80cbf2a15f))

## Features

- **prerender:** render a shard on several threads ([ee34809](https://github.com/kirchdev/duxt/commit/ee348092705af07b29d96e442c1d4cf705cccce0))

## Bug fixes

- **prerender:** fail a build that ends before it is done ([3f2986d](https://github.com/kirchdev/duxt/commit/3f2986df48603b184ff43249da024efa9b30822b))
- **prerender:** render every build of a process on its own threads ([d9141d1](https://github.com/kirchdev/duxt/commit/d9141d14621b7e7d588b96d2bbf65e4fb84d1aba))
- **deploy:** parse only pages that changed, and each text once ([543fdc6](https://github.com/kirchdev/duxt/commit/543fdc6b40994a24715cf1af1d5f59ac0d972585))
- **redirects:** answer a Worker's redirects from a table ([fd3a92d](https://github.com/kirchdev/duxt/commit/fd3a92dd502d433a759c5ae68a3d3cb72caf6791))

## Performance

- **prerender:** stop the assembly from repeating what the shards did ([2da0c9a](https://github.com/kirchdev/duxt/commit/2da0c9ac8a0d1521888b3368bb2bf34be4abeb4c))
- **prerender:** do the work before the first page of a split build once ([6b09ebb](https://github.com/kirchdev/duxt/commit/6b09ebb07a6f799a6df9c13e661538455c593d59))

**Before you upgrade to 0.33.0**, check the [upgrade guide](https://github.com/kirchDev/duxt/blob/main/skills/upgrade-duxt/upgrades/0.33.0.md) if a workflow in your repository runs `duxt-cache-key`, itself or through `duxt-build.yml`, or if your code imports `@kirchdev/duxt/sources-cache`. Only the folders of public sources listed in `app.config.ts` are cached now, and nothing reads the cache entries of earlier versions any more.

# 0.32.1 (2027-01-01)

## Bug fixes

- **prerender:** end a thread whose page never finishes ([2223472](https://github.com/kirchdev/duxt/commit/22234721672a34ef1aab8713d46ddc7c96e105eb))

# 0.32.0 (2027-01-01)

## Features

- **prerender:** render an export on several threads ([e1e1e8a](https://github.com/kirchdev/duxt/commit/e1e1e8ae558a7421f60da20e0e96974ccd0a173a))

## Bug fixes

- **report:** check the releases the site was built from ([6acf0e3](https://github.com/kirchdev/duxt/commit/6acf0e3b9f722d106073129238ba66634095cba2))
- **render:** keep icons and code colours on a busy machine ([d80d49d](https://github.com/kirchdev/duxt/commit/d80d49d2b1554e411bccbb34f01fbfc088af99fa))
- **content:** read the parsed pages in one order ([e47c20d](https://github.com/kirchdev/duxt/commit/e47c20dc0a2f55507fc95ef084bde098a3c6037e))
- **sources:** prepare only the sources Content reads ([104c3c4](https://github.com/kirchdev/duxt/commit/104c3c43ab367525fed034921391ead62de122a3))
- **sources:** read the numbers of a pre-release tag as numbers ([4a9bc76](https://github.com/kirchdev/duxt/commit/4a9bc76497fb4b912bcf138786db44fa6cbbe47a))
- **deploy:** even out the shards and keep a running release build ([97d79a6](https://github.com/kirchdev/duxt/commit/97d79a68842d0faf7e2b80bbf8886bff988b5292))
- **i18n:** keep a language chosen while a live window starts ([8e90efd](https://github.com/kirchdev/duxt/commit/8e90efdd5c1a0a49bc7529bea63a5bbf3665bb02))

## Performance

- **og-image:** draw the social card in a sixth of the time ([05ec53d](https://github.com/kirchdev/duxt/commit/05ec53d74451426abb0e9a219c79a6a996796278))
- **render:** share the state of a page among its components ([31123ff](https://github.com/kirchdev/duxt/commit/31123ff449b6a890687c7fb7409ac083b7191c33))
- **sources:** prepare checkouts together and follow moved tags ([0fec2f0](https://github.com/kirchdev/duxt/commit/0fec2f0d41ac4a8177ad8887222b8e26448aae16))

# 0.31.0 (2026-12-29)

## Features

- **versions:** say so when the chosen version lacks the current page ([eb025f6](https://github.com/kirchdev/duxt/commit/eb025f65bbbd4d66eec32bf24cb001972fe6aca2))

## Bug fixes

- **navigation:** focus the title at the top of the same page ([36bc348](https://github.com/kirchdev/duxt/commit/36bc348d773f43a19281629b0a728b2345975d47))
- **icons:** draw a changed icon from the client bundle at once ([0cfd510](https://github.com/kirchdev/duxt/commit/0cfd5107cfbb477274b6af2d0d18fa4215273e71))
- **i18n:** hydrate prerendered pages in the language they were served in ([cb75e92](https://github.com/kirchdev/duxt/commit/cb75e9287a51d38c9de787865bfc05128d0e23d0))
- **deploy:** size the docs assembly heap to the runner ([e781343](https://github.com/kirchdev/duxt/commit/e7813439fb05998617c7c9d2d9af1e69393ce4bf))
- **prerender:** write no root start page with the prefix strategy ([a9926e1](https://github.com/kirchdev/duxt/commit/a9926e19b2fb5c3d3a23b6769ddd5dd97dca6904))
- **landing:** preload only the modules a landing page uses ([39357ba](https://github.com/kirchdev/duxt/commit/39357ba433d530143ab7ffd488b3e4596868bb8f))
- **prerender:** load icons on a static host after a split build ([36ce893](https://github.com/kirchdev/duxt/commit/36ce893d82772f481214ab693a17c5092f3bff2f))
- **deps:** update dependencies and load bundles from Content 3.17.1 ([2ce7df4](https://github.com/kirchdev/duxt/commit/2ce7df46b2489a3f31659805dfc90abd1bb5662e))
- **redirects:** free the parsed pages once the rules are written ([b9205af](https://github.com/kirchdev/duxt/commit/b9205af96991aed97132679dccc561bfa576aca7))
- **navigation:** keep the layout on a jump within the page ([771e79c](https://github.com/kirchdev/duxt/commit/771e79c680121df0da60cf4d74f0744cc9dfccec))

**Before you upgrade to 0.31.0**, check the [upgrade guide](https://github.com/kirchDev/duxt/blob/main/skills/upgrade-duxt/upgrades/0.31.0.md) if you build with `duxt prerender`, a static preset and `i18n.strategy: 'prefix'`. The export no longer has an `index.html` at its root.

**Before you upgrade to 0.31.0**, check the [upgrade guide](https://github.com/kirchDev/duxt/blob/main/skills/upgrade-duxt/upgrades/0.31.0.md) if you build with `duxt prerender` and a static preset, and do not set `icon.provider`. Readers' browsers now ask `https://api.iconify.design` for icons outside the client bundle, and large custom collections can exceed its size limit.

# 0.30.0 (2026-12-29)

## Features

- keep the outline column on pages without an outline ([09b47d9](https://github.com/kirchdev/duxt/commit/09b47d9145c244bf959d6a6b426ae9506c625231))

## Bug fixes

- **deps:** update the npm minor and patch group ([eb747ac](https://github.com/kirchdev/duxt/commit/eb747ac3480b462d88b677a975cc855ae95745da))
- **navigation:** close the phone menu when the page changes layout ([4c01679](https://github.com/kirchdev/duxt/commit/4c016796418958ca1176208f574212bbd2d6db17))
- **prerender:** plan the feed permalinks of translated articles ([ef1368b](https://github.com/kirchdev/duxt/commit/ef1368bf7adb0cdb0d6e3b344cad04823afc8743))
- **navigation:** highlight the menus of a generated section in every version ([992b89c](https://github.com/kirchdev/duxt/commit/992b89cab4a02e973acd65524c6a290f055ff01f))
- **navigation:** list no pages in the phone menu of a page without a tree ([3f344f6](https://github.com/kirchdev/duxt/commit/3f344f6ed7393c3b92ffd43561a2f2f8c2bd6e11))
- **landing:** print the site address in a prerendered preview window ([1289cd6](https://github.com/kirchdev/duxt/commit/1289cd67b11c9172767afde615883bb39c72ee92))
- **seo:** order sitemap alternates the same in every build ([8fef3dc](https://github.com/kirchdev/duxt/commit/8fef3dc125d1932cc99021be04f2ead733ccf7b5))
- **navigation:** move focus to where a navigation leads ([5befa6a](https://github.com/kirchdev/duxt/commit/5befa6a653c8d76c384a413dbb865b7618d22df0))
- **sources:** warn only about translations no served locale reads ([40ad09d](https://github.com/kirchdev/duxt/commit/40ad09d9acc22506115e10aa717cdeaaa7e23600))
- **i18n:** switch the language in place where addresses are shared ([016fc0b](https://github.com/kirchdev/duxt/commit/016fc0badec2e7c37e88e41352f5297a4603a902))
- **prerender:** render each page once when links end in a slash ([c610f1e](https://github.com/kirchdev/duxt/commit/c610f1e44eee94b32779ef35283e9a315cd3d87d))

# 0.29.0 (2026-12-24)

## Breaking changes

- **i18n:** keep the Chinese scripts apart and settle which locales a site serves ([5515bd2](https://github.com/kirchdev/duxt/commit/5515bd20c49e18eb07f025d3067aeef43057739a))

## Features

- open the media viewer full screen on phones ([ff74f3e](https://github.com/kirchdev/duxt/commit/ff74f3ec2a0320e95fcefedbfcaa733c9a178bc4))
- add 24 interface languages and 9 regional variants ([65b3f1d](https://github.com/kirchdev/duxt/commit/65b3f1dc8940de2d4af8615695fa4c5c133f010b))
- **theme:** add presets for colours, radius, fonts and code ([a46701e](https://github.com/kirchdev/duxt/commit/a46701eecb5093f113a75be05e1f64ed31f18579))
- **www:** add a page to create a theme with a live preview ([b975932](https://github.com/kirchdev/duxt/commit/b97593213e5ed910c1c4c8695f8bf096e328c068))

## Bug fixes

- **deps:** update dependencies within minor and across major versions ([85f3cd5](https://github.com/kirchdev/duxt/commit/85f3cd5e1628a8635f44def7bdcc18e3ccad8420))
- **layout:** pin the notice above the header and fit the sidebar below it ([5cffa9f](https://github.com/kirchdev/duxt/commit/5cffa9fb275e3ede0857520189254c56252506fe))
- **sidebar:** keep search and the version on menu-linked pages ([b003e90](https://github.com/kirchdev/duxt/commit/b003e907c5c141c00d2d185f195a2464a64105a8))
- **layout:** align the header brand and keep phone search readable ([c891fbf](https://github.com/kirchdev/duxt/commit/c891fbf3840a71bf75d6ae0ec8cbe2e56066dbbf))
- **sidebar:** drop the empty version row without a version choice ([4d4bcb8](https://github.com/kirchdev/duxt/commit/4d4bcb8cf0adab3b202d8f0527173f45f90ee221))
- **navigation:** align icons and labels in the demo's Menu ([3e446a7](https://github.com/kirchdev/duxt/commit/3e446a7d2b307b0309e49573856bc5785e5a6c4e))
- **footer:** scroll to the top from "Powered by duxt" on the start page ([6663ff9](https://github.com/kirchdev/duxt/commit/6663ff98748e7059e0ff72d81b78dca0d1bc5637))

**Before you upgrade to 0.29.0**, check the [upgrade guide](https://github.com/kirchDev/duxt/blob/main/skills/upgrade-duxt/upgrades/0.29.0.md) if your site does one of the following:

- It serves Chinese. Simplified and Traditional no longer stand in for each other, and bare `zh` means Simplified. Traditional text filed under `zh` has to move, and a Meilisearch or Typesense index has to be rebuilt. The build now runs the vue-i18n configuration, so a `fallbackLocale` in it must not need the running app.
- It has a non-empty `duxt.locales` and a module registers more locales. The list now applies to those as well, and a locale it leaves out loses its pages without an error.
- It sets `i18n.bundle.onlyLocales`. The build now stops if that leaves out a locale `duxt.locales` names.
- It sets a default or browser fallback locale. The build now stops on every site if that locale is not served.
- It shows an `above-header` announcement with its own layout or header, or sets a `--duxt-cm-*` colour.

# 0.28.0 (2026-12-21)

## Features

- **duxt:** move the starter into the monorepo ([8aa08b2](https://github.com/kirchdev/duxt/commit/8aa08b287d8631d3b72fa1725029101d0550547d))

# 0.27.1 (2026-12-20)

## Bug fixes

- link duxt attribution to the local homepage ([6b6cf6f](https://github.com/kirchdev/duxt/commit/6b6cf6f2452e6f8443a71ee3133d342b2309e9b2))
- **demo:** hide the demo notice inside live previews ([5ff712d](https://github.com/kirchdev/duxt/commit/5ff712d968f3aaf8f5c1672654f880d1b7dfd9f9))
- **demo:** align sidebars across sections ([672b913](https://github.com/kirchdev/duxt/commit/672b9136190c0c3159d8d55154a5b78efb44ec10))

# 0.27.0 (2026-12-20)

## Breaking changes

- **wiki:** adopt the docs reading layout ([865446f](https://github.com/kirchdev/duxt/commit/865446f2ef8670ed4fd155156494090d33f99e48))

## Features

- **announcements:** add display variants ([4b96a55](https://github.com/kirchdev/duxt/commit/4b96a55d4e2340df136c8096823910f2c6d4f1b2))
- **skills:** derive Duxt authoring references ([3099765](https://github.com/kirchdev/duxt/commit/30997653a1b3d6ac0349434188d239416313ed66))

## Bug fixes

- **skills:** verify reference TOC depth in rendered pages ([d1a6f1d](https://github.com/kirchdev/duxt/commit/d1a6f1dae65a3ee599e919921d8a5f8634366f71))

# 0.26.0 (2026-12-19)

## Breaking changes

- **deploy:** improve split builds and validation ([7b1cf71](https://github.com/kirchdev/duxt/commit/7b1cf7171a051c718a10be77612744123577049c))

## Features

- **duxt:** render site components in landing showcase bands ([5ac17f5](https://github.com/kirchdev/duxt/commit/5ac17f54b33b432de83c76b857c9d6b3865d9530))
- **www:** rework the duxt.app landing page ([f4e6577](https://github.com/kirchdev/duxt/commit/f4e65773ea9b4ddf18a4d6908dc62a3f0bd06fb2))
- **demo:** move the demo to demo.duxt.page ([2040cca](https://github.com/kirchdev/duxt/commit/2040ccaf198c7ca074b58f3e12303c650c9baaf4))
- **duxt:** add Perplexity to the page copy menu ([b5d2188](https://github.com/kirchdev/duxt/commit/b5d218805a7f87cda0633759e7e211f6b25b5a77))
- **prerender:** add split builds to the duxt CLI ([b1131ac](https://github.com/kirchdev/duxt/commit/b1131ac30b863125ea4ca6080b31e346796816e4))
- **www:** load PostHog behind the consent banner on duxt.app and the demo ([d7cfb35](https://github.com/kirchdev/duxt/commit/d7cfb35934c66dc2857093373855fb38fd86f7ea))
- **consent:** show service settings in a responsive drawer ([f1c387b](https://github.com/kirchdev/duxt/commit/f1c387b5b58cca95afa9045ace4a5371585e2f92))
- **landing:** group reference demos into tabs below illustrated features ([23a64df](https://github.com/kirchdev/duxt/commit/23a64dff46bcf4d9ea43888424cc47c7fc446d70))
- **mermaid:** render diagrams at build time on demand ([be6a35c](https://github.com/kirchdev/duxt/commit/be6a35cb255140b9a0d4aaf999b7b2aec7377ee7))
- **landing:** build landing pages in Vue or Markdown ([cbf6699](https://github.com/kirchdev/duxt/commit/cbf66996bc9ff437644b0933d6b4fb8a21754eef))
- **deploy:** select runner Chrome for Mermaid builds ([3ab6c38](https://github.com/kirchdev/duxt/commit/3ab6c38a8432c2ec9c3b0b92ba5f7c39c3557e1d))
- **deploy:** serve landing pages and docs on separate domains ([9f3ec0a](https://github.com/kirchdev/duxt/commit/9f3ec0ab79e32fcbf5b7b8bf91b7399c9773d22e))

## Bug fixes

- **changelog:** drop the old title a prepending release tool left behind ([934166c](https://github.com/kirchdev/duxt/commit/934166cdd1abe4944f3dbce558c5461acc1b1003))
- **changelog:** give the release sidebar the docs sidebar's width and spacing ([3f12d8a](https://github.com/kirchdev/duxt/commit/3f12d8a09909a455c134da67da23df8526c053f0))
- **deploy:** shorten Workers deployments ([a6bc12a](https://github.com/kirchdev/duxt/commit/a6bc12ad8e88dfc67dd44ce43e2ab87498a6fe3c))
- **duxt:** explain edition switch fallbacks ([1b55868](https://github.com/kirchdev/duxt/commit/1b558687a9f41f9b6f0ef7590744e5b0cd8ce1d9))
- **www:** restore the landing layout ([665e51d](https://github.com/kirchdev/duxt/commit/665e51d0a73e2bb978874c39210f87b04af71697))
- **www:** address landing layout review findings ([3dea991](https://github.com/kirchdev/duxt/commit/3dea991155d28c6e3e668507d03777b9dc517b4f))
- **consent:** keep privacy settings in the footer ([0db48b8](https://github.com/kirchdev/duxt/commit/0db48b808a013997eb137a28b68213c944827ae8))
- use responsive dialogs for consent, search, shortcuts and media ([328ec5b](https://github.com/kirchdev/duxt/commit/328ec5b516a1225aecb59b88e71eab10e8831446))
- **www:** restore the landing layout and refresh the examples in five locales ([72236fb](https://github.com/kirchdev/duxt/commit/72236fb40e90cdbd0ee8226dedeb00c79a14cc1c))
- **comparison:** apply docs width on the first frame ([b471319](https://github.com/kirchdev/duxt/commit/b4713197b2039492daf81d169e816e6608244aa6))
- **consent:** open cookie settings in a right-side sheet ([5c18151](https://github.com/kirchdev/duxt/commit/5c181516b969d1f9d8b60357f84749912e50329d))
- **consent:** restore the centred cookie settings dialog ([57704f3](https://github.com/kirchdev/duxt/commit/57704f3f9b7d9248bb8a739acfa6bf309321c91e))
- **www:** polish the landing page bands ([607bc44](https://github.com/kirchdev/duxt/commit/607bc44c8f3dde1f5970cd7f227fb1e89fdf4b37))
- **www:** illustrate landing features and separate the writing examples ([3b0d5ab](https://github.com/kirchdev/duxt/commit/3b0d5abe59396efd162cff6838bdc510c0ff5437))
- **deploy:** parallelize validated builds and speed up Duxt CI ([f05b502](https://github.com/kirchdev/duxt/commit/f05b502b676fd065ef7c5f2181cc33240c01cd1d))
- **landing:** align sections, comparison tables and consent controls (#494) ([9a19e96](https://github.com/kirchdev/duxt/commit/9a19e9697e6c413e6780c4d199dd179f00cfe3f3))
- **deploy:** avoid duplicate image transfers and overlap independent workflow checks ([5d4c20a](https://github.com/kirchdev/duxt/commit/5d4c20a8e49bce4a88deef4062220e098f2418de))
- **content:** correct field description spacing ([5f4279f](https://github.com/kirchdev/duxt/commit/5f4279f96610a9941f528c6ad161f708312f0483))
- **landing:** refine footer and section spacing, writing preview and card links ([dd4a13a](https://github.com/kirchdev/duxt/commit/dd4a13ae3382f33ff30fe5706ba9c409743f3a43))
- **duxt:** keep zoom controls clear of compact images ([205301b](https://github.com/kirchdev/duxt/commit/205301bbe95ea0b1439384ef8359c0840391d7b3))
- **navigation:** hide shipped badges on upcoming versions ([2f76679](https://github.com/kirchdev/duxt/commit/2f76679dd951b893744b2afec0eb613f6b9482db))
- improve since badge readability and scope ([5f82b6b](https://github.com/kirchdev/duxt/commit/5f82b6b03b6f3b9e1cb6a4d6a5daf17402a4f800))
- **since:** quiet title badges and mark new sidebar entries ([7d59729](https://github.com/kirchdev/duxt/commit/7d597292f6d5d4fcb6e435b098789a21e8fb9b71))
- **since:** restore rocket badges in titles and navigation ([3941056](https://github.com/kirchdev/duxt/commit/3941056e666b728a5d7c2283daf16d421ccb2279))
- **since:** refine sidebar and page title badge spacing ([8d163b9](https://github.com/kirchdev/duxt/commit/8d163b97eb95f8e628a79bfe7a725817618d8cc3))
- **navigation:** keep sidebar labels steady on selection ([545b6b1](https://github.com/kirchdev/duxt/commit/545b6b1f448dc21217c364695730e3e5bd0bb437))

## [v0.25.0](https://github.com/kirchDev/duxt/compare/duxt@v0.24.1...duxt@v0.25.0) (2026-12-14)

### Features

- **mermaid:** open a diagram in the image viewer to zoom and pan (#427) ([23d6561](https://github.com/kirchDev/duxt/commit/23d656137307659c5eb92dbabfc4c6cca0e07242))
- **since:** show the version alone in an accent badge with a rocket (#425) ([398a0d2](https://github.com/kirchDev/duxt/commit/398a0d2426009922b5801bcc35743b901086c4b2))

## [v0.24.1](https://github.com/kirchDev/duxt/compare/duxt@v0.24.0...duxt@v0.24.1) (2026-12-14)

### Bug Fixes

- **duxt:** give terminal-only hero demos a reading width (#423) ([d02f1c3](https://github.com/kirchDev/duxt/commit/d02f1c3962dfd152c52f3c57169a380c6c0781c4))

## [v0.24.0](https://github.com/kirchDev/duxt/compare/duxt@v0.23.0...duxt@v0.24.0) (2026-12-13)

### Features

- **duxt:** fill the first screen and label landing features (#409) ([9f3aa99](https://github.com/kirchDev/duxt/commit/9f3aa99f45dae1636df4647556c6d17db3ed381d))

### Bug Fixes

- **changelog:** say so when a release lists no changes (#401) ([6196640](https://github.com/kirchDev/duxt/commit/619664004f0f45e7ed689e903722cb591c3a831b))

## [v0.23.0](https://github.com/kirchDev/duxt/compare/duxt@v0.22.1...duxt@v0.23.0) (2026-12-13)

### Features

- **duxt:** add DuxtDialogDrawer (#398) ([0af23a9](https://github.com/kirchDev/duxt/commit/0af23a9364bbef5fd23601c1e61816cfd8ba18f9))
- **changelog:** read bumpthis release histories (#389) ([f63cc52](https://github.com/kirchDev/duxt/commit/f63cc5247645b1f656aec9f259e4c1f6f94de82e))
- **seo:** add duxt generator metadata (#388) ([29d94c3](https://github.com/kirchDev/duxt/commit/29d94c340ea28951340456f3e506e6cab0188275))
- **health:** add runtime liveness and readiness probes (#385) ([4e5342d](https://github.com/kirchDev/duxt/commit/4e5342dfe9e5c587335e519acbd159c54d942293))

### Bug Fixes

- **duxt:** keep the header's hover when a route changes layout (#397) ([0dc469f](https://github.com/kirchDev/duxt/commit/0dc469fc18d25145f63857a8f15817bc76cc8d9a))
- **duxt:** keep the page still when its scrollbar comes and goes (#396) ([11198ac](https://github.com/kirchDev/duxt/commit/11198acd405afe3a2bf7ca6c652d8815278cdd62))
- **duxt:** prerender frontmatter redirects in static builds (#393) ([1997cc5](https://github.com/kirchDev/duxt/commit/1997cc5b90384c74cf178fc4eefd554ecb806ed4))

## [v0.22.1](https://github.com/kirchDev/duxt/compare/duxt@v0.22.0...duxt@v0.22.1) (2026-12-13)

### Bug Fixes

- **changelog:** show a tag that is no HTML element as text ([43e87df](https://github.com/kirchDev/duxt/commit/43e87df545c53869ff7c29c65d2ae5bb9302df03))
- **footer:** link "Powered by duxt" to duxt.app ([1d74df4](https://github.com/kirchDev/duxt/commit/1d74df466c59d75f6dd124dd7797b1dee22eb80b))
- **code-group:** size the block to its code ([f980367](https://github.com/kirchDev/duxt/commit/f980367ae47665bdae33b647497bab264ed3ec79))
- **comparison:** wrap long product names in the header ([d01f8b1](https://github.com/kirchDev/duxt/commit/d01f8b1d1158f218101b15514817494983caa023))
- **comparison:** grow a table only as far as its products need ([a8112c7](https://github.com/kirchDev/duxt/commit/a8112c7d50d859675286ca0439943e4f304703a9))

## [v0.22.0](https://github.com/kirchDev/duxt/compare/duxt@v0.21.2...duxt@v0.22.0) (2026-12-12)

### Features

- **sources:** read <name>-vX.Y.Z tags and publish releases from a minimum version (#378) ([4911ad6](https://github.com/kirchDev/duxt/commit/4911ad65b16191de45ee764172bfca6d294903ad))

## [v0.21.2](https://github.com/kirchDev/duxt/compare/duxt@v0.21.1...duxt@v0.21.2) (2026-12-12)

- Version bump without user facing changes.

## [v0.21.1](https://github.com/kirchDev/duxt/compare/duxt@v0.21.0...duxt@v0.21.1) (2026-12-12)

### Bug Fixes

- **docs:** ship the explained partial marks ([c6ffebe](https://github.com/kirchDev/duxt/commit/c6ffebebeeccdac6fb24f45accb347d7a1c47213))

## [v0.21.0](https://github.com/kirchDev/duxt/compare/duxt@v0.20.1...duxt@v0.21.0) (2026-12-12)

### Features

- **seo:** draw the social card in the site's brand ([80ddf6c](https://github.com/kirchDev/duxt/commit/80ddf6cc563a1aaeacdb5ac586fda91163c1a957))
- **comparison:** join sectioned tables under one sticky header ([70a6bde](https://github.com/kirchDev/duxt/commit/70a6bdebec693962acc385d2a56c23c120913b45))
- **navigation:** widen the sidebar column and tighten its spacing ([58dd0dd](https://github.com/kirchDev/duxt/commit/58dd0dd6c62dfafc6325ba33c80e3fc48ee2d968))
- **navigation:** open the menu and the page outline as sidebars ([9e5f36a](https://github.com/kirchDev/duxt/commit/9e5f36af982be12ce00048a0a675c0455074713a))
- **navigation:** show lifecycle badges in the version menu ([c28e5b0](https://github.com/kirchDev/duxt/commit/c28e5b063fd3884c4fa132059e80bb0df6bec8cb))

### Bug Fixes

- **navigation:** let release lines keep the ref they are ordered by ([85e711e](https://github.com/kirchDev/duxt/commit/85e711e041573e435617c51eedcdd3afe94ede21))
- **config:** make resolved config types deeply readonly ([3cc617b](https://github.com/kirchDev/duxt/commit/3cc617b6b283221e32e603346ff39a918e8804ed))
- **checks:** assert against the full static export log ([ce52d73](https://github.com/kirchDev/duxt/commit/ce52d73330eefbeda01e7c04c3af26de669d8d3d))
- **config:** share immutable app config snapshots ([50724a2](https://github.com/kirchDev/duxt/commit/50724a2fc3b88a4a34bbc8358bba807661cb0541))
- **prerender:** merge the app config once per server render (#348) ([9616c1f](https://github.com/kirchDev/duxt/commit/9616c1fde9b55c040addba5c688a59b04e7fb05b))
- **layout:** centre the page block inside a set container width ([3768345](https://github.com/kirchDev/duxt/commit/3768345763a1f32800ebdcf72811698135f3b8c1))
- **comparison:** give every comparison group the same shape ([1ce736d](https://github.com/kirchDev/duxt/commit/1ce736db7c728c25a4ea05a3c45dad57923e1897))
- **navigation:** keep the scroll position when a page is reloaded ([61a743c](https://github.com/kirchDev/duxt/commit/61a743c794530a665092c74fa88931f066eea49e))
- **comparison:** draw the answer marks in full colour in dark mode ([eefcb9a](https://github.com/kirchDev/duxt/commit/eefcb9ad22400d4cb2df0d48263be575d7c8347d))
- **comparison:** keep both sidebars beside the comparison page ([19f8449](https://github.com/kirchDev/duxt/commit/19f8449318ac902122d6e5deea85edc4bfe4131e))
- **navigation:** sort release lines by tag and name the default version ([8773678](https://github.com/kirchDev/duxt/commit/87736786bb295a776274586eea6ab88c5f491e37))

## [v0.20.1](https://github.com/kirchDev/duxt/compare/duxt@v0.20.0...duxt@v0.20.1) (2026-12-12)

### Bug Fixes

- **www:** scope legacy demo links to released docs ([961ddbc](https://github.com/kirchDev/duxt/commit/961ddbce7e642bcfdbddef9c710d3451ff6809f3))
- **sources:** resolve legacy cross-source links in release docs ([89c5049](https://github.com/kirchDev/duxt/commit/89c5049c4c68bb193a0d7dd7c28ffd02d97ae1ce))

## [v0.20.0](https://github.com/kirchDev/duxt/compare/duxt@v0.19.0...duxt@v0.20.0) (2026-12-11)

### Features

- **navigation:** show since badges for what arrived in the line being read ([e78a404](https://github.com/kirchDev/duxt/commit/e78a404df57c0ef2de4b95eca813e7c4fde9c501))
- **sources:** publish one version per SemVer release line ([3733aad](https://github.com/kirchDev/duxt/commit/3733aadb553ea1c9683a006be7203ba2014ce8ef))
- **navigation:** follow the heading being read in the mobile context bar ([b62e191](https://github.com/kirchDev/duxt/commit/b62e19146950eb3b6a24c1129c3109ae6c9eb59b))

### Bug Fixes

- verify static headings and release-line section redirects ([76a5e3d](https://github.com/kirchDev/duxt/commit/76a5e3dee4000f965ea902bf791b84b3d6ff80c7))
- verify the Worker handles its first request ([6432830](https://github.com/kirchDev/duxt/commit/6432830d2ea3744ce5ba28dfe7a49652a47bc0aa))
- defer Nitro initialization in Cloudflare Workers ([fd36277](https://github.com/kirchDev/duxt/commit/fd36277daab495c4492fdb2b869a5441e19a078f))

## [v0.19.0](https://github.com/kirchDev/duxt/compare/duxt@v0.18.0...duxt@v0.19.0) (2026-12-11)

### Features

- add sectioned comparison pages ([63e488e](https://github.com/kirchDev/duxt/commit/63e488eef778aa208411481acffaa8bd4b1475b2))
- open documentation sections at their first page ([4dee4a6](https://github.com/kirchDev/duxt/commit/4dee4a6eb2fb53e8b211bd63903801320b00e6e3))

### Bug Fixes

- **navigation:** open the docs from the mobile sheet instead of listing them ([927749f](https://github.com/kirchDev/duxt/commit/927749f4ff996295fd8cf34fa52bf8323aedd643))
- **navigation:** stop the sidebar tree from scrolling sideways ([1714ee6](https://github.com/kirchDev/duxt/commit/1714ee6d8f8c3d78668996c41b0570fab922dbf9))
- show source-only comparison answers inline ([9854dc3](https://github.com/kirchDev/duxt/commit/9854dc303834638ce75dbce184301cceec764e21))
- honor authored and localized section routes ([dd89168](https://github.com/kirchDev/duxt/commit/dd8916817f6f7ffe375233144823d90713eafdf9))
- preserve report notes and await section layout changes ([0fd94fe](https://github.com/kirchDev/duxt/commit/0fd94fef6113bdda24c0fd9d31b2679f0eff874f))
- trim trailing link slashes in linear time ([4540dcc](https://github.com/kirchDev/duxt/commit/4540dcc102f31b2e24c8fb9b558e656e5a1c0087))
- redirect legacy section indexes with introductory prose ([7d09494](https://github.com/kirchDev/duxt/commit/7d09494f825ad05a3a1498eb3dd8a5ca99995ad1))
- validate links at their section destination ([4cb4cd2](https://github.com/kirchDev/duxt/commit/4cb4cd22993d597bcd8670fbdfc04a77451ec0ae))
- export sections only for configured locales ([f6190c8](https://github.com/kirchDev/duxt/commit/f6190c8b433309a69ad9a33492dc9df214997e7e))
- respect locale routing in section exports ([86c6384](https://github.com/kirchDev/duxt/commit/86c638481eff2969af2866231f4baf42e7b05f41))
- **prerender:** keep the deploy build within its heap after the prerender ([cc6c152](https://github.com/kirchDev/duxt/commit/cc6c15259110c3cdf97323586f10ba7c18864720))
- **prerender:** stop the deploy build from stalling in the prerender ([231a209](https://github.com/kirchDev/duxt/commit/231a209c13a976300dc55c7f832b031a9dda36f8))

## [v0.18.0](https://github.com/kirchDev/duxt/compare/duxt@v0.17.1...duxt@v0.18.0) (2026-12-11)

### Features

- include machine-readable files in static exports (#324) ([d8156d9](https://github.com/kirchDev/duxt/commit/d8156d9dfad768dab1c43083dc130ee0e7280f8d))
- **content:** support opt-in math in Markdown (#330) ([c096904](https://github.com/kirchDev/duxt/commit/c096904150d61c57e08f699237f3ef548498d389))
- **content:** add an unknown comparison answer (#328) ([c9d62bf](https://github.com/kirchDev/duxt/commit/c9d62bfe732e391cc7934a3621e8655cd80f3396))

### Bug Fixes

- **content:** mark callouts as notes instead of alerts ([32d0294](https://github.com/kirchDev/duxt/commit/32d02949a6af346c3af1a0f6405d9661e52e5f3b))
- **cli:** link the cache tools to the new caching page ([c81c022](https://github.com/kirchDev/duxt/commit/c81c022f748d318c065cf68017627d36a7b5a4fb))
- **deps:** bump the npm-minor-patch group across 1 directory with 13 updates (#339) ([c0d97b6](https://github.com/kirchDev/duxt/commit/c0d97b68b29f93c733f289e1285cf4c1a44ebf9e))
- **navigation:** keep short edition labels on one line (#332) ([828d5b0](https://github.com/kirchDev/duxt/commit/828d5b03ed15dfe8426284ddbd41289e645242f3))
- **comparison:** improve dark mode contrast and square the highlight frame (#325) ([e633ef7](https://github.com/kirchDev/duxt/commit/e633ef735e943acee0879a912e67c8f8141b8c55))
- **sources:** group local checkouts with releases in editions (#333) ([c30e7fb](https://github.com/kirchDev/duxt/commit/c30e7fbdbdd810fa823ce96dfb60af5c8f7428f4))
- **layout:** move page info below docs without an aside (#336) ([00b6055](https://github.com/kirchDev/duxt/commit/00b605571da1cff2c566b4a8a1a1fc3e6d8e0031))
- **navigation:** balance desktop sidebar spacing (#334) ([100067a](https://github.com/kirchDev/duxt/commit/100067a5e828d0f409f5a3e6ce9b105d9a3a1cbd))
- stabilize interactive CI and failed-job reruns (#337) ([8041174](https://github.com/kirchDev/duxt/commit/8041174a6eae574dc000347395006f56f5a8c82f))
- **navigation:** keep edition switches in the sidebar (#331) ([1401ea8](https://github.com/kirchDev/duxt/commit/1401ea81383c60cb495fb0fcf7500096446e4850))
- reduce first-byte latency on Worker routes (#326) ([b794bb2](https://github.com/kirchDev/duxt/commit/b794bb2e914abe0d203f7c83b5de87a1057b811b))
- **prerender:** prerender documentation for every edition (#322) ([3f0b27e](https://github.com/kirchDev/duxt/commit/3f0b27e0446fa0cbde6640b16f4965bd85db2a76))
- **content:** size Mermaid diagrams to their column (#329) ([f35ff27](https://github.com/kirchDev/duxt/commit/f35ff2705edb815daf2cb922597d40c0b672568f))
- **navigation:** skip duplicate section index links (#327) ([2140444](https://github.com/kirchDev/duxt/commit/21404444a7e25ab9049d54376cc7871e3c25ce6e))

## [v0.17.1](https://github.com/kirchDev/duxt/compare/duxt@v0.17.0...duxt@v0.17.1) (2026-12-08)

### Bug Fixes

- **content:** keep very long pages on Cloudflare D1 (#305) ([4e306a0](https://github.com/kirchDev/duxt/commit/4e306a04e1ee94d3b208db4fd6a8f589d946c9fb))
- **redirects:** read the pages once per build, not once per redirect (#299) ([16b8dcc](https://github.com/kirchDev/duxt/commit/16b8dcca556434b5b249270bde0d2a47d437a482))

## [v0.17.0](https://github.com/kirchDev/duxt/compare/duxt@v0.16.0...duxt@v0.17.0) (2026-12-08)

### Features

- **content:** add sections to the comparison table and explain on hover (#290) ([dba2f42](https://github.com/kirchDev/duxt/commit/dba2f42f0941e4f92f346fafc7b2e5856c197a77))

### Bug Fixes

- **terminal:** start a session with an empty window (#295) ([07401ef](https://github.com/kirchDev/duxt/commit/07401ef25ecec6849c3bb32ae71b0484c1458e72))
- **sources:** read the new pages of a branch that moved (#289) ([a39073c](https://github.com/kirchDev/duxt/commit/a39073c16978b6df1dd02c57f26df34f49245a02))
- **deps:** bump the npm-minor-patch group with 12 updates (#285) ([92acf64](https://github.com/kirchDev/duxt/commit/92acf649843ac1f21707533ccc3e99354ed29a33))

## [v0.16.0](https://github.com/kirchDev/duxt/compare/duxt@v0.15.0...duxt@v0.16.0) (2026-12-08)

### Breaking Changes

- **theme:** use the full width and section groups by default (#272) ([26b19a3](https://github.com/kirchDev/duxt/commit/26b19a378f4cb5253d571f7639cdb2b98eca1598))

### Features

- **navigation:** show a decision log without an index page as one entry (#282) ([bc23cd3](https://github.com/kirchDev/duxt/commit/bc23cd3140284c07d52951db270524b8a70e330c))
- **consent:** ask before PostHog and videos load (#277) ([7006042](https://github.com/kirchDev/duxt/commit/7006042125ed8941779d126e6d08bf160682b112))
- **landing:** show a terminal session on the landing page and in docs (#281) ([f553fb8](https://github.com/kirchDev/duxt/commit/f553fb82840879b2b30bab4bdcf920c07d85b7ca))
- **landing:** let readers choose the install command (#280) ([f4f6817](https://github.com/kirchDev/duxt/commit/f4f6817b7f3d5d3a39432b5b00b84225df38cf09))
- **tabs:** show icons for common tools and let authors set one (#278) ([6eff818](https://github.com/kirchDev/duxt/commit/6eff818d6345a4897fb6d3360805a082c290fac6))
- **navigation:** show an ADR folder as one decision log entry (#276) ([73bd1de](https://github.com/kirchDev/duxt/commit/73bd1de9d176ccfa84a29b830587ede120d01603))
- **content:** add a comparison table (#275) ([0889cec](https://github.com/kirchDev/duxt/commit/0889cec26888187c88c86bc0ecf095bad7cb9a7c))
- **changelog:** simplify release pages (#274) ([fe41b4a](https://github.com/kirchDev/duxt/commit/fe41b4a1295bb8d3056fd19209fe31c70269e10d))
- **header:** show the version only in the sidebar and the menu (#273) ([bdfea8c](https://github.com/kirchDev/duxt/commit/bdfea8c8ce4379c36338207a772fb90b87fae3d1))
- **posthog:** add the PostHog companion layer (#264) ([1cfaa72](https://github.com/kirchDev/duxt/commit/1cfaa72c3376edf528015bb39b5fab9c8fe1c065))
- **content:** embed YouTube and Vimeo videos (#262) ([f7fea68](https://github.com/kirchDev/duxt/commit/f7fea68df2fe141d1d45e0c4415bdce61078999f))
- **footer:** link the imprint, privacy policy and terms by name (#261) ([a188b7c](https://github.com/kirchDev/duxt/commit/a188b7c1fe0fd1327f37825871b4744fa0565eac))

### Bug Fixes

- **content:** let a content update finish after a 404 (#279) ([e6445fd](https://github.com/kirchDev/duxt/commit/e6445fd3403afab90c479869ad6e17ffbd958fc5))
- **redirects:** let the server answer a link to a moved page (#256) ([7df4bec](https://github.com/kirchDev/duxt/commit/7df4bece50851d22136ea3ac5115355c6db9d201))

## [v0.15.0](https://github.com/kirchDev/duxt/compare/duxt@v0.14.2...duxt@v0.15.0) (2026-12-07)

### Breaking Changes

- **toc:** one docs page per topic, contents follow the reader (#246) ([73a2df1](https://github.com/kirchDev/duxt/commit/73a2df128b040a9d083ecb4541be98334bf9a346))
- **changelog:** publish the changelog once and drop its version picker (#227) ([e017bff](https://github.com/kirchDev/duxt/commit/e017bff200a13686bfe8237c05db8b6cacbe7374))
- move OpenAPI, Bruno and Terraform/OpenTofu into adapter packages (#210) ([24e8ca0](https://github.com/kirchDev/duxt/commit/24e8ca09256fb0477b2764744a36af0166f60d09))

### Features

- **sidebar:** version at the foot, child lines and smoother groups (#242) ([86cb51a](https://github.com/kirchDev/duxt/commit/86cb51aa57a2ed1fe6cceed8545a3c3153315c16))
- **docs:** sidebar-first structure without folder index pages (#231) ([1294a4a](https://github.com/kirchDev/duxt/commit/1294a4a9ca8fab7658522c3218f4db49cfabd317))
- **landing:** keep the landing page at container width unless duxt.landing.wide (#230) ([76631fb](https://github.com/kirchDev/duxt/commit/76631fbf4afa613ffd2ca69bb95f861fe512c3b9))
- **version:** one-line version picker the height of the search field (#228) ([540a128](https://github.com/kirchDev/duxt/commit/540a128db23d08f39819d8ea9f6c354436959307))
- edition-aware search, MCP, llms.txt and SEO (#216) ([4de2051](https://github.com/kirchDev/duxt/commit/4de205138fae3ffd7d27e7f48b61eea80659bd28))
- edition switcher and counterpart pages (#213) ([8ac39d9](https://github.com/kirchDev/duxt/commit/8ac39d9e1dcf521b643fd54aba35a3dc199654a9))
- mobile context bar and try-it drawer (#212) ([ca45976](https://github.com/kirchDev/duxt/commit/ca45976206f1564ffa8b326cd76666b2adbc1078))
- **content:** group alternative sources as editions (#203) ([77105bf](https://github.com/kirchDev/duxt/commit/77105bf3a716e6ee4ba8fd0d17ca92c7a45e447b))
- **content:** sync tab groups under a shared key and remember the pick (#202) ([0479996](https://github.com/kirchDev/duxt/commit/0479996643e898fd9c75e260e9326ebce1d5d461))
- **theme:** container width token with a wide layout (#209) ([433d850](https://github.com/kirchDev/duxt/commit/433d85088455833be400a86c4baed418fdfa8452))
- **navigation:** move sections, search and the version into a sidebar head (#205) ([166a270](https://github.com/kirchDev/duxt/commit/166a2706fd69c4826413de3fe84c0c50d00fda88))

### Bug Fixes

- **sidebar:** one-page sections are links, and every add-on page starts the same way (#248) ([7713303](https://github.com/kirchDev/duxt/commit/771330317d784905122611c1aa12a6bd2da7a172))
- links to unreleased pages, sidebar on generated sections, Bruno overview header (#247) ([1e36ab3](https://github.com/kirchDev/duxt/commit/1e36ab34930700e5f719031928a94ec69f0300d1))
- **sidebar:** hover on the line, inset version foot, sections fold as an accordion (#243) ([4353538](https://github.com/kirchDev/duxt/commit/4353538ada990df2884c91f5dea8b830e4e62a29))
- **editions:** decide counterpart ownership by the renderer's prefix rule (#238) ([5f24783](https://github.com/kirchDev/duxt/commit/5f2478316765c997164a49626db9b86efdb29a69))
- **deps:** bump the npm-minor-patch group across 1 directory with 32 updates (#236) ([9c7d602](https://github.com/kirchDev/duxt/commit/9c7d6020c2591932bc258dbe76349863d9ad2236))
- demo sidebar lists each place once and stays in place (#224) ([52518a9](https://github.com/kirchDev/duxt/commit/52518a9f802314340654085a13675cf994eab269))
- **navigation:** order the release sidebar newest first and label releases vX.Y.Z (#206) ([38bb11d](https://github.com/kirchDev/duxt/commit/38bb11de23774b505b6a6414ff4c6431f344b070))
- spell out page template props so consumer builds resolve them (#204) ([99c7aee](https://github.com/kirchDev/duxt/commit/99c7aee9df4a5b79a496ce63c7737a7e71597186))

## [v0.14.2](https://github.com/kirchDev/duxt/compare/duxt@v0.14.1...duxt@v0.14.2) (2026-11-25)

### Bug Fixes

- **deps:** update dependencies within their minor ranges ([765ac08](https://github.com/kirchDev/duxt/commit/765ac08ec615756f73b3a8ae08aa4d81bae97e3c))

## [v0.14.1](https://github.com/kirchDev/duxt/compare/duxt@v0.14.0...duxt@v0.14.1) (2026-11-13)

### Bug Fixes

- **versions:** skip the counterpart lookup on the unprefixed source's root ([347f1aa](https://github.com/kirchDev/duxt/commit/347f1aa092746e3bf91d67c6630ba1c24c68e463))
- **deps:** update dependencies within their minor ranges ([f5ef54e](https://github.com/kirchDev/duxt/commit/f5ef54ed8a2f0d7a42a85b827512f58eb5786291))
- **content:** read only the pages the last parse still had ([4635ed7](https://github.com/kirchDev/duxt/commit/4635ed738ca120dd4bb2fb8ccaa2ed155f73719b))

### Performance

- **content:** let Content's internal queries reuse the runtime config ([286b277](https://github.com/kirchDev/duxt/commit/286b2776e585c6f646f7d7f424dbe5fc548b9836))
- **redirects:** keep the redirect tables out of the runtime config ([9ac41e8](https://github.com/kirchDev/duxt/commit/9ac41e8599990b1c89a3f3f19e16968e2ac20fbf))
- **content:** stop client navigations from opening the version collections ([c4e36c7](https://github.com/kirchDev/duxt/commit/c4e36c79e8aca5aef7a4fdc5128c92a9661346c9))
- **config:** resolve the config once per position, not per component ([5e1a89b](https://github.com/kirchDev/duxt/commit/5e1a89b2f6dbb9d8aa752af1c9586a2d116976ce))
- **navigation:** resolve section areas at build time ([7e1bbc3](https://github.com/kirchDev/duxt/commit/7e1bbc3f8e0c44c8b87e21bd82f9e9b92a1f3058))

## [v0.14.0](https://github.com/kirchDev/duxt/compare/duxt@v0.13.0...duxt@v0.14.0) (2026-11-10)

### Features

- **navigation:** open nested and mega menus from both navbar rows ([0796edd](https://github.com/kirchDev/duxt/commit/0796edd49229d00ccade4f8383089404aa065857))

## [v0.13.0](https://github.com/kirchDev/duxt/compare/duxt@v0.12.0...duxt@v0.13.0) (2026-11-08)

### Features

- **content:** report validated integration notes ([4873315](https://github.com/kirchDev/duxt/commit/487331508fbdb46d836429236c34014987fc180f))
- **content:** format machine-readable pages per request ([9718fed](https://github.com/kirchDev/duxt/commit/9718fed25e2cfe8c908b930792fca8637c320ff4))
- **wiki:** add wiki layouts and dynamic categories ([76fc487](https://github.com/kirchDev/duxt/commit/76fc487b02bc34ed6f8961d0e7821777c971fbf5))
- **wiki:** persist and query shared page metadata ([b1aad20](https://github.com/kirchDev/duxt/commit/b1aad20fd645cfaf42afa64c9a2b61ef150f5420))
- **content:** add page types with layouts and templates ([9d34f11](https://github.com/kirchDev/duxt/commit/9d34f11d4db938c187917762b4820f26d5991efc))
- **content:** support build-only integration contributions ([82f7243](https://github.com/kirchDev/duxt/commit/82f724314e1aca82bea985de6a89b5f30145f900))
- **content:** keep search and history current in packs ([48b407a](https://github.com/kirchDev/duxt/commit/48b407ada19885525db6157fb346454d19900a60))
- **theme:** prepare the docs shell for wiki pages ([b5611a8](https://github.com/kirchDev/duxt/commit/b5611a87894f42ae5287a2153cd5ade99ae982c9))

### Bug Fixes

- **wiki:** keep wanted pages from prerendering the navigation ([467f35e](https://github.com/kirchDev/duxt/commit/467f35e350bd58f1566e8387ac420ea4d4ba3647))
- **theme:** draw no page info rule without content ([4522907](https://github.com/kirchDev/duxt/commit/452290712e6daf7015c53f61ffed5d5ca5be237f))
- **theme:** render valid and named navigation links ([eb79bb5](https://github.com/kirchDev/duxt/commit/eb79bb516a31cf1b3aef967bad0fc2d4843230e3))
- **content:** preserve configured public url identities ([d4e144f](https://github.com/kirchDev/duxt/commit/d4e144f1d3415d5e65f868bd77d158fe39b8f370))
- **content:** keep link checker prerender requests local ([cf7f21e](https://github.com/kirchDev/duxt/commit/cf7f21e19490f065de9822af99f8e53a509c83bc))
- **wiki:** keep page types out of core page reads ([44facbe](https://github.com/kirchDev/duxt/commit/44facbe6bc95ca320dcce7ffde5a62efbe782317))
- **content:** corroborate non-component manifest fragments ([71a79c4](https://github.com/kirchDev/duxt/commit/71a79c4990a76b40314359df61115ed4918ba256))
- **content:** import chunked bundle rows atomically ([b65b334](https://github.com/kirchDev/duxt/commit/b65b3344a0583cfb86c5622455191790966dfe3e))
- **content:** type schema contributions with Content's Zod ([f3f4732](https://github.com/kirchDev/duxt/commit/f3f47323edc94de970cb9ca6c29f255666883d6a))
- **content:** refresh the page type config preview ([17edb18](https://github.com/kirchDev/duxt/commit/17edb187eaeeee55a20779cb54c665aa7e9f8f25))
- complete integration boundary regressions ([17453c9](https://github.com/kirchDev/duxt/commit/17453c92cee9720b5a689b8726cf7665e6d89105))
- **theme:** refresh the page control config preview ([6bb1301](https://github.com/kirchDev/duxt/commit/6bb13015ba65442290ff33a45012977bbf75461f))
- **content:** refresh cached history before publishing packs ([8234398](https://github.com/kirchDev/duxt/commit/823439826a7d3fd5695e7ad82e996b26b8576c6f))

## [v0.12.0](https://github.com/kirchDev/duxt/compare/duxt@v0.11.0...duxt@v0.12.0) (2026-11-05)

### Features

- **content:** deliver runtime bundles to MDC and browsers
- **content:** refresh content bundles in running Node servers
- **content:** import content bundles at startup
- **content:** pack immutable content bundles

### Bug Fixes

- **deps:** bump the npm-minor-patch group across 1 directory with 3 updates (#143)
- **content:** retain finite GET readers advertising SSE
- **content:** retain finite POST readers during bundle swaps
- **content:** bind bundle validation and reads to file handles
- **content:** exclude generated reports from compatibility
- **content:** exclude non-Node runtime presets
- **content:** publish bundles with normal reader permissions
- **deps:** update dependencies and patch vulnerable transitive ones (#141)

## [v0.11.0](https://github.com/kirchDev/duxt/compare/duxt@v0.10.0...duxt@v0.11.0) (2026-10-29)

### Features

- **page:** offer the branch's edit form beside a tag's source
- **sources:** accept a family of components in tagComponent

### Bug Fixes

- **content:** clear restores a cancelled worker left unready
- **content:** keep a request alive until its D1 restore finishes

## [v0.10.0](https://github.com/kirchDev/duxt/compare/duxt@v0.9.0...duxt@v0.10.0) (2026-10-29)

### Breaking Changes

- **seo:** load the nuxt seo modules by name

### Bug Fixes

- **deps:** update workspace dependencies within their minor ranges

## [0.9.0](https://github.com/kirchDev/duxt/compare/duxt@v0.8.1...duxt@v0.9.0) (2026-10-22)


### Features

* **sources:** map origin links onto the forge folder with origin.path ([95b60c2](https://github.com/kirchDev/duxt/commit/95b60c2e7a0d065ea30398580bde7406103eca0d))


### Bug Fixes

* **sources:** trim origin folders without a backtracking regex ([b9bc069](https://github.com/kirchDev/duxt/commit/b9bc069d7bec4a3ea489a9bce8ba71736a857d75))

## [0.8.1](https://github.com/kirchDev/duxt/compare/duxt@v0.8.0...duxt@v0.8.1) (2026-10-13)


### Bug Fixes

* **navigation:** hide sections an edition does not have ([#116](https://github.com/kirchDev/duxt/issues/116)) ([657c1b7](https://github.com/kirchDev/duxt/commit/657c1b76e112e06362dfdce0ae4439b799405553))

## [0.8.0](https://github.com/kirchDev/duxt/compare/duxt@v0.7.0...duxt@v0.8.0) (2026-10-12)


### Features

* **media:** publish documentation image artifacts ([00e1826](https://github.com/kirchDev/duxt/commit/00e182665869f126409e3602f3eb3f83bd118bf5))


### Bug Fixes

* **deps:** update gated workspace dependencies ([c9ca655](https://github.com/kirchDev/duxt/commit/c9ca65535fedebcf3ff1d6cf0c57eb53360e0f1d))
* **media:** exclude generated and cached source artifacts ([4007678](https://github.com/kirchDev/duxt/commit/40076785684a7916b8f6dd0005e484570de97876))
* **media:** preserve unpublished public image urls ([7fc87de](https://github.com/kirchDev/duxt/commit/7fc87de87a965a3e74b9a3d1939497971373745c))
* **media:** resolve partial images from their source ([9e51310](https://github.com/kirchDev/duxt/commit/9e513107aac948a671b3e89b595c28774c129c63))

## [0.7.0](https://github.com/kirchDev/duxt/compare/duxt@v0.6.0...duxt@v0.7.0) (2026-10-11)


### ⚠ BREAKING CHANGES

* **deps:** builds require Node >=24.15.0 on the Node 24 line. Update Node before installing or rebuilding the layer.

### Features

* **api-client:** bound and cancel browser requests ([7cee30a](https://github.com/kirchDev/duxt/commit/7cee30af3ce5cf910373bfe58aff98839e6fee9b))


### Bug Fixes

* **api-client:** write request sample strings with complete escaping ([bf60e54](https://github.com/kirchDev/duxt/commit/bf60e544b651ab4d51e02888119ea60cf92598ec))
* **bruno:** redact credentials under percent-encoded query names ([70608c1](https://github.com/kirchDev/duxt/commit/70608c19f6a13e10f46c3ffdab5dd63ddf22ea4f))
* **deps:** require Node 24.15 or newer ([1672d4b](https://github.com/kirchDev/duxt/commit/1672d4b1fa22dd75a08ea69edb22f8d496ef3e7a))
* **deps:** update minor dependencies and deduplicate the lockfile ([2fc6949](https://github.com/kirchDev/duxt/commit/2fc69498ae3e9384c6a2cde05ce2ad6549f0f03d))
* **deps:** upgrade constrained dependencies to patched releases ([ee5d5a6](https://github.com/kirchDev/duxt/commit/ee5d5a68c11532186a1e86c286a924b0e080d753))
* **deps:** upgrade major dependencies and refresh transitive fixes ([b79b0c4](https://github.com/kirchDev/duxt/commit/b79b0c48bb7f735c4e39ab113040a23d68465468))
* **devtools:** drop only cache directories the panel lists ([f976546](https://github.com/kirchDev/duxt/commit/f976546d2bff3b943271cccc4ffd5e77fa728f24))
* **devtools:** refuse cross-origin cache deletions ([f0c0568](https://github.com/kirchDev/duxt/commit/f0c05681c892a33fbca94ede1af91b7404394b02))
* **llms:** write export links against the configured site url ([5a755db](https://github.com/kirchDev/duxt/commit/5a755db6a955536df8865835906b209b544c26aa))
* **mcp:** bound paginated documentation payload reads ([af2d48b](https://github.com/kirchDev/duxt/commit/af2d48b385dfe8662c4eb7340b8ee28f16c1e8f0))
* **mcp:** share request-bound page lookup ([eb1a68d](https://github.com/kirchDev/duxt/commit/eb1a68d64d6d5476411e70e43cfff87780860568))
* **mcp:** stop a search the client has cancelled ([9b22506](https://github.com/kirchDev/duxt/commit/9b225067d44858a607401aacceada23ec1c47f88))
* **mermaid:** isolate reactive diagram rendering ([e89a846](https://github.com/kirchDev/duxt/commit/e89a846ed8fb762c2ab5e31a5190e8b918d8cba6))
* **openapi:** drop unsafe url schemes from document links ([b0f766b](https://github.com/kirchDev/duxt/commit/b0f766bf404c21b4780cc80f673c42b4a25dc1ad))
* **redirects:** accept only literal paths in redirectFrom ([98705ed](https://github.com/kirchDev/duxt/commit/98705ed4494be754894e89bfda4c7fd05077b23c))
* **sections:** refuse remote artefacts that resolve outside the checkout ([65cfce6](https://github.com/kirchDev/duxt/commit/65cfce6d13b1f7011856ec1f510188adcfd8638a))
* **sources:** check every downloaded repository before caching ([454777b](https://github.com/kirchDev/duxt/commit/454777b3685cacb1f664db463b6f137c8c358fbc))
* **sources:** drop downloaded pages that resolve outside the checkout ([687dee5](https://github.com/kirchDev/duxt/commit/687dee5d673d9f9dc1d545efab7b4974e4f02de5))
* **version:** fall back when an edition removes a page ([c4cc010](https://github.com/kirchDev/duxt/commit/c4cc01067b8632b79e93a00b0f81e6cbac7ab54e))
* **www:** isolate checks and wait for UI readiness ([d85f27c](https://github.com/kirchDev/duxt/commit/d85f27ca8fa2338385ea12302f20dac775457afe))

## [0.6.0](https://github.com/kirchDev/duxt/compare/v0.5.0...duxt@v0.6.0) (2026-09-15)


### Features

* **sources:** recognise component-prefixed release tags ([cb93d59](https://github.com/kirchDev/duxt/commit/cb93d59fa983448aed1c42c5c4d2c424093a5294))


### Bug Fixes

* **changelog:** assign contributors through the git graph ([a707406](https://github.com/kirchDev/duxt/commit/a7074069f83801c5c0840b3b5a5ebb4606c3735b))
* **sources:** split a release tag at its last @ instead of by one pattern ([52a92ee](https://github.com/kirchDev/duxt/commit/52a92eeb19874f9b6db039e99d45b735f819ba90))
* **types:** accept releases on a source in app.config ([d2ce31f](https://github.com/kirchDev/duxt/commit/d2ce31fe4bf3547949ff31a69f141b1c2c177fa2))

## [0.5.0](https://github.com/kirchDev/duxt/compare/v0.4.0...v0.5.0) (2026-09-14)


### Features

* **header:** reveal the new theme as a circle from the toggle ([54bd866](https://github.com/kirchDev/duxt/commit/54bd86681e36a3b1517a20bf1186276c609867b4))


### Bug Fixes

* **changelog:** animate the height of the selected-kinds row ([d5ad492](https://github.com/kirchDev/duxt/commit/d5ad49210d939fe61607b6e5e37015b48db852ac))
* **image:** cover the whole viewport from the zoom dialog's first frame ([77f9d20](https://github.com/kirchDev/duxt/commit/77f9d201005b0866cd174432a9b7445ddafcb53c))
* **toc:** mark the heading a table-of-contents click jumped to ([c0a7b24](https://github.com/kirchDev/duxt/commit/c0a7b24b23751f15a09d348dc511add004abff54))

## [0.4.0](https://github.com/kirchDev/duxt/compare/v0.3.4...v0.4.0) (2026-09-14)


### ⚠ BREAKING CHANGES

* **sections:** hand a section type its input rather than a string
* **cli:** the `duxt-report` binary is replaced by `duxt report`. Use `pnpm exec duxt report` and `pnpm exec duxt report --json` where `pnpm exec duxt-report` was used.
* **shortcuts:** `duxt.shortcuts` is a policy object, not a binding list. A site that replaced the bindings sets `shortcuts.singleCharacter` instead; there is no per-key override. `onDuxtShortcut()` takes a getter for the live list and an action-keyed handler, and `matchesDuxtShortcut()` and `shortcutLabel()` are gone — `useDuxtShortcuts()` replaces both.

### Features

* align machine-readable exports with llms.txt v2 ([3809e2a](https://github.com/kirchDev/duxt/commit/3809e2a6692232a18972ff7a8dfb1a8f02822496)), closes [#71](https://github.com/kirchDev/duxt/issues/71)
* **analytics:** report reader interactions to an opt-in callback ([7b2eb01](https://github.com/kirchDev/duxt/commit/7b2eb01745221c0f0b236c99f857c66bc86e65af)), closes [#50](https://github.com/kirchDev/duxt/issues/50)
* **announcements:** add a configurable site-wide banner ([97617d9](https://github.com/kirchDev/duxt/commit/97617d9039c0c17d0a4b7172a55cc179a8d762e5)), closes [#49](https://github.com/kirchDev/duxt/issues/49)
* **bruno:** build a downloadable archive per version and locale ([3239c09](https://github.com/kirchDev/duxt/commit/3239c095ef6551ec4755238d228efe7e0b159ef8)), closes [#18](https://github.com/kirchDev/duxt/issues/18)
* **bruno:** publish a Bruno collection as a reference section ([b05f825](https://github.com/kirchDev/duxt/commit/b05f825aaa0bb45293cadb738d857501219366b7)), closes [#18](https://github.com/kirchDev/duxt/issues/18)
* **bruno:** read a Bruno collection out of its directory ([af2e1b5](https://github.com/kirchDev/duxt/commit/af2e1b5d684c3d819b814eaf9404f11b4a5ff3e5)), closes [#18](https://github.com/kirchDev/duxt/issues/18)
* **changelog:** show a release's contributors in the history ([4d47767](https://github.com/kirchDev/duxt/commit/4d4776758ff5a63d978c0280425fe76794beba16)), closes [#67](https://github.com/kirchDev/duxt/issues/67)
* **changelog:** version generated changelogs alongside docs and API ([0d0eae8](https://github.com/kirchDev/duxt/commit/0d0eae88a439919ace0bd27d227d134ff1bd17a0)), closes [#83](https://github.com/kirchDev/duxt/issues/83)
* **ci:** cache remote sources for pull-request checks ([4f2f10a](https://github.com/kirchDev/duxt/commit/4f2f10a40dedee15f57e3ed1f5ab8d9fe90827a6)), closes [#36](https://github.com/kirchDev/duxt/issues/36)
* **cli:** make the report command discoverable ([fc1672c](https://github.com/kirchDev/duxt/commit/fc1672c0314bd0db1485a8e97927bff5b0f49b1a)), closes [#73](https://github.com/kirchDev/duxt/issues/73)
* **config:** expose consumer-owned layer behavior ([e35c68b](https://github.com/kirchDev/duxt/commit/e35c68b9a782932202d42b8f56e75da414bb053d)), closes [#14](https://github.com/kirchDev/duxt/issues/14)
* **content:** document and verify the database adapters ([baa18d7](https://github.com/kirchDev/duxt/commit/baa18d7adb5b5aa43e428e3eb4fa76c6ad0ae90c)), closes [#35](https://github.com/kirchDev/duxt/issues/35)
* **demo:** gather openapi, bruno and terraform under /demo ([51de1c8](https://github.com/kirchDev/duxt/commit/51de1c8101c7fd04b28b81c84147fb96cdbcf519))
* **deploy:** skip superseded builds before publication ([8f5e4c3](https://github.com/kirchDev/duxt/commit/8f5e4c3a36374bcc40000fc7f9014c1da5a94362)), closes [#46](https://github.com/kirchDev/duxt/issues/46)
* **footer:** center and reorder the mobile layout ([dec597c](https://github.com/kirchDev/duxt/commit/dec597c51b3eb4b4e2b281c8de1e8f936c0f2c16)), closes [#41](https://github.com/kirchDev/duxt/issues/41)
* **frontmatter:** let a page control the docs shell around it ([ffff134](https://github.com/kirchDev/duxt/commit/ffff134317d9036ad9e2c8666f50fbe468ece2b0)), closes [#15](https://github.com/kirchDev/duxt/issues/15)
* **header:** add tooltips to header controls ([550d27f](https://github.com/kirchDev/duxt/commit/550d27f713004b0e8a3133f92b6ead8693e28064))
* **hooks:** open one build-time extension point ([059cd6a](https://github.com/kirchDev/duxt/commit/059cd6a7a4249c1cfbcf7490ad8691c2ea7125bf)), closes [#16](https://github.com/kirchDev/duxt/issues/16)
* **images:** serve responsive sources and show the zoom affordance ([6018680](https://github.com/kirchDev/duxt/commit/6018680a31c3ec395f78abadb043b13fab6661e5)), closes [#17](https://github.com/kirchDev/duxt/issues/17)
* **image:** view images full screen with zoom and theme backgrounds ([273a79f](https://github.com/kirchDev/duxt/commit/273a79fae22e5cde54fe51cbb549c36a1b9f28ae))
* **landing:** drop the tab strip from the preview window ([ef3cacb](https://github.com/kirchDev/duxt/commit/ef3cacb5a5522b805c8786e2b3fd8fd78b7890ef))
* **mcp:** deepen the documentation interface ([40d261e](https://github.com/kirchDev/duxt/commit/40d261eafd1d6393d37ade6b00b1b564f2ae4984)), closes [#72](https://github.com/kirchDev/duxt/issues/72)
* **og-image:** cache rendered images between deploys ([c9a2a25](https://github.com/kirchDev/duxt/commit/c9a2a250f919cf7e23920fb5d7554d8ccd4f9334)), closes [#43](https://github.com/kirchDev/duxt/issues/43)
* **prerender:** benchmark the concurrency instead of assuming it ([f9fe00e](https://github.com/kirchDev/duxt/commit/f9fe00e749b0f20f937f04f194bc163e1e101449)), closes [#44](https://github.com/kirchDev/duxt/issues/44)
* **search:** benchmark a candidate index instead of assuming it ([b90611c](https://github.com/kirchDev/duxt/commit/b90611cccdfac741a25d515dbac54879aac648e9)), closes [#33](https://github.com/kirchDev/duxt/issues/33)
* **search:** give palette rows a shared context line ([3565678](https://github.com/kirchDev/duxt/commit/35656781d9829c71cfafe2d550cf5245887412c9)), closes [#78](https://github.com/kirchDev/duxt/issues/78)
* **search:** name sources and preview results ([ba90088](https://github.com/kirchDev/duxt/commit/ba90088d2ef9ea0bccd32c8aa71d88377238ecdd)), closes [#38](https://github.com/kirchDev/duxt/issues/38)
* **sections:** hand a section type its input rather than a string ([9537f7d](https://github.com/kirchDev/duxt/commit/9537f7dad7caaf4f657e78f44b9408b5049cbef1)), closes [#18](https://github.com/kirchDev/duxt/issues/18)
* **sheet:** default the sheet's side to the reader's end ([0f0146e](https://github.com/kirchDev/duxt/commit/0f0146e4d6a90692815f4ae5156c9b2d8c95112b)), closes [#13](https://github.com/kirchDev/duxt/issues/13)
* **shortcuts:** make global keyboard shortcuts configurable ([f13d5ef](https://github.com/kirchDev/duxt/commit/f13d5ef0daecfabe1004edf0af63ec81c857d4b3)), closes [#79](https://github.com/kirchDev/duxt/issues/79)
* **shortcuts:** surface and document the keys ([6cdc8e4](https://github.com/kirchDev/duxt/commit/6cdc8e4678080a0269f17aa3037e710b2bc9094b)), closes [#80](https://github.com/kirchDev/duxt/issues/80)
* **sources:** discover documentation releases ([a1d55f3](https://github.com/kirchDev/duxt/commit/a1d55f3fc0683e08202bf7a6228de25dced5433c)), closes [#60](https://github.com/kirchDev/duxt/issues/60)
* **sources:** key the remote download cache ([e46f24f](https://github.com/kirchDev/duxt/commit/e46f24f363448b0ef61f7dd47681aced7a9e30e8)), closes [#36](https://github.com/kirchDev/duxt/issues/36)
* support tfplugindocs sources ([8e3a973](https://github.com/kirchDev/duxt/commit/8e3a9731970e340e1a7d29b81cc79759789beb4e)), closes [#12](https://github.com/kirchDev/duxt/issues/12)
* **theme:** make direction a property of the theme ([8fd818a](https://github.com/kirchDev/duxt/commit/8fd818afdaa953276fe710423543b7834c8feb45)), closes [#13](https://github.com/kirchDev/duxt/issues/13)


### Bug Fixes

* **api-client:** read the config before the body mode needs it ([8e8900e](https://github.com/kirchDev/duxt/commit/8e8900ea398b9102c0812cd5ea2932fc9ad97d26))
* **app-config:** read an edited app.config after a dev restart ([1f2c324](https://github.com/kirchDev/duxt/commit/1f2c3247aa5c4eabf68dbd0f395e92b53c447e8d))
* **bruno:** close the three holes in the redaction guarantee ([86473c9](https://github.com/kirchDev/duxt/commit/86473c90df28ae536be496e27a95dd51b5f7c432)), closes [#18](https://github.com/kirchDev/duxt/issues/18)
* **bruno:** keep two requests that slugify alike from becoming one page ([f3db69a](https://github.com/kirchDev/duxt/commit/f3db69ad3b1dfabe20abf9757a38252fdf5aa20a)), closes [#18](https://github.com/kirchDev/duxt/issues/18)
* **bruno:** put the archive where the build output serves it from ([3004a4f](https://github.com/kirchDev/duxt/commit/3004a4f5e722a7e652d6a3336f4ba26a4b069bca)), closes [#18](https://github.com/kirchDev/duxt/issues/18)
* **changelog:** read release contributors from the own checkout ([a38aa79](https://github.com/kirchDev/duxt/commit/a38aa79121555130764ac71ee2faa374f1296e13))
* **check-images:** run the badge assertion that never matched ([00a4a98](https://github.com/kirchDev/duxt/commit/00a4a98bcd74399573861b00fa829e52c1920da1)), closes [#17](https://github.com/kirchDev/duxt/issues/17)
* **check-routes:** read the manifest the Cloudflare build actually writes ([a9fd43e](https://github.com/kirchDev/duxt/commit/a9fd43ed6c526c6d24dd34a83a3aeed7d49333f1)), closes [#70](https://github.com/kirchDev/duxt/issues/70)
* **check-routes:** require a row or an exemption for every handler ([d89fcbe](https://github.com/kirchDev/duxt/commit/d89fcbe2e53711ae9d261064f1ccc315417de317)), closes [#70](https://github.com/kirchDev/duxt/issues/70)
* **cli:** point the cache commands at their guide ([332cc18](https://github.com/kirchDev/duxt/commit/332cc188fd0cb219ea4dc11c7906160f157c5ef1))
* **code:** copy through one composable in the reader's language ([bc11262](https://github.com/kirchDev/duxt/commit/bc11262316240dd92be58ed31512fe24fb3ec1d2))
* **content:** replace the deprecated nativeSqlite option ([8018cb9](https://github.com/kirchDev/duxt/commit/8018cb9d97095172d651fc710bfe66492278494e)), closes [#34](https://github.com/kirchDev/duxt/issues/34)
* **copy-page:** divide the model hand-off from the source link ([e02ea0a](https://github.com/kirchDev/duxt/commit/e02ea0afaf99810b019a5148552db0a1c8fdcfa6)), closes [#14](https://github.com/kirchDev/duxt/issues/14)
* **demo:** answer every method on the echo route from the page origin ([c2170a4](https://github.com/kirchDev/duxt/commit/c2170a4cfd89d73cb80f04d4c8fe8b1d1bf1a3b3))
* **dialog:** stop forwarding showCloseButton to reka ([0df73d5](https://github.com/kirchDev/duxt/commit/0df73d5e2bb6e7fe713f293a185390be88c9083a))
* **dialog:** style the close control as an icon button ([ce300a9](https://github.com/kirchDev/duxt/commit/ce300a9d6a7a8304f2b51e1f1ff33a842ec779d2))
* **error:** list the nearest pages once and in one column ([3ba32d5](https://github.com/kirchDev/duxt/commit/3ba32d52a1d6f7e569c64d8977b19777ab3fd2cb))
* **error:** provide tooltips and one title template on the error page ([f24ca0f](https://github.com/kirchDev/duxt/commit/f24ca0fc525d99b270189a3472fbb3be7feb99b2))
* **frontmatter:** give every boolean page control a default ([df2dabe](https://github.com/kirchDev/duxt/commit/df2dabe4c67d5d06a8a44333abe90793ff60dfee)), closes [#88](https://github.com/kirchDev/duxt/issues/88)
* **header:** hide the shortcuts trigger below lg ([19134a7](https://github.com/kirchDev/duxt/commit/19134a75f1bb554b22e77bb4f4216dac7033b703))
* **highlight:** load the grammars the landing demos name ([ceebe6e](https://github.com/kirchDev/duxt/commit/ceebe6ed88b6fb7b72b8e70496ec227d04b0e040))
* **i18n:** register the bruno messages for every locale ([7a82798](https://github.com/kirchDev/duxt/commit/7a82798ba2956701fe7b91f32a1c5be482fb6d62))
* **images:** restore the zoom and gate its prerendered variants ([06166af](https://github.com/kirchDev/duxt/commit/06166afaa8a0f0a2404470f5a4085ecb1a115f9a)), closes [#17](https://github.com/kirchDev/duxt/issues/17)
* **landing:** crossfade code tabs and keep the prose in place ([d5078c2](https://github.com/kirchDev/duxt/commit/d5078c2a647fc0c363587ea17ab5f65c2db0b9b8))
* **llms:** avoid loading page bodies for index ([6b196ba](https://github.com/kirchDev/duxt/commit/6b196ba4bcf982857eddc1af689a7e04e7b5a1bb)), closes [#84](https://github.com/kirchDev/duxt/issues/84)
* **locale:** keep machine routes at the root in every locale ([d8be082](https://github.com/kirchDev/duxt/commit/d8be082d5d51c1564bcdaf3088307bd0a6448ab3))
* **locale:** keep the switcher trigger a single stable element ([a24bcb8](https://github.com/kirchDev/duxt/commit/a24bcb8b18f2ef2503e57f22c2d8c63b76932797))
* **mcp:** take the request from the event, not from the SDK's extra ([08c7045](https://github.com/kirchDev/duxt/commit/08c7045221eb6a7d5b78eb072ab98f9346fee01a)), closes [#90](https://github.com/kirchDev/duxt/issues/90)
* **navigation:** make `page: false` authoritative for every traversal ([0e93a9b](https://github.com/kirchDev/duxt/commit/0e93a9b61818069b9fb7543c87b6b1ecb5fdd1fb)), closes [#12](https://github.com/kirchDev/duxt/issues/12)
* **navigation:** mark external links with an arrow kept beside the label ([7a032e3](https://github.com/kirchDev/duxt/commit/7a032e3c1f751049fade5ac1f8a473b7f6a981de))
* **navigation:** resolve the tfplugindocs prefix before the first await ([f9de044](https://github.com/kirchDev/duxt/commit/f9de04404a3b4fa840b6304ec085d86f00bfbf52))
* **navigation:** skip synthetic tfplugindocs groups ([ee27e00](https://github.com/kirchDev/duxt/commit/ee27e0007993baa3a7c86f7f990a9a6a75e8f2bf)), closes [#12](https://github.com/kirchDev/duxt/issues/12)
* **og-image:** take the cache reset from the removal, not a prior check ([161f1ec](https://github.com/kirchDev/duxt/commit/161f1ec5fce51b5438074daed9ffc859e742f49e))
* **package:** declare the sitemap dependency the layer imports ([632cbc0](https://github.com/kirchDev/duxt/commit/632cbc007c4f0b0f90c13492b9dfe5eee404c468)), closes [#14](https://github.com/kirchDev/duxt/issues/14)
* **package:** describe duxt as the landing page does ([f04c769](https://github.com/kirchDev/duxt/commit/f04c769e434416a3512c0644ac42d42dd1d6ed21))
* **package:** ship the tfplugindocs module ([4530e6f](https://github.com/kirchDev/duxt/commit/4530e6f560afd36a008948b4828b3cab76130936)), closes [#12](https://github.com/kirchDev/duxt/issues/12)
* **page-header:** let the title row wrap rather than push the page sideways ([f71143e](https://github.com/kirchDev/duxt/commit/f71143e04e3dea65922650bf3e2ac13b416b43e3)), closes [#91](https://github.com/kirchDev/duxt/issues/91)
* **page:** render a missing page as a 404 without a fatal log ([16db4b5](https://github.com/kirchDev/duxt/commit/16db4b559cc5813525278022307bd89c20def8b8))
* **page:** render nothing for a missing page on its way to the 404 ([31a0cdf](https://github.com/kirchDev/duxt/commit/31a0cdf38028e5a6d52b22b239efee145b9e0b85))
* **progress:** measure scroll position once per frame ([54887d6](https://github.com/kirchDev/duxt/commit/54887d63a57c432cb8f06ab46d0442d835594f43))
* **scripts:** refuse a build run from inside a .git directory ([24e877c](https://github.com/kirchDev/duxt/commit/24e877c1947dc68e6d1f4066a9a70affcb92f9ba)), closes [#87](https://github.com/kirchDev/duxt/issues/87)
* **search:** reach the results from the search input ([ad5e721](https://github.com/kirchDev/duxt/commit/ad5e72174a5e272c785a0849e78014e113d626f9)), closes [#89](https://github.com/kirchDev/duxt/issues/89)
* **search:** show the closest-match note only with results ([44fc6ad](https://github.com/kirchDev/duxt/commit/44fc6adcd2e23f419287938e7dc39d330108cdaf))
* **section-row:** reserve the bold label width so chips stay put ([9cdce36](https://github.com/kirchDev/duxt/commit/9cdce3637c73e739fb6b8e3d5fc9393756c08e48))
* **sections:** point a hand-listed per-version section at the reader ([04c0002](https://github.com/kirchDev/duxt/commit/04c0002e5e828bf4c366630b19c46bb7e99dd3da))
* **sections:** write generated pages through shared markdown helpers ([3e7710c](https://github.com/kirchDev/duxt/commit/3e7710c4de82257154bec6249cfc9d25f9e1a107))
* **sources:** keep non-Markdown out of the partials collection ([0dd4e69](https://github.com/kirchDev/duxt/commit/0dd4e6982c748d93046861fce1823b1b58bbbe88)), closes [#14](https://github.com/kirchDev/duxt/issues/14)
* **sources:** report unreadable Git tags as a Git failure ([1896bc9](https://github.com/kirchDev/duxt/commit/1896bc9e80db207a53ff0afcdd63cb0b7d17cc39)), closes [#60](https://github.com/kirchDev/duxt/issues/60)
* **storage:** read stored lists through one guarded helper ([8ddd6a8](https://github.com/kirchDev/duxt/commit/8ddd6a819a13fd8b110a5ef33f9583a452231fb5))
* **theme:** see the direction in a declaration, not only in a utility ([a27a9d8](https://github.com/kirchDev/duxt/commit/a27a9d832031c2a9253c674c6c570ef3cd220949)), closes [#13](https://github.com/kirchDev/duxt/issues/13)
* **ui:** draw every tab and choice strip with one pill ([6a30d84](https://github.com/kirchDev/duxt/commit/6a30d84d8e8db087536f251301af0078445e512e))
* **version:** point the banner and canonical at a page that exists ([d8f52b6](https://github.com/kirchDev/duxt/commit/d8f52b6685f527cca78ab97d884898574de63e69)), closes [#83](https://github.com/kirchDev/duxt/issues/83)
* **versions:** keep sections, sidebar and search on every edition ([90c716d](https://github.com/kirchDev/duxt/commit/90c716d64c71095d8ad79eae3ce8739bcb684685))

## [0.3.4](https://github.com/kirchDev/duxt/compare/v0.3.3...v0.3.4) (2026-09-11)


### Bug Fixes

* preserve section navigation across doc versions ([92d6a3c](https://github.com/kirchDev/duxt/commit/92d6a3c29aef796237c5a4cffcb8d7e37c789237)), closes [#76](https://github.com/kirchDev/duxt/issues/76)
* **version:** preserve docs context on global changelogs ([8d5d9b6](https://github.com/kirchDev/duxt/commit/8d5d9b6f059539131f1df82a69bab6523e3d2fb7)), closes [#77](https://github.com/kirchDev/duxt/issues/77)

## [0.3.3](https://github.com/kirchDev/duxt/compare/v0.3.2...v0.3.3) (2026-09-10)


### Bug Fixes

* navigate versions from menu selection ([bef49d0](https://github.com/kirchDev/duxt/commit/bef49d093bc9fbf3fdeaaba884abdd739b4f9667))

## [0.3.2](https://github.com/kirchDev/duxt/compare/v0.3.1...v0.3.2) (2026-09-10)


### Bug Fixes

* make version switching reliable ([1800e12](https://github.com/kirchDev/duxt/commit/1800e124310756594af5e4f293bc09fff04d8847))

## [0.3.1](https://github.com/kirchDev/duxt/compare/v0.3.0...v0.3.1) (2026-09-10)


### Bug Fixes

* redeploy releases with resolved version labels ([32c6181](https://github.com/kirchDev/duxt/commit/32c6181b385b33b731900786bf5a89c24e261411))

## [0.3.0](https://github.com/kirchDev/duxt/compare/v0.2.0...v0.3.0) (2026-09-10)


### Features

* add versioned source lifecycle defaults ([ae8a5d9](https://github.com/kirchDev/duxt/commit/ae8a5d96482c02b0ac0730511caccdf30cce1746))


### Bug Fixes

* simplify starter command ([62133ef](https://github.com/kirchDev/duxt/commit/62133efb037ae053d9285e5f029ee1a58b84b5f1))

## [0.2.0](https://github.com/kirchDev/duxt/compare/v0.1.0...v0.2.0) (2026-09-10)


### Features

* add nuxi starter setup ([52e8c25](https://github.com/kirchDev/duxt/commit/52e8c253cdb9a433c20500e90c38ea9708d5e98b))


### Bug Fixes

* add Demo overview version controls ([abe22a5](https://github.com/kirchDev/duxt/commit/abe22a5b20b30b78a5931c78d1af961d6ac6472b)), closes [#56](https://github.com/kirchDev/duxt/issues/56)
* assign omitted source locales to the default language ([a14796d](https://github.com/kirchDev/duxt/commit/a14796d8c8a7aa8e7997462105294d6a2ea92d88)), closes [#30](https://github.com/kirchDev/duxt/issues/30)
* contain request sample tabs on narrow screens ([5a0ec49](https://github.com/kirchDev/duxt/commit/5a0ec49c9922515c2676438ab7eccd1db26216d2)), closes [#51](https://github.com/kirchDev/duxt/issues/51) [#52](https://github.com/kirchDev/duxt/issues/52)
* correct the codex policy match examples ([cb20011](https://github.com/kirchDev/duxt/commit/cb20011bb67668367f65784dbdee6c0377337c29))
* deduplicate translated version menu entries ([23ef74a](https://github.com/kirchDev/duxt/commit/23ef74abdf4934f857505620b5b7c443175e19d5)), closes [#25](https://github.com/kirchDev/duxt/issues/25)
* hide page navigation on mobile homepages ([a02d60e](https://github.com/kirchDev/duxt/commit/a02d60ec0b881b297a60e0de5ced8817e3d597b8)), closes [#39](https://github.com/kirchDev/duxt/issues/39)
* import Demo route handlers explicitly ([765cae3](https://github.com/kirchDev/duxt/commit/765cae3499e406d6750f02bcd2de7aec69d8df7c))
* import raw Markdown middleware handlers explicitly ([7f102ba](https://github.com/kirchDev/duxt/commit/7f102bafdb3c2284b29e6789410d7e822e1a2b21))
* include generated artefacts in site-wide search ([c752db1](https://github.com/kirchDev/duxt/commit/c752db13129a8a2ec9611399ca5a38fc187c9168)), closes [#22](https://github.com/kirchDev/duxt/issues/22)
* increase landing sample heading size ([ac865f9](https://github.com/kirchDev/duxt/commit/ac865f91842b0db567e155b5b9368e4d22642db6))
* link the mobile sidebar brand to the locale homepage ([88bb236](https://github.com/kirchDev/duxt/commit/88bb2365e464c0b450b1e4e24bfcffa9218e6d9b)), closes [#53](https://github.com/kirchDev/duxt/issues/53)
* link the release badge to the site's changelog ([8dd3ed5](https://github.com/kirchDev/duxt/commit/8dd3ed557362f3210a177190d5af1d62665a5195))
* normalize document paths on reload ([6546f47](https://github.com/kirchDev/duxt/commit/6546f4780f7818c71123a3096333a78af33bc145))
* prerender versioned pages and their payloads ([e4860d5](https://github.com/kirchDev/duxt/commit/e4860d5f51a221b7a4e7de74a47a09ff0832897b))
* preserve changelog group colors in the css cascade ([5eb7dab](https://github.com/kirchDev/duxt/commit/5eb7dab2ad6247d39c7d14154d8583ba146df1b6))
* preserve content styles during hydration ([c4bb7f2](https://github.com/kirchDev/duxt/commit/c4bb7f2457f5c7c8dc9e569c11e5048ee7c3db77))
* preserve locale identity in llm exports ([efe898e](https://github.com/kirchDev/duxt/commit/efe898ea7ad8d737e454f158e836a6c999149b34)), closes [#24](https://github.com/kirchDev/duxt/issues/24)
* preserve Nuxt process ownership across dev reloads ([d51c391](https://github.com/kirchDev/duxt/commit/d51c391cd905316f563dd67d6e2f9f4b32628ae5)), closes [#32](https://github.com/kirchDev/duxt/issues/32)
* publish prereleases only from main ([470d8d6](https://github.com/kirchDev/duxt/commit/470d8d60fef8e193e6c00db8a6ca10b498713abc))
* refuse conflicting Nuxt site processes ([0dd038c](https://github.com/kirchDev/duxt/commit/0dd038c7464f16747482a7d5babab8a0606ec5db)), closes [#32](https://github.com/kirchDev/duxt/issues/32)
* reject colliding collection identities ([83cfebe](https://github.com/kirchDev/duxt/commit/83cfebe6611dd23dabb44f2d2d5e5d2ec923eddd)), closes [#21](https://github.com/kirchDev/duxt/issues/21)
* reject Git refs on local checkout sources ([ac90f12](https://github.com/kirchDev/duxt/commit/ac90f12c6792a9834a4c8b096a88c7900a94a558)), closes [#20](https://github.com/kirchDev/duxt/issues/20)
* remove request-controlled behavior from SEO fixture ([30b59b1](https://github.com/kirchDev/duxt/commit/30b59b1d6abb5b1cb656002556539454f93407d8)), closes [#26](https://github.com/kirchDev/duxt/issues/26)
* resolve Demo overview links within their editions ([aad826e](https://github.com/kirchDev/duxt/commit/aad826e4c04bc185868504656eb7159eba6a1036)), closes [#56](https://github.com/kirchDev/duxt/issues/56)
* separate package releases from the demo changelog ([a4e6423](https://github.com/kirchDev/duxt/commit/a4e64232d8a8de72f6f526d253cfae57866ae932))
* serve translated markdown with page locale fallbacks ([f28574e](https://github.com/kirchDev/duxt/commit/f28574e9a7f8c3b26908bccea7b62a7a40a165bb)), closes [#23](https://github.com/kirchDev/duxt/issues/23)
* show the demo changelog with a version sidebar ([67dfda8](https://github.com/kirchDev/duxt/commit/67dfda8cdd66334da5a9cf5cfa736b52b6ce0f77))
* show the latest changelog release in its badge ([d920bf6](https://github.com/kirchDev/duxt/commit/d920bf66192272f2f0107556e5651a6acf16dfaf)), closes [#57](https://github.com/kirchDev/duxt/issues/57)
* support website-absolute documentation links ([d18ffa7](https://github.com/kirchDev/duxt/commit/d18ffa7a41aac96d679fee26a1e9446be3899aa8)), closes [#29](https://github.com/kirchDev/duxt/issues/29)
* validate SEO check server and HTTP responses ([93816df](https://github.com/kirchDev/duxt/commit/93816df8908b820c9925094b9229fb470a6394e8)), closes [#26](https://github.com/kirchDev/duxt/issues/26)

## 0.1.0 (2026-09-10)


### ⚠ BREAKING CHANGES

* every shadcn component the layer ships is now `Ui`-prefixed — `<UiButton>`, `<UiSelectTrigger>`, `<UiTextarea>`. A consumer overriding or calling one by its bare name has to rename it.

### Features

* add code blocks, package-manager tabs, alerts and a file tree ([6e4e94e](https://github.com/kirchDev/duxt/commit/6e4e94e016fd4fddd6472fd0a2090029c8716cf9))
* add previous/next, a breadcrumb and an active table of contents ([e9e5430](https://github.com/kirchDev/duxt/commit/e9e5430fa03fd1ac27dc1778c241cfb8f5ba4081))
* add the documentation shell — header, navigation, page and TOC ([30c7fe5](https://github.com/kirchDev/duxt/commit/30c7fe56ecbe3557f0040d94366db58a76e3cf51))
* add the Markdown components a reference page needs ([6edd5ec](https://github.com/kirchDev/duxt/commit/6edd5ec682f05bf825d5b37168432d102d6cf804))
* add the select and textarea the request client types into ([79ff441](https://github.com/kirchDev/duxt/commit/79ff4414b05826456016303f9c1ffd5f86465484))
* add the shadcn components the theme is built from ([0a66f85](https://github.com/kirchDev/duxt/commit/0a66f853555f1ee57e791e87fe89b8581409a94c))
* answer one operation of the site's own document ([3b46c84](https://github.com/kirchDev/duxt/commit/3b46c84563fd2074fbec035b77a46bb090560640))
* ask whether a page helped, and store nothing ([67b7136](https://github.com/kirchDev/duxt/commit/67b71368aef3dc571b3db2db1f0a1ead3d46727d))
* build the documentation layer, from sources to theme ([#4](https://github.com/kirchDev/duxt/issues/4)) ([83ade55](https://github.com/kirchDev/duxt/commit/83ade55e193106be27babbd683b747ca4005ba3d))
* build the preview block like the cards beside it ([1165ae2](https://github.com/kirchDev/duxt/commit/1165ae2d54c87d75ddcaa3c122e63625d8016ae4))
* build the reference pages from ruled rows rather than cards ([c6e69da](https://github.com/kirchDev/duxt/commit/c6e69da218eca6d62f91cf7684e8d580aac1c859))
* build the sidebar from the default language's tree ([282d8a2](https://github.com/kirchDev/duxt/commit/282d8a2c7e4f24e9cece85b933b8f1df48361ab5))
* bundle the icons a docs tree names in its frontmatter ([ef42d3e](https://github.com/kirchDev/duxt/commit/ef42d3eb3fb514295099f071397b5b1955ffabf4))
* carry a version's lifecycle, origin and newest tag through the source list ([e862ba3](https://github.com/kirchDev/duxt/commit/e862ba3e2bdabc5faf3019765ceb761adaa25fd5))
* colour and filter a release history by the kinds of change it carries ([1310793](https://github.com/kirchDev/duxt/commit/1310793306a37c18bac767355dbccd88f52caeab))
* complete the page metadata the SEO modules leave open ([3740212](https://github.com/kirchDev/duxt/commit/37402122d70a0f1f023ddd1593dbe4735f46d10e))
* confirm a copy with a toast ([cdc3087](https://github.com/kirchDev/duxt/commit/cdc308723c5f319cedfed2251ebf1fdae0e8dcab))
* date a release page and link the diff it was cut from ([1550d3b](https://github.com/kirchDev/duxt/commit/1550d3b8fb742f2fe0a7e3c518542656e3125976))
* deploy the documentation site to cloudflare workers ([a227772](https://github.com/kirchDev/duxt/commit/a2277720f576e8dad3729e5358037fdb1dd81e86))
* describe every page to crawlers, models and social cards ([848ffd2](https://github.com/kirchDev/duxt/commit/848ffd2d20e511ac6698117882a72e71eb7eb3d7))
* draw a method as a toned badge rather than a pill of its own ([458ecd5](https://github.com/kirchDev/duxt/commit/458ecd5716b5f9b6fea9bd58a7f66f53f45ae5a9))
* draw a page's provenance from one spacing rule ([8a52648](https://github.com/kirchDev/duxt/commit/8a52648a52459eb4c4ba13ed2381d2706a36ba35))
* draw every mark from the collection its domain calls for ([6d44a08](https://github.com/kirchDev/duxt/commit/6d44a089086eab60e4a022018278f75b84067d68))
* draw the devtools panels from plain data ([c119015](https://github.com/kirchDev/duxt/commit/c1190157cd6995b4eed56ff41d222edd9e8cb94d))
* dress the preview block and the landing frame like windows ([9e36584](https://github.com/kirchDev/duxt/commit/9e365848e86102eec12d4bc17dab7cb3855a730d))
* drive the navbar, landing and footer from app.config ([0fa43cb](https://github.com/kirchDev/duxt/commit/0fa43cb8970ccd13a843e32ca1200c44db903638))
* drop the sidebar from a section that has one page ([6da94cc](https://github.com/kirchDev/duxt/commit/6da94cc9febab527ec6e6cae01d5b1ee4b89b199))
* drop the surface under a preview example ([973cbe1](https://github.com/kirchDev/duxt/commit/973cbe15e181f13965acb38bffd321f1e5b1eb1a))
* fall back to the nearest language a page exists in ([8ff3639](https://github.com/kirchDev/duxt/commit/8ff36397f5fa38130859d0971ec8e82d524b83d5))
* fill a try-it credential field from the document's own example ([67c8bfe](https://github.com/kirchDev/duxt/commit/67c8bfe9c6f8e340f462aaeb8a0bb77a6639cdc0))
* fold the header into the sheet a step at a time as the screen narrows ([4b9eccb](https://github.com/kirchDev/duxt/commit/4b9eccb472795ac13819841a406835ac60d25cb5))
* follow a code box's height instead of switching it ([67bcf1f](https://github.com/kirchDev/duxt/commit/67bcf1f4cda8da7c6eca71433a37d41875ced503))
* generate collections from a compact source list ([acda174](https://github.com/kirchDev/duxt/commit/acda174a760e87fbfb5454753196231abbc0ecdd))
* give a generated page a contents column and the header a written page has ([31919fc](https://github.com/kirchDev/duxt/commit/31919fc58d2e172686c4ef2956e47c55500503de))
* give a generated section a navbar entry and a layout slot ([85fed01](https://github.com/kirchDev/duxt/commit/85fed01e189018c39a6900764cc597efe9f96ee1)), closes [#9](https://github.com/kirchDev/duxt/issues/9)
* give a group of code blocks one tab bar and one copy button ([753bd57](https://github.com/kirchDev/duxt/commit/753bd57a9d25632384ca859b61f0692952dcca60))
* give a request body a form and a JSON editor ([2d3f78c](https://github.com/kirchDev/duxt/commit/2d3f78cf7ef09d4e137d5f5f118ea3bda7d875d1))
* give each documentation section its own sidebar ([0152dca](https://github.com/kirchDev/duxt/commit/0152dcaa124bd71ef7fd14d338ebb5df674dfc69))
* give each section an overview, and fix the section row on mobile ([d8a7fd9](https://github.com/kirchDev/duxt/commit/d8a7fd9030d5b58cc28f4987236f72a3d6ba7a77))
* give files and code blocks an icon for their type ([93a62af](https://github.com/kirchDev/duxt/commit/93a62af7c72ea07344fc7781ee5b081ad439d96e))
* give headings anchors and calm the prose down ([96bffa0](https://github.com/kirchDev/duxt/commit/96bffa0813c509dd7d06ca0c69cefc8fb973fa93))
* give the devtools tab a panel per question ([b60327d](https://github.com/kirchDev/duxt/commit/b60327d733df81a90ef9dc6571ca40ffb1dcd3f2))
* give the footer columns and a legal row ([285a89b](https://github.com/kirchDev/duxt/commit/285a89bf11ed6580550e0c61409c2a3e798b868e))
* give the sample clients a row of their own ([d6b72dc](https://github.com/kirchDev/duxt/commit/d6b72dcd7e75eea0433042d3dcb805943edadb32))
* give the sheet's navigation the sections as its own children ([3052e3b](https://github.com/kirchDev/duxt/commit/3052e3b2a1a198a2c027f3283a3481c5ca6f9365))
* give the toasts their four levels and status colours ([2b327e0](https://github.com/kirchDev/duxt/commit/2b327e023e3bdfb851cd8d49993c44ea4d53f418))
* group search hits by section, and give the empty dialog something ([db217db](https://github.com/kirchDev/duxt/commit/db217dbdb85d9c65f52722bbd92b86bc44675e62))
* hand a page to a model in one click ([1d72e71](https://github.com/kirchDev/duxt/commit/1d72e71d63f4590553b3f28e91074c4ce3f87e5f))
* highlight every language shiki ships, aliases included ([91aa656](https://github.com/kirchDev/duxt/commit/91aa656398345a77502ef0615dfbce9e233a222a))
* highlight the package-manager commands ([b9de4b7](https://github.com/kirchDev/duxt/commit/b9de4b71f0527127cab7927b3330c9dc7a0b41a9))
* keep partials and drafts out of the page collections ([3c42609](https://github.com/kirchDev/duxt/commit/3c426096c9b2430b126a4d53eecd64830a90f229))
* lay the docs out the way nuxt.com does ([b57ca68](https://github.com/kirchDev/duxt/commit/b57ca687de9cbb1d032238a60e5cc6ad1170437d))
* let a layout say there is no room for a contents column ([453cd41](https://github.com/kirchDev/duxt/commit/453cd41bc09e7f608533b70ed03c11b1148f6577))
* let a preview example stand as the page renders it ([5a466dd](https://github.com/kirchDev/duxt/commit/5a466dd60598f6b644170c731a94fbb4fd9d624f))
* let a section stand in with an icon for pages that carry none ([4238b52](https://github.com/kirchDev/duxt/commit/4238b52640d806bace078cd1d5750ee7bdac544c))
* let a section type read the options its own declaration turned ([cbda0ad](https://github.com/kirchDev/duxt/commit/cbda0adb502902cca46439b35de0be8921a4bb69)), closes [#6](https://github.com/kirchDev/duxt/issues/6)
* let a site put its own wordmark in the header and footer ([cd48807](https://github.com/kirchDev/duxt/commit/cd488076dc0c46ab4295ca83210b32e4fb7958e8))
* let a source claim its own url segment ([f1cf2ba](https://github.com/kirchDev/duxt/commit/f1cf2ba554bd8503760aac3b1f595160ed93c800))
* let a source name the version it is ([5d6fb5b](https://github.com/kirchDev/duxt/commit/5d6fb5bd3af93ed3e6b0301e2f0de714103566fe))
* let the version read as the switcher it is ([569a667](https://github.com/kirchDev/duxt/commit/569a6672078e61418a62267c0498a7231e5b2de0))
* let the version render as a control rather than only a badge ([29c4615](https://github.com/kirchDev/duxt/commit/29c4615e1a6ec4c6ce4ab01def47ff4f1cc58bd0))
* localise the documentation and clear the layer of duxt's own content ([#7](https://github.com/kirchDev/duxt/issues/7)) ([ba493c4](https://github.com/kirchDev/duxt/commit/ba493c4218ed8472387482ef82d6e7d693eaa4b0))
* make every clickable surface react to the pointer ([e7eda61](https://github.com/kirchDev/duxt/commit/e7eda61d7f0e083666a94f9be6275fe7b898711f))
* make sidebar groups collapsible and tighten the tree ([157ad4a](https://github.com/kirchDev/duxt/commit/157ad4af69c8ff2f3b853bae74d9c059de998041))
* make the devtools tab readable at a glance ([42dd32b](https://github.com/kirchDev/duxt/commit/42dd32b52221085f03ed511424dc2a826554bcdf))
* make the javascript samples typescript, with the response type ([545ba73](https://github.com/kirchDev/duxt/commit/545ba736157495f2723a669d1de74bf34d9552b7))
* move through a generated section with the pagination links ([1966b3a](https://github.com/kirchDev/duxt/commit/1966b3ad459e31e3fed797584f9f505b83f9992b))
* move through the docs by keyboard ([81671ac](https://github.com/kirchDev/duxt/commit/81671ac26b802e6656eed736dbfd0971fd9d87a7))
* name the layer and its version in the footer ([37690fb](https://github.com/kirchDev/duxt/commit/37690fb4cb0f53ccf4875b645c090de3cacb044e))
* offer the request in twelve clients, grouped by language ([7ae4c7b](https://github.com/kirchDev/duxt/commit/7ae4c7b3550edcd25674e4197de762b27a4f63d2))
* one version control, beside the search, in a header that holds still ([057a8ef](https://github.com/kirchDev/duxt/commit/057a8efa7254b5b44c44233aca95ed50a67f68d0))
* open the api overview with the document in figures ([e471801](https://github.com/kirchDev/duxt/commit/e4718012c070f3e7217725821a46a13e4c1169bc))
* **playground:** read two git sources with Content's own support ([1f9c4be](https://github.com/kirchDev/duxt/commit/1f9c4bededb0d2a86301cbcad05ec8f7437f4ca1))
* prefetch the framed document while the browser is idle ([d364026](https://github.com/kirchDev/duxt/commit/d3640264bf51434a60b8d0c27cde33c008871007))
* prefix the layer's shadcn components with Ui ([bd0bbc4](https://github.com/kirchDev/duxt/commit/bd0bbc4f74633553f88254743be453cf1ac1d305))
* publish a changelog feed ([faf246e](https://github.com/kirchDev/duxt/commit/faf246e3e124c5d4ee9adc29cd9f70e7d1abeeba))
* publish a source's non-Markdown artefacts as generated sections ([1442c3e](https://github.com/kirchDev/duxt/commit/1442c3e605537f05a9c72dccc6763a54713109f0)), closes [#9](https://github.com/kirchDev/duxt/issues/9)
* publish an OpenAPI document as generated reference pages ([78f77e5](https://github.com/kirchDev/duxt/commit/78f77e5fd371cb2016036c8b1bc6120c15598583)), closes [#3](https://github.com/kirchDev/duxt/issues/3)
* publish one artefact at several versions ([31f80ad](https://github.com/kirchDev/duxt/commit/31f80ad4568a5a0e8f3ec51943552f26286f0089))
* publish the demo api as a source of its own ([430779a](https://github.com/kirchDev/duxt/commit/430779a9fe34da6862b9436b13743ce35b47b865))
* publish the report as a command ([4002114](https://github.com/kirchDev/duxt/commit/4002114a260208d24850bcdaaeb0acbdc124884d))
* put Resources back in the navbar and fill the footer out ([57b0a1b](https://github.com/kirchDev/duxt/commit/57b0a1b06dfe34d068897724db0bedaaa1c7ffea))
* quieten the callouts down ([1ee6110](https://github.com/kirchDev/duxt/commit/1ee6110ad40b9bd213c9facebca54ef191c49c07))
* read a remote source's history instead of its shallow clone ([529a08f](https://github.com/kirchDev/duxt/commit/529a08fd8a4fed0b7c766afc500292df330c7bbf))
* read an OpenAPI document into one model both dialects share ([d2b4e14](https://github.com/kirchDev/duxt/commit/d2b4e1462890225bd5d298d25278a5884bbc26ef)), closes [#3](https://github.com/kirchDev/duxt/issues/3)
* rebuild the landing page around a live preview ([7f46f1d](https://github.com/kirchDev/duxt/commit/7f46f1dd7fc5b94ce71c7c17ad6d708356a5c40e))
* record which declaration produced a generated section's collection ([fb35b85](https://github.com/kirchDev/duxt/commit/fb35b8523ef6e1ae59aa0c26b1eaa46cef313344)), closes [#9](https://github.com/kirchDev/duxt/issues/9)
* redirect a page that moved ([49b3733](https://github.com/kirchDev/duxt/commit/49b3733c77d327f0cdb2cd34eae09186798f35a5))
* reduce the release history to four figures and a line per release ([987a351](https://github.com/kirchDev/duxt/commit/987a351072e09ba706bc11a964f56a9492f83009))
* reject a default locale the collections do not share ([dfa63b5](https://github.com/kirchDev/duxt/commit/dfa63b5de9411c2c316cab8b6df9e1b59a2c0b7b))
* remember a reader's choice in one place ([8dedb4d](https://github.com/kirchDev/duxt/commit/8dedb4d14eb1a4cd7ba94e6e8e230f4eff538398))
* remember and colour the request sample ([96bd0e1](https://github.com/kirchDev/duxt/commit/96bd0e12861f9eaf65b6422245540ffbd50b5ffb))
* remember which package manager the reader picked ([7f6933c](https://github.com/kirchDev/duxt/commit/7f6933cc4ef912fc50530fbd3664e32e1db73d17))
* render a changelog as a filterable timeline, or as the file it was written as ([5568071](https://github.com/kirchDev/duxt/commit/55680710947f6d60717e7709d8fd9361fc0c1f54)), closes [#6](https://github.com/kirchDev/duxt/issues/6)
* render the API reference in a layout and a client of its own ([e9d8525](https://github.com/kirchDev/duxt/commit/e9d85258c115562c3315229f425db93aec0c8ba3)), closes [#3](https://github.com/kirchDev/duxt/issues/3)
* render the devtools panels into the documentation ([6fdcbc2](https://github.com/kirchDev/duxt/commit/6fdcbc2ae35276663cc28930acef24cff4bf4f69))
* replace the hand-written prose with shadcn/typeset ([cc0b15a](https://github.com/kirchDev/duxt/commit/cc0b15a4ee8dbb3531eb08b7816059efbb6346a4))
* report a command a package manager cannot express ([29e35c5](https://github.com/kirchDev/duxt/commit/29e35c5fa4dbbb0b1b25fe50adb75e92d729c822))
* report what each language carries and what has stood still ([19cc17e](https://github.com/kirchDev/duxt/commit/19cc17e3e678a63d20840f9a558afae53b44be48))
* report what reading an artefact said about it ([3777332](https://github.com/kirchDev/duxt/commit/3777332eb17c6dff50b8a105168655625e81b338))
* report what the build would otherwise swallow ([f29c228](https://github.com/kirchDev/duxt/commit/f29c228f3dee8d11ed9d13293486629d071d4edb))
* run the development site on two repositories and two refs ([8924ad2](https://github.com/kirchDev/duxt/commit/8924ad294a1744433ebb41cf718680e25ab1f4d1))
* say when a page last changed and who wrote it ([66e105d](https://github.com/kirchDev/duxt/commit/66e105defad5d185e027fe41363c605fd6ed2831))
* search every source at once ([5499107](https://github.com/kirchDev/duxt/commit/54991073f096518f7ff0cc14e1bf56b354764cdc))
* search the documentation with ⌘K ([6c5dd3e](https://github.com/kirchDev/duxt/commit/6c5dd3e3ce4723a7e0b80c26867cf73f9f06ba87))
* serve a real MCP server instead of a JSON endpoint ([afde35f](https://github.com/kirchDev/duxt/commit/afde35f29bf289935ad405c6d0477fb0cfa1de94))
* serve llms.txt from the collection ([42300ef](https://github.com/kirchDev/duxt/commit/42300ef581714a39e809f150281b54c1d5eae76f))
* serve translated pages as collections of their own ([6a73f4b](https://github.com/kirchDev/duxt/commit/6a73f4bae4cbb30de6c58817b61cb9c1f4d724d9))
* set a release group as a label over a compact list ([0f3ee01](https://github.com/kirchDev/duxt/commit/0f3ee01f1a086932604b1c514c1584c0b828bdf2))
* set the request samples under a heading rather than in a second card ([255c979](https://github.com/kirchDev/duxt/commit/255c979a94e13b971a8d0be61bd29e94c14cf1e9))
* set up shadcn-vue, Tailwind and the base theme ([0020313](https://github.com/kirchDev/duxt/commit/0020313cfa257ee5c9a89acb099afe0dc30bbc54))
* ship callout and steps components for Markdown ([319267d](https://github.com/kirchDev/duxt/commit/319267d0932363fe83a03cffa86241cfea98cd2e))
* show a component's source beside the component ([7d74227](https://github.com/kirchDev/duxt/commit/7d7422746baebc83ebb7164ad427d0ae2d96cca0))
* show a feature as a band with the thing itself running in it ([01a9091](https://github.com/kirchDev/duxt/commit/01a90913394835ce93b44a0a6c6f15096b5d5641))
* show the resolved sources in a devtools tab ([86c138d](https://github.com/kirchDev/duxt/commit/86c138db500cfdd61b0d239d0d562854b27d008c))
* show the samples an api description writes for itself ([7c36e7d](https://github.com/kirchDev/duxt/commit/7c36e7d3172d58d49e2fb68755b5611822082da8))
* show the section row of the area the reader is in ([cec70c2](https://github.com/kirchDev/duxt/commit/cec70c2633acec5c399b1dfe6dcb514f7fd9e90d))
* show the shape of a page while the preview frame boots ([dab2fa2](https://github.com/kirchDev/duxt/commit/dab2fa27e4eca23af47cf5d9ba7824821722f513))
* speak the reader's language, and configure duxt in one file ([67e69a3](https://github.com/kirchDev/duxt/commit/67e69a38fce213b0d640eaf186e1be448a53321f))
* split the landing page from the docs view ([fe77698](https://github.com/kirchDev/duxt/commit/fe77698578bc541ccf327b727838bdfd27d3c24c))
* suggest the nearest page on a 404 ([d0149ff](https://github.com/kirchDev/duxt/commit/d0149ffe57845f90d00080bd1d451b2ef788497a))
* switch syntax highlighting on ([4a7a1f4](https://github.com/kirchDev/duxt/commit/4a7a1f46cdf55162c24fea5d36db2951eb6697cf))
* take the SEO stack from the Nuxt SEO bundle ([c99e4e7](https://github.com/kirchDev/duxt/commit/c99e4e7e7504d30cc60155112df9636f73e2bc79))
* tell the reader which version of the documentation they are in ([a435c8a](https://github.com/kirchDev/duxt/commit/a435c8a5c82afa772ba414cd867d2b1226dc3a9b))
* tint a badge instead of filling it ([3dae4c9](https://github.com/kirchDev/duxt/commit/3dae4c903dad4491e9f85f81f350d85a23042c36))
* translate a written command into every manager's own spelling ([ad257b9](https://github.com/kirchDev/duxt/commit/ad257b9f6503047bf76147b428a04b18b9984656))
* wire the theme to the generated collections ([0991753](https://github.com/kirchDev/duxt/commit/099175319f49eba0fc9219952d4f192150564dc2))


### Bug Fixes

* answer with null where there is nothing to highlight ([573e2e7](https://github.com/kirchDev/duxt/commit/573e2e7d06c2f2cfbd47a8250e727e4e14ed835a))
* bring the pointer cursor back ([3fd6a3b](https://github.com/kirchDev/duxt/commit/3fd6a3b8dbf9a233e76a569f4d41d1e8e7f73f57))
* carry the sections into the mobile navigation ([434a670](https://github.com/kirchDev/duxt/commit/434a670ab667c59c82a6ecd5ba5e6ac9475f2cfe))
* centre a method chip's glyphs in the chip ([597d68f](https://github.com/kirchDev/duxt/commit/597d68fbf87370637e740e1409481c3d5fd2ae28))
* centre the footer's powered-by line ([690f7ee](https://github.com/kirchDev/duxt/commit/690f7ee84cadcfe7be419ce5dfedd9aca6ae944d))
* check the origin before a framed panel takes a theme from a message ([9d7328c](https://github.com/kirchDev/duxt/commit/9d7328cbb35f4c701d8fd924a1b053047c5b7cd7))
* close the two paths CodeQL found into git and the regex engine ([1e08d48](https://github.com/kirchDev/duxt/commit/1e08d48a55aef223dc8d0e2f356c9072064f11fd))
* colour the code this site builds at runtime ([552c9a9](https://github.com/kirchDev/duxt/commit/552c9a911e5488cfae5a73577db7dce10adebc4f))
* draw the section row only where one of its sections is current ([3b3079f](https://github.com/kirchDev/duxt/commit/3b3079f26964869854a1749ceddd25eb2a8befb9))
* drop a link to a heading anchor that does not exist ([b0edb32](https://github.com/kirchDev/duxt/commit/b0edb32502cbecd96714707030a91c82e8dc3134))
* drop allow-same-origin from the devtools preview frame ([69ebd86](https://github.com/kirchDev/duxt/commit/69ebd86c5b1490ed63602bc2d16558e4ccb61590))
* drop the changelog's own title, not every heading beside it ([e9e6e71](https://github.com/kirchDev/duxt/commit/e9e6e71315f784a978f8f0644abac1b6027a20e4)), closes [#6](https://github.com/kirchDev/duxt/issues/6)
* drop the product name from the devtools preview label ([8ac6c11](https://github.com/kirchDev/duxt/commit/8ac6c1142852ccdeda610515ec49ab069b4270a2))
* drop the second icon library out of the generated components ([6a6dc19](https://github.com/kirchDev/duxt/commit/6a6dc192614dbb14fd34b83cedeb2e57047c3b11))
* drop the unreachable heading-anchor label ([3d79f34](https://github.com/kirchDev/duxt/commit/3d79f34d9282195cc405e68c10468021851e5d70))
* emit a devtools tag class without a trailing space ([d637ffe](https://github.com/kirchDev/duxt/commit/d637ffee06d86b49bc8afdb89018c98173cd01d6))
* find the section a page sits in in either navbar row ([d3ad22d](https://github.com/kirchDev/duxt/commit/d3ad22db778a2f15679d56768bf919976805703a))
* follow the development site's own URLs after the source went ([6cf4598](https://github.com/kirchDev/duxt/commit/6cf45980723c645873d58cacfb5b4b6fde865dd1))
* give a body a direction, so read-only and write-only mean something ([62c9a30](https://github.com/kirchDev/duxt/commit/62c9a30bd90ac9ccb4e8fe5d80664890f1197db8))
* give a generated section one navbar entry, for the version being read ([9827f4b](https://github.com/kirchDev/duxt/commit/9827f4b0677b5f19329eed468365aa4b3860eaf5)), closes [#9](https://github.com/kirchDev/duxt/issues/9)
* give a heading that is itself a link an anchor of its own ([7ecc808](https://github.com/kirchDev/duxt/commit/7ecc8082d034a0fae64f834afae7b4543def282d))
* give a language tab the mark of its language ([5ffe1cf](https://github.com/kirchDev/duxt/commit/5ffe1cf684708ca3423830c5bf016f19aaea4f51))
* give a page outside every section one branch, not the whole tree ([f9b3c3c](https://github.com/kirchDev/duxt/commit/f9b3c3c3f2287f5664e84ac6d7c9e5d42ef0227f))
* give a preview one surface for both tabs ([801df30](https://github.com/kirchDev/duxt/commit/801df3044cea410dfad3754e765f30a065011944))
* give dropdown entries a hover state ([c2aef15](https://github.com/kirchDev/duxt/commit/c2aef158f56302edab0169d1442336480b6cb927))
* give every declared section its own navbar entry, on every version ([c584bfd](https://github.com/kirchDev/duxt/commit/c584bfdb3ee6ea5cee4cdf44291a1db76a8ebd5f)), closes [#9](https://github.com/kirchDev/duxt/issues/9)
* give every landmark a name and the keyboard a way in ([3a0602c](https://github.com/kirchDev/duxt/commit/3a0602ce9d214c9e65abc1b0651e75a692f75a3e))
* give the brand icons a colour per theme ([aad4649](https://github.com/kirchDev/duxt/commit/aad4649921a9a5c10e7ae5eacf34acf07e4a70e3))
* give the d1 binding the database it names ([7434ce0](https://github.com/kirchDev/duxt/commit/7434ce0a7db546c048749e1a52f396d74db15214))
* give the devtools panel the walk signature it now takes ([18d8d39](https://github.com/kirchDev/duxt/commit/18d8d39208d2ee812308c165dc9f7056bafcf4cf))
* give the docs tree one navigation landmark, not three ([c1ea266](https://github.com/kirchDev/duxt/commit/c1ea2667260a721281bca82ea3481a0b0710baab))
* give the menu and command items a pointer to click with ([809f37e](https://github.com/kirchDev/duxt/commit/809f37ef09663f657ab2dae65f6b31fee885c0fe))
* give the navbar's docs entry a destination ([886e4f7](https://github.com/kirchDev/duxt/commit/886e4f7d7d41f2c060329b92ac0b81804a38982c))
* give the sheet's close button something to press ([3df5b19](https://github.com/kirchDev/duxt/commit/3df5b19c35bc92c947cd8cf059ffd2b0d3425892))
* give the toasts their stylesheet ([51a50e1](https://github.com/kirchDev/duxt/commit/51a50e1ed090141974d5ef51d0d69372fa1cf07e))
* grow the try-it cards downwards rather than from their middle ([18fcc33](https://github.com/kirchDev/duxt/commit/18fcc33ffcaa31f4086a3f128b32a5c25176f7bc))
* hold the footer at the bottom of the viewport, dvh not vh ([617a56b](https://github.com/kirchDev/duxt/commit/617a56b0d0b272f603c0b6350d48b43161e4d87e))
* keep a long external-docs description from filling the overview row ([bf3ea5f](https://github.com/kirchDev/duxt/commit/bf3ea5fd33a78e68601f9689ed699966bd777686))
* keep a preview's source on the code surface ([510c0ef](https://github.com/kirchDev/duxt/commit/510c0ef7b1f37e43c133a188d1bbe959a061fe08))
* keep a reference out of the documentation's version switcher ([90b64d4](https://github.com/kirchDev/duxt/commit/90b64d48b4d71d6087a42a73b6193d32b7cc6e15))
* keep dots in version URLs, and stop showing two version systems ([b8395c6](https://github.com/kirchDev/duxt/commit/b8395c6fb381c4f3baa2003e5152d1123ac46d0f))
* keep Node APIs out of the browser, and find a prefixed section ([c69dd78](https://github.com/kirchDev/duxt/commit/c69dd78bfa9f8f5b0d4e1a0ceeabeec531cf95ac))
* keep password managers out of the try-it client ([d48929a](https://github.com/kirchDev/duxt/commit/d48929a93314cb39205cf22e404af8f7ca05e82f))
* keep prev/next inside its section and open the group the route lands in ([2c38508](https://github.com/kirchDev/duxt/commit/2c38508a6afe355c68b9e9718fd999a9a3c72c91))
* keep reka-ui to one copy so SSR survives a production build ([0c9902d](https://github.com/kirchDev/duxt/commit/0c9902d5df4716c2adbd652f1cd002b235048e0a))
* keep the answer panel in the tree while a request is sent ([3dd8088](https://github.com/kirchDev/duxt/commit/3dd8088015fba38d81f6f4eb7b9b7e56ac70041f))
* keep the approximate search across every source ([36069c3](https://github.com/kirchDev/duxt/commit/36069c364608ea274b9dc229a22885016304386b))
* keep the devtools fixtures out of a consumer's index ([b72af9d](https://github.com/kirchDev/duxt/commit/b72af9d713148bd7961490aecc1ef4c1dc36d94e))
* keep the reference layout a column, but a wider one ([fe089c2](https://github.com/kirchDev/duxt/commit/fe089c2f10b23fd50ee88498876df24835a94a98))
* keep the section row still and opaque while the page scrolls ([e0dde2e](https://github.com/kirchDev/duxt/commit/e0dde2e8e45870137f21be8f2722577c11a7bc22))
* keep the sidebar on the source the route is in ([b58c4b0](https://github.com/kirchDev/duxt/commit/b58c4b0926226cb5eedad97bd1276280aa87a391))
* keep the sticky try-it panel clear of the header ([34e6f72](https://github.com/kirchDev/duxt/commit/34e6f725c0ebfd11cd8a10f713ba4ad3f4503ae2))
* keep the table of contents on the heading being read ([752a45e](https://github.com/kirchDev/duxt/commit/752a45eeb3979e654861dfcd0271227e845556aa))
* lay the callout out explicitly and colour the manager tabs ([c757cd0](https://github.com/kirchDev/duxt/commit/c757cd0039187ce536d6ee91737bf993c36edcb5))
* leave a generated page's heading to the shell that draws it ([67f0782](https://github.com/kirchDev/duxt/commit/67f0782140f367c0146428e809978c110c48b6ec))
* let a per-version section say which version is the default ([4ce4dbc](https://github.com/kirchDev/duxt/commit/4ce4dbc3664a1f636e32b2b88f30ab172d7740c9))
* let a tab strip hold tabs and nothing else ([96ad7ca](https://github.com/kirchDev/duxt/commit/96ad7ca54a9d200b825c06e67bf28eb98ef05f98))
* let frontmatter icons reach the sidebar ([fea1be7](https://github.com/kirchDev/duxt/commit/fea1be745e2171151d78e6dbd1bdd50632fb7cc8))
* let only a URL reach git ls-remote ([f4f3de2](https://github.com/kirchDev/duxt/commit/f4f3de25acb63bf5be87cfd5dc904bce844823fc))
* let the highlighted code actually reach the page ([308b4f3](https://github.com/kirchDev/duxt/commit/308b4f36756ea839ce4d9b095546fa694f8f9a9e))
* let the try-it panel scroll itself ([60e0ba7](https://github.com/kirchDev/duxt/commit/60e0ba705ae37f9025593f4a31e6fda194bc3b2f))
* let wide blocks scroll instead of the page ([d149d70](https://github.com/kirchDev/duxt/commit/d149d70cc50eda225d6aa9819349b75cbe6b203e))
* link a tagged version to its source, not to an edit form ([d59a192](https://github.com/kirchDev/duxt/commit/d59a192cdd0f9d4eb517c52c88b30c951c98a738))
* look for docs at the repository root, not the site root ([6f4309f](https://github.com/kirchDev/duxt/commit/6f4309f611dce9b803ef947111b1ab18b295422c))
* make a documentation heading its own anchor link ([d1531a1](https://github.com/kirchDev/duxt/commit/d1531a16cbd4c74d1fce3c4093469aaf2996a223))
* make a search result one line, and lose the second close button ([e4eb96d](https://github.com/kirchDev/duxt/commit/e4eb96d71dad1eb0be75496627ea8e0f0f27e12c))
* make the brand tokens outrank the layer's on specificity ([c5846e7](https://github.com/kirchDev/duxt/commit/c5846e7d68718ae848d2ad53bb729a90bb1451c5))
* make the section tabs and manager tabs behave like tabs ([901c218](https://github.com/kirchDev/duxt/commit/901c218ad1ece5609d22131aa0f8fa076642cf82))
* mark the docs entry active on every section ([94a3407](https://github.com/kirchDev/duxt/commit/94a34074de063d489faaea260ae2378f15802c77))
* match the longest version prefix, not the first ([72e2578](https://github.com/kirchDev/duxt/commit/72e2578351e527eee5251a3e5048d2d98d10c01b))
* name a sidebar folder after its index page, not its directory ([cff48f0](https://github.com/kirchDev/duxt/commit/cff48f0466435a8860aa3c7ebd5f984be13b30e0))
* name an option the changelog type does not read ([b8554ab](https://github.com/kirchDev/duxt/commit/b8554ab987b131e915b44531efcf31bf76421489)), closes [#6](https://github.com/kirchDev/duxt/issues/6)
* name the devtools panel without describing the tab ([f915dc0](https://github.com/kirchDev/duxt/commit/f915dc00684672cfb0f6538d9665920932e12d0d))
* name the mcp server from the site's own title ([6160133](https://github.com/kirchDev/duxt/commit/6160133727d48a629b55410cef3ac541cbbc3efc))
* open content's cache database in wal mode ([9f45be6](https://github.com/kirchDev/duxt/commit/9f45be6f9686d8c9a31b8b06f705d31488c36a01))
* pass a named slot always and put the condition inside it ([9380ec9](https://github.com/kirchDev/duxt/commit/9380ec92bec1c88b4c1a7f05a96112c2cd1a896f))
* **playground:** drop the SQLite driver for Node's built-in one ([b603667](https://github.com/kirchDev/duxt/commit/b60366744557b4e82fd1ef83d81972a6a155315f))
* print the landing preview's address as the address bar does ([fd31099](https://github.com/kirchDev/duxt/commit/fd3109905521a2f8379978c31c71925ebd811c47))
* put the palette in a cascade layer so an override cannot lose a race ([48dc902](https://github.com/kirchDev/duxt/commit/48dc9025e56cb936087c89c927cc17dd283f2360))
* put the steps component's markers back on their rail ([270094d](https://github.com/kirchDev/duxt/commit/270094dff6904845920a55a6dee8915fcdbf8e72))
* quote the frontmatter values that carry a colon ([6896470](https://github.com/kirchDev/duxt/commit/6896470df3ea744c75d857703490983830f6fbd5))
* raise three palette pairs to AA ([5c94b5d](https://github.com/kirchDev/duxt/commit/5c94b5def6e44d08aaffabe20f1e15a1444cf583))
* read a percent-encoded anchor as the heading it names ([044cd10](https://github.com/kirchDev/duxt/commit/044cd1033a46a8e0a9f8bcd2807a116268e3467e))
* read a repository's history once instead of once per page ([3e42214](https://github.com/kirchDev/duxt/commit/3e42214047d98cf203e5938f444f04e687cab6bd))
* read a translated partial instead of the original ([4004037](https://github.com/kirchDev/duxt/commit/4004037731fb246fea85410d3a4a11e6e9fe5049))
* rebuild search on Content's own ranked index ([4e9acfc](https://github.com/kirchDev/duxt/commit/4e9acfc042a754d01b2fd0f2784d6e86705e825a))
* reject a browser fallback locale the site does not serve ([aad9986](https://github.com/kirchDev/duxt/commit/aad9986a7a73f4df7417c25ffbaf98775ec6642e))
* render icons as svg and rebuild the package-manager block ([b9674c7](https://github.com/kirchDev/duxt/commit/b9674c72f088dc0616c81c33e22ecfae746aef26))
* resolve a link and its anchor in the linking page's own language ([e0f72df](https://github.com/kirchDev/duxt/commit/e0f72df8e203809ec47dbf96885cba2c5bc57b24))
* resolve a text key that carries a structure ([f50087b](https://github.com/kirchDev/duxt/commit/f50087bbd93b5298578489002687330dc52d2360))
* say a cookie cannot be set from a page instead of dropping it silently ([ebcd315](https://github.com/kirchDev/duxt/commit/ebcd315b98e78917e95815becd518461c5b07469)), closes [#3](https://github.com/kirchDev/duxt/issues/3)
* set a generated section's layout through the untyped signature ([e6c33c5](https://github.com/kirchDev/duxt/commit/e6c33c523d46c03cb6d89c071d532635b74b48ac)), closes [#3](https://github.com/kirchDev/duxt/issues/3)
* settle the package manager before the first frame ([1139664](https://github.com/kirchDev/duxt/commit/1139664376d9261716e1921124bf67b5fa4bf91c))
* settle the package manager on the server, not after hydration ([6789b2c](https://github.com/kirchDev/duxt/commit/6789b2c397f5062fabd1c472ff82317016c26234))
* share one navigation query instead of five colliding ones ([a2b302b](https://github.com/kirchDev/duxt/commit/a2b302b775bb68f8a29e3c872a2b2b09f6076cb9))
* ship the devtools panel previews from the layer ([849e3b2](https://github.com/kirchDev/duxt/commit/849e3b20bfca3b0e10c446d07d9c1cb4803e399a))
* show generated page descriptions without repeating the lead ([68542bf](https://github.com/kirchDev/duxt/commit/68542bf3af2f22d155984f8752e34c196ee87d9b))
* show the breadcrumb on a section root too ([48035c2](https://github.com/kirchDev/duxt/commit/48035c268d97788185b0d77b97ffc133368238e8))
* start the landing preview loading before it is in view ([4adec96](https://github.com/kirchDev/duxt/commit/4adec963377abd6d5b5dda5b2f00b2d40629ba01))
* state the site's own origin so a rendered page is not canonical to localhost ([dda0b57](https://github.com/kirchDev/duxt/commit/dda0b5717753ea4159a7660c93c2cfc88cadc405))
* stop a consumer's config lists being appended to the layer's ([4777575](https://github.com/kirchDev/duxt/commit/4777575f05749effca1b99c84945d55fc1acfeca))
* stop creating the content database before Content does ([bbd4ad2](https://github.com/kirchDev/duxt/commit/bbd4ad2a739c103c22ab114eb403d821ced57e2d))
* stop oxfmt from rewriting MDC blocks in docs/ ([ea361d7](https://github.com/kirchDev/duxt/commit/ea361d7fe0b0f8cb838eaf0950333ca1f40a0c27))
* stop registering the layer's server routes twice ([19cfd80](https://github.com/kirchDev/duxt/commit/19cfd80a39ec60a3865a93d91956abccb868324a))
* stop shipping duxt's own content as layer defaults ([c40677b](https://github.com/kirchDev/duxt/commit/c40677b670ce84a6730a3ac559ae63158ca33a46))
* stop shipping duxt's own docs structure as a layer default ([74fb76a](https://github.com/kirchDev/duxt/commit/74fb76a49fb62365f6a8f443f49852b6b81a191e))
* stop the active sidebar entry reflowing onto a second line ([86b653e](https://github.com/kirchDev/duxt/commit/86b653e452148d09800b5e6ac6133b09029f8c8e))
* stop the body editor demanding a field the server assigns ([43bbfe6](https://github.com/kirchDev/duxt/commit/43bbfe6662281b2b83f3df4112858561cea4a11c))
* stop the breadcrumb listing a section twice ([25ce246](https://github.com/kirchDev/duxt/commit/25ce246fbd823a5755e1b5ddefeb0ab0c768dc0a))
* stop the footer repeating the navbar's icon links ([c6c8969](https://github.com/kirchDev/duxt/commit/c6c8969ba84e85e2b9d09c389e5c5b7f1c0dcbc7))
* stop the layer shipping kirchDev's own links to every consumer ([adb509d](https://github.com/kirchDev/duxt/commit/adb509d363be61cb5403d691a4785f2656bc5643))
* stop the navbar default forcing consumers to rewrite it ([112a112](https://github.com/kirchDev/duxt/commit/112a112a2ff8c0766592be36cf07ccf9f3521894))
* stop the prose rules bleeding into the file tree and callouts ([b3abf57](https://github.com/kirchDev/duxt/commit/b3abf57e4f1ba393108186db12d6bebc5fe3b07b))
* stop the prose rules outranking the components inside them ([7b1b1d7](https://github.com/kirchDev/duxt/commit/7b1b1d78ef6b5369d40cf0396f573cba322dfb00))
* stop the reference shell hanging over the site's own edge ([831747b](https://github.com/kirchDev/duxt/commit/831747bca4ff045e193d15d45773f0d6b7624e5b))
* stop the version and locale menus filling the window ([96728ee](https://github.com/kirchDev/duxt/commit/96728ee05b00079ea0c4c9337323bb095f860190))
* take the value away from the rule painting behind code tokens ([682a4f4](https://github.com/kirchDev/duxt/commit/682a4f4bf796b8b579da35efba91e9f56fa28c2d))
* tell an untranslated page from a language just switched ([bf599de](https://github.com/kirchDev/duxt/commit/bf599dea937e57097af28b16a9d6ed94bf3467b1))
* tell the browser which theme the page is in ([4bffd68](https://github.com/kirchDev/duxt/commit/4bffd686e8cd154c25dc6c0a0ba7d9bc301ffc6c))
* tell two languages apart when picking a collection ([1f36b85](https://github.com/kirchDev/duxt/commit/1f36b858eac8f82e5fbd24abe564d11d1fa1f783))
* tell two parameters that share a name in different places apart ([10c3ef1](https://github.com/kirchDev/duxt/commit/10c3ef13d1a25e89e6e55de00d0ab4fb803e258a)), closes [#3](https://github.com/kirchDev/duxt/issues/3)
* translate the copy confirmation ([9484460](https://github.com/kirchDev/duxt/commit/94844600e53158ce3dd2d5988faa34cedc170646))
* unwrap the extra level a version prefix adds to the tree ([8137bb0](https://github.com/kirchDev/duxt/commit/8137bb056a2cae0183585902ad6529a5ecd73d97))
* wait for content's parse cache instead of failing beside it ([7f72afd](https://github.com/kirchDev/duxt/commit/7f72afd6ed1c51beb618fd0f17f5236f24901e06))
* write the report's group separator as an escape, not a raw NUL ([608ceef](https://github.com/kirchDev/duxt/commit/608ceef7e2f95c2deaec9cc4dbea9892558e7316))


### Miscellaneous Chores

* release 0.1.0 ([27ae555](https://github.com/kirchDev/duxt/commit/27ae555b635d0b6135d777fb941034d51025da6f))
