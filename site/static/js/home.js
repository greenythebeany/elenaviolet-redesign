/* Home panel: stepping between posts, and each post's "show more...".
 *
 * The page used to carry one panel. From 2026-08-26 it carries every post,
 * one .feature per post, all of them rendered server-side and all but the
 * first wearing `hidden`. Moving between them is a class swap, not a fetch:
 * the whole point of rendering them together is that a visitor pressing the
 * arrow gets the next post instantly and offline-ish, and that a share card
 * still describes the first one.
 *
 * "show more..." appears only when that slide's copy actually overflows its
 * box - the same rule as the release popup, so a short announcement never
 * shows a dead control - and opens the whole announcement in the same
 * <dialog> shell the release popup uses.
 */
(function () {
  'use strict';

  var deck = document.querySelector('[data-deck]');
  if (!deck) return;

  var slides = [].slice.call(deck.querySelectorAll('[data-slide]'));
  if (!slides.length) return;
  var popups = [].slice.call(deck.querySelectorAll('[data-feature-popup]'));
  var index = 0;

  function popupFor(i) {
    for (var p = 0; p < popups.length; p++) {
      if (popups[p].getAttribute('data-feature-popup') === String(i)) return popups[p];
    }
    return null;
  }

  /* ---------------- "show more..." ---------------- */

  function overflowing(copy) {
    // scrollHeight vs clientHeight is the honest test: the box is centred with
    // `safe center`, so overflow is real overflow and not just a tall child.
    return copy.scrollHeight - copy.clientHeight > 1;
  }

  /* Only the visible slide can be measured. A hidden one has no layout at all,
     so scrollHeight and clientHeight are both 0 and every "show more" would be
     hidden forever - which is why this runs on every slide change and not once
     at startup. */
  function syncMore(slide) {
    var copy = slide.querySelector('[data-feature-copy]');
    var more = slide.querySelector('[data-feature-more]');
    if (!copy || !more) return;
    more.hidden = !overflowing(copy);
  }

  function closePopup(dlg, back) {
    if (!dlg) return;
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
    // Focus goes back to the control that opened it, or it lands on <body>
    // and a keyboard reader loses its place in the page.
    try { if (back) back.focus(); } catch (e) { /* it may have been re-hidden */ }
  }

  // `dlg.evOpener` is the button that opened it, remembered so focus can go
  // back there on close. It is a property on the element rather than a
  // variable up here because there is one dialog per slide.
  popups.forEach(function (dlg) {
    var closeBtn = dlg.querySelector('[data-feature-popup-close]');
    if (closeBtn) closeBtn.addEventListener('click', function () { closePopup(dlg, dlg.evOpener); });
    // Esc fires `cancel`; letting it run its default would close without the
    // focus being handed back.
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); closePopup(dlg, dlg.evOpener); });
    // Clicking the backdrop. The dialog element fills the viewport and the
    // panel sits inside it, so a click whose target IS the dialog is a click
    // outside the panel.
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closePopup(dlg, dlg.evOpener); });
  });

  deck.addEventListener('click', function (e) {
    var more = e.target.closest && e.target.closest('[data-feature-more]');
    if (!more) return;
    var slide = more.closest('[data-slide]');
    var dlg = popupFor(Number(slide.getAttribute('data-slide')));
    if (!dlg) return;
    dlg.evOpener = more;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  });

  /* ---------------- stepping between posts ---------------- */

  function show(next) {
    if (next < 0 || next >= slides.length || next === index) return;
    // Whatever was open belonged to the slide being left.
    closePopup(popupFor(index), null);
    slides[index].hidden = true;
    index = next;
    slides[index].hidden = false;
    syncMore(slides[index]);
    // The panels are identical shells, so a reader who has just pressed
    // "next" gets no visual confirmation from the chrome. Say it out loud.
    if (live) live.textContent = 'Post ' + (index + 1) + ' of ' + slides.length;
  }

  var live = null;
  if (slides.length > 1) {
    live = document.createElement('p');
    live.className = 'visually-hidden';
    live.setAttribute('aria-live', 'polite');
    deck.appendChild(live);
  }

  deck.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    if (e.target.closest('[data-slide-next]')) { e.preventDefault(); show(index + 1); return; }
    if (e.target.closest('[data-slide-prev]')) { e.preventDefault(); show(index - 1); }
  });

  /* Swipe, which is the only way through on a phone - the arrows are hidden
     there (see home.css).

     ON THE DOCUMENT, not on the deck. The panel is a fixed box in the middle
     of a full-screen illustration, so most of a phone screen is not inside it
     - and a swipe that has to start on the panel is a swipe most people will
     miss. The page does not scroll, so there is nothing else for the gesture
     to mean.

     Touch, not pointer events: a pointermove on a page that also scrolls is a
     fight with the browser's own gesture handling. The threshold and the
     ratio between the two axes are what stop a vertical drag or a
     tap-with-a-wobble from counting as a swipe. */
  var startX = 0, startY = 0, tracking = false;
  document.addEventListener('touchstart', function (e) {
    if (slides.length < 2 || e.touches.length !== 1) { tracking = false; return; }
    // A swipe that starts on the media must not fight an embedded player's
    // own gestures.
    if (e.target.closest &&
        e.target.closest('iframe, video, dialog, .adminbar, .nav__panel')) { tracking = false; return; }
    tracking = true;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });

  /* The browser's own back-navigation gesture is a horizontal overscroll of
     the document, and this page has nothing that scrolls - so without this
     EVERY rightward swipe navigated away instead of going to the previous
     post. Caught by test:home, which found itself on about:blank halfway
     through the run.

     `passive: false` is what makes preventDefault() work at all; a touchmove
     listener is passive by default. It only fires while a swipe is actually
     being tracked and only once the gesture is clearly horizontal, so a
     vertical drag is still the browser's. */
  document.addEventListener('touchmove', function (e) {
    if (!tracking || e.touches.length !== 1) return;
    var dx = e.touches[0].clientX - startX;
    var dy = e.touches[0].clientY - startY;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) e.preventDefault();
  }, { passive: false });

  document.addEventListener('touchend', function (e) {
    if (!tracking) return;
    tracking = false;
    var t = e.changedTouches[0];
    var dx = t.clientX - startX;
    var dy = t.clientY - startY;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    show(dx < 0 ? index + 1 : index - 1);
  }, { passive: true });

  // Left/right also work from the keyboard, but only when the focus is not in
  // something that wants those keys for itself.
  document.addEventListener('keydown', function (e) {
    if (slides.length < 2) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var a = document.activeElement;
    if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.nodeName))) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
  });

  syncMore(slides[0]);
  // Fonts land after first paint and change the wrap, so re-measure once they do.
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { syncMore(slides[index]); });
  }
  window.addEventListener('resize', function () { syncMore(slides[index]); });
})();
