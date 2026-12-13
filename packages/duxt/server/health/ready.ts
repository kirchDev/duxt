import { queryCollection } from '@nuxt/content/nitro';
import { sourceForPath } from '../../app/utils/version-paths';
import { runHealthChecks } from './checks';
import { healthResponse, setHealthHeaders } from './response';

export default defineEventHandler(async (event) => {
  setHealthHeaders(event);
  const { status, checks } = await runHealthChecks(event, async (event) => {
    const { duxt } = useAppConfig() as { duxt?: Partial<DuxtConfig> };
    const sources = (duxt?.resolvedSources ?? []).filter(
      (source) => source.isDefaultLocale
    );
    const docs = sources.filter((source) => !source.generated);
    const primary =
      sourceForPath('/', docs) ??
      docs.find((source) => source.isDefault) ??
      docs[0];
    const collections = new Set([
      primary?.collection ?? 'docs',
      ...sources
        .filter((source) => source.version)
        .map((source) => source.collection)
    ]);

    // Content may still be restoring a collection when readiness times out.
    const reads = Promise.allSettled(
      [...collections].map(async (collection) =>
        queryCollection(
          event,
          collection as Parameters<typeof queryCollection>[1]
        ).first()
      )
    );
    event.waitUntil?.(reads);
    const failure = (await reads).find(
      (result) => result.status === 'rejected'
    );
    return failure
      ? { status: 'fail', reason: String(failure.reason) }
      : { status: 'pass' };
  });
  return healthResponse(event, status, checks);
});
