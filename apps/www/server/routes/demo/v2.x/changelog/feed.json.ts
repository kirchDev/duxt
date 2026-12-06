/**
 * A live handler under a RETIRED prefix (review of #220, round 2).
 *
 * The demo's changelog used to be published per version, so
 * `/demo/v2.x/changelog/…` now answers with a 301 to the one unversioned
 * changelog. A route a site still serves there is not part of that history and
 * must keep answering — `check:interactive` asks for this one beside the
 * redirects around it. It exists for that check and serves nothing else.
 */
import { defineEventHandler } from 'h3';

export default defineEventHandler(() => ({
  fixture: 'live handler under a retired changelog prefix'
}));
