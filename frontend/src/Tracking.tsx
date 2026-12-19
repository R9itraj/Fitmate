import { useEffect, useState, type FormEvent } from 'react'
import { api } from './api'

export const input = 'w-full border-0 border-b border-neutral-300 bg-transparent px-1 py-3 outline-none focus:border-brand'
export const button = 'rounded-full bg-go px-6 py-3 font-bold uppercase tracking-wide text-white shadow disabled:opacity-60'
export const card = 'rounded-2xl bg-white p-5 shadow-sm'
export const num = (v: unknown) => (v === undefined || v === '' ? null : Number(v))
export const grab = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return [Object.fromEntries(new FormData(e.currentTarget)), e.currentTarget] as const }
export function useLoad<T>(path: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const load = () => api<T>(path).then(setData).catch(x => setError(x.message))
  useEffect(() => { load() }, [])
  return { data, error, setError, load, note, setNote }
}
export const Err = ({ text }: { text: string }) => (text ? <p role="alert" className="text-red-600">{text}</p> : null)

type Hist = { id: number; workoutDate: string; workoutType: string; duration: number; exercises: number; volume: number }
type Ex = { name: string; muscle: string; sets: string }
const blank = (): Ex => ({ name: '', muscle: '', sets: '' })

export function WorkoutPage({ defaultType, onSaved }: { defaultType?: string | null; onSaved?: () => void }) {
  const { data, error, setError, load, note, setNote } = useLoad<Hist[]>('/workouts/history')
  const [ex, setEx] = useState<Ex[]>([blank()])
  const edit = (i: number, k: keyof Ex, v: string) => setEx(ex.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  async function save(e: FormEvent<HTMLFormElement>) {
    const [d, form] = grab(e)
    try {
      const exercises = ex.map(x => ({ name: x.name, muscleGroup: x.muscle, sets: x.sets.split(',').map(s => {
        const [w, r] = s.trim().split(/x|×/i).map(Number)
        if (!(w >= 0) || !(r > 0)) throw new Error(`Write sets like "40x12, 40x10" (kg x reps). Check "${x.name}".`)
        return { weight: w, reps: r }
      }) }))
      await api('/workouts', 'POST', { workoutType: d.workoutType, durationMin: num(d.durationMin), exercises })
      form.reset(); setEx([blank()]); setError(''); setNote('Workout saved'); load(); onSaved?.()
    } catch (x) { setError((x as Error).message) }
  }
  return (
    <div className="space-y-4">
      <h1 className="sr-only">Workout</h1>
      <form onSubmit={save} className={card + ' space-y-3'}>
        <h2 className="font-bold">Log today's workout</h2>
        <input className={input} name="workoutType" key={defaultType ?? 'none'} defaultValue={defaultType ?? ''} placeholder="Type, e.g. Chest" aria-label="Workout type" required />
        <input className={input} name="durationMin" type="number" min={1} placeholder="Duration (minutes)" aria-label="Duration in minutes" required />
        {ex.map((x, i) => (
          <fieldset key={i} className="space-y-2 rounded-lg border border-neutral-300 p-3">
            <input className={input} value={x.name} onChange={e => edit(i, 'name', e.target.value)} placeholder="Exercise, e.g. Bench Press" aria-label="Exercise name" required />
            <input className={input} value={x.muscle} onChange={e => edit(i, 'muscle', e.target.value)} placeholder="Muscle group" aria-label="Muscle group" />
            <input className={input} value={x.sets} onChange={e => edit(i, 'sets', e.target.value)} placeholder="Sets as kg x reps: 40x12, 40x10, 40x8" aria-label="Sets" required />
            {ex.length > 1 && <button type="button" className="underline" onClick={() => setEx(ex.filter((_, j) => j !== i))}>Remove exercise</button>}
          </fieldset>))}
        <button type="button" className="underline" onClick={() => setEx([...ex, blank()])}>Add exercise</button>
        <Err text={error} />
        <p role="status" className="text-green-700">{note}</p>
        <div><button className={button}>Save workout</button></div>
      </form>
      <h2 className="font-bold">Recent workouts</h2>
      {data?.length === 0 && <p className="text-neutral-500">No workouts yet. Log your first one above.</p>}
      <ul className="space-y-2">{data?.map(w => (
        <li key={w.id} className={card}><b>{w.workoutType}</b> on {w.workoutDate}<br />
          {w.duration} min, {w.exercises} exercises, volume {Math.round(w.volume)} kg</li>))}</ul>
    </div>)
}

type M = { entryDate: string; weight: number | null; waist: number | null; chest: number | null; arms: number | null; hips: number | null }
const mf = [['weight', 'Weight (kg)'], ['waist', 'Waist (cm)'], ['chest', 'Chest (cm)'], ['arms', 'Arms (cm)'], ['hips', 'Hips (cm)']] as const

export function ProgressPage() {
  const { data, error, setError, load, note, setNote } = useLoad<M[]>('/measurements')
  async function save(e: FormEvent<HTMLFormElement>) {
    const [d, form] = grab(e)
    try { await api('/measurements', 'POST', Object.fromEntries(mf.map(([k]) => [k, num(d[k])]))); form.reset(); setError(''); setNote('Measurements saved'); load() }
    catch (x) { setError((x as Error).message) }
  }
  const w = data?.filter(m => m.weight != null)
  return (
    <div className="space-y-4">
      <h1 className="sr-only">Progress</h1>
      <form onSubmit={save} className={card + ' space-y-3'}>
        <h2 className="font-bold">Add measurements</h2>
        {mf.map(([k, label]) => <input key={k} className={input} name={k} type="number" step="any" min={0} placeholder={label} aria-label={label} />)}
        <Err text={error} />
        <p role="status" className="text-green-700">{note}</p>
        <button className={button}>Save measurements</button>
      </form>
      {w && w.length > 1 && <p>Weight change over these entries: {(w[0].weight! - w[w.length - 1].weight!).toFixed(1)} kg</p>}
      {data?.length === 0 && <p className="text-neutral-500">No measurements yet. Add your first entry above.</p>}
      <div className="overflow-x-auto"><table className="w-full text-left">
        <thead><tr><th>Date</th>{mf.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead>
        <tbody>{data?.map((m, i) => <tr key={i}><td>{m.entryDate}</td>{mf.map(([k]) => <td key={k}>{m[k] ?? '-'}</td>)}</tr>)}</tbody>
      </table></div>
    </div>)
}
