'use client'
import ProductDescription from "@/components/ProductDescription";
import ProductDetails from "@/components/ProductDetails";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";

export default function Product() {

    const { productId } = useParams();
    const [product, setProduct] = useState();
    const [loading, setLoading] = useState(true);

    const fetchProduct = async () => {
        setLoading(true)
        try {
            const res = await fetch(`/api/product/retrieve?id=${encodeURIComponent(productId)}`)
            const text = await res.text()
            try {
                const data = JSON.parse(text)
                if (res.ok && data.product) {
                    setProduct(data.product)
                }
            } catch {
                console.error("Invalid JSON response")
            }
        } catch (error) {
            console.error("Product fetch error:", error)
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