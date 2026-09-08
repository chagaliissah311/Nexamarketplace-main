'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import StoreProvider from '@/app/StoreProvider'

const ToastContainer = dynamic(() => import('react-hot-toast').then((module) => module.Toaster), {
  ssr: false,
})

const Banner = dynamic(() => import('@/components/Banner'), {
  ssr: false,
  loading: () => <div className="h-12 w-full bg-slate-100" aria-label="Loading banner" />,
})

const Navbar = dynamic(() => import('@/components/Navbar'), {
  ssr: false,
  loading: () => <header className="h-20 border-b border-slate-200 bg-white" aria-label="Loading navigation" />,
})

const Footer = dynamic(() => import('@/components/Footer'), {
  ssr: false,
  loading: () => <footer className="h-40 w-full bg-slate-100" aria-label="Loading footer" />,
})

export default function PublicLayoutClient({ children }) {
  const [showDeferredFooter, setShowDeferredFooter] = useState(false)

  useEffect(() => {
    const showFooter = () => setShowDeferredFooter(true)

    if ('requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(showFooter, { timeout: 2000 })
      return () => window.cancelIdleCallback(handle)
    }

    const timeout = window.setTimeout(showFooter, 2000)
    return () => window.clearTimeout(timeout)
  }, [])

  return (
    <StoreProvider>
      <ToastContainer />
      <Banner />
      <Navbar />
      {children}
      {showDeferredFooter ? <Footer /> : null}
    </StoreProvider>
  )
}
