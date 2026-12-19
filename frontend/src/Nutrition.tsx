import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from './api'
import { Err, button, card, grab, input, num, useLoad } from './Tracking'

type Food = { id: number; name: string; kcal: number; protein: number; carbs: number; fat: number }
type Entry = { id: number; name: string; mealType: string; grams: number; calories: number; protein: number; carbs: number; fat: number }
type Day = { entries: Entry[]; totals: { calories: number; protein: number; carbs: number; fat: number }; calorieTarget: number | null; proteinTarget: number | null; carbTarget: number | null; fatTarget: number | null }
type Recent = { foodItemId: number | null; name: string; grams: number; mealType: string; kcal?: number | null; protein?: number | null; carbs?: number | null; fat?: number | null }
const meals = ['Breakfast', 'Mid-morning', 'Lunch', 'Pre-workout', 'Post-workout', 'Evening snack', 'Dinner']
const guessMeal = () => { const h = new Date().getHours(); return h < 10 ? 'Breakfast' : h < 12 ? 'Mid-morning' : h < 15 ? 'Lunch' : h < 18 ? 'Evening snack' : 'Dinner' }

// Recent foods live in this browser only, keyed by the signed-in user so two people on one computer never see each other's.
const who = () => { try { return JSON.parse(atob((sessionStorage.getItem('token') ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub } catch { return 'x' } }
const loadRecent = (): Recent[] => { try { return JSON.parse(localStorage.getItem('fitmate-recent-' + who()) ?? '[]') } catch { return [] } }
const saveRecent = (r: Recent) => {
  try { localStorage.setItem('fitmate-recent-' + who(), JSON.stringify([r, ...loadRecent().filter(x => !(x.name === r.name && x.grams === r.grams))].slice(0, 6))) } catch { /* storage is optional */ }
}

function Ring({ value, target }: { value: number; target: number | null }) {
  const r = 52, c = 2 * Math.PI * r, pct = target ? Math.min(1, value / target) : 0, over = !!target && value > target
  return (
    <svg viewBox="0 0 120 120" className="mx-auto h-40 w-40" role="img" aria-label={target ? `${Math.round(value)} of ${target} calories` : `${Math.round(value)} calories`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#e5e5e5" strokeWidth="12" />
      <circle cx="60" cy="60" r={r} fill="none" stroke={over ? '#dc2626' : '#b8245a'} strokeWidth="12" strokeLinecap="round" strokeDasharray={c}
        strokeDashoffset={c * (1 - pct)} transform="rotate(-90 60 60)" style={{ transition: 'stroke-dashoffset 0.7s' }} />
      <text x="60" y="60" textAnchor="middle" fontSize="24" fontWeight="900" fill="#262626">{Math.round(value)}</text>
      <text x="60" y="76" textAnchor="middle" fontSize="9" fill="#737373">{target ? `of ${target} kcal` : 'kcal today'}</text>
    </svg>)
}
function Macro({ label, grams, share, color, target }: { label: string; grams: number; share: number; color: string; target?: number | null }) {
  const pct = target ? Math.min(100, Math.round(grams * 100 / target)) : share   // with a target the bar shows progress to it, otherwise the share of today's calories
  const over = !!target && grams > target
  return (
    <div className="mt-3"><p className="text-sm">{label}: <b>{grams} g</b>
      {target ? <span className="text-neutral-500"> of {target} g{over ? ` (${Math.round(grams - target)} g over)` : ''}</span> : <span className="text-neutral-500"> ({share}% of calories)</span>}</p>
      <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2.5 rounded bg-neutral-200">
        <div className="h-2.5 rounded transition-all" style={{ width: pct + '%', background: over ? '#dc2626' : color }} /></div></div>)
}

export function NutritionPage() {
  const foods = useLoad<Food[]>('/nutrition/foods'), day = useLoad<Day>('/nutrition/today')
  const week = useLoad<{ days: { date: string; calories: number }[] }>('/analytics?days=7')
  const [error, setError] = useState('')
  const [meal, setMeal] = useState(guessMeal())
  const [q, setQ] = useState(''), [picked, setPicked] = useState<Food | null>(null), [grams, setGrams] = useState(100), [custom, setCustom] = useState(false)
  const [recent, setRecent] = useState<Recent[]>(loadRecent)
  const refresh = () => { day.load(); week.load() }

  async function log(r: Recent) {
    try {
      await api('/nutrition/food-logs', 'POST', { foodItemId: r.foodItemId, name: r.name, grams: r.grams, mealType: r.mealType, kcal: r.kcal ?? null, protein: r.protein ?? null, carbs: r.carbs ?? null, fat: r.fat ?? null })
      saveRecent(r); setRecent(loadRecent()); setError(''); setPicked(null); setQ(''); setCustom(false); refresh()
    } catch (x) { setError((x as Error).message) }
  }
  async function remove(id: number) { try { await api('/nutrition/food-logs/' + id, 'DELETE'); refresh() } catch (x) { setError((x as Error).message) } }

  const t = day.data?.totals, kcalTarget = day.data?.calorieTarget ?? null, proteinTarget = day.data?.proteinTarget ?? null
  const split = t ? { p: t.protein * 4, c: t.carbs * 4, f: t.fat * 9 } : { p: 0, c: 0, f: 0 }
  const total = split.p + split.c + split.f
  const pc = (v: number) => (total ? Math.round(v * 100 / total) : 0)
  const matches = q.trim() ? foods.data?.filter(f => f.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : foods.data
  const chart = week.data?.days.map(d => ({ day: new Date(d.date + 'T00:00').toLocaleDateString(undefined, { weekday: 'short' }), calories: Math.round(d.calories) })) ?? []
  const logged = chart.filter(d => d.calories > 0)
  const chip = 'rounded-full bg-neutral-200 px-3 py-1 text-sm hover:bg-brand hover:text-white'

  return (
    <div className="space-y-4">
      <h1 className="sr-only">Nutrition</h1>
      <Err text={error || foods.error || day.error} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className={card}><h2 className="font-bold">Today</h2>
          <Ring value={t?.calories ?? 0} target={kcalTarget} />
          <p className="text-center text-sm text-neutral-500">{kcalTarget ? (t!.calories > kcalTarget ? `${Math.round(t!.calories - kcalTarget)} kcal over your target` : `${Math.round(kcalTarget - (t?.calories ?? 0))} kcal left`) : 'Set a calorie target in your profile to see what is left.'}</p>
          <Macro label="Protein" grams={t?.protein ?? 0} share={pc(split.p)} color="#b8245a" target={proteinTarget} />
          <Macro label="Carbs" grams={t?.carbs ?? 0} share={pc(split.c)} color="#6db33f" target={day.data?.carbTarget} />
          <Macro label="Fat" grams={t?.fat ?? 0} share={pc(split.f)} color="#f59e0b" target={day.data?.fatTarget} />
        </section>
        <section className={card}><h2 className="font-bold">Last 7 days</h2>
          <div className="mt-2 h-52"><ResponsiveContainer><BarChart data={chart}>
            <CartesianGrid stroke="#e5e5e5" vertical={false} /><XAxis dataKey="day" stroke="#a1a1aa" /><YAxis stroke="#a1a1aa" width={40} />
            <Tooltip contentStyle={{ background: '#ffffff', border: '1px solid #e5e5e5' }} />
            {kcalTarget && <ReferenceLine y={kcalTarget} stroke="#6db33f" strokeDasharray="4 4" />}
            <Bar dataKey="calories" fill="#b8245a" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
          <p className="text-sm text-neutral-500">{logged.length ? `${Math.round(logged.reduce((a, d) => a + d.calories, 0) / logged.length)} kcal average on days you logged food.` : 'Log food to see your week.'}{kcalTarget ? ' Dashed line is your target.' : ''}</p>
        </section>
      </div>

      <section className={card + ' space-y-3'}><h2 className="font-bold">Add food</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Meal">
          {meals.map(x => <button key={x} type="button" onClick={() => setMeal(x)} className={`rounded-full px-3 py-1 text-sm ${meal === x ? 'bg-brand text-white' : 'bg-neutral-200'}`}>{x}</button>)}</div>
        {recent.length > 0 && <div><p className="text-sm text-neutral-500">Recent: tap to add again to {meal}</p>
          <div className="mt-1 flex flex-wrap gap-2">{recent.map((r, i) => <button key={i} className="rounded-full bg-brand/10 px-3 py-1 text-sm text-brand" onClick={() => log({ ...r, mealType: meal })}>{r.name}, {r.grams} g</button>)}</div></div>}
        <input className={input} value={q} onChange={e => { setQ(e.target.value); setPicked(null) }} placeholder="Search foods, e.g. paneer" aria-label="Search foods" />
        {!picked && !custom && <div className="flex flex-wrap gap-2">{matches?.map(f => <button key={f.id} className={chip} onClick={() => { setPicked(f); setGrams(100) }}>{f.name}</button>)}</div>}
        {!picked && !custom && q.trim() && matches?.length === 0 && <p className="text-neutral-500">No match. Use Custom food below.</p>}
        {picked && <div className="space-y-2 rounded-xl bg-neutral-100 p-3">
          <p className="font-bold">{picked.name}</p>
          <div className="flex flex-wrap items-center gap-2">{[50, 100, 150, 200].map(g => <button key={g} className={`rounded-full px-3 py-1 text-sm ${grams === g ? 'bg-brand text-white' : 'bg-neutral-200'}`} onClick={() => setGrams(g)}>{g} g</button>)}
            <input className="w-24 rounded border border-neutral-300 p-1" type="number" min={1} max={5000} value={grams} onChange={e => setGrams(Number(e.target.value))} aria-label="Grams" /> g</div>
          <p className="text-sm text-neutral-600">About {Math.round(picked.kcal * grams / 100)} kcal, protein {Math.round(picked.protein * grams / 10) / 10} g, carbs {Math.round(picked.carbs * grams / 10) / 10} g, fat {Math.round(picked.fat * grams / 10) / 10} g (estimate)</p>
          <div className="flex gap-3"><button className={button} disabled={!(grams >= 1)} onClick={() => log({ foodItemId: picked.id, name: picked.name, grams, mealType: meal })}>Add to {meal}</button>
            <button className="underline" onClick={() => setPicked(null)}>Cancel</button></div></div>}
        <button type="button" className="block underline" onClick={() => { setCustom(!custom); setPicked(null) }}>{custom ? 'Hide custom food' : 'Custom food'}</button>
        {custom && <form className="space-y-2" onSubmit={e => { const [d] = grab(e); log({ foodItemId: null, name: String(d.name), grams: Number(d.grams), mealType: meal, kcal: num(d.kcal), protein: num(d.protein), carbs: num(d.carbs), fat: num(d.fat) }) }}>
          <input className={input} name="name" placeholder="Food name" aria-label="Food name" required />
          {['kcal', 'protein', 'carbs', 'fat'].map(k => <input key={k} className={input} name={k} type="number" step="any" min={0} placeholder={`${k} per 100 g`} aria-label={`${k} per 100 g`} required />)}
          <input className={input} name="grams" type="number" step="any" min={1} placeholder="Quantity in grams" aria-label="Quantity in grams" required />
          <button className={button}>Add to {meal}</button></form>}
        <p className="text-sm text-neutral-500">Built-in foods use approximate values per 100 g. Check packaging for exact figures.</p>
      </section>

      {meals.map(m => {
        const list = day.data?.entries.filter(e => e.mealType === m) ?? []
        return (
          <section key={m} className={card}>
            <div className="flex items-center justify-between"><h3 className="font-bold">{m}</h3>
              <span className="text-sm text-neutral-500">{Math.round(list.reduce((a, e) => a + e.calories, 0))} kcal
                <button className="ml-3 font-semibold text-brand" onClick={() => { setMeal(m); window.scrollTo({ top: 0, behavior: 'smooth' }) }} aria-label={`Add food to ${m}`}>+ Add</button></span></div>
            {list.length === 0 && <p className="text-sm text-neutral-500">Nothing yet.</p>}
            <ul className="mt-1 divide-y divide-neutral-200">{list.map(en => (
              <li key={en.id} className="flex items-center justify-between gap-3 py-2">
                <span><b>{en.name}</b>, {en.grams} g<br /><span className="text-sm text-neutral-500">{en.calories} kcal, P {en.protein} g, C {en.carbs} g, F {en.fat} g</span></span>
                <button className="text-sm underline" onClick={() => remove(en.id)} aria-label={`Remove ${en.name}`}>Remove</button></li>))}</ul>
          </section>)
      })}
    </div>)
}
