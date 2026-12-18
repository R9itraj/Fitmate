import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from './api'
import { Err, button, card, grab, input, useLoad } from './Tracking'

type Partner = { name: string | null; visible: boolean; currentStreak: number | null }
type Ach = { id: number; name: string; days: number; points: number; unlocked: boolean }
type Notice = { id: number; message: string; seen: boolean; createdAt: string }
type Gift = { id: number; direction: string; other: string; description: string; message: string | null; milestone: string | null; status: string; createdAt: string }
type Chal = { id: number; title: string; startDate: string; endDate: string; totalDays: number; joined: boolean; members: { name: string; progress: number; me: boolean }[] }
type Priv = { shareStreak: boolean; shareAchievements: boolean }

export function NoticeBanner() {
  const [n, setN] = useState(0)
  useEffect(() => { api<Notice[]>('/notifications').then(r => setN(r.filter(x => !x.seen).length)).catch(() => {}) }, [])
  return n ? <Link to="/rewards" className="mt-4 block rounded-xl bg-orange-500/20 p-3">You have {n} new notification{n > 1 ? 's' : ''}. Open Rewards to read them.</Link> : null
}

export function RewardsPage() {
  const partner = useLoad<Partner>('/streaks/partner'), me = useLoad<{ currentStreak: number }>('/streaks/me')
  const ach = useLoad<Ach[]>('/achievements/me'), notes = useLoad<Notice[]>('/notifications')
  const gifts = useLoad<Gift[]>('/rewards/gift-history'), chal = useLoad<Chal[]>('/challenges'), priv = useLoad<Priv>('/users/privacy')
  const [error, setError] = useState('')
  const run = async (fn: () => Promise<unknown>, after: () => void) => { try { await fn(); setError(''); after() } catch (x) { setError((x as Error).message) } }
  const p = partner.data
  function sendGift(e: FormEvent<HTMLFormElement>) {
    const [d, form] = grab(e)
    if (!confirm(`This records a gift promise for ${p?.name ?? 'your partner'}. Nothing is bought automatically. Send it?`)) return
    run(() => api('/rewards/gifts', 'POST', { description: d.description, message: d.message, achievementId: d.achievementId ? Number(d.achievementId) : null }), () => { form.reset(); gifts.load() })
  }
  function newChallenge(e: FormEvent<HTMLFormElement>) {
    const [d, form] = grab(e)
    run(() => api('/challenges', 'POST', { title: d.title, days: Number(d.days) }), () => { form.reset(); chal.load() })
  }
  const toggle = (k: keyof Priv, v: boolean) => run(() => api('/users/privacy', 'PUT', { ...priv.data, [k]: v }), priv.load)
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Rewards</h1>
      <Err text={error} />
      <section className={card}><h2 className="font-bold">Shared streaks</h2>
        <p>You 🔥 {me.data?.currentStreak ?? 0} DAYS</p>
        <p>{p?.name ?? 'Your partner'} {!p?.name ? 'has not joined yet' : p.visible ? `🔥 ${p.currentStreak} DAYS` : 'keeps their streak private'}</p></section>
      <section className={card}><h2 className="font-bold">Badges</h2>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">{ach.data?.map(a => (
          <li key={a.id} className={a.unlocked ? 'text-green-400' : 'text-zinc-500'}>{a.unlocked ? '🏅' : '🔒'} {a.name}, {a.days} days, {a.points} XP</li>))}</ul></section>
      <section className={card}><div className="flex justify-between"><h2 className="font-bold">Notifications</h2>
        <button className="underline" onClick={() => run(() => api('/notifications/read', 'POST'), notes.load)}>Mark all read</button></div>
        {notes.data?.length === 0 && <p className="text-zinc-400">Nothing yet. Milestones, gifts and challenges show up here.</p>}
        <ul>{notes.data?.map(n => <li key={n.id} className={n.seen ? 'text-zinc-400' : 'font-bold'}>{n.createdAt}: {n.message}</li>)}</ul></section>
      <section className={card + ' space-y-3'}><h2 className="font-bold">Challenges</h2>
        {chal.data?.length === 0 && <p className="text-zinc-400">No challenges yet. Start one below.</p>}
        {chal.data?.map(c => (
          <div key={c.id} className="rounded-lg border border-zinc-700 p-3"><b>{c.title}</b> ({c.startDate} to {c.endDate})
            {c.members.map(m => <p key={m.name}>{m.me ? 'You' : m.name}: {m.progress}/{c.totalDays} days</p>)}
            {!c.joined && <button className="mt-2 underline" onClick={() => run(() => api(`/challenges/${c.id}/join`, 'POST'), chal.load)}>Join challenge</button>}</div>))}
        <form onSubmit={newChallenge} className="space-y-2">
          <input className={input} name="title" placeholder="Title, e.g. 21-Day Consistency Challenge" aria-label="Challenge title" required />
          <input className={input} name="days" type="number" min={3} max={365} placeholder="Length in days" aria-label="Length in days" required />
          <button className={button}>Start challenge</button></form></section>
      <section className={card + ' space-y-3'}><h2 className="font-bold">Gifts</h2>
        <form onSubmit={sendGift} className="space-y-2">
          <input className={input} name="description" placeholder="Gift or experience" aria-label="Gift description" required />
          <input className={input} name="message" placeholder="Message (optional)" aria-label="Message" />
          <select className={input} name="achievementId" aria-label="Milestone"><option value="">No milestone</option>{ach.data?.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <button className={button}>Send gift</button></form>
        {gifts.data?.length === 0 && <p className="text-zinc-400">No gifts yet.</p>}
        <ul className="space-y-2">{gifts.data?.map(g => (
          <li key={g.id}>{g.createdAt}: {g.direction === 'sent' ? `To ${g.other}` : `From ${g.other}`}, {g.description}{g.milestone ? ` (${g.milestone})` : ''}{g.message ? `, "${g.message}"` : ''}. Status: {g.status}.
            {g.direction === 'received' && g.status === 'promised' && <button className="ml-2 underline" onClick={() => run(() => api(`/rewards/gifts/${g.id}/received`, 'POST'), gifts.load)}>Mark received</button>}</li>))}</ul></section>
      <section className={card}><h2 className="font-bold">What your partner can see</h2>
        {priv.data && <>
          <label className="block"><input type="checkbox" checked={priv.data.shareStreak} onChange={e => toggle('shareStreak', e.target.checked)} /> My streak</label>
          <label className="block"><input type="checkbox" checked={priv.data.shareAchievements} onChange={e => toggle('shareAchievements', e.target.checked)} /> My milestone notifications</label></>}
        <p className="text-sm text-zinc-400">Check-ins, medication, notes and measurements are never shared.</p></section>
    </div>)
}
