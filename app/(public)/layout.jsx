'use client'
import Banner from "@/components/Banner";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StoreProvider from "@/app/StoreProvider";

export default function PublicLayout({ children }) {

    return (
        <StoreProvider>
            <Banner />
            <Navbar />
            {children}
            <Footer />
        </StoreProvider>
    );
}
