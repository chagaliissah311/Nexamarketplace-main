"use client"

export default function StoreSwitcher({ stores = [], activeStoreId, onSelect, disabled = false }) {
  if (stores.length < 2) return null

  return (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <span className="font-medium">Current store</span>
      <select
        aria-label="Current store"
        value={activeStoreId || ""}
        disabled={disabled}
        onChange={(event) => onSelect(event.target.value)}
        className="max-w-[16rem] rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
      >
        {stores.map((store) => (
          <option key={store.id} value={store.id}>
            {store.name} - {store.storeType === "RENTALS" ? "Landlord store" : "General store"}
          </option>
        ))}
      </select>
    </label>
  )
}
