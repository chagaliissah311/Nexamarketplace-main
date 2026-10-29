'use client'
import Image from "next/image"
import Link from "next/link"
import { useState } from "react"
import { CalendarDays, CircleDollarSignIcon, ShoppingBasketIcon, StarIcon, TagsIcon, Wallet, MessageCircle, Share2 } from "lucide-react"
import { useRouter } from "next/navigation"
import useSWR from 'swr'
import RentalFlowDashboard from '@/components/RentalFlowDashboard'
import VendorOrdersBoard from '@/components/VendorOrdersBoard'

const fetcher = async (url) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed: ${res.status}`)
  return res.json()
}

export default function Dashboard() {
  const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'Ksh'
  const router = useRouter()
  const { data: activeStoreData, mutate: refreshActiveStore } = useSWR("/api/store/active", fetcher, { revalidateOnFocus: true })
  const activeStoreId = activeStoreData?.activeStore?.id
  const storeScopedUrl = (path) => activeStoreId
    ? `${path}${path.includes("?") ? "&" : "?"}storeId=${encodeURIComponent(activeStoreId)}`
    : null

  const { data: productsData, error: productsErr, isValidating: productsLoading } = useSWR(storeScopedUrl("/api/store/products"), fetcher, {
    refreshInterval: 300000,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    focusThrottleInterval: 60000,
    revalidateOnFocus: true,
    shouldRetryOnError: false,
  })

  const { data: ordersData, error: ordersErr, isValidating: ordersLoading } = useSWR(storeScopedUrl("/api/store/orders"), fetcher, {
    refreshInterval: 300000,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    focusThrottleInterval: 60000,
    revalidateOnFocus: true,
    shouldRetryOnError: false,
  })

  const { data: serviceBookingsData, error: serviceBookingsErr, isLoading: serviceBookingsLoading } = useSWR(storeScopedUrl("/api/services/bookings"), fetcher, {
    refreshInterval: 300000,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    focusThrottleInterval: 60000,
    revalidateOnFocus: true,
    shouldRetryOnError: false,
  })

  const { data: storeData } = useSWR(storeScopedUrl("/api/store"), fetcher, { revalidateOnFocus: true })
  const { data: profileData } = useSWR(storeScopedUrl("/api/store/profile"), fetcher, { revalidateOnFocus: true })
  const [shareStatus, setShareStatus] = useState("")
  const isRentalStore = storeData?.store?.storeType === "RENTALS"
  const isOwner = storeData?.store?.isOwner === true

  const shareStore = async () => {
    const storeId = profileData?.store?.id
    if (!storeId) {
      setShareStatus("Store link is unavailable")
      return
    }

    const url = `${window.location.origin}/stores/${encodeURIComponent(storeId)}`
    try {
      if (navigator.share) {
        await navigator.share({ title: profileData.store.name, url })
      } else {
        await navigator.clipboard.writeText(url)
      }
      setShareStatus("Store link copied")
    } catch (error) {
      if (error?.name !== "AbortError") setShareStatus("Unable to share store link")
    }
  }

  const currentProducts = productsData?.products || []
  const currentOrders = ordersData?.orders || []
  const vendorBookings = (serviceBookingsData?.bookings || []).filter((booking) => booking.viewerRole === "SELLER")
  const quoteRequests = vendorBookings.filter((booking) => booking.status === "INQUIRY")

  const totalEarnings = profileData?.store?.earnings
    ? Number(profileData.store.earnings.netEarnings) || 0
    : currentOrders.filter(o => o.isPaid).reduce((sum, o) => sum + (Number(o.total) || 0), 0)

  const pendingEarnings = currentOrders
    .filter(o => !o.isPaid)
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0)

  const allRatings = currentProducts
    .flatMap(p => (p.rating || []).map(r => ({
      rating: typeof r === 'number' ? r : r.rating,
      review: typeof r === 'number' ? 'No written review text.' : r.review,
      productId: p.id,
      product: { name: p.name, category: p.category },
      user: typeof r === 'object' ? r.user : null,
      createdAt: typeof r === 'object' ? r.createdAt : null,
    })))
    .filter(Boolean)

  const totalScore = allRatings.reduce((sum, r) => sum + (r.rating || 0), 0)
  const averageRating = allRatings.length ? totalScore / allRatings.length : 0

  const getProductsCardValue = (metric) => {
    if (productsErr) return 'Error loading'
    if (!productsData && productsLoading) return 'Loading...'
    return metric
  }

  const getOrdersCardValue = (metric) => {
    if (ordersErr) return 'Error loading'
    if (!ordersData && ordersLoading) return 'Loading...'
    return metric
  }

  const cards = [
    { title: isRentalStore ? 'Listed Properties' : 'Total Products', value: getProductsCardValue(currentProducts.length), icon: ShoppingBasketIcon },
    { title: 'Total Earnings', value: getOrdersCardValue(`${currency} ${totalEarnings.toLocaleString()}`), icon: CircleDollarSignIcon },
    { title: 'Pending Earnings', value: getOrdersCardValue(`${currency} ${pendingEarnings.toLocaleString()}`), icon: CircleDollarSignIcon },
    { title: isRentalStore ? 'Viewing Requests' : 'Total Orders', value: getOrdersCardValue(currentOrders.length), icon: TagsIcon },
    ...(!isRentalStore ? [{ title: 'Service quote requests', value: serviceBookingsLoading ? 'Loading...' : quoteRequests.length, icon: CalendarDays, href: '/services/bookings' }] : []),
    { title: 'Average Rating', value: productsErr ? 'N/A' : (!productsData ? 'Loading...' : `${averageRating.toFixed(1)} / 5`), icon: StarIcon },
    { title: 'Total Ratings', value: getProductsCardValue(allRatings.length), icon: StarIcon },
    { title: 'Messages', value: 'Inbox', icon: MessageCircle, href: '/messages' },
    ...(isOwner ? [{ title: 'Request Payment', value: 'Withdraw', icon: Wallet, href: '/store/withdrawals' }] : []),
  ]

  const rentalBookings = currentOrders
    .filter((order) => order.orderItems?.some((item) => item.product?.category === 'KENYAN_RENTAL_HOUSES'))
    .map((order) => ({
      ...order,
      client: order.user || order.guestCheckout,
      unit: { property: { name: order.orderItems?.[0]?.product?.name || 'Rental property' } },
    }))

  const vendorOrders = currentOrders
    .filter((order) => !rentalBookings.some((booking) => booking.id === order.id))
    .map((order) => ({
      ...order,
      serviceName: order.orderItems?.map((item) => item.product?.name).filter(Boolean).join(', ') || 'Marketplace order',
      notes: order.buyerNotes || 'No customer notes',
      client: order.user || order.guestCheckout,
      vendor: null,
    }))

  return (
    <div className="text-slate-500 mb-28">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">{isRentalStore ? 'Landlord' : 'Seller'} <span className="text-slate-800 font-medium">Dashboard</span></h1>
        <div className="flex items-center gap-2">
          {shareStatus && <span role="status" className="text-xs text-slate-500">{shareStatus}</span>}
          <button
            type="button"
            onClick={shareStore}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
            title="Share your public store link"
          >
            <Share2 size={16} />
            Share store
          </button>
        </div>
      </div>

      {(productsErr || ordersErr) && (
        <p className="text-red-500 text-xs mt-2 bg-red-50 p-2 rounded border border-red-100">
          ⚠️ {productsErr && ordersErr
            ? "Failed to sync dashboard updates with server."
            : productsErr
              ? "Product data syncing issues detected. Orders remain live."
              : "Order parameters failed to sync. Product catalog data remains active."
          }
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 my-10 mt-4">
        {cards.map((card, i) => {
          const CardWrapper = card.href ? 'a' : 'div'
          const cardProps = card.href ? { href: card.href, onClick: (e) => { e.preventDefault(); router.push(card.href) } } : {}
          return (
            <CardWrapper key={i} {...cardProps} className={`flex items-center justify-between border border-slate-200 p-4 px-6 rounded-lg shadow-sm bg-white ${card.href ? 'cursor-pointer hover:border-slate-300 transition-colors' : ''}`}>
              <div className="flex flex-col gap-2 text-xs">
                <p className="text-slate-400 font-medium uppercase tracking-wider">{card.title}</p>
                <b className="text-2xl font-semibold text-slate-700">{card.value}</b>
              </div>
              <card.icon size={44} className="w-11 h-11 p-2.5 text-slate-500 bg-slate-50 border border-slate-100 rounded-full" />
            </CardWrapper>
          )
        })}
      </div>

      <div className="mt-10 space-y-8">
        {isRentalStore && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">Landlord workflow</p>
              <h2 className="text-xl font-semibold text-slate-800">Viewing management</h2>
            </div>
          </div>
          <RentalFlowDashboard bookings={rentalBookings} currentUserRole="LANDLORD" />
        </section>}

        {!isRentalStore && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">Vendor orders</p>
              <h2 className="text-xl font-semibold text-slate-800">Incoming entertainment orders</h2>
            </div>
          </div>
          <VendorOrdersBoard orders={vendorOrders} />
        </section>}

        {!isRentalStore && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">Custom services</p>
              <h2 className="text-xl font-semibold text-slate-800">Service quote requests</h2>
            </div>
            <Link href="/services/bookings" className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">Manage service bookings</Link>
          </div>
          {serviceBookingsErr ? (
            <p role="alert" className="text-sm text-red-700">Unable to load service quote requests.</p>
          ) : serviceBookingsLoading && !serviceBookingsData ? (
            <p className="text-sm text-slate-500">Loading service quote requests...</p>
          ) : quoteRequests.length === 0 ? (
            <p className="text-sm text-slate-500">No pending quote requests.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {quoteRequests.map((booking) => (
                <article key={booking.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Link href={`/product/${encodeURIComponent(booking.product?.id || "")}`} className="font-semibold text-slate-800 hover:text-indigo-700">
                        {booking.product?.name || "Service listing"}
                      </Link>
                      <p className="mt-1 text-xs text-slate-500">Received {new Date(booking.createdAt).toLocaleString()}</p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">Awaiting quote</span>
                  </div>
                  {booking.requirements && <p className="mt-3 text-sm text-slate-600">{booking.requirements}</p>}
                  {booking.eventDate && <p className="mt-2 text-xs text-slate-500">Requested for {new Date(booking.eventDate).toLocaleString()}</p>}
                </article>
              ))}
            </div>
          )}
        </section>}
      </div>

      <h2 className="text-lg font-medium text-slate-800 mb-4">Total Reviews</h2>

      {productsErr ? (
        <p className="text-red-400 mt-4">Could not load store reviews at this time.</p>
      ) : !productsData && productsLoading ? (
        <p className="text-slate-400 mt-4 animate-pulse">Loading reviews...</p>
      ) : allRatings.length === 0 ? (
        <p className="text-slate-400 mt-4">No reviews yet</p>
      ) : (
        allRatings.slice(0, 5).map((review, i) => (
          <div key={i} className="flex max-sm:flex-col gap-5 sm:items-center justify-between py-6 border-b border-slate-200 text-sm text-slate-600 max-w-4xl">
            <div>
              <div className="flex gap-3">
                <Image src={review.user?.image || "/placeholder.png"} alt={review.user?.name || "User avatar"} width={40} height={40} className="w-10 aspect-square rounded-full bg-slate-100 object-cover" />
                <div>
                  <p className="font-medium">{review.user?.name || "Anonymous"}</p>
                  <p className="font-light text-slate-500">{review.createdAt ? new Date(review.createdAt).toDateString() : "N/A"}</p>
                </div>
              </div>
              <p className="mt-3 text-slate-500 max-w-xs leading-6">{review.review || "No review text provided."}</p>
            </div>
            <div className="flex flex-col justify-between gap-6 sm:items-end">
              <div className="flex flex-col sm:items-end">
                <p className="text-slate-400 text-xs">{review.product?.category?.replace(/_/g, ' ') || "N/A"}</p>
                <p className="font-medium text-slate-700">{review.product?.name || "Product"}</p>
                <div className='flex items-center gap-0.5 mt-1'>
                  {Array(5).fill('').map((_, idx) => (
                    <StarIcon key={idx} className='w-3.5 h-3.5' fill={review.rating >= idx + 1 ? "#00C950" : "#D1D5DB"} />
                  ))}
                </div>
              </div>
              <button onClick={() => router.push(`/product/${review.productId}`)} className="bg-slate-50 border border-slate-200 px-4 py-1.5 hover:bg-slate-100 rounded text-xs font-medium text-slate-600 transition-all">View Product</button>
            </div>
          </div>
        ))
      )}
    </div>
  )
}
