import { assets } from '../assets/assets.js'

export const educationInstitutions = [
  {
    name: 'University of Eldoret',
    slug: 'university-of-eldoret',
    image: assets.school1,
    location: 'Eldoret, Kenya',
    established: '2010',
    type: 'Public University',
    description:
      'A leading public university with strong programs in agriculture, education, business, and engineering.',
    highlights: [
      'Top agricultural sciences faculty in the Rift Valley',
      'Modern research labs and teaching farms',
      'Student support services for campus life and accommodation',
    ],
    documents: [
      {
        title: 'Admission requirements',
        slug: 'admission-requirements',
        description: 'The official admission requirements for undergraduate programs.',
        pdfUrl: '/pdfs/eldoret/admission-requirements.pdf',
      },
      {
        title: 'Programme guides',
        slug: 'programme-guides',
        description: 'Detailed programme guides for all faculties and departments.',
        pdfUrl: '/pdfs/eldoret/programme-guides.pdf',
      },
      {
        title: 'Campus map',
        slug: 'campus-map',
        description: 'A full campus map with buildings, hostels, and student services.',
        pdfUrl: '/pdfs/eldoret/campus-map.pdf',
      },
      {
        title: 'Fees and scholarship information',
        slug: 'fees-and-scholarship-information',
        description: 'Fees, scholarships, and funding information for students.',
        pdfUrl: '/pdfs/eldoret/fees-and-scholarship-information.pdf',
      },
    ],
    courses: [
      {
        title: 'Agriculture and Biotechnology',
        slug: 'agriculture-and-biotechnology',
        description: 'Undergraduate programs in agriculture, biotechnology, and food systems.',
        units: [
          {
            title: 'Bachelor of Science in Agriculture',
            slug: 'bsc-agriculture',
            description: 'A full undergraduate degree in modern agricultural science and production systems.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-agriculture.pdf',
          },
          {
            title: 'Bachelor of Science in Horticulture',
            slug: 'bsc-horticulture',
            description: 'Study crop production, nursery management, and post-harvest systems.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-horticulture.pdf',
          },
          {
            title: 'Bachelor of Science in Seed Science and Technology',
            slug: 'bsc-seed-science-and-technology',
            description: 'Learn seed production, quality, testing, and distribution systems.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-seed-science-and-technology.pdf',
          },
          {
            title: 'Bachelor of Science in Soil and Land Use Management',
            slug: 'bsc-soil-land-use-management',
            description: 'Focus on soil science, land use planning, and sustainable management.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-soil-land-use-management.pdf',
          },
          {
            title: 'Bachelor of Science in Agricultural Biotechnology',
            slug: 'bsc-agricultural-biotechnology',
            description: 'Explore genetic engineering, crop improvement, and biosafety.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-agricultural-biotechnology.pdf',
          },
          {
            title: 'Bachelor of Science in Agribusiness Management',
            slug: 'bsc-agribusiness-management',
            description: 'Develop business skills for agricultural enterprises and value chains.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-agribusiness-management.pdf',
          },
          {
            title: 'Bachelor of Science in Agricultural Economics',
            slug: 'bsc-agricultural-economics',
            description: 'Study economic principles for agriculture, markets, and rural development.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-agricultural-economics.pdf',
          },
          {
            title: 'Bachelor of Science in Agricultural Extension Education',
            slug: 'bsc-agricultural-extension-education',
            description: 'Prepare extension officers for community agricultural training and outreach.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-agricultural-extension-education.pdf',
          },
          {
            title: 'Bachelor of Science in Apparel and Fashion Design',
            slug: 'bsc-apparel-fashion-design',
            description: 'Learn fashion design principles, garment construction, and apparel marketing.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-apparel-fashion-design.pdf',
          },
          {
            title: 'Bachelor of Science in Animal Science and Management',
            slug: 'bsc-animal-science-and-management',
            description: 'Focus on livestock production, breeding, and animal health management.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-animal-science-and-management.pdf',
          },
          {
            title: 'Bachelor of Science in Food Science and Nutrition',
            slug: 'bsc-food-science-and-nutrition',
            description: 'Study food composition, processing, nutrition, and safety.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-food-science-and-nutrition.pdf',
          },
          {
            title: 'Bachelor of Science in Food Operations Management',
            slug: 'bsc-food-operations-management',
            description: 'Learn food service operations, logistics, and quality control.',
            pdfUrl: '/pdfs/eldoret/agriculture/bsc-food-operations-management.pdf',
          },
        ],
      },
      {
        title: 'Arts and Social Sciences',
        slug: 'arts-and-social-sciences',
        description: 'Undergraduate arts and social science programs.',
        units: [
          {
            title: 'Bachelor of Arts in Development Studies',
            slug: 'ba-development-studies',
            description: 'Learn development theory, policy, and social change practice.',
            pdfUrl: '/pdfs/eldoret/arts/ba-development-studies.pdf',
          },
          {
            title: 'Bachelor of Arts in Disaster Management',
            slug: 'ba-disaster-management',
            description: 'Study disaster risk reduction, emergency response, and resilience.',
            pdfUrl: '/pdfs/eldoret/arts/ba-disaster-management.pdf',
          },
          {
            title: 'Bachelor of Arts in Social Work',
            slug: 'ba-social-work',
            description: 'Prepare for counselling, community support, and social welfare practice.',
            pdfUrl: '/pdfs/eldoret/arts/ba-social-work.pdf',
          },
          {
            title: 'Bachelor of Arts in Human Resource Management',
            slug: 'ba-human-resource-management',
            description: 'Develop HR skills for recruitment, training, and employee relations.',
            pdfUrl: '/pdfs/eldoret/arts/ba-human-resource-management.pdf',
          },
        ],
      },
      {
        title: 'Business Economics and Management Sciences',
        slug: 'business-economics-and-management-sciences',
        description: 'Undergraduate business, economics, and management programs.',
        units: [
          {
            title: 'Bachelor of Tourism Management',
            slug: 'bsc-tourism-management',
            description: 'Learn tourism planning, hospitality, and destination management.',
            pdfUrl: '/pdfs/eldoret/business/bsc-tourism-management.pdf',
          },
          {
            title: 'Bachelor of Travel and Tour Operations Management',
            slug: 'bsc-travel-tour-operations-management',
            description: 'Study travel operations, tour design, and customer experience.',
            pdfUrl: '/pdfs/eldoret/business/bsc-travel-tour-operations-management.pdf',
          },
          {
            title: 'Bachelor of Hotel Management',
            slug: 'bsc-hotel-management',
            description: 'Focus on hotel operations, events, and hospitality service quality.',
            pdfUrl: '/pdfs/eldoret/business/bsc-hotel-management.pdf',
          },
          {
            title: 'Bachelor of Commerce',
            slug: 'bcom',
            description: 'Coverage of accounting, finance, marketing, and business operations.',
            pdfUrl: '/pdfs/eldoret/business/bcom.pdf',
          },
          {
            title: 'Bachelor of Science in Project Planning and Management',
            slug: 'bsc-project-planning-management',
            description: 'Study project planning, monitoring, and implementation techniques.',
            pdfUrl: '/pdfs/eldoret/business/bsc-project-planning-management.pdf',
          },
          {
            title: 'Bachelor of Business Management (BBM)',
            slug: 'bbm',
            description: 'A practical business management degree with strong enterprise focus.',
            pdfUrl: '/pdfs/eldoret/business/bbm.pdf',
          },
          {
            title: 'Bachelor of Science in Entrepreneurship',
            slug: 'bsc-entrepreneurship',
            description: 'Learn innovation, startup strategy, and small business growth.',
            pdfUrl: '/pdfs/eldoret/business/bsc-entrepreneurship.pdf',
          },
          {
            title: 'Bachelor of Economics',
            slug: 'bsc-economics',
            description: 'Study macro/micro economics, policy analysis, and economic research.',
            pdfUrl: '/pdfs/eldoret/business/bsc-economics.pdf',
          },
        ],
      },
      {
        title: 'Education',
        slug: 'education',
        description: 'Undergraduate education programs and teaching qualifications.',
        units: [
          {
            title: 'Bachelor of Education Science',
            slug: 'bed-science',
            description: 'Prepare to teach science subjects in secondary schools.',
            pdfUrl: '/pdfs/eldoret/education/bed-science.pdf',
          },
          {
            title: 'Bachelor of Education Arts',
            slug: 'bed-arts',
            description: 'Train teachers for arts and humanities classrooms.',
            pdfUrl: '/pdfs/eldoret/education/bed-arts.pdf',
          },
          {
            title: 'Bachelor of Education in Technology Education',
            slug: 'bed-technology-education',
            description: 'Focus on technical and vocational teaching methods.',
            pdfUrl: '/pdfs/eldoret/education/bed-technology-education.pdf',
          },
          {
            title: 'Bachelor of Education in Special Needs (Secondary Option)',
            slug: 'bed-special-needs-secondary',
            description: 'Specialized preparation for teaching learners with disabilities.',
            pdfUrl: '/pdfs/eldoret/education/bed-special-needs-secondary.pdf',
          },
          {
            title: 'Bachelor of Education in Home Science and Technology',
            slug: 'bed-home-science-technology',
            description: 'Prepare to teach home science, nutrition, and technology.',
            pdfUrl: '/pdfs/eldoret/education/bed-home-science-technology.pdf',
          },
          {
            title: 'Bachelor of Education in Agricultural Education',
            slug: 'bed-agricultural-education',
            description: 'Train educators for agricultural science and extension education.',
            pdfUrl: '/pdfs/eldoret/education/bed-agricultural-education.pdf',
          },
          {
            title: 'Bachelor of Education in Physical Education & Recreation',
            slug: 'bed-physical-education-recreation',
            description: 'Prepare teachers for physical education and recreation programs.',
            pdfUrl: '/pdfs/eldoret/education/bed-physical-education-recreation.pdf',
          },
          {
            title: 'Bachelor of Education in Early Childhood and Primary Education',
            slug: 'bed-early-childhood-primary-education',
            description: 'Train early childhood and primary school teachers.',
            pdfUrl: '/pdfs/eldoret/education/bed-early-childhood-primary-education.pdf',
          },
        ],
      },
      {
        title: 'Engineering',
        slug: 'engineering',
        description: 'Undergraduate engineering programs focused on agriculture, civil, and mechanical engineering.',
        units: [
          {
            title: 'Bachelor of Engineering in Agricultural and Biosystems Engineering',
            slug: 'beng-agricultural-and-biosystems-engineering',
            description: 'Engineering for agricultural systems, machinery, and bio-processes.',
            pdfUrl: '/pdfs/eldoret/engineering/beng-agricultural-and-biosystems-engineering.pdf',
          },
          {
            title: 'Bachelor of Engineering Civil and Structural Engineering',
            slug: 'beng-civil-and-structural-engineering',
            description: 'Civil engineering program focusing on structural design and infrastructure.',
            pdfUrl: '/pdfs/eldoret/engineering/beng-civil-and-structural-engineering.pdf',
          },
          {
            title: 'Bachelor of Engineering Mechanical and Production Engineering',
            slug: 'beng-mechanical-and-production-engineering',
            description: 'Mechanical and production engineering for manufacturing and systems design.',
            pdfUrl: '/pdfs/eldoret/engineering/beng-mechanical-and-production-engineering.pdf',
          },
        ],
      },
      {
        title: 'Environmental Sciences and Natural Resource Management',
        slug: 'environmental-sciences-and-natural-resource-management',
        description: 'Programs in environmental science and natural resource management.',
        units: [
          {
            title: 'Bachelor of Science in Wildlife Conservation and Management',
            slug: 'bsc-wildlife-conservation-and-management',
            description: 'Learn wildlife protection, habitat management, and conservation policy.',
            pdfUrl: '/pdfs/eldoret/environmental/bsc-wildlife-conservation-and-management.pdf',
          },
          {
            title: 'Bachelor of Science in Fisheries and Aquatic Sciences',
            slug: 'bsc-fisheries-and-aquatic-sciences',
            description: 'Study fisheries biology, aquaculture, and aquatic resource management.',
            pdfUrl: '/pdfs/eldoret/environmental/bsc-fisheries-and-aquatic-sciences.pdf',
          },
          {
            title: 'Bachelor of Science in Natural Resource Management',
            slug: 'bsc-natural-resource-management',
            description: 'Manage forests, water, land, and environmental systems sustainably.',
            pdfUrl: '/pdfs/eldoret/environmental/bsc-natural-resource-management.pdf',
          },
          {
            title: 'Bachelor of Science in Sustainable Energy and Climate Change Systems',
            slug: 'bsc-sustainable-energy-and-climate-change-systems',
            description: 'Study renewable energy, climate adaptation, and sustainability systems.',
            pdfUrl: '/pdfs/eldoret/environmental/bsc-sustainable-energy-and-climate-change-systems.pdf',
          },
          {
            title: 'Bachelor of Science in Water Resource Management',
            slug: 'bsc-water-resource-management',
            description: 'Learn water planning, distribution, and ecosystem management.',
            pdfUrl: '/pdfs/eldoret/environmental/bsc-water-resource-management.pdf',
          },
          {
            title: 'Bachelor of Science in Forestry and Agroforestry',
            slug: 'bsc-forestry-and-agroforestry',
            description: 'Study forest science, agroforestry systems, and tree crop management.',
            pdfUrl: '/pdfs/eldoret/environmental/bsc-forestry-and-agroforestry.pdf',
          },
          {
            title: 'Bachelor of Science in Wood Science and Industrial Processes / Forest Products Technologies',
            slug: 'bsc-wood-science-and-industrial-processes',
            description: 'Explore wood product technology, processing, and forest products engineering.',
            pdfUrl: '/pdfs/eldoret/environmental/bsc-wood-science-and-industrial-processes.pdf',
          },
          {
            title: 'Bachelor of Environmental Science',
            slug: 'bsc-environmental-science',
            description: 'Sustainability science with applied environmental research.',
            pdfUrl: '/pdfs/eldoret/environmental/bsc-environmental-science.pdf',
          },
          {
            title: 'Bachelor of Environmental Studies - Arts',
            slug: 'ba-environmental-studies-arts',
            description: 'Environmental planning from a social science and arts perspective.',
            pdfUrl: '/pdfs/eldoret/environmental/ba-environmental-studies-arts.pdf',
          },
          {
            title: 'Bachelor of Environmental Studies - Science',
            slug: 'bsc-environmental-studies-science',
            description: 'Science-based environmental studies and analysis.',
            pdfUrl: '/pdfs/eldoret/environmental/bsc-environmental-studies-science.pdf',
          },
          {
            title: 'Bachelor of Environmental Biology and Health',
            slug: 'bsc-environmental-biology-and-health',
            description: 'Study ecosystem health, biology, and environmental health systems.',
            pdfUrl: '/pdfs/eldoret/environmental/bsc-environmental-biology-and-health.pdf',
          },
          {
            title: 'Bachelor of Arts in Environmental Planning and Management',
            slug: 'ba-environmental-planning-and-management',
            description: 'Urban planning, environmental management, and policy design.',
            pdfUrl: '/pdfs/eldoret/environmental/ba-environmental-planning-and-management.pdf',
          },
        ],
      },
      {
        title: 'Health and Wellness',
        slug: 'health-and-wellness',
        description: 'Health and wellness programs with a focus on nursing and allied health.',
        units: [
          {
            title: 'BSc in Nursing',
            slug: 'bsc-nursing',
            description: 'Nursing science, clinical practice, and patient care training.',
            pdfUrl: '/pdfs/eldoret/health/bsc-nursing.pdf',
          },
        ],
      },
      {
        title: 'Science',
        slug: 'science',
        description: 'Science programs covering biology, computing, statistics, and other sciences.',
        units: [
          {
            title: 'Bachelor of Science (B.Sc.)',
            slug: 'bsc-science',
            description: 'General science foundation for advanced specialization.',
            pdfUrl: '/pdfs/eldoret/science/bsc-science.pdf',
          },
          {
            title: 'Bachelor of Science in Analytical Chemistry with Computing',
            slug: 'bsc-analytical-chemistry-with-computing',
            description: 'Chemistry and computing for analytical science applications.',
            pdfUrl: '/pdfs/eldoret/science/bsc-analytical-chemistry-with-computing.pdf',
          },
          {
            title: 'Bachelor of Science in Biochemistry',
            slug: 'bsc-biochemistry',
            description: 'Biochemical systems, molecular biology, and lab research.',
            pdfUrl: '/pdfs/eldoret/science/bsc-biochemistry.pdf',
          },
          {
            title: 'Bachelor of Science in Microbiology',
            slug: 'bsc-microbiology',
            description: 'Microbial science, clinical labs, and biotechnology.',
            pdfUrl: '/pdfs/eldoret/science/bsc-microbiology.pdf',
          },
          {
            title: 'Bachelor of Science in Biotechnology and Biosafety',
            slug: 'bsc-biotechnology-and-biosafety',
            description: 'Biotechnology applications and biosafety management.',
            pdfUrl: '/pdfs/eldoret/science/bsc-biotechnology-and-biosafety.pdf',
          },
          {
            title: 'Bachelor of Science in Applied Animal Laboratory Science',
            slug: 'bsc-applied-animal-laboratory-science',
            description: 'Animal lab science and diagnostic techniques.',
            pdfUrl: '/pdfs/eldoret/science/bsc-applied-animal-laboratory-science.pdf',
          },
          {
            title: 'Bachelor of Science in Entomology and Parasitology',
            slug: 'bsc-entomology-and-parasitology',
            description: 'Study insects, parasites, and disease ecology.',
            pdfUrl: '/pdfs/eldoret/science/bsc-entomology-and-parasitology.pdf',
          },
          {
            title: 'Bachelor of Science in Ethnobotany',
            slug: 'bsc-ethnobotany',
            description: 'Explore plant use in culture, medicine, and conservation.',
            pdfUrl: '/pdfs/eldoret/science/bsc-ethnobotany.pdf',
          },
          {
            title: 'Bachelor of Science in Actuarial Science',
            slug: 'bsc-actuarial-science',
            description: 'Actuarial mathematics, risk modeling, and insurance analysis.',
            pdfUrl: '/pdfs/eldoret/science/bsc-actuarial-science.pdf',
          },
          {
            title: 'Bachelor of Science in Applied Statistics with Computing',
            slug: 'bsc-applied-statistics-with-computing',
            description: 'Statistics and computing for quantitative analysis.',
            pdfUrl: '/pdfs/eldoret/science/bsc-applied-statistics-with-computing.pdf',
          },
          {
            title: 'Bachelor of Science in Information Technology',
            slug: 'bsc-information-technology',
            description: 'IT systems, networking, and applied computing.',
            pdfUrl: '/pdfs/eldoret/science/bsc-information-technology.pdf',
          },
          {
            title: 'Bachelor of Science in Computer Science',
            slug: 'bsc-computer-science',
            description: 'Computer science fundamentals, software engineering, and AI.',
            pdfUrl: '/pdfs/eldoret/science/bsc-computer-science.pdf',
          },
          {
            title: 'Bachelor of Science in Informatics',
            slug: 'bsc-informatics',
            description: 'Information systems, data processing, and applied computing.',
            pdfUrl: '/pdfs/eldoret/science/bsc-informatics.pdf',
          },
          {
            title: 'Bachelor of Science with Education',
            slug: 'bsc-with-education',
            description: 'A science degree with teaching and education specialization.',
            pdfUrl: '/pdfs/eldoret/science/bsc-with-education.pdf',
          },
        ],
      },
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
      {
        title: 'Admission criteria',
        slug: 'admission-criteria',
        description: 'Entry requirements and application rules.',
        pdfUrl: '/pdfs/moi/admission-criteria.pdf',
      },
      {
        title: 'Course catalogue',
        slug: 'course-catalogue',
        description: 'Course options and department profiles.',
        pdfUrl: '/pdfs/moi/course-catalogue.pdf',
      },
      {
        title: 'Hostel information',
        slug: 'hostel-information',
        description: 'Hostel accommodation rules and pricing.',
        pdfUrl: '/pdfs/moi/hostel-information.pdf',
      },
      {
        title: 'Academic calendar',
        slug: 'academic-calendar',
        description: 'Important academic dates and term schedules.',
        pdfUrl: '/pdfs/moi/academic-calendar.pdf',
      },
    ],
    courses: [],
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
      {
        title: 'Course overview',
        slug: 'course-overview',
        description: 'Course structures and vocational training options.',
        pdfUrl: '/pdfs/rvtti/course-overview.pdf',
      },
      {
        title: 'Application form',
        slug: 'application-form',
        description: 'Download the application form for admissions.',
        pdfUrl: '/pdfs/rvtti/application-form.pdf',
      },
      {
        title: 'Training workshop outline',
        slug: 'training-workshop-outline',
        description: 'Workshop schedules and learning outcomes.',
        pdfUrl: '/pdfs/rvtti/training-workshop-outline.pdf',
      },
      {
        title: 'Placement support details',
        slug: 'placement-support-details',
        description: 'Information about student placements and industry links.',
        pdfUrl: '/pdfs/rvtti/placement-support-details.pdf',
      },
    ],
    courses: [],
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
      {
        title: 'Admissions brochure',
        slug: 'admissions-brochure',
        description: 'Admissions requirements and application resources.',
        pdfUrl: '/pdfs/eldopoly/admissions-brochure.pdf',
      },
      {
        title: 'Programme fees',
        slug: 'programme-fees',
        description: 'Programme fee schedules and payment options.',
        pdfUrl: '/pdfs/eldopoly/programme-fees.pdf',
      },
      {
        title: 'Scholarship options',
        slug: 'scholarship-options',
        description: 'Scholarship programs and eligibility requirements.',
        pdfUrl: '/pdfs/eldopoly/scholarship-options.pdf',
      },
      {
        title: 'Campus facilities summary',
        slug: 'campus-facilities-summary',
        description: 'Overview of campus facilities and services.',
        pdfUrl: '/pdfs/eldopoly/campus-facilities-summary.pdf',
      },
    ],
    courses: [],
  },
]

export function getInstitutionBySlug(slug) {
  return educationInstitutions.find((institution) => institution.slug === slug)
}

export function getInstitutionSlugs() {
  return educationInstitutions.map((institution) => ({ slug: institution.slug }))
}

export function getInstitutionDocuments(slug) {
  return getInstitutionBySlug(slug)?.documents || []
}

export function getInstitutionDocumentBySlug(slug, documentSlug) {
  return getInstitutionDocuments(slug).find((document) => document.slug === documentSlug)
}

export function getInstitutionCourses(slug) {
  return getInstitutionBySlug(slug)?.courses || []
}

export function getInstitutionCourseBySlug(slug, courseSlug) {
  return getInstitutionCourses(slug).find((course) => course.slug === courseSlug)
}

export function getInstitutionCourseUnitBySlug(slug, courseSlug, unitSlug) {
  return getInstitutionCourseBySlug(slug, courseSlug)?.units?.find((unit) => unit.slug === unitSlug)
}

export function getInstitutionCourseParams() {
  return educationInstitutions.flatMap((institution) =>
    (institution.courses || []).map((course) => ({ slug: institution.slug, course: course.slug }))
  )
}

export function getInstitutionDocumentParams() {
  return educationInstitutions.flatMap((institution) =>
    (institution.documents || []).map((document) => ({ slug: institution.slug, doc: document.slug }))
  )
}

export function getInstitutionCourseUnitParams() {
  return educationInstitutions.flatMap((institution) =>
    (institution.courses || []).flatMap((course) =>
      (course.units || []).map((unit) => ({ slug: institution.slug, course: course.slug, unit: unit.slug }))
    )
  )
}
