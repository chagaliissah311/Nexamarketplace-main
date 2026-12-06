import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "Terms of Service | NexaAfriqa",
  description: "Review the terms for using NexaAfriqa's marketplace, services, and platform features.",
  path: "/terms-of-service",
  type: "article",
});

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-6 py-16">
        <h1 className="text-3xl font-bold text-slate-800 mb-2">Terms of Service</h1>
        <p className="text-sm text-slate-500 mb-8">
          <strong>Effective Date:</strong> June 3, 2026 <br />
          <strong>Last Updated:</strong> June 3, 2026
        </p>

        <div className="prose prose-slate max-w-none space-y-6">
          <p className="text-slate-600 leading-relaxed">
            By accessing or using NexaAfriqa, you agree to these Terms of Service. Our platform connects buyers with vendors for events, media, rentals, coaching, and related creative services.
          </p>
          <h2 className="text-xl font-semibold text-slate-800 mb-3">1. Accounts</h2>
          <p className="text-slate-600 leading-relaxed">
            You are responsible for maintaining the confidentiality of your account and for all activity under your account.
          </p>
          <h2 className="text-xl font-semibold text-slate-800 mb-3">2. Payments</h2>
          <p className="text-slate-600 leading-relaxed">
            Payments are currently processed through PayHero. Fees, refunds, and disputes are governed by platform rules and the payment provider terms.
          </p>
          <h2 className="text-xl font-semibold text-slate-800 mb-3">3. Prohibited Use</h2>
          <p className="text-slate-600 leading-relaxed">
            You may not use the service for unlawful activity, fraud, harassment, or abuse of other users.
          </p>
          <h2 className="text-xl font-semibold text-slate-800 mb-3">4. Contact</h2>
          <p className="text-slate-600 leading-relaxed">
            For legal inquiries, contact us at <a href="mailto:chagaliissah311@gmail.com" className="text-indigo-600 hover:underline">chagaliissah311@gmail.com</a>.
          </p>
        </div>
      </div>
    </div>
  );
}
