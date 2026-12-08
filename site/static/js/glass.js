/* Liquid Glass runtime.
 *   - tags glass surfaces with .lg and a .lg-sheen child (specular layer)
 *   - Chromium: builds a per-element SVG displacement filter (edge lensing
 *     + RGB fringe) from a rounded-rect SDF, exposed as --lg-filter
 *   - pointer-tracked highlight via --mx / --my
 */
(function () {
  'use strict';

  var SELECTORS = [
    '.nav', '.navtoggle__box', '.feature', '.platform', '.social',
    '.feature__nav', '.carousel__hint', '.popup__panel', '.popup__close', '.footer'
  ].join(',');

  var NS = 'http://www.w3.org/2000/svg';
  var brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
  var refract = brands.some(function (b) { return b.brand === 'Chromium'; });
  if (refract) document.documentElement.classList.add('lg-refract');

  var defs, uid = 0;
  function ensureDefs() {
    if (defs) return defs;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    defs = document.createElementNS(NS, 'defs');
    svg.appendChild(defs);
    document.body.appendChild(svg);
    return defs;
  }

  // Map: R/G = inward normal * lens falloff inside the bezel (samples stay inside
  // the backdrop).
  function makeMap(w, h, radius, bezel) {
    var k = Math.min(1, 384 / Math.max(w, h));
    var mw = Math.max(2, Math.round(w * k)), mh = Math.max(2, Math.round(h * k));
    var r = radius * k, b = Math.max(1, bezel * k);
    var c = document.createElement('canvas');
    c.width = mw; c.height = mh;
    var ctx = c.getContext('2d');
    var img = ctx.createImageData(mw, mh), d = img.data;
    var hw = mw / 2, hh = mh / 2;
    for (var y = 0; y < mh; y++) {
      for (var x = 0; x < mw; x++) {
        var px = x + .5 - hw, py = y + .5 - hh;
        var sx = px < 0 ? -1 : 1, sy = py < 0 ? -1 : 1;
        var qx = Math.abs(px) - (hw - r), qy = Math.abs(py) - (hh - r);
        var ox = Math.max(qx, 0), oy = Math.max(qy, 0);
        var dist = Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
        var depth = -dist, nx = 0, ny = 0, mag = 0;
        if (depth >= 0 && depth < b) {
          if (qx > 0 && qy > 0) {
            var l = Math.sqrt(qx * qx + qy * qy) || 1;
            nx = sx * qx / l; ny = sy * qy / l;
          } else if (qx > qy) { nx = sx; } else { ny = sy; }
          var t = 1 - depth / b;
          mag = 1 - Math.sqrt(1 - t * t);
        }
        var i = (y * mw + x) * 4;
        d[i] = 128 - nx * mag * 127;
        d[i + 1] = 128 - ny * mag * 127;
        d[i + 2] = 128;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL();
  }

  function node(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    for (var a in attrs) n.setAttribute(a, attrs[a]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function buildFilter(el) {
    var w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (w < 8 || h < 8) return;
    if (el._lgSize === w + 'x' + h) return;
    // large surfaces bend thousands of pixels per repaint: blur + rim only
    if (w * h > 360000) { el.style.removeProperty('--lg-filter'); el._lgSize = w + 'x' + h; return; }
    el._lgSize = w + 'x' + h;

    var cs = getComputedStyle(el);
    var radius = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2);
    var bezel = Math.max(10, Math.min(Math.max(radius, 18) * 1.7, Math.min(w, h) * .45));
    var bend = parseFloat(cs.getPropertyValue('--lg-bend')) || 1;
    var scale = Math.min(bezel * 1.9 * bend, 220);

    var id = el._lgId || (el._lgId = 'lg-f' + (++uid));
    var old = document.getElementById(id);
    if (old) old.remove();

    var f = node('filter', {
      id: id, x: 0, y: 0, width: w, height: h,
      filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB'
    }, ensureDefs());
    node('feImage', {
      href: makeMap(w, h, radius, bezel), x: 0, y: 0, width: w, height: h,
      preserveAspectRatio: 'none', result: 'map'
    }, f);
    // one displacement pass; the frost is a CSS (GPU) blur ahead of it
    node('feDisplacementMap', {
      in: 'SourceGraphic', in2: 'map', scale: scale.toFixed(2),
      xChannelSelector: 'R', yChannelSelector: 'G'
    }, f);

    el.style.setProperty('--lg-filter', 'url(#' + id + ')');
  }

  var ro = refract && 'ResizeObserver' in window
    ? new ResizeObserver(function (entries) {
        entries.forEach(function (e) { buildFilter(e.target); });
      })
    : null;

  function onMove(e) {
    var el = e.currentTarget, r = el.getBoundingClientRect();
    if (!r.width) return;
    el.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    el.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  }
  function onLeave(e) {
    e.currentTarget.style.removeProperty('--mx');
    e.currentTarget.style.removeProperty('--my');
  }

  function adopt(el) {
    if (el._lg) return;
    el._lg = true;
    el.classList.add('lg');
    var s = document.createElement('span');
    s.className = 'lg-sheen';
    s.setAttribute('aria-hidden', 'true');
    el.appendChild(s);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    if (ro) { ro.observe(el); buildFilter(el); }
  }

  function scan(root) {
    if (root.nodeType !== 1) return;
    if (root.matches(SELECTORS)) adopt(root);
    root.querySelectorAll(SELECTORS).forEach(adopt);
  }

  function init() {
    scan(document.body);
    new MutationObserver(function (muts) {
      muts.forEach(function (m) { m.addedNodes.forEach(scan); });
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
