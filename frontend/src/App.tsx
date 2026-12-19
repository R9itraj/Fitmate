import { useEffect, useState, type FormEvent } from 'react'
import { Award, Bell, Dumbbell, Home as HomeIcon, LogOut, TrendingUp, User, Utensils } from 'lucide-react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { api, signOut } from './api'
import { StreakCard } from './Streak'
import { NoticeBanner, RewardsPage } from './Rewards'
import { DueReminders, RemindersPage } from './Reminders'
import { Analytics, CoachCard } from './Insights'
import { GoalsCard, HabitsCard, SleepCard, WalkCard } from './Lifestyle'
import { ProgressPage } from './Tracking'
import { WorkoutScreen } from './Plan'
import { NutritionPage } from './Nutrition'

type Profile = Record<string, string | number | null>
type Me = { name: string; profile: Profile }
const input = 'w-full border-0 border-b border-neutral-300 bg-transparent px-1 py-3 outline-none focus:border-brand'
const button = 'rounded-full bg-go px-6 py-3 font-bold uppercase tracking-wide text-white shadow disabled:opacity-60'
const read = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) }

function Auth({ done }: { done: () => void }) {
  const [started, setStarted] = useState(false)
  const [join, setJoin] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    const data = read(e)
    try {
      const r = await api<{ token: string; refreshToken: string }>(`/auth/${join ? 'register' : 'login'}`, 'POST',
        { ...data, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
      sessionStorage.setItem('token', r.token); sessionStorage.setItem('refresh', r.refreshToken); done()
    } catch (x) { setError((x as Error).message) }
  }
  if (!started) return (
    <div className="flex min-h-screen flex-col items-center justify-between bg-linear-to-b from-brand to-brand-dark px-8 py-16 text-center text-white">
      <h1 className="text-4xl font-black tracking-wide">FITMATE</h1>
      <div className="space-y-6"><Runner /><p className="mx-auto max-w-xs">Build consistency, celebrate progress, and make getting fit a shared journey.</p></div>
      <button className={button + ' w-full max-w-xs text-lg'} onClick={() => setStarted(true)}>Get started</button>
    </div>)
  return (
    <div className="min-h-screen bg-linear-to-b from-brand to-brand-dark md:flex md:items-center md:justify-center md:p-8">
    <div className="mx-auto w-full max-w-md">
      <h1 className="px-8 pb-8 pt-14 text-3xl font-black text-white md:pt-0">FITMATE</h1>
      <form onSubmit={submit} className="space-y-4 rounded-t-3xl bg-white px-8 pb-12 pt-6 md:rounded-3xl md:shadow-xl">
        <div className="flex gap-6 text-lg font-semibold" role="tablist">
          <button type="button" role="tab" aria-selected={join} className={join ? 'border-b-2 border-brand text-brand' : 'text-neutral-500'} onClick={() => setJoin(true)}>Sign Up</button>
          <button type="button" role="tab" aria-selected={!join} className={!join ? 'border-b-2 border-brand text-brand' : 'text-neutral-500'} onClick={() => setJoin(false)}>Sign In</button>
        </div>
        {join && <input className={input} name="name" placeholder="Name" aria-label="Name" required />}
        <input className={input} name="email" type="email" placeholder="Email" aria-label="Email" required />
        <input className={input} name="password" type="password" placeholder="Password (8+ characters)" aria-label="Password" minLength={8} required />
        {error && <p role="alert" className="text-red-600">{error}</p>}
        <button className={button + ' w-full'}>{join ? 'Sign up' : 'Log in'}</button>
      </form>
    </div>
    </div>)
}

function Runner() {
  return (
    <svg viewBox="0 0 64 64" width="120" height="120" fill="none" stroke="white" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="40" cy="12" r="5" fill="white" /><path d="M36 22 28 34l10 8-4 14M28 34l-12 4M36 22l12 8 8-2M28 34l-8 14-10 4" />
    </svg>)
}

const fields = [['age', 'Age'], ['height', 'Height (cm)'], ['currentWeight', 'Current weight (kg)'], ['targetWeight', 'Target weight (kg)'],
  ['fitnessGoal', 'Fitness goal'], ['activityLevel', 'Activity level'], ['dietaryPreference', 'Dietary preference'], ['waterTargetMl', 'Water target (ml)'], ['calorieTarget', 'Calorie target (kcal)'], ['proteinTarget', 'Protein target (g)'], ['carbTarget', 'Carbs target (g)'], ['fatTarget', 'Fat target (g)']]

function ProfilePage({ me, setMe }: { me: Me; setMe: (m: Me) => void }) {
  const [message, setMessage] = useState('')
  async function save(e: FormEvent<HTMLFormElement>) {
    const data = Object.fromEntries(Object.entries(read(e)).map(([k, v]) => [k, v === '' ? null : v]))
    try { setMe(await api<Me>('/users/me', 'PUT', data)); setMessage('Profile saved') }
    catch (x) { setMessage((x as Error).message) }
  }
  return (
    <form onSubmit={save} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
      <h1 className="sr-only">Your profile</h1>
      {fields.map(([k, label]) => (
        <label key={k} className="block">{label}
          <input className={input} name={k} type={['age', 'height', 'currentWeight', 'targetWeight', 'waterTargetMl', 'calorieTarget', 'proteinTarget', 'carbTarget', 'fatTarget'].includes(k) ? 'number' : 'text'} step="any" defaultValue={me.profile[k] ?? ''} />
        </label>))}
      <button className={button}>Save profile</button>
      <p role="status">{message}</p>
      <button type="button" className="block underline" onClick={signOut}>Sign out</button>
    </form>
  )
}

function Home() {
  const [tick, setTick] = useState(0)
  const bump = () => setTick(t => t + 1)
  return (
    <>
      <DueReminders />
      <NoticeBanner />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4"><StreakCard tick={tick} /><CheckIn onSaved={bump} /><Hydration onSaved={bump} /><CoachCard /></div>
        <div className="space-y-4"><WalkCard /><HabitsCard /><SleepCard /><GoalsCard /></div>
      </div>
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
  if (error) return <p role="alert" className="mt-4 text-red-600">{error}</p>
  if (!today) return null
  const box = 'rounded-2xl bg-white p-6'
  if (today.checkIn) return (
    <section className={box}>
      <h2 className="text-xl font-bold text-green-700">Checked in today</h2>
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
        {s.opts.map((o, i) => <button key={o} className="rounded-lg bg-neutral-200 px-4 py-2 hover:bg-brand hover:text-white"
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
  if (!w) return error ? <p role="alert" className="mt-4 text-red-600">{error}</p> : null
  const pct = w.targetMl ? Math.min(100, Math.round(w.totalMl * 100 / w.targetMl)) : 0
  return (
    <section className="rounded-2xl bg-white p-6">
      <h2 className="text-xl font-bold">Water: {w.totalMl} ml{w.targetMl ? ` of ${w.targetMl} ml` : ''}</h2>
      {w.targetMl
        ? <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-3 rounded bg-neutral-200">
            <div className="h-3 rounded bg-green-500 transition-all" style={{ width: pct + '%' }} /></div>
        : <p className="text-sm text-neutral-500">Set a water target in your profile to see progress.</p>}
      <div className="mt-3 flex gap-2">{[250, 500].map(ml => <button key={ml} className={button} onClick={() => add(ml)}>+{ml} ml</button>)}</div>
      {error && <p role="alert" className="mt-2 text-red-600">{error}</p>}
    </section>)
}

const tabs = [['/', 'Home', HomeIcon], ['/workout', 'Workout', Dumbbell], ['/nutrition', 'Nutrition', Utensils],
  ['/progress', 'Progress', TrendingUp], ['/rewards', 'Rewards', Award], ['/profile', 'Profile', User]] as const

const sideTabs = [...tabs, ['/reminders', 'Reminders', Bell]] as const

export default function App() {
  const [signedIn, setSignedIn] = useState(!!sessionStorage.getItem('token'))
  const [me, setMe] = useState<Me>()
  const [error, setError] = useState('')
  const { pathname } = useLocation()
  useEffect(() => { if (signedIn) api<Me>('/users/me').then(setMe).catch(x => setError(x.message)) }, [signedIn])
  if (!signedIn) return <Auth done={() => setSignedIn(true)} />
  if (!me) return <p className="p-6">{error || 'Loading…'}</p>
  const hour = new Date().getHours()
  const title = pathname === '/' ? `Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${me.name}!` : tabs.find(t => t[0] === pathname)?.[1] ?? 'Reminders'
  return (
    <div className="min-h-screen bg-neutral-100 pb-24 md:pb-0">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col gap-1 bg-linear-to-b from-brand to-brand-dark p-5 text-white md:flex">
        <p className="mb-6 text-2xl font-black tracking-wide">FITMATE</p>
        {sideTabs.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2 ${isActive ? 'bg-white/25 font-bold' : 'hover:bg-white/10'}`}>
            <Icon size={20} />{label}</NavLink>))}
        <button className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/10" onClick={signOut}><LogOut size={20} />Sign out</button>
      </aside>
      <div className="md:ml-60">
        <header className="flex items-start justify-between rounded-b-3xl bg-linear-to-b from-brand to-brand-dark px-5 pb-14 pt-8 text-white md:px-8">
          <div><h1 className="text-2xl font-bold">{title}</h1><p className="text-sm text-white/80">{new Date().toLocaleDateString(undefined, { dateStyle: 'full' })}</p></div>
          <Link to="/reminders" aria-label="Reminders" className="rounded-full bg-white/20 p-2 md:hidden"><Bell size={22} /></Link>
        </header>
        <main className={`-mt-10 mx-auto w-full space-y-4 px-4 md:px-8 md:pb-10 ${pathname === '/' ? 'max-w-6xl' : 'max-w-3xl'}`}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/profile" element={<ProfilePage me={me} setMe={setMe} />} />
            <Route path="/workout" element={<WorkoutScreen />} />
            <Route path="/nutrition" element={<NutritionPage />} />
            <Route path="/progress" element={<><ProgressPage /><Analytics /></>} />
            <Route path="/rewards" element={<RewardsPage />} />
            <Route path="/reminders" element={<RemindersPage />} />
            <Route path="*" element={<p>This section is not built yet.</p>} />
          </Routes>
        </main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-50 flex justify-around border-t border-neutral-200 bg-white py-2 text-[11px] md:hidden">
        {tabs.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex flex-col items-center gap-1 px-2 ${isActive ? 'font-bold text-brand' : 'text-neutral-500'}`}>
            <Icon size={22} />{label}</NavLink>))}
      </nav>
    </div>
  )
}
