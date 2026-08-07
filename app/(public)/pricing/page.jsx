"use client";

import { useState, useEffect } from "react";
import Loading from "@/components/Loading";

export default function PricingPage() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/subscribe/plans")
      .then((r) => r.json())
      .then((data) => setPlans(data.plans || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <div className="mx-auto max-w-[900px] my-16 px-4">
      <div className="text-center mb-12">
        <h1 className="text-3xl font-bold text-slate-800">Subscription Plans</h1>
        <p className="text-gray-500 mt-2">Support your favorite creators with a recurring plan</p>
      </div>

      {plans.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="text-2xl font-medium">No plans available yet</p>
          <p className="mt-2">Creators will add subscription plans here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div key={plan.id} className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition p-6 flex flex-col">
              <div className="flex-1">
                <h3 className="font-semibold text-lg text-slate-800">{plan.name}</h3>
                <p className="text-xs text-gray-400 mt-1">{plan.store?.name || "Creator"}</p>
                {plan.description && <p className="text-sm text-gray-500 mt-3">{plan.description}</p>}
                {plan.trialDays > 0 && (
                  <p className="text-xs text-green-600 mt-2 bg-green-50 inline-block px-2 py-0.5 rounded">
                    {plan.trialDays} day free trial
                  </p>
                )}
              </div>

              <div className="mt-6 border-t pt-4">
                <div className="text-3xl font-bold text-slate-800">
                  KES {Number(plan.price).toLocaleString()}
                  <span className="text-sm font-normal text-gray-400">/{plan.interval}</span>
                </div>
                <button
                  onClick={() => fetch("/api/subscribe/user", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ planId: plan.id }) })}
                  className="w-full mt-3 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg font-semibold transition"
                >
                  Subscribe
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}