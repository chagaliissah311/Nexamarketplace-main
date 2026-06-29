'use client'

import { Toaster } from 'react-hot-toast'
import StoreProvider from '@/app/StoreProvider'

export default function ClientLayoutShell({ children }) {
  return (
    <StoreProvider>
      <Toaster />
      {children}
    </StoreProvider>
  )
}
