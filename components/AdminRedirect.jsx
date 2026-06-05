'use client'

import { useEffect } from "react"
import { useUser } from "@clerk/nextjs"
import { useRouter } from "next/navigation"

export default function AdminRedirect() {
    const { isLoaded, isSignedIn } = useUser()
    const router = useRouter()

    useEffect(() => {
        if (!isLoaded || !isSignedIn) return

        let cancelled = false

        const checkAndRedirect = async () => {
            try {
                const res = await fetch('/api/admin')
                if (!res.ok) return
                const data = await res.json()
                if (data.isAdmin && !cancelled) {
                    router.push('/admin')
                }
            } catch (error) {
                // silently ignore
            }
        }

        checkAndRedirect()

        return () => {
            cancelled = true
        }
    }, [isLoaded, isSignedIn, router])

    return null
}
