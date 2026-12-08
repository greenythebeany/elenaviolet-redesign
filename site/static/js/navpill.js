/* Liquid tab pill for the top nav.
 * One glass pill sits under the current tab. Clicking another tab makes it
 * stick-and-stretch across (front edge runs ahead, back edge catches up with
 * a spring), and on desktop it can be dragged along the bar and let go on a
 * tab. Then the page swipes over (cross-document view transition, glass.css);
 * the direction is handed to the next page through sessionStorage. */
(function () {
  'use strict';

  var nav = document.getElementById('primary-nav');
  if (!nav) return;
  var links = Array.prototype.slice.call(nav.querySelectorAll('.nav__link'));
  if (!links.length) return;

  var pill = document.createElement('span');
  pill.className = 'nav__pill';
  pill.setAttribute('aria-hidden', 'true');
  // out of the flex row even if a stale glass.css is cached
  pill.style.position = 'absolute';
  nav.insertBefore(pill, nav.firstChild);
  document.documentElement.classList.add('has-navpill');

  var current = links.filter(function (a) { return a.classList.contains('is-current'); })[0] || null;
  var busy = false;

  function box(a) { return { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight }; }
  function css(b) {
    return { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' };
  }
  function set(b) { var c = css(b); for (var k in c) pill.style[k] = c[k]; }

  function place() {
    if (busy) return;
    if (!current) { pill.style.opacity = '0'; return; }
    pill.style.opacity = '';
    set(box(current));
  }

  function horizontal() {
    return links.length < 2 || Math.abs(links[1].offsetTop - links[0].offsetTop) < 4;
  }

  /* stretch from -> to like a drop of liquid, then call done */
  function slide(from, to, done) { return stick(pill, from, to, horizontal(), done); }
  function stick(pill, from, to, h, done) {
    function set(b) { var c = css(b); for (var k in c) pill.style[k] = c[k]; }
    var x0 = Math.min(from.x, to.x), y0 = Math.min(from.y, to.y);
    var span = {
      x: x0, y: y0,
      w: Math.max(from.x + from.w, to.x + to.w) - x0,
      h: Math.max(from.y + from.h, to.y + to.h) - y0
    };
    // a little thinner while stretched, like surface tension pulling it in
    if (h) { span.y += from.h * .06; span.h -= from.h * .12; }
    else { span.x += from.w * .04; span.w -= from.w * .08; }
    var a = css(from), m = css(span), b = css(to);
    m.offset = .42; m.easing = 'cubic-bezier(.25, .8, .3, 1)';
    a.easing = 'cubic-bezier(.55, 0, .7, .4)';
    set(to);
    var anim = pill.animate([a, m, b], { duration: 620 });
    if (done) anim.onfinish = done;
    return anim;
  }

  // page blurs out while the pill travels, then the next page blurs in
  function leave(href, dir) {
    var root = document.documentElement;
    root.classList.remove('nav-swipe', 'page-in');
    setTimeout(function () { root.classList.add('page-out'); }, 120);
    setTimeout(function () { location.href = href; }, 450);
  }

  function go(a) {
    if (!a || a === current || busy) return;
    busy = true;
    var from = current ? box(current) : box(a);
    var dir = current && links.indexOf(a) < links.indexOf(current) ? 'back' : 'fwd';
    try { sessionStorage.setItem('evNavDir', dir); } catch (e) {}
    links.forEach(function (l) { l.classList.toggle('is-current', l === a); });
    current = a;
    slide(from, box(a));
    leave(a.href, dir);
  }

  nav.addEventListener('click', function (e) {
    var a = e.target.closest('.nav__link');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (dragMoved) { dragMoved = false; return; }
    go(a);
  });

  /* ---- drag the pill along the bar (desktop) ---- */
  var drag = null, dragMoved = false;

  function nearest(cx) {
    var best = null, bd = Infinity;
    links.forEach(function (l) {
      var b = box(l), d = Math.abs(b.x + b.w / 2 - cx);
      if (d < bd) { bd = d; best = l; }
    });
    return best;
  }

  nav.addEventListener('pointerdown', function (e) {
    if (busy || !current || !horizontal() || e.button !== 0) return;
    var a = e.target.closest('.nav__link');
    if (a !== current) return;
    var r = nav.getBoundingClientRect();
    drag = { id: e.pointerId, ox: r.left, start: e.clientX, home: box(current), lastX: e.clientX, v: 0 };
    dragMoved = false;
  });

  nav.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.start;
    if (!dragMoved && Math.abs(dx) < 5) return;
    if (!dragMoved) { dragMoved = true; nav.setPointerCapture(e.pointerId); nav.classList.add('is-dragging'); }
    drag.v = drag.v * .6 + (e.clientX - drag.lastX) * .4;
    drag.lastX = e.clientX;
    var first = box(links[0]), last = box(links[links.length - 1]);
    var x = drag.home.x + dx;
    var lo = first.x, hi = last.x + last.w - drag.home.w;
    if (x < lo) x = lo - Math.sqrt(lo - x) * 3;            // rubber band past the ends
    if (x > hi) x = hi + Math.sqrt(x - hi) * 3;
    var stretch = Math.min(Math.abs(drag.v) * 2.2, drag.home.w * .35);  // sticky: grows with speed
    var lead = drag.v > 0 ? 0 : stretch;
    set({ x: x - lead, y: drag.home.y + stretch * .05, w: drag.home.w + stretch, h: drag.home.h - stretch * .1 });
    var near = nearest(x + drag.home.w / 2);
    links.forEach(function (l) { l.classList.toggle('is-near', l === near); });
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var moved = dragMoved;
    drag = null;
    nav.classList.remove('is-dragging');
    links.forEach(function (l) { l.classList.remove('is-near'); });
    if (!moved) return;
    var r = pill.offsetLeft + pill.offsetWidth / 2;
    var from = { x: pill.offsetLeft, y: pill.offsetTop, w: pill.offsetWidth, h: pill.offsetHeight };
    var target = nearest(r);
    if (target === current) {
      var back = pill.animate([css(from), css(box(current))], { duration: 420, easing: 'cubic-bezier(.25, .8, .3, 1)' });
      set(box(current));
      return back;
    }
    // land on the new tab from where it was let go
    var b = box(target);
    busy = true;
    var dir = links.indexOf(target) < links.indexOf(current) ? 'back' : 'fwd';
    try { sessionStorage.setItem('evNavDir', dir); } catch (err) {}
    links.forEach(function (l) { l.classList.toggle('is-current', l === target); });
    current = target;
    set(b);
    pill.animate([css(from), css(b)], { duration: 420, easing: 'cubic-bezier(.25, .8, .3, 1)' });
    leave(target.href, dir);
  }
  nav.addEventListener('pointerup', endDrag);
  nav.addEventListener('pointercancel', endDrag);

  // coming back through the bfcache: drop the half-finished state
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    busy = false;
    document.documentElement.classList.remove('page-out', 'page-in', 'nav-swipe');
    current = links.filter(function (a) { return a.getAttribute('aria-current') === 'page'; })[0] || current;
    links.forEach(function (l) { l.classList.toggle('is-current', l === current); });
    place();
  });

  setTimeout(function () { document.documentElement.classList.remove('page-in'); }, 700);
  place();
  window.evStick = { box: box, slide: function (el, from, to) { return stick(el, from, to, true); }, set: function (el, b) { var c = css(b); for (var k in c) el.style[k] = c[k]; } };
  if (window.ResizeObserver) new ResizeObserver(place).observe(nav);
  window.addEventListener('resize', place);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
})();
