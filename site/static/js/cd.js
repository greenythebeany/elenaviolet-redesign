/* CD jewel cases.
 *
 *  1. Turns every carousel cover into a 3D jewel case (.jc).
 *  2. #cd-view: the close-up. Opening a release flies its case out of the
 *     ring to the left, the lid swings open on its hinge, and the info sits
 *     in a glass panel on the right: tracks, lyrics, Elena's note, links.
 *     If the release has a preview it starts playing and the disc spins up
 *     like a record (and coasts down when paused). Drag the case to tilt it.
 *
 * popup.js still owns routing (/music/<slug>, back/forward, Esc) and calls
 * evCD.open / evCD.close.
 */
(function () {
  'use strict';

  var dataEl = document.getElementById('releases-data');
  if (!dataEl) return;
  var DATA;
  try { DATA = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var RELEASES = DATA.releases || [];
  var PLATFORMS = DATA.platforms || [];
  var ARTIST = 'Elena Violet';

  var ICON = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.6-6.8c.6-.4.6-1.4 0-1.8L9.6 4.3C8.9 3.9 8 4.4 8 5.2z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.2" height="15" rx="1.3"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.3"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3.5v11.3a3.2 3.2 0 11-2-3V7.2l-8 1.7v8.4a3.2 3.2 0 11-2-3V6.4c0-.5.3-.9.8-1l10-2.1c.6-.1 1.2.3 1.2 1z"/></svg>'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function kind(rel) {
    var n = (rel.tracks || []).length;
    return n <= 1 ? 'Single' : n <= 6 ? 'EP' : 'Album';
  }
  function cssUrl(u) { return 'url("' + String(u || '').replace(/"/g, '%22') + '")'; }
  function fmt(t) {
    if (!isFinite(t) || t < 0) return '0:00';
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* ---------------- the case ---------------- */

  function sides(title) {
    return '<span class="jc__side jc__side--l"><span class="jc__spine">' + esc(ARTIST + '  •  ' + title) + '</span></span>' +
      '<span class="jc__side jc__side--r"></span>' +
      '<span class="jc__side jc__side--t"></span>' +
      '<span class="jc__side jc__side--b"></span>';
  }

  // carousel: wrap the existing <img> in a closed case
  Array.prototype.forEach.call(document.querySelectorAll('.cover'), function (c) {
    var art = c.querySelector('.cover__art');
    var jc = document.createElement('span');
    jc.className = 'jc';
    jc.innerHTML =
      '<span class="jc__face jc__front"><span class="jc__hinge"></span><span class="jc__glare"></span></span>' +
      sides(c.getAttribute('data-title') || '');
    var front = jc.querySelector('.jc__front');
    if (art) { art.loading = 'eager'; art.classList.add('jc__art'); front.insertBefore(art, front.querySelector('.jc__glare')); }
    c.insertBefore(jc, c.querySelector('.cover__meta'));
  });

  /* ---------------- close-up ---------------- */

  var dlg = document.createElement('dialog');
  dlg.className = 'popup cdv-dlg';
  dlg.id = 'cd-view';
  dlg.innerHTML =
    '<div class="cdv">' +
      '<div class="cdv__left">' +
        '<div class="cdv__fly"><div class="cdv__spin"><span class="jc jc--open"></span></div></div>' +
      '</div>' +
      '<aside class="cdv__panel">' +
        '<button class="cdv__close" type="button" data-cd="close" aria-label="Close">' + ICON.close + '</button>' +
        '<p class="cdv__kicker"></p>' +
        '<h2 class="cdv__title"></h2>' +
        '<p class="cdv__by">' + ARTIST + '</p>' +
        '<div class="cdv__preview" hidden>' +
          '<button class="cdv__play" type="button" data-cd="play" aria-label="Play preview">' + ICON.play + '</button>' +
          '<div class="cdv__pv">' +
            '<span class="cdv__pvTitle"></span>' +
            '<div class="cdv__bar"><div class="cdv__fill"></div><input class="cdv__seek" type="range" min="0" max="1000" value="0" aria-label="Seek preview"></div>' +
            '<div class="cdv__times"><span class="cdv__cur">0:00</span><span class="cdv__dur">0:00</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="cdv__tabs" role="tablist"><span class="cdv__tabPill" aria-hidden="true"></span>' +
          '<button type="button" role="tab" data-tab="tracks" aria-selected="true">Tracks</button>' +
          '<button type="button" role="tab" data-tab="lyrics" aria-selected="false">Lyrics</button>' +
          '<button type="button" role="tab" data-tab="note" aria-selected="false">Elena’s note</button>' +
        '</div>' +
        '<div class="cdv__body">' +
          '<div class="cdv__pane" data-pane="tracks" role="tabpanel"></div>' +
          '<div class="cdv__pane" data-pane="lyrics" role="tabpanel" hidden></div>' +
          '<div class="cdv__pane" data-pane="note" role="tabpanel" hidden></div>' +
        '</div>' +
        '<div class="cdv__listen"><span>Listen on</span><div class="cdv__links"></div></div>' +
      '</aside>' +
    '</div>';
  document.body.appendChild(dlg);

  function $(s) { return dlg.querySelector(s); }
  var stage = $('.cdv'), fly = $('.cdv__fly'), spin = $('.cdv__spin'), big = $('.jc');
  var panel = $('.cdv__panel');
  var el = {
    kicker: $('.cdv__kicker'), title: $('.cdv__title'), preview: $('.cdv__preview'), play: $('.cdv__play'),
    pvTitle: $('.cdv__pvTitle'), fill: $('.cdv__fill'), seek: $('.cdv__seek'), cur: $('.cdv__cur'), dur: $('.cdv__dur'),
    tracks: $('[data-pane="tracks"]'), lyrics: $('[data-pane="lyrics"]'), note: $('[data-pane="note"]'),
    listen: $('.cdv__listen'), links: $('.cdv__links')
  };
  var audio = new Audio();
  audio.preload = 'metadata';

  var rel = null, source = null, tIdx = 0, timers = [], closing = false;
  var tilt = { x: 0, y: 0 };

  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  function build(r) {
    var tracks = r.tracks || [];
    big.innerHTML =
      // tray: back + inside, with the disc on its hub
      '<span class="jc__face jc__back"><span class="jc__backArt" style="--art:' + esc(cssUrl(r.cover)) + '"></span></span>' +
      '<span class="jc__tray"><span class="jc__hub"></span></span>' +
      '<span class="jc__disc"><span class="jc__discFace" style="--art:' + esc(cssUrl(r.cover)) + '"></span><span class="jc__discSheen"></span></span>' +
      sides(r.title) +
      // lid: cover outside, booklet inside, hinged on the left
      '<span class="jc__lid">' +
        '<span class="jc__face jc__lidOut"><span class="jc__hinge"></span>' +
          '<img class="jc__art" src="' + esc(r.cover) + '" alt="Cover art for ' + esc(r.title) + '"><span class="jc__glare"></span></span>' +
        '<span class="jc__face jc__lidIn" style="--art:' + esc(cssUrl(r.cover)) + '">' +
          '<span class="jc__booklet"><b>' + esc(r.title) + '</b><i>' + esc(ARTIST) + '</i></span></span>' +
      '</span>';

    el.kicker.textContent = kind(r) + ' · ' + (r.dateLabel || (r.date || '').slice(0, 4)) +
      (tracks.length > 1 ? ' · ' + tracks.length + ' songs' : '');
    el.title.textContent = r.title;

    el.tracks.innerHTML = '<ol class="cdv__list">' + tracks.map(function (t, i) {
      return '<li><button type="button" class="cdv__track" data-track="' + i + '">' +
        '<b>' + (t.n || i + 1) + '</b><span>' + esc(t.title) + '</span>' +
        (t.snippet ? '<em class="cdv__chip">' + ICON.play + 'Preview</em>' : '') +
        (t.lyrics ? '<em class="cdv__chip cdv__chip--lyr">' + ICON.note + 'Lyrics</em>' : '') +
        '</button></li>';
    }).join('') + '</ol>';

    el.note.innerHTML = r.about
      ? '<div class="cdv__note">' + esc(r.about.replace(/\r\n/g, '\n')) + '</div><p class="cdv__sign">— elena</p>'
      : '<p class="cdv__none">Elena hasn’t written about this one yet.</p>';

    tIdx = Math.max(0, tracks.findIndex(function (t) { return t.lyrics; }));
    paintLyrics();

    el.links.innerHTML = '';
    PLATFORMS.forEach(function (p) {
      var url = (r.links || {})[p.id];
      if (!url) return;
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.title = p.name;
      a.setAttribute('aria-label', r.title + ' on ' + p.name);
      a.style.setProperty('--brand', p.color || 'rgba(255,255,255,.2)');
      a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + p.icon + '"></path></svg>';
      el.links.appendChild(a);
    });
    el.listen.hidden = !el.links.children.length;

    var si = tracks.findIndex(function (t) { return t.snippet; });
    el.preview.hidden = si < 0;
    audio.pause();
    if (si >= 0) {
      audio.src = tracks[si].snippet;
      el.pvTitle.textContent = tracks[si].title + ' — preview';
    } else audio.removeAttribute('src');
    paintPlay(); paintProgress();
    setTab('tracks');
    [el.tracks, el.lyrics, el.note].forEach(function (p) { p.scrollTop = 0; });
  }

  function paintLyrics() {
    var tracks = rel.tracks || [];
    var t = tracks[tIdx];
    if (!t) { el.lyrics.innerHTML = '<p class="cdv__none">No songs listed.</p>'; return; }
    var nav = '<div class="cdv__lyrNav">' +
      (tracks.length > 1 ? '<button type="button" data-lyr="-1" aria-label="Previous song"' + (tIdx <= 0 ? ' disabled' : '') + '>‹</button>' : '') +
      '<span>' + esc((tracks.length > 1 ? (t.n || tIdx + 1) + '. ' : '') + t.title) + '</span>' +
      (tracks.length > 1 ? '<button type="button" data-lyr="1" aria-label="Next song"' + (tIdx >= tracks.length - 1 ? ' disabled' : '') + '>›</button>' : '') +
      '</div>';
    el.lyrics.innerHTML = nav + (t.lyrics
      ? '<div class="cdv__lyr">' + t.lyrics.replace(/\r\n/g, '\n').split('\n').map(function (l) {
          return l.trim() ? '<p>' + esc(l) + '</p>' : '<p class="gap"></p>';
        }).join('') + '</div>'
      : '<p class="cdv__none">No lyrics for this song yet.</p>');
    el.lyrics.scrollTop = 0;
  }

  // the selected-tab pill sticks and stretches across, like the top nav
  function tabPill(animate) {
    var pill = dlg.querySelector('.cdv__tabPill');
    var on = dlg.querySelector('.cdv__tabs [aria-selected="true"]');
    var S = window.evStick;
    if (!pill || !on || !S || !on.offsetWidth) return;
    var to = S.box(on);
    var from = { x: pill.offsetLeft, y: pill.offsetTop, w: pill.offsetWidth, h: pill.offsetHeight };
    if (animate && from.w && Math.abs(from.x - to.x) > 1) S.slide(pill, from, to);
    else S.set(pill, to);
  }

  function setTab(name) {
    var was = dlg.querySelector('.cdv__tabs [aria-selected="true"]');
    var same = was && was.getAttribute('data-tab') === name;
    Array.prototype.forEach.call(dlg.querySelectorAll('.cdv__tabs [data-tab]'), function (b) {
      b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === name));
    });
    Array.prototype.forEach.call(dlg.querySelectorAll('.cdv__pane'), function (p) {
      p.hidden = p.getAttribute('data-pane') !== name;
    });
    if (!same) tabPill(dlg.open);
  }

  /* ---------------- record-style spin ---------------- */

  var disc = { a: 0, v: 0, raf: 0, t: 0 };
  var RPM_DEG = 90;                        // deg/s at full speed (~15 rpm)
  function spinLoop(now) {
    var dt = Math.min(0.05, (now - (disc.t || now)) / 1000);
    disc.t = now;
    var target = audio.paused ? 0 : RPM_DEG;
    // spin-up is quick, coasting down is slow, like a platter
    disc.v += (target - disc.v) * (target > disc.v ? 3.2 : 1.1) * dt;
    if (target === 0 && disc.v < 0.5) disc.v = 0;
    disc.a = (disc.a + disc.v * dt) % 360;
    var face = big.querySelector('.jc__discFace');
    if (face) face.style.transform = 'rotate(' + disc.a.toFixed(2) + 'deg)';
    if (disc.v > 0 || !audio.paused) disc.raf = requestAnimationFrame(spinLoop);
    else { disc.raf = 0; disc.t = 0; }
  }
  function kickSpin() { if (!disc.raf) { disc.t = 0; disc.raf = requestAnimationFrame(spinLoop); } }

  /* ---------------- preview audio ---------------- */

  function paintPlay() {
    var on = !audio.paused;
    el.play.innerHTML = on ? ICON.pause : ICON.play;
    el.play.setAttribute('aria-label', on ? 'Pause preview' : 'Play preview');
    stage.classList.toggle('is-playing', on);
  }
  function paintProgress() {
    var p = audio.duration ? audio.currentTime / audio.duration : 0;
    el.fill.style.width = (p * 100).toFixed(2) + '%';
    if (!el.seek._drag) el.seek.value = Math.round(p * 1000);
    el.cur.textContent = fmt(audio.currentTime);
    el.dur.textContent = fmt(audio.duration);
  }
  function playPreview() {
    if (!audio.src) return;
    var p = audio.play();
    if (p && p.catch) p.catch(paintPlay);
  }
  audio.addEventListener('play', function () { paintPlay(); kickSpin(); });
  audio.addEventListener('pause', paintPlay);
  audio.addEventListener('ended', function () { paintPlay(); audio.currentTime = 0; });
  audio.addEventListener('timeupdate', paintProgress);
  audio.addEventListener('loadedmetadata', paintProgress);
  el.seek.addEventListener('input', function () {
    el.seek._drag = true;
    el.fill.style.width = (el.seek.value / 10) + '%';
  });
  el.seek.addEventListener('change', function () {
    el.seek._drag = false;
    if (audio.duration) audio.currentTime = (el.seek.value / 1000) * audio.duration;
  });

  /* ---------------- tilt ---------------- */

  function applyTilt() {
    spin.style.setProperty('--rx', tilt.x.toFixed(2) + 'deg');
    spin.style.setProperty('--ry', tilt.y.toFixed(2) + 'deg');
    big.style.setProperty('--gl', (0.5 + Math.sin(tilt.y * Math.PI / 180) * 0.45).toFixed(3));
  }
  function setTilt(x, y) { tilt.x = x; tilt.y = y; applyTilt(); }
  var REST = { x: 8, y: 18 };              // resting pose: lid open, turned a little to the panel

  /* ---------------- fly between ring and close-up ---------------- */

  function flyFrom(rect, done, back) {
    fly.style.transition = 'none';
    fly.style.transform = 'none';
    var t = fly.getBoundingClientRect();
    var dx = (rect.left + rect.width / 2) - (t.left + t.width / 2);
    var dy = (rect.top + rect.height / 2) - (t.top + t.height / 2);
    var away = 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(' + (rect.width / t.width) + ')';
    if (!back) fly.style.transform = away;
    void fly.offsetWidth;
    fly.style.transition = back
      ? 'transform 720ms cubic-bezier(.5, 0, .3, 1)'
      : 'transform 1000ms cubic-bezier(.2, .95, .25, 1.04)';
    fly.style.transform = back ? away : 'none';
    if (done) later(done, back ? 720 : 1000);
  }

  /* Idle tour of the panel: Tracks -> Lyrics after 5s -> Elena's note 3s later.
     Any touch, click, scroll or key inside the panel stops it for this opening. */
  var tour = [];
  function tourStop() { tour.forEach(clearTimeout); tour = []; }
  function tourStart() {
    tourStop();
    tour.push(setTimeout(function () {
      setTab('lyrics');
      tour.push(setTimeout(function () { setTab('note'); }, 3000));
    }, 5000));
  }
  ['pointerdown', 'wheel', 'keydown', 'touchstart'].forEach(function (t) {
    $('.cdv__panel').addEventListener(t, tourStop, { passive: true });
  });

  function open(r) {
    clearTimers();
    closing = false;
    rel = r;
    disc.a = 0; disc.v = 0;
    build(r);
    stage.classList.remove('is-open', 'is-in', 'is-closing');
    spin.style.transition = 'none';
    setTilt(0, 0);
    void spin.offsetWidth;
    spin.style.transition = '';

    source = document.querySelector('.cover[data-id="' + r.id + '"]');
    if (!dlg.open) dlg.showModal();
    var jc = source && source.querySelector('.jc');
    var rect = jc && jc.getBoundingClientRect();
    if (source) source.classList.add('is-out');
    if (rect && rect.width) flyFrom(rect);
    requestAnimationFrame(function () { stage.classList.add('is-in'); });
    later(function () { stage.classList.add('is-open'); setTilt(REST.x, REST.y); }, 700);
    // the click that opened this is a user gesture, so autoplay is allowed
    later(function () { playPreview(); }, 1150);
    tourStart();
    tabPill(false);
    $('.cdv__close').focus({ preventScroll: true });
  }

  function close() {
    if (!dlg.open || closing) return;
    closing = true;
    clearTimers();
    tourStop();
    audio.pause();
    stage.classList.add('is-closing');
    stage.classList.remove('is-open', 'is-in');
    setTilt(0, 0);
    var jc = source && source.querySelector('.jc');
    var rect = jc && jc.getBoundingClientRect();
    function end() {
      dlg.close();
      stage.classList.remove('is-closing');
      fly.style.transition = 'none';
      fly.style.transform = 'none';
      if (source) source.classList.remove('is-out');
      closing = false;
    }
    later(function () {
      if (rect && rect.width) flyFrom(rect, end, true); else end();
    }, 440);                                // let the lid shut first
  }

  /* ---------------- input ---------------- */

  var drag = null;
  var left = $('.cdv__left');
  left.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, rx: tilt.x, ry: tilt.y, moved: false, onCase: !!e.target.closest('.jc') };
  });
  left.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      stage.classList.add('is-dragging');
      try { left.setPointerCapture(drag.id); } catch (err) { /* ignore */ }
    }
    setTilt(Math.max(-30, Math.min(40, drag.rx - dy * 0.3)), Math.max(-60, Math.min(80, drag.ry + dx * 0.35)));
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag; drag = null;
    stage.classList.remove('is-dragging');
    if (d.moved) { setTilt(REST.x, REST.y); return; }
    if (d.onCase && !el.preview.hidden) { if (audio.paused) playPreview(); else audio.pause(); return; }
    if (!d.onCase && e.type === 'pointerup' && window.evPopup) window.evPopup.close();
  }
  left.addEventListener('pointerup', endDrag);
  left.addEventListener('pointercancel', endDrag);

  dlg.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cd]');
    if (b) {
      var a = b.getAttribute('data-cd');
      if (a === 'close' && window.evPopup) window.evPopup.close();
      else if (a === 'play') { if (audio.paused) playPreview(); else audio.pause(); }
      return;
    }
    var tab = e.target.closest('.cdv__tabs [data-tab]');
    if (tab) { setTab(tab.getAttribute('data-tab')); return; }
    var tr = e.target.closest('[data-track]');
    if (tr) {
      tIdx = +tr.getAttribute('data-track');
      paintLyrics(); setTab('lyrics');
      if (rel.tracks[tIdx].snippet && audio.paused) playPreview();
      return;
    }
    var nav = e.target.closest('[data-lyr]');
    if (nav) {
      var n = tIdx + (+nav.getAttribute('data-lyr'));
      if (n >= 0 && n < rel.tracks.length) { tIdx = n; paintLyrics(); }
      return;
    }
    if (e.target === dlg && window.evPopup) window.evPopup.close();
  });

  dlg.addEventListener('cancel', function (e) {
    e.preventDefault();
    if (window.evPopup) window.evPopup.close();
  });

  window.evCD = { dialog: dlg, open: open, close: close };

  /* deep link: /music/<slug> */
  var m = location.pathname.match(/^\/music\/([^\/]+)\/?$/);
  if (m) {
    var target = RELEASES.find(function (r) { return r.slug === decodeURIComponent(m[1]); });
    if (target) {
      window.addEventListener('load', function () {
        var covers = Array.prototype.slice.call(document.querySelectorAll('.cover'));
        var i = covers.findIndex(function (c) { return c.getAttribute('data-id') === String(target.id); });
        if (i >= 0 && window.evCarousel) window.evCarousel.goTo(i);
        history.replaceState({ releaseId: target.id }, '', location.pathname);
        setTimeout(function () { if (window.evPopup) window.evPopup.open(target.id, { fromHistory: true }); }, 1400);
      });
    }
  }
})();
