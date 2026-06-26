'use client'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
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

            if (inflight.current[paramsKey]) {
                return
            }

            const url = `/api/products${search ? `?search=${encodeURIComponent(search)}` : ''}${category ? `${search ? '&' : '?'}category=${encodeURIComponent(category)}` : ''}`

            inflight.current[paramsKey] = fetch(url, { headers: { 'Cache-Control': 'no-cache' } })
                .then(async (res) => {
                    if (res.status === 429) {
                        inflight.current[paramsKey] = null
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
                .finally(() => {
                    inflight.current[paramsKey] = null
                    setLoading(false)
                })

            const result = await inflight.current[paramsKey]
            if (result) setProducts(result)
        } catch (error) {
            clientLogger.error("Products fetch error:", error)
            setProducts([])
            setLoading(false)
        }
    }, [search, category, paramsKey])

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