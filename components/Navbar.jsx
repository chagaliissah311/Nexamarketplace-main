'use client'
import { Search, ShoppingCart, Package, MessageCircle, ChevronDown, Wallet, Menu, X, AlertTriangle, CalendarDays, UserCheck, ShieldCheck } from "lucide-react";
import Link from "next/link";
import NotificationsBell from './NotificationsBell'
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useUser, UserButton } from "@clerk/nextjs";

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
  const { user } = useUser();
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [activeDropdown, setActiveDropdown] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileServicesOpen, setMobileServicesOpen] = useState(false);
  const [mobileContactOpen, setMobileContactOpen] = useState(false);
  const [mobileGenresOpen, setMobileGenresOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const cartCount = useSelector(state => state.cart.total);
  const isPublishingAccount = ['VENDOR', 'CONTRIBUTOR'].includes(user?.publicMetadata?.role);

  useEffect(() => {
    setIsAdmin(false);
    if (!user) return;
    const controller = new AbortController();
    fetch('/api/admin/access', { cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => setIsAdmin(Boolean(data?.isAdmin)))
      .catch(error => { if (error.name !== 'AbortError') setIsAdmin(false); });
    return () => controller.abort();
  }, [user]);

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
          <Link href="/" prefetch={false} className="relative flex items-center gap-2 text-slate-700">
            <span className="relative text-4xl font-semibold leading-none">
              NexaAfriqa
              <span className="text-green-600 text-5xl leading-0">.</span>
            </span>
            <span className="hidden rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-700 sm:inline-flex">Marketplace</span>
          </Link>

          <form onSubmit={handleSearch} className="mx-6 hidden min-w-0 max-w-xl flex-1 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 transition focus-within:border-emerald-500 focus-within:bg-white xl:flex">
            <Search size={17} className="shrink-0 text-slate-400" />
            <input
              type="search"
              aria-label="Search everything on NexaAfriqa"
              className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              placeholder="Search anything: DJs around Eldoret"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <button type="submit" className="shrink-0 rounded-full bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800">Search</button>
          </form>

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

              <Link href="/about" prefetch={false} className="text-sm font-medium text-slate-600 hover:text-slate-800 transition-colors">
                About us
              </Link>
              <Link href="/recover-tickets" prefetch={false} className="text-sm font-medium text-slate-600 hover:text-slate-800 transition-colors">
                Recover tickets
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

              {isAdmin && <Link href="/admin" prefetch={false} className="inline-flex items-center gap-2 text-slate-600 transition-colors hover:text-slate-800"><ShieldCheck size={18}/>Admin panel</Link>}

              {!user ? (
                <Link
                  href="/sign-in"
                  prefetch={false}
                  className="px-5 py-2 bg-orange-700 hover:bg-orange-800 transition text-white rounded-full text-sm"
                >
                  Login
                </Link>
              ) : (
                <UserButton>
                  <UserButton.MenuItems>
                    <UserButton.Action labelIcon={<UserCheck size={16}/>} label="My auditions" onClick={() => router.push('/auditions')} />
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
                    placeholder="Search anything: DJs around Eldoret"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </form>

                <MobileLink href="/" close={() => setMobileOpen(false)}>Home</MobileLink>
                <MobileLink href="/about" close={() => setMobileOpen(false)}>About NexaAfriqa</MobileLink>
                <MobileLink href="/recover-tickets" close={() => setMobileOpen(false)}>Recover tickets</MobileLink>
                <MobileLink href="/auditions" close={() => setMobileOpen(false)}>My auditions</MobileLink>
                {isAdmin && <MobileLink href="/admin" close={() => setMobileOpen(false)}><ShieldCheck size={18}/>Admin panel</MobileLink>}

                <div className="border-t border-slate-100 pt-3 mt-3">
                  <button
                    onClick={() => setMobileServicesOpen(prev => !prev)}
                    className="flex items-center justify-between w-full px-3 py-2.5 text-slate-600 hover:bg-slate-50 rounded-lg transition text-sm"
                  >
                    Browse
                    <ChevronDown size={16} className={`transition-transform ${mobileServicesOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {mobileServicesOpen && (
                    <div className="pl-4 space-y-0.5 mt-2">
                      <MobileLink href="/shop" close={() => setMobileOpen(false)}>Marketplace</MobileLink>
                      <MobileLink href="/stores" close={() => setMobileOpen(false)}>Verified stores</MobileLink>
                      <MobileLink href="/rentals" close={() => setMobileOpen(false)}>Rentals</MobileLink>
                      <MobileLink href="/explore" close={() => setMobileOpen(false)}>Services and talent</MobileLink>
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
                    Community & learning
                    <ChevronDown size={16} className={`transition-transform ${mobileGenresOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {mobileGenresOpen && (
                    <div className="pl-4 space-y-0.5 mt-2">
                      <MobileLink href="/creators" close={() => setMobileOpen(false)}>Creators</MobileLink>
                      <MobileLink href="/votes" close={() => setMobileOpen(false)}>Live voting</MobileLink>
                      <MobileLink href="/study" close={() => setMobileOpen(false)}>Study hub</MobileLink>
                      <MobileLink href="/resources" close={() => setMobileOpen(false)}>Community resources</MobileLink>
                      <MobileLink href="/join-contributor" close={() => setMobileOpen(false)}>Become a contributor</MobileLink>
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
                    <MobileLink href="/services/bookings" close={() => setMobileOpen(false)}>
                      <div className="flex items-center gap-2">
                        <CalendarDays size={18} />
                        Service bookings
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
                    <Link
                      href="/sign-in"
                      prefetch={false}
                      onClick={() => setMobileOpen(false)}
                      className="w-full px-4 py-2.5 bg-orange-700 hover:bg-orange-800 transition text-white rounded-full text-sm"
                    >
                      Login
                    </Link>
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
