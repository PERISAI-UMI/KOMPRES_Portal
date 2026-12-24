import path from 'node:path';
import * as nextEnv from '@next/env';
import type { NextConfig } from 'next';

const loadEnvConfig =
  nextEnv.loadEnvConfig ??
  (nextEnv as unknown as { default?: { loadEnvConfig?: typeof nextEnv.loadEnvConfig } }).default
    ?.loadEnvConfig;

// Di monorepo, Next hanya membaca .env di folder app. Muat juga .env di root repo
// supaya satu berkas .env dipakai bersama (Next, Prisma CLI, skrip DB).
const repoRoot = path.join(import.meta.dirname, '../../');
if (typeof loadEnvConfig === 'function') {
  loadEnvConfig(repoRoot);
}

const config: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@perisai/db', '@perisai/auth', '@perisai/permissions'],
  serverExternalPackages: ['@prisma/client', '@libsql/client'],
  experimental: {
    optimizePackageImports: ['lucide-react', '@tanstack/react-table'],
  },
};

export default config;
