'use client'
import Link from "next/link"

const steps = [
  {
    id: 1,
    title: "Select Hub",
    description: "Choose the community sector that aligns with your interests or goals.",
  },
  {
    id: 2,
    title: "Access Tools",
    description: "Utilize sector-specific tools and resources to grow and succeed.",
  },
  {
    id: 3,
    title: "Engage & Collaborate",
    description: "Connect with others, share opportunities, and build collaborations within your sector.",
  },
  {
    id: 4,
    title: "Grow Your Impact",
    description: "Leverage community networks to expand your reach and achieve your goals.",
  },
]

const HowItWorks = () => {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="text-center mb-12">
        <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-4">
          How Nexa Works
        </h2>
        <p className="text-gray-600 max-w-2xl mx-auto">
          Seamlessly connect with your community sector through dedicated hubs designed for your specific needs.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {steps.map((step) => (
          <div
            key={step.id}
            className="border border-gray-200 rounded-lg p-6 hover:shadow-lg transition-shadow"
          >
            <div className="text-sm font-semibold text-gray-900 mb-2">
              {step.title}
            </div>
            <p className="text-gray-600 text-sm">
              {step.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}

export default HowItWorks
