import { afterEach, describe, expect, it } from 'vitest';
import { getRuntimeEnv } from '@perisai/db';

const contextKey = Symbol.for('__cloudflare-context__');
const globalWithContext = globalThis as typeof globalThis & {
  [key: symbol]: { env?: Record<string, string | undefined> } | undefined;
};

describe('@perisai/db runtime environment', () => {
  afterEach(() => {
    delete globalWithContext[contextKey];
  });

  it('reads Cloudflare request-context bindings when process.env is unavailable', () => {
    globalWithContext[contextKey] = {
      env: { TURSO_DATABASE_URL: 'libsql://context-db.turso.io' },
    };

    expect(getRuntimeEnv('TURSO_DATABASE_URL')).toBe('libsql://context-db.turso.io');
  });

  it('prefers a non-empty process.env value over the Cloudflare context', () => {
    const processEnv = (globalThis as typeof globalThis & { process?: { env?: Record<string, string> } })
      .process?.env;
    if (!processEnv) return;

    const previous = processEnv.TURSO_DATABASE_URL;
    try {
      processEnv.TURSO_DATABASE_URL = 'libsql://process-db.turso.io';
      globalWithContext[contextKey] = {
        env: { TURSO_DATABASE_URL: 'libsql://context-db.turso.io' },
      };

      expect(getRuntimeEnv('TURSO_DATABASE_URL')).toBe('libsql://process-db.turso.io');
    } finally {
      if (previous === undefined) delete processEnv.TURSO_DATABASE_URL;
      else processEnv.TURSO_DATABASE_URL = previous;
    }
  });
});
