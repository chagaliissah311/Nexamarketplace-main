'use client'
import { useState, useEffect } from 'react'
import Title from './Title'
import { ourSpecsData } from '@/assets/assets'

const hexToRgba = (hex, alpha) => {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.substring(0, 2), 16)
  const g = parseInt(clean.substring(2, 4), 16)
  const b = parseInt(clean.substring(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

const OurSpecs = () => {
  const [config, setConfig] = useState(null)
  const [useFallback, setUseFallback] = useState(false)

  useEffect(() => {
    fetch('/api/homepage')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => setConfig(data))
      .catch(() => setUseFallback(true))
  }, [])

  const specs = config?.specs || ourSpecsData

  return (
    <div className='px-6 my-20 max-w-6xl mx-auto'>
      <Title visibleButton={false} title='Our Specifications' description="We offer top-tier service and convenience to ensure your shopping experience is smooth, secure and completely hassle-free." />

      <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 gap-y-10 mt-26'>
        {
          specs.map((spec, index) => {
            return (
              <div 
                className='relative h-44 px-8 flex flex-col items-center justify-center w-full text-center border rounded-lg group' 
                key={index}
                style={{ 
                  backgroundColor: hexToRgba(spec.accent, 0.1), 
                  borderColor: hexToRgba(spec.accent, 0.3) 
                }}
              >
                <h3 className='text-slate-800 font-medium'>{spec.title}</h3>
                <p className='text-sm text-slate-600 mt-3'>{spec.description}</p>
                <div 
                  className='absolute -top-5 text-white size-10 flex items-center justify-center rounded-md group-hover:scale-105 transition' 
                  style={{ backgroundColor: spec.accent }}
                >
                  {typeof spec.icon === 'string' ? (
                    <span className='text-xs'>{spec.icon}</span>
                  ) : (
                    <spec.icon size={20} />
                  )}
                </div>
              </div>
            )
          })
        }
      </div>
    </div>
  )
}

export default OurSpecs