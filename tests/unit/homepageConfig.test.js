import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useHomepageConfig } from '@/hooks/useHomepageConfig';
import { sanitizeHomepageConfig } from '@/lib/homepageConfig';

describe('useHomepageConfig', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('does not fetch homepage config when disabled', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ banner: { enabled: true } }),
    });

    const { result } = renderHook(() => useHomepageConfig({ enabled: false }));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.current.config).toBeNull();
  });

  it('strips inline data URIs from homepage hero images', () => {
    const sanitized = sanitizeHomepageConfig({
      heroSlides: [
        { id: 1, image: 'data:image/png;base64,AAAA' },
        { id: 2, image: 'https://example.com/slide.jpg' },
      ],
      productFormPayload: { imageUrl: 'data:image/jpeg;base64,BBBB' },
    });

    expect(sanitized.heroSlides[0].image).not.toMatch(/^data:/);
    expect(sanitized.heroSlides[1].image).toBe('https://example.com/slide.jpg');
    expect(sanitized.productFormPayload.imageUrl).toBe('');
  });
});
