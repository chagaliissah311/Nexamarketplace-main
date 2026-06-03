'use client'
import { Search, ShoppingCart, Package, ChevronDown } from "lucide-react"; 
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSelector } from "react-redux";
import { useUser, useClerk, UserButton } from "@clerk/nextjs";

const Navbar = () => {
    const { user } = useUser();
    const { openSignIn } = useClerk();
    const router = useRouter();

    const [search, setSearch] = useState('');
    const [activeDropdown, setActiveDropdown] = useState('');
    const cartCount = useSelector(state => state.cart.total);

    const handleDropdown = (name) => {
        setActiveDropdown(prev => prev === name ? '' : name);
    };

    const handleSearch = (e) => {
        e.preventDefault();
        router.push(`/explore?search=${search}`); 
    }

    return (
        <nav className="relative bg-white">
            <div className="mx-6">
                <div className="flex items-center justify-between max-w-7xl mx-auto py-4 transition-all">

                    <Link href="/" className="relative text-4xl font-semibold text-slate-700">
                        <span className="text-green-600">Nexa</span>marketplace<span className="text-green-600 text-5xl leading-0">.</span>
                        <p className="absolute text-xs font-semibold -top-1 -right-8 px-3 p-0.5 rounded-full flex items-center gap-2 text-white bg-green-500">
                            plus
                        </p>
                    </Link>

                    {/* Desktop Menu */}
                    <div className="hidden sm:flex items-center gap-4 lg:gap-8 text-slate-600">
                        <Link href="/">Home</Link>
                        <Link href="/explore">Explore</Link>

                        {/* Services Dropdown */}
                        <div className="relative">
                            <button
                                onClick={() => handleDropdown('services')}
                                className="flex items-center gap-1 hover:text-slate-800"
                            >
                                Services
                                <ChevronDown size={16} className={`transition-transform ${activeDropdown === 'services' ? 'rotate-180' : ''}`} />
                            </button>
                            {activeDropdown === 'services' && (
                                <div className="absolute top-full left-0 mt-2 bg-white border border-slate-200 rounded-lg shadow-lg py-2 min-w-[200px] z-50">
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
                        <div className="relative inline-block group">
                            <button
                                onClick={() => handleDropdown('contact')}
                                className="flex items-center gap-1 hover:text-slate-800"
                            >
                                Contact
                                <ChevronDown size={16} className={`transition-transform ${activeDropdown === 'contact' ? 'rotate-180' : ''}`} />
                            </button>
                            {activeDropdown === 'contact' && (
                                <div className="absolute top-full left-0 mt-2 bg-white border border-slate-200 rounded-lg shadow-lg py-2 min-w-[220px] z-50">
                                    <Link href="https://wa.me/254719802774" className="block px-4 py-2 text-sm hover:bg-slate-50">Admin</Link>
                                    <Link href="https://vt.tiktok.com/ZSxpXUXkr/" className="block px-4 py-2 text-sm hover:bg-slate-50"> TikTok</Link>
                                    <Link href="https://www.instagram.com/nexaofficialcreativearts?utm_source=qr&igsh=bHJlaXp6em9ta2Mx" className="block px-4 py-2 text-sm hover:bg-slate-50"> Instagram</Link>
                                    <Link href="https://x.com/nexaofficial203" className="block px-4 py-2 text-sm hover:bg-slate-50"> Twitter</Link>
                                    <Link href="https://www.facebook.com/profile.php?id=61589350780519&mibextid=rS40aB7S9Ucbxw6v" className="block px-4 py-2 text-sm hover:bg-slate-50">Facebook</Link>
                                      <Link href="https://wa.me/254140246624" className="block px-4 py-2 text-sm hover:bg-slate-50">Customer Support</Link>
                                </div>
                            )}
                        </div>

                        {/* Genres Dropdown */}
                        <div className="relative">
                            <button
                                onClick={() => handleDropdown('genres')}
                                className="flex items-center gap-1 hover:text-slate-800"
                            >
                                Genres
                                <ChevronDown size={16} className={`transition-transform ${activeDropdown === 'genres' ? 'rotate-180' : ''}`} />
                            </button>
                            {activeDropdown === 'genres' && (
                                <div className="absolute top-full left-0 mt-2 bg-white border border-slate-200 rounded-lg shadow-lg py-2 min-w-[200px] z-50">
                                    <Link href="/explore?category=DRAMA_AND_THEATER" className="block px-4 py-2 text-sm hover:bg-slate-50">Drama and Theatre</Link>
                                    <Link href="/explore?category=MUSIC" className="block px-4 py-2 text-sm hover:bg-slate-50">Music</Link>
                                    <Link href="/explore?category=DANCE" className="block px-4 py-2 text-sm hover:bg-slate-50">Dance</Link>
                                    <Link href="/explore?category=FILM_AND_MEDIA" className="block px-4 py-2 text-sm hover:bg-slate-50">Film and Media</Link>
                                    <Link href="/explore?category=LIVE_ENTERTAINMENT" className="block px-4 py-2 text-sm hover:bg-slate-50">Live Entertainment</Link>
                                    <Link href="/explore?category=COACHING_AND_MASTERCLASSES" className="block px-4 py-2 text-sm hover:bg-slate-50">Coaching and Masterclasses</Link>
                                </div>
                            )}
                        </div>

                        {/* OPTIMIZED SEARCH CONTAINER */}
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

                        <Link href="/cart" className="relative flex items-center gap-2 text-slate-600">
                            <ShoppingCart size={18} />
                            Cart
                            <button className="absolute -top-1 left-3 text-[8px] text-white bg-slate-600 size-3.5 rounded-full">{cartCount}</button>
                        </Link>
                        
                        {!user ? (
                            <button onClick={openSignIn} className="px-8 py-2 bg-indigo-500 hover:bg-indigo-600 transition text-white rounded-full">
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

                    {/* Mobile User Button */}
                    <div className="sm:hidden">
                        {user ? (
                            <UserButton>
                                <UserButton.MenuItems>
                                    <UserButton.Action labelIcon={<ShoppingCart size={16}/>} label="Cart" onClick={() => router.push('/cart')}/>
                                    <UserButton.Action labelIcon={<Package size={16}/>} label="My orders" onClick={() => router.push('/orders')}/>
                                </UserButton.MenuItems>
                            </UserButton>
                        ) : (
                            <button onClick={openSignIn} className="px-7 py-1.5 bg-indigo-500 hover:bg-indigo-600 text-sm transition text-white rounded-full">
                                Login
                            </button> 
                        )}
                    </div>
                </div>
            </div>
            <hr className="border-gray-300" />
        </nav>
    )
}

export default Navbar;