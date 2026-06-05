'use client'
import { useEffect, useState } from "react"
import Loading from "../Loading"
import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"
import { useAuth } from "@clerk/nextjs"
import AdminNavbar from "./AdminNavbar"
import AdminSidebar from "./AdminSidebar"

const AdminLayout = ({ children }) => {

    const { isLoaded, isSignedIn } = useAuth()
    const [isAdmin, setIsAdmin] = useState(false)
    const [loading, setLoading] = useState(true)



    const checkAdminRole = async () => {
        setLoading(true)
        if (!isLoaded || !isSignedIn) {
            setLoading(false)
            return
        }

        try {
            const res = await fetch("/api/admin")
            const contentType = res.headers.get("content-type")
            if (!contentType || !contentType.includes("application/json")) {
                console.error("Expected JSON but received non-JSON from /api/admin")
                setLoading(false)
                return
            }
            const data = await res.json()
            if (res.ok && data.isAdmin) {
                setIsAdmin(true)
            }
        } catch (error) {
            console.error("Admin check error:", error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        checkAdminRole()
    }, [isLoaded, isSignedIn])

    if (!isLoaded || loading) {
        return <Loading />
    }

    if (!isSignedIn) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center text-center px-6">
                <h1 className="text-2xl sm:text-4xl font-semibold text-slate-400">Please sign in to access the admin panel</h1>
                <Link href="/" className="bg-slate-700 text-white flex items-center gap-2 mt-8 p-2 px-6 max-sm:text-sm rounded-full">
                    Go to home <ArrowRightIcon size={18} />
                </Link>
            </div>
        )
    }

    if (!isAdmin) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center text-center px-6">
                <h1 className="text-2xl sm:text-4xl font-semibold text-slate-400">You are not authorized to access this page</h1>
                <p className="text-slate-400 mt-4">
                    Your account does not have admin privileges.
                </p>
                <Link href="/" className="bg-slate-700 text-white flex items-center gap-2 mt-8 p-2 px-6 max-sm:text-sm rounded-full">
                    Go to home <ArrowRightIcon size={18} />
                </Link>
            </div>
        )
    }

    return (
        <div className="flex flex-col h-screen">
            <AdminNavbar />
            <div className="flex flex-1 items-start h-full overflow-y-scroll no-scrollbar">
                <AdminSidebar />
                <div className="flex-1 h-full p-5 lg:pl-12 lg:pt-12 overflow-y-scroll">
                    {children}
                </div>
            </div>
        </div>
    )
}

export default AdminLayout