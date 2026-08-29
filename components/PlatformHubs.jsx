import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import marketVendorImage from "@/assets/market_vendor.jpg";
import rentalsImage from "@/assets/nairobi_rentals.jpg";
import creatorsImage from "@/assets/IMG_1115_JPG.jpeg";
import learningImage from "@/assets/community1.jpeg";

const hubs = [
  { image: marketVendorImage, imageAlt: "Local vendor displaying products at an African market", title: "Shop the marketplace", text: "Products and bookable services from local sellers.", href: "/shop" },
  { image: rentalsImage, imageAlt: "Apartment buildings in Nairobi, Kenya", title: "Find rentals", text: "Browse Kenyan properties and arrange viewings.", href: "/rentals" },
  { image: creatorsImage, imageAlt: "Kenyan performers presenting a creative production", title: "Discover creators", text: "Find talent, entertainment, events, and creative services.", href: "/creators" },
  {
    image: learningImage,
    imageAlt: "Students building a learning community together",
    title: "Learn and contribute",
    text: "Study trusted resources or share academic materials as a contributor.",
    href: "/study",
    actions: [
      { label: "Study Hub", href: "/study" },
      { label: "Contributor Portal", href: "/contributor/dashboard" },
      { label: "Become a contributor", href: "/join-contributor" },
    ],
  },
];

export default function PlatformHubs() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-16" aria-labelledby="hubs-heading">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Choose your path</p>
        <h2 id="hubs-heading" className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Everything is organized into four simple hubs.</h2>
        <p className="mt-3 text-slate-600">Start with what you need today. You can explore the rest when you are ready.</p>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {hubs.map(({ image, imageAlt, title, text, href, actions }) => (
          <article key={title} className="group ui-card flex flex-col overflow-hidden p-0 transition hover:-translate-y-1 hover:shadow-lg">
            <div className="relative h-44 overflow-hidden bg-slate-100">
              <Image
                src={image}
                alt={imageAlt}
                fill
                sizes="(min-width: 1280px) 25vw, (min-width: 768px) 50vw, 100vw"
                className="object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/30 to-transparent" aria-hidden="true" />
            </div>
            <div className="flex flex-1 flex-col p-6">
              <h3 className="text-lg font-bold text-slate-900">{title}</h3>
              <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">{text}</p>
              {actions ? (
                <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4">
                  {actions.map((action, index) => (
                    <Link
                      key={action.href}
                      href={action.href}
                      className={index === 0 ? "ui-button ui-button-primary w-full" : "ui-button ui-button-secondary w-full"}
                    >
                      {action.label}<ArrowRight size={15} />
                    </Link>
                  ))}
                </div>
              ) : (
                <Link href={href} className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                  Explore <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
