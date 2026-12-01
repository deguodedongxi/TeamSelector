import { useEffect, useState } from "react";

// A shared 4 Hz tick. It comes from a Web Worker because browsers throttle
// timers in hidden tabs (down to once a minute after a while) but not worker
// messages. That matters when a team shows its demo in another tab while the
// pitch timer has to keep running and ring on time.
const subscribers = new Set<() => void>();
let started = false;

function start() {
  if (started) return;
  started = true;
  const fire = () => subscribers.forEach((fn) => fn());
  const fallback = () => window.setInterval(fire, 250);
  try {
    const source = "setInterval(() => postMessage(0), 250)";
    const worker = new Worker(URL.createObjectURL(new Blob([source], { type: "text/javascript" })));
    worker.onmessage = fire;
    worker.onerror = fallback;
  } catch {
    fallback();
  }
}

export function onTick(fn: () => void): () => void {
  start();
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

/** Current time, re-rendering the component four times a second. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => onTick(() => setNow(Date.now())), []);
  return now;
}
