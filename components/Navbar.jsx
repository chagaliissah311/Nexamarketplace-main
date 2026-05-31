'use client'
import { Search, ShoppingCart, Package } from "lucide-react"; 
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
    const cartCount = useSelector(state => state.cart.total);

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
                        <Link href="/services">Services</Link>
                        <Link href="/">Contact</Link>
                        {/* UPDATE: Added anchor tag selector link destination */}
                        <Link href="#genres-section">Genres</Link>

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