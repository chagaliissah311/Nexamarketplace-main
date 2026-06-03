'use client'
import ProductDescription from "@/components/ProductDescription";
import ProductDetails from "@/components/ProductDetails";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import toast from "react-hot-toast";

export default function Product() {

    const { productId } = useParams();
    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchProduct = async () => {
        setLoading(true)
        setError("")
        try {
            const res = await fetch(`/api/product/retrieve?id=${encodeURIComponent(productId)}`)
            const text = await res.text()
            try {
                const data = JSON.parse(text)
                if (res.ok && data.product) {
                    setProduct(data.product)
                } else {
                    setError(data?.error || "Product not found")
                }
            } catch {
                console.error("Invalid JSON response")
                setError("Invalid server response")
            }
        } catch (err) {
            console.error("Product fetch error:", err)
            setError("Failed to load product details")
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        if (productId) {
            fetchProduct()
        }
        scrollTo(0, 0)
    }, [productId]);

    if (loading) return <Loading />

    if (error) {
        return (
            <div className="mx-6 mt-20">
                <div className="max-w-7xl mx-auto">
                    <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-center">
                        <p className="text-red-700 font-medium">{error}</p>
                        <button
                            onClick={fetchProduct}
                            className="mt-4 rounded-md bg-red-600 px-4 py-2 text-white hover:bg-red-700"
                        >
                            Retry
                        </button>
                    </div>
                </div>
            </div>
        )
    }

    if (!product) {
        return (
            <div className="mx-6 mt-20">
                <div className="max-w-7xl mx-auto">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center">
                        <p className="text-slate-700 font-medium">Product not found</p>
                        <p className="mt-2 text-sm text-slate-500">The product you are looking for does not exist or has been removed.</p>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="mx-6">
            <div className="max-w-7xl mx-auto">

                {/* Breadcrums */}
                <div className="  text-gray-600 text-sm mt-8 mb-5">
                    Home / Products / {product?.category?.replace(/_/g, ' ')}
                </div>

                {/* Product Details */}
                {product && (<ProductDetails product={product} />)}

                {/* Description & Reviews */}
                {product && (<ProductDescription product={product} />)}
            </div>
        </div>
    );
}