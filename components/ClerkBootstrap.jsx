'use client';

import { ClerkProvider } from '@clerk/nextjs';

export default function ClerkBootstrap({ publishableKey, children }) {
  return (
    <ClerkProvider {...(publishableKey ? { publishableKey } : {})}>
      {children}
    </ClerkProvider>
  );
}
