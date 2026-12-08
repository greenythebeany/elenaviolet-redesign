/* Ring carousel with a start and a finish.
 *
 * Releases sit on an arc of a ring seen slightly from above: the front slot
 * is full size, neighbours recede up and back, smaller, dimmer and softly
 * blurred; covers past the side of the ring fade out behind it. `pos` runs
 * 0..N-1 (rubber-banded past either end while dragging).
 *
 * Motion is a rAF tween along the arc. Idle, it advances one release every
 * AUTO_MS and turns round at either end, paused on hover, drag, focus, an
 * open popup or a hidden tab.
 */
(function () {
  'use strict';

  var AUTO_MS = 3600;          // idle auto-advance interval
  var RESUME_MS = 5000;        // quiet time after an interaction before auto resumes
  var TWEEN_MS = 900;          // one-step rotation
  var NEIGHBOUR_GAP = 1.18;    // front-to-neighbour spacing, in cover widths
  var BACK_SCALE = 0.3;        // scale of the cover directly behind
  var LIFT = 0.62;             // how far the back of the ring rises, in cover widths
  var SLOT = 2 * Math.PI / 12;  // angle between neighbours
  var FADE_FROM = Math.PI * 0.62, FADE_TO = Math.PI * 0.86;

  var root = document.querySelector('[data-carousel]');
  if (!root) return;

  var covers = Array.prototype.slice.call(root.querySelectorAll('.cover'));
  var N = covers.length;
  if (!N) return;


  var prevBtn = document.querySelector('[data-carousel-prev]');
  var nextBtn = document.querySelector('[data-carousel-next]');
  var live = document.querySelector('[data-carousel-live]');

  var start = parseInt(root.getAttribute('data-start-index') || '0', 10);
  if (!(start >= 0 && start < N)) start = 0;

  try {
    var restore = JSON.parse(sessionStorage.getItem('ev.restore') || 'null');
    sessionStorage.removeItem('ev.restore');
    if (restore && restore.id != null) {
      for (var ri = 0; ri < N; ri++) {
        if (covers[ri].getAttribute('data-id') === String(restore.id)) { start = ri; break; }
      }
    } else if (restore && restore.index != null) {
      start = Math.max(0, Math.min(N - 1, restore.index));
    }
  } catch (err) { /* private mode or bad JSON */ }

  var pos = start;        // continuous ring position
  var target = start;     // integer the ring is heading to (unbounded)
  var anim = null;
  var drag = null;
  var wheelLock = false, wheelAccum = 0;
  var hovering = false, lastInput = 0, autoTimer = null, autoDir = 1;

  function coverWidth() { return covers[0].offsetWidth || 260; }

  function radius() {
    var r = (NEIGHBOUR_GAP * coverWidth()) / Math.sin(SLOT);
    return Math.max(r, Math.min(window.innerWidth * 0.45, r * 1.25));
  }

  // px per one release when dragging at the front of the ring
  function stepPx() { return radius() * Math.sin(SLOT); }

  function clamp(n) { return Math.max(0, Math.min(N - 1, n)); }

  function render(p) {
    var w = coverWidth(), R = radius();
    var front = clamp(Math.round(p));
    for (var i = 0; i < N; i++) {
      var el = covers[i];
      var th = (i - p) * SLOT;
      var a = Math.abs(th);
      var vis = a <= FADE_FROM ? 1 : Math.max(0, 1 - (a - FADE_FROM) / (FADE_TO - FADE_FROM));
      th = Math.max(-Math.PI * 0.9, Math.min(Math.PI * 0.9, th));
      var depth = (1 - Math.cos(th)) / 2;          // 0 front .. 1 back
      el.style.setProperty('--ry', (th * 180 / Math.PI * 0.55).toFixed(2) + 'deg');
      el.style.setProperty('--gl', (0.5 + Math.sin(th) * 0.45).toFixed(3));
      var sc = 1 - (1 - BACK_SCALE) * depth;
      var near = Math.max(0, 1 - depth * 3.2);     // labels only near the front
      el.style.setProperty('--tx', (R * Math.sin(th)).toFixed(2) + 'px');
      el.style.setProperty('--ty', (-LIFT * w * depth).toFixed(2) + 'px');
      el.style.setProperty('--sc', sc.toFixed(4));
      el.style.setProperty('--op', ((1 - 0.35 * depth) * vis).toFixed(3));
      el.style.visibility = vis > 0 ? '' : 'hidden';
      el.style.setProperty('--dim', (1 - 0.5 * depth).toFixed(3));
      el.style.setProperty('--bl', (depth * 3.5).toFixed(2) + 'px');
      el.style.setProperty('--msc', '1');
      el.style.setProperty('--mop', near.toFixed(3));
      el.style.zIndex = String(1000 - Math.round(depth * 900));
      var active = i === front;
      el.classList.toggle('is-active', active);
      el.tabIndex = depth < 0.3 && vis ? 0 : -1;
      if (depth > 0.5 || !vis) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden');
    }
  }

  function announce() {
    if (prevBtn) prevBtn.disabled = target <= 0;
    if (nextBtn) nextBtn.disabled = target >= N - 1;
    if (!live) return;
    var i = target, el = covers[i];
    var date = el.getAttribute('data-date');
    live.textContent = el.getAttribute('data-title') + (date ? ', ' + date : '') +
      '. ' + (i + 1) + ' of ' + N;
  }

  // easeOutBack-lite: settles with a small liquid overshoot
  function ease(t) {
    var c1 = 0.9, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function tweenTo(t, ms) {
    var from = pos, dist = t - from;
    if (!dist) { render(pos); return; }
    var dur = (ms || TWEEN_MS) * Math.min(1.8, 0.75 + 0.25 * Math.abs(dist));
    var t0 = performance.now();
    if (anim) cancelAnimationFrame(anim);
    (function frame(now) {
      var k = Math.min(1, (now - t0) / dur);
      pos = from + dist * ease(k);
      render(pos);
      if (k < 1) anim = requestAnimationFrame(frame);
      else { anim = null; pos = t; render(pos); }
    })(t0);
  }

  function goTo(n, ms) {
    target = clamp(n);
    tweenTo(target, ms);
    announce();
  }

  function goToCover(i) { goTo(i); }

  function step(dir) { goTo(target + dir); }

  function touched() { lastInput = Date.now(); }

  /* ---------------- auto-rotate ---------------- */

  // The CD close-up stays open while its case flies back into the ring, after
  // popup-open is already gone; count that time as input so the ring does not
  // step away from the case mid-flight or right after it lands.
  function closeUpOpen() {
    var cd = document.getElementById('cd-view');
    if (cd && cd.open) { touched(); return true; }
    return false;
  }

  function paused() {
    return hovering || drag || document.hidden || closeUpOpen() ||
      document.documentElement.classList.contains('popup-open') ||
      Date.now() - lastInput < RESUME_MS ||
      root.contains(document.activeElement);
  }

  function scheduleAuto() {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      if (N > 1 && !paused()) {
        if (target + autoDir > N - 1 || target + autoDir < 0) autoDir = -autoDir;
        goTo(target + autoDir, TWEEN_MS * 1.25);
      }
      scheduleAuto();
    }, AUTO_MS);
  }

  // give the user a quiet moment after the close-up lands back in the ring
  document.addEventListener('close', function (e) {
    if (e.target && e.target.id === 'cd-view') touched();
  }, true);

  root.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hovering = true; });
  root.addEventListener('pointerleave', function () { hovering = false; });

  /* ---------------- wheel ---------------- */

  root.addEventListener('wheel', function (e) {
    var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!d) return;
    e.preventDefault();
    touched();
    if (wheelLock) return;
    wheelAccum += d;
    if (Math.abs(wheelAccum) < 18) return;
    step(wheelAccum > 0 ? 1 : -1);
    wheelAccum = 0;
    wheelLock = true;
    setTimeout(function () { wheelLock = false; }, 220);
  }, { passive: false });

  /* ---------------- pointer / touch drag ---------------- */

  root.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, base: pos, lastX: e.clientX, lastT: performance.now(), v: 0 };
  });

  root.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved) {
      if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(dy)) return;
      drag.moved = true;
      if (anim) { cancelAnimationFrame(anim); anim = null; }
      drag.base = pos;
      root.setPointerCapture(drag.id);
    }
    e.preventDefault();
    touched();
    var now = performance.now();
    drag.v = (e.clientX - drag.lastX) / Math.max(1, now - drag.lastT);
    drag.lastX = e.clientX; drag.lastT = now;
    var raw = drag.base - dx / stepPx();
    if (raw < 0) raw *= 0.35;
    else if (raw > N - 1) raw = (N - 1) + (raw - (N - 1)) * 0.35;
    pos = raw;
    render(pos);
  }, { passive: false });

  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var d = drag;
    drag = null;
    if (!d.moved) return;
    try { root.releasePointerCapture(d.id); } catch (err) { /* released */ }
    touched();
    var fling = -d.v * 220 / stepPx();              // momentum in releases
    var t = Math.round(pos + Math.max(-4, Math.min(4, fling)));
    if (t === Math.round(d.base) && Math.abs(pos - d.base) > 0.2) t += pos > d.base ? 1 : -1;
    goTo(t);
  }

  root.addEventListener('pointerup', endDrag);
  root.addEventListener('pointercancel', endDrag);

  /* ---------------- keyboard & buttons ---------------- */

  root.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); touched(); step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); touched(); step(-1); }
    else if (e.key === 'Home') { e.preventDefault(); touched(); goToCover(0); }
    else if (e.key === 'End') { e.preventDefault(); touched(); goToCover(N - 1); }
  });

  if (prevBtn) prevBtn.addEventListener('click', function () { touched(); step(-1); });
  if (nextBtn) nextBtn.addEventListener('click', function () { touched(); step(1); });

  // a side cover comes round to the front; the front one opens
  covers.forEach(function (el, i) {
    el.addEventListener('click', function (e) {
      touched();
      if (i !== target || anim) { e.preventDefault(); e.stopPropagation(); goToCover(i); }
    }, true);
  });

  window.addEventListener('resize', function () { render(pos); });

  // start already resting on the first cover: no sweep-in
  pos = target = start;
  render(pos);
  scheduleAuto();

  window.evCarousel = {
    get index() { return target; },
    goTo: goToCover,
    count: N,
  };
})();
