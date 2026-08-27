'use client'
import Link from "next/link"

const StoreNavbar = ({ storeType = "GENERAL" }) => {


    return (
        <div className="flex items-center justify-between px-12 py-3 border-b border-slate-200 transition-all">
            <Link href="/" className="relative text-4xl font-semibold text-slate-700">
                <span className="text-slate-800">Nexa</span> <span className="text-slate-500">Store</span>
            </Link>
            <div className="flex items-center gap-3">
                <p>Hi, {storeType === "RENTALS" ? "Landlord" : "Seller"}</p>
            </div>
        </div>
    )
}

export default StoreNavbar
