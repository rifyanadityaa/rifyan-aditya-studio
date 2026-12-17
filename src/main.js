// Interaksi kecil: menu, diagram alur, showcase project, salin email, validasi form.
(function () {
  "use strict";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Header: garis bawah muncul setelah halaman digulir
  var head = document.querySelector(".site-head");
  var onScroll = function () { head && head.classList.toggle("is-scrolled", window.scrollY > 8); };
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();

  // Menu
  var btn = document.querySelector(".menu-btn");
  var menu = document.getElementById("menu");
  if (btn && menu) {
    var label = btn.querySelector(".menu-text");
    var setOpen = function (open) {
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      label.textContent = open ? "Tutup" : "Menu";
    };
    btn.addEventListener("click", function () { setOpen(menu.hidden); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) { setOpen(false); btn.focus(); } });
  }

  // Diagram alur: titik yang sedang dibaca ikut menyala
  var svg = document.querySelector(".flow-svg");
  if (svg) {
    if (reduce && svg.pauseAnimations) svg.pauseAnimations();
    var steps = document.querySelectorAll(".flow-step");
    var nodes = svg.querySelectorAll(".node");
    var activate = function (n) {
      steps.forEach(function (s) { s.classList.toggle("is-active", s.dataset.step === String(n)); });
      nodes.forEach(function (g, i) { g.classList.toggle("is-on", i + 1 === n); });
    };
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) activate(Number(en.target.dataset.step)); });
      }, { rootMargin: "-45% 0px -50% 0px" });
      steps.forEach(function (s) { io.observe(s); });
    }
    activate(1);
  }

  // Showcase: tab layar + pilihan desktop/mobile
  document.querySelectorAll("[data-showcase]").forEach(function (root) {
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute("aria-controls")); });
    var select = function (i, focus) {
      tabs.forEach(function (t, j) { var on = i === j; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; panels[j].hidden = !on; });
      if (focus) tabs[i].focus();
    };
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { select(i, false); });
      t.addEventListener("keydown", function (e) {
        var n = tabs.length, next = null;
        if (e.key === "ArrowRight") next = (i + 1) % n;
        else if (e.key === "ArrowLeft") next = (i - 1 + n) % n;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = n - 1;
        if (next !== null) { e.preventDefault(); select(next, true); }
      });
    });
    var devices = root.querySelectorAll("[data-device]");
    var setDevice = function (d) {
      root.classList.toggle("is-mobile", d === "mobile");
      devices.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.device === d)); });
    };
    devices.forEach(function (b) { b.addEventListener("click", function () { setDevice(b.dataset.device); }); });
    if (window.matchMedia("(max-width: 700px)").matches) setDevice("mobile");
  });

  // Salin alamat email
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(b.dataset.copy).then(function () {
        var old = b.textContent; b.textContent = "Tersalin"; setTimeout(function () { b.textContent = old; }, 1800);
      });
    });
  });

  // Form kontak: cek kolom wajib sebelum dikirim ke Netlify Forms
  var form = document.querySelector(".contact-form");
  if (form) {
    var error = form.querySelector(".form-error");
    form.addEventListener("submit", function (e) {
      var first = null;
      form.querySelectorAll("[required]").forEach(function (el) {
        var bad = !el.value.trim();
        el.setAttribute("aria-invalid", String(bad));
        if (bad && !first) first = el;
      });
      if (first) { e.preventDefault(); error.hidden = false; first.focus(); }
    });
    form.addEventListener("input", function (e) { if (e.target.value.trim()) e.target.removeAttribute("aria-invalid"); });
  }

  var y = document.querySelector("[data-year]");
  if (y) y.textContent = new Date().getFullYear();
})();
