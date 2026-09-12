'use client';

import { ClerkProvider } from '@clerk/nextjs';
import { ui } from '@clerk/ui';

export default function ClerkBootstrap({ publishableKey, children }) {
  return (
    <ClerkProvider ui={ui} {...(publishableKey ? { publishableKey } : {})}>
      {children}
    </ClerkProvider>
  );
}
