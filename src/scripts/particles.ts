/**
 * Hero particle constellation: a limited number of slowly drifting points with faint links.
 * Paused when off-screen, when the tab is hidden, with Motion Off or Reading Mode. DPR capped at 2.
 */
interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  c: string;
  r: number;
}

export function startParticles(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const root = document.documentElement;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let particles: P[] = [];
  let visible = true;
  let raf = 0;
  const palette = () => {
    const cs = getComputedStyle(root);
    const v = (n: string) => cs.getPropertyValue(n).trim();
    return { base: v('--text-3'), human: v('--human'), ai: v('--ai'), reality: v('--reality'), line: v('--axis') };
  };
  let colors = palette();
  // Deterministic layout so the static frame is identical across loads.
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = rect.width;
    h = rect.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(72, Math.max(24, (w * h) / 16000)));
    seed = 7;
    particles = Array.from({ length: count }, (_, i) => ({
      x: rand() * w,
      y: rand() * h,
      vx: (rand() - 0.5) * 0.12,
      vy: (rand() - 0.5) * 0.12,
      r: rand() < 0.12 ? 1.8 : 1.1,
      c: i % 11 === 0 ? 'human' : i % 11 === 4 ? 'ai' : i % 11 === 8 ? 'reality' : 'base',
    }));
    draw();
  }

  function draw() {
    ctx!.clearRect(0, 0, w, h);
    const maxD = 120;
    ctx!.lineWidth = 0.6;
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i]!;
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j]!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < maxD * maxD) {
          ctx!.globalAlpha = 0.22 * (1 - Math.sqrt(d2) / maxD);
          ctx!.strokeStyle = colors.line;
          ctx!.beginPath();
          ctx!.moveTo(a.x, a.y);
          ctx!.lineTo(b.x, b.y);
          ctx!.stroke();
        }
      }
    }
    for (const p of particles) {
      ctx!.globalAlpha = p.c === 'base' ? 0.55 : 0.9;
      ctx!.fillStyle = (colors as Record<string, string>)[p.c] ?? colors.base;
      ctx!.beginPath();
      ctx!.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx!.fill();
    }
    ctx!.globalAlpha = 1;
  }

  const moving = () => visible && !document.hidden && root.dataset['motion'] !== 'off' && root.dataset['reading'] !== 'on';

  function tick() {
    raf = 0;
    if (!moving()) return;
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < -10) p.x = w + 10;
      if (p.x > w + 10) p.x = -10;
      if (p.y < -10) p.y = h + 10;
      if (p.y > h + 10) p.y = -10;
    }
    draw();
    raf = requestAnimationFrame(tick);
  }
  const kick = () => {
    if (!raf && moving()) raf = requestAnimationFrame(tick);
  };

  new IntersectionObserver((e) => {
    visible = e[0]?.isIntersecting ?? true;
    kick();
  }).observe(canvas);
  document.addEventListener('visibilitychange', kick);
  window.addEventListener('har:settings', () => {
    colors = palette();
    draw();
    kick();
  });
  let rt = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = window.setTimeout(resize, 150);
  });
  resize();
  kick();
}
