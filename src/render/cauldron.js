/**
 * Animated pixel-art Alchemy Cauldron (header widget) for Pixel Alchemist.
 * Draws on a tiny logical canvas that CSS upscales with image-rendering: pixelated.
 */

import { GEM_PALETTES } from './pixelSprites.js';

const W = 60;
const H = 30;
const CX = 30;
const RIM_Y = 13;
const FRAME_MS = 70; // ~14 fps: intentionally chunky, and cheap
const DEFAULT_COLOR = 'P';

// Half-width of the iron belly for each row below the rim
const BELLY = [14, 15, 16, 16, 16, 16, 15, 14, 13, 11, 8];
const IRON = { outline: '#0b0814', dark: '#231d38', mid: '#3a3158', light: '#5c5089', shine: '#8f82c4' };
// Alchemical "fire" triangle, cut into the belly
const RUNE = ['...##...', '..#..#..', '..#..#..', '.#....#.', '.######.'];
const FLAME = ['#c2410c', '#f97316', '#fbbf24', '#fef3c7'];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rampFor(color) {
  const pal = GEM_PALETTES[color] || GEM_PALETTES[DEFAULT_COLOR];
  return [1, 2, 3, 4, 5].map(i => hexToRgb(pal[i]));
}

const css = rgb => `rgb(${rgb.map(Math.round).join(',')})`;
const rand = (min, max) => min + Math.random() * (max - min);

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {{ pour(color: string): void, splash(): void, reset(): void }}
 */
export function createCauldron(canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let ramp = rampFor(DEFAULT_COLOR);
  let target = ramp;
  let motes = [];
  let tick = 0;
  let agitation = 0; // 0..1, raised by pours and splashes, decays over time
  let lastFrame = 0;

  const px = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };

  function spawnBubble() {
    motes.push({ kind: 'bubble', x: CX + rand(-10, 10), y: RIM_Y - 1, vx: 0, vy: -rand(0.15, 0.4), life: rand(10, 22), size: Math.random() < 0.35 ? 3 : 2 });
  }
  function spawnSparkle() {
    motes.push({ kind: 'sparkle', x: CX + rand(-20, 20), y: RIM_Y - rand(0, 4), vx: rand(-0.12, 0.12), vy: -rand(0.18, 0.42), life: rand(24, 44), phase: rand(0, 6), gold: Math.random() < 0.3 });
  }
  function spawnDroplet() {
    motes.push({ kind: 'droplet', x: CX + rand(-7, 7), y: RIM_Y - 1, vx: rand(-1.3, 1.3), vy: -rand(1.2, 2.3), life: 26 });
  }

  function update() {
    tick++;
    agitation *= 0.93;
    ramp = ramp.map((rgb, i) => rgb.map((v, k) => v + (target[i][k] - v) * 0.22));

    if (Math.random() < 0.2 + agitation * 0.6) spawnBubble();
    if (Math.random() < 0.16 + agitation * 0.5) spawnSparkle();

    for (const m of motes) {
      m.life--;
      m.x += m.vx;
      m.y += m.vy;
      if (m.kind === 'droplet') m.vy += 0.26;
      if (m.kind === 'sparkle') m.x += Math.sin(tick * 0.25 + m.phase) * 0.22;
    }
    motes = motes.filter(m => m.life > 0 && m.y > -2 && !(m.kind === 'droplet' && m.y > RIM_Y));
  }

  function drawFire() {
    for (let i = 0; i < 9; i++) {
      const x = CX - 9 + i * 2 + (i > 4 ? 1 : 0);
      const flicker = Math.sin(tick * 0.9 + i * 2.1) + Math.sin(tick * 0.47 + i);
      const height = Math.max(2, Math.round(4 + flicker + (i % 2)));
      for (let y = 0; y < height; y++) {
        const heat = Math.min(3, Math.floor(((height - y) / height) * 3.4));
        px(x, H - 1 - y, 2, 1, FLAME[heat]);
      }
    }
    px(CX - 12, H - 1, 25, 1, '#4a2511');
  }

  function drawBelly() {
    BELLY.forEach((half, row) => {
      const y = RIM_Y + 2 + row;
      px(CX - half - 1, y, half * 2 + 2, 1, IRON.outline);
      px(CX - half, y, half * 2, 1, IRON.dark);
      px(CX - half + 1, y, Math.round(half * 1.1), 1, IRON.mid);
      if (row > 0 && row < 7) px(CX - half + 2, y, 3, 1, IRON.light);
      if (row > 1 && row < 5) px(CX - half + 3, y, 1, 1, IRON.shine);
      // Fire glow licking the underside
      if (row > 8) px(CX - half + 2, y, half * 2 - 4, 1, tick % 4 < 2 ? '#6b2a12' : '#54210f');
    });
    // Ring handles + feet
    for (const side of [-1, 1]) {
      const hx = side < 0 ? CX - 20 : CX + 17;
      px(hx, RIM_Y + 4, 3, 5, IRON.outline);
      px(hx + 1, RIM_Y + 5, 1, 3, IRON.light);
      px(side < 0 ? CX - 13 : CX + 10, H - 6, 3, 6, IRON.outline);
      px(side < 0 ? CX - 12 : CX + 11, H - 6, 1, 5, IRON.mid);
    }
    // Rune that glows with the brew
    const glow = tick % 14 < 7 ? ramp[3] : ramp[2];
    RUNE.forEach((row, y) => [...row].forEach((on, x) => {
      if (on === '#') px(CX - 4 + x, RIM_Y + 4 + y, 1, 1, css(glow));
    }));
  }

  function drawPotion() {
    // Rim (back), then the bulging liquid surface, then the rim (front)
    px(CX - 17, RIM_Y - 1, 34, 4, IRON.outline);
    px(CX - 16, RIM_Y, 32, 2, IRON.light);
    px(CX - 14, RIM_Y - 1, 28, 2, css(ramp[1]));
    for (let x = -13; x < 13; x++) {
      const swell = Math.sin(tick * 0.35 + x * 0.55) * (0.6 + agitation * 1.6);
      const top = RIM_Y - 2 - Math.max(0, Math.round(swell));
      px(CX + x, top, 1, RIM_Y - top, css(ramp[2]));
      px(CX + x, top, 1, 1, css(ramp[3]));
    }
    const glint = Math.round(Math.sin(tick * 0.12) * 7);
    px(CX + glint - 2, RIM_Y - 1, 4, 1, css(ramp[4]));
    px(CX - 16, RIM_Y + 1, 32, 1, IRON.mid);
    px(CX - 15, RIM_Y + 1, 6, 1, IRON.shine);
    // Overflow drip
    px(CX + 7, RIM_Y, 2, 4 + (tick % 40 < 20 ? 1 : 0), css(ramp[2]));
    px(CX + 7, RIM_Y, 1, 3, css(ramp[3]));
  }

  function drawMotes() {
    for (const m of motes) {
      if (m.kind === 'bubble') {
        if (m.life < 2) {
          px(m.x - 1, m.y, 1, 1, css(ramp[4]));
          px(m.x + m.size, m.y, 1, 1, css(ramp[4]));
        } else {
          px(m.x, m.y, m.size, m.size, css(ramp[3]));
          px(m.x, m.y, 1, 1, css(ramp[4]));
        }
      } else if (m.kind === 'sparkle') {
        const color = m.gold ? '#fef08a' : css(ramp[m.life % 6 < 3 ? 4 : 3]);
        px(m.x, m.y, 1, 1, color);
        if (m.life % 12 < 3) {
          px(m.x - 1, m.y, 3, 1, color);
          px(m.x, m.y - 1, 1, 3, color);
        }
      } else {
        px(m.x, m.y, 2, 2, css(ramp[3]));
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawFire();
    drawBelly();
    drawPotion();
    drawMotes();
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (motion.matches || now - lastFrame < FRAME_MS) return;
    lastFrame = now;
    update();
    draw();
  }

  function setTarget(color) {
    target = rampFor(color);
    if (motion.matches) {
      ramp = target;
      motes = [];
      draw();
    }
  }

  draw();
  requestAnimationFrame(loop);

  return {
    /** Tint the brew with an ingredient and make it react. */
    pour(color) {
      setTarget(color);
      canvas.dataset.brew = color;
      agitation = 1;
      for (let i = 0; i < 6; i++) spawnDroplet();
    },
    /** Big reaction in the current color (a recipe was crafted). */
    splash() {
      agitation = 1;
      for (let i = 0; i < 14; i++) spawnDroplet();
      for (let i = 0; i < 6; i++) spawnSparkle();
    },
    reset() {
      setTarget(DEFAULT_COLOR);
      canvas.dataset.brew = DEFAULT_COLOR;
    }
  };
}
