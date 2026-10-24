import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  CalendarDays,
  GraduationCap,
  House,
  MessageCircle,
  Mic2,
  Search,
  ShoppingCart,
  Store,
  Ticket,
  Wrench,
} from "lucide-react";
import StoreActionLink from "@/components/StoreActionLink";
import eventsImage from "@/assets/Live_music_img.jpeg";
import marketplaceImage from "@/assets/market_vendor.jpg";
import rentalsImage from "@/assets/nairobi_rentals.jpg";
import creativeTalentImage from "@/assets/homepage-creative-talent.png";
import educationImage from "@/assets/homepage-education-books.png";
import photographerImage from "@/assets/homepage-photographer.png";
import introGraduateImage from "@/assets/homepage-graduate.png";
import introPhotographerImage from "@/assets/homepage-profession-photographer.png";
import introShopperImage from "@/assets/homepage-profession-shopper.png";

const categories = [
  {
    title: "Creators & talent",
    description: "Artists, performers, and creative services.",
    href: "/creators",
    image: creativeTalentImage,
    imageAlt: "A woman enjoying music with headphones",
    icon: Mic2,
    tint: "from-purple-950/85",
  },
  {
    title: "Marketplace",
    description: "Shop local products from trusted sellers.",
    href: "/shop",
    image: marketplaceImage,
    imageAlt: "A local market vendor at her stall",
    icon: ShoppingCart,
    tint: "from-amber-950/85",
  },
  {
    title: "Service providers",
    description: "Find skilled people for your next project.",
    href: "/services/bookings",
    image: photographerImage,
    imageAlt: "A photographer holding a camera",
    icon: Wrench,
    tint: "from-blue-950/85",
  },
  {
    title: "Accommodation",
    description: "Explore rentals and places to stay.",
    href: "/rentals",
    image: rentalsImage,
    imageAlt: "Buildings in Nairobi",
    icon: House,
    tint: "from-teal-950/85",
  },
  {
    title: "Events",
    description: "Discover live music and experiences.",
    href: "/events",
    image: eventsImage,
    imageAlt: "A Kenyan musician performing live",
    icon: CalendarDays,
    tint: "from-fuchsia-950/85",
  },
  {
    title: "Education",
    description: "Find schools, courses, and learning resources.",
    href: "/education",
    image: educationImage,
    imageAlt: "Graduation cap on a stack of books",
    icon: GraduationCap,
    tint: "from-indigo-950/85",
  },
];

const quickLinks = [
  { label: "Search", href: "/search", icon: Search },
  { label: "Saved", href: "/favorites", icon: Bookmark },
  { label: "My stores", href: "/stores", icon: Store },
  { label: "Tickets", href: "/events", icon: Ticket },
  { label: "Messages", href: "/messages", icon: MessageCircle },
];

export default function HomepageShowcase() {
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 pb-10 sm:px-6">
      <section
        aria-labelledby="growth-hub-heading"
        className="relative isolate min-h-[230px] overflow-hidden rounded-2xl bg-[#f1fbf8] sm:min-h-[260px]"
      >
        <div className="relative z-10 flex min-h-[230px] items-center px-5 py-7 sm:min-h-[260px] sm:px-8 md:px-10">
          <div className="max-w-[62%] sm:max-w-[54%]">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-700 sm:text-xs">
              Africa&apos;s growth hub
            </p>
            <h1
              id="growth-hub-heading"
              className="mt-2 max-w-[17ch] text-[1.65rem] font-extrabold leading-[1.05] tracking-tight text-slate-900 sm:text-3xl md:text-4xl"
            >
              More than a marketplace. It&apos;s your next step.
            </h1>
            <p className="mt-3 max-w-[38ch] text-xs leading-5 text-slate-700 sm:text-sm">
              Buy, sell, book, learn, and grow — all in one trusted platform, built for Africa.
            </p>
            <span className="mt-3 block h-1 w-12 rounded-full bg-emerald-600" aria-hidden="true" />
          </div>
        </div>
        <div className="absolute inset-y-0 right-0 -z-10 w-[48%] overflow-hidden sm:w-[46%]" aria-label="Professions on NexaAfriqa">
          <div className="absolute right-0 top-1/2 h-[78%] w-[92%] -translate-y-1/2 rounded-l-[48%] bg-amber-300" aria-hidden="true" />
          <div className="absolute inset-0">
            {[
              {
                image: introPhotographerImage,
                alt: "Photographer at work",
                label: "Photographer",
                position: "left-[1%] top-[17%] z-10 h-[68%] w-[43%]",
              },
              {
                image: introGraduateImage,
                alt: "Graduate celebrating their achievement",
                label: "Graduate",
                position: "left-[29%] top-[7%] z-20 h-[72%] w-[43%]",
              },
              {
                image: introShopperImage,
                alt: "Person carrying shopping bags",
                label: "Shopping",
                position: "right-[-2%] top-[19%] z-30 h-[68%] w-[43%]",
              },
            ].map(({ image, alt, label, position }, index) => (
              <div
                key={label}
                className={`absolute ${position} overflow-hidden rounded-2xl border-2 border-white shadow-xl sm:rounded-3xl sm:border-4`}
                style={{ transform: `rotate(${index === 0 ? "-7deg" : index === 1 ? "2deg" : "7deg"})` }}
              >
                <Image
                  src={image}
                  alt={alt}
                  fill
                  priority
                  sizes="(min-width: 768px) 20vw, 24vw"
                  className="object-cover"
                />
                <span className="absolute inset-x-0 bottom-0 bg-slate-950/65 px-1 py-1 text-center text-[7px] font-bold text-white sm:px-2 sm:text-[10px]">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="categories-heading">
        <div className="mb-3">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">Explore NexaAfriqa</p>
          <h2 id="categories-heading" className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
            Which category do you belong to?
          </h2>
          <p className="mt-1 text-sm text-slate-600">Choose the category that matches what you need or what you do best.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {categories.map(({ title, description, href, image, imageAlt, icon: Icon, tint }) => (
            <Link
              key={title}
              href={href}
              className="group relative isolate flex min-h-44 flex-col justify-end overflow-hidden rounded-2xl bg-slate-800 p-4 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg sm:min-h-48 sm:p-5"
            >
              <Image
                src={image}
                alt={imageAlt}
                fill
                sizes="(min-width: 768px) 33vw, 50vw"
                className="absolute inset-0 -z-20 object-cover transition duration-500 group-hover:scale-105"
              />
              <span className={`absolute inset-0 -z-10 bg-gradient-to-t ${tint} via-slate-950/30 to-transparent`} aria-hidden="true" />
              <Icon className="mb-3 h-7 w-7" aria-hidden="true" />
              <h3 className="text-base font-bold leading-tight sm:text-lg">{title}</h3>
              <p className="mt-1 max-w-[28ch] text-xs leading-4 text-white/90 sm:text-sm">{description}</p>
              <span className="mt-3 inline-flex size-8 items-center justify-center rounded-full bg-white text-slate-900 transition group-hover:translate-x-1" aria-hidden="true">
                <ArrowRight size={17} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-emerald-950 px-5 py-5 text-white sm:flex-row sm:items-center sm:px-8">
        <div className="flex items-center gap-4">
          <Store className="h-9 w-9 shrink-0 text-emerald-300" aria-hidden="true" />
          <div>
            <h2 className="text-lg font-bold sm:text-xl">Create your store</h2>
            <p className="mt-1 text-sm text-emerald-100">Start selling, grow your brand, and reach more customers.</p>
          </div>
        </div>
        <StoreActionLink
          arrow
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-emerald-900 transition hover:bg-emerald-50"
        />
      </section>

      <section aria-labelledby="quick-access-heading">
        <h2 id="quick-access-heading" className="mb-2 text-base font-bold text-slate-900">Quick access</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {quickLinks.map(({ label, href, icon: Icon }) => (
            <Link
              key={label}
              href={href}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50"
            >
              <Icon size={17} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
