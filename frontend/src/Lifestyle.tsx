import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { api } from './api'
import { Err, button, card, grab, input, useLoad } from './Tracking'

type Walk = { date: string; durationSec: number; distanceM: number; kcalEst: number | null }
type Pt = { lat: number; lng: number; t: number }
const km = (m: number) => (m / 1000).toFixed(2)
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
function metres(a: Pt, b: { lat: number; lng: number }) {
  const r = (x: number) => (x * Math.PI) / 180
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(h))
}
function useRunner(reload: () => void) {
  const [error, setError] = useState('')
  const run = async (fn: () => Promise<unknown>, form?: HTMLFormElement) => { try { await fn(); form?.reset(); setError(''); reload() } catch (x) { setError((x as Error).message) } }
  return { error, run }
}

export function WalkCard() {
  const walks = useLoad<Walk[]>('/walks')
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map>(), casing = useRef<L.Polyline>(), line = useRef<L.Polyline>(), dot = useRef<L.CircleMarker>(), halo = useRef<L.Circle>(), trail = useRef<L.LayerGroup>()
  const pts = useRef<Pt[]>([]), dist = useRef(0), watch = useRef<number>(), timer = useRef<number>(), zoomed = useRef(false), started = useRef(false)
  const lock = useRef<{ release(): Promise<void> } | null>(null)
  const [state, setState] = useState<'idle' | 'tracking' | 'done'>('idle')
  const [m, setM] = useState(0), [secs, setSecs] = useState(0), [acc, setAcc] = useState<number>()
  const [error, setError] = useState('')

  function clearTrail() { trail.current?.clearLayers() }
  function halt() {
    if (watch.current !== undefined) navigator.geolocation.clearWatch(watch.current)
    watch.current = undefined; clearInterval(timer.current); lock.current?.release().catch(() => {}); lock.current = null
  }
  useEffect(() => {
    const mp = L.map(el.current!).setView([20, 0], 2)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(mp)
    halo.current = L.circle([0, 0], { radius: 1, color: '#4285F4', weight: 1, opacity: 0.3, fillColor: '#4285F4', fillOpacity: 0.15, interactive: false })
    casing.current = L.polyline([], { color: '#ffffff', weight: 11, opacity: 0.9, interactive: false }).addTo(mp)
    line.current = L.polyline([], { color: '#f97316', weight: 6, interactive: false }).addTo(mp)
    trail.current = L.layerGroup().addTo(mp)
    dot.current = L.circleMarker([0, 0], { radius: 9, color: '#ffffff', weight: 3, fillColor: '#4285F4', fillOpacity: 1, interactive: false })
    map.current = mp
    start()                                                     // begin tracking as soon as the card opens
    return () => { halt(); mp.remove() }
  }, [])

  function show(lat: number, lng: number, accuracy: number) {   // blue dot, accuracy circle, and zoom in on the first fix
    if (!map.current) return
    dot.current!.setLatLng([lat, lng]); halo.current!.setLatLng([lat, lng]).setRadius(accuracy)
    if (!zoomed.current) {
      halo.current!.addTo(map.current).bringToBack(); dot.current!.addTo(map.current)
      map.current.setView([lat, lng], accuracy > 100 ? 15 : 17); zoomed.current = true
    }
  }
  function onPos(p: GeolocationPosition) {
    const { latitude: lat, longitude: lng, accuracy } = p.coords
    setAcc(Math.round(accuracy)); show(lat, lng, accuracy)
    if (accuracy > 30) return                                   // ignore weak GPS fixes
    const last = pts.current[pts.current.length - 1]
    if (last) {
      const d = metres(last, { lat, lng }), dt = (p.timestamp - last.t) / 1000
      if (d < 5) return                                         // standing still: ignore GPS jitter
      if (dt > 0 && d / dt > 7) return                          // impossible jump
      if (!started.current) { started.current = true; const t0 = Date.now(); timer.current = window.setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 1000) }   // clock starts when you first move
      dist.current += d; setM(dist.current)
    }
    pts.current.push({ lat, lng, t: p.timestamp })
    const ll = L.latLng(lat, lng)
    if (trail.current && trail.current.getLayers().length < 1500)   // a dot at every recorded point
      L.circleMarker(ll, { radius: 4, color: '#ffffff', weight: 2, fillColor: '#f97316', fillOpacity: 1, interactive: false }).addTo(trail.current)
    casing.current?.addLatLng(ll); line.current?.addLatLng(ll); dot.current?.bringToFront(); map.current?.panTo(ll)
  }
  async function start() {
    if (!navigator.geolocation) { setError('This browser has no GPS support.'); return }
    pts.current = []; dist.current = 0; setM(0); setSecs(0); setError(''); casing.current?.setLatLngs([]); line.current?.setLatLngs([]); clearTrail()
    started.current = false; clearInterval(timer.current)
    navigator.geolocation.getCurrentPosition(q => show(q.coords.latitude, q.coords.longitude, q.coords.accuracy), () => {}, { timeout: 10000, maximumAge: 60000 })   // quick first fix
    watch.current = navigator.geolocation.watchPosition(onPos, e => {
      if (e.code === 1) { setError('Location permission was denied. Allow location for this site and try again.'); halt(); setState('idle') }
      else setError('Waiting for a GPS signal. Move to an open area.')
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 })
    setState('tracking')
    try { lock.current = await (navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen') ?? null } catch { /* optional */ }
    if (watch.current === undefined) { lock.current?.release().catch(() => {}); lock.current = null }
  }
  async function save() {
    if (secs < 60) { setError('Walk for at least a minute before saving.'); return }
    try { await api('/walks', 'POST', { durationSec: secs, distanceM: Math.round(m) }); setState('idle'); setM(0); setSecs(0); setError(''); walks.load() }
    catch (x) { setError((x as Error).message) }
  }
  const pace = m > 50 ? (secs / 60) / (m / 1000) : 0
  return (
    <section className={card + ' mt-4'}><h2 className="text-xl font-bold">Walking</h2>
      <div ref={el} className="relative z-0 mt-3 h-72 rounded-xl" role="img" aria-label="Map of your walk" />
      <p className="mt-3 text-4xl font-black text-orange-400" aria-live="polite">{km(m)} km</p>
      <p>{clock(secs)}{pace > 0 ? `, pace ${Math.floor(pace)}:${String(Math.round((pace % 1) * 60) % 60).padStart(2, '0')} min/km` : ''}</p>
      {state === 'tracking' && <p className="text-sm text-zinc-400">{acc === undefined ? 'Finding your location…' : acc > 30 ? `GPS signal weak (±${acc} m), waiting for a better one` : `GPS accuracy ±${acc} m`}. {m === 0 ? 'The clock starts when you begin moving. ' : ''}Keep the screen on while tracking.</p>}
      {state === 'idle' && <p className="text-sm text-zinc-400">Tap Start to try again. Your route is only shown here and is never saved.</p>}
      <Err text={error || walks.error} />
      <div className="mt-3 flex gap-2">
        {state === 'idle' && <button className={button} onClick={start}>Start walk</button>}
        {state === 'tracking' && <button className={button} onClick={() => { halt(); setState('done') }}>Stop</button>}
        {state === 'done' && <><button className={button} onClick={save}>Save walk</button>
          <button className="underline" onClick={() => { setState('idle'); setM(0); setSecs(0); casing.current?.setLatLngs([]); line.current?.setLatLngs([]); clearTrail() }}>Discard</button></>}
      </div>
      {walks.data?.length === 0 && <p className="mt-3 text-zinc-400">No walks saved yet.</p>}
      <ul className="mt-3 text-sm">{walks.data?.map((w, i) => <li key={i}>{w.date}: {km(w.distanceM)} km in {clock(w.durationSec)}{w.kcalEst ? `, about ${w.kcalEst} kcal (estimate)` : ''}</li>)}</ul>
    </section>)
}

type Habit = { id: number; title: string; doneToday: boolean }
export function HabitsCard() {
  const h = useLoad<Habit[]>('/habits'); const { error, run } = useRunner(h.load)
  return (
    <section className={card}><h2 className="font-bold">Daily habits</h2><Err text={error || h.error} />
      {h.data?.length === 0 && <p className="text-zinc-400">No habits yet. Add one below.</p>}
      <ul className="space-y-1">{h.data?.map(x => (
        <li key={x.id} className="flex justify-between"><label><input type="checkbox" checked={x.doneToday} onChange={() => run(() => api(`/habits/${x.id}/toggle`, 'POST'))} /> {x.title}</label>
          <button className="underline" aria-label={`Delete ${x.title}`} onClick={() => run(() => api('/habits/' + x.id, 'DELETE'))}>Delete</button></li>))}</ul>
      <form className="mt-3 flex gap-2" onSubmit={e => { const [d, f] = grab(e); run(() => api('/habits', 'POST', { title: d.title }), f) }}>
        <input className={input} name="title" maxLength={60} placeholder="New habit" aria-label="New habit" required /><button className={button}>Add</button></form></section>)
}

type Sleep = { date: string; hours: number }
export function SleepCard() {
  const s = useLoad<Sleep[]>('/sleep'); const { error, run } = useRunner(s.load)
  const avg = s.data?.length ? (s.data.reduce((a, x) => a + x.hours, 0) / s.data.length).toFixed(1) : null
  return (
    <section className={card}><h2 className="font-bold">Sleep</h2><Err text={error || s.error} />
      <form className="mt-2 space-y-2" onSubmit={e => { const [d] = grab(e); run(() => api('/sleep', 'POST', { bedtime: d.bedtime, wake: d.wake })) }}>
        <label className="block text-sm">Bedtime<input className={input} type="time" name="bedtime" required /></label>
        <label className="block text-sm">Woke up<input className={input} type="time" name="wake" required /></label>
        <button className={button}>Save last night</button></form>
      {s.data?.length === 0 && <p className="mt-2 text-zinc-400">No sleep logged yet.</p>}
      {avg && <p className="mt-2">Average of last {s.data!.length} nights: {avg} h</p>}
      <ul className="text-sm">{s.data?.map(x => <li key={x.date}>{x.date}: {x.hours} h</li>)}</ul></section>)
}

type Goal = { id: number; title: string; targetDate: string; done: boolean }
export function GoalsCard() {
  const g = useLoad<Goal[]>('/goals'); const { error, run } = useRunner(g.load)
  return (
    <section className={card}><h2 className="font-bold">Personal goals</h2><Err text={error || g.error} />
      {g.data?.length === 0 && <p className="text-zinc-400">No goals yet. Add one below.</p>}
      <ul className="space-y-1">{g.data?.map(x => (
        <li key={x.id} className="flex justify-between"><label className={x.done ? 'text-zinc-500 line-through' : ''}><input type="checkbox" checked={x.done} onChange={() => run(() => api(`/goals/${x.id}/toggle`, 'POST'))} /> {x.title} (by {x.targetDate})</label>
          <button className="underline" aria-label={`Delete ${x.title}`} onClick={() => run(() => api('/goals/' + x.id, 'DELETE'))}>Delete</button></li>))}</ul>
      <form className="mt-3 space-y-2" onSubmit={e => { const [d, f] = grab(e); run(() => api('/goals', 'POST', { title: d.title, targetDate: d.targetDate }), f) }}>
        <input className={input} name="title" maxLength={100} placeholder="e.g. Run 5 km without stopping" aria-label="Goal" required />
        <input className={input} type="date" name="targetDate" aria-label="Target date" required /><button className={button}>Add goal</button></form></section>)
}
