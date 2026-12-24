import * as audio from "./audio.js";
import * as shapes from "./shapes.js";
import { createScene } from "./scene.js";
import { unlock } from "./vault.js";

// Personalise through the link: ?n=viewer &t=to &f=from &m=message
const params = new URLSearchParams(location.search);
const to = params.get("t")?.trim() || "Nương";
const from = params.get("f")?.trim() || "Nguyen Dinh Tao";
const viewer = params.get("n")?.trim() || to;
const message = params.get("m")?.trim() || "Chúc em Giáng sinh vui vẻ,\nhạnh phúc và ấm áp nha!";

// The question shown above the passphrase box. It is public, so it must not give the answer away.
const LOCK_QUESTION = "Câu mà chỉ hai đứa mình biết là gì?";

const WISHES = [
  { text: "Một điều ước cho những sáng thức dậy thấy lòng nhẹ tênh.", color: "#ff4d5e", h: 0.1 },
  { text: "Một điều ước cho sức khỏe, để còn đi thật xa.", color: "#5aa9ff", h: 0.24 },
  { text: "Một điều ước cho người luôn chờ mình về ăn cơm.", color: "#ff8ac0", h: 0.4 },
  { text: "Một điều ước cho giấc mơ còn đang dang dở.", color: "#6fe3b4", h: 0.56 },
  { text: "Và một điều ước giữ riêng, không cần nói ra.", color: "#c59bff", h: 0.73 },
];
const FIREWORKS = [[1, 0.35, 0.2], [1, 0.72, 0.25], [0.3, 0.65, 1], [1, 0.3, 0.6], [0.35, 1, 0.6], [0.7, 0.4, 1]];

const $ = (id) => document.getElementById(id);
const ui = { line: $("line"), hint: $("hint"), actions: $("actions"), hold: $("hold"), ring: $("ring"), orbs: $("orbs"), flash: $("flash"), letter: $("letter"), photo: $("photo"), lock: $("lock"), passphrase: $("passphrase"), lockHint: $("lock-hint"), open: $("open") };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = Math.min(innerWidth, innerHeight) < 600;
const COUNT = small ? 34000 : 68000;
const rnd = (a, b) => a + Math.random() * (b - a);

/** CSS transform that maps a width x height box onto four screen points (clockwise from top left). */
function quadTransform(width, height, [p0, p1, p2, p3]) {
  const [ax, ay, bx, by] = [p1.x - p2.x, p1.y - p2.y, p3.x - p2.x, p3.y - p2.y];
  const [sx, sy] = [p0.x - p1.x + p2.x - p3.x, p0.y - p1.y + p2.y - p3.y];
  const det = ax * by - bx * ay;
  const g = (sx * by - bx * sy) / det;
  const h = (ax * sy - sx * ay) / det;
  const across = [p1.x - p0.x + g * p1.x, p1.y - p0.y + g * p1.y, 0, g].map((v) => v / width);
  const down = [p3.x - p0.x + h * p3.x, p3.y - p0.y + h * p3.y, 0, h].map((v) => v / height);
  return `matrix3d(${[...across, ...down, 0, 0, 1, 0, p0.x, p0.y, 0, 1].map((v) => v.toFixed(9)).join()})`;
}

let scene = null;
try {
  scene = createScene($("stage"), COUNT);
} catch (error) {
  console.error("WebGL scene failed:", error);
}

/* ---------- Captions and letter ---------- */

let sayTimer;
function say(line, hint = "", actions = []) {
  clearTimeout(sayTimer);
  ui.line.classList.add("out");
  ui.hint.textContent = "";
  ui.actions.replaceChildren();
  sayTimer = setTimeout(() => {
    ui.line.textContent = line;
    ui.line.classList.remove("out");
    ui.hint.textContent = hint;
    ui.actions.replaceChildren(
      ...actions.map(([label, run]) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.addEventListener("click", run, { once: true });
        return button;
      }),
    );
  }, 450);
}

function openLetter() {
  $("to").textContent = `Gửi ${to}`;
  $("from").textContent = `Thương, ${from}`;
  let i = 0;
  $("message").replaceChildren(
    ...message.split(/(\s+)/).map((part) => {
      if (!part.trim()) return document.createTextNode(part);
      const word = document.createElement("span");
      word.textContent = part;
      word.style.setProperty("--i", Math.min(i++, 60));
      return word;
    }),
  );
  ui.letter.showModal();
}
$("close").addEventListener("click", () => ui.letter.close());

$("mute").addEventListener("click", (e) => {
  const muted = e.currentTarget.getAttribute("aria-pressed") !== "true";
  e.currentTarget.setAttribute("aria-pressed", muted);
  e.currentTarget.textContent = muted ? "Bật tiếng" : "Tắt tiếng";
  audio.setMuted(muted);
});

if (scene) start(scene);
else {
  document.body.classList.add("plain");
  ui.hold.hidden = true;
  say("Có một lá thư dành cho bạn", "", [["Mở thư", openLetter]]);
  ui.letter.addEventListener("close", () => say("Giáng sinh an lành", "", [["Đọc lại thư", openLetter]]));
}

function start({ state, render, setShape, addSparks, toScreen, toWorld, lowerQuality }) {
  let stage = "";
  let holding = false;
  let charge = 0;
  let spin = 0; // idle rotation speed
  let drag = 0; // rotation left over from a swipe
  let morphTime = 3;
  let auroraTarget = 0.12;
  let nextFirework = Infinity;
  let taps = 0;
  let pointer = null;
  const parallax = { x: 0, y: 0 };

  // Timers in animation time: on a slow device the story waits for the picture to catch up
  let timers = [];
  const later = (run, ms) => timers.push({ run, at: state.time + ms / 1000 });
  const portrait = () => innerWidth < innerHeight;

  /* ---------- Shapes ---------- */

  // Built early so the big moments never wait on an image or a font
  let santaShape = shapes.picture(COUNT, "/assets/bg_santa-DpFgOynk.png").catch(() => null);
  let photos = null; // filled in once unlocked
  // Photos load one step ahead of the story, so they never slow it down
  const portraits = [];
  const loadPortrait = (i) => {
    if (!photos[i]) return null;
    portraits[i] ??= shapes.portrait(COUNT, photos[i]).catch(() => {
      console.warn("Could not load photo", i + 1);
      return null;
    });
    return portraits[i];
  };
  let shownPhoto = null;
  let nameShape;
  const prepareName = () => {
    const tall = portrait();
    const lines = tall ? ["Merry", "Christmas", to] : ["Merry Christmas", to];
    nameShape = { tall, shape: shapes.text(COUNT, lines, tall ? 3.6 : 5.8) };
    return nameShape.shape;
  };
  prepareName();

  function morph(shape, { seconds = 3, swirl = 1, size = 0.03, gain = 1, twinkle = 0.38, aurora = 1, wobble = 0.012, halfW = 2, halfH = 2.2, rotation = null }) {
    ui.photo.classList.remove("shown");
    setShape(shape);
    if (rotation !== null) state.rotB = rotation;
    morphTime = calm ? 1.2 : seconds;
    Object.assign(state, { swirl: calm ? 0.15 : swirl, size, gain, twinkle, wobble, halfW, halfH });
    auroraTarget = aurora;
  }

  /* ---------- Sparks ---------- */

  function burst(origin, { n = 60, speed = 1.6, rgb = [1, 0.75, 0.35], delay = 0, life = 1.4, size = 0.05, gravity = 0.25, ring = false, tail = 1 } = {}) {
    const list = [];
    for (let i = 0; i < n; i++) {
      const y = ring ? rnd(-0.08, 0.08) : rnd(-1, 1);
      const a = rnd(0, Math.PI * 2);
      const s = Math.sqrt(1 - y * y);
      const v = speed * (ring ? 1 : rnd(0.75, 1.05));
      const velocity = [Math.cos(a) * s * v, y * v, Math.sin(a) * s * v];
      const lasts = life * rnd(0.6, 1);
      // Later, dimmer copies on the same path read as a streak
      for (let j = 0; j < tail; j++) {
        const fade = 1 - j / tail;
        list.push([origin, velocity, rgb.map((c) => c * fade), delay + j * 0.035, lasts, size * (0.5 + fade * 0.5), gravity]);
      }
    }
    addSparks(list);
  }

  function firework(x = rnd(-3.4, 3.4), y = rnd(1.4, 3.2), z = rnd(-3.5, -1)) {
    const rgb = FIREWORKS[(Math.random() * FIREWORKS.length) | 0];
    const rise = 0.75;
    const trail = [];
    for (let i = 0; i < 34; i++) {
      const t = i / 34;
      const ease = 1 - (1 - t) ** 2;
      trail.push([[x, shapes.GROUND + (y - shapes.GROUND) * ease, z], [rnd(-0.06, 0.06), -0.2, 0], [1, 0.7, 0.35], t * rise, 0.45, 0.04, 0.1]);
    }
    addSparks(trail);
    burst([x, y, z], { n: small ? 90 : 150, speed: rnd(2.8, 4.4), rgb, delay: rise, life: 2.6, size: 0.075, gravity: 0.2, tail: 6 });
    burst([x, y, z], { n: 60, speed: 1.1, rgb: [1, 0.9, 0.7], delay: rise, life: 1.5 });
    if (Math.random() < 0.4) burst([x, y, z], { n: 90, speed: 4, rgb: [1, 0.85, 0.5], delay: rise, life: 1.6, ring: true });
    later(() => audio.boom(0.28), rise * 1000);
  }

  function flash() {
    ui.flash.classList.remove("go");
    void ui.flash.offsetWidth; // restart the animation
    ui.flash.classList.add("go");
  }

  /* ---------- The story ---------- */

  /** The passphrase comes first: it starts the story and decrypts the photos for later. */
  async function begin() {
    scatter();
    const vault = await fetch("/assets/memories.bin")
      .then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null))
      .catch(() => null);
    if (!vault) return night(); // no photos have been locked
    $("lock-question").textContent = LOCK_QUESTION;
    ui.lock.addEventListener("close", () => photos || ui.lock.showModal()); // Escape is not a way in
    $("lock-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (ui.open.disabled) return;
      ui.open.disabled = true;
      ui.lockHint.textContent = "Đang mở khóa…";
      try {
        const opened = await unlock(vault, ui.passphrase.value);
        photos = opened.map(({ bytes, type, ...info }) => ({ ...info, src: URL.createObjectURL(new Blob([bytes], { type })) }));
      } catch {
        ui.lockHint.textContent = "Chưa đúng rồi, thử nhớ lại xem";
        ui.passphrase.select();
        if (!calm) ui.lock.animate({ translate: ["0", "-10px", "10px", "-6px", "6px", "0"] }, 380);
        return;
      } finally {
        ui.open.disabled = false;
      }
      ui.passphrase.value = "";
      ui.lock.close();
      audio.arpeggio();
      night();
    });
    ui.lock.showModal();
  }

  const scatter = () => morph(shapes.fireflies(COUNT), { seconds: 2.5, aurora: 0.12, size: 0.028, wobble: 0.14, halfW: 1.8, halfH: 2.2 });

  function night() {
    stage = "night";
    charge = 0;
    spin = 0.03;
    nextFirework = Infinity;
    audio.stop("bells");
    ui.hold.hidden = false;
    ui.orbs.replaceChildren();
    scatter();
    say(`${viewer} ơi, đêm nay còn thiếu ánh sáng`, "Nhấn giữ đốm lửa để gom hết ánh sáng lại");
  }

  function lightTree() {
    stage = "tree";
    holding = false;
    audio.charge(0);
    audio.boom(0.9);
    audio.arpeggio();
    audio.play("bells", 0.25);
    flash();
    navigator.vibrate?.([30, 40, 120]);
    ui.hold.hidden = true;
    // Restart from the gathered core so everything erupts out of it
    setShape(shapes.ball(COUNT, state.core));
    state.gather = 0;
    morph(shapes.tree(COUNT), { seconds: 4.2, swirl: 1.5, size: 0.029, halfW: 1.75, halfH: 2.35, rotation: 0 });
    burst(state.core, { n: 500, speed: 6, life: 2.2, size: 0.07 });
    burst(state.core, { n: 240, speed: 8, life: 1.6, rgb: [0.5, 0.8, 1], ring: true });
    spin = 0.2;
    say("Và thế là Giáng sinh sáng lên");
    later(() => {
      if (stage !== "tree") return;
      say("Trên cây có năm điều ước", "Chạm từng quả cầu sáng, vuốt để xoay cây");
      hangWishes();
    }, 4300);
  }

  function hangWishes() {
    let lit = 0;
    const notes = [0, 4, 7, 9, 12];
    ui.orbs.replaceChildren(
      ...WISHES.map((wish, i) => {
        const orb = document.createElement("button");
        orb.type = "button";
        orb.className = "orb";
        orb.style.setProperty("--c", wish.color);
        orb.setAttribute("aria-label", `Điều ước ${i + 1}`);
        orb.point = shapes.garland(wish.h, 1.12);
        orb.addEventListener("click", () => {
          const fresh = !orb.classList.contains("lit");
          if (fresh) {
            orb.classList.add("lit");
            audio.chime(notes[lit]);
            lit++;
          }
          burst(rotated(orb.point), { n: 110, speed: 1.5, life: 1.3 });
          const done = lit === WISHES.length;
          if (done && fresh) {
            audio.arpeggio();
            burst([0, 2.35, 0], { n: 320, speed: 3, life: 2 });
          }
          say(wish.text, done ? "Đủ năm điều ước rồi. Có ai đó vừa nghe thấy." : `${lit} trên ${WISHES.length} điều ước`, done ? [["Nhìn lên trời", santa]] : []);
        });
        return orb;
      }),
    );
  }

  async function santa() {
    stage = "santa";
    audio.play("santa", 1); // inside the click, which iOS requires
    audio.play("bells", 0.12);
    ui.orbs.replaceChildren();
    say("Suỵt… nghe thấy gì không?");
    const shape = await santaShape;
    if (stage !== "santa") return;
    if (!shape) return giftBox();
    spin = 0;
    drag = 0;
    morph(shape, { seconds: 3.6, swirl: 1.2, size: small ? 0.036 : 0.025, gain: 1.45, twinkle: 0.12, aurora: 0.3, wobble: 0.004, halfW: portrait() ? 1.95 : 2.35, halfH: 2.35, rotation: 0 });
    later(() => {
      if (stage !== "santa") return;
      say(`Ho ho ho! ${viewer} năm nay ngoan lắm!`, "Ông già Noel để lại một món quà", [["Nhận quà", giftBox]]);
    }, 3400);
  }

  function giftBox() {
    stage = "gift";
    if (photos) loadPortrait(0);
    taps = 0;
    spin = 0.35;
    audio.chime(7);
    morph(shapes.gift(COUNT), { seconds: 2.6, swirl: 1.1, size: 0.03, halfW: 1.7, halfH: 2, rotation: 0.6 });
    say("Hộp quà đang rung lên kìa", "Gõ vào hộp quà 3 lần", [["Gõ", knock]]);
  }

  function knock() {
    if (stage !== "gift" || state.mix < 0.9) return relabelKnock();
    taps++;
    state.shake = 0.03 * taps;
    navigator.vibrate?.(20 * taps);
    audio.boom(0.25 * taps);
    audio.chime(taps * 4);
    burst([0, 0.6, 0], { n: 70 * taps, speed: 1.4 + taps * 0.6 });
    if (taps < 3) {
      ui.hint.textContent = `Thêm ${3 - taps} lần nữa`;
      relabelKnock();
    } else finale();
  }
  function relabelKnock() {
    if (stage !== "gift") return;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Gõ";
    button.addEventListener("click", knock, { once: true });
    const focused = ui.actions.contains(document.activeElement);
    ui.actions.replaceChildren(button);
    if (focused) button.focus();
  }

  async function finale() {
    stage = "finale";
    flash();
    audio.boom(1);
    audio.arpeggio();
    audio.play("bells", 0.55);
    burst([0, 0, 0], { n: 700, speed: 6.5, life: 2.4, size: 0.07 });
    if (nameShape.tall !== portrait()) prepareName(); // rotated since it was drawn
    say("");
    const tall = nameShape.tall;
    const shape = await nameShape.shape;
    if (stage !== "finale") return;
    spin = 0;
    drag = 0;
    morph(shape, { seconds: 3.4, swirl: 1.7, size: 0.024, aurora: 0.4, wobble: 0.008, halfW: tall ? 1.9 : 3, halfH: 2.1, rotation: 0 });
    nextFirework = state.time + 0.8;
    later(() => {
      if (stage !== "finale") return;
      say("Bầu trời này là của riêng mình", "Chạm lên trời để bắn pháo hoa", [photos ? ["Còn một bất ngờ nữa", () => memory(0)] : ["Đọc thư", readLetter]]);
    }, 3800);
  }

  async function memory(index) {
    stage = `memory-${index}`;
    const here = stage;
    nextFirework = Infinity;
    say("");
    const photo = await loadPortrait(index);
    if (stage !== here) return;
    later(() => loadPortrait(index + 1), 6500); // after the morph, to keep it smooth
    const last = index === photos.length - 1;
    if (!photo) return last ? readLetter() : memory(index + 1);
    spin = 0;
    drag = 0;
    audio.arpeggio();
    morph(photo, { seconds: index ? 3 : 3.8, swirl: 1.4, size: small ? 0.034 : 0.025, gain: photo.cutout ? 0.8 : 1.3, twinkle: 0.12, aurora: 0.3, wobble: 0.004, halfW: photo.halfW, halfH: 2.1, rotation: 0 });
    later(() => {
      if (stage !== here) return;
      shownPhoto = photo;
      ui.photo.src = photo.src;
      ui.photo.classList.toggle("cutout", !!photo.cutout);
      ui.photo.hidden = false;
      void ui.photo.offsetWidth; // so the fade runs from transparent
      ui.photo.classList.add("shown");
      say(photos[index].line, "", [last ? ["Đọc thư", readLetter] : ["Xem tiếp", () => memory(index + 1)]]);
    }, index ? 4300 : 5200);
  }

  function readLetter() {
    if (stage !== "heart") {
      stage = "heart";
      spin = 0.4;
      morph(shapes.heart(COUNT), { seconds: 3, swirl: 1, size: 0.029, halfW: 2.1, halfH: 2.2, rotation: 0 });
    }
    if (nextFirework === Infinity) nextFirework = state.time + 2;
    openLetter();
  }
  ui.letter.addEventListener("close", () => {
    say("Giáng sinh an lành", "Chạm lên trời để bắn pháo hoa", [["Đọc lại thư", readLetter], ["Xem từ đầu", night]]);
  });

  /* ---------- Input ---------- */

  const rotated = ([x, y, z]) => {
    const [c, s] = [Math.cos(state.rotB), Math.sin(state.rotB)];
    return [c * x + s * z, y, c * z - s * x];
  };

  const release = () => (holding = false);
  ui.hold.addEventListener("pointerdown", (e) => {
    holding = true;
    ui.hold.setPointerCapture(e.pointerId);
  });
  for (const type of ["pointerup", "pointercancel", "blur"]) ui.hold.addEventListener(type, release);
  ui.hold.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") holding = true;
  });
  ui.hold.addEventListener("keyup", release);
  addEventListener("contextmenu", (e) => e.preventDefault());

  for (const type of ["pointerdown", "pointerup", "keydown"]) addEventListener(type, audio.unlock, { passive: true });

  const canvas = $("stage");
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointer = { x: e.clientX, moved: 0 };
  });
  let lastTrail = 0;
  addEventListener("pointermove", (e) => {
    parallax.x = (e.clientX / innerWidth) * 2 - 1;
    parallax.y = 1 - (e.clientY / innerHeight) * 2;
    if (pointer) {
      const dx = e.clientX - pointer.x;
      pointer.x = e.clientX;
      pointer.moved += Math.abs(dx);
      if (stage === "tree" || stage === "gift" || stage === "heart") {
        state.rotB += dx * 0.008;
        drag = dx * 0.25;
      }
    }
    // Stardust follows the finger
    if (!calm && state.time - lastTrail > 0.02 && !ui.letter.open) {
      lastTrail = state.time;
      burst(toWorld(e.clientX, e.clientY, 4), { n: 3, speed: 0.16, life: 0.9, size: 0.022, gravity: 0.12 });
    }
  });
  const letGo = () => (pointer = null);
  canvas.addEventListener("pointerup", (e) => {
    const tapped = pointer && pointer.moved < 10;
    letGo();
    if (!tapped) return;
    if (stage === "gift") knock();
    else if (stage === "finale" || stage === "heart") {
      const [x, y, z] = toWorld(e.clientX, e.clientY, state.dist + 1.5);
      firework(x, Math.max(y, -0.6), z);
    } else burst(toWorld(e.clientX, e.clientY, 5), { n: 40, speed: 0.9, size: 0.035 });
  });
  canvas.addEventListener("pointercancel", letGo);

  /* ---------- Frame loop ---------- */

  function step(dt) {
    const due = timers.filter((t) => t.at <= state.time);
    if (due.length) {
      timers = timers.filter((t) => t.at > state.time);
      for (const t of due) t.run();
    }
    state.mix = Math.min(1, state.mix + dt / morphTime);
    drag *= Math.exp(-dt * 2.5);
    if (!pointer) state.rotB += (spin * (calm ? 0.3 : 1) + drag) * dt;
    state.aurora += (auroraTarget - state.aurora) * (1 - Math.exp(-dt * 0.9));
    state.shake *= Math.exp(-dt * 5);
    state.shift = portrait() ? 0.2 : 0.17;
    const follow = 1 - Math.exp(-dt * 2.5);
    state.px += ((calm ? 0 : parallax.x) - state.px) * follow;
    state.py += ((calm ? 0 : parallax.y) - state.py) * follow;

    if (stage === "night") {
      charge = Math.max(0, Math.min(1, charge + (holding ? dt / 2.4 : -dt / 1.2)));
      const box = ui.hold.getBoundingClientRect();
      state.core = toWorld(box.x + box.width / 2, box.y + box.height / 2);
      state.gather = charge;
      state.shake = charge > 0.6 && !calm ? (charge - 0.6) * 0.05 : 0;
      ui.ring.style.strokeDashoffset = 1 - charge;
      audio.charge(charge);
      if (charge >= 1) lightTree();
    }
    if (state.time > nextFirework) {
      firework();
      if (!calm && Math.random() < 0.35) firework();
      const pace = calm ? 3 : stage === "finale" ? 1 : 2;
      nextFirework = state.time + rnd(0.4, 1.1) * pace;
    }
    if (shownPhoto) {
      const { halfW, halfH, centerY } = shownPhoto;
      const [top, bottom] = [centerY + halfH, centerY - halfH];
      const corners = [[-halfW, top], [halfW, top], [halfW, bottom], [-halfW, bottom]].map(([x, y]) => toScreen([x, y, 0]));
      const [width, height] = [800, (800 * halfH) / halfW];
      Object.assign(ui.photo.style, { width: `${width}px`, height: `${height}px`, transform: quadTransform(width, height, corners) });
    }
    for (const orb of ui.orbs.children) {
      const p = rotated(orb.point);
      const s = toScreen(p);
      const front = Math.max(0, Math.min(1, p[2] + 0.75)); // 0 behind the tree, 1 in front
      orb.style.transform = `translate(${s.x}px, ${s.y}px) scale(${0.7 + front * 0.35})`;
      orb.style.opacity = 0.25 + front * 0.75;
      orb.style.zIndex = front > 0.5 ? 1 : 0;
    }
  }

  let last = performance.now();
  let slow = 0;
  let frames = 0;
  function frame(now) {
    const real = (now - last) / 1000;
    last = now;
    const dt = Math.min(real, 0.05);
    step(dt);
    render(dt);
    // Trade resolution for smoothness on weaker devices (long gaps are hidden tabs)
    if (real < 0.25) {
      slow += real;
      if (++frames === 90) {
        if (slow / frames > 0.026) lowerQuality();
        slow = frames = 0;
      }
    }
    requestAnimationFrame(frame);
  }

  begin();
  requestAnimationFrame(frame);
}
