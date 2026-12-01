/** Site-wide progressive enhancement: display settings, mobile menu, scroll reveal, copy buttons. */
const root = document.documentElement;

type Setting = 'theme' | 'motion' | 'reading';

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: setting lasts for this page only */
  }
}

export function motionEnabled(): boolean {
  return root.dataset['motion'] !== 'off' && root.dataset['reading'] !== 'on';
}

function syncButtons() {
  document.querySelectorAll<HTMLButtonElement>('[data-setting]').forEach((b) => {
    const s = b.dataset['setting'] as Setting;
    const pressed = s === 'theme' ? root.dataset['theme'] === 'light' : s === 'motion' ? root.dataset['motion'] !== 'off' : root.dataset['reading'] === 'on';
    b.setAttribute('aria-pressed', String(pressed));
  });
}

function toggle(s: Setting) {
  if (s === 'theme') {
    const next = root.dataset['theme'] === 'light' ? 'dark' : 'light';
    root.dataset['theme'] = next;
    store('har-theme', next);
  } else if (s === 'motion') {
    const next = root.dataset['motion'] === 'off' ? 'on' : 'off';
    root.dataset['motion'] = next;
    store('har-motion', next);
  } else {
    const next = root.dataset['reading'] === 'on' ? 'off' : 'on';
    if (next === 'on') root.dataset['reading'] = 'on';
    else delete root.dataset['reading'];
    store('har-reading', next);
  }
  syncButtons();
  if (!motionEnabled()) revealAll();
  window.dispatchEvent(new CustomEvent('har:settings', { detail: { setting: s } }));
}

document.querySelectorAll<HTMLButtonElement>('[data-setting]').forEach((b) => b.addEventListener('click', () => toggle(b.dataset['setting'] as Setting)));
syncButtons();

// Mobile menu
const menuBtn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const menu = document.querySelector<HTMLElement>('[data-menu]');
if (menuBtn && menu) {
  menuBtn.addEventListener('click', () => {
    const open = menu.classList.toggle('is-open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('is-open')) {
      menu.classList.remove('is-open');
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.focus();
    }
  });
}

// Scroll reveal (IntersectionObserver). Content is visible without JS and with Motion Off.
function revealAll() {
  document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'));
}
if (!motionEnabled() || !('IntersectionObserver' in window)) {
  revealAll();
} else {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
}

// Copy buttons: <button data-copy="#id">
document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const target = document.querySelector(btn.dataset['copy'] as string);
    if (!target) return;
    const label = btn.textContent;
    try {
      await navigator.clipboard.writeText(target.textContent ?? '');
      btn.textContent = '복사됨 · Copied';
    } catch {
      btn.textContent = '복사 실패 · Select manually';
    }
    setTimeout(() => (btn.textContent = label), 1800);
  });
});

// Make horizontally scrollable regions reachable by keyboard (WCAG 2.1.1) when they actually overflow.
function markScrollable() {
  document.querySelectorAll<HTMLElement>('.table-scroll, pre, .math-block').forEach((el) => {
    const scrolls = el.scrollWidth > el.clientWidth + 1;
    if (scrolls && !el.hasAttribute('tabindex')) {
      el.tabIndex = 0;
      el.dataset['autoFocusable'] = '';
      if (!el.getAttribute('aria-label') && el.classList.contains('table-scroll')) {
        const cap = el.querySelector('caption')?.textContent?.trim();
        el.setAttribute('role', 'region');
        el.setAttribute('aria-label', cap ? `${cap} (가로 스크롤)` : '가로 스크롤 표');
      }
    } else if (!scrolls && el.dataset['autoFocusable'] !== undefined) {
      el.removeAttribute('tabindex');
      delete el.dataset['autoFocusable'];
    }
  });
}
markScrollable();
let scrollT = 0;
window.addEventListener('resize', () => {
  clearTimeout(scrollT);
  scrollT = window.setTimeout(markScrollable, 200);
});
