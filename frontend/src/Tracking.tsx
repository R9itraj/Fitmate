import { useEffect, useState, type FormEvent } from 'react'
import { api } from './api'

export const input = 'w-full rounded-lg bg-zinc-800 border border-zinc-700 p-3'
export const button = 'rounded-lg bg-orange-500 px-5 py-3 font-semibold text-zinc-950'
export const card = 'rounded-2xl bg-zinc-800 p-5'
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
export const Err = ({ text }: { text: string }) => (text ? <p role="alert" className="text-red-400">{text}</p> : null)

type Hist = { id: number; workoutDate: string; workoutType: string; duration: number; exercises: number; volume: number }
type Ex = { name: string; muscle: string; sets: string }
const blank = (): Ex => ({ name: '', muscle: '', sets: '' })

export function WorkoutPage() {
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
      form.reset(); setEx([blank()]); setError(''); setNote('Workout saved'); load()
    } catch (x) { setError((x as Error).message) }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Workout</h1>
      <form onSubmit={save} className={card + ' space-y-3'}>
        <h2 className="font-bold">Log today's workout</h2>
        <input className={input} name="workoutType" placeholder="Type, e.g. Chest" aria-label="Workout type" required />
        <input className={input} name="durationMin" type="number" min={1} placeholder="Duration (minutes)" aria-label="Duration in minutes" required />
        {ex.map((x, i) => (
          <fieldset key={i} className="space-y-2 rounded-lg border border-zinc-700 p-3">
            <input className={input} value={x.name} onChange={e => edit(i, 'name', e.target.value)} placeholder="Exercise, e.g. Bench Press" aria-label="Exercise name" required />
            <input className={input} value={x.muscle} onChange={e => edit(i, 'muscle', e.target.value)} placeholder="Muscle group" aria-label="Muscle group" />
            <input className={input} value={x.sets} onChange={e => edit(i, 'sets', e.target.value)} placeholder="Sets as kg x reps: 40x12, 40x10, 40x8" aria-label="Sets" required />
            {ex.length > 1 && <button type="button" className="underline" onClick={() => setEx(ex.filter((_, j) => j !== i))}>Remove exercise</button>}
          </fieldset>))}
        <button type="button" className="underline" onClick={() => setEx([...ex, blank()])}>Add exercise</button>
        <Err text={error} />
        <p role="status" className="text-green-400">{note}</p>
        <div><button className={button}>Save workout</button></div>
      </form>
      <h2 className="font-bold">Recent workouts</h2>
      {data?.length === 0 && <p className="text-zinc-400">No workouts yet. Log your first one above.</p>}
      <ul className="space-y-2">{data?.map(w => (
        <li key={w.id} className={card}><b>{w.workoutType}</b> on {w.workoutDate}<br />
          {w.duration} min, {w.exercises} exercises, volume {Math.round(w.volume)} kg</li>))}</ul>
    </div>)
}

type Food = { id: number; name: string }
type Entry = { id: number; name: string; mealType: string; grams: number; calories: number; protein: number; carbs: number; fat: number }
type Day = { entries: Entry[]; totals: { calories: number; protein: number; carbs: number; fat: number }; calorieTarget: number | null; proteinTarget: number | null }
const meals = ['Breakfast', 'Mid-morning', 'Lunch', 'Pre-workout', 'Post-workout', 'Evening snack', 'Dinner']

function Bar({ label, value, target, unit }: { label: string; value: number; target?: number | null; unit: string }) {
  const pct = target ? Math.min(100, Math.round(value * 100 / target)) : 0
  return (
    <div className="mt-3"><p>{label}: {value}{target ? ` of ${target}` : ''} {unit}</p>
      {target ? <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-3 rounded bg-zinc-700">
        <div className="h-3 rounded bg-green-500" style={{ width: pct + '%' }} /></div> : null}</div>)
}

export function NutritionPage() {
  const foods = useLoad<Food[]>('/nutrition/foods')
  const day = useLoad<Day>('/nutrition/today')
  const [foodId, setFoodId] = useState('')
  const [error, setError] = useState('')
  async function add(e: FormEvent<HTMLFormElement>) {
    const [d, form] = grab(e)
    try {
      await api('/nutrition/food-logs', 'POST', { foodItemId: foodId ? Number(foodId) : null, name: d.name ?? null, grams: Number(d.grams),
        mealType: d.mealType, kcal: num(d.kcal), protein: num(d.protein), carbs: num(d.carbs), fat: num(d.fat) })
      form.reset(); setFoodId(''); setError(''); day.setNote('Food added'); day.load()
    } catch (x) { setError((x as Error).message) }
  }
  async function remove(id: number) { try { await api('/nutrition/food-logs/' + id, 'DELETE'); day.load() } catch (x) { setError((x as Error).message) } }
  const t = day.data?.totals
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Nutrition</h1>
      {t && <section className={card}>
        <Bar label="Calories" value={t.calories} target={day.data!.calorieTarget} unit="kcal" />
        <Bar label="Protein" value={t.protein} target={day.data!.proteinTarget} unit="g" />
        <p className="mt-3">Carbs {t.carbs} g, fat {t.fat} g</p>
        {!day.data!.calorieTarget && <p className="text-sm text-zinc-400">Set calorie and protein targets in your profile to see progress.</p>}
      </section>}
      <form onSubmit={add} className={card + ' space-y-3'}>
        <h2 className="font-bold">Log food</h2>
        <select className={input} value={foodId} onChange={e => setFoodId(e.target.value)} aria-label="Food">
          <option value="">Custom food</option>
          {foods.data?.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        {!foodId && <>
          <input className={input} name="name" placeholder="Food name" aria-label="Food name" required />
          {['kcal', 'protein', 'carbs', 'fat'].map(k => <input key={k} className={input} name={k} type="number" step="any" min={0} placeholder={`${k} per 100 g`} aria-label={`${k} per 100 g`} required />)}
        </>}
        <input className={input} name="grams" type="number" step="any" min={1} placeholder="Quantity in grams" aria-label="Quantity in grams" required />
        <select className={input} name="mealType" aria-label="Meal">{meals.map(m => <option key={m}>{m}</option>)}</select>
        <Err text={error || foods.error || day.error} />
        <p role="status" className="text-green-400">{day.note}</p>
        <p className="text-sm text-zinc-400">Database foods use approximate values per 100 g. Check packaging for exact figures.</p>
        <button className={button}>Add food</button>
      </form>
      {day.data?.entries.length === 0 && <p className="text-zinc-400">Nothing logged today. Add your first meal above.</p>}
      <ul className="space-y-2">{day.data?.entries.map(en => (
        <li key={en.id} className={card + ' flex items-center justify-between gap-3'}>
          <span><b>{en.name}</b> ({en.mealType}), {en.grams} g<br />{en.calories} kcal, P {en.protein} g, C {en.carbs} g, F {en.fat} g</span>
          <button className="underline" onClick={() => remove(en.id)} aria-label={`Remove ${en.name}`}>Remove</button></li>))}</ul>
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
      <h1 className="text-2xl font-bold">Progress</h1>
      <form onSubmit={save} className={card + ' space-y-3'}>
        <h2 className="font-bold">Add measurements</h2>
        {mf.map(([k, label]) => <input key={k} className={input} name={k} type="number" step="any" min={0} placeholder={label} aria-label={label} />)}
        <Err text={error} />
        <p role="status" className="text-green-400">{note}</p>
        <button className={button}>Save measurements</button>
      </form>
      {w && w.length > 1 && <p>Weight change over these entries: {(w[0].weight! - w[w.length - 1].weight!).toFixed(1)} kg</p>}
      {data?.length === 0 && <p className="text-zinc-400">No measurements yet. Add your first entry above.</p>}
      <div className="overflow-x-auto"><table className="w-full text-left">
        <thead><tr><th>Date</th>{mf.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead>
        <tbody>{data?.map((m, i) => <tr key={i}><td>{m.entryDate}</td>{mf.map(([k]) => <td key={k}>{m[k] ?? '-'}</td>)}</tr>)}</tbody>
      </table></div>
    </div>)
}
