'use client'
import { Search, ShoppingCart, Package, MessageCircle, ChevronDown, Wallet, Menu, X, AlertTriangle, CalendarDays, UserCheck } from "lucide-react";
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
      prefetch={false}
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
  const isPublishingAccount = ['VENDOR', 'CONTRIBUTOR'].includes(user?.publicMetadata?.role);

  const handleDropdown = (name) => setActiveDropdown(name);
  const handleDropdownLeave = () => setActiveDropdown('');
  const handleSearch = (e) => {
    e.preventDefault();
    const query = search.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : '/search');
    setMobileOpen(false);
  }

  return (
    <nav className="relative bg-white">
      <div className="mx-6">
        <div className="flex items-center justify-between max-w-7xl mx-auto py-4 transition-all">

          {/* Logo */}
          <Link href="/" prefetch={false} className="relative text-4xl font-semibold text-slate-700">
            NexaAfriqa
            <span className="text-green-600 text-5xl leading-0">.</span>
            <p className="absolute text-xs font-semibold -top-1 -right-8 px-3 p-0.5 rounded-full flex items-center gap-2 text-white bg-green-500">plus
            </p>
          </Link>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-4">
              <button
                onClick={() => setMobileOpen(prev => !prev)}
                className="flex items-center justify-center size-10 rounded-lg hover:bg-slate-100 transition"
                aria-label="Toggle sidebar menu"
              >
                {mobileOpen ? <X size={22} /> : <Menu size={22} />}
              </button>

              <Link href="/cart" prefetch={false} className="relative flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors">
                <ShoppingCart size={18} />
                <span className="text-sm font-medium">Cart</span>
                {cartCount > 0 && (
                  <span className="absolute -top-1 left-14 text-[8px] text-white bg-orange-500 size-3.5 rounded-full flex items-center justify-center">
                    {cartCount}
                  </span>
                )}
              </Link>

               {user?.publicMetadata?.role === 'VENDOR' && (
                 <Link href="/store/withdrawals" prefetch={false} className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors">
                   <Wallet size={18} />
                   Request Payment
                 </Link>
               )}

               {user?.publicMetadata?.role === 'CONTRIBUTOR' && (
                 <Link href="/contributor/payouts" prefetch={false} className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors">
                   <Wallet size={18} />
                   Contributor Payout
                 </Link>
               )}

               {!user?.publicMetadata?.role || user?.publicMetadata?.role === 'BUYER' ? (
                 <Link href="/study" prefetch={false} className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors">
                   Study Hub
                 </Link>
               ) : null}

              {user ? (
                <>
                  <NotificationsBell />
                  <Link href="/messages" prefetch={false} className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors">
                    <MessageCircle size={18} />
                    Messages
                  </Link>
                </>
              ) : null}

              {!user ? (
                <button
                  type="button"
                  onClick={() => { if (!isLoaded) return; openSignIn({ redirectUrl: window.location.href }); }}
                  className="px-5 py-2 bg-orange-500 hover:bg-orange-600 transition text-white rounded-full text-sm"
                >
                  Login
                </button>
              ) : (
                <UserButton>
                  <UserButton.MenuItems>
                    <UserButton.Action labelIcon={<Package size={16}/>} label="My orders" onClick={() => router.push('/orders')} />
                    <UserButton.Action labelIcon={<AlertTriangle size={16}/>} label="My disputes" onClick={() => router.push('/disputes')} />
                    <UserButton.Action labelIcon={<CalendarDays size={16}/>} label="Service bookings" onClick={() => router.push('/services/bookings')} />
                    {isPublishingAccount && <UserButton.Action labelIcon={<UserCheck size={16}/>} label="Verification" onClick={() => router.push('/verification')} />}
                  </UserButton.MenuItems>
                </UserButton>
              )}
            </div>

            <div className="sm:hidden">
              <button
                onClick={() => setMobileOpen(prev => !prev)}
                className="flex items-center justify-center size-10 rounded-lg hover:bg-slate-100 transition"
                aria-label="Toggle sidebar menu"
              >
                {mobileOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>

          {mobileOpen && (
            <div className="fixed inset-0 z-50">
              <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
              <div className="relative h-full w-72 bg-white p-4 overflow-y-auto shadow-2xl">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-lg font-semibold text-slate-900">Menu</span>
                  <button
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-center size-10 rounded-lg hover:bg-slate-100 transition"
                    aria-label="Close menu"
                  >
                    <X size={22} />
                  </button>
                </div>

                <form onSubmit={handleSearch} className="flex items-center gap-2 bg-slate-100 px-3 py-2 rounded-full mb-4">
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
               <MobileLink href="/study" close={() => setMobileOpen(false)}>Study Hub</MobileLink>
               <MobileLink href="/join-contributor" close={() => setMobileOpen(false)}>Contribute</MobileLink>
               <MobileLink href="/agriculture" close={() => setMobileOpen(false)}>Agriculture</MobileLink>
                <MobileLink href="/education" close={() => setMobileOpen(false)}>Education</MobileLink>
                <MobileLink href="/resources" close={() => setMobileOpen(false)}>Resources</MobileLink>
                <MobileLink href="/rentals" close={() => setMobileOpen(false)}>Rentals</MobileLink>

                <div className="border-t border-slate-100 pt-3 mt-3">
                  <button
                    onClick={() => setMobileServicesOpen(prev => !prev)}
                    className="flex items-center justify-between w-full px-3 py-2.5 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm"
                  >
                    Services
                    <ChevronDown size={16} className={`transition-transform ${mobileServicesOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {mobileServicesOpen && (
                    <div className="pl-4 space-y-0.5 mt-2">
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

                <div className="border-t border-slate-100 pt-3 mt-3">
                  <button
                    onClick={() => setMobileContactOpen(prev => !prev)}
                    className="flex items-center justify-between w-full px-3 py-2.5 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm"
                  >
                    Contact
                    <ChevronDown size={16} className={`transition-transform ${mobileContactOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {mobileContactOpen && (
                    <div className="pl-4 space-y-0.5 mt-2">
                      <a href="https://wa.me/254719802774" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">Admin</a>
                      <a href="https://vt.tiktok.com/ZSxpXUXkr/" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">TikTok</a>
                      <a href="https://www.instagram.com/nexaofficialcreativearts" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">Instagram</a>
                      <a href="https://x.com/nexaofficial203" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">Twitter</a>
                      <a href="https://www.facebook.com/profile.php?id=61589350780519" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">Facebook</a>
                      <a href="https://wa.me/254140246624" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block px-3 py-2 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm">Customer Support</a>
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-3 mt-3">
                  <button
                    onClick={() => setMobileGenresOpen(prev => !prev)}
                    className="flex items-center justify-between w-full px-3 py-2.5 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm"
                  >
                    Genres
                    <ChevronDown size={16} className={`transition-transform ${mobileGenresOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {mobileGenresOpen && (
                    <div className="pl-4 space-y-0.5 mt-2">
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
                 {user?.publicMetadata?.role === 'CONTRIBUTOR' && (
                   <MobileLink href="/contributor/payouts" close={() => setMobileOpen(false)}>
                     <div className="flex items-center gap-2">
                       <Wallet size={18} />
                       Contributor Payout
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
                    <MobileLink href="/disputes" close={() => setMobileOpen(false)}>
                      <div className="flex items-center gap-2">
                        <AlertTriangle size={18} />
                        My disputes
                      </div>
                    </MobileLink>
                    {isPublishingAccount && (
                      <MobileLink href="/verification" close={() => setMobileOpen(false)}>
                        <div className="flex items-center gap-2">
                          <UserCheck size={18} />
                          Verification
                        </div>
                      </MobileLink>
                    )}
                  </>
                ) : null}

                <div className="border-t border-slate-100 pt-2 mt-3">
                  {!user ? (
                    <button
                      type="button"
                      onClick={() => { if (isLoaded) { openSignIn({ redirectUrl: window.location.href }); setMobileOpen(false); } }}
                      className="w-full px-4 py-2.5 bg-orange-500 hover:bg-orange-600 transition text-white rounded-full text-sm"
                    >
                      Login
                    </button>
                  ) : (
                    <UserButton>
                      <UserButton.MenuItems>
                        <UserButton.Action labelIcon={<Package size={16} />} label="My orders" onClick={() => { router.push('/orders'); setMobileOpen(false); }} />
                        <UserButton.Action labelIcon={<AlertTriangle size={16} />} label="My disputes" onClick={() => { router.push('/disputes'); setMobileOpen(false); }} />
                      </UserButton.MenuItems>
                    </UserButton>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <hr className="border-gray-300" />
    </nav>
  )
}

export default Navbar
