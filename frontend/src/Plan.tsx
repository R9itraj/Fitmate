import { useState, type FormEvent } from 'react'
import { api } from './api'
import { Err, WorkoutPage, button, card, input, useLoad } from './Tracking'

type PlanDay = { dayOfWeek: number; focus: string | null }
type Rec = { exercise: string; weight: number; reps: number; date: string }
const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const isoDay = () => ((new Date().getDay() + 6) % 7) + 1   // Monday is 1, Sunday is 7

function PlanCard({ plan, reload }: { plan: PlanDay[]; reload: () => void }) {
  const [edit, setEdit] = useState(false)
  const [error, setError] = useState('')
  const today = plan.find(d => d.dayOfWeek === isoDay())?.focus
  const empty = plan.every(d => !d.focus)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    try {
      await api('/workouts/plan', 'PUT', { days: names.map((_, i) => ({ dayOfWeek: i + 1, focus: String(f.get('d' + (i + 1)) ?? '').trim() || null })) })
      setEdit(false); setError(''); reload()
    } catch (x) { setError((x as Error).message) }
  }
  return (
    <section className={card}>
      <div className="flex items-center justify-between"><h2 className="font-bold">Weekly plan</h2>
        <button className="font-semibold text-brand" onClick={() => setEdit(!edit)}>{edit ? 'Cancel' : empty ? 'Plan your week' : 'Edit'}</button></div>
      <p className="mt-1">{empty ? 'No plan yet.' : today ? `Today: ${today}` : 'Today is a rest day.'}</p>
      <Err text={error} />
      {edit ? (
        <form onSubmit={save} className="mt-2 space-y-1" key={JSON.stringify(plan)}>
          {names.map((n, i) => (
            <label key={n} className="flex items-center gap-3"><span className="w-24 text-sm">{n}</span>
              <input className={input} name={'d' + (i + 1)} maxLength={40} defaultValue={plan[i]?.focus ?? ''} placeholder="Rest" aria-label={`${n} focus`} /></label>))}
          <button className={button + ' mt-2'}>Save plan</button></form>
      ) : !empty && (
        <ul className="mt-2 grid grid-cols-7 gap-1 text-center text-xs">
          {plan.map(d => (
            <li key={d.dayOfWeek} className={`rounded-lg p-1 ${d.dayOfWeek === isoDay() ? 'bg-brand text-white' : 'bg-neutral-100'}`}>
              <b>{names[d.dayOfWeek - 1].slice(0, 3)}</b><br />{d.focus ?? 'Rest'}</li>))}</ul>)}
    </section>)
}

function RecordsCard() {
  const r = useLoad<Rec[]>('/workouts/records')
  const todayStr = new Date().toLocaleDateString('en-CA')
  return (
    <section className={card}><h2 className="font-bold">Personal records</h2><Err text={r.error} />
      {r.data?.length === 0 && <p className="text-neutral-500">No records yet. Log a workout with weights to set your first ones.</p>}
      <ul className="mt-1 divide-y divide-neutral-200">{r.data?.map(x => (
        <li key={x.exercise} className="flex justify-between py-2"><span>{x.exercise}</span>
          <span><b>{x.weight} kg</b> x {x.reps}{x.date === todayStr && <span className="ml-2 rounded-full bg-go px-2 py-0.5 text-xs font-bold text-white">New today</span>}</span></li>))}</ul>
      <p className="text-sm text-neutral-500">Your heaviest set for each exercise.</p></section>)
}

export function WorkoutScreen() {
  const plan = useLoad<PlanDay[]>('/workouts/plan')
  const [tick, setTick] = useState(0)
  const today = plan.data?.find(d => d.dayOfWeek === isoDay())?.focus
  return (
    <>
      {plan.data && <PlanCard plan={plan.data} reload={plan.load} />}
      <Err text={plan.error} />
      <WorkoutPage defaultType={today} onSaved={() => setTick(t => t + 1)} />
      <RecordsCard key={tick} />
    </>)
}
