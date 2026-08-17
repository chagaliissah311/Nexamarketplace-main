import StoreLayout from "@/components/store/StoreLayout";

export const metadata = {
    title: "NexaAfriqa. - Store Dashboard",
    description: "NexaAfriqa. - Store Dashboard",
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
