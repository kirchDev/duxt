// Objects only: Nuxt merges app.config across layers with defu, which
// concatenates arrays, so a list default here could never be replaced.
export default defineAppConfig({
  duxt: { openapi: { exampleDepth: 6, schemaDepth: 8 } }
});
