import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { api } from "./api";
import { Err, button, card, grab, input, useLoad } from "./Tracking";

type Walk = {
  date: string;
  durationSec: number;
  distanceM: number;
  kcalEst: number | null;
};
type Pt = { lat: number; lng: number; t: number };
type Fix = { lat: number; lng: number; acc: number; speed: number };
const km = (m: number) => (m / 1000).toFixed(2);
const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
function metres(a: Pt, b: { lat: number; lng: number }) {
  const r = (x: number) => (x * Math.PI) / 180;
  const h =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) *
      Math.cos(r(b.lat)) *
      Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
function useRunner(reload: () => void) {
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<unknown>, form?: HTMLFormElement) => {
    try {
      await fn();
      form?.reset();
      setError("");
      reload();
    } catch (x) {
      setError((x as Error).message);
    }
  };
  return { error, run };
}

const LINE = "#16a34a"; // route colour: darker green so it stands out on a normal light map
const MAP_RADIUS = 250; // metres visible around you on the map (was 100)
const MIN_SPEED = 3 / 3.6; // 3 km/h in m/s: anything slower is treated as GPS error, so no movement is shown

/** One axis of a constant-velocity Kalman filter (position and speed). */
class Axis {
  pos = 0;
  vel = 0;
  p00 = 0;
  p01 = 0;
  p11 = 0;
  init(z: number, r: number) {
    this.pos = z;
    this.vel = 0;
    this.p00 = r;
    this.p01 = 0;
    this.p11 = 4;
  }
  predict(dt: number) {
    const q = 0.3; // how much a walker can speed up or slow down (low = noise is not mistaken for speed)
    this.pos += this.vel * dt;
    this.p00 += 2 * dt * this.p01 + dt * dt * this.p11 + (q * dt ** 4) / 4;
    this.p01 += dt * this.p11 + (q * dt ** 3) / 2;
    this.p11 += q * dt * dt;
  }
  update(z: number, r: number) {
    const s = this.p00 + r,
      k0 = this.p00 / s,
      k1 = this.p01 / s,
      y = z - this.pos;
    this.pos += k0 * y;
    this.vel += k1 * y;
    this.p11 -= k1 * this.p01;
    this.p00 -= k0 * this.p00;
    this.p01 -= k0 * this.p01;
  }
}
/**
 * GPS filter. Every fix is used, weighted by its reported accuracy, so a weak signal still moves the track, just less.
 * It also tracks your speed, so it can keep estimating your path for a few seconds when fixes stop arriving.
 */
class GpsFilter {
  private o?: { lat: number; lng: number };
  private t = 0;
  private ax = new Axis();
  private ay = new Axis();
  private k() {
    return [111320 * Math.cos((this.o!.lat * Math.PI) / 180), 110540];
  } // metres per degree of longitude and latitude
  private out(dt: number) {
    const [kx, ky] = this.k();
    return {
      lat: this.o!.lat + (this.ay.pos + this.ay.vel * dt) / ky,
      lng: this.o!.lng + (this.ax.pos + this.ax.vel * dt) / kx,
      acc: Math.sqrt(this.ax.p00 + dt * dt * this.ax.p11),
      speed: Math.hypot(this.ax.vel, this.ay.vel),
      gap: dt,
    };
  }
  process(lat: number, lng: number, acc: number, t: number) {
    this.o ??= { lat, lng };
    const [kx, ky] = this.k(),
      zx = (lng - this.o.lng) * kx,
      zy = (lat - this.o.lat) * ky;
    let r = Math.max(acc, 1) ** 2;
    if (!this.t) {
      this.ax.init(zx, r);
      this.ay.init(zy, r);
    } else {
      const dt = Math.max(0, (t - this.t) / 1000);
      this.ax.predict(dt);
      this.ay.predict(dt);
      const d2 = (zx - this.ax.pos) ** 2 + (zy - this.ay.pos) ** 2,
        s = this.ax.p00 + r;
      if (d2 > 9 * s) r *= d2 / (9 * s); // far from where we expected: trust this fix less, but still use it
      this.ax.update(zx, r);
      this.ay.update(zy, r);
      const sp = Math.hypot(this.ax.vel, this.ay.vel);
      if (sp > 4) {
        this.ax.vel *= 4 / sp;
        this.ay.vel *= 4 / sp;
      } // nobody walks faster than 4 m/s
    }
    this.t = t;
    return this.out(0);
  }
  still() {
    this.ax.vel = 0;
    this.ay.vel = 0;
  } // the phone says you are standing: drop any speed the noise created
  estimate(now: number) {
    return this.o && this.t ? this.out((now - this.t) / 1000) : null;
  } // where you probably are now, without a new fix
}

export function WalkCard() {
  const walks = useLoad<Walk[]>("/walks");
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | undefined>(undefined),
    casing = useRef<L.Polyline | undefined>(undefined),
    line = useRef<L.Polyline | undefined>(undefined),
    dot = useRef<L.CircleMarker | undefined>(undefined),
    halo = useRef<L.Circle | undefined>(undefined),
    trail = useRef<L.LayerGroup | undefined>(undefined),
    tip = useRef<L.Polyline | undefined>(undefined),
    gapTimer = useRef<number | undefined>(undefined);
  const pts = useRef<Pt[]>([]),
    dist = useRef(0),
    watch = useRef<number | undefined>(undefined),
    timer = useRef<number | undefined>(undefined),
    zoomed = useRef(false),
    started = useRef(false),
    kf = useRef(new GpsFilter()),
    firstFix = useRef(0);
  const lock = useRef<{ release(): Promise<void> } | null>(null);
  const [state, setState] = useState<"idle" | "tracking" | "done">("idle");
  const [m, setM] = useState(0),
    [secs, setSecs] = useState(0),
    [acc, setAcc] = useState<number>();
  const [error, setError] = useState("");

  function clearTrail() {
    trail.current?.clearLayers();
  }
  function halt() {
    if (watch.current !== undefined)
      navigator.geolocation.clearWatch(watch.current);
    watch.current = undefined;
    clearInterval(timer.current);
    clearInterval(gapTimer.current);
    lock.current?.release().catch(() => {});
    lock.current = null;
  }
  useEffect(() => {
    const mp = L.map(el.current!, {
      zoomControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      touchZoom: false,
      boxZoom: false,
      keyboard: false,
      zoomSnap: 0,
      maxZoom: 20,
    }).setView([20, 0], 2);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap contributors",
    }).addTo(mp);
    halo.current = L.circle([0, 0], {
      radius: 1,
      color: "#4285F4",
      weight: 1,
      opacity: 0.3,
      fillColor: "#4285F4",
      fillOpacity: 0.15,
      interactive: false,
    });
    casing.current = L.polyline([], {
      color: LINE,
      weight: 16,
      opacity: 0.3,
      interactive: false,
    }).addTo(mp);
    line.current = L.polyline([], {
      color: LINE,
      weight: 5,
      opacity: 1,
      interactive: false,
      className: "glow",
    }).addTo(mp);
    tip.current = L.polyline([], {
      color: LINE,
      weight: 5,
      interactive: false,
      className: "glow",
    }).addTo(mp);
    trail.current = L.layerGroup().addTo(mp);
    dot.current = L.circleMarker([0, 0], {
      radius: 9,
      color: "#ffffff",
      weight: 3,
      fillColor: "#4285F4",
      fillOpacity: 1,
      interactive: false,
    });
    map.current = mp;
    start(); // begin tracking as soon as the card opens
    return () => {
      halt();
      mp.remove();
    };
  }, []);

  function radiusZoom(lat: number) {
    // zoom level where the shorter side of the map spans 2 x MAP_RADIUS metres
    const { x, y } = map.current!.getSize();
    return Math.log2(
      (156543.03392 * Math.cos((lat * Math.PI) / 180) * Math.min(x, y)) /
        (2 * MAP_RADIUS),
    );
  }
  function follow(lat: number, lng: number) {
    map.current?.setView([lat, lng], radiusZoom(lat), { animate: true });
  }
  function showCircuit() {
    // after Stop: fit the whole route that was covered
    const route = line.current?.getLatLngs() as L.LatLng[] | undefined;
    if (map.current && route && route.length > 1)
      map.current.fitBounds(L.latLngBounds(route), {
        padding: [32, 32],
        maxZoom: 18,
        animate: true,
      });
  }
  function show(lat: number, lng: number, accuracy: number) {
    // blue dot, accuracy circle, and keep the map centred on you
    if (!map.current) return;
    dot.current!.setLatLng([lat, lng]);
    halo.current!.setLatLng([lat, lng]).setRadius(accuracy);
    if (!zoomed.current) {
      halo.current!.addTo(map.current).bringToBack();
      dot.current!.addTo(map.current);
      map.current.invalidateSize();
      follow(lat, lng);
      zoomed.current = true;
    }
  }
  function commit(ll: L.LatLng, t: number) {
    // add a point to the green line, with a dot
    pts.current.push({ lat: ll.lat, lng: ll.lng, t });
    if (trail.current && trail.current.getLayers().length < 1500)
      L.circleMarker(ll, {
        radius: 3,
        color: "#0b0b0b",
        weight: 1,
        fillColor: LINE,
        fillOpacity: 1,
        interactive: false,
      }).addTo(trail.current);
    casing.current?.addLatLng(ll);
    line.current?.addLatLng(ll);
    tip.current?.setLatLngs([ll, ll]);
    dot.current?.bringToFront();
  }
  /** Handles every position estimate, strong or weak. Standing still moves nothing. */
  function advance(f: Fix, t: number) {
    const { lat, lng } = f,
      ll = L.latLng(lat, lng);
    setAcc(Math.round(f.acc));
    const last = pts.current[pts.current.length - 1];
    if (!last) {
      show(lat, lng, f.acc);
      if (f.acc > 30 && t - firstFix.current < 6000) return; // brief warm-up so a coarse first fix is not drawn as the start; never longer than 6 s
      commit(ll, t);
      follow(lat, lng);
      return;
    }
    const d = metres(last, { lat, lng });
    const gate = Math.max(3, Math.min(f.acc, 15) * 0.6); // GPS wanders inside its error circle when you stand still
    if (d < gate || f.speed < MIN_SPEED) return; // under 4 km/h counts as error: do not move the dot, map, line or distance
    show(lat, lng, f.acc);
    tip.current?.setLatLngs([[last.lat, last.lng], ll]);
    follow(lat, lng); // the head of the line and the map follow you once you really move
    const dt = (t - last.t) / 1000;
    if (!started.current) {
      started.current = true;
      const t0 = Date.now();
      timer.current = window.setInterval(
        () => setSecs(Math.round((Date.now() - t0) / 1000)),
        1000,
      );
    } // clock starts when you first move
    if (!(dt > 0 && d / dt > 7)) {
      dist.current += d;
      setM(dist.current);
    } // a correction jump is drawn, but not counted as distance
    commit(ll, t);
  }
  function onPos(p: GeolocationPosition) {
    if (!firstFix.current) firstFix.current = p.timestamp;
    const f = kf.current.process(
      p.coords.latitude,
      p.coords.longitude,
      p.coords.accuracy,
      p.timestamp,
    );
    if (p.coords.speed !== null && p.coords.speed < MIN_SPEED)
      kf.current.still(); // phone reports under 4 km/h: treat as standing
    advance(f, p.timestamp);
  }
  function tick() {
    // fills short GPS gaps (2 to 15 s) by carrying on at your last speed, only if you were clearly moving
    const e = kf.current.estimate(Date.now());
    if (e && e.gap >= 2 && e.gap <= 15 && e.speed >= MIN_SPEED)
      advance(e, Date.now());
  }
  async function start() {
    if (!navigator.geolocation) {
      setError("This browser has no GPS support.");
      return;
    }
    pts.current = [];
    dist.current = 0;
    setM(0);
    setSecs(0);
    setError("");
    casing.current?.setLatLngs([]);
    line.current?.setLatLngs([]);
    tip.current?.setLatLngs([]);
    clearTrail();
    started.current = false;
    zoomed.current = false;
    kf.current = new GpsFilter();
    firstFix.current = 0;
    clearInterval(gapTimer.current);
    gapTimer.current = window.setInterval(tick, 1000);
    clearInterval(timer.current);
    navigator.geolocation.getCurrentPosition(
      (q) => show(q.coords.latitude, q.coords.longitude, q.coords.accuracy),
      () => {},
      { timeout: 10000, maximumAge: 60000 },
    ); // quick first fix
    watch.current = navigator.geolocation.watchPosition(
      onPos,
      (e) => {
        if (e.code === 1) {
          setError(
            "Location permission was denied. Allow location for this site and try again.",
          );
          halt();
          setState("idle");
        } else setError("Waiting for a GPS signal. Move to an open area.");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    setState("tracking");
    try {
      lock.current =
        (await (
          navigator as unknown as {
            wakeLock?: {
              request(t: string): Promise<{ release(): Promise<void> }>;
            };
          }
        ).wakeLock?.request("screen")) ?? null;
    } catch {
      /* optional */
    }
    if (watch.current === undefined) {
      lock.current?.release().catch(() => {});
      lock.current = null;
    }
  }
  async function save() {
    if (secs < 60) {
      setError("Walk for at least a minute before saving.");
      return;
    }
    try {
      await api("/walks", "POST", {
        durationSec: secs,
        distanceM: Math.round(m),
      });
      setState("idle");
      setM(0);
      setSecs(0);
      setError("");
      walks.load();
    } catch (x) {
      setError((x as Error).message);
    }
  }
  const pace = m > 50 ? secs / 60 / (m / 1000) : 0;
  return (
    <section className={card}>
      <h2 className="text-xl font-bold">Walking</h2>
      <div className="relative mt-3">
        <div
          ref={el}
          className="relative z-0 h-72 overflow-hidden rounded-2xl bg-neutral-200 md:h-96"
          role="img"
          aria-label="Map of your walk"
        />
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-xl bg-black/70 px-3 py-2 text-white backdrop-blur">
          <p className="text-xl font-black text-green-400">{km(m)} km</p>
          <p className="text-xs text-neutral-300">{clock(secs)}</p>
        </div>
      </div>
      <p className="mt-3 text-4xl font-black text-green-600" aria-live="polite">
        {km(m)} km
      </p>
      <p>
        {clock(secs)}
        {pace > 0
          ? `, pace ${Math.floor(pace)}:${String(Math.round((pace % 1) * 60) % 60).padStart(2, "0")} min/km`
          : ""}
      </p>
      {state === "tracking" && (
        <p className="text-sm text-neutral-500">
          {acc === undefined
            ? "Finding your location…"
            : acc > 30
              ? `Weak GPS signal (±${acc} m). Still tracking: your path is being estimated`
              : `${acc <= 10 ? "Good" : "Fair"} GPS signal (±${acc} m)`}
          . {m === 0 ? "The clock starts when you begin moving. " : ""}Keep the
          screen on while tracking.
        </p>
      )}
      {state === "idle" && (
        <p className="text-sm text-neutral-500">
          Tap Start to try again. Your route is only shown here and is never
          saved.
        </p>
      )}
      <Err text={error || walks.error} />
      <div className="mt-3 flex gap-2">
        {state === "idle" && (
          <button className={button} onClick={start}>
            Start walk
          </button>
        )}
        {state === "tracking" && (
          <button
            className={button}
            onClick={() => {
              halt();
              setState("done");
              showCircuit();
            }}
          >
            Stop
          </button>
        )}
        {state === "done" && (
          <>
            <button className={button} onClick={save}>
              Save walk
            </button>
            <button
              className="underline"
              onClick={() => {
                setState("idle");
                setM(0);
                setSecs(0);
                casing.current?.setLatLngs([]);
                line.current?.setLatLngs([]);
                tip.current?.setLatLngs([]);
                clearTrail();
              }}
            >
              Discard
            </button>
          </>
        )}
      </div>
      {walks.data?.length === 0 && (
        <p className="mt-3 text-neutral-500">No walks saved yet.</p>
      )}
      <ul className="mt-3 text-sm">
        {walks.data?.map((w, i) => (
          <li key={i}>
            {w.date}: {km(w.distanceM)} km in {clock(w.durationSec)}
            {w.kcalEst ? `, about ${w.kcalEst} kcal (estimate)` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}

type Habit = { id: number; title: string; doneToday: boolean };
export function HabitsCard() {
  const h = useLoad<Habit[]>("/habits");
  const { error, run } = useRunner(h.load);
  return (
    <section className={card}>
      <h2 className="font-bold">Daily habits</h2>
      <Err text={error || h.error} />
      {h.data?.length === 0 && (
        <p className="text-neutral-500">No habits yet. Add one below.</p>
      )}
      <ul className="space-y-1">
        {h.data?.map((x) => (
          <li key={x.id} className="flex justify-between">
            <label>
              <input
                type="checkbox"
                checked={x.doneToday}
                onChange={() =>
                  run(() => api(`/habits/${x.id}/toggle`, "POST"))
                }
              />{" "}
              {x.title}
            </label>
            <button
              className="underline"
              aria-label={`Delete ${x.title}`}
              onClick={() => run(() => api("/habits/" + x.id, "DELETE"))}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          const [d, f] = grab(e);
          run(() => api("/habits", "POST", { title: d.title }), f);
        }}
      >
        <input
          className={input}
          name="title"
          maxLength={60}
          placeholder="New habit"
          aria-label="New habit"
          required
        />
        <button className={button}>Add</button>
      </form>
    </section>
  );
}

type Sleep = { date: string; hours: number };
export function SleepCard() {
  const s = useLoad<Sleep[]>("/sleep");
  const { error, run } = useRunner(s.load);
  const avg = s.data?.length
    ? (s.data.reduce((a, x) => a + x.hours, 0) / s.data.length).toFixed(1)
    : null;
  return (
    <section className={card}>
      <h2 className="font-bold">Sleep</h2>
      <Err text={error || s.error} />
      <form
        className="mt-2 space-y-2"
        onSubmit={(e) => {
          const [d] = grab(e);
          run(() =>
            api("/sleep", "POST", { bedtime: d.bedtime, wake: d.wake }),
          );
        }}
      >
        <label className="block text-sm">
          Bedtime
          <input className={input} type="time" name="bedtime" required />
        </label>
        <label className="block text-sm">
          Woke up
          <input className={input} type="time" name="wake" required />
        </label>
        <button className={button}>Save last night</button>
      </form>
      {s.data?.length === 0 && (
        <p className="mt-2 text-neutral-500">No sleep logged yet.</p>
      )}
      {avg && (
        <p className="mt-2">
          Average of last {s.data!.length} nights: {avg} h
        </p>
      )}
      <ul className="text-sm">
        {s.data?.map((x) => (
          <li key={x.date}>
            {x.date}: {x.hours} h
          </li>
        ))}
      </ul>
    </section>
  );
}

type Goal = { id: number; title: string; targetDate: string; done: boolean };
export function GoalsCard() {
  const g = useLoad<Goal[]>("/goals");
  const { error, run } = useRunner(g.load);
  return (
    <section className={card}>
      <h2 className="font-bold">Personal goals</h2>
      <Err text={error || g.error} />
      {g.data?.length === 0 && (
        <p className="text-neutral-500">No goals yet. Add one below.</p>
      )}
      <ul className="space-y-1">
        {g.data?.map((x) => (
          <li key={x.id} className="flex justify-between">
            <label className={x.done ? "text-neutral-500 line-through" : ""}>
              <input
                type="checkbox"
                checked={x.done}
                onChange={() => run(() => api(`/goals/${x.id}/toggle`, "POST"))}
              />{" "}
              {x.title} (by {x.targetDate})
            </label>
            <button
              className="underline"
              aria-label={`Delete ${x.title}`}
              onClick={() => run(() => api("/goals/" + x.id, "DELETE"))}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 space-y-2"
        onSubmit={(e) => {
          const [d, f] = grab(e);
          run(
            () =>
              api("/goals", "POST", {
                title: d.title,
                targetDate: d.targetDate,
              }),
            f,
          );
        }}
      >
        <input
          className={input}
          name="title"
          maxLength={100}
          placeholder="e.g. Run 5 km without stopping"
          aria-label="Goal"
          required
        />
        <input
          className={input}
          type="date"
          name="targetDate"
          aria-label="Target date"
          required
        />
        <button className={button}>Add goal</button>
      </form>
    </section>
  );
}
