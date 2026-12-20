import StoreLayout from "@/components/store/StoreLayout";

export const metadata = {
    title: "NexaAfriqa - Store Dashboard",
    description: "NexaAfriqa seller management dashboard.",
    robots: { index: false, follow: false, nocache: true },
};

export default function RootAdminLayout({ children }) {

    return (
        <>
            <StoreLayout>
                {children}
            </StoreLayout>
        </>
    );
}
