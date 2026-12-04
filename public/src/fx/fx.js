// Efeitos visuais (WAAPI/rAF). Sem dependências. No-op se prefers-reduced-motion.
import { cardColorClass, cardLabel } from '../cardHelpers.js';

const COLORS = { red: '#ff4d4d', yellow: '#eab308', green: '#22c55e', blue: '#3b82f6' };

export function reducedMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function layer() {
  let l = document.querySelector('.fx-layer');
  if (!l) {
    l = document.createElement('div');
    l.className = 'fx-layer';
    document.body.appendChild(l);
  }
  return l;
}

function rectOf(x) {
  return x && typeof x.getBoundingClientRect === 'function' ? x.getBoundingClientRect() : x;
}

function animate(el, keyframes, options) {
  if (!el.animate) return Promise.resolve();
  return el.animate(keyframes, { fill: 'forwards', ...options }).finished.catch(() => {});
}

function tempEl(cls, text) {
  const el = document.createElement('div');
  el.className = cls;
  if (text != null) el.textContent = text;
  layer().appendChild(el);
  return el;
}

// Clone da carta voando de fromRect (DOMRect) até toEl (Element ou DOMRect). cardData null = verso.
export function flyCard(fromRect, toEl, cardData = null, opts = {}) {
  const from = rectOf(fromRect);
  const to = rectOf(toEl);
  if (reducedMotion() || !from || !to) return Promise.resolve();
  const duration = opts.durationMs || 400;
  const el = document.createElement('div');
  el.className = 'card fx-flying-card ' + (cardData ? cardColorClass(cardData) : 'card-back');
  if (cardData) el.textContent = cardLabel(cardData);
  const w = from.width || 68;
  const h = from.height || 100;
  Object.assign(el.style, { left: from.left + 'px', top: from.top + 'px', width: w + 'px', height: h + 'px' });
  layer().appendChild(el);
  const dx = to.left + to.width / 2 - (from.left + w / 2);
  const dy = to.top + to.height / 2 - (from.top + h / 2);
  const sx = to.width && w ? to.width / w : 1;
  const sy = to.height && h ? to.height / h : 1;
  const rot = opts.rotate != null ? opts.rotate : (Math.random() * 30 - 15);
  const arc = opts.arc != null ? opts.arc : -Math.min(80, Math.hypot(dx, dy) * 0.25);
  return animate(el, [
    { transform: 'translate(0,0) rotate(0deg) scale(1)', offset: 0 },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 + arc}px) rotate(${rot / 2}deg) scale(${1 + (sx - 1) / 2 + 0.15})`, offset: 0.55 },
    { transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(${sx}, ${sy})`, offset: 1 }
  ], { duration, easing: 'cubic-bezier(.22,.8,.3,1)' }).then(() => el.remove());
}

// Onda radial na cor (red|yellow|green|blue) a partir do centro de el.
export function pulseColor(el, color) {
  const r = rectOf(el);
  if (reducedMotion() || !r) return Promise.resolve();
  const c = COLORS[String(color || '').toLowerCase()] || '#ffffff';
  const wave = tempEl('fx-wave', null);
  const size = Math.max(r.width, r.height, 60);
  Object.assign(wave.style, {
    left: r.left + r.width / 2 - size / 2 + 'px',
    top: r.top + r.height / 2 - size / 2 + 'px',
    width: size + 'px',
    height: size + 'px'
  });
  wave.style.setProperty('--wave-color', c);
  return animate(wave, [
    { transform: 'scale(0.3)', opacity: 0.85 },
    { transform: 'scale(3.2)', opacity: 0 }
  ], { duration: 700, easing: 'ease-out' }).then(() => wave.remove());
}

function popText(el, text, cls, frames, duration) {
  const r = rectOf(el);
  if (reducedMotion() || !r) return Promise.resolve();
  const t = tempEl(cls, text);
  Object.assign(t.style, { left: r.left + r.width / 2 + 'px', top: r.top + r.height / 2 + 'px' });
  return animate(t, frames, { duration, easing: 'ease-out' }).then(() => t.remove());
}

// Texto grande ("+2", "+4") que salta e some sobre el.
export function burst(el, text) {
  return popText(el, text, 'fx-burst', [
    { transform: 'translate(-50%,-50%) scale(0.4)', opacity: 0 },
    { transform: 'translate(-50%,-80%) scale(1.4)', opacity: 1, offset: 0.35 },
    { transform: 'translate(-50%,-170%) scale(1)', opacity: 0 }
  ], 900);
}

// Carimbo (⊘, ⟲) que bate e some sobre el.
export function stamp(el, symbol) {
  return popText(el, symbol, 'fx-stamp', [
    { transform: 'translate(-50%,-50%) scale(3) rotate(-20deg)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1) rotate(-8deg)', opacity: 1, offset: 0.3 },
    { transform: 'translate(-50%,-50%) scale(1) rotate(-8deg)', opacity: 1, offset: 0.75 },
    { transform: 'translate(-50%,-50%) scale(1.1) rotate(-8deg)', opacity: 0 }
  ], 900);
}

export function shake(el) {
  if (reducedMotion() || !el || !el.classList) return;
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
  setTimeout(() => el.classList.remove('shake'), 500);
}

// Faixa deslizante ("Sua vez!"). opts: { durationMs, color }
export function banner(text, opts = {}) {
  if (reducedMotion()) return Promise.resolve();
  const b = tempEl('fx-banner', text);
  if (opts.color) b.style.setProperty('--banner-color', COLORS[opts.color] || opts.color);
  const d = opts.durationMs || 1400;
  return animate(b, [
    { transform: 'translate(-120%,-50%)', opacity: 0 },
    { transform: 'translate(0,-50%)', opacity: 1, offset: 0.2 },
    { transform: 'translate(0,-50%)', opacity: 1, offset: 0.8 },
    { transform: 'translate(120%,-50%)', opacity: 0 }
  ], { duration: d, easing: 'ease-in-out' }).then(() => b.remove());
}

// Confete em canvas (ou container, onde um canvas é criado e removido). Retorna stop().
export function confetti(target, { durationMs = 4000 } = {}) {
  if (reducedMotion() || !target) return () => {};
  let canvas = target;
  let created = false;
  if (target.tagName !== 'CANVAS') {
    canvas = document.createElement('canvas');
    canvas.className = 'fx-confetti';
    target.appendChild(canvas);
    created = true;
  }
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || window.innerWidth;
  const H = canvas.clientHeight || window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const palette = Object.values(COLORS);
  const parts = Array.from({ length: 140 }, () => ({
    x: Math.random() * W, y: -Math.random() * H * 0.5,
    vx: Math.random() * 4 - 2, vy: Math.random() * 3 + 2,
    w: Math.random() * 8 + 5, h: Math.random() * 5 + 3,
    r: Math.random() * Math.PI, vr: Math.random() * 0.3 - 0.15,
    c: palette[(Math.random() * palette.length) | 0]
  }));
  const start = performance.now();
  let raf = 0;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    ctx.clearRect(0, 0, W, H);
    if (created) canvas.remove();
  }
  function frame(now) {
    if (stopped) return;
    const elapsed = now - start;
    if (elapsed > durationMs) return stop();
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = Math.min(1, (durationMs - elapsed) / 800);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.03; p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return stop;
}
