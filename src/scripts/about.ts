/**
 * About page interactions (progressive enhancement: without JS every panel is visible).
 * - [data-select-group]: buttons [data-select] choose one panel [data-panel] (click, Enter/Space, arrow keys)
 * - [data-filter-group]: buttons [data-filter] filter rows [data-tags]
 * - [data-flip]: value cards switch between the common meaning and the current interpretation
 * - [data-stages]: the "Who I am" figure follows the paragraph in view
 * - [data-steps]: Explore → Share steps light up in order when the track is in view
 */
const root = document.documentElement;
const motionOn = () => root.dataset['motion'] !== 'off' && root.dataset['reading'] !== 'on';

function initSelectGroups() {
  document.querySelectorAll<HTMLElement>('[data-select-group]').forEach((group) => {
    const name = group.dataset['selectGroup'] as string;
    const buttons = [...group.querySelectorAll<HTMLButtonElement>(`[data-select][data-for="${name}"]`)];
    const panels = [...document.querySelectorAll<HTMLElement>(`[data-panel][data-for="${name}"]`)];
    const expandAll = document.querySelector<HTMLButtonElement>(`[data-expand="${name}"]`);
    if (!buttons.length) return;
    group.classList.add('is-enhanced');
    let expanded = false;
    const select = (id: string, focus = false) => {
      buttons.forEach((b) => {
        const on = b.dataset['select'] === id;
        b.setAttribute('aria-pressed', String(on));
        if (on && focus) b.focus();
      });
      panels.forEach((p) => (p.hidden = !expanded && p.dataset['panel'] !== id));
      group.dataset['active'] = id;
    };
    buttons.forEach((b, i) => {
      b.addEventListener('click', () => select(b.dataset['select'] as string));
      b.addEventListener('keydown', (e) => {
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (e.key === 'Home' || e.key === 'End') {
          e.preventDefault();
          select(buttons[e.key === 'Home' ? 0 : buttons.length - 1]!.dataset['select'] as string, true);
        } else if (step) {
          e.preventDefault();
          select(buttons[(i + step + buttons.length) % buttons.length]!.dataset['select'] as string, true);
        }
      });
    });
    expandAll?.addEventListener('click', () => {
      expanded = !expanded;
      expandAll.setAttribute('aria-pressed', String(expanded));
      expandAll.textContent = expanded ? (expandAll.dataset['labelOff'] ?? '') : (expandAll.dataset['labelOn'] ?? '');
      select(group.dataset['active'] ?? (buttons[0]!.dataset['select'] as string));
    });
    select(group.dataset['default'] ?? (buttons[0]!.dataset['select'] as string));
  });
}

function initFilters() {
  document.querySelectorAll<HTMLElement>('[data-filter-group]').forEach((group) => {
    const name = group.dataset['filterGroup'] as string;
    const buttons = [...group.querySelectorAll<HTMLButtonElement>('[data-filter]')];
    const rows = [...document.querySelectorAll<HTMLElement>(`[data-tags][data-for="${name}"]`)];
    const live = document.querySelector<HTMLElement>(`[data-filter-live="${name}"]`);
    const apply = (tag: string) => {
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset['filter'] === tag)));
      let shown = 0;
      rows.forEach((r) => {
        const ok = !tag || (r.dataset['tags'] ?? '').split(' ').includes(tag);
        r.hidden = !ok;
        if (ok) shown++;
      });
      if (live) live.textContent = `작업물 ${shown}개 표시`;
      group.dataset['active'] = tag;
    };
    buttons.forEach((b) => b.addEventListener('click', () => apply(b.dataset['filter'] ?? '')));
    apply('');
  });
}

function initFlips() {
  document.querySelectorAll<HTMLButtonElement>('[data-flip]').forEach((btn) => {
    const card = btn.closest<HTMLElement>('[data-card]');
    if (!card) return;
    card.classList.add('is-enhanced');
    btn.addEventListener('click', () => {
      const on = !card.classList.contains('is-flipped');
      card.classList.toggle('is-flipped', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  });
  const all = document.querySelector<HTMLButtonElement>('[data-flip-all]');
  all?.addEventListener('click', () => {
    const on = all.getAttribute('aria-pressed') !== 'true';
    all.setAttribute('aria-pressed', String(on));
    document.querySelectorAll<HTMLButtonElement>('[data-flip]').forEach((b) => {
      if ((b.getAttribute('aria-pressed') === 'true') !== on) b.click();
    });
  });
}

function initStages() {
  const fig = document.querySelector<HTMLElement>('[data-stages]');
  if (!fig) return;
  const paras = [...document.querySelectorAll<HTMLElement>('[data-stage-para]')];
  if (!motionOn() || !('IntersectionObserver' in window)) return; // static final state
  fig.dataset['stage'] = '1';
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) fig.dataset['stage'] = (e.target as HTMLElement).dataset['stagePara'] ?? '4';
    },
    { rootMargin: '-35% 0px -45% 0px' },
  );
  paras.forEach((p) => io.observe(p));
  window.addEventListener('har:settings', () => {
    if (!motionOn()) {
      io.disconnect();
      fig.dataset['stage'] = '4';
    }
  });
}

function initSteps() {
  const track = document.querySelector<HTMLElement>('[data-steps]');
  if (!track) return;
  const steps = [...track.querySelectorAll<HTMLElement>('[data-step]')];
  const lightAll = () => steps.forEach((s) => s.classList.add('is-lit'));
  if (!motionOn() || !('IntersectionObserver' in window)) return lightAll();
  track.classList.add('is-armed');
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      steps.forEach((s, i) => setTimeout(() => s.classList.add('is-lit'), 180 * i));
    },
    { threshold: 0.35 },
  );
  io.observe(track);
  window.addEventListener('har:settings', () => !motionOn() && lightAll());
}

function initParallax() {
  const el = document.querySelector<HTMLElement>('[data-parallax-soft]');
  if (!el || !window.matchMedia('(pointer: fine)').matches) return;
  let raf = 0;
  window.addEventListener('pointermove', (e) => {
    if (!motionOn()) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const dx = (e.clientX / window.innerWidth - 0.5) * 8;
      const dy = (e.clientY / window.innerHeight - 0.5) * 8;
      el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    });
  });
}

initSelectGroups();
initParallax();
initFilters();
initFlips();
initStages();
initSteps();
