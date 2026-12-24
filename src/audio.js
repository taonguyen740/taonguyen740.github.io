// Synthesised chimes and booms, plus the two recorded tracks.
let ctx, master, hum;
let muted = false;

const track = (src, loop) => {
  const el = new Audio();
  el.preload = "none";
  el.src = src;
  el.loop = loop;
  return { el, wanted: false };
};
const tracks = {
  bells: track("/assets/jingle_bells_sound-hS9N9vu9.mp3", true),
  santa: track("/assets/santa-claus-merry-christmas-ho-ho-ho-BSKlB_ZS.mp3", false),
};
tracks.santa.el.addEventListener("ended", () => (tracks.santa.wanted = false));

const tryPlay = (t) => t.el.play().catch(() => {}); // blocked until a gesture; unlock() retries

/** Call from every user gesture: browsers only start audio inside one. */
export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!ctx && AC) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    // A feedback delay gives the chimes a wide, snowy tail
    const delay = ctx.createDelay(1);
    const feedback = ctx.createGain();
    delay.delayTime.value = 0.27;
    feedback.gain.value = 0.38;
    master.connect(ctx.destination);
    master.connect(delay).connect(feedback).connect(delay);
    feedback.connect(ctx.destination);
  }
  if (ctx?.state === "suspended") ctx.resume();
  for (const t of Object.values(tracks)) if (t.wanted && t.el.paused) tryPlay(t);
}

export function play(name, volume) {
  const t = tracks[name];
  t.wanted = true;
  t.el.volume = volume;
  if (t.el.paused) tryPlay(t);
}

export function stop(name) {
  const t = tracks[name];
  t.wanted = false;
  t.el.pause();
  t.el.currentTime = 0;
}

export function setMuted(value) {
  muted = value;
  for (const t of Object.values(tracks)) t.el.muted = value;
  if (master) master.gain.value = value ? 0 : 0.5;
}

export function chime(semitone, volume = 0.25) {
  if (!ctx) return;
  const now = ctx.currentTime;
  const base = 523.25 * 2 ** (semitone / 12);
  [1, 2.76, 5.4].forEach((ratio, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = base * ratio;
    gain.gain.setValueAtTime(volume / (1 + i * 2.5), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9 / (1 + i));
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + 2);
  });
}

export function arpeggio() {
  [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => setTimeout(() => chime(n, 0.18), i * 85));
}

export function boom(volume = 0.5) {
  if (!ctx) return;
  const now = ctx.currentTime;
  const noise = ctx.createBufferSource();
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp((-6 * i) / data.length);
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(900, now);
  filter.frequency.exponentialRampToValueAtTime(70, now + 0.8);
  const gain = ctx.createGain();
  gain.gain.value = volume;
  noise.connect(filter).connect(gain).connect(master);
  noise.start(now);
}

/** Rising hum while the light is being gathered; level 0..1. */
export function charge(level) {
  if (!ctx) return;
  if (!hum) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(master);
    const oscs = [1, 1.5, 2.01].map((ratio) => {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.connect(gain);
      osc.start();
      return { osc, ratio };
    });
    hum = { gain, oscs };
  }
  hum.gain.gain.setTargetAtTime(level * 0.16, ctx.currentTime, 0.05);
  for (const { osc, ratio } of hum.oscs) osc.frequency.setTargetAtTime((110 + 220 * level) * ratio, ctx.currentTime, 0.05);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    for (const t of Object.values(tracks)) t.el.pause();
    ctx?.suspend();
  } else {
    unlockIfStarted();
  }
});
function unlockIfStarted() {
  if (ctx) unlock();
}
