'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import StoreProvider from '@/app/StoreProvider'
import { Toaster } from 'react-hot-toast'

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
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const activate = () => setReady(true)

    if ('requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(activate)
      return () => window.cancelIdleCallback(handle)
    }

    const timeout = window.setTimeout(activate, 1200)
    return () => window.clearTimeout(timeout)
  }, [])

  return (
    <StoreProvider>
      <Toaster />
      {ready ? (
        <>
          <Banner />
          <Navbar />
          {children}
          <Footer />
        </>
      ) : (
        <>
          <div className="h-12 w-full bg-slate-100 animate-pulse" aria-hidden="true" />
          <header className="h-20 border-b border-slate-200 bg-white animate-pulse" aria-hidden="true" />
          <main className="min-h-[40vh] bg-white" aria-hidden="true" />
          <footer className="h-40 w-full bg-slate-100 animate-pulse" aria-hidden="true" />
        </>
      )}
    </StoreProvider>
  )
}
