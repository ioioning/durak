/**
 * Durak Online — Ruby Edition
 * Full-screen 3D card + liquid menu chrome.
 *
 * The card spins slowly by itself. Drag it in either direction (with inertia)
 * or tap to flip. Every time the front becomes hidden (back is facing the
 * viewer) the front face is replaced with a new random card, so the change is
 * never visible mid-turn.
 */
(function () {
  'use strict';

  const SUITS = [
    { key: 'spades', symbol: '♠', color: 'black', gen: 'ПИК' },
    { key: 'hearts', symbol: '♥', color: 'red', gen: 'ЧЕРВЕЙ' },
    { key: 'diamonds', symbol: '♦', color: 'red', gen: 'БУБЕН' },
    { key: 'clubs', symbol: '♣', color: 'black', gen: 'ТРЕФ' },
  ];
  const SUIT_BY_KEY = Object.fromEntries(SUITS.map((s) => [s.key, s]));

  const RANKS = [
    { value: 2, label: '2', name: 'ДВОЙКА' },
    { value: 3, label: '3', name: 'ТРОЙКА' },
    { value: 4, label: '4', name: 'ЧЕТВЁРКА' },
    { value: 5, label: '5', name: 'ПЯТЁРКА' },
    { value: 6, label: '6', name: 'ШЕСТЁРКА' },
    { value: 7, label: '7', name: 'СЕМЁРКА' },
    { value: 8, label: '8', name: 'ВОСЬМЁРКА' },
    { value: 9, label: '9', name: 'ДЕВЯТКА' },
    { value: 10, label: '10', name: 'ДЕСЯТКА' },
    { value: 11, label: 'J', name: 'ВАЛЕТ' },
    { value: 12, label: 'Q', name: 'ДАМА' },
    { value: 13, label: 'K', name: 'КОРОЛЬ' },
    { value: 14, label: 'A', name: 'ТУЗ' },
  ];
  const RANK_BY_VALUE = Object.fromEntries(RANKS.map((r) => [r.value, r]));

  // Pip layouts inside the centre area (percent coordinates).
  const PIPS = {
    2: [[50, 16], [50, 84]],
    3: [[50, 15], [50, 50], [50, 85]],
    4: [[28, 15], [72, 15], [28, 85], [72, 85]],
    5: [[28, 15], [72, 15], [50, 50], [28, 85], [72, 85]],
    6: [[28, 15], [72, 15], [28, 50], [72, 50], [28, 85], [72, 85]],
    7: [[28, 15], [72, 15], [50, 33], [28, 50], [72, 50], [28, 85], [72, 85]],
    8: [[28, 15], [72, 15], [50, 32], [28, 50], [72, 50], [50, 68], [28, 85], [72, 85]],
    9: [[28, 15], [72, 15], [28, 38], [72, 38], [50, 50], [28, 62], [72, 62], [28, 85], [72, 85]],
    10: [[28, 13], [72, 13], [28, 31], [72, 31], [28, 50], [72, 50], [28, 69], [72, 69], [28, 87], [72, 87]],
  };

  // Court crops: rows = clubs, hearts, spades, diamonds; columns = J, Q, K.
  const COURT_ROW = { clubs: 0, hearts: 1, spades: 2, diamonds: 3 };

  const EMPTY_CARD = { value: 14, suit: 'spades', rankLabel: 'A', symbol: '♠', color: 'black', name: 'ТУЗ ПИК' };

  function makeCard(value, suitKey) {
    const suit = SUIT_BY_KEY[suitKey];
    const rank = RANK_BY_VALUE[value];
    return {
      value,
      suit: suitKey,
      rankLabel: rank.label,
      symbol: suit.symbol,
      color: suit.color,
      name: `${rank.name} ${suit.gen}`,
    };
  }

  // Weighted deck: every card 2..A of every suit (52 variants).
  function randomCard(avoid) {
    for (let i = 0; i < 24; i++) {
      const value = 2 + Math.floor(Math.random() * 13);
      const suit = SUITS[Math.floor(Math.random() * SUITS.length)].key;
      const card = makeCard(value, suit);
      const id = `${card.value}-${card.suit}`;
      if (!avoid || id !== avoid) return card;
    }
    return makeCard(7, 'diamonds');
  }

  function renderCenter(card) {
    const center = document.getElementById('fc-center');
    if (!center) return;
    center.className = 'fc-center';
    center.innerHTML = '';
    const { value } = card;

    if (value === 14) {
      center.classList.add('is-ace');
      const pip = document.createElement('span');
      pip.className = 'pip';
      pip.textContent = card.symbol;
      center.appendChild(pip);
      return;
    }

    if (value >= 11 && value <= 13) {
      center.classList.add('is-court');
      const frame = document.createElement('div');
      frame.className = 'court-frame';
      const img = document.createElement('img');
      const row = COURT_ROW[card.suit] ?? 0;
      img.src = `/img/cards/court_${row * 3 + (value - 11)}.jpg`;
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      frame.appendChild(img);
      center.appendChild(frame);
      return;
    }

    const layout = PIPS[value] || PIPS[6];
    if (value >= 9) center.classList.add('is-dense');
    center.classList.add(`pips-${value}`);
    for (const [x, y] of layout) {
      const pip = document.createElement('span');
      pip.className = 'pip' + (y > 56 ? ' inv' : '');
      pip.style.setProperty('--x', x + '%');
      pip.style.setProperty('--y', y + '%');
      pip.textContent = card.symbol;
      center.appendChild(pip);
    }
  }

  let backSkin = 'ruby';

  function applyBackSkin(asset) {
    backSkin = asset || 'ruby';
    const back = document.getElementById('card3d-back');
    if (!back) return;
    back.className = 'card3d-face card3d-back ' + `skin-${backSkin}`;
  }

  function applyCard(card, animateName) {
    const front = document.getElementById('card3d-front');
    if (front) {
      front.classList.toggle('is-black', card.color === 'black');
    }
    const corners = [
      ['fc-rank-tl', 'fc-suit-tl'],
      ['fc-rank-br', 'fc-suit-br'],
    ];
    for (const [rankId, suitId] of corners) {
      const rankEl = document.getElementById(rankId);
      const suitEl = document.getElementById(suitId);
      if (rankEl) {
        rankEl.textContent = card.rankLabel;
        const corner = rankEl.closest('.fc-corner');
        if (corner) corner.classList.toggle('is-ten', card.rankLabel === '10');
      }
      if (suitEl) suitEl.textContent = card.symbol;
    }
    renderCenter(card);

    const nameEl = document.getElementById('hero-card-name');
    if (nameEl) {
      nameEl.textContent = card.name;
      if (animateName) {
        nameEl.classList.remove('is-swapping');
        void nameEl.offsetWidth;
        nameEl.classList.add('is-swapping');
      }
    }
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  // ==========================================================
  // Module state
  // ==========================================================
  let initialized = false;
  let heroEl = null;
  let stageEl = null;
  let cardEl = null;
  let pillEl = null;
  let menuEl = null;
  let backdropEl = null;

  let currentCard = null;
  let currentId = '';
  let angle = -27; // degrees, starts slightly turned so the 3D depth reads at once
  let velocity = 0; // deg/s
  const AUTO_SPEED = 21; // deg/s — slow continuous spin
  let spinDir = 1;
  let lastSegment = null;
  let tilt = -6;
  let tiltTarget = -6;
  const BASE_TILT = -6;

  let dragging = false;
  let dragPointerId = null;
  let lastX = 0;
  let lastY = 0;
  let lastMoveTime = 0;
  let dragStartTime = 0;
  let dragDistance = 0;
  let rafId = null;
  let lastFrame = 0;
  let reduceMotion = false;
  let menuOpen = false;

  function swapFrontCard() {
    const next = randomCard(currentId);
    currentCard = next;
    currentId = `${next.value}-${next.suit}`;
    applyCard(next, true);
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (!heroEl || !heroEl.classList.contains('is-active')) {
      lastFrame = now;
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (dt <= 0) return;

    if (!dragging) {
      if (reduceMotion) {
        velocity = 0;
      } else {
        const target = AUTO_SPEED * spinDir;
        // Quicker relaxation from high drag speed, gentle settle onto auto speed.
        const overdrive = Math.abs(velocity) > Math.abs(target) + 4;
        const rate = overdrive ? 0.95 : 1.7;
        velocity += (target - velocity) * (1 - Math.exp(-dt * rate));
        angle += velocity * dt;
      }
    }

    tilt += (tiltTarget - tilt) * (1 - Math.exp(-dt * 6.5));

    if (cardEl) {
      cardEl.style.transform = `rotateX(${tilt.toFixed(2)}deg) rotateY(${angle.toFixed(2)}deg)`;
    }

    // React to crossing the edge-on orientation(s). Every odd segment means
    // the back faces the viewer and the front is hidden — safe to swap then.
    const segment = Math.floor((angle + 90) / 180);
    if (lastSegment === null) lastSegment = segment;
    let guard = 0;
    while (segment !== lastSegment && guard < 12) {
      guard++;
      lastSegment += Math.sign(segment - lastSegment);
      const parity = ((lastSegment % 2) + 2) % 2;
      if (parity === 1) swapFrontCard();
    }
  }

  function setParallax(clientX, clientY) {
    if (!stageEl) return;
    const r = stageEl.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const mx = clamp(((clientX - (r.left + r.width / 2)) / (r.width / 2)), -1, 1);
    const my = clamp(((clientY - (r.top + r.height / 2)) / (r.height / 2)), -1, 1);
    stageEl.style.setProperty('--mx', mx.toFixed(3));
    stageEl.style.setProperty('--my', my.toFixed(3));
  }

  function resetParallax() {
    if (!stageEl) return;
    stageEl.style.setProperty('--mx', '0');
    stageEl.style.setProperty('--my', '0');
  }

  function onPointerDown(e) {
    if (e.target.closest('button, a, input, textarea, select')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragging) return;
    dragging = true;
    dragPointerId = e.pointerId;
    dragStartTime = performance.now();
    lastMoveTime = dragStartTime;
    dragDistance = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    velocity = 0;
    stageEl.classList.add('is-dragging');
    try { stageEl.setPointerCapture(e.pointerId); } catch {}
    setParallax(e.clientX, e.clientY);
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!dragging) {
      if (e.pointerType === 'mouse') {
        setParallax(e.clientX, e.clientY);
        const r = stageEl.getBoundingClientRect();
        const my = clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2), -1, 1);
        tiltTarget = BASE_TILT + my * 7;
      }
      return;
    }
    if (e.pointerId !== dragPointerId) return;
    const now = performance.now();
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (!dx && !dy) return;

    const gain = 0.62;
    angle += dx * gain;
    dragDistance += Math.abs(dx) + Math.abs(dy);
    tiltTarget = clamp(BASE_TILT + (e.clientY - (stageEl.getBoundingClientRect().top + stageEl.offsetHeight / 2)) * 0.07, -20, 12);

    const dt = Math.max(4, now - lastMoveTime);
    const instVel = (dx * gain) / dt * 1000;
    velocity = velocity * 0.5 + instVel * 0.5;
    lastMoveTime = now;
    setParallax(e.clientX, e.clientY);
  }

  function endDrag(e) {
    if (!dragging || (e && e.pointerId !== dragPointerId)) return;
    dragging = false;
    stageEl.classList.remove('is-dragging');
    try { stageEl.releasePointerCapture(dragPointerId); } catch {}
    dragPointerId = null;

    const elapsed = performance.now() - dragStartTime;
    const idle = performance.now() - lastMoveTime;

    if (dragDistance < 10 && elapsed < 360) {
      // Tap / click: give the card a playful flip impulse in alternating directions.
      const dir = Math.random() < 0.5 ? 1 : -1;
      spinDir = dir;
      velocity = dir * 560;
      tiltTarget = BASE_TILT;
      if (reduceMotion) {
        // Jump half a turn so the face still changes without animation.
        angle += dir * 180;
      }
      return;
    }

    if (idle > 80) velocity *= Math.exp(-idle / 150);
    velocity = clamp(velocity, -2400, 2400);
    if (velocity > 30) spinDir = 1;
    else if (velocity < -30) spinDir = -1;
    tiltTarget = BASE_TILT;
    if (reduceMotion) velocity = 0;
  }

  function onKeyDown(e) {
    if (!heroEl || !heroEl.classList.contains('is-active')) return;
    if (menuOpen) return;
    if (document.body.classList.contains('auth-open')) return;
    if (e.target && e.target.closest && e.target.closest('button, a, input, textarea, select, [contenteditable]')) return;
    if (document.querySelector('.modal-overlay.visible')) return;
    if (e.key === 'ArrowLeft') {
      spinDir = -1;
      velocity = Math.max(-1400, velocity - 460);
      e.preventDefault();
    } else if (e.key === 'ArrowRight') {
      spinDir = 1;
      velocity = Math.min(1400, velocity + 460);
      e.preventDefault();
    } else if (e.key === ' ' || e.key === 'Enter') {
      const dir = spinDir || 1;
      velocity = dir * 560;
      e.preventDefault();
    }
  }

  // ==========================================================
  // Liquid menu chrome
  // ==========================================================
  // Measure the pill and the closed panel so the panel surface can grow out
  // of the exact pill rectangle (same shape, like a browser tab unfolding).
  function syncMenuMorph() {
    if (!menuEl || !pillEl) return;
    const p = pillEl.getBoundingClientRect();
    const m = menuEl.getBoundingClientRect();
    if (!p.width || !p.height || !m.width || !m.height) return;
    menuEl.style.setProperty('--lm-sx', Math.min(1, p.width / m.width).toFixed(4));
    menuEl.style.setProperty('--lm-sy', Math.min(1, p.height / m.height).toFixed(4));
  }

  function openMenu() {
    if (menuOpen) return;
    menuOpen = true;
    // Re-render content first so the measured panel height is up to date.
    window.dispatchEvent(new CustomEvent('durak:menu-opened'));
    syncMenuMorph();
    if (menuEl) {
      void menuEl.offsetWidth;
      menuEl.setAttribute('aria-hidden', 'false');
    }
    document.body.classList.add('menu-open');
    if (pillEl) {
      pillEl.classList.add('is-open');
      pillEl.setAttribute('aria-expanded', 'true');
      pillEl.setAttribute('aria-label', 'Закрыть меню');
    }
  }

  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false;
    document.body.classList.remove('menu-open');
    if (menuEl) menuEl.setAttribute('aria-hidden', 'true');
    if (pillEl) {
      pillEl.classList.remove('is-open');
      pillEl.setAttribute('aria-expanded', 'false');
      pillEl.setAttribute('aria-label', 'Открыть меню');
    }
    window.dispatchEvent(new CustomEvent('durak:menu-closed'));
  }

  function toggleMenu() {
    if (menuOpen) closeMenu();
    else openMenu();
  }

  function bindChrome() {
    pillEl = document.getElementById('menu-pill');
    menuEl = document.getElementById('liquid-menu');
    backdropEl = document.getElementById('liquid-backdrop');

    if (pillEl) {
      pillEl.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMenu();
      });
    }
    if (backdropEl) {
      backdropEl.addEventListener('click', closeMenu);
    }
    if (menuEl) {
      menuEl.addEventListener('click', (e) => {
        const item = e.target.closest('[data-menu-action]');
        if (!item) return;
        const action = item.getAttribute('data-menu-action');
        if (!action) return;
        // Let the action handler decide what to open; close the drawer first
        // for a snappy transition.
        closeMenu();
        window.dispatchEvent(new CustomEvent('durak:menu-action', { detail: { action } }));
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuOpen) closeMenu();
    });
    window.addEventListener('resize', () => {
      if (!menuOpen) syncMenuMorph();
    }, { passive: true });
  }

  function init() {
    if (initialized) return;
    initialized = true;

    heroEl = document.getElementById('hero-screen');
    stageEl = document.getElementById('hero-stage');
    cardEl = document.getElementById('card3d');
    reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    bindChrome();

    // Initial card
    currentCard = EMPTY_CARD;
    currentId = '14-spades';
    applyCard(currentCard, false);
    applyBackSkin('ruby');

    if (stageEl) {
      stageEl.addEventListener('pointerdown', onPointerDown);
      stageEl.addEventListener('pointermove', onPointerMove);
      stageEl.addEventListener('pointerup', endDrag);
      stageEl.addEventListener('pointercancel', endDrag);
      stageEl.addEventListener('pointerleave', (e) => {
        if (!dragging && e.pointerType === 'mouse') {
          resetParallax();
          tiltTarget = BASE_TILT;
        }
      });
      // Prevent native image drag ghost.
      stageEl.addEventListener('dragstart', (e) => e.preventDefault());
    }
    document.addEventListener('keydown', onKeyDown);

    // Pause / resume the loop cleanly when the tab becomes visible again.
    document.addEventListener('visibilitychange', () => {
      lastFrame = performance.now();
    });

    lastFrame = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  window.DurakHero = {
    init,
    openMenu,
    closeMenu,
    toggleMenu,
    isMenuOpen: () => menuOpen,
    swapFrontCard,
    getCard: () => currentCard,
    setBackSkin: applyBackSkin,
    getBackSkin: () => backSkin,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
