import { useEffect, useState, type FormEvent } from 'react'
import { api } from './api'
import { Err, button, card, grab, input, useLoad } from './Tracking'

type R = { id: number; type: string; time: string; recurrence: string; enabled: boolean; label: string | null }
type Prep = { id: number; title: string; time: string; durationMin: number; ingredients: string | null; instructions: string | null }
const types = ['Water', 'Medication', 'Green tea', 'Breakfast', 'Lunch', 'Dinner', 'Workout', 'Post-workout meal', 'Evening walk', 'Sleep']

export function DueReminders() {
  const [due, setDue] = useState<R[]>([])
  const load = () => api<R[]>('/reminders/due').then(setDue).catch(() => {})
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [])
  const act = (id: number, action: string) => api<R[]>(`/reminders/${id}/action`, 'POST', { action }).then(setDue).catch(() => {})
  return <>{due.map(r => (
    <section key={r.id} role="status" className="mt-4 rounded-xl bg-orange-500/20 p-4">
      <p className="font-bold">{r.type}{r.label ? `: ${r.label}` : ''} at {r.time}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button className={button} onClick={() => act(r.id, 'done')}>Done</button>
        <button className="rounded-lg bg-zinc-700 px-4 py-2" onClick={() => act(r.id, 'snooze')}>Remind me later</button>
        <button className="underline" onClick={() => act(r.id, 'skip')}>Skip today</button></div></section>))}</>
}

export function RemindersPage() {
  const rem = useLoad<R[]>('/reminders'), preps = useLoad<Prep[]>('/meal-prep')
  const [error, setError] = useState('')
  const run = async (fn: () => Promise<unknown>, after: () => void) => { try { await fn(); setError(''); after() } catch (x) { setError((x as Error).message) } }
  const save = (r: R, patch: Partial<R>) => run(() => api('/reminders/' + r.id, 'PUT', { ...r, ...patch }), rem.load)
  function add(e: FormEvent<HTMLFormElement>) {
    const [d, form] = grab(e)
    run(() => api('/reminders', 'POST', { type: d.type, time: d.time, recurrence: d.recurrence, enabled: true, label: d.label || null }), () => { form.reset(); rem.load() })
  }
  function addPrep(e: FormEvent<HTMLFormElement>) {
    const [d, form] = grab(e)
    run(() => api('/meal-prep', 'POST', { title: d.title, time: d.time, durationMin: Number(d.durationMin), ingredients: d.ingredients, instructions: d.instructions }), () => { form.reset(); preps.load() })
  }
  const grocery = [...new Set((preps.data ?? []).flatMap(p => (p.ingredients ?? '').split('\n').map(x => x.trim()).filter(Boolean)))]
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Reminders</h1>
      <Err text={error || rem.error || preps.error} />
      <form onSubmit={add} className={card + ' space-y-2'}><h2 className="font-bold">Add a reminder</h2>
        <select className={input} name="type" aria-label="Reminder type">{types.map(t => <option key={t}>{t}</option>)}</select>
        <input className={input} name="time" type="time" aria-label="Time" required />
        <select className={input} name="recurrence" aria-label="Repeat"><option>Daily</option><option>Weekdays</option></select>
        <input className={input} name="label" maxLength={60} placeholder="Label (optional)" aria-label="Label" />
        <p className="text-sm text-zinc-400">Medication reminders only remind you. FITMATE never advises on doses.</p>
        <button className={button}>Add reminder</button></form>
      {rem.data?.length === 0 && <p className="text-zinc-400">No reminders yet. Add one above.</p>}
      <ul className="space-y-2">{rem.data?.map(r => (
        <li key={r.id} className={card + ' flex flex-wrap items-center gap-3'}>
          <label><input type="checkbox" checked={r.enabled} onChange={e => save(r, { enabled: e.target.checked })} /> {r.type}{r.label ? `: ${r.label}` : ''}</label>
          <input type="time" className="rounded bg-zinc-700 p-1" value={r.time} aria-label={`${r.type} time`} onChange={e => e.target.value && save(r, { time: e.target.value })} />
          <select className="rounded bg-zinc-700 p-1" value={r.recurrence} aria-label={`${r.type} repeat`} onChange={e => save(r, { recurrence: e.target.value })}><option>Daily</option><option>Weekdays</option></select>
          <button className="underline" onClick={() => run(() => api('/reminders/' + r.id, 'DELETE'), rem.load)}>Delete</button></li>))}</ul>
      <form onSubmit={addPrep} className={card + ' space-y-2'}><h2 className="font-bold">Plan meal prep</h2>
        <input className={input} name="title" placeholder="What are you preparing?" aria-label="Meal prep title" required />
        <input className={input} name="time" type="time" aria-label="Prep time" required />
        <input className={input} name="durationMin" type="number" min={1} max={480} placeholder="Minutes needed" aria-label="Minutes needed" required />
        <textarea className={input} name="ingredients" rows={3} placeholder="Ingredients with quantities, one per line" aria-label="Ingredients" />
        <textarea className={input} name="instructions" rows={3} placeholder="Instructions" aria-label="Instructions" />
        <button className={button}>Save meal prep</button></form>
      {preps.data?.length === 0 && <p className="text-zinc-400">No meal prep planned yet.</p>}
      <ul className="space-y-2">{preps.data?.map(p => (
        <li key={p.id} className={card}><b>{p.time} {p.title}</b> ({p.durationMin} min)
          {p.ingredients && <p className="whitespace-pre-line text-sm">{p.ingredients}</p>}
          {p.instructions && <p className="whitespace-pre-line text-sm text-zinc-400">{p.instructions}</p>}
          <button className="mt-1 underline" onClick={() => run(() => api('/meal-prep/' + p.id, 'DELETE'), preps.load)}>Delete</button></li>))}</ul>
      {grocery.length > 0 && <section className={card}><h2 className="font-bold">Grocery list</h2><ul className="list-disc pl-5">{grocery.map(g => <li key={g}>{g}</li>)}</ul></section>}
    </div>)
}
