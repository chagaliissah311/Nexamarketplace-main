'use client'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import ProductCard from "@/components/ProductCard"
import { MoveLeftIcon } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import Loading from "@/components/Loading"
import EmptyState from "@/components/EmptyState"
import { SearchX, Sparkles } from "lucide-react"

function ShopContent() {
    const searchParams = useSearchParams()
    const search = searchParams.get('search')
    const category = searchParams.get('category')
    const router = useRouter()

    const [products, setProducts] = useState([])
    const [loading, setLoading] = useState(true)

    const paramsKey = useMemo(() => JSON.stringify({ search, category: category || null }), [search, category])

    const responseCache = useRef({})
    const inflight = useRef({})

    const fetchProducts = useCallback(async () => {
        setLoading(true)
        try {
            if (responseCache.current[paramsKey]) {
                setProducts(responseCache.current[paramsKey])
                setLoading(false)
                return
            }

            if (inflight.current[paramsKey]) {
                setLoading(false)
                return
            }

            const url = `/api/products${search ? `?search=${encodeURIComponent(search)}` : ''}${category ? `${search ? '&' : '?'}category=${encodeURIComponent(category)}` : ''}`

            const promise = fetch(url, { headers: { 'Cache-Control': 'no-cache' } })
                .then(async (res) => {
                    if (res.status === 429) {
                        return null
                    }
                    const text = await res.text()
                    let data
                    try {
                        data = JSON.parse(text)
                    } catch {
                        data = null
                    }
                    responseCache.current[paramsKey] = data?.products || []
                    return responseCache.current[paramsKey]
                })
                .catch((error) => {
                    clientLogger.error("Products fetch error:", error)
                    return null
                })

            inflight.current[paramsKey] = promise

            const result = await promise
            if (result) setProducts(result)
        } catch (error) {
            clientLogger.error("Products fetch error:", error)
            setProducts([])
        } finally {
            inflight.current[paramsKey] = null
            setLoading(false)
        }
    }, [search, category, paramsKey])

    useEffect(() => {
        fetchProducts()
    }, [fetchProducts])

    if (loading) return <Loading label="Loading products" />

    return (
        <div className="min-h-[70vh] mx-6">
            <div className=" max-w-7xl mx-auto">
                <h1 onClick={() => router.push('/explore')} className="text-2xl text-slate-500 my-6 flex items-center gap-2 cursor-pointer"> {search && <MoveLeftIcon size={20} />}  All <span className="text-slate-700 font-medium">Products</span></h1>
                {products.length === 0 ? (
                    <div className="mb-32 mt-8">
                        <EmptyState
                            title="No products found"
                            description={search || category ? 'Try a broader search or browse the full catalog.' : 'There are no products available right now.'}
                            icon={SearchX}
                            tone="default"
                            action={
                                <button
                                    type="button"
                                    onClick={() => router.push('/explore')}
                                    className="inline-flex items-center rounded-full bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500"
                                >
                                    <Sparkles className="mr-2 h-4 w-4" /> Browse all products
                                </button>
                            }
                        />
                    </div>
                ) : (
                    <div className="mx-auto mb-32 mt-8 grid grid-cols-2 gap-6 sm:flex sm:flex-wrap xl:gap-12">
                        {products.map((product) => <ProductCard key={product.id} product={product} />)}
                    </div>
                )}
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