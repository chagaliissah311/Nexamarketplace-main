import { describe, expect, it } from 'vitest';
import { resolveR2Region } from '@/lib/r2.js';

describe('resolveR2Region', () => {
  it('uses a safe AWS region when Cloudflare R2 sends auto', () => {
    expect(resolveR2Region('auto')).toBe('us-east-1');
    expect(resolveR2Region('AUTO')).toBe('us-east-1');
    expect(resolveR2Region('')).toBe('us-east-1');
  });

  it('keeps explicit valid regions unchanged', () => {
    expect(resolveR2Region('eu-central-1')).toBe('eu-central-1');
    expect(resolveR2Region('af-south-1')).toBe('af-south-1');
  });
});
