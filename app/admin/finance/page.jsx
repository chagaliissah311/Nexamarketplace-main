'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { CircleDollarSign, CreditCard, Receipt, RotateCcw, Wallet } from 'lucide-react'
import Loading from '@/components/Loading'

const money = (value) => `KSh ${Number(value || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function localDateTime() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

const emptyForm = () => ({
  type: 'INCOME',
  amount: '',
  category: '',
  description: '',
  counterparty: '',
  paymentMethod: 'MPESA',
  reference: '',
  transactionAt: localDateTime(),
  notes: '',
})

async function readResponse(response) {
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || 'Unable to load finance data')
  return body
}

export default function FinancePage() {
  const [analytics, setAnalytics] = useState(null)
  const [ledger, setLedger] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadData = useCallback(async () => {
    const [analyticsResponse, ledgerResponse] = await Promise.all([
      fetch('/api/admin/analytics', { cache: 'no-store' }),
      fetch('/api/admin/external-transactions', { cache: 'no-store' }),
    ])
    const [nextAnalytics, nextLedger] = await Promise.all([
      readResponse(analyticsResponse),
      readResponse(ledgerResponse),
    ])
    setAnalytics(nextAnalytics)
    setLedger(nextLedger)
  }, [])

  useEffect(() => {
    loadData()
      .catch((loadError) => setError(loadError.message))
      .finally(() => setLoading(false))
  }, [loadData])

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/admin/external-transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount),
          transactionAt: new Date(form.transactionAt).toISOString(),
        }),
      })
      await readResponse(response)
      await loadData()
      setForm(emptyForm())
      setNotice('External transaction recorded.')
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Loading />
  if (!analytics || !ledger) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 text-sm text-red-700" role="alert">
        {error || 'Unable to load finance data.'}
      </div>
    )
  }

  const platformRevenue = Number(analytics.marketplaceRevenue || 0)
    + Number(analytics.ticketRevenue || 0)
    + Number(analytics.voteRevenue || 0) / 100
    + Number(analytics.serviceBookingRevenue || 0)
  const combinedIncome = platformRevenue + ledger.income
  const netRecorded = combinedIncome - ledger.expenses
  const cards = [
    ['Marketplace revenue', money(analytics.marketplaceRevenue), CircleDollarSign],
    ['Ticket revenue', money(analytics.ticketRevenue), Receipt],
    ['Voting revenue', money(Number(analytics.voteRevenue) / 100), CreditCard],
    ['Refund cases', analytics.refunds, RotateCcw],
    ['Total money received', money(combinedIncome), CircleDollarSign],
    ['External money received', money(ledger.income), Receipt],
    ['External money paid out', money(ledger.expenses), Wallet],
    ['Net recorded cash flow', money(netRecorded), Wallet],
  ]

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#6C63FF]">Financial operations</p>
        <h2 className="mt-1 text-2xl font-bold">Finance center</h2>
        <p className="mt-1 text-slate-500">Platform revenue and manually recorded money handled outside the platform.</p>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
      {notice && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{notice}</p>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Finance totals">
        {cards.map(([label, value, Icon]) => (
          <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5">
            <Icon className="text-[#6C63FF]" aria-hidden="true" />
            <p className="mt-4 text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold">{value}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="external-transaction-heading">
        <h3 id="external-transaction-heading" className="text-lg font-bold">Record an external transaction</h3>
        <p className="mt-1 text-sm text-slate-500">For money received or paid outside NexaAfriqa. These entries do not create platform orders or payments.</p>
        <form className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={handleSubmit}>
          <label className="text-sm font-medium text-slate-700">
            Transaction type
            <select className="ui-input" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
              <option value="INCOME">Money received</option>
              <option value="EXPENSE">Money paid out</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">
            Amount (KSh)
            <input className="ui-input" type="number" min="0.01" max="9999999999.99" step="0.01" required value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Date and time
            <input className="ui-input" type="datetime-local" required value={form.transactionAt} onChange={(event) => setForm({ ...form, transactionAt: event.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Category
            <input className="ui-input" maxLength={80} required placeholder="e.g. Event booking" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Description
            <input className="ui-input" maxLength={200} required placeholder="What was this transaction for?" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Payment method
            <select className="ui-input" value={form.paymentMethod} onChange={(event) => setForm({ ...form, paymentMethod: event.target.value })}>
              <option value="MPESA">M-Pesa</option>
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="CARD">Card</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">
            Customer or payee
            <input className="ui-input" maxLength={160} value={form.counterparty} onChange={(event) => setForm({ ...form, counterparty: event.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Reference
            <input className="ui-input" maxLength={120} value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-3">
            Notes
            <textarea className="ui-input min-h-20" maxLength={1000} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
          </label>
          <div className="sm:col-span-2 lg:col-span-3">
            <button type="submit" disabled={saving} className="ui-button ui-button-primary">
              {saving ? 'Saving transaction…' : 'Save transaction'}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white" aria-labelledby="external-transactions-list-heading">
        <div className="border-b border-slate-100 p-5">
          <h3 id="external-transactions-list-heading" className="font-bold">Recent external transactions</h3>
          <p className="mt-1 text-xs text-slate-500">Showing the latest {ledger.transactions.length} of {ledger.total} entries.</p>
        </div>
        {ledger.transactions.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No external transactions have been recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Transaction</th>
                  <th className="px-5 py-3">Category / method</th>
                  <th className="px-5 py-3">Counterparty / reference</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className="whitespace-nowrap px-5 py-4">{new Date(transaction.transactionAt).toLocaleString('en-KE')}</td>
                    <td className="px-5 py-4">
                      <p className="font-semibold">{transaction.description}</p>
                      <p className="mt-1 text-xs text-slate-500">{transaction.type === 'INCOME' ? 'Money received' : 'Money paid out'}</p>
                      {transaction.notes && <p className="mt-1 max-w-sm text-xs text-slate-500">{transaction.notes}</p>}
                    </td>
                    <td className="px-5 py-4">
                      <p>{transaction.category}</p>
                      <p className="mt-1 text-xs text-slate-500">{transaction.paymentMethod.replaceAll('_', ' ')}</p>
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      <p>{transaction.counterparty || '—'}</p>
                      <p className="mt-1 text-xs">{transaction.reference || 'No reference'}</p>
                    </td>
                    <td className={`whitespace-nowrap px-5 py-4 text-right font-bold ${transaction.type === 'INCOME' ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {transaction.type === 'INCOME' ? '+' : '−'}{money(transaction.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <Link href="/admin/payouts" className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-violet-300">
          <Wallet className="text-[#6C63FF]" aria-hidden="true" />
          <h3 className="mt-4 font-bold">Payout queue</h3>
          <p className="mt-1 text-xs text-slate-500">Review vendor withdrawal requests and settlement status.</p>
        </Link>
        <Link href="/admin/orders" className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-violet-300">
          <RotateCcw className="text-[#6C63FF]" aria-hidden="true" />
          <h3 className="mt-4 font-bold">Refund operations</h3>
          <p className="mt-1 text-xs text-slate-500">Inspect paid orders, cancellations, disputes, and refunds.</p>
        </Link>
        <Link href="/admin/analytics" className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-violet-300">
          <CircleDollarSign className="text-[#6C63FF]" aria-hidden="true" />
          <h3 className="mt-4 font-bold">Revenue analytics</h3>
          <p className="mt-1 text-xs text-slate-500">Compare every platform revenue channel.</p>
        </Link>
      </section>
    </div>
  )
}
