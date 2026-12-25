<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Catatan paket `@perisai/kompres`

Ikuti seluruh aturan keras di `../../AGENTS.md` dan spesifikasi di `../../docs/perisai-kompres-web-spec.json`.

- **Runtime produksi:** Cloudflare Workers via `vinext` (`wrangler.jsonc`, `vite.config.ts`, entrypoint `src/worker.ts` dengan `fetch` + `scheduled` cron `*/5 * * * *`). Di `workerd`, `getDb()` dari `@perisai/db` membuat klien per panggilan (jangan simpan `PrismaClient` singleton lintas request di Workers).
- **Perintah utama (dari `apps/kompres` atau via `pnpm --filter @perisai/kompres <script>`):**
  - `dev` (`next dev`, port 3000) · `dev:vinext` (`vite dev`, port 3001)
  - `build` (`next build`) · `build:vinext` (`vite build`)
  - `start` (`next start`) · `start:vinext` (`wrangler dev`) · `deploy:vinext` (`vinext-cloudflare deploy`)
  - `typecheck` · `test` (Vitest) · `e2e` (Playwright + axe-core)
- **Peta rute aktif:**
  - Publik: `/masuk`
  - Pengurus (`(pengurus)/`): `/`, `/peluang`, `/peluang/[slug]`, `/lapor/baru`, `/lomba-saya`, `/lomba-saya/[id]`, `/poin`, `/monev`, `/mentoring`, `/notifikasi`, `/profil`
  - Kompres (`(kompres)/kompres/`): `/kompres`, `/kompres/verifikasi`, `/kompres/verifikasi/[idTahap]`, `/kompres/peluang`, `/kompres/peluang/baru`, `/kompres/peluang/[id]`, `/kompres/capaian`, `/kompres/kategori`, `/kompres/notifikasi`, `/kompres/notifikasi/baru`, `/kompres/monev`, `/kompres/monev/rapor-merah`, `/kompres/pj-departemen`, `/kompres/mentoring`
  - PSDM (`(psdm)/psdm/`): `/psdm/penetapan-poin`
  - API (`api/`): `/api/health`, `/api/auth/login`, `/api/auth/logout`, `/api/media`, `/api/berkas/[id]`, `/api/cron/notifikasi`, `/api/notifikasi/terbaru`, `/api/revalidate`
- **Halaman placeholder Fase 3:** `/bantuan`, `/bimtek`, `/peringkat`, `/kompres/bantuan`, `/kompres/rekap`.
