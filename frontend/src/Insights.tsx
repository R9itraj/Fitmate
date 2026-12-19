import { useEffect, useState, type FormEvent } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from './api'
import { Err, button, card, grab, input, useLoad } from './Tracking'

type A = { days: { date: string; calories: number; protein: number; waterMl: number }[]; weight: { date: string; weight: number }[]
  summary: { avgCalories: number; avgProtein: number; avgWaterMl: number; workouts: number; qualifiedDays: number; weightChange: number | null } }
const ranges: [number, string][] = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [180, '6 months'], [365, '1 year']]

function Chart({ title, data, y, line }: { title: string; data: object[]; y: string; line?: boolean }) {
  const axes = <><CartesianGrid stroke="#e5e5e5" /><XAxis dataKey="date" stroke="#a1a1aa" interval="preserveStartEnd" /><YAxis stroke="#a1a1aa" width={45} />
    <Tooltip contentStyle={{ background: '#ffffff', border: '1px solid #e5e5e5' }} /></>
  return (
    <section className={card} aria-label={title}><h3 className="font-bold">{title}</h3>
      {data.length === 0 ? <p className="text-neutral-500">No data in this range yet.</p> :
        <div className="mt-2 h-52"><ResponsiveContainer>{line
          ? <LineChart data={data}>{axes}<Line dataKey={y} stroke="#b8245a" dot={data.length < 40} /></LineChart>
          : <BarChart data={data}>{axes}<Bar dataKey={y} fill="#b8245a" /></BarChart>}</ResponsiveContainer></div>}</section>)
}

export function Analytics() {
  const [range, setRange] = useState(30)
  const [a, setA] = useState<A>()
  const [error, setError] = useState('')
  useEffect(() => { api<A>('/analytics?days=' + range).then(r => { setA(r); setError('') }).catch(x => setError(x.message)) }, [range])
  const s = a?.summary
  return (
    <div className="mt-8 space-y-4">
      <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Trends</h2>
        <select className="rounded bg-white p-2" value={range} onChange={e => setRange(Number(e.target.value))} aria-label="Range">
          {ranges.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select></div>
      <Err text={error} />
      {s && <ul className="grid gap-2 sm:grid-cols-3">
        {[['Avg calories', `${s.avgCalories} kcal`], ['Avg protein', `${s.avgProtein} g`], ['Avg water', `${s.avgWaterMl} ml`],
          ['Workouts', s.workouts], ['Streak days', s.qualifiedDays], ['Weight change', s.weightChange == null ? 'Add 2+ weights' : `${s.weightChange} kg`]]
          .map(([l, v]) => <li key={l as string} className={card}><span className="text-sm text-neutral-500">{l}</span><br /><b>{v}</b></li>)}</ul>}
      {a && <div className="grid gap-4 md:grid-cols-2">
        <Chart title="Calories per day" data={a.days} y="calories" />
        <Chart title="Protein per day (g)" data={a.days} y="protein" />
        <Chart title="Water per day (ml)" data={a.days} y="waterMl" />
        <Chart title="Weight (kg)" data={a.weight} y="weight" line /></div>}
    </div>)
}

export function CoachCard() {
  const tips = useLoad<string[]>('/recommendations')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function ask(e: FormEvent<HTMLFormElement>) {
    const [d] = grab(e); setBusy(true)
    try { setAnswer((await api<{ answer: string }>('/assistant', 'POST', { question: d.question })).answer); setError('') }
    catch (x) { setError((x as Error).message) } finally { setBusy(false) }
  }
  return (
    <section className={card + ' space-y-3'}><h2 className="text-xl font-bold">Today's tips</h2>
      <Err text={tips.error} />
      <ul className="list-disc pl-5">{tips.data?.map((t, i) => <li key={i}>{t}</li>)}</ul>
      <form onSubmit={ask} className="space-y-2"><h3 className="font-bold">Ask the assistant</h3>
        <input className={input} name="question" maxLength={500} placeholder="What should I eat after today's workout?" aria-label="Question" required />
        <p className="text-sm text-neutral-500">Optional. Your question and today's totals are sent to OpenAI. Notes, check-ins, medication and measurements are not.</p>
        <button className={button} disabled={busy}>{busy ? 'Thinking…' : 'Ask'}</button></form>
      <Err text={error} />
      {answer && <p role="status" className="whitespace-pre-line rounded-lg bg-neutral-200 p-3">{answer}</p>}
    </section>)
}
