// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from 'next/constants';
import nextConfig from '../next.config';

function configFor(phase: string): NextConfig {
  const config = nextConfig as NextConfig | ((phase: string) => NextConfig);
  return typeof config === 'function' ? config(phase) : config;
}

describe('Next.js compiler output isolation', () => {
  it('keeps a production build from overwriting a running dev servers chunks', () => {
    const development = configFor(PHASE_DEVELOPMENT_SERVER).distDir ?? '.next';
    const production = configFor(PHASE_PRODUCTION_BUILD).distDir ?? '.next';
    expect(development).not.toBe(production);
    expect(development).toBe('.next-dev');
    expect(production).toBe('.next');
  });

  it('uses the same production directory for build and start', () => {
    expect(configFor(PHASE_PRODUCTION_SERVER).distDir ?? '.next')
      .toBe(configFor(PHASE_PRODUCTION_BUILD).distDir ?? '.next');
  });
});
