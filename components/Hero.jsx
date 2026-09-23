"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import heroModelImage from "@/assets/hero_model_img3.png";
import governorImage from "@/assets/gavanor_img.jpeg";
import vocalImage from "@/assets/vocal_img3.jpeg";
import danceImage from "@/assets/IMG_1065_JPG.jpeg";
import theatreImage from "@/assets/IMG_1115_JPG.jpeg";
import { ArrowRightIcon, ChevronRightIcon } from "lucide-react";
import Image from "next/image";
import CategoriesMarquee from "./CategoriesMarquee";
import Link from "next/link";
import { optimizeImageUrl as buildOptimizedImageUrl } from "@/lib/imageOptimizer";
import { useHomepageConfig } from "@/hooks/useHomepageConfig";

const Hero = ({ config }) => {
  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const { config: remoteConfig } = useHomepageConfig({ enabled: !config });
  const homepageConfig = config || remoteConfig;

  const heroText = homepageConfig?.heroText || ''
  const productFormPayload = homepageConfig?.productFormPayload || {}
  const promoCards = homepageConfig?.promoCards || []
  const firstPromo = promoCards[0] || {}
  const secondPromo = promoCards[1] || {}

  const slides = useMemo(() => {
    if (homepageConfig?.heroSlides?.length) {
      return homepageConfig.heroSlides.map((slide) => ({
        ...slide,
        mediaType: slide.mediaType || 'image',
        mediaFit: slide.mediaFit || 'cover',
        objectPosition: slide.objectPosition || 'center',
        image: slide.image ? buildOptimizedImageUrl(slide.image, { width: 1200 }) : '/placeholder.png',
        poster: slide.poster ? buildOptimizedImageUrl(slide.poster, { width: 1200 }) : slide.image ? buildOptimizedImageUrl(slide.image, { width: 1200 }) : '/placeholder.png',
      }));
    }
    return [
      {
        id: 1,
        tag: "NEXA MARKETPLACE",
        tagText: "Trusted commerce for Kenya",
        headline: "Shop, book, learn, and grow with one local platform.",
        price: "50,000",
        image: heroModelImage,
        bgColor: "bg-green-200",
        tagBg: "bg-green-300",
        tagTextColor: "text-green-600",
        tagBadge: "bg-green-600",
        gradientFrom: "from-slate-600",
        gradientTo: "to-[#A0FF74]",
      },
      {
        id: 2,
        tag: "NEW",
        tagText: "Support the 2027 vision",
        headline: "Leadership that delivers.",
        image: governorImage,
        bgColor: "bg-blue-200",
        tagBg: "bg-blue-300",
        tagTextColor: "text-blue-600",
        tagBadge: "bg-blue-600",
        gradientFrom: "from-slate-600",
        gradientTo: "to-blue-400",
      },
      {
        id: 3,
        tag: "TRENDING",
        tagText: "Live bands now available for booking",
        headline: "Live music. Unforgettable moments.",
        price: "75,000",
        image: vocalImage,
        bgColor: "bg-purple-200",
        tagBg: "bg-purple-300",
        tagTextColor: "text-purple-600",
        tagBadge: "bg-purple-600",
        gradientFrom: "from-slate-600",
        gradientTo: "to-purple-400",
      },
    ];
  }, [homepageConfig]);

  const paginate = useCallback(
    (newDirection) => {
      setCurrent((prev) => {
        if (newDirection > 0) return (prev + 1) % slides.length;
        return prev === 0 ? slides.length - 1 : prev - 1;
      });
    },
    [slides.length]
  );

  useEffect(() => {
    if (isPaused || slides.length <= 1) return;

    const timer = window.setInterval(() => {
      paginate(1);
    }, 6000);

    return () => window.clearInterval(timer);
  }, [isPaused, slides.length, paginate]);

  const goToSlide = (index) => {
    setCurrent(index);
  };

  if (slides.length === 0) {
    return (
      <div className="mx-6">
        <div className="flex max-xl:flex-col gap-8 max-w-7xl mx-auto my-10">
          <div className="relative flex-1 flex flex-col rounded-3xl min-h-[400px] sm:min-h-[450px] md:h-[500px] group bg-gray-200 animate-pulse" />
        </div>
      </div>
    );
  }

  const slide = slides[current];

  return (
    <div className="mx-6">
      <div className="flex max-xl:flex-col gap-8 max-w-7xl mx-auto my-10">
        <div
          className="relative flex-1 flex flex-col rounded-3xl min-h-[400px] sm:min-h-[450px] md:h-[500px] group"
          style={{ perspective: "1500px" }}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
            <div
              key={slide.id}
              className={`absolute inset-0 flex flex-col ${slide.bgColor} rounded-3xl overflow-hidden`}
            >
              <div className="relative z-10 p-5 sm:p-10 md:p-12 lg:p-16">
                <div className="w-[62%] max-w-[62%] sm:w-full sm:max-w-[58%] md:max-w-[60%] lg:max-w-[60%]">
                  <div className={`inline-flex items-center gap-3 ${slide.tagBg} ${slide.tagTextColor} pr-4 p-1 rounded-full text-xs sm:text-sm`}>
                    <span className={`${slide.tagBadge} px-3 py-1 max-sm:ml-1 rounded-full text-white text-xs`}>{slide.tag}</span>
                    {slide.tagText}
                    <ChevronRightIcon className="group-hover:ml-2 transition-all" size={16} />
                  </div>

                  <h2 className={`text-3xl sm:text-5xl leading-[1.1] my-3 font-medium bg-gradient-to-r ${slide.gradientFrom} ${slide.gradientTo} bg-clip-text text-transparent max-w-[12ch] sm:max-w-md md:max-w-[13ch] lg:max-w-md`}>
                    {slide.headline}
                  </h2>
                  {heroText ? (
                    <p className='text-base sm:text-lg text-slate-900 mt-4 max-w-xl'>
                      {heroText}
                    </p>
                  ) : null}
                  {slide.imageCaption ? (
                    <p className='text-sm text-slate-700 mt-3 max-w-xl'>{slide.imageCaption}</p>
                  ) : null}

                  {productFormPayload?.name ? (
                    <div className='mt-8 rounded-3xl bg-white/90 p-5 shadow-lg max-w-md'>
                      <div className='flex items-start justify-between gap-4'>
                        <div>
                          <p className='text-sm uppercase tracking-[0.3em] text-slate-500'>Featured</p>
                          <h3 className='text-xl font-semibold text-slate-900 mt-2'>{productFormPayload.name}</h3>
                        </div>
                        {productFormPayload?.price ? (
                          <span className='text-lg font-semibold text-slate-800'>{productFormPayload.price}</span>
                        ) : null}
                      </div>
                      {productFormPayload?.description ? (
                        <p className='mt-3 text-sm text-slate-600'>{productFormPayload.description}</p>
                      ) : null}
                      {productFormPayload?.imageUrl ? (
                        <div className='mt-4 overflow-hidden rounded-2xl'>
                          <Image
                            width={500}
                            height={500}
                            className='w-full object-cover'
                            src={productFormPayload.imageUrl}
                            alt={productFormPayload.imageAlt || productFormPayload.name || 'Featured product'}
                            loading='lazy'
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="text-slate-800 text-sm font-medium mt-4 sm:mt-8">
                    <p>{slide.supportingText || 'Creative services. Everyday essentials. Verified local sellers.'}</p>
                    <p className="text-2xl sm:text-3xl">{slide.supportingHeadline || "One trusted marketplace for Kenya's next opportunity."}</p>
                  </div>

                  <Link
                    href={slide.ctaHref || (homepageConfig?.featuredProductId ? `/items/${homepageConfig.featuredProductId}` : "/shop")}
                    prefetch={false}
                    className="inline-block bg-slate-800 text-white text-sm py-2.5 px-7 sm:py-5 sm:px-12 mt-6 sm:mt-16 rounded-md hover:bg-slate-900 hover:scale-103 active:scale-95 transition md:pb-10"
                  >
                    {slide.ctaLabel || 'EXPLORE THE MARKETPLACE'}
                  </Link>
                </div>
              </div>

              <div className="absolute top-0 right-0 w-[36%] sm:w-[46%] md:w-[48%] h-full overflow-hidden">
                {slide.mediaType === 'video' ? (
                  <video
                    src={slide.videoUrl || ''}
                    poster={slide.poster || slide.image || ''}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className={`absolute inset-0 h-full w-full pointer-events-none [mix-blend-mode:multiply] [filter:contrast(1.1)_brightness(1.05)] ${slide.mediaFit === 'contain' ? 'object-contain' : slide.mediaFit === 'center' ? 'object-center' : 'object-cover'}`}
                    style={{ objectPosition: slide.mediaFit === 'custom' ? slide.objectPosition || 'center' : 'center' }}
                  />
                ) : (
                  <Image
                    fill
                    loading="eager"
                    sizes="(max-width: 639px) calc((100vw - 48px) * 0.45), (max-width: 1279px) calc((100vw - 48px) / 2), (max-width: 1327px) calc((100vw - 464px) / 2), 432px"
                    quality={75}
                    className={`absolute inset-0 h-full w-full pointer-events-none [mix-blend-mode:multiply] [filter:contrast(1.1)_brightness(1.05)] ${slide.mediaFit === 'contain' ? 'object-contain' : slide.mediaFit === 'center' ? 'object-center' : 'object-cover'}`}
                    style={{ objectPosition: slide.mediaFit === 'custom' ? slide.objectPosition || 'center' : 'center' }}
                    src={slide.image}
                    alt={slide.imageAlt || slide.headline || 'Hero slide'}
                    fetchPriority={current === 0 ? "high" : "auto"}
                  />
                )}
              </div>

              <div
                className="absolute inset-0 pointer-events-none z-20 rounded-3xl"
                style={{ background: "linear-gradient(to right, rgba(0,0,0,0.08) 0%, transparent 15%, transparent 85%, rgba(0,0,0,0.08) 100%)" }}
              />
            </div>

          <button
            onClick={() => paginate(-1)}
            className="absolute left-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 bg-white/80 backdrop-blur-sm rounded-full flex items-center justify-center text-slate-800 hover:bg-white transition shadow-lg opacity-0 group-hover:opacity-100"
            aria-label="Previous page"
          >
            ‹
          </button>
          <button
            onClick={() => paginate(1)}
            className="absolute right-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 bg-white/80 backdrop-blur-sm rounded-full flex items-center justify-center text-slate-800 hover:bg-white transition shadow-lg opacity-0 group-hover:opacity-100"
            aria-label="Next page"
          >
            ›
          </button>

          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 z-30">
            {slides.map((_, idx) => (
              <button
                key={idx}
                onClick={() => goToSlide(idx)}
                className={`transition-all duration-500 rounded-full ${
                  idx === current ? "w-8 h-2 bg-slate-800" : "w-2 h-2 bg-slate-500/50 hover:bg-slate-700"
                }`}
                aria-label={`Go to slide ${idx + 1}`}
              />
            ))}
          </div>

          <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-300/30 z-30 rounded-b-3xl overflow-hidden">
            <div
              className="h-full origin-left bg-slate-800"
              key={current}
              style={{
                animation: isPaused ? "none" : "heroProgress 6s linear forwards",
              }}
            />
          </div>
        </div>

        <div className="flex flex-col md:flex-row xl:flex-col gap-5 w-full xl:max-w-sm text-sm text-slate-600">
          <div className={`relative overflow-hidden flex-1 flex items-stretch justify-between w-full ${firstPromo.bgColor || 'bg-orange-200'} rounded-3xl p-6 px-8 group h-56`}>
            <Image
              src={firstPromo.image || danceImage}
              alt={firstPromo.imageAlt || 'Best products'}
              fill
              sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1279px) calc((100vw - 68px) / 2), 384px"
              className="absolute inset-0 h-full w-full object-cover object-center"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-black/20 mix-blend-multiply pointer-events-none" />
            <div className="relative z-10 flex flex-col justify-between h-full w-full">
              <div>
                <p className="text-3xl font-bold text-white drop-shadow-md max-w-40 leading-tight">{firstPromo.title || 'Modern dance'}</p>
              </div>
              <div>
                <Link href={firstPromo.href || '/guides/modern-dance'} prefetch={false} className="flex items-center gap-1 text-white font-semibold drop-shadow-sm cursor-pointer w-fit group">
                  View more <ArrowRightIcon className="group-hover:ml-2 transition-all" size={18} />
                </Link>
              </div>
            </div>
          </div>

          <div className={`relative overflow-hidden flex-1 flex items-stretch justify-between w-full ${secondPromo.bgColor || 'bg-blue-200'} rounded-3xl p-6 px-8 group h-56`}>
            <Image
              src={secondPromo.image || theatreImage}
              alt={secondPromo.imageAlt || '20% discounts'}
              fill
              sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1279px) calc((100vw - 68px) / 2), 384px"
              className="absolute inset-0 h-full w-full object-cover object-center"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-black/20 mix-blend-multiply pointer-events-none" />
            <div className="relative z-10 flex flex-col justify-between h-full w-full">
              <div>
                <p className="text-3xl font-bold text-white drop-shadow-md max-w-40 leading-tight">{secondPromo.title || 'Theatre play'}</p>
              </div>
              <div className="pt-4 sm:pt-6 block w-full">
                <Link href={secondPromo.href || '/guides/theatre-play'} prefetch={false} className="inline-flex items-center text-white text-sm font-semibold hover:underline transition gap-1">
                  <span>View more</span><span>&rarr;</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      <CategoriesMarquee />
    </div>
  );
};

export default Hero;
