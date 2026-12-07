/**
 * `@kirchdev/duxt-tfplugindocs`: Terraform and OpenTofu provider docs, as the
 * `tfplugindocs` source flavor. Extend it after the core:
 * `extends: ['@kirchdev/duxt', '@kirchdev/duxt-tfplugindocs']`, then set
 * `flavor: 'tfplugindocs'` on the source holding the generated `docs/`.
 *
 * Build-only: everything it adds is in `duxt.build.ts`.
 */
export default defineNuxtConfig({});
