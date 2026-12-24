import { createError, defineEventHandler, getRouterParam } from 'h3';
import { useStorage } from 'nitropack/runtime';

/**
 * One of the layer's card fonts, for the prerenderer.
 *
 * Only `build/og-image/card-fonts.ts` registers it, and only there: a deployed
 * site serves these files as public assets.
 */
export default defineEventHandler(async (event) => {
  const file = getRouterParam(event, 'file') ?? '';
  const font = await useStorage('assets:duxt-card-fonts').getItemRaw(file);
  if (!font) throw createError({ statusCode: 404 });
  return font;
});
