import Link from "next/link";

const Footer = () => {
  // Dynamic year
  const year = new Date().getFullYear();

  // Contact icons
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

  // Social icons
  const socialIcons = [
    { link: "https://www.facebook.com/profile.php?id=61589350780519", label: "Facebook", icon: () => <svg width="20" height="20"><path d="M14.9987 1.66699H12.4987..." stroke="#90A1B9" /></svg> },
    { link: "https://www.instagram.com/nexaofficialcreativearts", label: "Instagram", icon: () => <svg width="20" height="20"><path d="M14.5846 5.41699H14.593..." stroke="#90A1B9" /></svg> },
    { link: "https://x.com/nexaofficial203", label: "Twitter", icon: () => <svg width="20" height="20"><path d="M18.3346 3.33368C18.3346..." stroke="#90A1B9" /></svg> },
    { link: "https://www.linkedin.com/in/nexa-official-creative-arts-b1945340a", label: "LinkedIn", icon: () => <svg width="20" height="20"><path d="M13.3346 6.66699C14.6607..." stroke="#90A1B9" /></svg> },
  ];

  const linkSections = [
    {
      title: "SERVICES",
      links: ["Modern dance", "Play", "Choral verse", "Film", "Solo verse", "Narative", "Mime", "Cultural creative dance"].map(text => ({ text, path: "/" }))
    },
    {
      title: "WEBSITE?",
      links: [
        { text: "Home", path: "/" },
        { text: "Privacy Policy", path: "/privacy-policy" },
        { text: "Become Plus Member", path: "/pricing" },
        { text: "Create Your Store", path: "/create-store" },
      ]
    },
    {
      title: "CONTACT",
      links: [
        { text: "0719802774/0792180419", path: "https://wa.me/254719802774", icon: MailIcon },
        { text: "0719802774/0792180419", path: "https://wa.me/254140246624", icon: PhoneIcon },
        { text: "Eldoret, Kenya 30100", path: "/", icon: MapPinIcon },
      ]
    }
  ];

  return (
    <footer className="mx-6 bg-white">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between gap-10 py-10 border-b border-slate-500/30 text-slate-500">
          {/* Brand + Social */}
          <div>
            <Link href="/" className="text-4xl font-semibold text-slate-700">
              <span className="text-green-600">Nexamarketplace</span>
            </Link>
            <p className="max-w-[410px] mt-6 text-sm">
              Welcome to Nexa, the ultimate launchpad for creative talent and artistic innovation. 
              From breathtaking choreography and original scripts to custom beats and session artists, 
              we bring the best of the creative industry together—all in one seamless marketplace.
            </p>
            <div className="flex gap-3 mt-5">
              {socialIcons.map(({ link, icon: Icon }, i) => (
                <Link key={i} href={link} className="flex items-center justify-center w-10 h-10 bg-slate-100 hover:scale-105 border border-slate-300 rounded-full transition">
                  <Icon />
                </Link>
              ))}
            </div>
          </div>

          {/* Links */}
          <div className="flex flex-wrap justify-between w-full md:w-[45%] gap-5 text-sm">
            {linkSections.map((section, idx) => (
              <div key={idx}>
                <h3 className="font-medium text-slate-700 mb-3 md:mb-5">{section.title}</h3>
                <ul className="space-y-2.5">
                  {section.links.map((link, i) => (
                    <li key={i} className="flex items-center gap-2">
                      {link.icon && <link.icon />}
                      <Link href={link.path} className="hover:underline transition">{link.text}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Footer bottom */}
        <p className="py-4 text-sm text-slate-500">
          © {year} Nexamarketplace. All Rights Reserved.
        </p>
      </div>
    </footer>
  );
};

export default Footer;


