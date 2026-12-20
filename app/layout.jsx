// app/layout.jsx
import "./globals.css"; 
import { initSentry } from "@/lib/sentry"; 
import WebVitals from '@/components/WebVitals';
import { ClerkProvider } from '@clerk/nextjs';
import { createShareMetadata, siteBaseUrl } from "@/lib/shareMetadata";

initSentry(); 

const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY;

export const metadata = {
  metadataBase: siteBaseUrl,
  ...createShareMetadata({
    title: "NexaAfriqa — Shop, Book, Learn and Connect Across Kenya",
    description: "Discover verified sellers, local services, rentals, creators, and learning resources in one trusted Kenyan marketplace.",
    path: "/",
  }),
};

export default function RootLayout({ children }) {
  return (
    <ClerkProvider {...(publishableKey ? { publishableKey } : {})}>
      <html lang="en">
        <body className="antialiased">
          <WebVitals />
          <div>{children}</div>
        </body>
      </html>
    </ClerkProvider>
  );
}
