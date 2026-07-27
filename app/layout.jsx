// app/layout.jsx
import "./globals.css"; 
import { initSentry } from "@/lib/sentry"; 
import { ClerkProvider } from '@clerk/nextjs'; // ✅ Fixed import path

initSentry(); 

const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY; 
const secretKey = process.env.CLERK_SECRET_KEY; 
const hasClerkConfig = Boolean(publishableKey && secretKey); 

export const metadata = { 
  title: "NexaAfrica. - service one click away",
  description: "NexaAfrica. - service one click away. Discover a world of entertainment at your fingertips. Explore our marketplace for concerts, singing, drama, events, and more. Find the best deals and exclusive offers from top vendors. Join us today and experience the ultimate entertainment shopping destination.",
}; 

const AppContent = ({ children }) => (
  <div>{children}</div>
);

export default function RootLayout({ children }) {
  if (!hasClerkConfig) {
    return (
      <html lang="en">
        <body className="antialiased">
          <AppContent>{children}</AppContent>
        </body>
      </html>
    );
  }

  return (
    <ClerkProvider publishableKey={publishableKey}>
      <html lang="en">
        <body className="antialiased">
          <AppContent>{children}</AppContent>
        </body>
      </html>
    </ClerkProvider>
  );
}
