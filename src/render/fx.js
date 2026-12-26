/**
 * Pixel FX overlay: flying ingredient tokens + particle bursts.
 * One fixed, click-through canvas that only runs while something is moving.
 *
 * Landing callbacks are driven by timers, not by animation frames, so game
 * logic never stalls if the browser throttles or pauses rendering.
 */

const PIXEL = 3; // particles snap to a 3px grid to keep the retro look
const FLIGHT_MS = 520;
const MAX_PARTICLES = 700;

const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
const rand = (min, max) => min + Math.random() * (max - min);

export function centerOf(rect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export function createFx() {
  const canvas = document.createElement('canvas');
  canvas.className = 'fx-layer';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const images = new Map();
  let flights = [];
  let particles = [];
  let running = false;
  let lastTime = 0;

  function imageFor(src) {
    if (!images.has(src)) {
      const img = new Image();
      img.src = src;
      images.set(src, img);
    }
    return images.get(src);
  }

  function fitCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(window.innerWidth * dpr);
    const h = Math.round(window.innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function wake() {
    if (running) return;
    running = true;
    lastTime = performance.now();
    canvas.style.display = 'block';
    requestAnimationFrame(frame);
  }

  function addParticle(p) {
    if (particles.length < MAX_PARTICLES) particles.push(p);
  }

  function drawFlight(f, now) {
    const t = (now - f.start) / f.duration;
    if (t < 0) return;
    const e = easeInOut(Math.min(1, t));
    // Quadratic arc between the endpoints
    const inv = 1 - e;
    const x = inv * inv * f.from.x + 2 * inv * e * f.mid.x + e * e * f.to.x;
    const y = inv * inv * f.from.y + 2 * inv * e * f.mid.y + e * e * f.to.y;
    const size = f.size * (1 + Math.sin(e * Math.PI) * 0.45);
    if (f.image.complete) ctx.drawImage(f.image, x - size / 2, y - size / 2, size, size);
    if (Math.random() < 0.6) {
      addParticle({ x, y, vx: rand(-18, 18), vy: rand(-10, 30), gravity: 40, life: 0.36, age: 0, size: PIXEL, color: f.trail });
    }
  }

  function drawParticle(p, dt) {
    p.age += dt;
    p.vy += p.gravity * dt;
    p.vx *= 1 - 1.6 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const left = 1 - p.age / p.life;
    if (left <= 0) return;
    // Shrink in whole-pixel steps instead of fading smoothly
    const size = Math.max(PIXEL, Math.ceil((p.size * Math.min(1, left * 1.6)) / PIXEL) * PIXEL);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x / PIXEL) * PIXEL, Math.round(p.y / PIXEL) * PIXEL, size, size);
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    fitCanvas();
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    for (const p of particles) drawParticle(p, dt);
    for (const f of flights) drawFlight(f, now);
    particles = particles.filter(p => p.age < p.life);
    flights = flights.filter(f => now < f.start + f.duration);

    if (particles.length || flights.length) {
      requestAnimationFrame(frame);
    } else {
      running = false;
      canvas.style.display = 'none';
    }
  }

  const animated = () => !motion.matches && !document.hidden;

  return {
    /** Milliseconds until the last queued flight lands (0 when idle). */
    remaining() {
      const now = performance.now();
      return flights.reduce((max, f) => Math.max(max, f.start + f.duration - now), 0);
    },

    /** Decode sprites up front so the first flight is never invisible. */
    preload(sources) {
      sources.forEach(imageFor);
    },

    /**
     * Fly a sprite along an arc. `onLand` always fires exactly once unless
     * the flight is dropped by clear().
     */
    fly({ sprite, from, to, size = 26, delay = 0, trail = '#fef08a', onLand = () => {} }) {
      if (!animated()) {
        onLand();
        return;
      }
      const distance = Math.hypot(to.x - from.x, to.y - from.y);
      const flight = {
        image: imageFor(sprite),
        from,
        to,
        mid: { x: (from.x + to.x) / 2 + rand(-24, 24), y: Math.min(from.y, to.y) - Math.min(90, 24 + distance * 0.18) },
        size,
        trail,
        start: performance.now() + delay,
        duration: FLIGHT_MS
      };
      flight.timer = setTimeout(onLand, delay + FLIGHT_MS);
      flights.push(flight);
      wake();
    },

    /** Radial burst of square pixels. */
    burst({ x, y, colors, count = 40, speed = 260, gravity = 420, life = 0.9 }) {
      if (!animated()) return;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + rand(-0.2, 0.2);
        const v = speed * rand(0.35, 1);
        addParticle({
          x,
          y,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v - speed * 0.35,
          gravity,
          life: life * rand(0.6, 1.15),
          age: 0,
          size: PIXEL * (Math.random() < 0.3 ? 3 : 2),
          color: colors[i % colors.length]
        });
      }
      wake();
    },

    /** Drop everything in progress, including pending onLand callbacks. */
    clear() {
      flights.forEach(f => clearTimeout(f.timer));
      flights = [];
      particles = [];
    }
  };
}
