/* =====================================================================
   Liquid Glass demo: refraction filters and interactions.

   How the bending works, in short:
   1. For each glass element we draw a "displacement map" on a canvas.
      Red says how far to shift sideways, green how far up/down.
      128 (mid grey) means "don't move this pixel".
   2. The map goes into an SVG <filter> as <feImage>, and
      <feDisplacementMap> uses it to shift the pixels behind the glass.
   3. CSS applies that filter to the backdrop:
         backdrop-filter: url(#filter-id) blur(...) saturate(...)
      Only Chromium browsers (Chrome, Edge, Opera...) accept url() there.
      Other browsers get the same glass without the bending.
   ===================================================================== */

(() => {
  'use strict';

  const root = document.documentElement;
  const defs = document.getElementById('glass-defs');
  const SVG = 'http://www.w3.org/2000/svg';

  // ---------- 1. Feature check ----------
  // Safari and Firefox parse url() in backdrop-filter but don't render it,
  // so we check for a Chromium engine instead of using CSS.supports().
  // navigator.userAgentData only exists on secure (https or local) pages, so
  // fall back to the user-agent text, e.g. inside the Windows app.
  // "Chrome/" appears in Chrome, Edge, Opera and WebView2, but not in Firefox,
  // Safari, or Chrome on iPhone (which says "CriOS" and uses Safari's engine).
  const brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
  const canRefract = brands.some(b => /Chromium/i.test(b.brand)) ||
                     (!navigator.userAgentData && /\bChrome\/\d/.test(navigator.userAgent));

  // ---------- 2. Displacement map ----------
  // Signed distance from point (px, py) to a rounded rectangle centred on 0,0.
  // Negative inside, positive outside. (Standard formula, see README.)
  function roundedRectSDF(px, py, hx, hy, r) {
    const qx = Math.abs(px) - (hx - r);
    const qy = Math.abs(py) - (hy - r);
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
    return { d: Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r, qx, qy, ox, oy };
  }

  /**
   * Draws the map for a w×h shape with corner radius r.
   * bezel = how wide (px) the curved rim is. Inside the rim the map is flat
   * grey, so the middle of the glass is not distorted ("even refraction").
   */
  function makeDisplacementMap(w, h, r, bezel) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const hx = w / 2, hy = h / 2;
    r = Math.min(r, hx, hy);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5 - hx, py = y + 0.5 - hy;
        const s = roundedRectSDF(px, py, hx, hy, r);
        const depth = -s.d;                 // distance in from the edge
        let nx = 0, ny = 0, strength = 0;

        if (depth > 0 && depth < bezel) {
          // Outward normal of the edge nearest this pixel.
          if (s.qx > 0 && s.qy > 0) { const len = Math.hypot(s.ox, s.oy); nx = s.ox / len; ny = s.oy / len; }
          else if (s.qx > s.qy) nx = 1;
          else ny = 1;
          nx *= Math.sign(px) || 1;
          ny *= Math.sign(py) || 1;
          // Strongest right at the edge, fading to 0 at the inner end of the rim,
          // like light passing through the curved edge of a thick lens.
          const t = 1 - depth / bezel;
          strength = t * t;
        }

        // Shift the sample point inward (against the normal), so the rim
        // shows content from further inside: the "magnified edge" look.
        const i = (y * w + x) * 4;
        data[i]     = 128 - nx * strength * 127;
        data[i + 1] = 128 - ny * strength * 127;
        data[i + 2] = 128;
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
  }

  // ---------- 3. One SVG filter per glass element ----------
  let nextId = 0;

  function setupGlass(el) {
    const id = 'glass-' + (nextId++);
    const filter = document.createElementNS(SVG, 'filter');
    filter.setAttribute('id', id);
    filter.setAttribute('filterUnits', 'userSpaceOnUse');
    filter.setAttribute('primitiveUnits', 'userSpaceOnUse');
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    filter.setAttribute('x', '0');
    filter.setAttribute('y', '0');

    const image = document.createElementNS(SVG, 'feImage');
    image.setAttribute('x', '0');
    image.setAttribute('y', '0');
    image.setAttribute('preserveAspectRatio', 'none');
    image.setAttribute('result', 'map');

    const disp = document.createElementNS(SVG, 'feDisplacementMap');
    disp.setAttribute('in', 'SourceGraphic');
    disp.setAttribute('in2', 'map');
    disp.setAttribute('xChannelSelector', 'R');
    disp.setAttribute('yChannelSelector', 'G');

    filter.append(image, disp);
    defs.append(filter);

    const bezel = parseFloat(el.dataset.bezel || '16');
    const refract = parseFloat(el.dataset.refract || '1');
    let lastKey = '';

    function rebuild() {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
      if (!w || !h) return;
      const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      const key = w + 'x' + h + 'r' + radius;
      if (key === lastKey) return;
      lastKey = key;

      const url = makeDisplacementMap(w, h, radius, Math.min(bezel, w / 2, h / 2));
      filter.setAttribute('width', w);
      filter.setAttribute('height', h);
      image.setAttribute('width', w);
      image.setAttribute('height', h);
      image.setAttribute('href', url);
      // feDisplacementMap moves pixels by scale × (value − 0.5),
      // so the biggest shift is scale / 2 pixels.
      disp.setAttribute('scale', (bezel * 1.6 * refract).toFixed(1));

      el.style.setProperty('--map-url', `url("${url}")`);
      // Re-assign so the browser notices the filter content changed.
      el.style.setProperty('--glass-filter', 'blur(0px)');
      requestAnimationFrame(() => el.style.setProperty('--glass-filter', `url(#${id})`));
    }

    // Rebuild when the element changes size, at most once per frame.
    let queued = false;
    new ResizeObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; rebuild(); });
    }).observe(el);
    rebuild();
  }

  const glassEls = [...document.querySelectorAll('[data-glass]')];
  glassEls.forEach(setupGlass);

  // ---------- 4. Controls ----------
  const intensity = document.getElementById('intensity');
  const intensityOut = document.getElementById('intensity-out');
  const refractionBox = document.getElementById('refraction');
  const mapsBox = document.getElementById('show-maps');
  const note = document.getElementById('support-note');

  function setIntensity() {
    const v = intensity.value / 100;
    root.style.setProperty('--intensity', v);
    root.classList.toggle('is-clear', v < 0.4);
    intensity.style.setProperty('--fill', intensity.value + '%');
    intensityOut.textContent = v < 0.15 ? 'Ultra-clear' : v > 0.85 ? 'Fully tinted' : Math.round(v * 100) + '%';
  }

  // Dimming layer for clear glass over photos (see .dim-clear in style.css).
  const dimBox = document.getElementById('dimming');
  function setDimming() { root.classList.toggle('dim-clear', dimBox.checked); }
  dimBox.addEventListener('change', setDimming);
  setDimming();
  intensity.addEventListener('input', setIntensity);

  // People who asked the system for less transparency start fully tinted.
  if (matchMedia('(prefers-reduced-transparency: reduce)').matches) intensity.value = 100;
  setIntensity();

  function setRefraction() {
    root.classList.toggle('refraction-on', canRefract && refractionBox.checked);
  }
  refractionBox.addEventListener('change', setRefraction);
  if (!canRefract) {
    refractionBox.checked = false;
    refractionBox.disabled = true;
    note.textContent = 'Refraction needs a Chromium browser (Chrome, Edge, Opera). ' +
                       'You are seeing the blur and tint only.';
  }
  setRefraction();

  mapsBox.addEventListener('change', () => root.classList.toggle('show-maps', mapsBox.checked));

  // Light / Dark, starting from the system setting.
  const themeInputs = document.querySelectorAll('input[name="theme"]');
  function setTheme(value) {
    root.dataset.theme = value;
    themeInputs.forEach(i => { i.checked = i.value === value; });
  }
  themeInputs.forEach(i => i.addEventListener('change', () => setTheme(i.value)));
  setTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

  // Panel: a sheet on small screens, always visible on large ones.
  const panel = document.getElementById('panel');
  document.getElementById('open-panel').addEventListener('click', () => {
    panel.classList.add('open');
    intensity.focus({ preventScroll: true });
  });
  document.getElementById('close-panel').addEventListener('click', () => panel.classList.remove('open'));

  // ---------- 5. Scroll: edge effect, inline title, tab bar minimise ----------
  const scroller = document.getElementById('scroller');
  const phone = document.querySelector('.phone');
  const tabbar = document.getElementById('tabbar');
  let lastTop = 0;

  scroller.addEventListener('scroll', () => {
    const top = scroller.scrollTop;
    phone.style.setProperty('--edge', Math.min(top / 40, 1).toFixed(3));
    phone.classList.toggle('scrolled', top > 48);

    // Collapse the tab bar while reading down, expand when scrolling back up.
    if (top > 120 && top > lastTop + 6) tabbar.classList.add('min');
    else if (top < lastTop - 6 || top < 60) tabbar.classList.remove('min');
    lastTop = top;
  }, { passive: true });

  // ---------- 6. Tabs and the sliding highlight ----------
  const pill = document.getElementById('pill');
  const tabs = [...tabbar.querySelectorAll('.tab')];
  const largeTitle = document.getElementById('large-title');
  const inlineTitle = document.getElementById('inline-title');

  function placePill() {
    const sel = tabbar.querySelector('.tab.is-selected');
    pill.style.setProperty('--px', sel.offsetLeft + 'px');
    pill.style.setProperty('--pw', sel.offsetWidth + 'px');
  }
  tabs.forEach(tab => tab.addEventListener('click', () => {
    if (tabbar.classList.contains('min')) { tabbar.classList.remove('min'); return; }
    tabs.forEach(t => t.classList.toggle('is-selected', t === tab));
    largeTitle.textContent = inlineTitle.textContent = tab.dataset.title;
    placePill();
  }));
  // Follow the tab bar as it resizes (minimise/expand animation).
  new ResizeObserver(placePill).observe(tabbar);
  tabbar.addEventListener('transitionend', placePill);
  placePill();

  // ---------- 7. Draggable lens ----------
  const lens = document.getElementById('lens');
  let drag = null;
  let lensX = 150, lensY = 360;

  function moveLens(x, y) {
    const maxX = phone.clientWidth - lens.offsetWidth;
    const maxY = phone.clientHeight - lens.offsetHeight;
    lensX = Math.max(0, Math.min(maxX, x));
    lensY = Math.max(0, Math.min(maxY, y));
    lens.style.setProperty('--x', lensX + 'px');
    lens.style.setProperty('--y', lensY + 'px');
  }
  lens.addEventListener('pointerdown', e => {
    lens.setPointerCapture(e.pointerId);
    lens.classList.add('dragging');
    drag = { dx: e.clientX - lensX, dy: e.clientY - lensY };
  });
  lens.addEventListener('pointermove', e => {
    if (drag) moveLens(e.clientX - drag.dx, e.clientY - drag.dy);
  });
  const endDrag = () => { drag = null; lens.classList.remove('dragging'); };
  lens.addEventListener('pointerup', endDrag);
  lens.addEventListener('pointercancel', endDrag);
  // Keyboard: arrow keys nudge the lens.
  lens.tabIndex = 0;
  lens.addEventListener('keydown', e => {
    const step = e.shiftKey ? 40 : 10;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) { e.preventDefault(); moveLens(lensX + moves[e.key][0], lensY + moves[e.key][1]); }
  });
  // Start in the middle of the screen.
  moveLens((phone.clientWidth - lens.offsetWidth) / 2, phone.clientHeight * 0.42);
  addEventListener('resize', () => moveLens(lensX, lensY));

  // ---------- 8. Highlight that follows the pointer ----------
  let pointer = null, frame = 0;
  addEventListener('pointermove', e => {
    pointer = e;
    if (!frame) frame = requestAnimationFrame(updateHighlights);
  }, { passive: true });

  function updateHighlights() {
    frame = 0;
    for (const el of glassEls) {
      const r = el.getBoundingClientRect();
      const gx = ((pointer.clientX - r.left) / r.width) * 100;
      const gy = ((pointer.clientY - r.top) / r.height) * 100;
      el.style.setProperty('--gx', Math.max(-30, Math.min(130, gx)).toFixed(1) + '%');
      el.style.setProperty('--gy', Math.max(-30, Math.min(130, gy)).toFixed(1) + '%');
    }
  }

  // ---------- 9. Placeholder "photos" ----------
  // Colourful gradients made in code, so the demo needs no image files.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function fillGrid(grid, count) {
    for (let i = 0; i < count; i++) {
      const h = Math.floor(rand() * 360);
      const tile = document.createElement('div');
      tile.style.background =
        `radial-gradient(circle at ${rand() * 100}% ${rand() * 100}%, hsl(${(h + 40) % 360} 95% 68%) 0, transparent 55%),` +
        `radial-gradient(circle at ${rand() * 100}% ${rand() * 100}%, hsl(${(h + 180) % 360} 85% 60%) 0, transparent 50%),` +
        `linear-gradient(${Math.floor(rand() * 360)}deg, hsl(${h} 75% 48%), hsl(${(h + 70) % 360} 80% 28%))`;
      grid.append(tile);
    }
  }
  fillGrid(document.getElementById('grid'), 18);
  fillGrid(document.getElementById('grid2'), 15);
})();
