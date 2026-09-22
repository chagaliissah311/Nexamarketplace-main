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

  it('preserves existing hero images while stripping unsafe video and product data assets', () => {
    const sanitized = sanitizeHomepageConfig({
      heroSlides: [
        { id: 1, image: 'data:image/png;base64,AAAA', videoUrl: 'data:video/mp4;base64,BBBB', poster: 'data:image/png;base64,CCCC', mediaFit: 'contain', objectPosition: '50% 20%' },
        { id: 2, image: 'https://example.com/slide.jpg', videoUrl: 'https://example.com/slide.mp4', poster: 'https://example.com/poster.jpg', mediaFit: 'custom', objectPosition: 'left center' },
      ],
      productFormPayload: { imageUrl: 'data:image/jpeg;base64,BBBB' },
    });

    expect(sanitized.heroSlides[0].image).toMatch(/^data:image/);
    expect(sanitized.heroSlides[0].videoUrl).not.toMatch(/^data:/);
    expect(sanitized.heroSlides[0].poster).not.toMatch(/^data:/);
    expect(sanitized.heroSlides[1].image).toBe('https://example.com/slide.jpg');
    expect(sanitized.heroSlides[1].videoUrl).toBe('https://example.com/slide.mp4');
    expect(sanitized.heroSlides[1].poster).toBe('https://example.com/poster.jpg');
    expect(sanitized.heroSlides[0].mediaFit).toBe('contain');
    expect(sanitized.heroSlides[0].objectPosition).toBe('50% 20%');
    expect(sanitized.heroSlides[1].mediaFit).toBe('custom');
    expect(sanitized.heroSlides[1].objectPosition).toBe('left center');
    expect(sanitized.productFormPayload.imageUrl).toBe('');
  });
});
