import { describe, expect, it } from 'vitest';
import { resolveR2Region } from '@/lib/r2.js';

describe('resolveR2Region', () => {
  it('preserves Cloudflare R2 auto region for request signing', () => {
    expect(resolveR2Region('auto')).toBe('auto');
    expect(resolveR2Region('AUTO')).toBe('auto');
    expect(resolveR2Region('')).toBe('auto');
  });

  it('keeps explicit valid regions unchanged', () => {
    expect(resolveR2Region('eu-central-1')).toBe('eu-central-1');
    expect(resolveR2Region('af-south-1')).toBe('af-south-1');
  });
});
