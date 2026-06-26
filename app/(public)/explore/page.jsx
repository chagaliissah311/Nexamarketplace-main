'use client'
import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import ProductCard from "@/components/ProductCard"
import { MoveLeftIcon } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import Loading from "@/components/Loading"

function ShopContent() {
    const searchParams = useSearchParams()
    const search = searchParams.get('search')
    const category = searchParams.get('category')
    const router = useRouter()
    
    const [products, setProducts] = useState([])
    const [loading, setLoading] = useState(true)

    const paramsKey = useMemo(() => JSON.stringify({ search, category }), [search, category])

    const fetchProducts = useCallback(async () => {
        setLoading(true)
        try {
            const url = `/api/products${search ? `?search=${encodeURIComponent(search)}` : ''}${category ? `${search ? '&' : '?'}category=${encodeURIComponent(category)}` : ''}`
            const res = await fetch(url)
            const text = await res.text()
            try {
                const data = JSON.parse(text)
                setProducts(data.products || [])
            } catch {
                clientLogger.error("Invalid JSON response")
                setProducts([])
            }
        } catch (error) {
            clientLogger.error("Products fetch error:", error)
            setProducts([])
        } finally {
            setLoading(false)
        }
    }, [search, category]);

    useEffect(() => {
        fetchProducts()
    }, [fetchProducts])

    if (loading) return <Loading />

    return (
        <div className="min-h-[70vh] mx-6">
            <div className=" max-w-7xl mx-auto">
                <h1 onClick={() => router.push('/explore')} className="text-2xl text-slate-500 my-6 flex items-center gap-2 cursor-pointer"> {search && <MoveLeftIcon size={20} />}  All <span className="text-slate-700 font-medium">Products</span></h1>
                <div className="grid grid-cols-2 sm:flex flex-wrap gap-6 xl:gap-12 mx-auto mb-32">
                    {products.map((product) => <ProductCard key={product.id} product={product} />)}
                </div>
            </div>
        </div>
    )
}

export default function Explore() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-500">Loading talent directory...</div>}>
            <ShopContent />
        </Suspense>
    );
}