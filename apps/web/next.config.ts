import dotenv from 'dotenv';
import path from 'node:path';
import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const nextConfig = (phase: string): NextConfig => ({
  // Concurrent dev servers must not overwrite each other's runtime chunks.
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? (process.env.NEXT_DEV_DIST_DIR ?? '.next-dev') : '.next',
  env: {
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3101/api/v1',
  },
});

export default nextConfig;
