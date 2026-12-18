// Build script website portfolio.
// Membaca content/site.json dan content/projects/*.json, lalu menghasilkan halaman HTML statis di folder dist/.
// Tidak butuh npm install: cukup Node.js. Jalankan dengan:  node build.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const OUT = path.join(ROOT, "dist");
const CONTENT = path.join(ROOT, "content");
const warnings = [];

// ---------- data ----------
function readJSON(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    console.error(`\nGAGAL membaca ${path.relative(ROOT, file)}.\nBiasanya karena koma, tanda kutip, atau kurung yang hilang/kelebihan.\nDetail: ${err.message}\n`);
    process.exit(1);
  }
}

const site = readJSON(path.join(CONTENT, "site.json"));
const SITE_URL = (process.env.URL || site.url).replace(/\/$/, "");

const projectDir = path.join(CONTENT, "projects");
const projects = fs.readdirSync(projectDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => readJSON(path.join(projectDir, f)))
  .filter((p) => p.published !== false)
  .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

for (const p of projects) {
  for (const key of ["slug", "name", "type", "industry", "summary", "cover"]) {
    if (!p[key]) { console.error(`Project ${p.slug || "(tanpa slug)"}: kolom "${key}" wajib diisi.`); process.exit(1); }
  }
  if (!/^[a-z0-9-]+$/.test(p.slug)) { console.error(`Slug "${p.slug}" hanya boleh huruf kecil, angka, dan tanda minus.`); process.exit(1); }
  const imgs = [p.cover, p.coverMobile, p.ogImage, p.fullPage, ...(p.showcase || []).flatMap((s) => [s.desktop, s.mobile])].filter(Boolean);
  for (const img of imgs) {
    if (!fs.existsSync(path.join(projectDir, p.slug, img))) warnings.push(`Gambar tidak ditemukan: content/projects/${p.slug}/${img}`);
  }
}
const featured = projects.find((p) => p.featured) || projects[0];

// Tanpa nomor WhatsApp, semua tombol kontak mengarah ke form di bagian Kontak.
const HAS_WA = Boolean((site.contact.whatsapp || "").replace(/\D/g, ""));
if (!site.contact.email) warnings.push("Email belum diisi (content/site.json > contact.email).");
if (site.showPricing && (site.packages || []).some((p) => p.draft)) warnings.push("Masih ada paket harga berstatus draft (content/site.json > packages).");

const TYPE_LABEL = {
  concept: { short: "Concept project", long: "Concept project: perusahaan dan data fiktif, dibuat untuk demonstrasi." },
  client: { short: "Client project", long: "Client project: dikerjakan untuk klien sungguhan." },
  internal: { short: "Studio project", long: "Studio project: alat atau produk milik studio sendiri." },
};
const typeOf = (p) => TYPE_LABEL[p.type] || { short: p.type, long: p.type };

// ---------- helpers ----------
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");

function waHref(message) {
  // Boleh ditulis 0812..., +62 812..., atau 62812...; semuanya diubah ke format 62812...
  const num = (site.contact.whatsapp || "").replace(/\D/g, "").replace(/^0/, "62");
  if (!num) return "/#kontak";
  return `https://wa.me/${num}?text=${encodeURIComponent(message || site.contact.whatsappMessage)}`;
}
const waAttrs = (message) => {
  const href = waHref(message);
  return href.startsWith("http") ? `href="${esc(href)}" target="_blank" rel="noopener"` : `href="${href}"`;
};

// Ukuran gambar dibaca dari file, agar width/height selalu benar (mencegah layout bergeser).
function imageSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const chunk = b.toString("ascii", 12, 16);
    if (chunk === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") { const bits = b.readUInt32LE(21); return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 }; }
    if (chunk === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  }
  if (b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      const marker = b[i + 1], len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return { w: 1600, h: 1000 };
}

function img(p, file, alt, { cls = "", lazy = true, sizes = "" } = {}) {
  if (!file) return "";
  const abs = path.join(projectDir, p.slug, file);
  const { w, h } = fs.existsSync(abs) ? imageSize(abs) : { w: 1600, h: 1000 };
  return `<img src="/karya/${p.slug}/${esc(file)}" width="${w}" height="${h}" alt="${esc(alt)}"${cls ? ` class="${cls}"` : ""}${lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"'}${sizes ? ` sizes="${sizes}"` : ""}>`;
}

const host = (url) => { try { return new URL(url).host; } catch { return url; } };

const ICON = {
  arrow: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 12 12 4M5.5 4H12v6.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  right: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  left: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M14 8H3M7 4 3 8l4 4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  wa: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 4.54 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.15.16-.29.18-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.42h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07s.89 2.4 1.01 2.56c.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.47-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z"/></svg>',
};

// ---------- assets ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const css = fs.readFileSync(path.join(ROOT, "src/styles.css"), "utf8");
const js = fs.readFileSync(path.join(ROOT, "src/main.js"), "utf8");
const hash = (s) => crypto.createHash("md5").update(s).digest("hex").slice(0, 8);
const CSS_FILE = `/assets/styles.${hash(css)}.css`;
const JS_FILE = `/assets/main.${hash(js)}.js`;
fs.mkdirSync(path.join(OUT, "assets"), { recursive: true });
fs.writeFileSync(path.join(OUT, CSS_FILE), css);
fs.writeFileSync(path.join(OUT, JS_FILE), js);
for (const f of ["favicon.svg", "og.png", "foto-rifyan-640.webp", "foto-rifyan-1000.webp"]) {
  if (fs.existsSync(path.join(ROOT, "src", f))) fs.copyFileSync(path.join(ROOT, "src", f), path.join(OUT, "assets", f));
}
for (const p of projects) {
  const from = path.join(projectDir, p.slug);
  const to = path.join(OUT, "karya", p.slug);
  fs.mkdirSync(to, { recursive: true });
  if (fs.existsSync(from)) for (const f of fs.readdirSync(from)) fs.copyFileSync(path.join(from, f), path.join(to, f));
}

// ---------- layout ----------
const NAV = [
  ["karya", "Karya"], ["alur", "Masalah yang saya bantu"], ...(site.showPricing ? [["layanan", "Layanan & harga"]] : []), ["proses", "Cara kerja"], ["tentang", "Tentang"], ["faq", "FAQ"], ["kontak", "Kontak"],
];

const label = (text, cls = "") => `<p class="label${cls ? " " + cls : ""}"><span class="sq" aria-hidden="true"></span>${esc(text)}</p>`;

function layout({ title, description, pathname, ogImage, body, jsonld, bodyClass = "" }) {
  const canonical = SITE_URL + pathname;
  const og = ogImage ? SITE_URL + ogImage : SITE_URL + "/assets/og.png";
  return `<!doctype html>
<html lang="${site.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${og}">
<meta property="og:locale" content="id_ID">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ECEFF0">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Schibsted+Grotesk:wght@400;500;600&display=swap">
<link rel="stylesheet" href="${CSS_FILE}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ""}
<script src="${JS_FILE}" defer></script>
</head>
<body class="${bodyClass}">
<a class="skip" href="#konten">Langsung ke konten</a>
<header class="site-head">
  <div class="wrap head-row">
    <a class="mark" href="/"><span class="mark-box" aria-hidden="true">RA</span><span class="mark-name">Rifyan Aditya <span class="mark-studio">Studio</span></span></a>
    <div class="head-actions">
      <a class="pill pill-outline pill-small head-cta" ${waAttrs()}>Ngobrol dulu</a>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu"><span class="menu-text">Menu</span><span class="menu-lines" aria-hidden="true"></span></button>
    </div>
  </div>
  <nav id="menu" class="menu" aria-label="Navigasi utama" hidden>
    <div class="wrap menu-grid">
      <ol class="menu-list">${NAV.map(([id, text], i) => `<li><a href="/#${id}"><span class="mono">${pad(i + 1)}</span>${esc(text)}</a></li>`).join("")}</ol>
      <div class="menu-side">
        ${label("Cara tercepat")}
        ${HAS_WA ? `<a class="pill" ${waAttrs()}>${ICON.wa}<span>Chat WhatsApp</span></a>` : `<a class="pill" href="/#kontak">Isi form kontak <span aria-hidden="true">→</span></a>`}
        ${site.contact.email ? `<a class="menu-mail" href="mailto:${esc(site.contact.email)}">${esc(site.contact.email)}</a>` : ""}
      </div>
    </div>
  </nav>
</header>
<main id="konten">
${body}
</main>
<footer class="site-foot">
  <div class="wrap foot-row">
    <p class="foot-name">${esc(site.name)}</p>
    <p class="foot-role">${esc(site.role)} · ${esc(site.contact.location)}</p>
    <ul class="foot-links">
      ${site.contact.email ? `<li><a href="mailto:${esc(site.contact.email)}">Email</a></li>` : ""}
      ${site.contact.linkedin ? `<li><a href="${esc(site.contact.linkedin)}" rel="me noopener" target="_blank">LinkedIn</a></li>` : ""}
      ${site.contact.threads ? `<li><a href="${esc(site.contact.threads)}" rel="me noopener" target="_blank">Threads</a></li>` : ""}
      ${site.contact.instagram ? `<li><a href="${esc(site.contact.instagram)}" rel="me noopener" target="_blank">Instagram</a></li>` : ""}
      ${HAS_WA ? `<li><a ${waAttrs()}>WhatsApp</a></li>` : `<li><a href="/#kontak">Form kontak</a></li>`}
    </ul>
    <p class="foot-small mono">&copy; <span data-year>${new Date().getFullYear()}</span> ${esc(site.owner)} · Tanpa testimoni, klien, atau angka yang dikarang.</p>
  </div>
</footer>
</body>
</html>
`;
}

function browserFrame(p, file, alt, url, opts) {
  return `<figure class="frame-browser"><div class="frame-bar" aria-hidden="true"><i></i><span>${esc(host(url || ""))}</span></div>${img(p, file, alt, opts)}</figure>`;
}
const phoneFrame = (p, file, alt, opts) => `<figure class="frame-phone">${img(p, file, alt, opts)}</figure>`;

const secHead = (n, text, title, id, note = "") => `
  <header class="sec-head">
    ${label(`${pad(n)} · ${text}`)}
    <h2 id="${id}-title">${title}</h2>
    ${note ? `<p class="sec-note">${note}</p>` : ""}
  </header>`;

// Diagram alur bisnis: 5 titik dari "ditemukan" sampai "laporan".
const FLOW_ICONS = [
  '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  '<path d="M4 5h16v11H10l-6 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h5"/>',
  '<path d="M5 5h14v15H5z"/><path d="M8.5 10.5l2 2 4.5-4.5M8.5 16h7"/>',
  '<path d="M4 4v16h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
];
function flowSvg(stages) {
  const pos = [[110, 60], [330, 160], [110, 260], [330, 360], [220, 460]];
  const nodes = stages.map((s, i) => {
    const [x, y] = pos[i];
    return `<g class="node node-${i + 1}" transform="translate(${x - 80} ${y - 34})">
      <rect class="node-box" width="160" height="68" rx="3"/>
      <rect class="node-dots" x="1" y="1" width="158" height="66" rx="2" fill="url(#dots)"/>
      <g class="node-icon" transform="translate(16 22)">${FLOW_ICONS[i]}</g>
      <text class="node-num" x="52" y="28">${pad(i + 1)}</text>
      <text class="node-key" x="52" y="48">${esc(s.key)}</text>
    </g>`;
  }).join("");
  return `<svg class="flow-svg" viewBox="0 0 440 520" role="img" aria-label="Diagram alur bisnis: ${stages.map((s) => esc(s.key)).join(", ")}" data-active="0">
    <defs><pattern id="dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" class="dot"/></pattern></defs>
    <path id="flow-path" class="flow-path" d="M110 60 V160 H330 V260 H110 V360 H330 V460 H220"/>
    <circle class="packet" r="5"><animateMotion dur="9s" repeatCount="indefinite" rotate="auto"><mpath href="#flow-path"/></animateMotion></circle>
    ${nodes}
  </svg>`;
}

// ---------- home ----------
function renderHome() {
  const h = site.hero;
  const f = featured;

  const hero = `
<section class="hero" aria-labelledby="hero-title">
  <div class="wrap">
    <h1 id="hero-title">${esc(h.titleBefore)} <em>${esc(h.titleEmphasis)}</em></h1>
    <div class="hero-grid">
      <div class="hero-copy">
        ${label(h.eyebrow, "label-live")}
        <p class="lead">${esc(h.lead)}</p>
        <div class="actions">
          <a class="pill" href="#karya">Lihat karya <span aria-hidden="true">↓</span></a>
          <a class="pill pill-outline" ${waAttrs()}>${HAS_WA ? "Ngobrol via WhatsApp" : "Ceritakan kebutuhan Anda"} <span aria-hidden="true">→</span></a>
        </div>
      </div>
      ${h.showWork === false && h.focus?.length ? `<div class="hero-focus">
        <p class="mono hero-focus-label">${esc(h.focusLabel || "Fokus")}</p>
        <ol>${h.focus.map((x, i) => `<li><span class="mono">${pad(i + 1)}</span><strong>${esc(x.k)}</strong><span>${esc(x.v)}</span></li>`).join("")}</ol>
      </div>` : `<a class="hero-work" href="/karya/${f.slug}/" aria-label="Case study ${esc(f.name)}">
        ${browserFrame(f, f.cover, "", f.liveUrl, { lazy: false })}
        ${f.coverMobile ? phoneFrame(f, f.coverMobile, "", { lazy: false }) : ""}
        <span class="hero-work-cap mono">${pad(1)} · ${esc(f.name)} · ${esc(typeOf(f).short)} <span aria-hidden="true">↗</span></span>
      </a>`}
    </div>
  </div>
  ${site.industries?.length ? `<div class="strip"><div class="wrap strip-row"><p class="mono strip-label">Untuk bisnis seperti</p><ul>${site.industries.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></div>` : ""}
</section>`;

  const fl = site.flow;
  const flow = fl ? `
<section id="alur" class="sec" aria-labelledby="alur-title">
  <div class="wrap">
    ${secHead(1, "Masalah yang saya bantu", esc(fl.title), "alur", esc(fl.note))}
    <div class="flow">
      <div class="flow-visual">${flowSvg(fl.stages)}</div>
      <ol class="flow-steps">
        ${fl.stages.map((s, i) => `<li class="flow-step" data-step="${i + 1}">
          <p class="mono flow-k"><span>${pad(i + 1)}</span> ${esc(s.key)}</p>
          <p class="flow-problem">${esc(s.problem)}</p>
          <p class="flow-fix"><span class="mono">Solusi</span>${esc(s.fix)}</p>
          <p class="mono flow-svc">${esc(s.service)}</p>
        </li>`).join("")}
      </ol>
    </div>
  </div>
</section>` : "";

  const work = `
<section id="karya" class="sec sec-panel" aria-labelledby="karya-title">
  <div class="wrap">
    ${secHead(2, "Karya terpilih", "Website yang bisa Anda buka dan coba sendiri.", "karya", `${esc(TYPE_LABEL.concept.long)} ${esc(TYPE_LABEL.client.long)}`)}
    <div class="works">
      ${projects.map((p, i) => `
      <article class="work${p === f ? " work-featured" : ""}" style="--p-accent:${esc(p.accent || "#111110")}">
        <div class="work-meta mono">
          <span>${pad(i + 1)} · ${esc(typeOf(p).short)}</span>
          ${p.liveUrl ? `<a href="${esc(p.liveUrl)}" target="_blank" rel="noopener">${esc(host(p.liveUrl))} ↗<span class="sr"> (tab baru)</span></a>` : ""}
        </div>
        <div class="work-body">
          <div class="work-text">
            <h3><a href="/karya/${p.slug}/">${esc(p.fullName || p.name)}</a></h3>
            <p>${esc(p.summary)}</p>
            <ul class="tags">${[p.industry, ...(p.category || "").split(/,\s*/)].filter(Boolean).slice(0, 4).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
            <a class="arrow-link" href="/karya/${p.slug}/">Baca case study <span aria-hidden="true">→</span></a>
          </div>
          <a class="work-media" href="/karya/${p.slug}/" tabindex="-1" aria-hidden="true">${browserFrame(p, p.showcase?.[3]?.desktop || p.cover, "", p.liveUrl)}</a>
        </div>
      </article>`).join("")}
    </div>
  </div>
</section>`;

  const sc = f.showcase || [];
  const showcase = sc.length ? `
<section id="showcase" class="sec sec-dark" aria-labelledby="showcase-title">
  <div class="wrap">
    ${secHead(3, `Di dalam ${f.name}`, `${sc.length} layar yang dilihat calon pelanggan, dari pencarian sampai permintaan penawaran.`, "showcase")}
    <div class="showcase" data-showcase>
      <div class="sc-controls">
        <div class="sc-tabs" role="tablist" aria-label="Layar ${esc(f.name)}">
          ${sc.map((s, i) => `<button type="button" role="tab" id="sc-tab-${i}" aria-controls="sc-panel-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><span class="mono">${pad(i + 1)}</span>${esc(s.label)}</button>`).join("")}
        </div>
        <div class="sc-device" role="group" aria-label="Ukuran layar">
          <button type="button" data-device="desktop" aria-pressed="true">Desktop</button>
          <button type="button" data-device="mobile" aria-pressed="false">Mobile</button>
        </div>
      </div>
      ${sc.map((s, i) => `
      <div class="sc-panel" role="tabpanel" id="sc-panel-${i}" aria-labelledby="sc-tab-${i}"${i === 0 ? "" : " hidden"}>
        <div class="sc-stage">
          <div class="sc-desktop">${browserFrame(f, s.desktop, `${f.name}: ${s.label}, tampilan desktop`, f.liveUrl)}</div>
          ${s.mobile ? `<div class="sc-mobile">${phoneFrame(f, s.mobile, `${f.name}: ${s.label}, tampilan mobile`)}</div>` : ""}
        </div>
        <p class="sc-caption">${esc(s.caption)}</p>
      </div>`).join("")}
      <div class="actions">
        ${f.liveUrl ? `<a class="pill pill-light" href="${esc(f.liveUrl)}" target="_blank" rel="noopener">Coba demo langsung <span aria-hidden="true">↗</span><span class="sr"> (tab baru)</span></a>` : ""}
        <a class="pill pill-outline-light" href="/karya/${f.slug}/">Baca case study <span aria-hidden="true">→</span></a>
      </div>
    </div>
  </div>
</section>` : "";

  const roles = site.roles ? `
<section id="peran" class="sec" aria-labelledby="peran-title">
  <div class="wrap">
    ${secHead(4, "Satu orang, tiga peran", "Anda bicara dengan orang yang sama dari awal sampai website online.", "peran")}
    <ol class="rows">
      ${site.roles.map((r, i) => `<li class="row">
        <span class="mono row-num">${pad(i + 1)}</span>
        <div class="row-title"><h3>${esc(r.title)}</h3><p class="mono">${esc(r.sub)}</p></div>
        <p class="row-text">${esc(r.text)}</p>
        <ul class="tags">${r.tags.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      </li>`).join("")}
    </ol>
  </div>
</section>` : "";

  const offers = !site.showPricing ? "" : `
<section id="layanan" class="sec sec-panel" aria-labelledby="layanan-title">
  <div class="wrap">
    ${secHead(5, "Layanan & harga", "Pilih format. Harga awal tertulis, bukan \"hubungi kami\".", "layanan")}
    <ol class="offers">
      ${site.packages.map((p, i) => `<li class="offer${p.highlight ? " is-hl" : ""}">
        <p class="mono offer-meta">${pad(i + 1)} · ${esc(p.time)}${p.revisions ? ` · Revisi ${esc(p.revisions)}` : ""}</p>
        <div class="offer-main">
          <h3>${esc(p.name)}${p.highlight ? ` <span class="badge mono">Setara RUAS</span>` : ""}</h3>
          <p>${esc(p.desc || p.for)}</p>
          <p class="offer-scope">${esc(p.scope)}</p>
        </div>
        <p class="offer-price"><span class="mono">Mulai</span>${esc(p.price)}</p>
      </li>`).join("")}
    </ol>
    <p class="fine">${esc(site.pricingNote)}</p>
  </div>
</section>`;

  const process = `
<section id="proses" class="sec" aria-labelledby="proses-title">
  <div class="wrap">
    ${secHead(site.showPricing ? 6 : 5, "Cara kerja", "Mulai kecil. Tidak ada yang dibangun sebelum jelas apa yang diukur.", "proses")}
    <ol class="steps">
      ${site.process.map((s, i) => `<li>
        <p class="mono step-n">Langkah ${pad(i + 1)}</p>
        <h3>${esc(s.title)}</h3>
        <p>${esc(s.text)}</p>
        ${s.out ? `<p class="mono step-out">→ ${esc(s.out)}</p>` : ""}
      </li>`).join("")}
    </ol>
  </div>
</section>`;

  const principles = site.principles ? `
<section class="sec sec-dark principles" aria-labelledby="prinsip-title">
  <div class="wrap">
    ${label("Tiga pegangan di setiap project", "label-dark")}
    <h2 id="prinsip-title" class="sr">Prinsip kerja</h2>
    <ol>${site.principles.map((t, i) => `<li><span class="mono">${pad(i + 1)}</span><p>${esc(t)}</p></li>`).join("")}</ol>
  </div>
</section>` : "";

  const a = site.about;
  const about = `
<section id="tentang" class="sec" aria-labelledby="tentang-title">
  <div class="wrap">
    ${secHead(site.showPricing ? 7 : 6, "Tentang", esc(a.title), "tentang")}
    <div class="about">
      <div class="about-text">${a.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
      <div class="about-side">
        ${a.photo ? `<figure class="portrait">
          <div class="portrait-img"><img src="/assets/${esc(a.photo.file)}-1000.webp" srcset="/assets/${esc(a.photo.file)}-640.webp 640w, /assets/${esc(a.photo.file)}-1000.webp 1000w" sizes="(max-width: 860px) 90vw, 440px" width="1000" height="1250" alt="${esc(a.photo.alt)}" loading="lazy" decoding="async"></div>
          <figcaption class="mono"><span>${esc(a.photo.caption)}</span><span>${esc(a.photo.place || "")}</span></figcaption>
        </figure>` : ""}
        <dl class="facts">${(a.facts || []).map((x) => `<div><dt class="mono">${esc(x.label)}</dt><dd>${esc(x.value)}</dd></div>`).join("")}</dl>
      </div>
    </div>
    ${a.experience?.length ? `
    <div class="exp">
      ${label("Pengalaman")}
      <ol class="exp-list">${a.experience.map((e) => `<li><span class="mono">${esc(e.period)}</span><div><strong>${esc(e.role)}</strong>${e.desc ? `<p>${esc(e.desc)}</p>` : ""}</div><span class="exp-org">${esc(e.org)}</span></li>`).join("")}</ol>
    </div>` : ""}
  </div>
</section>`;

  const faq = `
<section id="faq" class="sec sec-panel" aria-labelledby="faq-title">
  <div class="wrap">
    ${secHead(site.showPricing ? 8 : 7, "FAQ", "Pertanyaan yang biasanya muncul sebelum mulai.", "faq")}
    <div class="faq">
      ${site.faq.map((q) => `<details><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join("")}
    </div>
  </div>
</section>`;

  const contact = `
<section id="kontak" class="sec contact" aria-labelledby="kontak-title">
  <div class="wrap">
    ${label(`${pad(site.showPricing ? 9 : 8)} · Kontak`)}
    <h2 id="kontak-title" class="contact-title">Punya proses yang ingin dirapikan? <em>Ceritakan.</em></h2>
    <div class="contact-grid">
      <div class="contact-info">
        <div class="contact-cta">
          ${HAS_WA ? `<a class="pill" ${waAttrs()}>${ICON.wa}<span>Chat WhatsApp</span></a>` : ""}
          ${site.contact.email ? `<a class="pill pill-outline" href="mailto:${esc(site.contact.email)}">${esc(site.contact.email)}</a><button class="copy mono" type="button" data-copy="${esc(site.contact.email)}">Salin alamat</button>` : ""}
        </div>
        ${!HAS_WA && !site.contact.email ? `<p class="contact-lead">Isi form di samping. Saya membaca setiap pesan sendiri dan membalas lewat kontak yang Anda tulis.</p>` : ""}
        <div class="contact-notes">
          <div><p class="mono">Yang perlu dikirim</p><p>Bidang usaha, pekerjaan yang paling banyak makan waktu, dan target waktu Anda. Dua paragraf sudah cukup.</p></div>
          <div><p class="mono">Setelah itu</p><p>Balasan maksimal 2 hari kerja, berisi pertanyaan lanjutan atau jadwal ngobrol 30 menit. Bahasa Indonesia, online.</p></div>
        </div>
      </div>
      <form class="contact-form" name="kontak" method="POST" action="/terima-kasih/" data-netlify="true" netlify-honeypot="alamat-web" novalidate>
        <input type="hidden" name="form-name" value="kontak">
        <p class="hp"><label>Jangan diisi <input name="alamat-web" tabindex="-1" autocomplete="off"></label></p>
        <div class="field"><label for="f-nama">Nama</label><input id="f-nama" name="nama" autocomplete="name" required></div>
        <div class="field"><label for="f-bisnis">Nama & bidang usaha</label><input id="f-bisnis" name="bisnis" autocomplete="organization" required placeholder="Contoh: CV Maju Teknik, supplier sparepart"></div>
        <div class="field"><label for="f-kontak">Email atau nomor yang bisa dihubungi</label><input id="f-kontak" name="kontak" required autocomplete="email"></div>
        <div class="field"><label for="f-layanan">Yang dibutuhkan</label><select id="f-layanan" name="layanan"><option value="">Belum tahu, ingin diskusi</option>${site.packages.map((p) => `<option>${esc(p.name)}</option>`).join("")}</select></div>
        <div class="field"><label for="f-pesan">Ceritakan prosesnya</label><textarea id="f-pesan" name="pesan" rows="4" required></textarea></div>
        <p class="form-error" role="alert" hidden>Lengkapi kolom yang ditandai.</p>
        <button class="pill" type="submit">Kirim cerita <span aria-hidden="true">→</span></button>
        <p class="fine">Data hanya dipakai untuk membalas pesan Anda.</p>
      </form>
    </div>
  </div>
</section>`;

  const jsonld = {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: site.name,
    description: site.description,
    url: SITE_URL + "/",
    founder: { "@type": "Person", name: site.owner, jobTitle: site.role, ...(site.contact.linkedin ? { sameAs: [site.contact.linkedin] } : {}) },
    areaServed: "ID",
  };

  return layout({
    title: `${site.name} | ${site.role}`,
    description: site.description,
    pathname: "/",
    body: hero + flow + work + showcase + roles + offers + process + principles + about + faq + contact,
    jsonld,
    bodyClass: "page-home",
  });
}

// ---------- case study ----------
function renderCase(p, idx) {
  const t = typeOf(p);
  const next = projects[(idx + 1) % projects.length];
  let n = 0;
  const block = (title, html) => `
    <section class="cs-block">
      ${label(`${pad(++n)} · ${title}`)}
      <div class="cs-body">${html}</div>
    </section>`;

  const gallery = (p.showcase || []).filter((s) => s.desktop !== p.cover).map((s) => `
      <div class="cs-shot">
        <div class="cs-shot-imgs">
          ${browserFrame(p, s.desktop, `${p.name}: ${s.label}, desktop`, p.liveUrl)}
          ${s.mobile ? phoneFrame(p, s.mobile, `${p.name}: ${s.label}, mobile`) : ""}
        </div>
        <p class="cs-caption"><strong>${esc(s.label)}.</strong> ${esc(s.caption)}</p>
      </div>`).join("");

  const body = `
<article class="case" style="--p-accent:${esc(p.accent || "#111110")}">
  <header class="cs-head">
    <div class="wrap">
      <a class="arrow-link back" href="/#karya"><span aria-hidden="true">←</span> Semua karya</a>
      ${label(`${t.short} · ${p.year}`)}
      <h1>${esc(p.fullName || p.name)}</h1>
      <p class="lead">${esc(p.summary)}</p>
      ${p.type === "concept" ? `<p class="concept-note"><strong>Concept project.</strong> Perusahaan, produk, dan harga di dalamnya fiktif. Dibuat untuk menunjukkan solusi bagi industri ${esc(p.industry.toLowerCase())}.</p>` : ""}
      <dl class="cs-meta">
        <div><dt class="mono">Industri</dt><dd>${esc(p.industry)}</dd></div>
        <div><dt class="mono">Kategori</dt><dd>${esc(p.category)}</dd></div>
        <div><dt class="mono">Status</dt><dd>${esc(p.status)}</dd></div>
        ${p.liveUrl ? `<div><dt class="mono">Live demo</dt><dd><a href="${esc(p.liveUrl)}" target="_blank" rel="noopener">${esc(host(p.liveUrl))} ↗<span class="sr"> (tab baru)</span></a></dd></div>` : ""}
        ${p.repo ? `<div><dt class="mono">Repository</dt><dd>${p.repo.url ? `<a href="${esc(p.repo.url)}" target="_blank" rel="noopener">${esc(p.repo.label)}</a>` : esc(p.repo.label)}</dd></div>` : ""}
        <div><dt class="mono">Tahun</dt><dd>${esc(p.year)}</dd></div>
      </dl>
    </div>
  </header>
  <div class="cs-hero">
    <div class="wrap cs-hero-imgs">
      ${browserFrame(p, p.cover, `${p.name}: beranda, tampilan desktop`, p.liveUrl, { lazy: false })}
      ${p.coverMobile ? phoneFrame(p, p.coverMobile, `${p.name}: beranda, tampilan mobile`, { lazy: false }) : ""}
    </div>
  </div>
  <div class="wrap cs-content">
    ${block("Ringkasan", `<p class="cs-intro">${esc(p.overview)}</p>`)}
    ${p.problems ? block("Masalah bisnis", `<ol class="cs-list">${p.problems.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`) : ""}
    ${p.users ? block("Siapa penggunanya", `<dl class="cs-pairs">${p.users.map((u) => `<div><dt>${esc(u.who)}</dt><dd>${esc(u.need)}</dd></div>`).join("")}</dl>`) : ""}
    ${p.solution ? block("Solusi & fitur utama", `<p>${esc(p.solution)}</p>${p.features ? `<dl class="cs-features">${p.features.map((x) => `<div><dt>${esc(x.title)}</dt><dd>${esc(x.text)}</dd></div>`).join("")}</dl>` : ""}`) : ""}
    ${p.journey ? block("Alur pengguna", `<ol class="cs-journey">${p.journey.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`) : ""}
  </div>
  ${gallery ? `<section class="cs-gallery sec-dark" aria-labelledby="galeri-title"><div class="wrap">
    ${label(`${pad(++n)} · Tampilan desktop & mobile`, "label-dark")}
    <h2 id="galeri-title" class="cs-gallery-title">Screenshot asli dari website demo, lebar layar 1440px dan 390px.</h2>
    ${gallery}
    ${p.fullPage ? `<div class="cs-full"><p class="cs-caption"><strong>Beranda utuh.</strong> Gulir di dalam bingkai untuk melihat seluruh halaman.</p><div class="cs-full-scroll" tabindex="0" role="region" aria-label="Screenshot beranda utuh, bisa digulir">${img(p, p.fullPage, `${p.name}: seluruh halaman beranda`)}</div></div>` : ""}
  </div></section>` : ""}
  <div class="wrap cs-content">
    ${p.stack ? block("Teknologi", `<dl class="cs-pairs">${p.stack.map((s) => `<div><dt>${esc(s.name)}</dt><dd>${esc(s.why)}</dd></div>`).join("")}</dl>`) : ""}
    ${p.testing ? block("Hasil pengujian", `<ul class="cs-list cs-bullets">${p.testing.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`) : ""}
    ${p.design ? block("Keputusan desain", `<ul class="cs-list cs-bullets">${p.design.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`) : ""}
    ${p.impact ? block("Dampak yang diharapkan", `<ul class="cs-list cs-bullets">${p.impact.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${p.impactNote ? `<p class="fine">${esc(p.impactNote)}</p>` : ""}`) : ""}
    ${p.commercial ? block("Potensi komersial", `<p>${esc(p.commercial)}</p>`) : ""}
  </div>
  <section class="cs-cta">
    <div class="wrap">
      <h2>Punya bisnis di bidang serupa?</h2>
      <p>Saya bisa membuat versi yang sesuai dengan produk, harga, dan cara kerja tim Anda.</p>
      <div class="actions">
        ${HAS_WA ? `<a class="pill" ${waAttrs(`Halo Rifyan, saya sudah melihat project ${p.name} di website Anda. Saya ingin diskusi untuk bisnis saya: ...`)}>${ICON.wa}<span>Diskusi via WhatsApp</span></a>` : `<a class="pill" href="/#kontak">Ceritakan bisnis Anda <span aria-hidden="true">→</span></a>`}
        ${projects.length > 1 ? `<a class="pill pill-outline" href="/karya/${next.slug}/">Project berikutnya: ${esc(next.name)} <span aria-hidden="true">→</span></a>` : `<a class="pill pill-outline" href="/#proses">Lihat cara kerja <span aria-hidden="true">→</span></a>`}
      </div>
    </div>
  </section>
</article>`;

  return layout({
    title: `${p.fullName || p.name} | Case study ${site.name}`,
    description: p.summary,
    pathname: `/karya/${p.slug}/`,
    ogImage: p.ogImage ? `/karya/${p.slug}/${p.ogImage}` : null,
    body,
    jsonld: {
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      name: p.fullName || p.name,
      description: p.summary,
      dateCreated: p.year,
      creator: { "@type": "Person", name: site.owner },
      url: `${SITE_URL}/karya/${p.slug}/`,
      ...(p.liveUrl ? { sameAs: p.liveUrl } : {}),
    },
    bodyClass: "page-case",
  });
}

function simplePage({ pathname, title, heading, text, links }) {
  return layout({
    title: `${title} | ${site.name}`,
    description: text,
    pathname,
    body: `<section class="simple"><div class="wrap"><h1>${heading}</h1><p class="lead">${esc(text)}</p><div class="actions">${links}</div></div></section>`,
    bodyClass: "page-simple",
  });
}

// ---------- write ----------
const write = (rel, html) => {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
};

write("index.html", renderHome());
projects.forEach((p, i) => write(`karya/${p.slug}/index.html`, renderCase(p, i)));
write("terima-kasih/index.html", simplePage({
  pathname: "/terima-kasih/", title: "Pesan terkirim", heading: "Pesan Anda sudah <em>terkirim.</em>",
  text: "Terima kasih. Saya akan membalas lewat kontak yang Anda tulis, maksimal 2 hari kerja.",
  links: `<a class="pill" href="/">Kembali ke beranda</a><a class="pill pill-outline" href="/#karya">Lihat karya</a>`,
}).replace("<head>", '<head>\n<meta name="robots" content="noindex">'));
write("404.html", simplePage({
  pathname: "/404.html", title: "Halaman tidak ditemukan", heading: "Halaman ini <em>tidak ada.</em>",
  text: "Link yang Anda buka mungkin salah ketik atau sudah dipindahkan.",
  links: `<a class="pill" href="/">Ke beranda</a><a class="pill pill-outline" href="/#karya">Lihat karya</a>`,
}).replace("<head>", '<head>\n<meta name="robots" content="noindex">'));

const today = new Date().toISOString().slice(0, 10);
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE_URL}/</loc><lastmod>${today}</lastmod></url>
${projects.map((p) => `  <url><loc>${SITE_URL}/karya/${p.slug}/</loc><lastmod>${today}</lastmod></url>`).join("\n")}
</urlset>
`);
write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

console.log(`Selesai: ${projects.length} project, ${2 + projects.length + 2} halaman di dist/ (URL: ${SITE_URL})`);
if (warnings.length) console.log("\nPERHATIAN:\n- " + warnings.join("\n- "));
