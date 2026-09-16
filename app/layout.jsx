// app/layout.jsx
import "./globals.css"; 
import { initSentry } from "@/lib/sentry"; 
import WebVitals from '@/components/WebVitals';
import { ClerkProvider } from '@clerk/nextjs';

initSentry(); 

const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY;

export const metadata = {
  title: "NexaAfriqa — Shop, Book, Learn and Connect Across Kenya",
  description: "Discover verified sellers, local services, rentals, creators, and learning resources in one trusted Kenyan marketplace.",
};

export default function RootLayout({ children }) {
  return (
    // Load Clerk's prebuilt UI when a sign-in or account component mounts.
    // Public visitors only need the session SDK during the initial render.
    <ClerkProvider prefetchUI={false} {...(publishableKey ? { publishableKey } : {})}>
      <html lang="en">
        <body className="antialiased">
          <WebVitals />
          <div>{children}</div>
        </body>
      </html>
    </ClerkProvider>
  );
}
