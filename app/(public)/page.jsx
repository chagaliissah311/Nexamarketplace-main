import BestSelling from "@/components/BestSelling";
import Hero from "@/components/Hero";
import Newsletter from "@/components/Newsletter";
import OurSpecs from "@/components/OurSpec";
import EntertainmentGenres from "@/components/EntertainmentGenres";
import AdminRedirect from "@/components/AdminRedirect";

export default function Home() {
    return (
        <div>
            <AdminRedirect />
            <Hero />
            <EntertainmentGenres />
            <BestSelling />
            <OurSpecs />
            <Newsletter />
        </div>
    );
}
