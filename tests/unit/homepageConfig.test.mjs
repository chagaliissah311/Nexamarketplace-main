import { beforeEach, describe, expect, it, vi } from 'vitest';

const readFile = vi.fn();

vi.mock('fs/promises', () => ({
  default: {
    readFile,
  },
}));

const { getHomepageConfig, clearHomepageConfigCache } = await import('../../services/homepageConfig.js');

describe('getHomepageConfig', () => {
  beforeEach(() => {
    readFile.mockReset();
    clearHomepageConfigCache();
  });

  it('caches homepage config across repeated reads', async () => {
    readFile.mockResolvedValue(JSON.stringify({ heroSlides: [{ image: '/hero.png' }] }));

    const first = await getHomepageConfig();
    const second = await getHomepageConfig();

    expect(first).toEqual({ heroSlides: [{ image: '/hero.png' }] });
    expect(second).toEqual({ heroSlides: [{ image: '/hero.png' }] });
    expect(readFile).toHaveBeenCalledTimes(1);
  });
});
