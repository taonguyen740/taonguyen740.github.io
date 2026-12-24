// Every shape is { pos, col }: xyz and rgb for each of the N light particles.
export const GROUND = -1.9;
const TAU = Math.PI * 2;
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = (list) => list[(Math.random() * list.length) | 0];

function build(n, fn) {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [x, y, z, r, g, b, k = 1] = fn(i, i / n);
    pos.set([x, y, z], i * 3);
    col.set([r * k, g * k, b * k], i * 3);
  }
  return { pos, col };
}

function onSphere(r) {
  const y = rnd(-1, 1);
  const a = rnd(TAU);
  const s = Math.sqrt(1 - y * y);
  return [Math.cos(a) * s * r, y * r, Math.sin(a) * s * r];
}

export const fireflies = (n) =>
  build(n, () => {
    const a = rnd(TAU);
    const r = 0.8 + Math.pow(Math.random(), 0.6) * 7;
    const warm = Math.random();
    return [Math.cos(a) * r, rnd(GROUND, 4), Math.sin(a) * r - 1, 1, 0.55 + warm * 0.3, 0.2 + warm * 0.35, rnd(0.1, 0.5)];
  });

export const ball = (n, [cx, cy, cz]) =>
  build(n, () => {
    const [x, y, z] = onSphere(0.25 * Math.cbrt(Math.random()));
    return [cx + x, cy + y, cz + z, 1, 0.75, 0.4, 0.5];
  });

const TOP = 2.1;
const BASE = -1.45;
const TURNS = 5.5;
const treeRadius = (h) => 1.55 * Math.pow(1 - h, 0.9) + 0.03; // h: 0 base .. 1 top

/** Point on the garland spiral, used for the lights and for the wish orbs. */
export function garland(h, out = 1.03) {
  const a = h * TURNS * TAU;
  const r = treeRadius(h) * out;
  return [Math.cos(a) * r, BASE + h * (TOP - BASE), Math.sin(a) * r];
}

export function tree(n) {
  const baubles = Array.from({ length: 46 }, () => {
    const h = 1 - Math.sqrt(rnd(0.03, 1));
    const a = rnd(TAU);
    const r = treeRadius(h) * 1.02;
    return {
      c: [Math.cos(a) * r, BASE + h * (TOP - BASE), Math.sin(a) * r],
      rgb: pick([[1, 0.1, 0.12], [1, 0.62, 0.15], [0.2, 0.5, 1], [1, 0.25, 0.55], [0.85, 0.9, 1]]),
      size: rnd(0.05, 0.095),
    };
  });
  return build(n, (_, t) => {
    if (t < 0.56) {
      // Tiered branches: the outline sags and tucks in once per tier
      const h = 1 - Math.sqrt(Math.random());
      const tier = (h * 8) % 1;
      const a = rnd(TAU);
      const r = treeRadius(h) * (1.08 - tier * 0.4) * Math.pow(Math.random(), 0.28) * (1 + 0.07 * Math.sin(a * 11 + h * 30));
      const k = rnd(0.12, 0.5);
      return [Math.cos(a) * r, BASE + h * (TOP - BASE) - r * 0.1, Math.sin(a) * r, 0.08, rnd(0.55, 1), rnd(0.25, 0.5), k];
    }
    if (t < 0.7) {
      const [x, y, z] = garland(Math.random());
      return [x + rnd(-0.025, 0.025), y + rnd(-0.025, 0.025), z + rnd(-0.025, 0.025), 1, 0.7, 0.28, rnd(0.4, 1.1)];
    }
    if (t < 0.82) {
      const b = pick(baubles);
      const [x, y, z] = onSphere(b.size);
      return [b.c[0] + x, b.c[1] + y, b.c[2] + z, ...b.rgb, 0.55 + (y / b.size) * 0.3];
    }
    if (t < 0.86) {
      // Five-pointed star
      const a = rnd(TAU);
      const seg = Math.abs((((a / TAU) * 5) % 1) - 0.5) * 2;
      const r = 0.3 * (0.42 + 0.58 * Math.pow(seg, 1.3)) * Math.sqrt(Math.random());
      return [Math.sin(a + Math.PI / 5) * r, TOP + 0.24 + Math.cos(a + Math.PI / 5) * r, rnd(-0.05, 0.05), 1, 0.82, 0.42, 0.75];
    }
    if (t < 0.88) {
      const a = rnd(TAU);
      return [Math.cos(a) * 0.14, rnd(GROUND, BASE), Math.sin(a) * 0.14, 0.55, 0.28, 0.12, 0.5];
    }
    // Stardust swirling over the ice around the trunk
    const r = 0.4 + Math.pow(Math.random(), 1.4) * 3.6;
    const a = r * 1.7 + ((Math.random() * 3) | 0) * (TAU / 3) + rnd(-0.35, 0.35);
    return [Math.cos(a) * r, GROUND + 0.03 + rnd(0.09), Math.sin(a) * r, 0.55, 0.78, 1, rnd(0.15, 0.6)];
  });
}

export function gift(n) {
  const S = 0.95;
  const Y = -0.35;
  const loop = (side) => {
    const a = rnd(TAU);
    // A teardrop loop leaning outwards from the knot
    const reach = 0.42 * (1 - Math.cos(a));
    return [side * reach, Y + S + 0.06 + reach * 0.42 + Math.sin(a) * 0.24, rnd(-0.14, 0.14)];
  };
  return build(n, (_, t) => {
    if (t < 0.07) return [...loop(t < 0.035 ? -1 : 1), 1, 0.62, 0.2, rnd(0.15, 0.45)];
    if (t > 0.9) {
      const r = rnd(1.3, 3.4);
      const a = rnd(TAU);
      return [Math.cos(a) * r, GROUND + rnd(0.1), Math.sin(a) * r, 1, 0.7, 0.35, rnd(0.1, 0.4)];
    }
    const axis = (Math.random() * 3) | 0;
    const p = [rnd(-S, S), rnd(-S, S), rnd(-S, S)];
    if (Math.random() < 0.2) p[(axis + 1) % 3] = pick([-S, S]); // brighter edges
    p[axis] = pick([-S, S]);
    const lid = p[1] > S * 0.55 ? 1.07 : 1;
    const [u, v] = axis === 1 ? [p[0], p[2]] : [axis === 0 ? p[2] : p[0], 9];
    const ribbon = Math.abs(u) < 0.17 || Math.abs(v) < 0.17;
    const rgb = ribbon ? [1, 0.72, 0.28, rnd(0.45, 0.8)] : [0.95, 0.06, 0.1, rnd(0.2, lid > 1 ? 0.7 : 0.48)];
    return [p[0] * lid, Y + p[1], p[2] * lid, ...rgb];
  });
}

export const heart = (n) =>
  build(n, () => {
    const t = rnd(TAU);
    const s = Math.pow(Math.random(), 0.3);
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const z = rnd(-1, 1) * Math.sqrt(1 - s * s * 0.98) * 0.85;
    return [x * s * 0.115, 0.35 + y * s * 0.115, z, 1, rnd(0.08, 0.35), rnd(0.18, 0.4), rnd(0.18, 0.6)];
  });

function shuffled(n) {
  const a = new Uint32Array(n).map((_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function canvas2d(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: true });
}

/** Rebuild a painting out of light, brighter areas floating nearer. */
export async function picture(n, src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const S = Math.ceil(Math.sqrt(n * 1.9));
  const g = canvas2d(S, S);
  g.drawImage(img, 0, 0, S, S);
  const px = g.getImageData(0, 0, S, S).data;
  const chosen = [];
  for (const i of shuffled(S * S)) {
    const [r, gr, b] = [px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255];
    const x = ((i % S) / S) * 2 - 1;
    const y = 1 - (Math.floor(i / S) / S) * 2;
    const edge = Math.min(1, (1 - Math.max(Math.abs(x), Math.abs(y))) * 5); // melt the square border away
    const warm = Math.max(0, r - b);
    if (Math.random() < edge * (Math.max(r, gr, b) * 0.7 + warm * 1.8)) chosen.push([x, y, r, gr, b, warm]);
    if (chosen.length === n) break;
  }
  return build(n, (i) => {
    const [x, y, r, gr, b, warm] = chosen[i % chosen.length];
    return [x * 2.35, 0.55 + y * 2.35, warm * 0.55 + rnd(0.04), r ** 1.8, gr ** 1.8, b ** 1.8, 1];
  });
}

/** A photo as an oval of light. Also returns its world-space box and source, to lay the real one on top. */
export async function portrait(n, { src, cutout = false }) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const aspect = img.naturalWidth / img.naturalHeight;
  const halfH = Math.min(1.95, 2.5 / aspect);
  const halfW = halfH * aspect;
  const H = Math.ceil(Math.sqrt((n * 2.2) / aspect));
  const W = Math.ceil(H * aspect);
  const g = canvas2d(W, H);
  g.drawImage(img, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const chosen = [];
  for (const i of shuffled(W * H)) {
    const x = (((i % W) + 0.5) / W) * 2 - 1;
    const y = 1 - ((Math.floor(i / W) + 0.5) / H) * 2;
    const edge = cutout ? px[i * 4 + 3] / 255 : Math.min(1, (1 - Math.hypot(x, y)) / 0.28);
    const rgb = [px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255];
    const light = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
    if (Math.random() < edge * (0.3 + light)) chosen.push([x, y, light, ...rgb]);
    if (chosen.length === n) break;
  }
  const centerY = 0.6;
  const shape = build(n, (i) => {
    const [x, y, light, r, gr, b] = chosen[i % chosen.length];
    return [x * halfW, centerY + y * halfH, light * 0.02, r ** 1.8, gr ** 1.8, b ** 1.8];
  });
  return { ...shape, src, cutout, halfW, halfH, centerY };
}

/** Lines of text; the last one is the recipient and gets its own colour. */
export async function text(n, lines, width) {
  const font = (px) => `700 ${px}px Charm, "Segoe Script", cursive`;
  await Promise.race([
    document.fonts.load(font(100), lines.join("")).catch(() => {}),
    new Promise((done) => setTimeout(done, 2500)),
  ]);
  const W = 1100;
  const g = canvas2d(W, 10);
  const sizes = lines.map((line, i) => {
    g.font = font(100);
    const cap = i === lines.length - 1 ? 190 : 300;
    return Math.min(cap, (W * 0.96 * 100) / g.measureText(line).width);
  });
  const H = Math.ceil(sizes.reduce((sum, s) => sum + s * 1.3, 0));
  g.canvas.height = H;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#fff";
  let y = 0;
  let split = 0;
  sizes.forEach((s, i) => {
    if (i === lines.length - 1) split = y;
    g.font = font(s);
    g.fillText(lines[i], W / 2, y + s * 0.65);
    y += s * 1.3;
  });
  const px = g.getImageData(0, 0, W, H).data;
  const ink = [];
  for (let i = 0; i < W * H; i++) if (px[i * 4 + 3] > 130) ink.push(i);
  const scale = width / W;
  return build(n, (_, t) => {
    if (t > 0.93 || !ink.length) {
      const [a, b, c] = onSphere(rnd(1.5, 4.5));
      return [a, b * 0.6 + 0.6, c, 1, 0.75, 0.45, rnd(0.1, 0.4)];
    }
    const i = pick(ink);
    const cx = (i % W) + Math.random();
    const cy = Math.floor(i / W) + Math.random();
    const rgb = cy > split ? [1, 0.2, 0.3, rnd(0.35, 0.8)] : [1, 0.62 + rnd(0.2), 0.25 + rnd(0.3), rnd(0.3, 0.75)];
    return [(cx - W / 2) * scale, 0.65 + (H / 2 - cy) * scale, rnd(-0.07, 0.07), ...rgb];
  });
}
