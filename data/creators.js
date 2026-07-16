import { assets } from '@/assets/assets'

export const creators = [
  {
    id: 'dj-sutai',
    name: 'DJ Sutai',
    bio: 'DJ Sutai is an experienced live DJ and music producer working across festivals and private events. Specialises in Afro-fusion and electronic crossovers.',
    image: assets.Dj_Sutai_img,
    storeUrl: '/store/nexa-entertainment',
  },
  {
    id: 'gavanor',
    name: 'Gavanor Arts',
    bio: 'Gavanor Arts creates immersive cultural performances including choreography and stage direction for large-scale events.',
    image: assets.gavanor_img,
    storeUrl: '/store/gavanor-arts',
  },
  {
    id: 'solovocal',
    name: 'Solo Vocal',
    bio: 'A professional vocalist and session singer available for live performances, studio recordings and bespoke vocal arrangements.',
    image: assets.vocal_img1,
    storeUrl: '/store/solo-vocal',
  }
]

export function findCreatorById(id) {
  return creators.find((c) => c.id === id) || null
}
