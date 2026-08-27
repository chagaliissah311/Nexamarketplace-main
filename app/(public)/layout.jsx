'use client'
import Banner from "@/components/Banner";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ClientLayoutShell from "@/components/ClientLayoutShell";

export default function PublicLayout({ children }) {

    return (
        <ClientLayoutShell>
            <Banner />
            <Navbar />
            {children}
            <Footer />
        </ClientLayoutShell>
    );
}
