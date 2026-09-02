// app/layout.jsx
import "./globals.css"; 
import { initSentry } from "@/lib/sentry"; 
import { ClerkProvider } from '@clerk/nextjs';
import { ui } from '@clerk/ui';
import WebVitals from '@/components/WebVitals';

initSentry(); 

const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY;

export const metadata = {
  title: "NexaAfriqa — Shop, Book, Learn and Connect Across Kenya",
  description: "Discover verified sellers, local services, rentals, creators, and learning resources in one trusted Kenyan marketplace.",
};

export default function RootLayout({ children }) {
  return (
    <ClerkProvider
      publishableKey={publishableKey || undefined}
      ui={ui}
    >
      <html lang="en">
        <body className="antialiased">
          <WebVitals />
          <div>{children}</div>
        </body>
      </html>
    </ClerkProvider>
  );
}
