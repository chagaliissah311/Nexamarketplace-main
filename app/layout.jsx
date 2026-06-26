import { Outfit } from "next/font/google";
import { Toaster } from "react-hot-toast";
import StoreProvider from "./StoreProvider";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { initSentry } from "@/lib/sentry";

initSentry();

const outfit = Outfit({ subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata = {
    title: "Nexamarketplace. - service one click away",
    description: "Nexamarketplace. - service one click away. Discover a world of entertainment at your fingertips. Explore our marketplace for concerts, singing, drama, events, and more. Find the best deals and exclusive offers from top vendors. Join us today and experience the ultimate entertainment shopping destination.",
};

export default function RootLayout({ children }) {
    return (
        <ClerkProvider>
        <html lang="en">
            <body className={`${outfit.className} antialiased`}>
                <StoreProvider>
                    <Toaster />
                    {children}
                </StoreProvider>
            </body>
        </html>
        </ClerkProvider>
    );
}
