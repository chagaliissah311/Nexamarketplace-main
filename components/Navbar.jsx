'use client'
import { Search, ShoppingCart, Package, MessageCircle, ChevronDown, Wallet, Menu, X } from "lucide-react";
import Link from "next/link";
import NotificationsBell from './NotificationsBell'
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSelector } from "react-redux";
import { useUser, useClerk, UserButton } from "@clerk/nextjs";

function MobileLink({ href, close, children, className = '' }) {
  return (
    <Link
      href={href}
      onClick={close}
      className={`flex items-center gap-2 px-3 py-2.5 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm ${className}`}
    >
      {children}
    </Link>
  )
}

const Navbar = () => {
  const { isLoaded, user } = useUser();
  const { openSignIn } = useClerk();
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [activeDropdown, setActiveDropdown] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileServicesOpen, setMobileServicesOpen] = useState(false);
  const [mobileContactOpen, setMobileContactOpen] = useState(false);
  const [mobileGenresOpen, setMobileGenresOpen] = useState(false);
  const cartCount = useSelector(state => state.cart.total);

  const handleDropdown = (name) => setActiveDropdown(name);
  const handleDropdownLeave = () => setActiveDropdown('');
  const handleSearch = (e) => {
    e.preventDefault();
    router.push(`/explore?search=${search}`);
  }

  return (
    <nav className="relative bg-white">
      <div className="mx-6">
        <div className="flex items-center justify-between max-w-7xl mx-auto py-4 transition-all">

          {/* Logo */}
          <Link href="/" className="relative text-4xl font-semibold text-slate-700">
            <span className="text-green-600">Nexa</span>marketplace
            <span className="text-green-600 text-5xl leading-0">.</span>
            <p className="absolute text-xs font-semibold -top-1 -right-8 px-3 p-0.5 rounded-full flex items-center gap-2 text-white bg-green-500">plus
            </p>
          </Link>

          {/* Hamburger (mobile only) */}
          <button
            onClick={() => setMobileOpen(prev => !prev)}
            className="sm:hidden flex items-center justify-center size-10 rounded-lg hover:bg-slate-100 transition"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          {/* Mobile Drawer */}
          {mobileOpen && (
            <div className="absolute inset-x-0 top-full bg-white border-t border-slate-200 shadow-xl sm:hidden z-50">
              <div className="px-4 py-4 space-y-1 max-h-[80vh] overflow-y-auto">
                {/* Mobile Search */}
                <form onSubmit={handleSearch} className="flex items-center gap-2 bg-slate-100 px-3 py-2 rounded-full mb-3">
                  <Search size={14} className="text-slate-400 shrink-0" />
                  <input
                    className="w-full bg-transparent outline-none placeholder-slate-400 py-0.5 text-sm"
                    type="text"
                    placeholder="Search products"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </form>

                <MobileLink href="/" close={() => setMobileOpen(false)}>Home</MobileLink>
                <MobileLink href="/explore" close={() => setMobileOpen(false)}>Explore</MobileLink>
                <MobileLink href="/shop" close={() => setMobileOpen(false)}>Shop</MobileLink>
                <MobileLink href="/stores" close={() => setMobileOpen(false)}>Stores</MobileLink>
                <MobileLink href="/creators" close={() => setMobileOpen(false)}>Creators</MobileLink>
                <MobileLink href="/agriculture" close={() => setMobileOpen(false)}>Agriculture</MobileLink>
                <MobileLink href="/education" close={() => setMobileOpen(false)}>Education</MobileLink>
                <MobileLink href="/resources" close={() => setMobileOpen(false)}>Resources</MobileLink>
                <MobileLink href="/rentals" close={() => setMobileOpen(false)}>Rentals</MobileLink>

                {/* Mobile Services Dropdown */}
                <div className="border-t border-slate-100 pt-1">
                  <button
                    onClick={() => setMobileServicesOpen(prev => !prev)}
                    className="flex items-center justify-between w-full px-3 py-2.5 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm"
                  >
                    Services
                    <ChevronDown size={16} className={`transition-transform ${mobileServicesOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {mobileServicesOpen && (
                    <div className="pl-4 space-y-0.5">
                      <MobileLink href="/services/in-house-training" close={() => setMobileOpen(false)}>In House Training Service</MobileLink>
                      <MobileLink href="/services/drama-festivals-training" close={() => setMobileOpen(false)}>Drama Festivals Training</MobileLink>
                      <MobileLink href="/services/music-festivals-training" close={() => setMobileOpen(false)}>Music Festivals Training</MobileLink>
                      <MobileLink href="/services/script-analysis" close={() => setMobileOpen(false)}>Script Analysis</MobileLink>
                      <MobileLink href="/services/dj-services" close={() => setMobileOpen(false)}>DJ Services</MobileLink>
                      <MobileLink href="/services/mc-services" close={() => setMobileOpen(false)}>MC Services</MobileLink>
                      <MobileLink href="/services/roadshows-services" close={() => setMobileOpen(false)}>Roadshows Services (Dance)</MobileLink>
                    </div>
                  )}
                </div>

                {/* Mobile Contact Dropdown */}
                <div className="border-t border-slate-100 pt-1">
                  <button
                    onClick={() => setMobileContactOpen(prev => !prev)}
                    className="flex items-center justify-between w-full px-3 py-2.5 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm"
                  >
                    Contact
                    <ChevronDown size={16} className={`transition-transform ${mobileContactOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {mobileContactOpen && (
                    <div className="pl-4 space-y-0.5">
                      <a href="https://wa.me/254719802774" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">Admin</a>
                      <a href="https://vt.tiktok.com/ZSxpXUXkr/" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">TikTok</a>
                      <a href="https://www.instagram.com/nexaofficialcreativearts" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">Instagram</a>
                      <a href="https://x.com/nexaofficial203" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">Twitter</a>
                      <a href="https://www.facebook.com/profile.php?id=61589350780519" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">Facebook</a>
                      <a href="https://wa.me/254140246624" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">Customer Support</a>
                    </div>
                  )}
                </div>

                {/* Mobile Genres Dropdown */}
                <div className="border-t border-slate-100 pt-1">
                  <button
                    onClick={() => setMobileGenresOpen(prev => !prev)}
                    className="flex items-center justify-between w-full px-3 py-2.5 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm"
                  >
                    Genres
                    <ChevronDown size={16} className={`transition-transform ${mobileGenresOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {mobileGenresOpen && (
                    <div className="pl-4 space-y-0.5">
                      <MobileLink href="/explore?category=DRAMA_AND_THEATER" close={() => setMobileOpen(false)}>Drama and Theatre</MobileLink>
                      <MobileLink href="/explore?category=MUSIC" close={() => setMobileOpen(false)}>Music</MobileLink>
                      <MobileLink href="/explore?category=DANCE" close={() => setMobileOpen(false)}>Dance</MobileLink>
                      <MobileLink href="/explore?category=FILM_AND_MEDIA" close={() => setMobileOpen(false)}>Film and Media</MobileLink>
                      <MobileLink href="/explore?category=LIVE_ENTERTAINMENT" close={() => setMobileOpen(false)}>Live Entertainment</MobileLink>
                      <MobileLink href="/explore?category=COACHING_AND_MASTERCLASSES" close={() => setMobileOpen(false)}>Coaching and Masterclasses</MobileLink>
                    </div>
                  )}
                </div>

                <MobileLink href="/search" close={() => setMobileOpen(false)}>
                  <div className="flex items-center gap-2">
                    <Search size={15} className="stroke-[2.5]" /> Search Pro
                  </div>
                </MobileLink>

                <MobileLink href="/cart" close={() => setMobileOpen(false)} className="relative">
                  <div className="flex items-center gap-2">
                    <ShoppingCart size={18} />
                    Cart
                      {cartCount > 0 && (
                       <span className="text-[10px] text-white bg-orange-500 size-4 rounded-full flex items-center justify-center">{cartCount}</span>
                      )}
                  </div>
                </MobileLink>

                {user?.publicMetadata?.role === 'VENDOR' && (
                  <MobileLink href="/store/withdrawals" close={() => setMobileOpen(false)}>
                    <div className="flex items-center gap-2">
                      <Wallet size={18} />
                      Request Payment
                    </div>
                  </MobileLink>
                )}

                {user ? (
                  <>
                    <div className="px-3 py-2"><NotificationsBell /></div>
                    <MobileLink href="/messages" close={() => setMobileOpen(false)}>
                      <div className="flex items-center gap-2">
                        <MessageCircle size={18} />
                        Messages
                      </div>
                    </MobileLink>
                  </>
                ) : null}

                <div className="border-t border-slate-100 pt-2 mt-2">
                  {!user ? (
                    <button
                      type="button"
                      onClick={() => { if (isLoaded) { openSignIn({ redirectUrl: window.location.href }); setMobileOpen(false); } }}
                       className="w-full px-4 py-2.5 bg-orange-500 hover:bg-orange-600 transition text-white rounded-full text-sm"
                    >
                      Login
                    </button>
                  ) : (
                    <div className="px-3">
                      <UserButton>
                        <UserButton.MenuItems>
                          <UserButton.Action labelIcon={<Package size={16} />} label="My orders" onClick={() => { router.push('/orders'); setMobileOpen(false); }} />
                        </UserButton.MenuItems>
                      </UserButton>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Desktop Menu */}
          <div className="hidden sm:flex items-center gap-4 lg:gap-8 text-slate-600">
            <Link href="/" className="hover:text-slate-800 transition-colors">Home</Link>
            <Link href="/shop" className="hover:text-slate-800 transition-colors">Shop</Link>
            <Link href="/stores" className="hover:text-slate-800 transition-colors">Stores</Link>
            <Link href="/creators" className="hover:text-slate-800 transition-colors">Creators</Link>
            <Link href="/agriculture" className="hover:text-slate-800 transition-colors">Agriculture</Link>
            <Link href="/education" className="hover:text-slate-800 transition-colors">Education</Link>
            <Link href="/resources" className="hover:text-slate-800 transition-colors">Resources</Link>
            <Link href="/explore" className="hover:text-slate-800 transition-colors">Explore</Link>

            {/* Rentals Link */}
            <Link href="/rentals" className="hover:text-slate-800 transition-colors">
              Rentals
            </Link>

            {/* Services Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => handleDropdown('services')}
              onMouseLeave={handleDropdownLeave}
            >
              <button className="flex items-center gap-1 hover:text-slate-800">
                Services
                <ChevronDown size={16} className={`transition-transform ${activeDropdown === 'services' ? 'rotate-180' : ''}`} />
              </button>
              {activeDropdown === 'services' && (
                <div className="absolute top-full left-0 bg-white border border-slate-200 rounded-lg shadow-lg py-2 min-w-[200px] z-50">
                  <Link href="/services/in-house-training" className="block px-4 py-2 text-sm hover:bg-slate-50">In House Training Service</Link>
                  <Link href="/services/drama-festivals-training" className="block px-4 py-2 text-sm hover:bg-slate-50">Drama Festivals Training</Link>
                  <Link href="/services/music-festivals-training" className="block px-4 py-2 text-sm hover:bg-slate-50">Music Festivals Training</Link>
                  <Link href="/services/script-analysis" className="block px-4 py-2 text-sm hover:bg-slate-50">Script Analysis</Link>
                  <Link href="/services/dj-services" className="block px-4 py-2 text-sm hover:bg-slate-50">DJ Services</Link>
                  <Link href="/services/mc-services" className="block px-4 py-2 text-sm hover:bg-slate-50">MC Services</Link>
                  <Link href="/services/roadshows-services" className="block px-4 py-2 text-sm hover:bg-slate-50">Roadshows Services (Dance)</Link>
                </div>
              )}
            </div>

            {/* Contact Dropdown */}
            <div
              className="relative inline-block"
              onMouseEnter={() => handleDropdown('contact')}
              onMouseLeave={handleDropdownLeave}
            >
              <button className="flex items-center gap-1 hover:text-slate-800">
                Contact
                <ChevronDown size={16} className={`transition-transform ${activeDropdown === 'contact' ? 'rotate-180' : ''}`} />
              </button>
              {activeDropdown === 'contact' && (
                <div className="absolute top-full left-0 bg-white border border-slate-200 rounded-lg shadow-lg py-2 min-w-[220px] z-50">
                  <a href="https://wa.me/254719802774" target="_blank" rel="noopener noreferrer" className="block px-4 py-2 text-sm hover:bg-slate-50">Admin</a>
                  <a href="https://vt.tiktok.com/ZSxpXUXkr/" target="_blank" rel="noopener noreferrer" className="block px-4 py-2 text-sm hover:bg-slate-50">TikTok</a>
                  <a href="https://www.instagram.com/nexaofficialcreativearts" target="_blank" rel="noopener noreferrer" className="block px-4 py-2 text-sm hover:bg-slate-50">Instagram</a>
                  <a href="https://x.com/nexaofficial203" target="_blank" rel="noopener noreferrer" className="block px-4 py-2 text-sm hover:bg-slate-50">Twitter</a>
                  <a href="https://www.facebook.com/profile.php?id=61589350780519" target="_blank" rel="noopener noreferrer" className="block px-4 py-2 text-sm hover:bg-slate-50">Facebook</a>
                  <a href="https://wa.me/254140246624" target="_blank" rel="noopener noreferrer" className="block px-4 py-2 text-sm hover:bg-slate-50">Customer Support</a>
                </div>
              )}
            </div>

            {/* Genres Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => handleDropdown('genres')}
              onMouseLeave={handleDropdownLeave}
            >
              <button className="flex items-center gap-1 hover:text-slate-800">
                Genres
                <ChevronDown size={16} className={`transition-transform ${activeDropdown === 'genres' ? 'rotate-180' : ''}`} />
              </button>
              {activeDropdown === 'genres' && (
                <div className="absolute top-full left-0 bg-white border border-slate-200 rounded-lg shadow-lg py-2 min-w-[200px] z-50">
                  <Link href="/explore?category=DRAMA_AND_THEATER" className="block px-4 py-2 text-sm hover:bg-slate-50">Drama and Theatre</Link>
                  <Link href="/explore?category=MUSIC" className="block px-4 py-2 text-sm hover:bg-slate-50">Music</Link>
                  <Link href="/explore?category=DANCE" className="block px-4 py-2 text-sm hover:bg-slate-50">Dance</Link>
                  <Link href="/explore?category=FILM_AND_MEDIA" className="block px-4 py-2 text-sm hover:bg-slate-50">Film and Media</Link>
                  <Link href="/explore?category=LIVE_ENTERTAINMENT" className="block px-4 py-2 text-sm hover:bg-slate-50">Live Entertainment</Link>
                  <Link href="/explore?category=COACHING_AND_MASTERCLASSES" className="block px-4 py-2 text-sm hover:bg-slate-50">Coaching and Masterclasses</Link>
                </div>
              )}
            </div>

            <Link
              href="/search"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-orange-50 hover:bg-orange-100 text-orange-600 font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-sm border border-orange-100/40"
            >
              <Search size={13} className="stroke-[2.5]" />
              Search Pro
            </Link>

            {/* Search Form (Original legacy search field) */}
            <form
              onSubmit={handleSearch}
              className="hidden xl:flex items-center w-full max-w-[200px] text-xs gap-2 bg-slate-100 px-3 py-1.5 rounded-full border border-transparent focus-within:border-slate-300 transition-all"
            >
              <Search size={14} className="text-slate-400 shrink-0" />
              <input
                className="w-full bg-transparent outline-none placeholder-slate-400 py-0.5"
                type="text"
                placeholder="Search products"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                required
              />
            </form>

            {/* Cart link with badge */}
            <Link href="/cart" className="relative flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors">
              <ShoppingCart size={18} />
              Cart
              <span className="absolute -top-1 left-3 text-[8px] text-white bg-orange-500 size-3.5 rounded-full flex items-center justify-center">
                {cartCount}
              </span>
            </Link>

            {user?.publicMetadata?.role === 'VENDOR' && (
              <Link href="/store/withdrawals" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors">
                <Wallet size={18} />
                Request Payment
              </Link>
            )}

            {user ? (
              <>
                <NotificationsBell />
                <Link href="/messages" className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors">
                  <MessageCircle size={18} />
                  Messages
                </Link>
              </>
            ) : null}

            {!user ? (
              <button
                type="button"
                onClick={() => { if (!isLoaded) return; openSignIn({ redirectUrl: window.location.href }); }}
                className="px-8 py-2 bg-orange-500 hover:bg-orange-600 transition text-white rounded-full"
              >
                Login
              </button>
            ) : (
              <UserButton>
                <UserButton.MenuItems>
                  <UserButton.Action labelIcon={<Package size={16}/>} label="My orders" onClick={() => router.push('/orders')}/>
                </UserButton.MenuItems>
              </UserButton>
            )}
          </div>
        </div>
      </div>
      <hr className="border-gray-300" />
    </nav>
  )
}

export default Navbar
