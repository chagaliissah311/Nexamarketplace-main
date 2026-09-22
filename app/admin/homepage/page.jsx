'use client';

import { useEffect, useMemo, useState } from 'react';
import { Save, Image as ImageIcon, Type, Sparkles, Plus, Trash2, RefreshCw } from 'lucide-react';
import { clearHomepageConfigClientCache } from '@/hooks/useHomepageConfig';

const EMPTY_SLIDE = {
  id: '',
  tag: 'NEW',
  tagText: 'Support the 2027 vision',
  headline: 'Leadership that delivers.',
  imageCaption: '',
  supportingText: 'Creative services. Everyday essentials. Verified local sellers.',
  supportingHeadline: "One trusted marketplace for Kenya's next opportunity.",
  ctaLabel: 'EXPLORE THE MARKETPLACE',
  ctaHref: '/shop',
  mediaType: 'image',
  mediaFit: 'cover',
  objectPosition: 'center',
  image: '',
  videoUrl: '',
  poster: '',
  imageAlt: '',
  bgColor: 'bg-blue-200',
  tagBg: 'bg-blue-300',
  tagTextColor: 'text-blue-600',
  tagBadge: 'bg-blue-600',
  gradientFrom: 'from-slate-600',
  gradientTo: 'to-blue-400',
};

const DEFAULT_CONFIG = {
  heroText: '',
  heroSlides: [
    { ...EMPTY_SLIDE, id: 'slide-1' },
    { ...EMPTY_SLIDE, id: 'slide-2', tag: 'TRENDING', tagText: 'Live bands now available for booking', headline: 'Live music. Unforgettable moments.', bgColor: 'bg-purple-200', tagBg: 'bg-purple-300', tagTextColor: 'text-purple-600', tagBadge: 'bg-purple-600', gradientFrom: 'from-slate-600', gradientTo: 'to-purple-400' },
  ],
  productFormPayload: {
    name: '',
    price: '',
    description: '',
    imageUrl: '',
    imageAlt: '',
  },
  promoCards: [
    { id: 'promo-1', title: 'Modern dance', href: '/guides/modern-dance', image: '', imageAlt: 'Best products', bgColor: 'bg-orange-200' },
    { id: 'promo-2', title: 'Theatre play', href: '/guides/theatre-play', image: '', imageAlt: '20% discounts', bgColor: 'bg-blue-200' },
  ],
};

function readJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function readApiResponse(response) {
  const raw = await response.text();
  const payload = readJson(raw);

  if (!response.ok) {
    const detail = payload?.error || (raw.trim().startsWith('<') ? `Homepage API returned HTML (${response.status})` : raw.trim());
    throw new Error(detail || `Homepage API request failed (${response.status})`);
  }

  if (!payload || typeof payload !== 'object') {
    throw new Error('Homepage API returned an invalid response. Check that /api/homepage is deployed.');
  }

  return payload;
}

export default function HomepageAdminEditor() {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');
  const [previewMode, setPreviewMode] = useState('desktop');
  const [draggedIndex, setDraggedIndex] = useState(null);

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        const response = await fetch('/api/homepage', { cache: 'no-store' });
        const payload = await readApiResponse(response);
        if (!mounted) return;

        if (payload && typeof payload === 'object') {
          setConfig({
            ...DEFAULT_CONFIG,
            ...payload,
            productFormPayload: { ...DEFAULT_CONFIG.productFormPayload, ...(payload.productFormPayload || {}) },
            promoCards: Array.isArray(payload.promoCards) && payload.promoCards.length
              ? payload.promoCards.map((card, index) => ({ ...DEFAULT_CONFIG.promoCards[index % DEFAULT_CONFIG.promoCards.length], ...card, id: card.id || `promo-${index + 1}` }))
              : [...DEFAULT_CONFIG.promoCards],
            heroSlides: Array.isArray(payload.heroSlides) && payload.heroSlides.length
              ? payload.heroSlides.map((slide, index) => ({ ...EMPTY_SLIDE, ...slide, id: slide.id || `slide-${index + 1}` }))
              : [...DEFAULT_CONFIG.heroSlides],
          });
        }
      } catch (error) {
        setConfig(DEFAULT_CONFIG);
        setMessageType('error');
        setMessage(error.message || 'Unable to load homepage settings.');
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();
    return () => { mounted = false; };
  }, []);

  const heroSlides = useMemo(() => config.heroSlides || [], [config.heroSlides]);

  const updateConfig = (changes) => setConfig((prev) => ({ ...prev, ...changes }));

  const resetToDefaults = () => {
    setConfig(DEFAULT_CONFIG);
    setMessageType('success');
    setMessage('Homepage settings reset to default values.');
  };

  const moveSlide = (index, direction) => {
    setConfig((prev) => {
      const nextSlides = [...prev.heroSlides];
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= nextSlides.length) return prev;
      [nextSlides[index], nextSlides[targetIndex]] = [nextSlides[targetIndex], nextSlides[index]];
      return { ...prev, heroSlides: nextSlides };
    });
  };

  const updateSlide = (index, patch) => {
    setConfig((prev) => ({
      ...prev,
      heroSlides: prev.heroSlides.map((slide, i) => i === index ? { ...slide, ...patch } : slide),
    }));
  };

  const addSlide = () => {
    setConfig((prev) => ({
      ...prev,
      heroSlides: [...(prev.heroSlides || []), { ...EMPTY_SLIDE, id: `slide-${Date.now()}` }],
    }));
  };

  const removeSlide = (index) => {
    setConfig((prev) => ({
      ...prev,
      heroSlides: prev.heroSlides.filter((_, i) => i !== index),
    }));
  };

  const reorderSlide = (fromIndex, toIndex) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    setConfig((prev) => {
      const nextSlides = [...prev.heroSlides];
      const [moved] = nextSlides.splice(fromIndex, 1);
      nextSlides.splice(toIndex, 0, moved);
      return { ...prev, heroSlides: nextSlides };
    });
    setDraggedIndex(null);
  };

  const handleUpload = async (event, index) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      updateSlide(index, { image: result });
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setSaving(true);
    setMessageType('success');
    setMessage('');

    try {
      const response = await fetch('/api/homepage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });

      await readApiResponse(response);
      clearHomepageConfigClientCache();

      setMessage('Homepage banner config saved successfully.');
    } catch (error) {
      setMessageType('error');
      setMessage(error.message || 'Failed to save homepage config.');
    } finally {
      setSaving(false);
    }
  };

  const handleImportJson = () => {
    const text = window.prompt('Paste homepage JSON config to import it here:', JSON.stringify(config, null, 2));
    if (!text) return;
    const parsed = readJson(text);
    if (!parsed || typeof parsed !== 'object') {
      setMessageType('error');
      setMessage('Invalid JSON. Please paste valid homepage configuration JSON.');
      return;
    }

    setConfig({
      ...DEFAULT_CONFIG,
      ...parsed,
      productFormPayload: { ...DEFAULT_CONFIG.productFormPayload, ...(parsed.productFormPayload || {}) },
      promoCards: Array.isArray(parsed.promoCards) && parsed.promoCards.length
        ? parsed.promoCards.map((card, index) => ({ ...DEFAULT_CONFIG.promoCards[index % DEFAULT_CONFIG.promoCards.length], ...card, id: card.id || `promo-${index + 1}` }))
        : [...DEFAULT_CONFIG.promoCards],
      heroSlides: Array.isArray(parsed.heroSlides) && parsed.heroSlides.length
        ? parsed.heroSlides.map((slide, index) => ({ ...EMPTY_SLIDE, ...slide, id: slide.id || `slide-${index + 1}` }))
        : [...DEFAULT_CONFIG.heroSlides],
    });
    setMessageType('success');
    setMessage('JSON imported successfully.');
  };

  if (loading) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading hero editor…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#6C63FF]">Homepage</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Hero banner editor</h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={resetToDefaults}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:border-slate-300"
          >
            Reset defaults
          </button>
          <button
            type="button"
            onClick={handleImportJson}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:border-slate-300"
          >
            <RefreshCw size={15} /> Import JSON
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
          >
            <Save size={15} /> {saving ? 'Saving...' : 'Save homepage'}
          </button>
        </div>
      </div>

      {message ? (
        <div className={`rounded-xl border px-4 py-3 text-sm ${messageType === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
          {message}
        </div>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-slate-800">
          <Type size={18} className="text-[#6C63FF]" />
          <h3 className="font-semibold">Global hero text</h3>
        </div>
        <textarea
          value={config.heroText || ''}
          onChange={(event) => updateConfig({ heroText: event.target.value })}
          rows={3}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none ring-0 transition focus:border-violet-400 focus:bg-white"
          placeholder="Optional supporting text beneath the main headline"
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-800">Secondary promo banners</h3>
            <p className="mt-1 text-sm text-slate-500">Edit the two supporting cards shown beside the main hero.</p>
          </div>
        </div>

        <div className="grid gap-5 xl:grid-cols-2">
          {(config.promoCards || DEFAULT_CONFIG.promoCards).map((card, index) => (
            <div key={card.id || index} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="mb-4 text-sm font-semibold text-slate-700">Promo banner {index + 1}</p>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-1 text-sm text-slate-600">
                  <span>Title</span>
                  <input
                    value={card.title || ''}
                    onChange={(event) => updateConfig({ promoCards: (config.promoCards || []).map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item) })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>
                <label className="space-y-1 text-sm text-slate-600">
                  <span>Link</span>
                  <input
                    value={card.href || ''}
                    onChange={(event) => updateConfig({ promoCards: (config.promoCards || []).map((item, itemIndex) => itemIndex === index ? { ...item, href: event.target.value } : item) })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>
                <label className="space-y-1 text-sm text-slate-600 md:col-span-2">
                  <span>Image URL</span>
                  <input
                    value={card.image || ''}
                    onChange={(event) => updateConfig({ promoCards: (config.promoCards || []).map((item, itemIndex) => itemIndex === index ? { ...item, image: event.target.value } : item) })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                    placeholder="Leave blank to keep the existing default image"
                  />
                </label>
                <label className="space-y-1 text-sm text-slate-600">
                  <span>Alt text</span>
                  <input
                    value={card.imageAlt || ''}
                    onChange={(event) => updateConfig({ promoCards: (config.promoCards || []).map((item, itemIndex) => itemIndex === index ? { ...item, imageAlt: event.target.value } : item) })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>
                <label className="space-y-1 text-sm text-slate-600">
                  <span>Background class</span>
                  <input
                    value={card.bgColor || ''}
                    onChange={(event) => updateConfig({ promoCards: (config.promoCards || []).map((item, itemIndex) => itemIndex === index ? { ...item, bgColor: event.target.value } : item) })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                    placeholder="bg-orange-200"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-slate-800">
            <Sparkles size={18} className="text-[#6C63FF]" />
            <h3 className="font-semibold">Hero slides</h3>
          </div>
          <button
            type="button"
            onClick={addSlide}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-100"
          >
            <Plus size={15} /> Add slide
          </button>
        </div>

        <div className="space-y-5">
          {heroSlides.map((slide, index) => (
            <div
              key={slide.id || index}
              draggable
              onDragStart={() => setDraggedIndex(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => reorderSlide(draggedIndex, index)}
              className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="cursor-grab rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 active:cursor-grabbing">Drag</span>
                  <p className="text-sm font-semibold text-slate-700">Slide {index + 1}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => moveSlide(index, -1)}
                    disabled={index === 0}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlide(index, 1)}
                    disabled={index === heroSlides.length - 1}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ↓
                  </button>
                  {heroSlides.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeSlide(index)}
                      className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-1 text-sm text-slate-600">
                  <span>Tag</span>
                  <input
                    value={slide.tag || ''}
                    onChange={(event) => updateSlide(index, { tag: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Tag text</span>
                  <input
                    value={slide.tagText || ''}
                    onChange={(event) => updateSlide(index, { tagText: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600 md:col-span-2">
                  <span>Headline</span>
                  <input
                    value={slide.headline || ''}
                    onChange={(event) => updateSlide(index, { headline: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600 md:col-span-2">
                  <span>Image caption</span>
                  <input
                    value={slide.imageCaption || ''}
                    onChange={(event) => updateSlide(index, { imageCaption: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                    placeholder="Optional text shown below the headline"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Button label</span>
                  <input
                    value={slide.ctaLabel || ''}
                    onChange={(event) => updateSlide(index, { ctaLabel: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Button link</span>
                  <input
                    value={slide.ctaHref || ''}
                    onChange={(event) => updateSlide(index, { ctaHref: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                    placeholder="/shop or https://example.com"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Supporting line</span>
                  <input
                    value={slide.supportingText || ''}
                    onChange={(event) => updateSlide(index, { supportingText: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Supporting headline</span>
                  <input
                    value={slide.supportingHeadline || ''}
                    onChange={(event) => updateSlide(index, { supportingHeadline: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600 md:col-span-2">
                  <span>Media type</span>
                  <select
                    value={slide.mediaType || 'image'}
                    onChange={(event) => updateSlide(index, { mediaType: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  >
                    <option value="image">Image</option>
                    <option value="video">Video</option>
                  </select>
                </label>

                {slide.mediaType === 'video' ? (
                  <>
                    <label className="space-y-1 text-sm text-slate-600 md:col-span-2">
                      <span>Video URL</span>
                      <input
                        value={slide.videoUrl || ''}
                        onChange={(event) => updateSlide(index, { videoUrl: event.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                        placeholder="https://example.com/banner.mp4"
                      />
                    </label>

                    <label className="space-y-1 text-sm text-slate-600 md:col-span-2">
                      <span>Poster image URL</span>
                      <input
                        value={slide.poster || ''}
                        onChange={(event) => updateSlide(index, { poster: event.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                        placeholder="Optional still image shown before the video loads"
                      />
                    </label>
                  </>
                ) : (
                  <label className="space-y-1 text-sm text-slate-600 md:col-span-2">
                    <span>Image URL or base64</span>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        value={slide.image || ''}
                        onChange={(event) => updateSlide(index, { image: event.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                      />
                      <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:border-slate-300">
                        <ImageIcon size={15} /> Upload image
                        <input type="file" accept="image/*" className="hidden" onChange={(event) => handleUpload(event, index)} />
                      </label>
                    </div>
                  </label>
                )}

                <label className="space-y-1 text-sm text-slate-600">
                  <span>{slide.mediaType === 'video' ? 'Video alt text' : 'Image alt text'}</span>
                  <input
                    value={slide.imageAlt || ''}
                    onChange={(event) => updateSlide(index, { imageAlt: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Media fit</span>
                  <select
                    value={slide.mediaFit || 'cover'}
                    onChange={(event) => updateSlide(index, { mediaFit: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  >
                    <option value="cover">Cover</option>
                    <option value="contain">Contain</option>
                    <option value="center">Center</option>
                    <option value="custom">Custom object-position</option>
                  </select>
                </label>

                {slide.mediaFit === 'custom' ? (
                  <label className="space-y-1 text-sm text-slate-600">
                    <span>Custom object-position</span>
                    <input
                      value={slide.objectPosition || 'center'}
                      onChange={(event) => updateSlide(index, { objectPosition: event.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                      placeholder="center, 50% 25%, left center"
                    />
                  </label>
                ) : null}

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Background color</span>
                  <input
                    value={slide.bgColor || ''}
                    onChange={(event) => updateSlide(index, { bgColor: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Tag background class</span>
                  <input
                    value={slide.tagBg || ''}
                    onChange={(event) => updateSlide(index, { tagBg: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                    placeholder="bg-blue-300"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Tag text class</span>
                  <input
                    value={slide.tagTextColor || ''}
                    onChange={(event) => updateSlide(index, { tagTextColor: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                    placeholder="text-blue-600"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Tag badge class</span>
                  <input
                    value={slide.tagBadge || ''}
                    onChange={(event) => updateSlide(index, { tagBadge: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                    placeholder="bg-blue-600"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Headline gradient start</span>
                  <input
                    value={slide.gradientFrom || ''}
                    onChange={(event) => updateSlide(index, { gradientFrom: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                    placeholder="from-slate-600"
                  />
                </label>

                <label className="space-y-1 text-sm text-slate-600">
                  <span>Headline gradient end</span>
                  <input
                    value={slide.gradientTo || ''}
                    onChange={(event) => updateSlide(index, { gradientTo: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400"
                    placeholder="to-blue-400"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-slate-800">
          <ImageIcon size={18} className="text-[#6C63FF]" />
          <h3 className="font-semibold">Featured product card</h3>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm text-slate-600">
            <span>Product name</span>
            <input
              value={config.productFormPayload?.name || ''}
              onChange={(event) => updateConfig({ productFormPayload: { ...config.productFormPayload, name: event.target.value } })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400 focus:bg-white"
            />
          </label>

          <label className="space-y-1 text-sm text-slate-600">
            <span>Price</span>
            <input
              value={config.productFormPayload?.price || ''}
              onChange={(event) => updateConfig({ productFormPayload: { ...config.productFormPayload, price: event.target.value } })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400 focus:bg-white"
            />
          </label>

          <label className="space-y-1 text-sm text-slate-600 md:col-span-2">
            <span>Description</span>
            <textarea
              value={config.productFormPayload?.description || ''}
              onChange={(event) => updateConfig({ productFormPayload: { ...config.productFormPayload, description: event.target.value } })}
              rows={3}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400 focus:bg-white"
            />
          </label>

          <label className="space-y-1 text-sm text-slate-600 md:col-span-2">
            <span>Image URL</span>
            <input
              value={config.productFormPayload?.imageUrl || ''}
              onChange={(event) => updateConfig({ productFormPayload: { ...config.productFormPayload, imageUrl: event.target.value } })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 outline-none focus:border-violet-400 focus:bg-white"
            />
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3 text-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-[#6C63FF]" />
            <h3 className="font-semibold">Live preview</h3>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {['desktop', 'mobile'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPreviewMode(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${previewMode === mode ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className={`mx-auto overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 ${previewMode === 'mobile' ? 'max-w-[390px]' : previewMode === 'desktop' ? 'max-w-full' : 'max-w-[960px]'}`}>
          <div className={`relative overflow-hidden rounded-3xl ${previewMode === 'mobile' ? 'min-h-[360px]' : previewMode === 'desktop' ? 'min-h-[280px]' : 'min-h-[360px]'} ${heroSlides[0]?.bgColor || 'bg-blue-200'}`}>
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-black/10" />
            <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-6">
              <div className={`${previewMode === 'mobile' ? 'max-w-[58%]' : previewMode === 'desktop' ? 'max-w-[60%]' : 'max-w-[52%]'}`}>
                <div className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[10px] font-semibold sm:text-xs ${heroSlides[0]?.tagBg || 'bg-blue-300'} ${heroSlides[0]?.tagTextColor || 'text-blue-600'}`}>
                  <span className={`rounded-full px-2 py-0.5 text-[9px] text-white sm:text-[10px] ${heroSlides[0]?.tagBadge || 'bg-blue-600'}`}>{heroSlides[0]?.tag || 'NEW'}</span>
                  {heroSlides[0]?.tagText || 'Support the 2027 vision'}
                </div>

                <h4 className={`mt-3 font-bold leading-tight text-transparent ${previewMode === 'mobile' ? 'text-2xl sm:text-3xl' : previewMode === 'desktop' ? 'text-3xl sm:text-5xl' : 'text-3xl md:text-5xl'} ${heroSlides[0]?.gradientFrom || 'from-slate-600'} ${heroSlides[0]?.gradientTo || 'to-blue-400'} bg-gradient-to-r bg-clip-text`}>
                  {heroSlides[0]?.headline || 'Leadership that delivers.'}
                </h4>

                {config.heroText ? (
                  <p className={`mt-3 max-w-xl text-slate-800 ${previewMode === 'mobile' ? 'text-[11px]' : 'text-sm sm:text-base'}`}>{config.heroText}</p>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-3">
                <button className="rounded-md bg-slate-800 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-white sm:px-5 sm:text-xs">
                  Explore
                </button>
              </div>
            </div>

            {heroSlides[0]?.mediaType === 'video' ? (
              <div className={`absolute right-0 top-0 h-full overflow-hidden ${previewMode === 'mobile' ? 'w-[42%]' : previewMode === 'desktop' ? 'w-[40%]' : 'w-[48%]'}`}>
                <video
                  src={heroSlides[0].videoUrl || ''}
                  poster={heroSlides[0].poster || heroSlides[0].image || ''}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className={`h-full w-full ${heroSlides[0].mediaFit === 'contain' ? 'object-contain' : heroSlides[0].mediaFit === 'center' ? 'object-center' : 'object-cover'}`}
                  style={{ objectPosition: heroSlides[0].mediaFit === 'custom' ? heroSlides[0].objectPosition || 'center' : 'center' }}
                />
              </div>
            ) : heroSlides[0]?.image ? (
              <div className={`absolute right-0 top-0 h-full overflow-hidden ${previewMode === 'mobile' ? 'w-[42%]' : previewMode === 'desktop' ? 'w-[40%]' : 'w-[48%]'}`}>
                <img
                  src={heroSlides[0].image}
                  alt={heroSlides[0].imageAlt || heroSlides[0].headline || 'Hero preview'}
                  className={`h-full w-full ${heroSlides[0].mediaFit === 'contain' ? 'object-contain' : heroSlides[0].mediaFit === 'center' ? 'object-center' : 'object-cover'}`}
                  style={{ objectPosition: heroSlides[0].mediaFit === 'custom' ? heroSlides[0].objectPosition || 'center' : 'center' }}
                />
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
