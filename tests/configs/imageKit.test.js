import { describe, expect, it, vi } from 'vitest';

describe('imageKit config', () => {
  it('does not throw when ImageKit environment variables are missing', async () => {
    vi.resetModules();

    delete process.env.IMAGEKIT_PUBLIC_KEY;
    delete process.env.IMAGEKIT_PRIVATE_KEY;
    delete process.env.IMAGEKIT_URL_ENDPOINT;

    const imagekitModule = await import('../../configs/imageKit.js');

    expect(imagekitModule.default).toBeDefined();
    await expect(imagekitModule.default.upload()).rejects.toThrow(/ImageKit environment variables/);
  });
});
