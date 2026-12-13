import type { H3Event } from 'h3';
import type { HealthStatus } from './response';

type HealthCheckResult = { status: HealthStatus; reason?: string };
type HealthCheck = (
  event: H3Event,
  signal: AbortSignal
) => HealthCheckResult | Promise<HealthCheckResult>;
type RegisterCheck = (id: string, check: HealthCheck) => void;

declare module 'nitropack/types' {
  interface NitroRuntimeHooks {
    'duxt:health:checks': (register: RegisterCheck) => void | Promise<void>;
  }
}

const deadlineMs = 20_000;

export async function runHealthChecks(event: H3Event, content: HealthCheck) {
  const controller = new AbortController();
  const checks = new Map<string, HealthCheck>([['content', content]]);
  const results = new Map<string, HealthStatus>();
  let registrationFailed = false;
  let registering = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve();
    }, deadlineMs);
  });

  function fail(id: string, reason: unknown) {
    results.set(id, 'fail');
    console.warn(`[duxt] health check "${id}" failed`, reason);
  }

  async function run() {
    try {
      await useNitroApp().hooks.callHook('duxt:health:checks', (id, check) => {
        if (!registering || controller.signal.aborted) return;
        if (
          typeof id !== 'string' ||
          !/^[\w.:-]+$/.test(id) ||
          typeof check !== 'function'
        ) {
          throw new Error('Invalid health check registration');
        }
        if (checks.has(id)) {
          fail(id, 'Duplicate health check identifier');
          return;
        }
        checks.set(id, check);
      });
    } catch (reason) {
      if (!controller.signal.aborted) {
        registrationFailed = true;
        console.warn('[duxt] health check registration failed', reason);
      }
    } finally {
      registering = false;
    }
    if (controller.signal.aborted) return;

    await Promise.all(
      [...checks].map(async ([id, check]) => {
        if (results.has(id)) return;
        try {
          const result = await check(event, controller.signal);
          if (controller.signal.aborted) return;
          const status = result?.status;
          if (status !== 'pass' && status !== 'warn' && status !== 'fail') {
            throw new Error('Invalid health check result');
          }
          if (
            result.reason !== undefined &&
            typeof result.reason !== 'string'
          ) {
            throw new Error('Invalid health check reason');
          }
          if (status !== 'pass' && result.reason) {
            console.warn(
              `[duxt] health check "${id}" returned ${status}`,
              result.reason
            );
          }
          results.set(id, status);
        } catch (reason) {
          if (!controller.signal.aborted) fail(id, reason);
        }
      })
    );
  }

  try {
    await Promise.race([run(), deadline]);
  } finally {
    clearTimeout(timer);
  }
  if (controller.signal.aborted) {
    if (registering) {
      registrationFailed = true;
      console.warn('[duxt] health check registration exceeded the deadline');
    }
    for (const id of checks.keys()) {
      if (!results.has(id)) fail(id, 'Health check deadline exceeded');
    }
  }

  const statuses = [...results.values()];
  const status =
    registrationFailed || statuses.includes('fail')
      ? 'fail'
      : statuses.includes('warn')
        ? 'warn'
        : 'pass';
  return { status, checks: Object.fromEntries(results) } as const;
}
