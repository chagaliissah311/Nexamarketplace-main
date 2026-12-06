import { createShareMetadata } from "@/lib/shareMetadata";

export const metadata = createShareMetadata({
  title: "Privacy Policy | NexaAfriqa",
  description: "Learn how NexaAfriqa collects, uses, and protects your personal information.",
  path: "/privacy-policy",
  type: "article",
});

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-6 py-16">
        <h1 className="text-3xl font-bold text-slate-800 mb-2">Privacy Policy</h1>
        <p className="text-sm text-slate-500 mb-8">
          <strong>Effective Date:</strong> June 3, 2026 <br />
          <strong>Last Updated:</strong> June 3, 2026
        </p>

        <div className="prose prose-slate max-w-none">
          <section className="mb-10">
            <h2 className="text-xl font-semibold text-slate-800 mb-3">1. Introduction</h2>
            <p className="text-slate-600 leading-relaxed">
              Welcome to nexafrica-main.vercel.app (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;). We are committed to protecting your privacy and ensuring that your personal information is handled in a safe and responsible manner. This Privacy Policy explains how we collect, use, and protect your information when you visit our website at <a href="https://nexafrica-main.vercel.app" className="text-indigo-600 hover:underline">https://nexafrica-main.vercel.app</a> (the &quot;Service&quot;).
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-xl font-semibold text-slate-800 mb-3">2. Information We Collect</h2>
            <p className="text-slate-600 leading-relaxed mb-2">We may collect the following types of information:</p>
            <ul className="list-disc pl-5 text-slate-600 space-y-2">
              <li><strong>Personal Information:</strong> Name, email address, postal address, phone number, and other contact details when you provide them to us.</li>
              <li><strong>Payment Information:</strong> Credit card details, billing address, and transaction history when you make purchases.</li>
            </ul>
          </section>

          <section className="mb-10">
            <h2 className="text-xl font-semibold text-slate-800 mb-3">3. How We Use Your Information</h2>
            <p className="text-slate-600 leading-relaxed mb-2">We use the collected information for the following purposes:</p>
            <ul className="list-disc pl-5 text-slate-600 space-y-2">
              <li>To provide, operate, and maintain our website and services</li>
              <li>To improve, personalize, and expand our website</li>
              <li>To understand and analyze how you use our website</li>
              <li>To develop new products, services, features, and functionality</li>
              <li>To communicate with you, either directly or through one of our partners</li>
              <li>To send you newsletters, marketing communications, and promotional materials</li>
              <li>To process your transactions and manage your orders</li>
              <li>To find and prevent fraud</li>
              <li>To comply with legal obligations</li>
            </ul>
          </section>

          <section className="mb-10">
            <h2 className="text-xl font-semibold text-slate-800 mb-3">4. Third-Party Services</h2>
            <p className="text-slate-600 leading-relaxed mb-2">We may use third-party services that collect, monitor, and analyze data. These services include:</p>
            <p className="text-slate-600 leading-relaxed">
              <strong>Payment Processors:</strong> We use secure third-party payment processors to handle transactions. These services collect and process payment information securely.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-xl font-semibold text-slate-800 mb-3">6. Data Security</h2>
            <p className="text-slate-600 leading-relaxed">
              The security of your personal information is important to us, but remember that no method of transmission over the Internet or method of electronic storage is 100% secure. While we strive to use commercially acceptable means to protect your personal information, we cannot guarantee its absolute security.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-xl font-semibold text-slate-800 mb-3">7. Your Privacy Rights</h2>
            <p className="text-slate-600 leading-relaxed mb-2">Depending on your location, you may have the following rights:</p>
            <ul className="list-disc pl-5 text-slate-600 space-y-2">
              <li>The right to access your personal information</li>
              <li>The right to correct or update your personal information</li>
              <li>The right to delete your personal information</li>
              <li>The right to restrict processing of your personal information</li>
              <li>The right to data portability</li>
              <li>The right to object to processing</li>
              <li>The right to withdraw consent</li>
            </ul>

            <h3 className="text-lg font-semibold text-slate-800 mt-6 mb-3">GDPR (General Data Protection Regulation)</h3>
            <p className="text-slate-600 leading-relaxed mb-2">
              If you are a resident of the European Economic Area (EEA), you have additional data protection rights under the GDPR. These include:
            </p>
            <ul className="list-disc pl-5 text-slate-600 space-y-2">
              <li>The right to be informed about the collection and use of your personal data</li>
              <li>The right of access to your personal data</li>
              <li>The right to rectify inaccurate personal data</li>
              <li>The right to erase your personal data</li>
              <li>The right to restrict processing of your personal data</li>
              <li>The right to data portability</li>
              <li>The right to object to the processing of your data</li>
              <li>Rights in relation to automated decision-making and profiling</li>
            </ul>
            <p className="text-slate-600 leading-relaxed mt-4">
              If you wish to exercise any of these rights, please contact us at <a href="mailto:chagaliissah311@gmail.com" className="text-indigo-600 hover:underline">chagaliissah311@gmail.com</a>.
            </p>

            <h3 className="text-lg font-semibold text-slate-800 mt-6 mb-3">CCPA (California Consumer Privacy Act)</h3>
            <p className="text-slate-600 leading-relaxed mb-2">
              If you are a California resident, you have specific rights regarding your personal information under the CCPA, including:
            </p>
            <ul className="list-disc pl-5 text-slate-600 space-y-2">
              <li>The right to know what personal information we collect, use, disclose, and sell</li>
              <li>The right to request deletion of your personal information</li>
              <li>The right to opt out of the sale of your personal information</li>
              <li>The right to non-discrimination for exercising your rights</li>
            </ul>
            <p className="text-slate-600 leading-relaxed mt-4">
              To exercise your CCPA rights, please contact us at <a href="mailto:chagaliissah311@gmail.com" className="text-indigo-600 hover:underline">chagaliissah311@gmail.com</a>.
            </p>
            <p className="text-slate-600 leading-relaxed mt-2">
              We do not sell personal information of our users.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-xl font-semibold text-slate-800 mb-3">10. Changes to This Privacy Policy</h2>
            <p className="text-slate-600 leading-relaxed">
              We may update our Privacy Policy from time to time. We will notify you of any changes by posting the new Privacy Policy on this page and updating the &quot;Last Updated&quot; date. You are advised to review this Privacy Policy periodically for any changes.
            </p>
          </section>

          <section className="mb-10">
            <h2 className="text-xl font-semibold text-slate-800 mb-3">11. Contact Us</h2>
            <p className="text-slate-600 leading-relaxed mb-2">If you have any questions about this Privacy Policy, please contact us:</p>
            <ul className="list-disc pl-5 text-slate-600 space-y-2">
              <li>By email: <a href="mailto:chagaliissah311@gmail.com" className="text-indigo-600 hover:underline">chagaliissah311@gmail.com</a></li>
              <li>On our website: <a href="https://nexafrica-main.vercel.app" className="text-indigo-600 hover:underline">https://nexafrica-main.vercel.app</a></li>
            </ul>
            <p className="text-slate-500 text-sm mt-4 italic">
              This privacy policy was generated on June 3, 2026 and should be reviewed by a legal professional to ensure compliance with applicable laws in your jurisdiction.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}