import handler from 'vinext/server/fetch-handler';

interface WorkerEnv {
  APP_ORIGIN?: string;
  CRON_SECRET?: string;
  [key: string]: unknown;
}

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface WorkerScheduledController {
  cron: string;
  scheduledTime: number;
  noRetry(): void;
}

const worker = {
  fetch(request: Request, env: WorkerEnv, ctx: WorkerExecutionContext): Promise<Response> {
    return handler.fetch(request, env, ctx);
  },

  scheduled(
    _controller: WorkerScheduledController,
    env: WorkerEnv,
    ctx: WorkerExecutionContext,
  ): void {
    const cronSecret = typeof env.CRON_SECRET === 'string' ? env.CRON_SECRET.trim() : '';
    const rawOrigin = typeof env.APP_ORIGIN === 'string' ? env.APP_ORIGIN.trim() : '';
    const origin = (rawOrigin || 'https://kompres.perisaiumi.web.id').replace(/\/+$/, '');

    if (!cronSecret) {
      console.error('[cron] CRON_SECRET belum dikonfigurasi; jadwal notifikasi dilewati.');
      return;
    }

    const request = new Request(`${origin}/api/cron/notifikasi`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cronSecret}`,
      },
    });

    ctx.waitUntil(
      handler
        .fetch(request, env, ctx)
        .then(async (res: Response) => {
          if (!res.ok) {
            const body = await res.text().catch(() => '');
            console.error('[cron] /api/cron/notifikasi gagal:', res.status, body.slice(0, 300));
          }
        })
        .catch((err: unknown) => {
          console.error('[cron] exception saat memanggil /api/cron/notifikasi:', err);
        }),
    );
  },
};

export default worker;
