// Effects are synthesised with WebAudio; longer clips (the race soundtrack)
// are decoded up front and played through the same context.
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = c.currentTime + start;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function tick(pitch = 720) {
  tone(pitch, 0, 0.06, "triangle", 0.08);
}

// Drum roll: quick soft hits that get louder. Returns a stop function.
export function roll(seconds: number): () => void {
  const c = ac();
  if (!c) return () => {};
  let stopped = false;
  const started = performance.now();
  const hit = () => {
    if (stopped) return;
    const p = Math.min(1, (performance.now() - started) / (seconds * 1000));
    tone(150 + Math.random() * 40, 0, 0.07, "triangle", 0.04 + p * 0.09);
    if (p < 1) window.setTimeout(hit, 70 - p * 25);
  };
  hit();
  return () => {
    stopped = true;
  };
}

export function fanfare() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    tone(f, i * 0.1, i === 3 ? 0.7 : 0.22, "triangle", 0.14);
    tone(f / 2, i * 0.1, i === 3 ? 0.7 : 0.22, "sine", 0.08);
  });
}

// Two short pips: "the last stretch has begun".
export function warnBeep() {
  tone(880, 0, 0.18, "sine", 0.16);
  tone(880, 0.28, 0.18, "sine", 0.16);
}

export function gong() {
  tone(196, 0, 1.8, "sine", 0.2);
  tone(392, 0, 1.2, "sine", 0.08);
}

/**
 * Fetch and decode an audio file ahead of time. Decoding needs no user
 * gesture, so this can run as soon as the stage opens. Null if it fails.
 */
export async function loadClip(url: string): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.arrayBuffer();
    const decoder = new OfflineAudioContext(1, 1, 44100);
    return await decoder.decodeAudioData(data);
  } catch {
    return null;
  }
}

/**
 * Create the audio context ahead of time. Creating it takes ~150 ms, which
 * would otherwise delay the first sound.
 */
export function warmUpAudio() {
  ac();
}

/**
 * Play a decoded clip as if it had started at `startedAt` (a performance.now()
 * timestamp), with no buffering delay: time already gone is skipped. Returns a
 * function that stops it. Does nothing while sound is off.
 */
export function playClip(buffer: AudioBuffer, startedAt: number): () => void {
  const c = ac();
  // Measured only now, after the context exists, so its start-up time counts too.
  const offsetSec = (performance.now() - startedAt) / 1000;
  if (!c || offsetSec >= buffer.duration) return () => {};
  const src = c.createBufferSource();
  src.buffer = buffer;
  src.connect(c.destination);
  src.start(0, Math.max(0, offsetSec));
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    try {
      src.stop();
    } catch {
      // already finished
    }
  };
}
