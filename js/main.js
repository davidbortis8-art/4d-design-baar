(function () {
  'use strict';
  var d = document, root = d.documentElement, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, c) { return [].slice.call((c || d).querySelectorAll(s)); }
  function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  /* Navigation */
  var nav = d.getElementById('nav'), burger = d.querySelector('.burger'), dd = d.querySelector('.dd'), db = dd.querySelector('button');
  function menu(on) { nav.classList.toggle('offen-menu', on); burger.setAttribute('aria-expanded', on); burger.querySelector('span').textContent = on ? 'Schliessen' : 'Menü'; d.body.classList.toggle('menu-zu', on); }
  function drop(on) { db.setAttribute('aria-expanded', on); }
  burger.addEventListener('click', function () { menu(burger.getAttribute('aria-expanded') !== 'true'); });
  db.addEventListener('click', function () { drop(db.getAttribute('aria-expanded') !== 'true'); });
  d.addEventListener('click', function (e) { if (!dd.contains(e.target)) drop(false); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (db.getAttribute('aria-expanded') === 'true') { drop(false); db.focus(); } else if (burger.getAttribute('aria-expanded') === 'true') { menu(false); burger.focus(); } } });
  dd.addEventListener('focusout', function (e) { if (e.relatedTarget && !dd.contains(e.relatedTarget)) drop(false); });
  matchMedia('(min-width:901px)').addEventListener('change', function () { menu(false); drop(false); });

  /* Einblenden */
  var ein = $('.ein');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('da'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    ein.forEach(function (e) { io.observe(e); });
  } else ein.forEach(function (e) { e.classList.add('da'); });

  /* Scroll-Effekte in einem einzigen Takt */
  var auf = $('.auf,.naht-linie'), hell = $('.fragen li,.fundus span'), karten = $('.karte'), vor = d.querySelector('.vorhang'), plan = d.querySelector('.plan'), wahl = $('.wechsel article'), wb = $('.wechsel .bilder img'), tick = false;

  /* Vorhang: gefaltete Bahnen auf Canvas */
  var vc = vor && vor.querySelector('canvas'), vx = vc && vc.getContext('2d'), strip = d.createElement('canvas'), sx = strip.getContext('2d'); strip.width = 1200; strip.height = 4;
  function vorhang(p) {
    var r = vc.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5), W = r.width, H = r.height;
    if (vc.width !== Math.round(W * dpr) || vc.height !== Math.round(H * dpr)) { vc.width = Math.round(W * dpr); vc.height = Math.round(H * dpr); }
    vx.setTransform(dpr, 0, 0, dpr, 0, 0); vx.clearRect(0, 0, W, H);
    var o = p * p * (3 - 2 * p), n = W < 700 ? 9 : 17, closed = W / 2 + 6, w = closed * (1 - o * .86), f = w / n;
    for (var s = 0; s < 2; s++) {
      vx.save(); if (s) { vx.translate(W, 0); vx.scale(-1, 1); }
      /* eine Faltenzeile zeichnen und zeilenweise nach unten ausschwingen lassen */
      var amp = Math.sin(o * Math.PI) * Math.min(70, W * .08), z = .35 + o * .4, SW = 1200, e = SW / n;
      if (!s) for (var i = 0; i < n; i++) {
        var g = sx.createLinearGradient(i * e, 0, (i + 1) * e, 0);
        g.addColorStop(0, mix(z)); g.addColorStop(.28, mix(0)); g.addColorStop(.46, mix(-.16)); g.addColorStop(.7, mix(.12)); g.addColorStop(1, mix(z + .1));
        sx.fillStyle = g; sx.fillRect(Math.floor(i * e), 0, e + 1, 4);
      }
      for (var y = 0; y < H; y += 2) { var u = y / H; vx.drawImage(strip, 0, 1, SW, 1, 0, y, w + amp * u * u, 2.6); }
      vx.restore();
    }
    var t = vx.createLinearGradient(0, 0, 0, 60); t.addColorStop(0, 'rgba(5,25,35,.45)'); t.addColorStop(1, 'rgba(5,25,35,0)'); vx.fillStyle = t; vx.fillRect(0, 0, w, 60); vx.fillRect(W - w, 0, w, 60);
  }
  function mix(k) { var a = [22, 104, 146], b = k > 0 ? [7, 38, 54] : [94, 178, 214], q = Math.min(1, Math.abs(k)); return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * q); }) + ')'; }
  function verlauf(e) { var r = e.getBoundingClientRect(), h = r.height - innerHeight; return h > 0 ? cl(-r.top / h) : 1; }

  function lauf() {
    tick = false; var H = innerHeight, m = root.scrollHeight - H;
    root.style.setProperty('--seite', m > 0 ? (scrollY / m).toFixed(4) : 0);
    if (reduce) { if (vor) { vorhang(1); vor.querySelector('.schluss').style.opacity = 1; } if (plan) grundriss(1); return; }
    var lese = [];
    auf.forEach(function (e) { var r = e.getBoundingClientRect(); if (r.bottom > -200 && r.top < H + 400) lese.push([e, '--p', cl((H * .98 - r.top) / (H * .6))]); });
    hell.forEach(function (e) { var r = e.getBoundingClientRect(); if (r.bottom > -100 && r.top < H + 200) lese.push([e, '--h', cl((H * .88 - r.top) / (H * .3))]); });
    karten.forEach(function (e, i) { var n = karten[i + 1]; if (!n) return; var a = e.getBoundingClientRect(), b = n.getBoundingClientRect(); lese.push([e, '--weg', cl(1 - (b.top - a.top) / a.height)]); });
    lese.forEach(function (l) { l[0].style.setProperty(l[1], l[2].toFixed(3)); });
    if (vor) { var p = verlauf(vor); vorhang(cl((p - .06) / .7)); var a = vor.querySelector('.auftakt'), o = 1 - cl((p - .04) / .2); a.style.opacity = o; a.style.visibility = o ? 'visible' : 'hidden'; vor.querySelector('.schluss').style.opacity = cl((p - .66) / .16); }
    if (plan) grundriss(verlauf(plan));
    if (wahl.length) { var b = 0; wahl.forEach(function (e, i) { if (e.getBoundingClientRect().top < H * .55) b = i; }); wb.forEach(function (im, i) { im.classList.toggle('da', i <= b); }); }
  }

  /* Grundriss: Möbel wandern von zugestellt zu grosszügig */
  var mob = plan ? $('[data-von]', plan) : [], pt = plan ? $('.texte div', plan) : [];
  function grundriss(p) {
    var q = cl((p - .22) / .5); q = q * q * (3 - 2 * q);
    mob.forEach(function (e) {
      var a = e.dataset.von.split(' ').map(Number), b = e.dataset.nach.split(' ').map(Number), v = a.map(function (x, i) { return x + (b[i] - x) * q; });
      e.setAttribute('transform', 'translate(' + v[0].toFixed(1) + ' ' + v[1].toFixed(1) + ') rotate(' + v[2].toFixed(1) + ')'); e.style.opacity = v[3];
    });
    var l = plan.querySelector('[data-licht]'); l.style.opacity = .12 + q * .5;
    var s = p < .28 ? 0 : p < .72 ? 1 : 2; pt.forEach(function (e, i) { e.classList.toggle('on', i === s); });
  }
  function los() { if (!tick) { tick = true; requestAnimationFrame(lauf); } }
  addEventListener('scroll', los, { passive: true }); addEventListener('resize', los); addEventListener('load', los); lauf();

  /* Karte erst nach Klick */
  $('[data-karte]').forEach(function (b) {
    b.addEventListener('click', function () {
      var f = d.createElement('iframe'); f.title = 'Google Maps: 4D Wohnraum, Dorfstrasse 9, 6340 Baar'; f.referrerPolicy = 'no-referrer-when-downgrade';
      f.src = 'https://www.google.com/maps?q=' + encodeURIComponent('Dorfstrasse 9, 6340 Baar, Schweiz') + '&hl=de&z=17&output=embed';
      b.closest('.karte-maps').replaceChildren(f);
    });
  });

  /* Formular: öffnet eine fertige E-Mail (kein Server nötig) */
  var form = d.getElementById('anfrage');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault(); var first = null;
    $('[required]', form).forEach(function (f) {
      var box = f.parentElement, alt = box.querySelector('.fehler'); if (alt) alt.remove(); f.removeAttribute('aria-invalid'); f.removeAttribute('aria-describedby');
      if (!f.value.trim() || !f.checkValidity()) { var x = d.createElement('p'); x.className = 'fehler'; x.id = f.id + '-f'; x.textContent = f.dataset.fehler; box.appendChild(x); f.setAttribute('aria-invalid', 'true'); f.setAttribute('aria-describedby', x.id); first = first || f; }
    });
    if (first) { first.focus(); return; }
    var v = function (n) { return form.elements[n].value.trim(); };
    var text = 'Guten Tag Frau Rotach\n\n' + v('nachricht') + '\n\nThema: ' + v('thema') + '\nName: ' + v('name') + '\nE-Mail: ' + v('email') + (v('telefon') ? '\nTelefon: ' + v('telefon') : '');
    location.href = 'mailto:info@4d-wohnraum.ch?subject=' + encodeURIComponent('Anfrage: ' + v('thema')) + '&body=' + encodeURIComponent(text);
    d.getElementById('status').textContent = 'Ihr E-Mail-Programm öffnet sich mit der fertigen Nachricht. Bitte dort noch auf «Senden» tippen. Falls nichts passiert: 079 542 68 65.';
  });
})();
