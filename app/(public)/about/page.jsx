export const metadata = {
  title: "About | Nexamarketplace",
  description: "About Nexamarketplace — the creative marketplace for Kenyan talent.",
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-6 py-16">
        <h1 className="text-3xl font-bold text-slate-800 mb-4">About Us</h1>
        <p className="text-sm text-slate-500 mb-8">
          <strong>Effective Date:</strong> June 3, 2026 <br />
          <strong>Last Updated:</strong> June 3, 2026
        </p>

        <div className="prose prose-slate max-w-none space-y-6">
          <p className="text-slate-600 leading-relaxed">
            Nexamarketplace is a Kenyan-first creative marketplace where buyers can discover and book talent in dance, music, drama, film, coaching, and rentals, while vendors manage storefronts, services, and orders in one place.
          </p>
          <p className="text-slate-600 leading-relaxed">
            Our mission is to make it easier for creative professionals to monetize their work and for clients to find trusted, verified providers with clear booking, payment, and support workflows.
          </p>
          <h2 className="text-xl font-semibold text-slate-800 mb-3">What we offer</h2>
          <ul className="list-disc pl-5 text-slate-600 space-y-2">
            <li>Vendor storefronts for services and products</li>
            <li>Secure checkout and booking tools</li>
            <li>Order tracking and dispute resolution</li>
            <li>Vendor payouts and balance management</li>
            <li>Messaging between buyers and vendors</li>
            <li>Reviews and ratings for verified purchases</li>
          </ul>
          <h2 className="text-xl font-semibold text-slate-800 mb-3">Contact</h2>
          <p className="text-slate-600 leading-relaxed">
            For questions or support, reach us at <a href="mailto:chagaliissah311@gmail.com" className="text-indigo-600 hover:underline">chagaliissah311@gmail.com</a>.
          </p>
        </div>
      </div>
    </div>
  );
}

