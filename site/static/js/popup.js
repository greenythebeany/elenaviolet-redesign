/* Release popup. TWO designs live here since 2026-09-16, chosen per release
 * by its popup_version:
 *
 *   V1  the popup as it was: banner, name, date, "about" clamped to three
 *       lines with a show-more (six bordered lines on the desktop, its own
 *       dialog on a phone), and the platform buttons.
 *   V2  the owner's new mockups: cover art, name and date, the TRACKLIST
 *       with a lyrics dropdown per track, the description in its own
 *       scrolling box, the buttons; one box with TRACKLIST | ABOUT tabs on
 *       a phone; the release's own colours painted as custom properties.
 *
 * Every release stays on V1 until the owner flips it in the editor, so a
 * visitor never meets a half-filled V2. open() fills whichever dialog the
 * release asks for; everything else - history, focus, closing - is shared. */
(function () {
  'use strict';

  var dataEl = document.getElementById('releases-data');
  if (!dataEl) return;

  var payload = JSON.parse(dataEl.textContent);
  var releases = payload.releases || [];
  var platforms = payload.platforms || [];

  var v1 = document.getElementById('release-popup-v1');
  var v2 = document.getElementById('release-popup');
  if (!v1 || !v2) return;

  var lastFocus = null;
  var current = null;                       // the release the popup is showing
  var dlg = null;                           // whichever dialog is showing it
  var phone = window.matchMedia('(max-width: 760px)');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function svgFor(p) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + p.icon + '"></path></svg>';
  }
  function $(root, sel) { return root.querySelector(sel); }

  // One button per platform that has a link, into the given holder.
  function renderPlatforms(rel, holder, noLinks) {
    holder.innerHTML = '';
    var shown = 0;
    platforms.forEach(function (p) {
      var url = (rel.links || {})[p.id];
      if (!url) return;                       // no link yet -> no button
      shown++;
      var a = document.createElement('a');
      a.className = 'platform';
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = p.name;
      a.setAttribute('aria-label', rel.title + ' on ' + p.name);
      a.innerHTML = svgFor(p);
      holder.appendChild(a);
    });
    noLinks.hidden = shown > 0;
  }

  /* ================= V1 ================= */

  var v1Banner = $(v1, '[data-v1-banner]');
  var v1Title = $(v1, '[data-v1-title]');
  var v1Date = $(v1, '[data-v1-date]');
  var v1About = $(v1, '[data-v1-about]');
  var v1More = $(v1, '[data-v1-more]');
  var v1Platforms = $(v1, '[data-v1-platforms]');
  var v1NoLinks = $(v1, '[data-v1-nolinks]');

  /* On a phone the V1 description opens on its own in a second dialog
     instead of expanding in place (2026-09-11). */
  var aboutDlg = document.getElementById('release-about-popup');
  var elAboutTitle = aboutDlg && $(aboutDlg, '[data-about-title]');
  var elAboutBody = aboutDlg && $(aboutDlg, '[data-about-body]');

  function aboutOnItsOwn() {
    return !!aboutDlg && phone.matches && typeof aboutDlg.showModal === 'function';
  }
  function openAbout() {
    if (!current) return;
    elAboutTitle.textContent = current.title;
    elAboutBody.textContent = current.about || '';
    elAboutBody.scrollTop = 0;
    if (!aboutDlg.open) aboutDlg.showModal();
    var x = $(aboutDlg, '[data-about-close]');
    if (x) x.focus();
  }
  function closeAbout() {
    if (aboutDlg && aboutDlg.open) aboutDlg.close();
    if (v1.open && !v1More.hidden) v1More.focus();
  }

  function v1SyncShowMore() {
    v1About.classList.remove('is-expanded');
    v1More.textContent = 'show more...';
    v1More.setAttribute('aria-expanded', 'false');
    // Only offer the toggle when the text actually overflows three lines.
    var overflows = v1About.scrollHeight - v1About.clientHeight > 2;
    v1More.hidden = !overflows;
  }

  function fillV1(rel) {
    if (rel.cover) {
      v1Banner.src = rel.cover;
      v1Banner.alt = 'Cover art for ' + rel.title;
      v1Banner.hidden = false;
    } else {
      v1Banner.hidden = true;
    }
    v1Title.textContent = rel.title;
    v1Date.textContent = rel.dateLabel;
    v1About.textContent = rel.about || '';
    renderPlatforms(rel, v1Platforms, v1NoLinks);
    // measure after layout so the clamp height is real
    requestAnimationFrame(v1SyncShowMore);
  }

  v1More.addEventListener('click', function () {
    if (aboutOnItsOwn()) { openAbout(); return; }
    var expanded = v1About.classList.toggle('is-expanded');
    v1More.textContent = expanded ? 'show less' : 'show more...';
    v1More.setAttribute('aria-expanded', String(expanded));
  });

  if (aboutDlg) {
    aboutDlg.addEventListener('click', function (e) {
      if (e.target.closest('[data-about-close]')) { closeAbout(); return; }
      if (e.target === aboutDlg) closeAbout();
    });
    aboutDlg.addEventListener('cancel', function (e) { e.preventDefault(); closeAbout(); });
  }

  /* ================= V2 ================= */

  var panel = $(v2, '[data-rp]');
  var elBanner = $(v2, '[data-popup-banner]');
  var elBgArt = $(v2, '[data-popup-bgart]');
  var elNoArt = $(v2, '[data-popup-noart]');
  var elTitle = $(v2, '[data-popup-title]');
  var elDate = $(v2, '[data-popup-date]');
  var elTracks = $(v2, '[data-popup-tracks]');
  var elAboutScroll = $(v2, '[data-popup-about-scroll]');
  var elAbout = $(v2, '[data-popup-about]');
  var elPlatforms = $(v2, '[data-popup-platforms]');
  var elNoLinks = $(v2, '[data-popup-nolinks]');
  var openTrack = null;                     // index of the track whose lyrics are open

  /* ---- colours ----
     One custom property per column, the same names popup.css reads. A value
     is written only if it is a colour literal - the server already made sure
     of that, and checking again here costs nothing. Anything unset is
     REMOVED, so a release with no colours of its own is exactly the
     stylesheet and never inherits the last release's. */
  var COLOR_VARS = {
    color_panel: '--rp-panel',
    color_title: '--rp-title',
    color_border: '--rp-border',
    color_label: '--rp-label',
    color_box: '--rp-box',
    color_track: '--rp-track',
    color_toggle: '--rp-toggle',
    color_lyrics: '--rp-lyrics',
    color_about: '--rp-about',
    color_icon: '--icon-bg',
    color_glyph: '--icon-fg',
    color_scroll: '--scroll-thumb',
    color_scroll_bg: '--scroll-track',
  };
  var HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

  function paintColors(rel) {
    var colors = rel.colors || {};
    Object.keys(COLOR_VARS).forEach(function (k) {
      var v = colors[k];
      if (v && HEX.test(v)) panel.style.setProperty(COLOR_VARS[k], v);
      else panel.style.removeProperty(COLOR_VARS[k]);
    });
  }

  /* ---- the tracklist ----
     Closed: every track on its own line, with "> [lyrics]" after any that
     has lyrics. Open: ONLY that track, with the triangle turned down, a
     "[lyrics]" tag and the lyrics under it - the owner's design, so the
     words have the whole box. The dropdown closes it and the list comes
     back. Tracks with no lyrics have no control at all rather than a dead
     one. The scroller is put back to the top on every change so an opened
     track starts at its first line. */
  /* ---- snippets ----
     A track with an audio snippet gets a speaker button after its name (and
     after the [lyrics] control, when it has one). One <audio> element for
     the whole popup: pressing a second track's speaker stops the first, and
     the button of whatever is playing turns into a stop square. Closing the
     popup stops it. The file is played as the owner uploaded it. */
  var audio = null;
  var playingIndex = null;

  function speakerSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';
  }
  function stopSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
  }
  function snippetBtn(t, i) {
    if (!t.snippet) return '';
    var on = playingIndex === i;
    return '<button type="button" class="rp__snip' + (on ? ' is-playing' : '') + '" data-snippet="' + i + '" ' +
      'aria-pressed="' + (on ? 'true' : 'false') + '" ' +
      'aria-label="' + (on ? 'Stop the snippet of ' : 'Play a snippet of ') + esc(t.title) + '" ' +
      'title="' + (on ? 'stop' : 'play snippet') + '">' + (on ? stopSvg() : speakerSvg()) + '</button>';
  }
  function stopSnippet() {
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    playingIndex = null;
  }
  function paintSnippetButtons() {
    Array.prototype.forEach.call(elTracks.querySelectorAll('[data-snippet]'), function (b) {
      var i = Number(b.getAttribute('data-snippet'));
      var on = playingIndex === i;
      b.classList.toggle('is-playing', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('title', on ? 'stop' : 'play snippet');
      b.innerHTML = on ? stopSvg() : speakerSvg();
    });
  }
  function toggleSnippet(i) {
    if (!current) return;
    var t = (current.tracks || [])[i];
    if (!t || !t.snippet) return;
    if (playingIndex === i) { stopSnippet(); paintSnippetButtons(); return; }
    stopSnippet();
    if (!audio) {
      audio = new Audio();
      audio.preload = 'auto';
      audio.addEventListener('ended', function () { playingIndex = null; paintSnippetButtons(); });
      audio.addEventListener('error', function () { playingIndex = null; paintSnippetButtons(); });
    }
    audio.src = t.snippet;
    playingIndex = i;
    paintSnippetButtons();
    var p = audio.play();
    if (p && p.catch) p.catch(function () { playingIndex = null; paintSnippetButtons(); });
  }

  function renderTracks(rel) {
    var tracks = rel.tracks || [];
    if (!tracks.length) {
      elTracks.innerHTML = '<p class="rp__empty">No tracklist yet.</p>';
      return;
    }
    var html = '';
    tracks.forEach(function (t, i) {
      if (openTrack !== null && openTrack !== i) return;
      var isOpen = openTrack === i;
      var hasLyrics = Boolean(t.lyrics && String(t.lyrics).trim());
      html += '<p class="rp__track" data-track-index="' + i + '">' +
        esc(t.n) + '. ' + esc(t.title || 'Untitled') +
        (hasLyrics
          ? '<button type="button" class="rp__trackBtn" data-track-toggle="' + i + '" ' +
              'aria-expanded="' + (isOpen ? 'true' : 'false') + '" ' +
              'aria-label="' + (isOpen ? 'Hide' : 'Show') + ' lyrics for ' + esc(t.title) + '">' +
              (isOpen ? '<i aria-hidden="true">▼</i>' : '<i aria-hidden="true">▶</i>[lyrics]') +
            '</button>'
          : '') +
        snippetBtn(t, i) +
        '</p>';
      if (isOpen) {
        html += '<p class="rp__lyricsTag" aria-hidden="true">[lyrics]</p>' +
                '<div class="rp__lyrics" data-track-lyrics>' + esc(t.lyrics) + '</div>';
      }
    });
    elTracks.innerHTML = html;
    elTracks.scrollTop = 0;
  }

  elTracks.addEventListener('click', function (e) {
    var snip = e.target.closest('[data-snippet]');
    if (snip) { toggleSnippet(Number(snip.getAttribute('data-snippet'))); return; }
    var btn = e.target.closest('[data-track-toggle]');
    if (!btn || !current) return;
    var i = Number(btn.getAttribute('data-track-toggle'));
    openTrack = openTrack === i ? null : i;
    renderTracks(current);
    // keep the keyboard where it was: on the same track's control
    var again = elTracks.querySelector('[data-track-toggle="' + i + '"]');
    if (again) again.focus();
  });

  /* ---- the phone's tabs ----
     One box, two panes; the class on the panel picks which one is showing
     and popup.css hides the other under 760px. On the desktop both boxes
     are always drawn and the class changes nothing. */
  var tabs = v2.querySelectorAll('[data-rp-tab]');

  function showTab(name) {
    panel.classList.toggle('rp--about', name === 'about');
    Array.prototype.forEach.call(tabs, function (t) {
      var on = t.getAttribute('data-rp-tab') === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  Array.prototype.forEach.call(tabs, function (t) {
    t.addEventListener('click', function () { showTab(t.getAttribute('data-rp-tab')); });
  });

  /* The description is simply in its box, whole, and the box scrolls when
     there is more than it holds. The owner dropped "show more" from this
     design on 2026-09-16. */
  function fillV2(rel) {
    openTrack = null;
    stopSnippet();
    paintColors(rel);
    if (rel.cover) {
      elBanner.src = rel.cover;
      elBanner.alt = 'Cover art for ' + rel.title;
      elBanner.hidden = false;
      elNoArt.hidden = true;
      elBgArt.src = rel.cover;              // the same file, blurred, behind everything
      elBgArt.hidden = false;
    } else {
      elBanner.removeAttribute('src');
      elBanner.hidden = true;
      elNoArt.hidden = false;
      elBgArt.removeAttribute('src');
      elBgArt.hidden = true;
    }
    elTitle.textContent = rel.title;
    elDate.textContent = rel.dateLabel;
    elAbout.textContent = rel.about || '';
    elAboutScroll.scrollTop = 0;
    renderTracks(rel);
    renderPlatforms(rel, elPlatforms, elNoLinks);
    // A release with no tracklist but a description opens on the words.
    showTab(!(rel.tracks && rel.tracks.length) && rel.about ? 'about' : 'tracks');
  }

  /* ================= shared ================= */

  var MUSIC_PATH = '/music';

  function showDialog(d) {
    if (d.open) return;
    if (typeof d.showModal === 'function') d.showModal();
    else { d.hidden = false; d.setAttribute('open', ''); }
  }
  function hideDialog(d) {
    if (!d) return;
    if (typeof d.close === 'function') { if (d.open) d.close(); }
    else { d.hidden = true; d.removeAttribute('open'); }
  }

  function open(id, opts) {
    var rel = releases.find(function (r) { return String(r.id) === String(id); });
    if (!rel) return;
    current = rel;

    // An opened release gets its own address so it can be linked and shared.
    if (!(opts && opts.fromHistory) && rel.slug) {
      history.pushState({ releaseId: rel.id }, '', MUSIC_PATH + '/' + rel.slug);
    }

    if (!dlg) lastFocus = document.activeElement;
    // CD close-up (cd.js) replaces both popup designs when present
    if (window.evCD) {
      dlg = window.evCD.dialog;
      window.evCD.open(rel);
      document.documentElement.classList.add('popup-open');
      return;
    }
    var want = rel.version === 2 ? v2 : v1;
    // Switching designs between two releases (back/forward): close the other.
    if (dlg && dlg !== want) { hideDialog(aboutDlg); hideDialog(dlg); }
    dlg = want;

    if (dlg === v2) fillV2(rel); else fillV1(rel);
    showDialog(dlg);
    // The page behind is blurred - see .popup-open in popup.css.
    document.documentElement.classList.add('popup-open');

    var close = $(dlg, '[data-popup-close]');
    if (close) close.focus();
  }

  function close(opts) {
    stopSnippet();
    if (window.evCD && dlg === window.evCD.dialog) {
      window.evCD.close();
      dlg = null;
      document.documentElement.classList.remove('popup-open');
      if (!(opts && opts.fromHistory) && location.pathname !== MUSIC_PATH) {
        history.pushState({}, '', MUSIC_PATH);
      }
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
      return;
    }
    hideDialog(aboutDlg);                     // the V1 description rides on top
    hideDialog(dlg);
    dlg = null;
    document.documentElement.classList.remove('popup-open');
    if (!(opts && opts.fromHistory) && location.pathname !== MUSIC_PATH) {
      history.pushState({}, '', MUSIC_PATH);
    }
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  [v1, v2].forEach(function (d) {
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-popup-close]')) { close(); return; }
      if (e.target === d) close();            // click the backdrop
    });
    d.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
  });

  /* A cover opens its own release only when it is already centred; otherwise
     the carousel takes the click and brings it in first.

     Signed in, this used to do nothing at all - the whole listener bailed out
     in admin mode, on the assumption that a click on a cover meant "edit".
     The owner asked on 2026-08-26 to be able to see the popup the way a
     visitor does, so the gate is now on the CONTROL rather than on the mode:
     the "..." handle edits, the cover itself opens. The add-tile is skipped
     too - it has no release behind it to open. */
  document.addEventListener('click', function (e) {
    var cover = e.target.closest('.cover');
    if (!cover) return;
    if (!cover.classList.contains('is-active')) return;
    if (e.target.closest('[data-admin-edit], [data-edit-release], [data-new-release]')) return;
    if (!cover.getAttribute('data-id')) return;
    e.preventDefault();
    open(cover.getAttribute('data-id'));
  });

  // Back/forward move between the release and the bare music page.
  window.addEventListener('popstate', function (e) {
    var id = e.state && e.state.releaseId;
    if (id) open(id, { fromHistory: true });
    else close({ fromHistory: true });
  });

  // Arrived on /music/<slug>: the server already centred that cover, so just
  // show its popup without pushing another history entry.
  var initial = v2.getAttribute('data-open-release');
  if (initial) {
    history.replaceState({ releaseId: Number(initial) }, '', location.pathname);
    open(initial, { fromHistory: true });
  }

  window.evPopup = { open: open, close: close, showTab: showTab, openAbout: openAbout, closeAbout: closeAbout };
})();
