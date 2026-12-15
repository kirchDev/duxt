import { defineEventHandler, sendRedirect } from 'h3';
import { legacyDemoRedirect } from '../utils/legacy-demo';

export default defineEventHandler((event) => {
  const redirect = legacyDemoRedirect(event.path);
  if (redirect) return sendRedirect(event, redirect.location, redirect.status);
});
