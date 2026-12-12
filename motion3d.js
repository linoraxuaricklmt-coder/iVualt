// iVualt v3 · Real-Time Liquid Glass Touch Physics & Continuous 3D Motion Engine
// Replaces fake circle ripples with true directional elastic glass press, fluid caustic trail & spring pill glide

const cube = document.getElementById('cube');
const stage = document.getElementById('stage');
const sky = document.getElementById('sky');
const ambientBg = document.getElementById('ambientBg');
const ctx = sky?.getContext('2d');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;

let motion = 'full';
let rafId = null;
let prevNow = performance.now();
let clock = 0;

// 3D Cube physics state
let rotX = -20;
let rotY = 34;
let velX = 0;
let velY = 0;
let drag = null;

// Live fluid pointer/touch kinematics + caustic light ribbon trail
const pointer = {
  x: innerWidth * 0.5,
  y: innerHeight * 0.5,
  tx: innerWidth * 0.5,
  ty: innerHeight * 0.5,
  energy: 0,
  down: false,
};
const trail = [];

// Crystalline floating depth particles
const particles = Array.from({ length: 78 }, () => ({
  x: Math.random(),
  y: Math.random(),
  z: 0.28 + Math.random() * 0.88,
  gold: Math.random() < 0.28,
  phase: Math.random() * Math.PI * 2,
}));

// Build 6 fractured glass faces around the Liquid Chrome 3D core
if (cube) {
  const orientations = [
    'rotateY(0deg)',
    'rotateY(90deg)',
    'rotateY(180deg)',
    'rotateY(270deg)',
    'rotateX(90deg)',
    'rotateX(-90deg)',
  ];
  for (const [i, orient] of orientations.entries()) {
    const face = document.createElement('div');
    face.className = 'face';
    face.style.setProperty('--face', orient);
    face.innerHTML = `<svg viewBox="0 0 300 300" style="transform:rotate(${(i % 4) * 90}deg)"><use href="#fracture"/></svg><i></i>`;
    cube.append(face);
  }
}

// Smooth spring-interpolated 3D Tilt state
let tiltCard = null;
const tiltState = { rx: 0, ry: 0, trx: 0, try: 0, sx: 50, sy: 50 };

function drawSky() {
  if (!sky || !ctx) return;
  const w = sky.width;
  const h = sky.height;
  ctx.clearRect(0, 0, w, h);

  const isLight = root.dataset.theme === 'light';
  const mode = root.dataset.motion;

  if (mode !== 'off') {
    const dx = pointer.tx - pointer.x;
    const dy = pointer.ty - pointer.y;
    pointer.x += dx * 0.14;
    pointer.y += dy * 0.14;
    const speed = Math.hypot(dx, dy);
    if (speed > 0.6 || pointer.down) {
      pointer.energy = Math.min(1, pointer.energy + 0.12);
      trail.push({ x: pointer.x, y: pointer.y, life: 1, r: Math.min(72, 24 + speed * 0.9) });
      if (trail.length > 22) trail.shift();
    } else {
      pointer.energy *= 0.93;
    }

    // Parallax shift on ambient background orbs so refracted glass colors glide with finger!
    if (ambientBg && mode === 'full') {
      const px = ((pointer.x / (w || 1)) - 0.5) * -28;
      const py = ((pointer.y / (h || 1)) - 0.5) * -24;
      ambientBg.style.setProperty('--bg-px', `${px.toFixed(1)}px`);
      ambientBg.style.setProperty('--bg-py', `${py.toFixed(1)}px`);
    }

    // Fluid Caustic Light Ribbon following finger/pointer motion (NOT repetitive blue circles!)
    for (let i = trail.length - 1; i >= 0; i--) {
      const pt = trail[i];
      pt.life -= 0.042;
      if (pt.life <= 0) {
        trail.splice(i, 1);
        continue;
      }
      const alpha = pt.life * (isLight ? 0.14 : 0.16);
      const grad = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, pt.r * (1.2 + (1 - pt.life) * 0.6));
      if (i % 2 === 0) {
        grad.addColorStop(0, `rgba(128, 202, 239, ${alpha})`);
        grad.addColorStop(0.55, `rgba(40, 132, 230, ${alpha * 0.45})`);
      } else {
        grad.addColorStop(0, `rgba(226, 199, 116, ${alpha * 0.9})`);
        grad.addColorStop(0.55, `rgba(201, 113, 33, ${alpha * 0.4})`);
      }
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft refractive caustic halo centered smoothly on live finger/pointer
    if (pointer.energy > 0.03) {
      const radius = Math.min(w, h) * 0.34;
      const halo = ctx.createRadialGradient(pointer.x, pointer.y, 6, pointer.x, pointer.y, radius);
      const a = pointer.energy * (isLight ? 0.18 : 0.2);
      halo.addColorStop(0, `rgba(155, 220, 255, ${a})`);
      halo.addColorStop(0.45, `rgba(226, 199, 116, ${a * 0.45})`);
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // Drifting prismatic crystalline sparkles with Z-depth parallax
  const pxOffset = ((pointer.x / (w || 1)) - 0.5) * 26;
  const pyOffset = ((pointer.y / (h || 1)) - 0.5) * 26;

  for (const p of particles) {
    const px = (p.x * w + Math.sin(clock * 0.00035 + p.phase) * p.z * 14 - pxOffset * p.z + w * 2) % w;
    const py = (p.y * h - ((clock * 0.0042 * p.z) % h) - pyOffset * p.z + h * 2) % h;
    ctx.fillStyle = p.gold ? (isLight ? '#c97121' : '#ffd289') : (isLight ? '#2884e6' : '#8fd4ff');
    ctx.globalAlpha = (isLight ? 0.16 : 0.14) + p.z * (isLight ? 0.24 : 0.4);
    ctx.beginPath();
    ctx.arc(px, py, p.z * 1.4, 0, Math.PI * 2);
    ctx.fill();
    if (p.z > 1.0) {
      ctx.fillRect(px - 6, py - 0.45, 12, 0.9);
      ctx.fillRect(px - 0.45, py - 6, 0.9, 12);
    }
  }
  ctx.globalAlpha = 1;
}

function paintCube() {
  if (!cube) return;
  const lift = Math.sin(clock * 0.0014) * 10;
  const swayY = Math.sin(clock * 0.00055) * 10;
  cube.style.setProperty(
    '--rotation',
    `translateY(${lift.toFixed(2)}px) rotateX(${rotX.toFixed(2)}deg) rotateY(${(rotY + swayY).toFixed(2)}deg)`,
  );
}

function tickTilt() {
  if (!tiltCard) return;
  if (!tiltCard.isConnected || root.dataset.motion === 'off') {
    tiltCard.style.transform = '';
    tiltCard.style.removeProperty('--shine');
    tiltCard = null;
    return;
  }
  tiltState.rx += (tiltState.trx - tiltState.rx) * 0.16;
  tiltState.ry += (tiltState.try - tiltState.ry) * 0.16;

  if (Math.abs(tiltState.rx) < 0.04 && Math.abs(tiltState.ry) < 0.04 && tiltState.trx === 0 && tiltState.try === 0) {
    tiltCard.style.transform = '';
    tiltCard.style.removeProperty('--shine');
    tiltCard = null;
    return;
  }

  tiltCard.style.transform = `perspective(980px) rotateX(${tiltState.rx.toFixed(2)}deg) rotateY(${tiltState.ry.toFixed(2)}deg) translateZ(4px)`;
  tiltCard.style.setProperty(
    '--shine',
    `radial-gradient(240px circle at ${tiltState.sx.toFixed(1)}% ${tiltState.sy.toFixed(1)}%, rgba(255,255,255,0.3), rgba(128,202,239,0.12) 45%, transparent 72%)`,
  );
}

function loop(now) {
  if (document.hidden || root.dataset.motion === 'off') return;
  const elapsed = Math.min(40, Math.max(0, now - prevNow));
  prevNow = now;
  const dt = elapsed * (root.dataset.motion === 'soft' ? 0.42 : 1);
  clock += dt;

  if (stage && !stage.closest('[hidden]') && !stage.classList.contains('shatter')) {
    if (!drag) {
      rotX += velX * dt;
      rotY += velY * dt + (root.dataset.motion === 'full' ? 0.008 * dt : 0);
      velX *= Math.pow(0.94, dt / 16);
      velY *= Math.pow(0.94, dt / 16);
    }
    paintCube();
  }

  tickTilt();
  drawSky();
  rafId = requestAnimationFrame(loop);
}

function restart() {
  cancelAnimationFrame(rafId);
  root.dataset.motion = reduce.matches ? 'off' : motion;
  prevNow = performance.now();
  paintCube();
  drawSky();
  if (!document.hidden && root.dataset.motion !== 'off') {
    rafId = requestAnimationFrame(loop);
  }
}

export function setMotion(mode) {
  motion = ['full', 'soft', 'off'].includes(mode) ? mode : 'full';
  restart();
}

export function getMotion() {
  return motion;
}

reduce.addEventListener('change', restart);
document.addEventListener('visibilitychange', restart);
new MutationObserver(() => drawSky()).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

function resize() {
  if (!sky) return;
  sky.width = innerWidth;
  sky.height = innerHeight;
  drawSky();
}
window.addEventListener('resize', resize);
resize();
restart();

// 360° Touch & Pointer Cube Drag with Inertia
if (stage) {
  stage.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {}
    drag = { x: e.clientX, y: e.clientY, at: e.timeStamp };
    velX = velY = 0;
  };
  stage.onpointermove = (e) => {
    if (!drag || !e.isPrimary) return;
    const dx = (drag.y - e.clientY) * 0.55;
    const dy = (e.clientX - drag.x) * 0.55;
    rotX += dx;
    rotY += dy;
    const dt = Math.max(e.timeStamp - drag.at, 12);
    velX = dx / dt;
    velY = dy / dt;
    drag = { x: e.clientX, y: e.clientY, at: e.timeStamp };
    paintCube();
  };
  const endDrag = () => {
    drag = null;
  };
  stage.onpointerup = endDrag;
  stage.onpointercancel = endDrag;
  stage.onlostpointercapture = endDrag;
}

export function feedback(count, state = '') {
  if (!stage) return;
  stage.style.setProperty('--power', count / 6);
  stage.classList.toggle('shatter', state === 'open');
  if (root.dataset.motion === 'off') return;
  if (state === 'error') {
    stage.animate(
      [0, 1, -1, 1, -1, 0].map((n) => ({
        transform: `translateX(${n * 15}px) rotateZ(${n * 4}deg)`,
        filter: n ? 'drop-shadow(0 0 28px rgba(255, 80, 95, 0.9))' : 'none',
      })),
      { duration: 420, easing: 'ease-out' },
    );
  } else if (count) {
    velY = 0.085;
    velX = (count % 2 ? 1 : -1) * 0.025;
  }
}

// ==========================================================================
// Real-Time Fluid Touch Interaction (Directional Elastic Glass Press + Specular Lens)
// Works seamlessly on iPadOS Touch AND Trackpad/Mouse without blue circle ripples!
// ==========================================================================
let activeSurface = null;
let surfaceFadeTimer = null;
let pressedBtn = null;

function applyPoint(clientX, clientY, targetEl) {
  pointer.tx = clientX;
  pointer.ty = clientY;
  if (root.dataset.motion === 'off') return;

  // 1. Live Optical Specular Field on .liquid-surface
  const surf = targetEl?.closest?.('.liquid-surface');
  if (activeSurface && activeSurface !== surf) {
    activeSurface.style.setProperty('--hover-glow', '0');
  }
  if (surf) {
    clearTimeout(surfaceFadeTimer);
    const r = surf.getBoundingClientRect();
    surf.style.setProperty('--mx', `${(clientX - r.left).toFixed(1)}px`);
    surf.style.setProperty('--my', `${(clientY - r.top).toFixed(1)}px`);
    surf.style.setProperty('--hover-glow', '1');
    activeSurface = surf;
  }

  // 2. Smooth 3D Tilt on .tilt cards (Hero, Bank Card, Hologram ID, 2FA, KPI)
  const card = targetEl?.closest?.('.tilt');
  if (card) {
    if (tiltCard && tiltCard !== card) {
      tiltCard.style.transform = '';
      tiltCard.style.removeProperty('--shine');
    }
    tiltCard = card;
    const r = card.getBoundingClientRect();
    if (r.width && r.height) {
      const u = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      const v = Math.max(0, Math.min(1, (clientY - r.top) / r.height));
      const maxAngle = root.dataset.motion === 'soft' ? 4 : 11;
      tiltState.trx = (0.5 - v) * maxAngle;
      tiltState.try = (u - 0.5) * maxAngle;
      tiltState.sx = u * 100;
      tiltState.sy = v * 100;
    }
  } else if (tiltCard) {
    tiltState.trx = 0;
    tiltState.try = 0;
  }

  // 3. Live Directional Elastic Press on currently pressed button
  if (pressedBtn && pressedBtn.isConnected) {
    const r = pressedBtn.getBoundingClientRect();
    if (r.width && r.height) {
      const nx = Math.max(-1, Math.min(1, ((clientX - r.left) / r.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((clientY - r.top) / r.height - 0.5) * 2));
      const limit = root.dataset.motion === 'soft' ? 3.5 : 8;
      pressedBtn.style.setProperty('--press-rx', `${(-ny * limit).toFixed(2)}deg`);
      pressedBtn.style.setProperty('--press-ry', `${(nx * limit).toFixed(2)}deg`);
    }
  }
}

function releasePress() {
  pointer.down = false;
  if (pressedBtn) {
    pressedBtn.classList.remove('glass-pressed');
    pressedBtn.style.removeProperty('--press-rx');
    pressedBtn.style.removeProperty('--press-ry');
    pressedBtn = null;
  }
  tiltState.trx = 0;
  tiltState.try = 0;
  if (activeSurface) {
    const prevSurf = activeSurface;
    clearTimeout(surfaceFadeTimer);
    surfaceFadeTimer = setTimeout(() => {
      prevSurf.style.setProperty('--hover-glow', '0');
    }, 420);
  }
}

document.addEventListener(
  'pointerdown',
  (e) => {
    pointer.down = true;
    const btn = e.target.closest?.('button');
    if (btn && !btn.disabled && root.dataset.motion !== 'off') {
      pressedBtn = btn;
      btn.classList.add('glass-pressed');
    }
    applyPoint(e.clientX, e.clientY, e.target);
  },
  { passive: true },
);

document.addEventListener(
  'pointermove',
  (e) => {
    applyPoint(e.clientX, e.clientY, e.target);
  },
  { passive: true },
);

// rAF-throttled touchmove listener so iPadOS scroll stays 60fps without forced layout
let touchQueued = false;
let lastTouch = null;

document.addEventListener(
  'touchmove',
  (e) => {
    const t = e.touches[0];
    if (!t) return;
    lastTouch = { x: t.clientX, y: t.clientY, target: e.target };
    if (touchQueued) return;
    touchQueued = true;
    requestAnimationFrame(() => {
      touchQueued = false;
      if (!lastTouch) return;
      const { x, y, target } = lastTouch;
      applyPoint(x, y, target);
    });
  },
  { passive: true },
);

document.addEventListener('pointerup', releasePress, { passive: true });
document.addEventListener('pointercancel', releasePress, { passive: true });
document.addEventListener('touchend', releasePress, { passive: true });
document.addEventListener('touchcancel', releasePress, { passive: true });

// ==========================================================================
// True Continuous Sliding Liquid Glass Nav Pill (persists previous position across re-renders!)
// ==========================================================================
let lastPill = null;

export function syncNavPill() {
  const nav = document.querySelector('#side .side-nav');
  if (!nav) return;
  let pill = nav.querySelector('.nav-pill-bg');
  if (!pill) {
    pill = document.createElement('div');
    pill.className = 'nav-pill-bg';
    nav.prepend(pill);
  }
  const active = nav.querySelector('button.active');
  if (!active) {
    pill.style.opacity = '0';
    return;
  }
  const nextTop = active.offsetTop;
  const nextHeight = active.offsetHeight;

  if (lastPill && root.dataset.motion !== 'off' && (lastPill.top !== nextTop || lastPill.height !== nextHeight)) {
    pill.style.transition = 'none';
    pill.style.opacity = '1';
    pill.style.height = `${lastPill.height}px`;
    pill.style.transform = `translateY(${lastPill.top}px)`;
    void pill.offsetHeight; // force reflow so transition glides from previous tab!
    pill.style.transition = '';
  }

  pill.style.opacity = '1';
  pill.style.height = `${nextHeight}px`;
  pill.style.transform = `translateY(${nextTop}px)`;
  lastPill = { top: nextTop, height: nextHeight };
}
