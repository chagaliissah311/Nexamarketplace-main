'use client';

import { useEffect, useState } from "react";
import { LoaderCircle, UserPlus, UserX } from "lucide-react";

export default function FundraisingAdminAccessConsole() {
  const [memberships, setMemberships] = useState([]);
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("moderator");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    const response = await fetch("/api/admin/fundraising/access", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load staff roles");
    setMemberships(data.memberships || []);
  }

  useEffect(() => { load().catch((caughtError) => setError(caughtError.message)); }, []);

  async function assign(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/fundraising/access", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, role }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to assign role");
      setUserId("");
      await load();
    } catch (caughtError) { setError(caughtError.message); }
    finally { setBusy(false); }
  }

  async function revoke(targetUserId) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/fundraising/access", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: targetUserId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to revoke role");
      await load();
    } catch (caughtError) { setError(caughtError.message); }
    finally { setBusy(false); }
  }

  return (
    <section className="space-y-5">
      <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">Super admin</p><h2 className="mt-1 text-xl font-bold">Fundraising staff access</h2></div>
      <form onSubmit={assign} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[1fr_180px_auto] sm:items-end">
        <div><label htmlFor="fundraising-admin-user" className="block text-xs font-semibold text-slate-700">User ID</label><input id="fundraising-admin-user" value={userId} onChange={(event) => setUserId(event.target.value)} required className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></div>
        <div><label htmlFor="fundraising-admin-role" className="block text-xs font-semibold text-slate-700">Role</label><select id="fundraising-admin-role" value={role} onChange={(event) => setRole(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"><option value="moderator">Moderator</option><option value="finance">Finance</option><option value="super_admin">Super admin</option></select></div>
        <button disabled={busy} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle className="animate-spin" size={15} /> : <UserPlus size={15} />}Assign role</button>
      </form>
      {error ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      <div className="divide-y divide-slate-200 border-y border-slate-200">{memberships.map((member) => <div key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold text-slate-900">{member.userName}</p><p className="text-xs text-slate-500">{member.userEmail} · {member.userId}</p></div><div className="flex items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${member.isActive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{member.role.replaceAll("_", " ")}{member.isActive ? "" : " · disabled"}</span><button type="button" disabled={busy} onClick={() => revoke(member.userId)} title="Revoke role" className="grid size-9 place-items-center rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-50"><UserX size={15} /></button></div></div>)}</div>
    </section>
  );
}