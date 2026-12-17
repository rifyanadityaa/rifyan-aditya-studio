// Interaksi kecil: menu mobile, showcase project, validasi form kontak.
(function () {
  "use strict";

  // Menu mobile
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("nav");
  if (toggle && nav) {
    var setOpen = function (open) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "Tutup" : "Menu";
    };
    toggle.addEventListener("click", function () { setOpen(!nav.classList.contains("is-open")); });
    nav.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) { setOpen(false); toggle.focus(); }
    });
  }

  // Showcase: tab layar + pilihan desktop/mobile
  document.querySelectorAll("[data-showcase]").forEach(function (root) {
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute("aria-controls")); });
    var select = function (i, focus) {
      tabs.forEach(function (t, j) {
        var on = i === j;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        panels[j].hidden = !on;
      });
      if (focus) tabs[i].focus();
    };
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { select(i, false); });
      t.addEventListener("keydown", function (e) {
        var k = e.key, n = tabs.length, next = null;
        if (k === "ArrowRight") next = (i + 1) % n;
        else if (k === "ArrowLeft") next = (i - 1 + n) % n;
        else if (k === "Home") next = 0;
        else if (k === "End") next = n - 1;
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
    form.addEventListener("input", function (e) {
      if (e.target.value.trim()) e.target.removeAttribute("aria-invalid");
    });
  }

  var y = document.querySelector("[data-year]");
  if (y) y.textContent = new Date().getFullYear();
})();
