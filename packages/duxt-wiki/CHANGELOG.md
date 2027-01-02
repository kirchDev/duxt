# Changelog

# 0.34.0 (2027-01-02)

## Features

- **theme:** add a shareable theme editor with live site previews ([a3ea28f](https://github.com/kirchdev/duxt/commit/a3ea28f4a81986675e23c28cc0340c064ed8b4be))

# 0.33.0 (2027-01-01)

## Bug fixes

- **deploy:** parse only pages that changed, and each text once ([543fdc6](https://github.com/kirchdev/duxt/commit/543fdc6b40994a24715cf1af1d5f59ac0d972585))

## Performance

- **prerender:** do the work before the first page of a split build once ([6b09ebb](https://github.com/kirchdev/duxt/commit/6b09ebb07a6f799a6df9c13e661538455c593d59))

# 0.31.0 (2026-12-29)

## Bug fixes

- **deps:** update dependencies and load bundles from Content 3.17.1 ([2ce7df4](https://github.com/kirchdev/duxt/commit/2ce7df46b2489a3f31659805dfc90abd1bb5662e))

# 0.30.0 (2026-12-29)

## Features

- keep the outline column on pages without an outline ([09b47d9](https://github.com/kirchdev/duxt/commit/09b47d9145c244bf959d6a6b426ae9506c625231))

# 0.29.0 (2026-12-24)

## Features

- add 24 interface languages and 9 regional variants ([65b3f1d](https://github.com/kirchdev/duxt/commit/65b3f1dc8940de2d4af8615695fa4c5c133f010b))

## Bug fixes

- **sidebar:** drop the empty version row without a version choice ([4d4bcb8](https://github.com/kirchdev/duxt/commit/4d4bcb8cf0adab3b202d8f0527173f45f90ee221))

# 0.27.1 (2026-12-20)

## Bug fixes

- **wiki:** move desktop search into the sidebar ([c37c65a](https://github.com/kirchdev/duxt/commit/c37c65ab69991e1a1bc0cfe819a9ff1c5d667112))
- **demo:** align sidebars across sections ([672b913](https://github.com/kirchdev/duxt/commit/672b9136190c0c3159d8d55154a5b78efb44ec10))

# 0.27.0 (2026-12-20)

## Breaking changes

- **wiki:** adopt the docs reading layout ([865446f](https://github.com/kirchdev/duxt/commit/865446f2ef8670ed4fd155156494090d33f99e48))

## [v0.21.0](https://github.com/kirchDev/duxt/compare/duxt-wiki@v0.15.0...duxt-wiki@v0.21.0) (2026-12-12)

### Bug Fixes

- **config:** make resolved config types deeply readonly ([3cc617b](https://github.com/kirchDev/duxt/commit/3cc617b6b283221e32e603346ff39a918e8804ed))

## [v0.15.0](https://github.com/kirchDev/duxt/compare/duxt-wiki@v0.14.2...duxt-wiki@v0.15.0) (2026-12-07)

### Breaking Changes

- move OpenAPI, Bruno and Terraform/OpenTofu into adapter packages (#210) ([24e8ca0](https://github.com/kirchDev/duxt/commit/24e8ca09256fb0477b2764744a36af0166f60d09))

### Features

- **sidebar:** version at the foot, child lines and smoother groups (#242) ([86cb51a](https://github.com/kirchDev/duxt/commit/86cb51aa57a2ed1fe6cceed8545a3c3153315c16))
- **docs:** sidebar-first structure without folder index pages (#231) ([1294a4a](https://github.com/kirchDev/duxt/commit/1294a4a9ca8fab7658522c3218f4db49cfabd317))
- **theme:** container width token with a wide layout (#209) ([433d850](https://github.com/kirchDev/duxt/commit/433d85088455833be400a86c4baed418fdfa8452))

### Bug Fixes

- **sidebar:** hover on the line, inset version foot, sections fold as an accordion (#243) ([4353538](https://github.com/kirchDev/duxt/commit/4353538ada990df2884c91f5dea8b830e4e62a29))
- **deps:** bump the npm-minor-patch group across 1 directory with 32 updates (#236) ([9c7d602](https://github.com/kirchDev/duxt/commit/9c7d6020c2591932bc258dbe76349863d9ad2236))
- spell out page template props so consumer builds resolve them (#204) ([99c7aee](https://github.com/kirchDev/duxt/commit/99c7aee9df4a5b79a496ce63c7737a7e71597186))

## [v0.14.2](https://github.com/kirchDev/duxt/compare/duxt-wiki@v0.14.1...duxt-wiki@v0.14.2) (2026-11-25)

### Bug Fixes

- **deps:** update dependencies within their minor ranges ([765ac08](https://github.com/kirchDev/duxt/commit/765ac08ec615756f73b3a8ae08aa4d81bae97e3c))

## [v0.14.1](https://github.com/kirchDev/duxt/compare/duxt-wiki@v0.13.1...duxt-wiki@v0.14.1) (2026-11-13)

### Bug Fixes

- **wiki:** require @kirchdev/duxt 0.13.0 or newer as a peer ([df000ed](https://github.com/kirchDev/duxt/commit/df000edb368a83b0f928c6f45a4e456de5be3727))
- **deps:** update dependencies within their minor ranges ([f5ef54e](https://github.com/kirchDev/duxt/commit/f5ef54ed8a2f0d7a42a85b827512f58eb5786291))

### Performance

- **wiki:** look link targets up instead of filtering every page ([3cfbbda](https://github.com/kirchDev/duxt/commit/3cfbbda085f5214205a3444a30aa617ccf6c3599))

## [v0.13.1](https://github.com/kirchDev/duxt/compare/duxt-wiki@v0.13.0...duxt-wiki@v0.13.1) (2026-11-09)

### Bug Fixes

- **wiki:** prerender only the wanted pages a wiki needs ([03f0b00](https://github.com/kirchDev/duxt/commit/03f0b008e2f5e05623a672ae802c99bbf24c1b3c))

## v0.13.0 (2026-11-08)

### Features

- **wiki:** name the forge on the create page action ([ee97420](https://github.com/kirchDev/duxt/commit/ee97420392afcb360cc550ec3513b7864f716929))
- **wiki:** render wanted pages in the wiki layout ([3761340](https://github.com/kirchDev/duxt/commit/3761340d543f43807b4f463c854d7460969e6d58))
- **wiki:** widen articles and restyle navboxes and backlinks ([a9ea91a](https://github.com/kirchDev/duxt/commit/a9ea91a5dc5130182ecfc49cf2e4053078b9351b))
- **wiki:** add structured infoboxes and scoped queries ([58a2e0a](https://github.com/kirchDev/duxt/commit/58a2e0aee4b51ff6f81b7e89065e0bfe91d324e4))
- **wiki:** resolve links and expose wanted pages ([17df4c9](https://github.com/kirchDev/duxt/commit/17df4c94ae136d5437d40144c50a7ff12e2cb9a3))
- **wiki:** add wiki layouts and dynamic categories ([76fc487](https://github.com/kirchDev/duxt/commit/76fc487b02bc34ed6f8961d0e7821777c971fbf5))
- **wiki:** persist and query shared page metadata ([b1aad20](https://github.com/kirchDev/duxt/commit/b1aad20fd645cfaf42afa64c9a2b61ef150f5420))

### Bug Fixes

- **wiki:** keep wanted pages from prerendering the navigation ([467f35e](https://github.com/kirchDev/duxt/commit/467f35e350bd58f1566e8387ac420ea4d4ba3647))
- **wiki:** size infobox images and keep boxes beside the float ([f6ac7a1](https://github.com/kirchDev/duxt/commit/f6ac7a1bcc6760eb70f74130b4c16c9f28571ef1))
- **wiki:** keep page types out of core page reads ([44facbe](https://github.com/kirchDev/duxt/commit/44facbe6bc95ca320dcce7ffde5a62efbe782317))
- **wiki:** parse wikilinks with native occurrence identity ([7770649](https://github.com/kirchDev/duxt/commit/77706499afaeccb9ab7dcdec565857c0e2e9e9ec))
- **content:** corroborate non-component manifest fragments ([71a79c4](https://github.com/kirchDev/duxt/commit/71a79c4990a76b40314359df61115ed4918ba256))
- **wiki:** preserve explicit links into generated sources ([111258e](https://github.com/kirchDev/duxt/commit/111258ecd4c30a2415dd69df10ccf706ec48b8da))
- **wiki:** match category identities symmetrically ([422b1d9](https://github.com/kirchDev/duxt/commit/422b1d9e9106ed3c1ba88d958c49244be39d9b03))
- **wiki:** resolve links against visible locale pages ([0217d00](https://github.com/kirchDev/duxt/commit/0217d00f719cd602466b00aad6a599398505d3d5))
- **wiki:** scan authored wikilinks in linear time ([cb85da8](https://github.com/kirchDev/duxt/commit/cb85da8f78a5dfea034ecdb07e4f029100af8d11))
