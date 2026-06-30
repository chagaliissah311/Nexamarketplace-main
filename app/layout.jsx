import "./globals.css";
import { initSentry } from "@/lib/sentry";
import { ClerkProvider } from "@clerk/nextjs";

initSentry();

export const metadata = {
    title: "Nexamarketplace. - service one click away",
    description: "Nexamarketplace. - service one click away. Discover a world of entertainment at your fingertips. Explore our marketplace for concerts, singing, drama, events, and more. Find the best deals and exclusive offers from top vendors. Join us today and experience the ultimate entertainment shopping destination.",
};

export default function RootLayout({ children }) {
    return (
        <ClerkProvider>
            <html lang="en">
                <body className="antialiased">{children}</body>
            </html>
        </ClerkProvider>
    );
}
