import { useEffect, useState } from 'react'
import { api } from './api'

type S = { currentStreak: number; longestStreak: number; completedToday: boolean; checkInDone: boolean; activityDone: boolean; freezes: number
  nextMilestone: { days: number; name: string } | null; xp: number; unlockedToday: string | null }
type Ev = { eventDate: string; eventType: string; description: string }
const labels: Record<string, string> = { QUALIFIED: 'Day completed', RESET: 'Streak restarted', FREEZE_USED: 'Freeze used', FREEZE_EARNED: 'Freeze earned', MILESTONE: 'Milestone' }

export function StreakCard({ tick }: { tick: number }) {
  const [s, setS] = useState<S>()
  const [ev, setEv] = useState<Ev[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    api<S>('/streaks/me').then(r => { setS(r); return api<Ev[]>('/streaks/history') }).then(setEv).catch(x => setError(x.message))
  }, [tick])
  if (error) return <p role="alert" className="mt-6 text-red-400">{error}</p>
  if (!s) return null
  const n = s.currentStreak, next = s.nextMilestone
  const size = n >= 60 ? 'text-8xl' : n >= 21 ? 'text-7xl' : n >= 7 ? 'text-6xl' : 'text-5xl'
  const check = (ok: boolean, text: string) => <li>{ok ? '✔' : '○'} {text}</li>
  return (
    <section className="mt-6 rounded-2xl border border-orange-500/40 p-6">
      <div className="flex items-center gap-4">
        <span aria-hidden className={`${size} ${n === 0 ? 'grayscale opacity-50' : s.completedToday ? 'motion-safe:animate-pulse' : ''}`}>🔥</span>
        <div><p className="text-3xl font-black text-orange-400">{n} {n === 1 ? 'DAY' : 'DAYS'}</p>
          <p className="text-sm text-zinc-400">Longest: {s.longestStreak} days, {s.xp} XP</p></div>
      </div>
      {s.unlockedToday && <p role="status" className="mt-3 rounded-lg bg-green-500/20 p-3 font-bold text-green-300">{n} DAYS! You unlocked {s.unlockedToday}.</p>}
      {next && <div className="mt-3"><p>Next milestone: {next.name} at {next.days} days ({n}/{next.days})</p>
        {next.days - n === 1 && <p className="font-bold text-orange-300">You're just one day away from your {next.days}-day milestone. Keep going!</p>}</div>}
      <p className="mt-3 font-semibold">{s.completedToday ? 'Today counts toward your streak.' : "To count today, you need both:"}</p>
      <ul>{check(s.checkInDone, 'Morning check-in')}{check(s.activityDone, 'One activity: workout, food or water')}</ul>
      <p className="mt-3 text-sm text-zinc-400">Streak freezes: {s.freezes}. A freeze covers one missed day automatically. Rest when you're ill, because your health comes before the streak.</p>
      {ev.length > 0 && <details className="mt-3"><summary className="cursor-pointer underline">Recent streak events</summary>
        <ul className="mt-2 text-sm">{ev.slice(0, 10).map((e, i) => <li key={i}>{e.eventDate}: {labels[e.eventType] ?? e.eventType}, {e.description}</li>)}</ul></details>}
    </section>)
}
