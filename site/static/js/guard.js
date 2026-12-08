/* Two input guards the owner asked for on 2026-08-26, on every page.
 *
 *   1. Ctrl + scroll wheel must not zoom the page. The site is a fixed scene
 *      composed against an illustration - the panel, the carousel and the
 *      background art are all sized off the viewport - and a browser zoom
 *      rescales the type and the assets out of that composition.
 *
 *   2. Right-click must not open the context menu, so "inspect element" is
 *      not one click away for somebody who does not know the keyboard
 *      shortcut.
 *
 * NEITHER IS A SECURITY CONTROL, and it is worth being blunt about that
 * because it is the kind of thing that gets mistaken for one. F12 and
 * Ctrl+Shift+I still open devtools; those are chrome-level shortcuts a page
 * cannot cancel. Zoom from the keyboard (Ctrl +/-/0) and from the browser
 * menu still works, and it is deliberately left alone: it is the only way
 * somebody who needs larger text can get it, and taking that away would make
 * the site unusable for them rather than merely inconvenient. Everything the
 * page serves is still readable in "view source".
 */
(function () {
  'use strict';

  /* Zoom. `passive: false` is the whole point - a wheel listener defaults to
     passive in every current browser and a passive listener's
     preventDefault() is ignored, silently. Capture, so this runs before the
     carousel's own wheel handler; it does not stop propagation, so an
     ordinary scroll reaches that handler untouched. */
  window.addEventListener('wheel', function (e) {
    if (e.ctrlKey) e.preventDefault();
  }, { passive: false, capture: true });

  // Safari's pinch on a trackpad is not a ctrl-wheel; it is these.
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (name) {
    document.addEventListener(name, function (e) { e.preventDefault(); }, { passive: false });
  });

  /* The context menu.

     Editable fields keep theirs. On the public pages there are none, so this
     changes nothing for a visitor - but the admin editor is full of them, and
     an owner who cannot right-click to paste into their own announcement box
     would be the first casualty of this feature. */
  function editable(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      var tag = n.nodeName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (n.isContentEditable) return true;
    }
    return false;
  }

  document.addEventListener('contextmenu', function (e) {
    if (editable(e.target)) return;
    e.preventDefault();
  });
})();
