import { z } from 'zod';

const schema = z.object({
  TURSO_DATABASE_URL: z.string().min(1),
  TURSO_AUTH_TOKEN: z.string().optional(),
  APP_ORIGIN: z.string().min(1),
  SESSION_COOKIE_NAME: z.string().default('kompres_session_id'),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  STORAGE_DRIVER: z.enum(['b2', 'r2', 'local']).default('local'),
  MAIL_DRIVER: z.enum(['resend', 'smtp']).default('resend'),
  UPLOAD_DIR: z.string().default('./uploads'),
});

/** Dipanggil lazy agar `next build` tidak gagal saat env belum ada. */
let cached: z.infer<typeof schema> | undefined;
export function env() {
  cached ??= schema.parse(process.env);
  return cached;
}
