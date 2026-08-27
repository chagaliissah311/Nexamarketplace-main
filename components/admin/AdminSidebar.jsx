'use client'

import { usePathname } from "next/navigation"
import {
  HomeIcon,
  ShieldCheckIcon,
  StoreIcon,
  TicketPercentIcon,
  ShoppingBasketIcon,
  Trash2Icon,
  ClipboardListIcon,
  Building2Icon,
  WalletIcon,
  MessageSquareIcon,
  AlertTriangleIcon,
  StarIcon,
  UsersIcon,
  BarChart3Icon,
  FileTextIcon,
  DownloadIcon,
  CalendarDaysIcon,
} from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { assets } from "@/assets/assets"

const AdminSidebar = () => {

    const pathname = usePathname()

    const sidebarLinks = [
        { name: 'Dashboard', href: '/admin', icon: HomeIcon },
        { name: 'Stores', href: '/admin/stores', icon: StoreIcon },
        { name: 'Verifications', href: '/admin/verifications', icon: ShieldCheckIcon },
        { name: 'Creators', href: '/admin/creators', icon: ShieldCheckIcon },
        { name: 'Contributors', href: '/admin/contributors', icon: UsersIcon },
        { name: 'Payouts', href: '/admin/payouts', icon: WalletIcon },
        { name: 'Orders', href: '/admin/orders', icon: ClipboardListIcon },
        { name: 'Disputes', href: '/admin/disputes', icon: AlertTriangleIcon },
        { name: 'Reviews', href: '/admin/reviews', icon: StarIcon },
        { name: 'Coupons', href: '/admin/coupons', icon: TicketPercentIcon  },
        { name: 'Add Product', href: '/admin/add-product', icon: ShoppingBasketIcon },
        { name: 'Manage Products', href: '/admin/manage-product', icon: Trash2Icon },
  { name: 'Manage Rentals', href: '/admin/manage-rentals', icon: Building2Icon },
  { name: 'Manage Polls', href: '/admin/polls', icon: CalendarDaysIcon },
  { name: 'Vote Revenue', href: '/admin/vote-revenue', icon: DownloadIcon },
  { name: 'Vote Audit Log', href: '/admin/vote-audit', icon: FileTextIcon },
  { name: 'Manage Votes', href: '/admin/votes', icon: BarChart3Icon },
]

    return (
        <div className="inline-flex h-full flex-col gap-5 border-r border-slate-200 sm:min-w-60">
            <div className="flex flex-col gap-3 justify-center items-center pt-8 max-sm:hidden">
                <Image className="w-14 h-14 rounded-full" src={assets.NEXA_LOGO} alt="" width={80} height={80} />
                <p className="text-slate-700">Hi, Nexa</p>
            </div>

            <div className="max-sm:mt-6">
                {
                    sidebarLinks.map((link, index) => (
                        <Link 
                            key={index} 
                            href={link.href} 
                            className={`relative flex items-center gap-3 text-slate-500 hover:bg-slate-50 p-2.5 transition ${pathname === link.href && 'bg-slate-100 sm:text-slate-600'}`}
                        >
                            <link.icon size={18} className="sm:ml-5" />
                            <p className="max-sm:hidden">{link.name}</p>
                            {pathname === link.href && <span className="absolute bg-green-500 right-0 top-1.5 bottom-1.5 w-1 sm:w-1.5 rounded-l"></span>}
                        </Link>
                    ))
                }
            </div>
        </div>
    )
}

export default AdminSidebar
