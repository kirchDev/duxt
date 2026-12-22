import { defineContentConfig, defineCollection, z } from '@nuxt/content';
export default defineContentConfig({
  collections: {
    link_chunks: defineCollection({
      type: 'data',
      source: {
        cwd: '/tmp/claude-0/s/125945443891/scratchpad/g2/duxt/packages/duxt-wiki/.wiki-chunk-test-ROa2Vw',
        include: 'link-chunks.json'
      },
      schema: z.object({
        links: z.array(
          z.object({ target: z.string(), kind: z.literal('wiki') })
        )
      })
    })
  }
});
