'use client'
import { useState, useEffect } from 'react'
import Link from "next/link";
import logger from "@/lib/logger";

const log = logger.child({ component: "Footer" });
const SESSION_KEY = "nexa:homepage:config:v1";

const MailIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M14.6654 4.66699L8.67136 8.48499..." stroke="#90A1B9" strokeWidth="1.5" />
  </svg>
);
const PhoneIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M9.22003 11.045C9.35772 11.1082..." stroke="#90A1B9" strokeWidth="1.5" />
  </svg>
);
const MapPinIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M13.3346 6.66634C13.3346 9.99501..." stroke="#90A1B9" strokeWidth="1.5" />
  </svg>
);

const socialIcons = [
  {
    link: "https://www.facebook.com/profile.php?id=61589350780519",
    label: "Facebook",
    icon: () => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path d="M14.9987 1.66699H12.4987C10.6197 1.66699 9.16536 3.12132 9.16536 5.00033V7.50033H6.66536V11.667H9.16536V21.667H13.332V11.667H15.832L16.6654 7.50033H13.332V5.83366C13.332 5.37366 13.7054 5.00033 14.1654 5.00033H16.6654V1.66699H14.9987Z" fill="#1877F2"/>
      </svg>
    ),
  },
  {
    link: "https://www.instagram.com/nexaofficialcreativearts",
    label: "Instagram",
    icon: () => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path d="M14.5846 5.41699H9.41797C7.53897 5.41699 6.08464 6.87132 6.08464 8.75033V13.917C6.08464 15.796 7.53897 17.2503 9.41797 17.2503H14.5846C16.4636 17.2503 17.918 15.796 17.918 13.917V8.75033C17.918 6.87132 16.4636 5.41699 14.5846 5.41699Z" stroke="#E4405F"/>
        <circle cx="12.0013" cy="11.334" r="2.5" stroke="#E4405F"/>
        <circle cx="15.3346" cy="8.00033" r="0.833" fill="#E4405F"/>
      </svg>
    ),
  },
  {
    link: "https://x.com/nexaofficial203",
    label: "Twitter",
    icon: () => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path d="M18.3346 3.33368C17.3346 4.00035 16.3346 4.33368 15.3346 4.66701C14.3346 3.66701 12.6679 3.33368 11.3346 4.00035C10.0013 4.66701 9.33464 6.33368 9.66797 7.66701C7.33464 7.66701 5.33464 6.66701 3.66797 5.00035C3.33464 6.33368 3.66797 7.66701 4.66797 8.66701C3.66797 8.66701 3.33464 8.33368 3.0013 8.00035C3.0013 9.66701 4.33464 11.0003 5.66797 11.3337C5.0013 11.667 4.33464 11.667 3.66797 11.3337C4.33464 12.667 5.66797 13.667 7.33464 13.667C6.0013 14.667 4.33464 15.0003 2.66797 14.667C4.33464 15.667 6.33464 16.3337 8.33464 16.3337C12.6679 16.3337 16.3346 12.667 16.3346 8.33368V7.66701C17.3346 7.00035 18.3346 6.00035 18.3346 5.00035V3.33368Z" fill="#1DA1F2"/>
      </svg>
    ),
  },
  {
    link: "https://www.linkedin.com/in/nexa-official-creative-arts-b1945340a",
    label: "LinkedIn",
    icon: () => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path d="M13.3346 6.66699C14.6607 6.66699 15.918 7.19466 16.8346 8.11132C17.7513 9.02799 18.3346 10.2853 18.3346 11.667V17.667H15.0013V11.667C15.0013 11.2069 14.8277 10.7668 14.5186 10.4577C14.2095 10.1486 13.7694 9.97499 13.3093 9.97499C12.8492 9.97499 12.4091 10.1486 12.1 10.4577C11.7909 10.7668 11.6173 11.2069 11.6173 11.667V17.667H8.28397V11.667C8.28397 10.2853 8.8673 9.02799 9.78397 8.11132C10.7006 7.19466 11.958 6.66699 13.3346 6.66699Z" fill="#0A66C2"/>
        <rect x="5.66797" y="9.33368" width="2.66667" height="8.33333" fill="#0A66C2"/>
        <circle cx="7.0013" cy="6.66701" r="1.33333" fill="#0A66C2"/>
      </svg>
    ),
  },
];

let fetchPromise = null;

async function fetchFooterConfig() {
  try {
    const res = await fetch('/api/homepage', { next: { revalidate: 300 } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    const text = await res.text()
    if (!text) return null

    try {
      return JSON.parse(text)
    } catch {
      return null
    }
  } catch (err) {
    log.warn({ error: err.message }, 'Failed to load footer config')
    return null
  }
}

export default function Footer() {
  const [config, setConfig] = useState(null)
  const [useFallback, setUseFallback] = useState(false)

  useEffect(() => {
    const cached = sessionStorage.getItem(SESSION_KEY)
    if (cached) {
      try {
        setConfig(JSON.parse(cached))
        return
      } catch {}
    }

    if (!fetchPromise) {
      fetchPromise = fetchFooterConfig()
    }
    fetchPromise.then(data => {
      if (data) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(data))
        setConfig(data)
      } else {
        setUseFallback(true)
      }
    }).catch(() => setUseFallback(true))
  }, [])

  const footer = config?.footer || {
    brandName: "Nexamarketplace",
    description: "Welcome to Nexa, the ultimate launchpad for creative talent and artistic innovation. From breathtaking choreography and original scripts to custom beats and session artists, we bring the best of the creative industry together—all in one seamless marketplace.",
    links: {
      services: [
        { label: "Home", href: "/" },
        { label: "Privacy Policy", href: "/privacy-policy" },
        { label: "Become Plus Member", href: "/pricing" },
        { label: "Create Your Store", href: "/create-store" }
      ]
    },
    contact: {
      phone1: "0719802774",
      phone2: "0140246624",
      address: "Eldoret, Kenya 30100"
    },
    copyright: "© 2026 Nexamarketplace. All Rights Reserved."
  }

  const servicesLinks = (config?.services || ["Modern dance", "Play", "Choral verse", "Film", "Solo verse", "Narative", "Mime", "Cultural creative dance"]).map(text => ({ label: text, href: "/" }))

  const configSocialLinks = config?.footer?.socialLinks || []
  const socialLinksToRender = configSocialLinks.length > 0 ? configSocialLinks : socialIcons

  const websiteLinks = ((config?.footer && config.footer.links && config.footer.links.services) || [
    { label: "Home", href: "/" },
    { label: "Terms of Service", href: "/terms-of-service" },
    { label: "Privacy Policy", href: "/privacy-policy" },
    { label: "About", href: "/about" },
    { label: "Create Your Store", href: "/create-store" }
  ])

  const linkSections = [
    { title: "SERVICES", links: servicesLinks },
    { title: "NAVIGATION", links: websiteLinks }
  ]

  return (
    <footer className='bg-slate-900 text-slate-300 px-6 pt-16 pb-8'>
      <div className='max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10'>
        <div>
          <h3 className='text-white text-2xl font-bold mb-4'>{footer.brandName}</h3>
          <p className='text-sm leading-relaxed'>{footer.description}</p>
        </div>
        <div>
          <h4 className='text-white font-semibold mb-4'>{linkSections[0].title}</h4>
          <ul className='space-y-2 text-sm'>
            {linkSections[0].links.map((link, i) => (
              <li key={i}>
                <Link href={link.href || '#'} className='hover:text-white transition'>{link.label || link.text}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className='text-white font-semibold mb-4'>{linkSections[1].title}</h4>
          <ul className='space-y-2 text-sm'>
            {linkSections[1].links.map((link, i) => (
              <li key={i}>
                <Link href={link.href || '#'} className='hover:text-white transition'>{link.label || link.text}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className='text-white font-semibold mb-4'>CONTACT</h4>
          <ul className='space-y-3 text-sm'>
            <li className='flex items-center gap-2'>
              <PhoneIcon />
              <span>{footer.contact?.phone1 || ''}{footer.contact?.phone1 && footer.contact?.phone2 ? '/' : ''}{footer.contact?.phone2 || ''}</span>
            </li>
            <li className='flex items-center gap-2'>
              <MapPinIcon />
              <span>{footer.contact?.address || ''}</span>
            </li>
          </ul>
        </div>
      </div>

      <div className='border-t border-slate-800 mt-12 pt-8 flex flex-col md:flex-row justify-between items-center gap-4'>
        <p className='text-sm'>{footer.copyright}</p>
        <div className='flex gap-4'>
          {socialLinksToRender.map((social, i) => {
            const IconComponent = socialIcons.find(s => s.label === social.label)?.icon
            return (
              <a key={i} href={social.link} aria-label={social.label} className='hover:opacity-80 transition'>
                {IconComponent ? <IconComponent /> : (
                  <span className='text-xs'>{social.label}</span>
                )}
              </a>
            )
          })}
        </div>
      </div>
    </footer>
  )
}
