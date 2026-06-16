'use client'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import Image from 'next/image'
import Loading from "@/components/Loading"
import OrdersAreaChart from "@/components/OrdersAreaChart"
import TicketSalesTracker from "@/components/admin/TicketSalesTracker"
import { CircleDollarSignIcon,  ShoppingBasketIcon, StoreIcon, TagsIcon } from "lucide-react"
import { useRouter } from "next/navigation"

export default function AdminDashboard() {
  const router = useRouter()
  const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || "Kshs"

  const [loading, setLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [products, setProducts] = useState([])
  const [dashboardData, setDashboardData] = useState({
    products: 0,
    revenue: 0,
    orders: 0,
    platformRevenue: 0,
    stores: 0,
    allOrders: [],
  })

  // Homepage config state
  const [homepage, setHomepage] = useState(null)
  const [imageFiles, setImageFiles] = useState({})
  const [saveMsg, setSaveMsg] = useState('')

  // Hero text and featured product form state
  const [heroTitleInput, setHeroTitleInput] = useState('')
const [activeProduct, setActiveProduct] = useState(null);
  const [productNameInput, setProductNameInput] = useState('')
  const [productPriceInput, setProductPriceInput] = useState('')
  const [productDescriptionInput, setProductDescriptionInput] = useState('')
  const [uploadedImageUrl, setUploadedImageUrl] = useState('')

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const res = await fetch("/api/admin")
        const data = await res.json()
        if (res.ok) {
          setIsAdmin(true)
          setDashboardData({
            products: data.products || 0,
            revenue: data.revenue || 0,
            orders: data.orders || 0,
            platformRevenue: data.platformRevenue || 0,
            stores: data.stores || 0,
            allOrders: data.allOrders || [],
          })
        } else {
          router.replace("/")
        }
      } catch (error) {
        router.replace("/")
      } finally {
        setLoading(false)
      }
    }
    loadDashboard()
  }, [router])

  useEffect(() => {
    if (!isAdmin) return
    fetch("/api/admin/products")
      .then(res => res.json())
      .then(data => setProducts(data.products || []))
      .catch(err => console.error("Error fetching admin products list:", err))
  }, [isAdmin])

  // Fetch homepage config
  useEffect(() => {
    if (!isAdmin) return
    fetch('/api/homepage')
      .then(r => {
        if (!r.ok) throw new Error('Failed to load')
        return r.json()
      })
      .then(data => setHomepage(data))
      .catch(err => console.error("Error fetching homepage config:", err))
  }, [isAdmin])

  const handleChange = (section, id, field, value) => {
    setHomepage(prev => {
      if (!prev) return prev
      const updated = { ...prev }
      if (section === 'heroSlides') {
        updated.heroSlides = updated.heroSlides.map(s =>
          s.id === id ? { ...s, [field]: value } : s
        )
      } else if (section === 'stats') {
        updated.stats = { ...updated.stats, [field]: value }
      } else if (section === 'categories') {
        // handled by textarea
      }
      return updated
    })
  }

  const handleHeroImageUpload = (id, file) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      setImageFiles(prev => ({ ...prev, [id]: reader.result }))
      handleChange('heroSlides', id, 'image', reader.result)
    }
    reader.readAsDataURL(file)
  }

  const handleSaveFeaturedProduct = async (prod, idx) => {
    try {
      const isAliasId = String(prod.id || '').startsWith('prod_');
      let productId = prod.id;

      if (isAliasId) {
        const formData = new FormData();
        formData.append("name", prod.name || "Untitled Product");
        formData.append("description", prod.description || "No description provided");
        formData.append("category", prod.category || "DRAMA_AND_THEATER");
        formData.append("subCategory", prod.subCategory || "");
        formData.append("price", String(prod.price || 1));
        formData.append("type", "DIGITAL_DOWNLOAD");
        formData.append("isAvailable", "true");

        if (prod.images?.[0]) {
          formData.append("imageBase64", prod.images[0]);
        }

        const createRes = await fetch('/api/admin/products', {
          method: 'POST',
          body: formData,
        });

      if (!createRes.ok) {
  const errText = await createRes.text();
  console.warn('Skipping featured product DB create:', createRes.status, errText);
  return;
}

        const data = await createRes.json();
        productId = data.product.id;

        setHomepage(prev => {
          const updated = { ...prev };
          updated.featuredProducts = [...(prev.featuredProducts || [])];
          updated.featuredProducts[idx] = {
            ...updated.featuredProducts[idx],
            id: productId,
            images: updated.featuredProducts[idx].images || []
          };

          const replaceAlias = (ids) =>
            (Array.isArray(ids) ? ids : []).map(id =>
              id === String(prod.id) ? productId : id
            );

updated.entertainmentGenres = replaceAlias(prev.entertainmentGenres);
           updated.bestSelling = replaceAlias(prev.bestSelling);

           return updated;
         });
       }

       const formData = new FormData();
      formData.append("productId", productId);
      if (prod.name) formData.append("name", prod.name);
      if (prod.price) formData.append("price", String(prod.price));
      if (prod.description) formData.append("description", prod.description);
      formData.append("isAvailable", "true");

      if (imageFiles[`featured_${idx}`]) {
        formData.append("imageBase64", imageFiles[`featured_${idx}`]);
      }
      if (prod.category) formData.append("category", prod.category);
      if (prod.subCategory) formData.append("subCategory", prod.subCategory);

      const res = await fetch('/api/admin/products', {
        method: 'PATCH',
        body: formData,
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error('Failed to update product:', res.status, errText);
      }
    } catch (err) {
      console.error('Error updating product:', err);
    }
  }



  const handleCategoriesChange = (value) => {
    const arr = value.split(',').map(s => s.trim()).filter(Boolean)
    setHomepage(prev => ({ ...prev, categories: arr }))
  }

 const handleFeaturedImageUpload = (idx, file) => {
  const reader = new FileReader()
  reader.onloadend = () => {
    setImageFiles(prev => ({ ...prev, [`featured_${idx}`]: reader.result }))
    const updated = [...homepage.featuredProducts]
    updated[idx] = { ...updated[idx], images: [reader.result] }
    setHomepage(prev => ({ ...prev, featuredProducts: updated }))
  }
  reader.readAsDataURL(file)
}



  const handleSaveAllChanges = async () => {
  setSaveMsg('Saving homepage configurations...');
  
  try {
    const homepageRes = await fetch('/api/homepage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        heroText: heroTitleInput,
        featuredProductId: activeProduct?.id || null, 
        productFormPayload: {
          name: productNameInput,
          price: parseFloat(productPriceInput || "0"),
          description: productDescriptionInput,
          imageUrl: uploadedImageUrl
        },
        ...homepage
      })
    });

    if (!homepageRes.ok) {
      const errText = await homepageRes.text();
      console.error('Homepage save failed:', homepageRes.status, errText);
      setSaveMsg('Failed to save homepage settings.');
      return;
    }

    const data = await homepageRes.json();
    setSaveMsg('Homepage and featured items saved perfectly!');

    if (data.productId) {
      setActiveProduct(prev => ({ 
        ...prev, 
        id: data.productId 
      }));
    }

  } catch (err) {
    console.error('General submission execution error:', err);
    setSaveMsg('An unexpected save breakdown occurred.');
  }
};



  if (loading) return <Loading />
  if (!isAdmin) return null
  if (!homepage) return <div className="p-8">Loading homepage config...</div>

  const dashboardCardsData = [
    { title: "Total Products", value: dashboardData.products, icon: ShoppingBasketIcon },
    { title: "Total Revenue", value: currency + " " + dashboardData.revenue, icon: CircleDollarSignIcon },
    {title: "Platform Revenue", value: currency + " " + dashboardData.platformRevenue, icon: CircleDollarSignIcon },
    { title: "Total Orders", value: dashboardData.orders, icon: TagsIcon },
    { title: "Total Stores", value: dashboardData.stores, icon: StoreIcon },
  ]

  // Helper to ensure section exists
  const ensureSection = (section, defaults = {}) => ({
    ...defaults,
    ...(homepage[section] || {})
  })

  return (
    <div className="text-slate-500">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <h1 className="text-2xl">
          Admin <span className="text-slate-800 font-medium">Dashboard</span>
        </h1>
        <Link
          href="/admin/newsletter"
          className="text-sm mb-4 sm:mb-0 inline-block bg-slate-800 text-white px-4 py-2 rounded hover:bg-slate-700 transition"
        >
          Newsletter Subscribers
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 my-10 mt-4">
        {dashboardCardsData.map((card, index) => (
          <div key={index} className="flex items-center gap-4 border border-slate-200 p-4 rounded-lg">
            <div className="flex flex-col gap-2 text-xs">
              <p>{card.title}</p>
              <b className="text-2xl font-medium text-slate-700">{card.value}</b>
            </div>
            <card.icon size={40} className="w-10 h-10 p-2 text-slate-400 bg-slate-100 rounded-full shrink-0" />
          </div>
        ))}
      </div>

      <OrdersAreaChart allOrders={dashboardData.allOrders} />

      {products.length > 0 && (
        <div className="mt-10 overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-medium">
                <th className="p-3">Product Name</th>
                <th className="p-3">Category</th>
                <th className="p-3">Price</th>
                <th className="p-3">Store</th>
                <th className="p-3">Created At</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {products.slice(0, 10).map(p => (
                <tr key={p.id} className="hover:bg-slate-50/50 transition">
                  <td className="p-3 font-medium text-slate-700">{p.name}</td>
                  <td className="p-3">{p.category?.replace(/_/g, ' ')}</td>
                  <td className="p-3">kshs {p.price?.toLocaleString()}</td>
                  <td className="p-3">{p.store?.name || "Direct"}</td>
                  <td className="p-3">{p.createdAt ? new Date(p.createdAt).toLocaleDateString() : 'N/A'}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${p.isAvailable ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-slate-100 text-slate-600'}`}>
                      {p.isAvailable ? "Active" : "Hidden"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-10">
        <TicketSalesTracker />
      </div>

{/* ======================== HOMEPAGE EDITOR ======================== */}
      <div className='mt-16 border-t border-slate-200 pt-10'>
        <div className='flex items-center justify-between mb-6'>
          <div>
            <h1 className='text-2xl font-bold text-slate-900'>Homepage Editor</h1>
            <p className='text-sm text-slate-500 mt-1'>Edit all homepage content below. Changes go live on save.</p>
          </div>
          <button onClick={handleSaveAllChanges} className='bg-black text-white px-6 py-2 rounded hover:bg-slate-800 transition'>
            {saveMsg || 'Save All Changes'}
          </button>
        </div>

        {/* Hero Text & Featured Product Form */}
        <section className='mb-10'>
          <h2 className='text-xl font-semibold text-slate-900 mb-4'>Hero Text & Featured Product</h2>
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
            <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={heroTitleInput} onChange={e => setHeroTitleInput(e.target.value)} placeholder='Hero Title Text' />
            <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={productNameInput} onChange={e => setProductNameInput(e.target.value)} placeholder='Featured Product Name' />
            <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={productPriceInput} onChange={e => setProductPriceInput(e.target.value)} placeholder='Product Price' />
            <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={uploadedImageUrl} onChange={e => setUploadedImageUrl(e.target.value)} placeholder='Image URL' />
            <textarea className='border border-slate-300 p-2 rounded bg-white text-slate-900 col-span-1 sm:col-span-2 min-h-[80px]' value={productDescriptionInput} onChange={e => setProductDescriptionInput(e.target.value)} placeholder='Product Description...' />
          </div>
        </section>

        {/* Hero Slides */}
        <section className='mb-10'>
          <h2 className='text-xl font-semibold text-slate-900 mb-4'>Hero Slides</h2>
          {homepage.heroSlides && homepage.heroSlides.map(slide => (
            <div key={slide.id} className='border border-slate-200 rounded-xl p-6 mb-4 bg-white'>
              <h3 className='text-lg font-semibold mb-3 text-slate-900'>Slide {slide.id}</h3>
              <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={slide.headline} onChange={e => handleChange('heroSlides', slide.id, 'headline', e.target.value)} placeholder='Headline' />
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={slide.tagText} onChange={e => handleChange('heroSlides', slide.id, 'tagText', e.target.value)} placeholder='Tag text' />
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={slide.price || ''} onChange={e => handleChange('heroSlides', slide.id, 'price', e.target.value)} placeholder='Price (e.g. 50,000)' />
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={slide.bgColor} onChange={e => handleChange('heroSlides', slide.id, 'bgColor', e.target.value)} placeholder='bgColor class' />
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={slide.tagBg || ''} onChange={e => handleChange('heroSlides', slide.id, 'tagBg', e.target.value)} placeholder='tagBg class' />
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={slide.tagTextColor || ''} onChange={e => handleChange('heroSlides', slide.id, 'tagTextColor', e.target.value)} placeholder='tagTextColor class' />
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={slide.tagBadge || ''} onChange={e => handleChange('heroSlides', slide.id, 'tagBadge', e.target.value)} placeholder='tagBadge class' />
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={slide.gradientFrom || ''} onChange={e => handleChange('heroSlides', slide.id, 'gradientFrom', e.target.value)} placeholder='gradientFrom class' />
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900 col-span-1 sm:col-span-2' value={slide.gradientTo || ''} onChange={e => handleChange('heroSlides', slide.id, 'gradientTo', e.target.value)} placeholder='gradientTo class (e.g. to-[#A0FF74])' />
              </div>
              <div className='mt-4'>
                <label className='block text-sm font-medium text-slate-700 mb-1'>Slide Image</label>
                <input type='file' accept='image/*' onChange={e => handleHeroImageUpload(slide.id, e.target.files[0])} className='block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200' />
                {slide.image && (
                  <div className='mt-3'>
                    <Image src={slide.image} alt={slide.headline} width={160} height={100} className='rounded shadow-sm object-cover' />
                  </div>
                )}
              </div>
            </div>
          ))}
        </section>

        {/* Categories */}
        <section className='mb-10'>
          <h2 className='text-xl font-semibold text-slate-900 mb-4'>Categories</h2>
          <textarea
            className='w-full border border-slate-300 rounded-xl p-4 bg-white text-slate-900 min-h-[100px]'
            value={homepage.categories ? homepage.categories.join(', ') : ''}
            onChange={e => handleCategoriesChange(e.target.value)}
            placeholder='Comma-separated categories (e.g. DRAMA_AND_THEATER, MUSIC, DANCE)'
          />
        </section>

        {/* Stats */}
        <section className='mb-10'>
          <h2 className='text-xl font-semibold text-slate-900 mb-4'>Dashboard Stats</h2>
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
            <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={homepage.stats?.products || ''} onChange={e => handleChange('stats', null, 'products', e.target.value)} placeholder='Total Products' />
            <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={homepage.stats?.revenue || ''} onChange={e => handleChange('stats', null, 'revenue', e.target.value)} placeholder='Total Revenue' />
            <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={homepage.stats?.orders || ''} onChange={e => handleChange('stats', null, 'orders', e.target.value)} placeholder='Total Orders' />
            <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={homepage.stats?.stores || ''} onChange={e => handleChange('stats', null, 'stores', e.target.value)} placeholder='Total Stores' />
          </div>
        </section>

         {/* Featured Products */}
        {homepage.featuredProducts && (
          <section className='mb-10'>
            <h2 className='text-xl font-semibold text-slate-900 mb-4'>Featured Products</h2>
            <div className='space-y-4'>
              {homepage.featuredProducts.map((prod, idx) => (
                <div key={prod.id || idx} className='border border-slate-200 rounded-xl p-4 bg-white'>
                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
                    <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={prod.name || ''} onChange={e => {
                      const updated = [...homepage.featuredProducts]
                      updated[idx] = { ...updated[idx], name: e.target.value }
                      setHomepage(prev => ({ ...prev, featuredProducts: updated }))
                    }} placeholder='Product Name' />
                    <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={prod.price || ''} onChange={e => {
                      const updated = [...homepage.featuredProducts]
                      updated[idx] = { ...updated[idx], price: e.target.value }
                      setHomepage(prev => ({ ...prev, featuredProducts: updated }))
                    }} placeholder='Price' />
                    <textarea className='border border-slate-300 p-2 rounded bg-white text-slate-900 col-span-1 sm:col-span-2 min-h-[80px]' value={prod.description || ''} onChange={e => {
                      const updated = [...homepage.featuredProducts]
                      updated[idx] = { ...updated[idx], description: e.target.value }
                      setHomepage(prev => ({ ...prev, featuredProducts: updated }))
                    }} placeholder='Product description...' />
                    <select className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={prod.category || ''} onChange={e => {
                      const updated = [...homepage.featuredProducts]
                      updated[idx] = { ...updated[idx], category: e.target.value }
                      setHomepage(prev => ({ ...prev, featuredProducts: updated }))
                    }}>
                      <option value="">Select category</option>
                      <option value="DRAMA_AND_THEATER">Drama & Theater</option>
                      <option value="MUSIC">Music</option>
                      <option value="DANCE">Dance</option>
                      <option value="FILM_AND_MEDIA">Film & Media</option>
                      <option value="LIVE_ENTERTAINMENT">Live Entertainment</option>
                      <option value="COACHING_AND_MASTERCLASSES">Coaching & Masterclasses</option>
                      <option value="KENYAN_RENTAL_HOUSES">Kenyan Rental Houses</option>
                      <option value="FASHION_AND_BEAUTY">Fashion & Beauty</option>
                      <option value="ART_AND_CULTURE">Art & Culture</option>
                      <option value="COMEDY">Comedy</option>
                    </select>
                  </div>
                  <div className='mt-4'>
                    <label className='block text-sm font-medium text-slate-700 mb-1'>Product Image</label>
                    <input type='file' accept='image/*' onChange={e => handleFeaturedImageUpload(idx, e.target.files[0])} className='block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200' />
                    {(imageFiles[`featured_${idx}`] || prod.images?.[0]) && (
                      <Image src={imageFiles[`featured_${idx}`] || prod.images[0]} alt={prod.name} width={120} height={80} className='mt-2 rounded object-cover' />
                    )}
                  </div>
                  <div className='mt-4 flex gap-3'>
                    <button
                      type='button'
                      onClick={() => handleSaveFeaturedProduct(prod, idx)}
                      className='bg-slate-800 text-white px-4 py-2 rounded hover:bg-slate-700 transition text-sm'
                    >
                      Save Product
                    </button>
                    <button
                      type='button'
                      onClick={async () => {
                        const confirmed = confirm('Remove this product from homepage?')
                        if (!confirmed) return
                        const res = await fetch(`/api/homepage?type=featured&id=${prod.id}`, {
                          method: 'DELETE'
                        })
                        if (res.ok) {
                          const updated = [...homepage.featuredProducts]
                          updated.splice(idx, 1)
                          setHomepage(prev => ({ ...prev, featuredProducts: updated }))
                        } else {
                          alert('Failed to remove product')
                        }
                      }}
                      className='text-red-600 hover:text-red-800 text-sm font-medium px-4 py-2 border border-red-200 rounded hover:bg-red-50 transition'
                    >
                      Remove
                    </button>
                    <button 
  type='button' 
  onClick={() => setHomepage(prev => ({
    ...prev,
    featuredProducts: [...(prev.featuredProducts || []), {
      id: `prod_${Date.now()}`,
      name: '',
      price: '',
      description: '',
      category: '',
      images: []
    }]
  }))}
  className='text-sm text-blue-600 hover:underline'
>
  + Add Featured Product
</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Best Selling Product IDs */}
        <section className='mb-10'>
          <h2 className='text-xl font-semibold text-slate-900 mb-4'>Best Selling Products</h2>
          <p className='text-sm text-slate-500 mb-2'>Enter product IDs to show as best selling (comma-separated). Leave empty to auto-sort by rating.</p>
          <textarea
            className='w-full border border-slate-300 rounded-xl p-4 bg-white text-slate-900 min-h-[80px]'
            value={homepage.bestSelling ? homepage.bestSelling.join(', ') : ''}
            onChange={e => {
              const arr = e.target.value.split(',').map(s => s.trim()).filter(Boolean)
              setHomepage(prev => ({ ...prev, bestSelling: arr }))
            }}
            placeholder='prod_1, prod_2, prod_3'
          />
        </section>
        {/* Entertainment Genres */}
        <section className='mb-10'>
          <h2 className='text-xl font-semibold text-slate-900 mb-4'>Entertainment Genres</h2>
          <p className='text-sm text-slate-500 mb-2'>Enter product IDs to show as entertainment genres (comma-separated). Leave empty to auto-sort by newest.</p>
          <textarea
            className='w-full border border-slate-300 rounded-xl p-4 bg-white text-slate-900 min-h-[80px]'
            value={homepage.entertainmentGenres ? homepage.entertainmentGenres.join(', ') : ''}
            onChange={e => {
              const arr = e.target.value.split(',').map(s => s.trim()).filter(Boolean)
              setHomepage(prev => ({ ...prev, entertainmentGenres: arr }))
            }}
            placeholder='prod_1, prod_2, prod_3'
          />
        </section>


        {/* Specifications */}
        <section className='mb-10'>
          <h2 className='text-xl font-semibold text-slate-900 mb-4'>Our Specifications</h2>
          {(homepage.specs || []).map((spec, idx) => (
            <div key={idx} className='border border-slate-200 rounded-xl p-4 mb-4 bg-white'>
              <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={spec.title} onChange={e => {
                  const updated = [...(homepage.specs || [])]
                  updated[idx] = { ...updated[idx], title: e.target.value }
                  setHomepage(prev => ({ ...prev, specs: updated }))
                }} placeholder='Title' />
                <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={spec.accent || ''} onChange={e => {
                  const updated = [...(homepage.specs || [])]
                  updated[idx] = { ...updated[idx], accent: e.target.value }
                  setHomepage(prev => ({ ...prev, specs: updated }))
                }} placeholder='Accent color (e.g. #FFAD51)' />
                <textarea className='w-full border border-slate-300 rounded-xl p-2 bg-white text-slate-900 min-h-[60px] col-span-1 sm:col-span-2' value={spec.description} onChange={e => {
                  const updated = [...(homepage.specs || [])]
                  updated[idx] = { ...updated[idx], description: e.target.value }
                  setHomepage(prev => ({ ...prev, specs: updated }))
                }} placeholder='Description' />
              </div>
            </div>
          ))}
          <button type='button' className='text-sm text-blue-600 hover:underline' onClick={() => {
            setHomepage(prev => ({
              ...prev,
              specs: [...(prev.specs || []), { title: 'New Spec', description: '', accent: '#FFAD51', icon: 'ZapIcon' }]
            }))
          }}>+ Add Specification</button>
        </section>

        {/* Newsletter */}
        <section className='mb-10'>
          <h2 className='text-xl font-semibold text-slate-900 mb-4'>Newsletter</h2>
          <div className='grid grid-cols-1 gap-4'>
            <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={homepage.newsletter?.title || ''} onChange={e => setHomepage(prev => ({ ...prev, newsletter: { ...(prev.newsletter || {}), title: e.target.value } }))} placeholder='Newsletter Title' />
            <textarea className='w-full border border-slate-300 rounded-xl p-4 bg-white text-slate-900 min-h-[80px]' value={homepage.newsletter?.description || ''} onChange={e => setHomepage(prev => ({ ...prev, newsletter: { ...(prev.newsletter || {}), description: e.target.value } }))} placeholder='Newsletter Description' />
            <input className='border border-slate-300 p-2 rounded bg-white text-slate-900' value={homepage.newsletter?.buttonText || ''} onChange={e => setHomepage(prev => ({ ...prev, newsletter: { ...(prev.newsletter || {}), buttonText: e.target.value } }))} placeholder='Button Text' />
          </div>
        </section>


{/* Footer Links */}
<section className='mb-10'>
  <h2 className='text-xl font-semibold text-slate-900 mb-4'>Footer Links</h2>
  {(homepage.footer?.links?.services || []).map((link, idx) => (
    <div key={idx} className='grid grid-cols-1 sm:grid-cols-2 gap-4 mb-3'>
      <input
        className='border border-slate-300 p-2 rounded bg-white text-slate-900'
        value={link.label || link.text || ''}
        onChange={e => {
          const updated = [...(homepage.footer?.links?.services || [])]
          updated[idx] = { ...updated[idx], label: e.target.value, text: e.target.value }
          setHomepage(prev => ({
            ...prev,
            footer: {
              ...(prev.footer || {}),
              links: {
                ...(prev.footer?.links || {}),
                services: updated
              }
            }
          }))
        }}
        placeholder='Link text (e.g. Home)'
      />
      <input
        className='border border-slate-300 p-2 rounded bg-white text-slate-900'
        value={link.href || link.path || ''}
        onChange={e => {
          const updated = [...(homepage.footer?.links?.services || [])]
          updated[idx] = { ...updated[idx], href: e.target.value, path: e.target.value }
          setHomepage(prev => ({
            ...prev,
            footer: {
              ...(prev.footer || {}),
              links: {
                ...(prev.footer?.links || {}),
                services: updated
              }
            }
          }))
        }}
        placeholder='URL (e.g. /about)'
      />
    </div>
  ))}
  <button
    type='button'
    className='text-sm text-blue-600 hover:underline'
    onClick={() => {
      const current = homepage.footer?.links?.services || []
      setHomepage(prev => ({
        ...prev,
        footer: {
          ...(prev.footer || {}),
          links: {
            ...(prev.footer?.links || {}),
            services: [...current, { label: 'New Link', text: 'New Link', href: '/', path: '/' }]
          }
        }
      }))
    }}
  >
    + Add Footer Link
  </button>
</section>
      </div>
    </div>
  )
}