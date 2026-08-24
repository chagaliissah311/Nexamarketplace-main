// app/layout.jsx
import "./globals.css"; 
import { initSentry } from "@/lib/sentry"; 
import { ClerkProvider } from '@clerk/nextjs'; // ✅ Fixed import path

initSentry(); 

const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (!publishableKey) {
  throw new Error("Missing NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
}

export const metadata = {
  title: "NexaAfriqa. - service one click away",
  description: "NexaAfriqa. - service one click away. Discover a world of entertainment at your fingertips. Explore our marketplace for concerts, singing, drama, events, and more. Find the best deals and exclusive offers from top vendors. Join us today and experience the ultimate entertainment shopping destination.",
};

export default function RootLayout({ children }) {
  return (
    <ClerkProvider publishableKey={publishableKey}>
      <html lang="en">
        <body className="antialiased">
          <div>{children}</div>
        </body>
      </html>
    </ClerkProvider>
  );
}
