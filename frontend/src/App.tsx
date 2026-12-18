import { useEffect, useState, type FormEvent } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { api } from './api'
import { StreakCard } from './Streak'
import { NoticeBanner, RewardsPage } from './Rewards'
import { DueReminders, RemindersPage } from './Reminders'
import { Analytics, CoachCard } from './Insights'
import { GoalsCard, HabitsCard, SleepCard, WalkCard } from './Lifestyle'
import { NutritionPage, ProgressPage, WorkoutPage } from './Tracking'

type Profile = Record<string, string | number | null>
type Me = { name: string; profile: Profile }
const input = 'w-full rounded-lg bg-zinc-800 border border-zinc-700 p-3'
const button = 'rounded-lg bg-orange-500 px-5 py-3 font-semibold text-zinc-950'
const read = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) }

function Auth({ done }: { done: () => void }) {
  const [join, setJoin] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    const data = read(e)
    try {
      const r = await api<{ token: string }>(`/auth/${join ? 'register' : 'login'}`, 'POST',
        { ...data, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
      sessionStorage.setItem('token', r.token); done()
    } catch (x) { setError((x as Error).message) }
  }
  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-3 p-6 pt-20">
      <h1 className="text-4xl font-black italic">FITMATE</h1>
      {join && <input className={input} name="name" placeholder="Name" aria-label="Name" required />}
      <input className={input} name="email" type="email" placeholder="Email" aria-label="Email" required />
      <input className={input} name="password" type="password" placeholder="Password (8+ characters)" aria-label="Password" minLength={8} required />
      {error && <p role="alert" className="text-red-400">{error}</p>}
      <button className={button}>{join ? 'Create account' : 'Sign in'}</button>
      <button type="button" className="block underline" onClick={() => setJoin(!join)}>
        {join ? 'I already have an account' : 'Create an account'}</button>
    </form>
  )
}

const fields = [['age', 'Age'], ['height', 'Height (cm)'], ['currentWeight', 'Current weight (kg)'], ['targetWeight', 'Target weight (kg)'],
  ['fitnessGoal', 'Fitness goal'], ['activityLevel', 'Activity level'], ['dietaryPreference', 'Dietary preference'], ['waterTargetMl', 'Water target (ml)'], ['calorieTarget', 'Calorie target (kcal)'], ['proteinTarget', 'Protein target (g)']]

function ProfilePage({ me, setMe }: { me: Me; setMe: (m: Me) => void }) {
  const [message, setMessage] = useState('')
  async function save(e: FormEvent<HTMLFormElement>) {
    const data = Object.fromEntries(Object.entries(read(e)).map(([k, v]) => [k, v === '' ? null : v]))
    try { setMe(await api<Me>('/users/me', 'PUT', data)); setMessage('Profile saved') }
    catch (x) { setMessage((x as Error).message) }
  }
  return (
    <form onSubmit={save} className="max-w-md space-y-3">
      <h1 className="text-2xl font-bold">Your profile</h1>
      {fields.map(([k, label]) => (
        <label key={k} className="block">{label}
          <input className={input} name={k} type={['age', 'height', 'currentWeight', 'targetWeight', 'waterTargetMl', 'calorieTarget', 'proteinTarget'].includes(k) ? 'number' : 'text'} step="any" defaultValue={me.profile[k] ?? ''} />
        </label>))}
      <button className={button}>Save profile</button>
      <p role="status">{message}</p>
    </form>
  )
}

function Home({ me }: { me: Me }) {
  const [tick, setTick] = useState(0)
  const hour = new Date().getHours()
  return (
    <>
      <h1 className="text-3xl font-bold">Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, {me.name}!</h1>
      <p className="text-zinc-400">{new Date().toLocaleDateString(undefined, { dateStyle: 'full' })}</p>
      <DueReminders />
      <NoticeBanner />
      <StreakCard tick={tick} />
      <CheckIn onSaved={() => setTick(t => t + 1)} />
      <Hydration onSaved={() => setTick(t => t + 1)} />
      <CoachCard />
      <WalkCard />
      <div className="mt-4 grid gap-4 sm:grid-cols-2"><HabitsCard /><SleepCard /><GoalsCard /></div>
    </>
  )
}

const steps = [
  { key: 'energyLevel', q: 'How is your energy today?', opts: ['Very low', 'Low', 'Moderate', 'Good', 'Excellent'], num: true },
  { key: 'sleepQuality', q: 'How did you sleep?', opts: ['Poor', 'Average', 'Good', 'Excellent'] },
  { key: 'medicationStatus', q: 'Have you taken your scheduled medication?', opts: ['Yes', 'No', 'Not scheduled today'] },
  { key: 'digestionStatus', q: 'How is your digestion?', opts: ['Normal', 'Constipated', 'Bloating', 'Discomfort'] },
  { key: 'workoutReadiness', q: "Do you feel ready for today's workout?", opts: ['Yes', 'Light workout', 'Recovery day'] },
]
type Today = { checkIn: Record<string, string | number | null> | null; suggestion: string | null }

function CheckIn({ onSaved }: { onSaved: () => void }) {
  const [today, setToday] = useState<Today>()
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string | number>>({})
  const [error, setError] = useState('')
  useEffect(() => { api<Today>('/check-ins/today').then(setToday).catch(x => setError(x.message)) }, [])
  if (error) return <p role="alert" className="mt-4 text-red-400">{error}</p>
  if (!today) return null
  const box = 'mt-4 rounded-2xl bg-zinc-800 p-6'
  if (today.checkIn) return (
    <section className={box}>
      <h2 className="text-xl font-bold text-green-400">Checked in today</h2>
      <p className="mt-2">{today.suggestion}</p>
      <button className="mt-3 underline" onClick={() => { setToday({ checkIn: null, suggestion: null }); setStep(0) }}>Redo check-in</button>
    </section>)
  async function save(e: FormEvent<HTMLFormElement>) {
    const { notes } = read(e)
    try { setToday(await api<Today>('/check-ins', 'POST', { ...answers, notes })); onSaved() }
    catch (x) { setError((x as Error).message) }
  }
  if (step >= steps.length) return (
    <form onSubmit={save} className={box}>
      <h2 className="text-xl font-bold">Anything else to note?</h2>
      <textarea name="notes" maxLength={500} rows={3} aria-label="Notes" className={input + ' mt-3'} />
      <button className={button + ' mt-3'}>Save check-in</button>
    </form>)
  const s = steps[step]
  return (
    <section className={box}>
      <h2 className="text-xl font-bold">{s.q}</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {s.opts.map((o, i) => <button key={o} className="rounded-lg bg-zinc-700 px-4 py-2 hover:bg-orange-500 hover:text-zinc-950"
          onClick={() => { setAnswers({ ...answers, [s.key]: s.num ? i + 1 : o }); setStep(step + 1) }}>{o}</button>)}
      </div>
    </section>)
}

function Hydration({ onSaved }: { onSaved: () => void }) {
  const [w, setW] = useState<{ totalMl: number; targetMl: number | null }>()
  const [error, setError] = useState('')
  useEffect(() => { api<typeof w>('/hydration/today').then(setW).catch(x => setError(x.message)) }, [])
  async function add(ml: number) {
    try { setW(await api<typeof w>('/hydration', 'POST', { quantityMl: ml })); onSaved() } catch (x) { setError((x as Error).message) }
  }
  if (!w) return error ? <p role="alert" className="mt-4 text-red-400">{error}</p> : null
  const pct = w.targetMl ? Math.min(100, Math.round(w.totalMl * 100 / w.targetMl)) : 0
  return (
    <section className="mt-4 rounded-2xl bg-zinc-800 p-6">
      <h2 className="text-xl font-bold">Water: {w.totalMl} ml{w.targetMl ? ` of ${w.targetMl} ml` : ''}</h2>
      {w.targetMl
        ? <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-3 rounded bg-zinc-700">
            <div className="h-3 rounded bg-green-500 transition-all" style={{ width: pct + '%' }} /></div>
        : <p className="text-sm text-zinc-400">Set a water target in your profile to see progress.</p>}
      <div className="mt-3 flex gap-2">{[250, 500].map(ml => <button key={ml} className={button} onClick={() => add(ml)}>+{ml} ml</button>)}</div>
      {error && <p role="alert" className="mt-2 text-red-400">{error}</p>}
    </section>)
}

const nav = [['/', 'Home'], ['/workout', 'Workout'], ['/nutrition', 'Nutrition'], ['/progress', 'Progress'], ['/rewards', 'Rewards'], ['/reminders', 'Reminders'], ['/profile', 'Profile']]

export default function App() {
  const [signedIn, setSignedIn] = useState(!!sessionStorage.getItem('token'))
  const [me, setMe] = useState<Me>()
  const [error, setError] = useState('')
  useEffect(() => { if (signedIn) api<Me>('/users/me').then(setMe).catch(x => setError(x.message)) }, [signedIn])
  if (!signedIn) return <Auth done={() => setSignedIn(true)} />
  if (!me) return <p className="p-6">{error || 'Loading…'}</p>
  return (
    <div className="md:flex">
      <nav className="fixed inset-x-0 bottom-0 flex justify-around bg-zinc-950 p-3 text-xs md:static md:h-screen md:w-48 md:flex-col md:justify-start md:gap-4 md:text-base">
        {nav.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => isActive ? 'text-orange-400 font-bold' : ''}>{label}</NavLink>)}
        <button onClick={() => { sessionStorage.clear(); location.reload() }}>Sign out</button>
      </nav>
      <main className="mx-auto w-full max-w-3xl p-6 pb-24">
        <Routes>
          <Route path="/" element={<Home me={me} />} />
          <Route path="/profile" element={<ProfilePage me={me} setMe={setMe} />} />
          <Route path="/workout" element={<WorkoutPage />} />
          <Route path="/nutrition" element={<NutritionPage />} />
          <Route path="/progress" element={<><ProgressPage /><Analytics /></>} />
          <Route path="/rewards" element={<RewardsPage />} />
          <Route path="/reminders" element={<RemindersPage />} />
          <Route path="*" element={<p>This section is not built yet.</p>} />
        </Routes>
      </main>
    </div>
  )
}
