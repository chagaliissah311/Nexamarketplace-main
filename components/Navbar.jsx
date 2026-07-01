'use client'
import { Search, ShoppingCart, Package, MessageCircle, ChevronDown, Wallet } from "lucide-react"; 
import Link from "next/link";
import NotificationsBell from './NotificationsBell'
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSelector } from "react-redux";
import { useUser, useClerk, UserButton } from "@clerk/nextjs";

const Navbar = () => {
  const { isLoaded, user } = useUser();
  const { openSignIn } = useClerk();
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [activeDropdown, setActiveDropdown] = useState('');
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

          <Link href="/" className="relative text-4xl font-semibold text-slate-700">
            <span className="text-green-600">Nexa</span>marketplace
            <span className="text-green-600 text-5xl leading-0">.</span>
            <p className="absolute text-xs font-semibold -top-1 -right-8 px-3 p-0.5 rounded-full flex items-center gap-2 text-white bg-green-500">
              plus
            </p>
          </Link>

          {/* Desktop Menu */}
          <div className="hidden sm:flex items-center gap-4 lg:gap-8 text-slate-600">
            <Link href="/" className="hover:text-slate-800 transition-colors">Home</Link>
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
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-600 font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-sm border border-indigo-100/40"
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
              <span className="absolute -top-1 left-3 text-[8px] text-white bg-slate-600 size-3.5 rounded-full flex items-center justify-center">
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
                onClick={() => {
                  if (!isLoaded) return;
                  openSignIn({ redirectUrl: window.location.href });
                }}
                className="px-8 py-2 bg-indigo-500 hover:bg-indigo-600 transition text-white rounded-full"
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

export default Navbar;