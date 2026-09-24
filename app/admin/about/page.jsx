'use client'

import { useEffect, useState } from 'react'
import { Plus, Save, Trash2, X } from 'lucide-react'
import { clearHomepageConfigClientCache } from '@/hooks/useHomepageConfig'

const DEFAULT_ABOUT = {
  published: true,
  eyebrow: 'THE PEOPLE BEHIND NEXAAFRIQA',
  title: "Built for Africa's next opportunity.",
  intro: 'NexaAfriqa is a Kenyan-first marketplace connecting people, talent, services, products, and learning in one trusted place.',
  vision: 'To make opportunity easier to discover, access, and grow across Africa.',
  mission: 'We equip creators, local businesses, and communities with practical tools to be seen, trusted, and paid fairly.',
  contactEmail: 'chagaliissah311@gmail.com',
  leadership: [
    { id: 'issah-chagali', name: 'Issah Chagali', role: 'Founder', bio: '', image: '', profileUrl: '', socialLinks: [] },
    { id: 'joshua-pkemoi', name: 'Joshua Pkemoi', role: 'Chief Executive Officer', bio: '', image: '', profileUrl: '', socialLinks: [] },
  ],
  contributors: [],
  sponsors: [],
  ambassadors: [],
}

const GROUPS = [['leadership', 'Founders & executive leadership'], ['contributors', 'Biggest contributors'], ['sponsors', 'Sponsors'], ['ambassadors', 'Brand ambassadors']]
const SOCIAL_PLATFORMS = [['linkedin', 'LinkedIn'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['x', 'X'], ['youtube', 'YouTube'], ['website', 'Website']]
const blankPerson = () => ({ id: `person-${Date.now()}`, name: '', role: '', bio: '', image: '', profileUrl: '', socialLinks: [] })

function Field({ label, value, onChange, textarea = false }) {
  const Element = textarea ? 'textarea' : 'input'
  return <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span><Element value={value || ''} onChange={onChange} rows={textarea ? 3 : undefined} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" /></label>
}

function SocialFields({ links, onAdd, onUpdate, onRemove }) {
  return <div className="sm:col-span-2"><div className="flex items-center justify-between"><span className="mb-1.5 block text-xs font-semibold text-slate-600">Social media links</span><button type="button" onClick={onAdd} className="text-xs font-semibold text-[#6C63FF] hover:underline">+ Add social</button></div><div className="space-y-2">{(links || []).map((link, index) => <div key={index} className="flex gap-2"><select value={link.platform || ''} onChange={event => onUpdate(index, { platform: event.target.value })} className="w-32 rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm"><option value="">Platform</option>{SOCIAL_PLATFORMS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><input value={link.url || ''} onChange={event => onUpdate(index, { url: event.target.value })} placeholder="https://..." className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-400"/><button type="button" onClick={() => onRemove(index)} className="px-2 text-slate-400 hover:text-red-600" aria-label="Remove social link"><X size={16}/></button></div>)}</div></div>
}

export default function AdminAboutPage() {
  const [config, setConfig] = useState(DEFAULT_ABOUT)
  const [homepage, setHomepage] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    fetch('/api/homepage', { cache: 'no-store' }).then(response => response.json()).then(data => { setHomepage(data); setConfig({ ...DEFAULT_ABOUT, ...(data.aboutPage || {}) }) }).catch(() => setMessage('Unable to load the public profile.')).finally(() => setLoading(false))
  }, [])

  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }))
  const updatePerson = (group, index, patch) => update(group, config[group].map((person, personIndex) => personIndex === index ? { ...person, ...patch } : person))
  const addPerson = group => update(group, [...config[group], blankPerson()])
  const removePerson = (group, index) => update(group, config[group].filter((_, personIndex) => personIndex !== index))
  const readImage = (group, index, file) => { if (!file) return; const reader = new FileReader(); reader.onload = () => updatePerson(group, index, { image: String(reader.result || '') }); reader.readAsDataURL(file) }
  const save = async () => { setSaving(true); setMessage(''); try { const response = await fetch('/api/homepage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...homepage, aboutPage: config }) }); if (!response.ok) throw new Error((await response.json()).error || 'Save failed'); clearHomepageConfigClientCache(); setHomepage(current => ({ ...current, aboutPage: config })); setMessage('Public profile published successfully.') } catch (error) { setMessage(error.message || 'Unable to save public profile.') } finally { setSaving(false) } }

  if (loading) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading public profile...</div>

  return <div className="space-y-6"><div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#6C63FF]">Public profile</p><h2 className="mt-1 text-2xl font-bold text-slate-950">About NexaAfriqa</h2><p className="mt-1 text-sm text-slate-500">Manage the people and organizations displayed at /about.</p></div><button type="button" onClick={save} disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#6C63FF] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"><Save size={17}/>{saving ? 'Publishing...' : 'Publish changes'}</button></div>{message && <p className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">{message}</p>}
    <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2"><div className="flex items-center justify-between gap-4 sm:col-span-2"><div><h3 className="font-bold">Company profile</h3><p className="mt-1 text-xs text-slate-500">These fields are stored in the public profile record.</p></div><label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={config.published !== false} onChange={event => update('published', event.target.checked)} className="size-4 accent-[#6C63FF]"/> Published</label></div><Field label="Eyebrow" value={config.eyebrow} onChange={event => update('eyebrow', event.target.value)}/><Field label="Contact email" value={config.contactEmail} onChange={event => update('contactEmail', event.target.value)}/><div className="sm:col-span-2"><Field label="Page title" value={config.title} onChange={event => update('title', event.target.value)}/></div><div className="sm:col-span-2"><Field label="Introduction" value={config.intro} textarea onChange={event => update('intro', event.target.value)}/></div><Field label="Vision" value={config.vision} textarea onChange={event => update('vision', event.target.value)}/><Field label="Mission" value={config.mission} textarea onChange={event => update('mission', event.target.value)}/></section>
    {GROUPS.map(([group, title]) => <section key={group} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center justify-between gap-3"><div><h3 className="font-bold">{title}</h3><p className="mt-1 text-xs text-slate-500">Add a name, role, short bio, photo, and professional/social links.</p></div><button type="button" onClick={() => addPerson(group)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-violet-300"><Plus size={15}/> Add</button></div><div className="space-y-4">{config[group].map((person, index) => <div key={person.id || index} className="grid gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 md:grid-cols-[120px_1fr_auto]"><div className="flex flex-col gap-2"><div className="grid aspect-square place-items-center overflow-hidden rounded-xl bg-slate-200 text-2xl font-bold text-slate-400">{person.image ? <img src={person.image} alt="" className="h-full w-full object-cover"/> : person.name?.charAt(0) || 'N'}</div><label className="cursor-pointer text-center text-[11px] font-semibold text-[#6C63FF]">Upload photo<input type="file" accept="image/*" className="hidden" onChange={event => readImage(group, index, event.target.files?.[0])}/></label></div><div className="grid gap-3 sm:grid-cols-2"><Field label="Name" value={person.name} onChange={event => updatePerson(group, index, { name: event.target.value })}/><Field label="Role" value={person.role} onChange={event => updatePerson(group, index, { role: event.target.value })}/><div className="sm:col-span-2"><Field label="Professional profile URL" value={person.profileUrl} onChange={event => updatePerson(group, index, { profileUrl: event.target.value })}/></div><SocialFields links={person.socialLinks} onAdd={() => updatePerson(group, index, { socialLinks: [...(person.socialLinks || []), { platform: 'linkedin', url: '' }] })} onUpdate={(socialIndex, patch) => updatePerson(group, index, { socialLinks: (person.socialLinks || []).map((link, linkIndex) => linkIndex === socialIndex ? { ...link, ...patch } : link) })} onRemove={socialIndex => updatePerson(group, index, { socialLinks: (person.socialLinks || []).filter((_, linkIndex) => linkIndex !== socialIndex) })}/><div className="sm:col-span-2"><Field label="Bio" value={person.bio} textarea onChange={event => updatePerson(group, index, { bio: event.target.value })}/></div></div><button type="button" aria-label={`Remove ${person.name || 'person'}`} onClick={() => removePerson(group, index)} className="self-start rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={17}/></button></div>)}</div></section>)}
  </div>
}
