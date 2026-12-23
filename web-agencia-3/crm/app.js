/* =========================================================
   APOLO MK · Panel de tarjetas NFC y QR
   Sin dependencias salvo qrcode.js
   ========================================================= */
(function () {
  "use strict";

  var root = document.getElementById("app");
  var BASE = window.location.origin;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var state = { admin: null, clients: null, tab: "clientes", query: "", error: null };

  // ---------- Logo APOLO (mismo SVG que la web) ----------
  var A_PATH = "M388 718 L585 300 L665 300 L866 718 L778 718 L628 405 L476 718 Z";
  document.body.insertAdjacentHTML("afterbegin",
    '<svg class="svg-sprite" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="apoloArrow" gradientUnits="userSpaceOnUse" x1="497" y1="680" x2="918" y2="365"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#a855f7"/></linearGradient>' +
    '<clipPath id="apoloClip"><rect x="655" y="290" width="270" height="435"/></clipPath>' +
    '<mask id="apoloGap" maskUnits="userSpaceOnUse" x="380" y="290" width="545" height="435"><rect x="380" y="290" width="545" height="435" fill="#fff"/><path d="M600 640 C700 600 790 540 860 455" stroke="#000" stroke-width="48" fill="none" clip-path="url(#apoloClip)"/></mask>' +
    '<symbol id="apolo-mark" viewBox="380 290 545 435"><path d="' + A_PATH + '" style="fill:#fff" mask="url(#apoloGap)"/>' +
    '<path d="M497 668 C620 625 760 560 842 450 L870 466 C792 572 640 640 500 677 Z" style="fill:url(#apoloArrow)"/>' +
    '<polygon points="790,428 918,365 903,492 872,464 848,449" style="fill:url(#apoloArrow)"/></symbol></defs></svg>');

  function lockup(variant) {
    var s = document.createElement("span");
    s.className = "lockup " + (variant || "");
    s.innerHTML = '<svg class="mark" viewBox="0 0 545 435" aria-hidden="true"><use href="#apolo-mark" width="545" height="435"/></svg>' +
      '<span class="lk-text"><span class="lk-apolo">APOLO</span><span class="lk-mk"><i></i>MARKETING<i></i></span></span>';
    return s;
  }

  var ICONS = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
    nfc: '<path d="M6 8.3a6 6 0 0 1 0 7.4M9.5 6a10 10 0 0 1 0 12M13 4a14 14 0 0 1 0 16"/><circle cx="3" cy="12" r="1"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    down: '<path d="M12 3v12M6 11l6 6 6-6M4 21h16"/>',
    ext: '<path d="M14 4h6v6M10 14 20 4M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    print: '<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
    file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 15h4"/><path d="M15.5 9.5a3 3 0 0 1 0 4M18 8a6 6 0 0 1 0 7"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'
  };
  function icon(name) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2");
    s.setAttribute("stroke-linecap", "round");
    s.setAttribute("stroke-linejoin", "round");
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("width", "18");
    s.setAttribute("height", "18");
    s.setAttribute("class", "ic");
    s.innerHTML = ICONS[name] || "";
    return s;
  }

  // ---------- utilidades ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "style" && typeof v === "object") Object.keys(v).forEach(function (p) { el.style.setProperty(p, v[p]); });
      else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), v);
      else if (k === "value") el.value = v;
      else el.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) return c.forEach(function (x) { append(el, x); });
    el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }

  function api(path, method, body) {
    return fetch(path, {
      method: method || "GET",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "same-origin"
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || "Algo ha fallado. Inténtalo otra vez.");
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function slugify(v) {
    return String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  }
  function hostOf(url) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return url; } }
  function isFree(c) { return !c.name && !c.destination; }
  function initials(name) {
    var p = String(name || "").trim().split(/\s+/);
    return ((p[0] || "")[0] || "").toUpperCase() + ((p[1] || "")[0] || "").toUpperCase();
  }
  function greeting() {
    var hr = new Date().getHours();
    return hr < 6 ? "Buenas noches" : hr < 14 ? "Buenos días" : hr < 21 ? "Buenas tardes" : "Buenas noches";
  }
  function timeAgo(iso) {
    if (!iso) return "sin visitas";
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return "hace un momento";
    if (s < 3600) return "hace " + Math.floor(s / 60) + " min";
    if (s < 86400) return "hace " + Math.floor(s / 3600) + " h";
    return "hace " + Math.floor(s / 86400) + " d";
  }

  function mount(nodes) {
    root.replaceChildren();
    append(root, nodes);
    root.firstElementChild && root.firstElementChild.classList.add("view");
    bindSpotlight();
  }

  var toastTimer;
  function toast(msg) {
    var old = document.querySelector(".toast");
    if (old) old.remove();
    var t = h("div", { class: "toast", text: msg });
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, 2400);
  }

  function celebrate() {
    if (reduceMotion) return;
    var colors = ["#8b5cf6", "#d946ef", "#f0abfc", "#a78bfa", "#ffffff"];
    var wrap = h("div", { class: "burst" });
    for (var i = 0; i < 36; i++) {
      var a = Math.random() * Math.PI * 2;
      var d = 140 + Math.random() * 220;
      wrap.appendChild(h("i", { style: {
        "--c": colors[i % colors.length],
        "--x": Math.cos(a) * d + "px",
        "--y": Math.sin(a) * d + 160 + "px",
        "--r": Math.random() * 720 - 360 + "deg",
        "animation-delay": Math.random() * 120 + "ms"
      } }));
    }
    document.body.appendChild(wrap);
    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    setTimeout(function () { wrap.remove(); }, 1600);
  }

  function countUp(el, to) {
    if (reduceMotion || to < 2) { el.textContent = String(to); return; }
    var start = performance.now(), dur = 900;
    (function step(now) {
      var p = Math.min(1, (now - start) / dur);
      el.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    })(start);
  }

  function bindSpotlight() {
    root.querySelectorAll(".card").forEach(function (c) {
      c.addEventListener("pointermove", function (e) {
        var r = c.getBoundingClientRect();
        c.style.setProperty("--mx", e.clientX - r.left + "px");
        c.style.setProperty("--my", e.clientY - r.top + "px");
      });
    });
  }

  var glow = document.getElementById("cursorGlow");
  if (glow && !reduceMotion) {
    window.addEventListener("pointermove", function (e) {
      glow.style.left = e.clientX + "px";
      glow.style.top = e.clientY + "px";
    }, { passive: true });
  }

  function qrCanvas(text, size) {
    var qr = qrcode(0, "H");
    qr.addData(text);
    qr.make();
    var n = qr.getModuleCount(), margin = 2;
    var cell = Math.floor(size / (n + margin * 2));
    var canvas = document.createElement("canvas");
    canvas.width = canvas.height = cell * (n + margin * 2);
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#1c0a33";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
    }
    return canvas;
  }
  function qrDataUrl(text, size) { return qrCanvas(text, size || 1024).toDataURL("image/png"); }

  function topbar(left, title, right) {
    return h("header", { class: "crm-top" },
      h("div", { class: "crm-wrap crm-top-in" }, left, title ? h("div", { class: "crm-top-title", text: title }) : null, right || h("span", { style: { width: "72px" } })));
  }
  function backBtn(fn) { return h("button", { class: "chip-btn", onclick: fn, "aria-label": "Volver" }, icon("back"), "Volver"); }
  function field(label, input, hint, id) {
    return h("div", { class: "field" }, h("label", { for: id, text: label }), input, hint ? h("span", { class: "hint" }, hint) : null);
  }
  function errorBox(msg) { return msg ? h("div", { class: "error", text: msg }) : null; }

  // ---------- arranque ----------
  function boot() {
    api("/api/auth").then(function (data) {
      state.admin = data.admin;
      if (!data.admin) return renderAuth(data.needsSetup);
      loadClients().then(function () {
        var code = new URLSearchParams(window.location.search).get("tarjeta");
        if (code) {
          history.replaceState(null, "", "/crm/");
          var c = (state.clients || []).find(function (x) { return x.slug === code; });
          if (c) return openEditor(c);
          toast("Esa tarjeta no existe");
        }
        renderDashboard();
      });
    }).catch(function (e) {
      mount(h("div", { class: "auth" }, h("div", { class: "auth-card" }, lockup("stack xl"), errorBox(e.message))));
    });
  }

  function loadClients() {
    return api("/api/clients").then(function (d) { state.clients = d.clients; state.error = null; })
      .catch(function (e) {
        if (e.status === 401) return boot();
        state.error = e.message;
      });
  }

  // ---------- acceso ----------
  function renderAuth(needsSetup) {
    var code = h("input", { id: "code", autocapitalize: "characters", autocomplete: "one-time-code", required: true, placeholder: "APOLO-XXXXXX" });
    var user = h("input", { id: "user", autocapitalize: "none", autocomplete: "username", required: true, placeholder: "tu usuario" });
    var pass = h("input", { id: "pass", type: "password", autocomplete: needsSetup ? "new-password" : "current-password", required: true, placeholder: "••••••••" });
    var err = h("div");
    var label = needsSetup ? "Crear mi acceso" : "Entrar al panel";
    var btn = h("button", { class: "btn btn-primary btn-lg" }, label, h("span", { class: "arrow", text: "→" }));
    var form = h("form", null,
      needsSetup ? field("Código de alta", code, null, "code") : null,
      field("Usuario", user, null, "user"),
      field("Contraseña", pass, needsSetup ? "Mínimo 8 caracteres." : null, "pass"),
      err, btn);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      btn.disabled = true;
      btn.firstChild.textContent = "Un momento…";
      var body = needsSetup
        ? { action: "setup", code: code.value, username: user.value, password: pass.value }
        : { action: "login", username: user.value, password: pass.value };
      api("/api/auth", "POST", body).then(boot).catch(function (e2) {
        err.replaceChildren(); append(err, errorBox(e2.message));
        btn.disabled = false;
        btn.firstChild.textContent = label;
      });
    });
    mount(h("div", { class: "auth" },
      h("div", { class: "auth-card" },
        lockup("stack xl"),
        h("div", { style: { "margin-top": "22px" } }, h("span", { class: "eyebrow" }, h("span", { class: "dot" }), "Panel privado")),
        h("h1", null, needsSetup ? "Crea tu " : "Tus tarjetas ", h("span", { class: "grad-text", text: needsSetup ? "acceso" : "NFC y QR" })),
        h("p", { class: "sub", text: needsSetup
          ? "Primera vez: usa el código de alta para crear tu usuario y contraseña."
          : "Asigna en segundos las reseñas de Google de cada negocio." }),
        form)));
    setTimeout(function () { (needsSetup ? code : user).focus(); }, 300);
  }

  // ---------- panel ----------
  function renderDashboard() {
    var all = state.clients || [];
    var free = all.filter(isFree);
    var clients = all.filter(function (c) { return !isFree(c); });
    var visits = all.reduce(function (s, c) { return s + (c.scans_total || 0); }, 0);
    var generated = all.reduce(function (s, c) { return s + generatedOf(c); }, 0);
    var q = state.query.trim().toLowerCase();
    var pool = state.tab === "libres" ? free : clients;
    var list = q ? pool.filter(function (c) { return (c.name + " " + c.slug + " " + c.destination).toLowerCase().indexOf(q) >= 0; }) : pool;
    var username = state.admin ? state.admin.username : "";

    var search = h("input", { type: "search", placeholder: state.tab === "libres" ? "Buscar código…" : "Buscar negocio o código…", value: state.query, "aria-label": "Buscar" });
    search.addEventListener("input", function () {
      state.query = search.value;
      var pos = search.selectionStart;
      renderList();
      search.focus();
      try { search.setSelectionRange(pos, pos); } catch (e) {}
    });

    var statEls = [h("b", { text: "0" }), h("b", { text: "0" }), h("b", { text: "0" })];
    var stats = h("div", { class: "stats" },
      h("div", { class: "stat", style: { "--i": 0 } }, statEls[0], h("span", { text: "clientes activos" })),
      h("div", { class: "stat", style: { "--i": 1 } }, statEls[1], h("span", { text: "visitas totales" })),
      h("div", { class: "stat", style: { "--i": 2 } }, statEls[2], h("span", { text: "reseñas generadas" })));

    var tabs = h("div", { class: "tabs", role: "tablist", "data-tab": state.tab },
      h("span", { class: "ind", "aria-hidden": "true" }),
      h("button", { role: "tab", "aria-selected": String(state.tab === "clientes"), onclick: function () { switchTab("clientes"); } }, "Clientes", h("span", { class: "count", text: String(clients.length) })),
      h("button", { role: "tab", "aria-selected": String(state.tab === "libres"), onclick: function () { switchTab("libres"); } }, "Libres", h("span", { class: "count", text: String(free.length) })));

    var listWrap = h("div");
    function renderList() {
      var ql = state.query.trim().toLowerCase();
      var items = ql ? pool.filter(function (c) { return (c.name + " " + c.slug + " " + c.destination).toLowerCase().indexOf(ql) >= 0; }) : pool;
      listWrap.replaceChildren();
      append(listWrap, [
        state.clients === null && !state.error ? h("p", { class: "intro", text: "Cargando…" }) : null,
        state.clients && !items.length ? emptyState(ql) : null,
        h("div", { class: "list" }, items.map(clientCard))]);
      bindSpotlight();
    }

    var intro = state.tab === "clientes"
      ? h("p", { class: "intro", text: "Toca un negocio para cambiar a dónde llevan su QR y su tarjeta NFC." })
      : h("div", null,
          h("p", { class: "intro", text: "Tarjetas impresas sin negocio. Al cerrar una venta, acerca la tarjeta al móvil con la sesión abierta o tócala aquí." }),
          h("div", { class: "actions", style: { "margin-bottom": "14px" } },
            h("button", { class: "btn btn-primary", onclick: createCards }, icon("plus"), "Crear tarjetas"),
            free.length ? h("button", { class: "btn btn-ghost", onclick: function () { openPrint(free.map(function (c) { return c.slug; })); } }, icon("print"), "Imprimir QR") : null,
            free.length ? h("button", { class: "btn btn-ghost", onclick: function () { downloadCsv(free); } }, icon("file"), "CSV") : null));

    mount(h("div", null,
      topbar(lockup(""), null, h("button", { class: "chip-btn", onclick: openSettings, "aria-label": "Ajustes" }, h("span", { class: "avatar", text: (username[0] || "A") }), username)),
      h("main", { class: "crm-wrap", style: { "padding-bottom": "120px" } },
        h("section", { class: "hello" },
          h("span", { class: "eyebrow" }, h("span", { class: "dot" }), "Reseñas Google · NFC · QR"),
          h("h1", null, greeting() + ", ", h("span", { class: "grad-text", text: username || "Apolo" })),
          h("p", { text: "Tu centro de control para las tarjetas de reseñas de tus clientes." })),
        stats, state.tab === "clientes" && clients.length ? overviewPanel() : null, tabs, intro,
        h("div", { class: "search" }, icon("search"), search),
        errorBox(state.error),
        listWrap),
      h("button", { class: "btn btn-primary fab", onclick: function () { openEditor(null); } }, icon("plus"), "Nuevo cliente")));
    renderList();
    countUp(statEls[0], clients.filter(function (c) { return c.active && c.destination; }).length);
    countUp(statEls[1], visits);
    countUp(statEls[2], generated);
  }

  function switchTab(t) {
    if (state.tab === t) return;
    state.tab = t;
    state.query = "";
    renderDashboard();
  }

  function emptyState(q) {
    if (q) return h("div", { class: "empty" }, h("div", { class: "big", text: "🔍" }), "No hay nada que coincida con “" + q + "”.");
    return state.tab === "clientes"
      ? h("div", { class: "empty" }, h("div", { class: "big", text: "✨" }), "Aún no hay clientes. Asigna una tarjeta libre o pulsa ", h("b", { text: "Nuevo cliente" }), ".")
      : h("div", { class: "empty" }, h("div", { class: "big", text: "🪪" }), "No quedan tarjetas libres. Pulsa ", h("b", { text: "Crear tarjetas" }), " para generar códigos.");
  }

  function clientCard(c, i) {
    var free = isFree(c);
    var pill = free ? h("span", { class: "pill free", text: "LIBRE" })
      : !c.destination ? h("span", { class: "pill empty", text: "SIN ENLACE" })
      : c.active ? h("span", { class: "pill on", text: "ACTIVO" })
      : h("span", { class: "pill off", text: "PAUSADO" });
    return h("button", { class: "card", style: { "--i": Math.min(i, 12) }, onclick: function () { openEditor(c); } },
      h("span", { class: "ico" }, free ? icon("card") : initials(c.name) || icon("card")),
      h("span", { class: "name", text: c.name || "Tarjeta " + c.slug.toUpperCase() }),
      pill,
      h("span", { class: "dest" }, "/r/" + c.slug + "  →  ", h("b", { text: c.destination ? hostOf(c.destination) : "web de Apolo" })),
      free ? null : h("span", { class: "meta" },
        h("span", null, icon("eye"), c.scans_total + (c.scans_total === 1 ? " visita" : " visitas")),
        c.reviews_base !== null && c.reviews_base !== undefined
          ? h("span", null, icon("star"), "+" + generatedOf(c) + (generatedOf(c) === 1 ? " reseña" : " reseñas"))
          : h("span", null, icon("star"), timeAgo(c.last_scan))));
  }

  function generatedOf(c) {
    if (c.reviews_count === null || c.reviews_count === undefined || c.reviews_base === null || c.reviews_base === undefined) return 0;
    return Math.max(0, c.reviews_count - c.reviews_base);
  }

  function createCards() {
    var raw = window.prompt("¿Cuántas tarjetas libres quieres crear? (máx. 200)", "20");
    var count = Number(raw);
    if (!raw || !count || count < 1) return;
    api("/api/clients?batch=1", "POST", { count: count }).then(function (d) {
      toast(d.codes.length + " tarjetas creadas");
      return loadClients().then(function () { state.tab = "libres"; openPrint(d.codes); });
    }).catch(function (e) { state.error = e.message; renderDashboard(); });
  }

  function downloadCsv(rows) {
    var lines = ["codigo,url"].concat(rows.map(function (c) { return [c.slug.toUpperCase(), BASE + "/r/" + c.slug].join(","); }));
    var a = h("a", { href: "data:text/csv;charset=utf-8," + encodeURIComponent(lines.join("\n")), download: "tarjetas-apolo.csv" });
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // ---------- editor ----------
  function openEditor(c) {
    var isNew = !c;
    var isBlank = c && isFree(c);
    var d = c ? Object.assign({}, c) : { name: "", slug: "", destination: "", notes: "", active: 1 };
    var slugTouched = false;
    var active = !!d.active;

    var name = h("input", { id: "name", value: d.name, placeholder: "Ej. Juncal Alimentación", autocomplete: "off" });
    var slug = h("input", { id: "slug", value: d.slug, autocapitalize: "none" });
    name.addEventListener("input", function () { if (isNew && !slugTouched) slug.value = slugify(name.value); });
    slug.addEventListener("input", function () { slugTouched = true; });
    var dest = h("input", { id: "dest", type: "url", inputmode: "url", autocapitalize: "none", placeholder: "https://g.page/r/…/review", value: d.destination });
    var placeId = h("input", { id: "pid", value: d.place_id || "", placeholder: "ChIJ…", autocapitalize: "none", autocomplete: "off", spellcheck: "false" });
    var notes = h("textarea", { id: "notes", placeholder: "Contacto, plan contratado, fecha de entrega de la tarjeta…" });
    notes.value = d.notes || "";
    var finder = reviewFinder(function (r) {
      dest.value = r.review_url;
      if (r.place_id) placeId.value = r.place_id;
      if (!name.value.trim() && r.name) {
        name.value = r.name;
        if (isNew && !slugTouched) slug.value = slugify(r.name);
      }
    }, function () { return name.value; });
    var err = h("div");

    var activeSwitch = h("button", { type: "button", class: "switch", role: "switch", "aria-checked": String(active), "aria-label": "Enlace activo" });
    activeSwitch.addEventListener("click", function () { active = !active; activeSwitch.setAttribute("aria-checked", String(active)); });

    var stats = c && !isBlank ? statsPanel(c) : null;

    var codeField = isNew
      ? field("Enlace fijo (el que va en el QR y la tarjeta)", h("div", { class: "prefix" }, h("span", { text: "/r/" }), slug), "Se crea una vez y no cambia nunca.", "slug")
      : h("div", { class: "field" }, h("label", { text: "Código de la tarjeta" }),
          h("div", null, h("span", { class: "code-badge", text: d.slug.toUpperCase() })),
          h("span", { class: "hint", text: "Va impreso en el QR y grabado en el chip. No cambia nunca." }));

    var saveLabel = isNew ? "Crear cliente" : isBlank ? "Asignar tarjeta" : "Guardar cambios";
    var saveBtn = h("button", { class: "btn btn-primary btn-lg" }, saveLabel, h("span", { class: "arrow", text: "→" }));
    saveBtn.addEventListener("click", function () {
      saveBtn.disabled = true;
      saveBtn.firstChild.textContent = "Guardando…";
      var body = { name: name.value, destination: dest.value, nfc_destination: "", place_id: placeId.value.trim(), notes: notes.value, active: active };
      var p = isNew
        ? api("/api/clients", "POST", Object.assign({ slug: slugify(slug.value || name.value) }, body))
        : api("/api/clients?code=" + encodeURIComponent(d.slug), "PUT", body);
      p.then(function (res) {
        if (isBlank || isNew) celebrate();
        toast(isNew ? "Cliente creado" : isBlank ? "¡Tarjeta asignada!" : "Cambios guardados");
        var code = isNew ? res.slug : d.slug;
        return loadClients().then(function () {
          var fresh = (state.clients || []).find(function (x) { return x.slug === code; });
          if (fresh) openEditor(fresh); else renderDashboard();
        });
      }).catch(function (e) {
        if (e.status === 401) return boot();
        err.replaceChildren(); append(err, errorBox(e.message));
        saveBtn.disabled = false;
        saveBtn.firstChild.textContent = saveLabel;
      });
    });

    var del = !isNew ? h("button", { class: "danger-link", type: "button", text: "Borrar " + (isBlank ? "tarjeta" : "cliente"), onclick: function () {
      if (!window.confirm("¿Borrar " + (d.name || "esta tarjeta") + "? Su QR y su tarjeta NFC dejarán de llevar a su enlace.")) return;
      api("/api/clients?code=" + encodeURIComponent(d.slug), "DELETE").then(function () {
        toast("Borrado");
        return loadClients().then(renderDashboard);
      }).catch(function (e) { err.replaceChildren(); append(err, errorBox(e.message)); });
    } }) : null;

    var title = isNew ? "Nuevo cliente" : isBlank ? "Asignar " + d.slug.toUpperCase() : d.name;
    mount(h("div", null,
      topbar(backBtn(function () { renderDashboard(); window.scrollTo(0, 0); }), title),
      h("div", { class: "crm-wrap" },
        isBlank ? h("section", { class: "hello" },
          h("span", { class: "eyebrow" }, h("span", { class: "dot" }), "Venta in situ"),
          h("h1", null, "Asigna esta ", h("span", { class: "grad-text", text: "tarjeta" })),
          h("p", { text: "Pon el nombre del negocio y su enlace de reseñas. En cuanto guardes, el QR y el NFC llevarán ahí." })) : null,
        stats,
        h("section", { class: "panel", style: { "--i": 0 } },
          h("h3", null, h("span", { class: "n", text: "1" }), "Negocio"),
          field("Nombre del negocio", name, null, "name"),
          codeField),
        h("section", { class: "panel", style: { "--i": 1 } },
          h("h3", null, h("span", { class: "n", text: "2" }), "Destino de las reseñas"),
          finder,
          field("Enlace de reseñas (el que abre el QR y el NFC)", dest, "Se rellena solo al elegir el negocio. También puedes pegarlo a mano.", "dest"),
          field("Place ID de Google (para las estadísticas de reseñas)", placeId, "Se rellena solo al buscar el negocio. Sirve para contar cuántas reseñas tiene y cuántas se han generado desde que tiene la tarjeta.", "pid")),
        h("section", { class: "panel", style: { "--i": 2 } },
          h("div", { class: "toggle" },
            h("div", null, h("strong", { text: "Enlace activo" }), h("div", { class: "hint", text: "Si lo pausas, el QR y la tarjeta llevan a la web de Apolo." })),
            activeSwitch),
          field("Notas", notes, null, "notes")),
        err,
        !isNew ? shareLinks(d.slug, d.name) : h("p", { class: "hint", style: { margin: "16px 4px" }, text: "Al crear el cliente tendrás su QR para descargar y el botón para grabar la tarjeta NFC." }),
        del),
      h("div", { class: "savebar" }, h("div", { class: "crm-wrap", style: { padding: 0 } }, saveBtn))));
    window.scrollTo(0, 0);
    if (isBlank || isNew) setTimeout(function () { name.focus(); }, 350);
  }

  // ---------- gráficas (SVG, una serie por gráfica, con tooltip) ----------
  var SVGNS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }
  function shortDay(day) {
    var p = day.split("-");
    return Number(p[2]) + " " + ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][Number(p[1]) - 1];
  }
  var gradN = 0;

  // points: [{ day, v }]. kind: "line" o "bar".
  function chart(title, points, opts) {
    opts = opts || {};
    var fmt = opts.format || function (v) { return String(v); };
    var unit = opts.unit || "";
    var wrap = h("div", { class: "chart" });
    var last = points.length ? points[points.length - 1].v : null;
    append(wrap, h("div", { class: "chart-head" }, h("strong", { text: title }), last !== null ? h("span", { text: fmt(last) + unit }) : null));
    if (points.length < 2) {
      append(wrap, h("p", { class: "hint chart-empty", text: points.length ? "Con un solo día de datos aún no hay gráfica. Mañana aparecerá la evolución." : "Aún no hay datos." }));
      return wrap;
    }
    var W = 320, H = 120, pl = 30, pr = 8, pt = 10, pb = 20;
    var vals = points.map(function (p) { return p.v; });
    var lo = opts.min !== undefined ? opts.min : Math.min.apply(null, vals);
    var hi = Math.max.apply(null, vals);
    if (opts.kind === "bar") lo = 0;
    if (hi === lo) { hi = lo + (opts.step || 1); if (opts.kind !== "bar" && opts.min === undefined) lo = Math.max(0, lo - (opts.step || 1)); }
    var isBar = opts.kind === "bar";
    var plotW = W - pl - pr;
    var slot = plotW / points.length;
    // Barras: cada día ocupa su hueco, dentro del eje. Líneas: de borde a borde.
    var x = isBar
      ? function (i) { return pl + (i + 0.5) * slot; }
      : function (i) { return pl + (points.length === 1 ? 0 : (i / (points.length - 1)) * plotW); };
    var y = function (v) { return pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb); };
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, class: "chart-svg", role: "img", "aria-label": title + ": de " + fmt(vals[0]) + " a " + fmt(last) + unit });
    var id = "cg" + (++gradN);
    var defs = svgEl("defs");
    // En coordenadas del gráfico: con "objectBoundingBox" una línea plana (nota constante) no se pinta.
    var lg = svgEl("linearGradient", { id: id, gradientUnits: "userSpaceOnUse", x1: pl, x2: W - pr, y1: 0, y2: 0 });
    lg.appendChild(svgEl("stop", { offset: "0", "stop-color": "#8b5cf6" }));
    lg.appendChild(svgEl("stop", { offset: "1", "stop-color": "#e879f9" }));
    defs.appendChild(lg);
    svg.appendChild(defs);
    [lo, hi].forEach(function (v) {
      svg.appendChild(svgEl("line", { x1: pl, x2: W - pr, y1: y(v), y2: y(v), class: "grid" }));
      var t = svgEl("text", { x: pl - 6, y: y(v) + 3, "text-anchor": "end", class: "axis" });
      t.textContent = fmt(v);
      svg.appendChild(t);
    });
    [0, points.length - 1].forEach(function (i, k) {
      var t = svgEl("text", { x: isBar ? (k ? W - pr : pl) : x(i), y: H - 5, "text-anchor": k ? "end" : "start", class: "axis" });
      t.textContent = shortDay(points[i].day);
      svg.appendChild(t);
    });
    var bw = Math.max(2, Math.min(28, slot - Math.max(2, slot * 0.25)));
    if (isBar) {
      points.forEach(function (p, i) {
        var top = y(p.v), bh = Math.max(p.v ? 2 : 1, y(0) - top);
        svg.appendChild(svgEl("rect", { x: x(i) - bw / 2, y: y(0) - bh, width: bw, height: bh, rx: Math.min(3, bw / 2), fill: p.v ? "url(#" + id + ")" : "rgba(196,181,253,.18)" }));
      });
    } else {
      var d = points.map(function (p, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p.v).toFixed(1); }).join(" ");
      svg.appendChild(svgEl("path", { d: d + " L" + x(points.length - 1) + " " + (H - pb) + " L" + pl + " " + (H - pb) + " Z", class: "area" }));
      svg.appendChild(svgEl("path", { d: d, fill: "none", stroke: "url(#" + id + ")", "stroke-width": "2", "stroke-linejoin": "round", "stroke-linecap": "round" }));
    }
    var cross = svgEl("line", { y1: pt, y2: H - pb, class: "cross" });
    var dot = svgEl("circle", { r: 4, class: "dot" });
    svg.appendChild(cross);
    svg.appendChild(dot);
    var tip = h("div", { class: "chart-tip" });
    function show(e) {
      var r = svg.getBoundingClientRect();
      var px = ((e.clientX - r.left) / r.width) * W;
      var i = isBar ? Math.floor((px - pl) / slot) : Math.round(((px - pl) / plotW) * (points.length - 1));
      i = Math.max(0, Math.min(points.length - 1, i));
      var p = points[i];
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i));
      dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(p.v));
      tip.textContent = shortDay(p.day) + " · " + fmt(p.v) + unit;
      tip.style.left = ((x(i) / W) * 100) + "%";
      wrap.classList.add("hover");
    }
    svg.addEventListener("pointermove", show);
    svg.addEventListener("pointerdown", show);
    svg.addEventListener("pointerleave", function () { wrap.classList.remove("hover"); });
    append(wrap, h("div", { class: "chart-box" }, svg, tip));
    return wrap;
  }

  function fmtInt(v) { return String(Math.round(v)); }
  function fmtStars(v) { return v === null || v === undefined ? "–" : Number(v).toFixed(v % 1 ? 2 : 1).replace(/0$/, "").replace(".", ","); }

  // Reparto de estrellas de las reseñas nuevas que Google deja ver.
  function starsBlock(stars, count, note) {
    var max = Math.max(1, stars[1], stars[2], stars[3], stars[4], stars[5]);
    return h("div", { class: "chart" },
      h("div", { class: "chart-head" }, h("strong", { text: "Valoración de las reseñas nuevas" }), h("span", { text: count + (count === 1 ? " vista" : " vistas") })),
      count ? h("div", { class: "starbars" }, [5, 4, 3, 2, 1].map(function (n) {
        return h("div", { class: "starbar" },
          h("span", { class: "lbl", text: n + "★" }),
          h("span", { class: "track" }, h("span", { class: "fill", style: { width: ((stars[n] / max) * 100) + "%" } })),
          h("b", { text: String(stars[n]) }));
      })) : null,
      h("p", { class: "hint", style: { margin: "8px 2px 0" }, text: note }));
  }

  var STARS_NOTE = "Google solo enseña 5 reseñas por negocio (las que él elige), así que aquí salen las estrellas de las reseñas nuevas que han aparecido entre esas 5. La nota media sí es la de todas.";

  // Apuntar a mano nº de reseñas y nota (lo que se ve en la ficha de Google Maps).
  function manualForm(c, r) {
    var cnt = h("input", { type: "number", inputmode: "numeric", min: "0", placeholder: r.count !== null ? String(r.count) : "Ej. 343", "aria-label": "Número de reseñas" });
    var rat = h("input", { type: "text", inputmode: "decimal", placeholder: r.rating ? fmtRating(r.rating) : "Ej. 4,9", "aria-label": "Nota media" });
    var btn = h("button", { class: "btn btn-primary", type: "button", text: "Guardar" });
    var err = h("div");
    btn.addEventListener("click", function () {
      btn.disabled = true;
      api("/api/stats?code=" + encodeURIComponent(c.slug), "POST", { count: cnt.value, rating: rat.value }).then(function () {
        toast("Reseñas apuntadas");
        return loadClients().then(function () {
          var fresh = (state.clients || []).find(function (x) { return x.slug === c.slug; });
          if (fresh) openEditor(fresh);
        });
      }).catch(function (e) {
        if (e.status === 401) return boot();
        btn.disabled = false;
        err.replaceChildren(); append(err, errorBox(e.message));
      });
    });
    return h("details", { class: "manual", open: r.count === null && !r.hasKey ? "" : null },
      h("summary", { text: "Apuntar reseñas a mano" }),
      h("div", { class: "manual-row" },
        h("label", null, h("span", { text: "Reseñas" }), cnt),
        h("label", null, h("span", { text: "Nota" }), rat),
        btn),
      err);
  }

  function overviewPanel() {
    var box = h("section", { class: "panel stats-panel overview", style: { "--i": 1 } }, h("h3", null, icon("star"), "Reseñas de todos los clientes"), h("p", { class: "hint", text: "Cargando…" }));
    api("/api/stats?all=1").then(function (d) {
      box.replaceChildren(h("h3", null, icon("star"), "Reseñas de todos los clientes"));
      if (!d.days.length) {
        append(box, h("p", { class: "hint", text: d.hasKey
          ? "Aún no hay datos. Se empiezan a guardar al asignar una tarjeta con su Place ID (y cada día a las 8:00)."
          : "Aún no hay datos. Apunta las reseñas de cada cliente en su ficha (Estadísticas → Apuntar reseñas) o conecta SerpApi (SERPAPI_KEY en Vercel) para que se guarden solas." }));
        return;
      }
      var days = d.days;
      append(box, [
        chart("Reseñas generadas (acumulado)", days.map(function (p) { return { day: p.day, v: p.generated }; }), { format: fmtInt }),
        chart("Reseñas nuevas por día", days.map(function (p) { return { day: p.day, v: p.new }; }), { kind: "bar", format: fmtInt }),
        chart("Nota media de los clientes", days.map(function (p) { return { day: p.day, v: p.rating }; }), { format: fmtStars, unit: " ★", step: 0.1 }),
        starsBlock(d.new_reviews.stars, d.new_reviews.count, STARS_NOTE),
        d.clients.length ? h("div", { class: "chart" },
          h("div", { class: "chart-head" }, h("strong", { text: "Por cliente" }), h("span", { text: "generadas · nota" })),
          h("ul", { class: "rank" }, d.clients.map(function (c) {
            return h("li", null, h("span", { class: "rn", text: c.name }), h("b", { text: "+" + c.generated }), h("span", { class: "rr", text: "★ " + fmtRating(c.rating) }));
          }))) : null]);
    }).catch(function (e) {
      if (e.status === 401) return boot();
      box.replaceChildren(h("h3", null, icon("star"), "Reseñas de todos los clientes"), errorBox(e.message));
    });
    return box;
  }

  // ---------- estadísticas de una tarjeta ----------
  function fmtRating(r) { return r ? r.toFixed(1).replace(".", ",") : "–"; }
  function fmtDate(iso) {
    if (!iso) return "";
    try { return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return iso.slice(0, 10); }
  }

  function statsPanel(c) {
    var box = h("section", { class: "panel stats-panel", style: { "--i": 0 } },
      h("h3", null, icon("star"), "Estadísticas"),
      h("p", { class: "hint", text: "Cargando…" }));
    api("/api/stats?code=" + encodeURIComponent(c.slug)).then(function (d) {
      var r = d.reviews, sc = d.scans;
      var last30 = sc.days.reduce(function (s, x) { return s + x.n; }, 0);
      var max = Math.max(1, Math.max.apply(null, sc.days.map(function (x) { return x.n; })));
      var known = sc.ios + sc.android + sc.otros;
      var pct = function (n) { return known ? Math.round((n / known) * 100) + "%" : "–"; };

      var reviewBlock;
      var src = r.source || {};
      var srcNote = src.provider === "serpapi"
        ? "Se actualiza solo con SerpApi (plan gratis: " + src.used + " de " + src.monthly + " consultas usadas este mes)."
        : src.provider === "google" ? "Se actualiza solo cada día con Google." : "Sin actualización automática: apunta las reseñas a mano cuando quieras.";
      if (r.count === null && (!r.hasKey || !r.place_id)) {
        reviewBlock = h("div", null,
          h("p", { class: "hint", text: !r.hasKey
            ? "Apunta cuántas reseñas y qué nota tiene hoy en Google. Ese día cuenta como el inicio; cada vez que lo apuntes se añade un punto a las gráficas."
            : "Para que se actualice solo, busca el negocio en el apartado 2 (se rellena el Place ID) y guarda. También puedes apuntarlo a mano." }),
          manualForm(c, r));
      } else if (r.count === null) {
        reviewBlock = h("div", null, errorBox(r.error ? r.error : "Aún no hay datos de reseñas."), manualForm(c, r));
      } else {
        var dRating = r.base_rating ? r.rating - r.base_rating : 0;
        reviewBlock = h("div", null,
          h("div", { class: "mini-stats big" },
            h("div", { class: "stat", style: { "--i": 0 } }, h("b", { class: "grad-text", text: "+" + r.generated }), h("span", { text: "reseñas generadas" })),
            h("div", { class: "stat", style: { "--i": 1 } }, h("b", { text: "★ " + fmtRating(r.rating) }), h("span", { text: r.count + " reseñas en Google" }))),
          h("p", { class: "hint", style: { margin: "10px 2px 0" }, text:
            "Desde el " + fmtDate(r.base_at) + ": de " + r.base + " a " + r.count + " reseñas" +
            (Math.abs(dRating) >= 0.05 ? ", nota " + fmtRating(r.base_rating) + " → " + fmtRating(r.rating) : "") +
            (sc.total && r.generated ? ". Aprox. " + Math.round((r.generated / sc.total) * 100) + "% de las visitas acaban en reseña." : ".") +
            " Cuenta todas las reseñas nuevas del negocio, no solo las de la tarjeta." }),
          r.error ? errorBox("No se pudo actualizar ahora: " + r.error) : null,
          chart("Número de reseñas", r.history.map(function (p) { return { day: p.day, v: p.count }; }), { format: fmtInt }),
          chart("Reseñas nuevas por día", r.history.map(function (p) { return { day: p.day, v: p.new }; }), { kind: "bar", format: fmtInt }),
          chart("Nota media en Google", r.history.map(function (p) { return { day: p.day, v: p.rating }; }), { format: fmtStars, unit: " ★", step: 0.1 }),
          src.provider === "google" ? starsBlock(r.new_reviews.stars, r.new_reviews.count, STARS_NOTE) : null,
          h("p", { class: "hint", style: { margin: "12px 2px 0" }, text: srcNote }),
          manualForm(c, r));
      }

      var bars = h("div", { class: "bars", role: "img", "aria-label": last30 + " visitas en los últimos 30 días" },
        sc.days.map(function (x) {
          return h("span", { class: "bar" + (x.n ? "" : " zero"), style: { "--h": Math.max(4, Math.round((x.n / max) * 100)) + "%" }, title: x.day + ": " + x.n });
        }));

      box.replaceChildren();
      append(box, [
        h("h3", null, icon("star"), "Estadísticas"),
        reviewBlock,
        h("div", { class: "mini-stats" },
          h("div", { class: "stat" }, h("b", { text: String(sc.total) }), h("span", { text: "visitas totales (QR + NFC)" })),
          h("div", { class: "stat" }, h("b", { style: { "font-size": "1.05rem", "padding": "6px 0" }, text: timeAgo(c.last_scan) }), h("span", { text: "última visita" }))),
        h("div", { class: "chart-head" }, h("strong", { text: "Últimos 30 días" }), h("span", { text: last30 + (last30 === 1 ? " visita" : " visitas") })),
        bars,
        known ? h("div", { class: "split" },
          h("span", null, "iPhone ", h("b", { text: pct(sc.ios) })),
          h("span", null, "Android ", h("b", { text: pct(sc.android) })),
          sc.otros ? h("span", null, "Otros ", h("b", { text: pct(sc.otros) })) : null) : null]);
    }).catch(function (e) {
      if (e.status === 401) return boot();
      box.replaceChildren(h("h3", null, icon("star"), "Estadísticas"), errorBox(e.message));
    });
    return box;
  }

  // Busca el negocio (nombre exacto, enlace de Google Maps o Place ID) y saca su enlace de reseña.
  function reviewFinder(onPick, currentName) {
    var q = h("input", { type: "search", placeholder: "Nombre exacto del negocio o enlace de Maps", autocapitalize: "none", autocomplete: "off", enterkeyhint: "search", "aria-label": "Buscar negocio en Google Maps" });
    var btn = h("button", { class: "btn btn-primary", type: "button" }, icon("search"), "Buscar");
    var out = h("div", { class: "finder-out", "aria-live": "polite" });

    function pick(r, card) {
      onPick(r);
      out.querySelectorAll(".finder-item").forEach(function (x) { x.classList.toggle("picked", x === card); });
      toast("Enlace de reseñas listo");
    }

    function run() {
      var text = q.value.trim() || String(currentName() || "").trim();
      if (!text) { q.focus(); return; }
      if (!q.value.trim()) q.value = text;
      btn.disabled = true;
      out.replaceChildren(h("p", { class: "hint", text: "Buscando en Google Maps…" }));
      api("/api/review-link", "POST", { q: text }).then(function (d) {
        out.replaceChildren();
        var items = d.results.map(function (r) {
          var card = h("div", { class: "finder-item" },
            h("div", { class: "fi-text" },
              h("strong", { text: r.name || "Negocio encontrado" }),
              r.address ? h("span", { text: r.address }) : null),
            h("div", { class: "fi-actions" },
              h("a", { class: "chip-btn", href: r.review_url, target: "_blank", rel: "noreferrer", "aria-label": "Probar enlace" }, icon("ext"), "Probar"),
              h("button", { class: "btn btn-primary", type: "button", text: "Usar" })));
          card.querySelector("button").addEventListener("click", function () { pick(r, card); });
          return card;
        });
        append(out, items);
        if (d.results.length === 1) pick(d.results[0], items[0]);
        else append(out, h("p", { class: "hint", text: "Hay varios con ese nombre: elige el bueno por la dirección." }));
      }).catch(function (e) {
        if (e.status === 401) return boot();
        out.replaceChildren(errorBox(e.message));
      }).then(function () { btn.disabled = false; });
    }

    btn.addEventListener("click", run);
    q.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); run(); } });
    return h("div", { class: "finder" },
      h("label", { class: "finder-label", text: "Buscar el negocio en Google Maps" }),
      h("div", { class: "inline" }, q, btn),
      h("p", { class: "hint", style: { margin: "8px 0 0" }, text: "Escribe el nombre exacto (se busca en Madrid) o pega el enlace de Maps, también los cortos maps.app.goo.gl." }),
      out);
  }

  function shareLinks(code, name) {
    var link = BASE + "/r/" + code;
    var img = qrDataUrl(link, 1024);
    var nfcMsg = h("div", { class: "nfc-msg" });
    var canNfc = "NDEFReader" in window;

    function copyBtn(text) {
      var b = h("button", { class: "btn btn-ghost", type: "button" }, icon("copy"), "Copiar");
      b.addEventListener("click", function () {
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () {
          toast("Enlace copiado");
        }).catch(function () { window.prompt("Copia el enlace:", text); });
      });
      return b;
    }

    function writeNfc() {
      try {
        var writer = new window.NDEFReader();
        nfcMsg.replaceChildren(h("span", { class: "nfc-wave" }), "Acerca la tarjeta a la parte de atrás del móvil…");
        writer.write({ records: [{ recordType: "url", data: link }] })
          .then(function () { nfcMsg.textContent = "Tarjeta grabada. Pruébala acercándola al móvil."; celebrate(); })
          .catch(function (e) { nfcMsg.textContent = "No se pudo grabar: " + e.message; });
      } catch (e) { nfcMsg.textContent = "No se pudo grabar: " + e.message; }
    }

    return h("section", { class: "panel share", style: { "--i": 3 } },
      h("h3", { style: { "justify-content": "center" } }, icon("qr"), "Enlace de la tarjeta"),
      h("p", { class: "hint", style: { margin: 0 }, text: "El QR y el chip NFC llevan este mismo enlace. Imprime y graba una vez; luego solo cambias el destino." }),
      h("div", { class: "qr-frame" }, h("img", { src: img, alt: "QR de " + (name || code) })),
      h("div", { class: "link-url", text: link.replace(/^https?:\/\//, "") }),
      h("div", { class: "actions" },
        canNfc ? h("button", { class: "btn btn-primary", type: "button", onclick: writeNfc }, icon("nfc"), "Grabar NFC") : null,
        copyBtn(link),
        h("a", { class: "btn btn-ghost", href: img, download: "qr-" + code + ".png" }, icon("down"), "QR"),
        h("a", { class: "btn btn-ghost", href: link, target: "_blank", rel: "noreferrer" }, icon("ext"), "Probar")),
      nfcMsg,
      !canNfc ? h("p", { class: "hint", style: { "margin-top": "12px" }, text: "Para grabar el chip desde aquí, abre el panel en Chrome de Android. En iPhone, copia el enlace y grábalo con la app NFC Tools (Escribir → Añadir registro → URL)." }) : null,
      h("p", { class: "hint", style: { "margin-top": "6px" }, text: "Para el QR generativo (artístico), usa este mismo enlace con corrección de errores alta." }));
  }

  // ---------- hoja de impresión ----------
  function openPrint(codes) {
    mount(h("div", null,
      topbar(backBtn(renderDashboard), codes.length + " QR",
        h("button", { class: "chip-btn", onclick: function () { window.print(); } }, icon("print"), "Imprimir")),
      h("div", { class: "crm-wrap" }, h("p", { class: "intro", style: { "margin-top": "16px" }, text: "Imprime o guarda como PDF. Cada QR lleva su código debajo; en el chip NFC de esa tarjeta se graba el mismo enlace." })),
      h("div", { class: "print-grid" }, codes.map(function (code, i) {
        return h("figure", { style: { "--i": Math.min(i, 30) } }, h("img", { src: qrDataUrl(BASE + "/r/" + code, 600), alt: "QR " + code }), h("figcaption", { text: code.toUpperCase() }));
      }))));
    window.scrollTo(0, 0);
  }

  // ---------- ajustes ----------
  function openSettings() {
    var cur = h("input", { id: "cur", type: "password", autocomplete: "current-password" });
    var nxt = h("input", { id: "new", type: "password", autocomplete: "new-password" });
    var err = h("div");
    var form = h("form", { class: "crm-wrap" },
      h("section", { class: "hello" },
        h("span", { class: "eyebrow" }, h("span", { class: "dot" }), "Tu cuenta"),
        h("h1", null, "Ajustes de ", h("span", { class: "grad-text", text: state.admin ? state.admin.username : "" }))),
      h("section", { class: "panel" },
        h("h3", { text: "Cambiar contraseña" }),
        field("Contraseña actual", cur, null, "cur"),
        field("Contraseña nueva", nxt, "Mínimo 8 caracteres.", "new"),
        err,
        h("button", { class: "btn btn-primary btn-lg", style: { "margin-top": "18px" } }, "Guardar contraseña")),
      h("button", { class: "danger-link", type: "button", onclick: function () {
        api("/api/auth", "POST", { action: "logout" }).catch(function () {}).then(boot);
      } }, "Cerrar sesión"));
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      api("/api/auth", "POST", { action: "password", current: cur.value, next: nxt.value })
        .then(function () { toast("Contraseña cambiada"); renderDashboard(); })
        .catch(function (e2) { err.replaceChildren(); append(err, errorBox(e2.message)); });
    });
    var page = h("div", null, topbar(backBtn(renderDashboard), "Ajustes"), form);
    if (state.admin && state.admin.owner) {
      // Va fuera del formulario de contraseña (no se pueden anidar formularios).
      var team = h("section", { class: "panel team" }, h("h3", { text: "Equipo" }), h("p", { class: "hint", text: "Cargando…" }));
      var logout = form.querySelector(".danger-link");
      page.appendChild(h("div", { class: "crm-wrap" }, team, logout));
      renderTeam(team);
    }
    mount(page);
  }

  // ---------- equipo (solo el dueño) ----------
  function renderTeam(box) {
    api("/api/users").then(function (d) {
      var users = d.users || [];
      var nu = h("input", { id: "nu", autocapitalize: "none", autocomplete: "off", placeholder: "p. ej. laura" });
      var np = h("input", { id: "np", type: "text", autocomplete: "off", placeholder: "mínimo 8 caracteres" });
      var err = h("div");
      var add = h("form", { class: "team-add" },
        field("Usuario nuevo", nu, null, "nu"),
        field("Contraseña provisional", np, "Pásasela a la persona; luego puede cambiarla en sus Ajustes.", "np"),
        err,
        h("button", { class: "btn btn-primary btn-lg", style: { "margin-top": "18px" } }, "Dar acceso"));
      add.addEventListener("submit", function (e) {
        e.preventDefault();
        api("/api/users", "POST", { username: nu.value, password: np.value })
          .then(function (r) { toast("Acceso creado para " + r.username); renderTeam(box); })
          .catch(function (e2) { err.replaceChildren(); append(err, errorBox(e2.message)); });
      });
      box.replaceChildren();
      append(box, [
        h("h3", { text: "Equipo" }),
        h("p", { class: "hint", text: users.length
          ? "Estas personas pueden entrar al panel con su propio usuario y ver todas las tarjetas."
          : "Todavía no hay nadie más. Crea un usuario para cada persona que deba entrar al panel." }),
        h("ul", { class: "team-list" }, users.map(function (u) {
          return h("li", null,
            h("span", { class: "avatar", text: u.username[0] }),
            h("span", { class: "team-name", text: u.username }),
            h("button", { class: "team-del", type: "button", onclick: function () {
              if (!window.confirm("¿Quitar el acceso a " + u.username + "? Su sesión se cerrará.")) return;
              api("/api/users?username=" + encodeURIComponent(u.username), "DELETE")
                .then(function () { toast("Acceso quitado a " + u.username); renderTeam(box); })
                .catch(function (e2) { toast(e2.message); });
            } }, "Quitar"));
        })),
        add]);
    }).catch(function (e) {
      box.replaceChildren(); append(box, [h("h3", { text: "Equipo" }), errorBox(e.message)]);
    });
  }

  boot();
})();
