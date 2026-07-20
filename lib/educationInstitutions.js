import { assets } from '@/assets/assets'

export const educationInstitutions = [
  {
    name: 'University of Eldoret',
    slug: 'university-of-eldoret',
    image: assets.school1,
    location: 'Eldoret, Kenya',
    established: '1990',
    type: 'Public University',
    description:
      'A leading public university with strong programs in agriculture, education, business, and engineering.',
    highlights: [
      'Top agricultural sciences faculty in the Rift Valley',
      'Modern research labs and teaching farms',
      'Student support services for campus life and accommodation',
    ],
    documents: [
      'Admission requirements',
      'Programme guides',
      'Campus map',
      'Fees and scholarship information',
    ],
  },
  {
    name: 'Moi University',
    slug: 'moi-university',
    image: assets.school2,
    location: 'Eldoret, Kenya',
    established: '1984',
    type: 'Public University',
    description:
      'A comprehensive university offering arts, sciences, medicine, law, and education with a broad national reputation.',
    highlights: [
      'Well-established faculty of medicine and health sciences',
      'Extensive library and research facilities',
      'Strong professional training and internships',
    ],
    documents: [
      'Admission criteria',
      'Course catalogue',
      'Hostel information',
      'Academic calendar',
    ],
  },
  {
    name: 'RVTTI College',
    slug: 'rvtti-college',
    image: assets.school3,
    location: 'Eldoret, Kenya',
    established: '2010',
    type: 'Technical and Vocational College',
    description:
      'A vocational training center focused on practical skills and career-ready certificates across ICT, hospitality, and business.',
    highlights: [
      'Hands-on workshops and industry placements',
      'Career support for technical diploma graduates',
      'Affordable short courses for working learners',
    ],
    documents: [
      'Course overview',
      'Application form',
      'Training workshop outline',
      'Placement support details',
    ],
  },
  {
    name: 'Eldopoly College',
    slug: 'eldopoly-college',
    image: assets.community1,
    location: 'Eldoret, Kenya',
    established: '2015',
    type: 'Private College',
    description:
      'A modern private college offering diploma programs in business, entrepreneurship, digital media, and early childhood education.',
    highlights: [
      'Small class sizes and personalised tutoring',
      'Industry-linked entrepreneurship labs',
      'Flexible evening and weekend classes',
    ],
    documents: [
      'Admissions brochure',
      'Programme fees',
      'Scholarship options',
      'Campus facilities summary',
    ],
  },
]

export function getInstitutionBySlug(slug) {
  return educationInstitutions.find((institution) => institution.slug === slug)
}

export function getInstitutionSlugs() {
  return educationInstitutions.map((institution) => ({ slug: institution.slug }))
}
