/* Panel CRM de enlaces NFC y QR de Apolo. Sin dependencias salvo qrcode.js. */
(function () {
  "use strict";

  var root = document.getElementById("app");
  var BASE = window.location.origin;
  var state = {
    admin: null,
    clients: null,
    tab: "clientes",
    query: "",
    error: null,
  };

  // ---------- utilidades ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), v);
      else if (k === "value") el.value = v;
      else el.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) el.appendChild(typeof x === "string" ? document.createTextNode(x) : x); });
      else el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return el;
  }

  function api(path, method, body) {
    return fetch(path, {
      method: method || "GET",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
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

  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return url; }
  }

  function isFree(c) { return !c.name && !c.destination; }

  var toastTimer;
  function toast(msg) {
    var old = document.querySelector(".crm-toast");
    if (old) old.remove();
    var t = h("div", { class: "crm-toast", text: msg });
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, 2200);
  }

  function qrCanvas(text, size) {
    var qr = qrcode(0, "H");
    qr.addData(text);
    qr.make();
    var n = qr.getModuleCount();
    var margin = 2;
    var cell = Math.floor(size / (n + margin * 2));
    var canvas = document.createElement("canvas");
    canvas.width = canvas.height = cell * (n + margin * 2);
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#160e26";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
    }
    return canvas;
  }

  function qrDataUrl(text, size) { return qrCanvas(text, size || 1024).toDataURL("image/png"); }

  function brand() {
    return h("div", { class: "crm-brand" },
      h("div", { class: "crm-mark", "aria-hidden": "true", text: "A" }),
      h("div", null, "APOLO", h("small", { text: "ENLACES NFC · QR" })));
  }

  function topbar(left, title, right) {
    return h("header", { class: "crm-top" },
      h("div", { class: "crm-wrap crm-top-in" }, left, title ? h("strong", { text: title }) : null, right || h("span", { style: "width:70px" })));
  }

  function field(label, input, hint, id) {
    return h("div", { class: "crm-field" }, h("label", { for: id, text: label }), input, hint ? h("span", { class: "crm-hint" }, hint) : null);
  }

  function errorBox(msg) { return msg ? h("div", { class: "crm-error", text: msg }) : null; }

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
      root.className = "crm crm-auth";
      root.replaceChildren(h("div", { class: "crm-auth-card" }, brand(), errorBox(e.message)));
    });
  }

  function loadClients() {
    return api("/api/clients").then(function (d) { state.clients = d.clients; state.error = null; })
      .catch(function (e) {
        if (e.status === 401) return boot();
        state.error = e.message;
      });
  }

  // ---------- login / alta ----------
  function renderAuth(needsSetup) {
    root.className = "crm crm-auth";
    var code = h("input", { id: "code", autocapitalize: "characters", required: true });
    var user = h("input", { id: "user", autocapitalize: "none", autocomplete: "username", required: true });
    var pass = h("input", { id: "pass", type: "password", autocomplete: needsSetup ? "new-password" : "current-password", required: true });
    var err = h("div");
    var btn = h("button", { class: "crm-save", text: needsSetup ? "Crear acceso" : "Entrar" });
    var form = h("form", { class: "crm-auth-card" },
      brand(),
      h("h1", { text: needsSetup ? "Crea tu acceso" : "Entra al panel" }),
      h("p", { class: "crm-sub", text: needsSetup
        ? "Primera vez: usa el código de alta para crear tu usuario y contraseña."
        : "Gestiona a dónde llevan los QR y las tarjetas NFC de tus clientes." }),
      needsSetup ? field("Código de alta", code, null, "code") : null,
      field("Usuario", user, null, "user"),
      field("Contraseña", pass, needsSetup ? "Mínimo 8 caracteres." : null, "pass"),
      err, btn);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      btn.disabled = true;
      btn.textContent = "Un momento…";
      var body = needsSetup
        ? { action: "setup", code: code.value, username: user.value, password: pass.value }
        : { action: "login", username: user.value, password: pass.value };
      api("/api/auth", "POST", body).then(boot).catch(function (e2) {
        err.replaceChildren(errorBox(e2.message));
        btn.disabled = false;
        btn.textContent = needsSetup ? "Crear acceso" : "Entrar";
      });
    });
    root.replaceChildren(form);
  }

  // ---------- lista ----------
  function renderDashboard() {
    root.className = "crm";
    var all = state.clients || [];
    var free = all.filter(isFree);
    var q = state.query.trim().toLowerCase();
    var pool = state.tab === "libres" ? free : all.filter(function (c) { return !isFree(c); });
    var list = q ? pool.filter(function (c) { return (c.name + " " + c.slug + " " + c.destination).toLowerCase().indexOf(q) >= 0; }) : pool;

    var search = h("input", { class: "crm-search", type: "search", placeholder: "Buscar cliente o código…", value: state.query });
    search.addEventListener("input", function () {
      state.query = search.value;
      var pos = search.selectionStart;
      renderDashboard();
      var s = root.querySelector(".crm-search");
      s.focus();
      try { s.setSelectionRange(pos, pos); } catch (e) {}
    });

    var tabs = h("div", { class: "crm-tabs", role: "tablist" },
      h("button", { role: "tab", "aria-selected": String(state.tab === "clientes"), onclick: function () { state.tab = "clientes"; renderDashboard(); }, text: "Clientes" }),
      h("button", { role: "tab", "aria-selected": String(state.tab === "libres"), onclick: function () { state.tab = "libres"; renderDashboard(); }, text: "Tarjetas libres (" + free.length + ")" }));

    var intro = state.tab === "clientes"
      ? h("p", { class: "crm-sub", text: "Toca un cliente para cambiar a dónde lleva su QR o su tarjeta NFC." })
      : h("div", null,
          h("p", { class: "crm-sub", text: "Tarjetas y QR ya impresos, sin negocio. Al cerrar una venta, acerca la tarjeta al móvil (con la sesión abierta) o tócala aquí y pon el enlace de reseñas del negocio." }),
          h("div", { class: "crm-actions", style: "margin-bottom:12px" },
            h("button", { class: "crm-ghost", onclick: createCards, text: "+ Crear tarjetas" }),
            free.length ? h("button", { class: "crm-ghost", onclick: function () { openPrint(free.map(function (c) { return c.slug; })); }, text: "Imprimir QR de las libres" }) : null,
            free.length ? h("button", { class: "crm-ghost", onclick: function () { downloadCsv(free); }, text: "Descargar lista (CSV)" }) : null));

    var cards = list.map(function (c) {
      var pill = isFree(c) ? h("span", { class: "crm-pill free", text: "LIBRE" })
        : !c.destination ? h("span", { class: "crm-pill empty", text: "SIN ENLACE" })
        : c.active ? h("span", { class: "crm-pill on", text: "ACTIVO" })
        : h("span", { class: "crm-pill off", text: "PAUSADO" });
      return h("button", { class: "crm-card", onclick: function () { openEditor(c); } },
        h("div", { class: "crm-card-row" }, h("span", { class: "crm-card-name", text: c.name || "Tarjeta " + c.slug.toUpperCase() }), pill),
        h("span", { class: "crm-card-dest", text: "/" + c.slug + " → " + (c.destination ? hostOf(c.destination) : "sin destino") }),
        h("span", { class: "crm-card-meta" }, h("span", { text: c.scans_total + " visitas" })));
    });

    var empty = state.clients && !list.length && !q
      ? h("div", { class: "crm-empty", text: state.tab === "clientes"
          ? "Aún no hay clientes. Asigna una tarjeta libre o pulsa Nuevo cliente."
          : "No quedan tarjetas libres. Pulsa Crear tarjetas para generar códigos nuevos." })
      : null;

    root.replaceChildren(
      topbar(brand(), null, h("button", { class: "crm-iconbtn", onclick: openSettings, text: (state.admin ? state.admin.username : "") + " ⚙" })),
      h("main", { class: "crm-wrap" }, tabs, intro, search, errorBox(state.error),
        state.clients === null && !state.error ? h("p", { class: "crm-sub", style: "margin-top:16px", text: "Cargando…" }) : null,
        empty, h("div", { class: "crm-list" }, cards)),
      h("button", { class: "crm-fab", onclick: function () { openEditor(null); }, text: "+ Nuevo cliente" }));
  }

  function createCards() {
    var raw = window.prompt("¿Cuántas tarjetas libres quieres crear? (máx. 200)", "20");
    var count = Number(raw);
    if (!raw || !count || count < 1) return;
    api("/api/clients?batch=1", "POST", { count: count }).then(function (d) {
      return loadClients().then(function () { state.tab = "libres"; openPrint(d.codes); });
    }).catch(function (e) { state.error = e.message; renderDashboard(); });
  }

  function downloadCsv(rows) {
    var lines = ["codigo,url"].concat(rows.map(function (c) {
      return [c.slug.toUpperCase(), BASE + "/r/" + c.slug].join(",");
    }));
    var a = h("a", { href: "data:text/csv;charset=utf-8," + encodeURIComponent(lines.join("\n")), download: "tarjetas-apolo.csv" });
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // ---------- editor ----------
  function openEditor(c) {
    var isNew = !c;
    var isBlank = c && isFree(c);
    var d = c ? Object.assign({}, c) : { name: "", slug: "", destination: "", nfc_destination: "", notes: "", active: 1 };
    var slugTouched = false;
    var active = !!d.active;
    root.className = "crm";

    var name = h("input", { id: "name", value: d.name, placeholder: "Ej. Juncal Alimentación", autofocus: isBlank || isNew });
    var slug = h("input", { id: "slug", value: d.slug, autocapitalize: "none" });
    name.addEventListener("input", function () { if (isNew && !slugTouched) slug.value = slugify(name.value); });
    slug.addEventListener("input", function () { slugTouched = true; });
    var dest = h("input", { id: "dest", type: "url", inputmode: "url", autocapitalize: "none", placeholder: "https://g.page/r/…/review", value: d.destination });
    var notes = h("textarea", { id: "notes", placeholder: "Contacto, plan contratado, fecha de entrega de la tarjeta…" });
    notes.value = d.notes || "";
    var placeId = h("input", { class: "crm-search", style: "height:44px;font-size:15px", placeholder: "ChIJ…", autocapitalize: "none" });
    var err = h("div");

    var activeSwitch = h("button", { type: "button", class: "crm-switch", role: "switch", "aria-checked": String(active) });
    activeSwitch.addEventListener("click", function () { active = !active; activeSwitch.setAttribute("aria-checked", String(active)); });

    var stats = c && !isBlank ? h("div", { class: "crm-stats", style: "grid-template-columns:1fr 1fr" },
      h("div", { class: "crm-stat" }, h("b", { text: String(c.scans_total) }), h("span", { text: "visitas (QR + NFC)" })),
      h("div", { class: "crm-stat" }, h("b", { text: c.last_scan ? new Date(c.last_scan).toLocaleDateString("es-ES") : "—" }), h("span", { text: "última visita" }))) : null;

    var codeField = isNew
      ? h("div", { class: "crm-field" }, h("label", { for: "slug", text: "Enlace fijo (lo que va en el QR y la tarjeta)" }),
          h("div", { class: "crm-prefix" }, h("span", { text: "/r/" }), slug),
          h("span", { class: "crm-hint", text: "Se crea una vez y no cambia. Lo que vas cambiando es el destino de abajo." }))
      : h("div", { class: "crm-field" }, h("label", { text: "Código de la tarjeta" }),
          h("div", { class: "crm-code", text: d.slug.toUpperCase() }),
          h("span", { class: "crm-hint", text: "Es el código impreso en el QR y grabado en la tarjeta. No cambia nunca." }));

    var saveBtn = h("button", { class: "crm-save", text: isNew ? "Crear cliente" : "Guardar cambios" });
    saveBtn.addEventListener("click", function () {
      saveBtn.disabled = true;
      saveBtn.textContent = "Guardando…";
      var body = { name: name.value, destination: dest.value, notes: notes.value, active: active };
      var p = isNew
        ? api("/api/clients", "POST", Object.assign({ slug: slugify(slug.value || name.value) }, body))
        : api("/api/clients?code=" + encodeURIComponent(d.slug), "PUT", body);
      p.then(function (res) {
        toast(isNew ? "Cliente creado" : isBlank ? "Tarjeta asignada" : "Cambios guardados");
        var code = isNew ? res.slug : d.slug;
        return loadClients().then(function () {
          var fresh = (state.clients || []).find(function (x) { return x.slug === code; });
          if (fresh) openEditor(fresh); else renderDashboard();
        });
      }).catch(function (e) {
        if (e.status === 401) return boot();
        err.replaceChildren(errorBox(e.message));
        saveBtn.disabled = false;
        saveBtn.textContent = isNew ? "Crear cliente" : "Guardar cambios";
      });
    });

    var del = !isNew ? h("button", { class: "crm-danger", type: "button", text: "Borrar " + (isBlank ? "tarjeta" : "cliente"), onclick: function () {
      if (!window.confirm("¿Borrar " + (d.name || "esta tarjeta") + "? Su QR y su tarjeta NFC dejarán de llevar a su enlace.")) return;
      api("/api/clients?code=" + encodeURIComponent(d.slug), "DELETE").then(function () {
        toast("Borrado");
        return loadClients().then(renderDashboard);
      }).catch(function (e) { err.replaceChildren(errorBox(e.message)); });
    } }) : null;

    var title = isNew ? "Nuevo cliente" : isBlank ? "Asignar tarjeta " + d.slug.toUpperCase() : d.name;
    root.replaceChildren(
      topbar(h("button", { class: "crm-iconbtn", text: "← Volver", onclick: function () { renderDashboard(); window.scrollTo(0, 0); } }), title),
      h("div", { class: "crm-wrap" },
        stats,
        field("Nombre del negocio", name, null, "name"),
        codeField,
        field("Destino (a dónde lleva)", dest, "Normalmente, el enlace para dejar reseña en Google. En el Perfil de Empresa del negocio: Pedir reseñas → copiar enlace.", "dest"),
        h("div", { class: "crm-box" },
          h("h3", { text: "¿Solo tienes el Place ID de Google?" }),
          h("span", { class: "crm-hint" }, "Búscalo en el ",
            h("a", { href: "https://developers.google.com/maps/documentation/places/web-service/place-id", target: "_blank", rel: "noreferrer", text: "buscador de Place ID" }),
            " y pégalo aquí para montar el enlace de reseñas."),
          h("div", { class: "crm-inline" }, placeId, h("button", { class: "crm-ghost", type: "button", text: "Usar", onclick: function () {
            if (placeId.value.trim()) dest.value = "https://search.google.com/local/writereview?placeid=" + encodeURIComponent(placeId.value.trim());
          } }))),
        h("div", { class: "crm-toggle" }, h("div", null, h("strong", { text: "Enlace activo" }), h("div", { class: "crm-hint", text: "Si lo pausas, el QR y la tarjeta llevan a la web de Apolo." })), activeSwitch),
        field("Notas", notes, null, "notes"),
        err,
        !isNew ? shareLinks(d.slug, d.name) : h("p", { class: "crm-hint", style: "margin-top:18px", text: "Al guardar tendrás el QR para descargar y el botón para grabar la tarjeta NFC." }),
        del),
      h("div", { class: "crm-savebar" }, h("div", { class: "crm-wrap", style: "padding:0" }, saveBtn)));
    window.scrollTo(0, 0);
    if (isBlank || isNew) setTimeout(function () { name.focus(); }, 50);
  }

  function shareLinks(code, name) {
    var link = BASE + "/r/" + code;
    var img = qrDataUrl(link, 1024);
    var nfcMsg = h("p", { class: "crm-hint", style: "margin-top:10px" });
    var canNfc = "NDEFReader" in window;

    function copyBtn(text) {
      var b = h("button", { class: "crm-ghost", type: "button", text: "Copiar" });
      b.addEventListener("click", function () {
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () {
          b.textContent = "Copiado";
          setTimeout(function () { b.textContent = "Copiar"; }, 1500);
        }).catch(function () { window.prompt("Copia el enlace:", text); });
      });
      return b;
    }

    function writeNfc() {
      try {
        var writer = new window.NDEFReader();
        nfcMsg.textContent = "Acerca la tarjeta a la parte de atrás del móvil…";
        writer.write({ records: [{ recordType: "url", data: link }] })
          .then(function () { nfcMsg.textContent = "Tarjeta grabada. Pruébala acercándola al móvil."; })
          .catch(function (e) { nfcMsg.textContent = "No se pudo grabar: " + e.message; });
      } catch (e) { nfcMsg.textContent = "No se pudo grabar: " + e.message; }
    }

    return h("div", { class: "crm-box" },
      h("h3", { text: "Enlace de la tarjeta (QR y NFC)" }),
      h("span", { class: "crm-hint", text: "El QR y el chip NFC llevan este mismo enlace, que no cambia nunca. Lo que cambias es el destino de arriba." }),
      h("div", { class: "crm-links" },
        h("div", { class: "crm-link" },
          h("div", { class: "crm-qr" }, h("img", { src: img, alt: "QR de " + (name || code) })),
          h("div", { class: "crm-link-url", text: link }),
          h("div", { class: "crm-actions" },
            canNfc ? h("button", { class: "crm-ghost", type: "button", text: "Grabar tarjeta NFC", onclick: writeNfc }) : null,
            copyBtn(link),
            h("a", { class: "crm-ghost", href: img, download: "qr-" + code + ".png", text: "Descargar QR" }),
            h("a", { class: "crm-ghost", href: link, target: "_blank", rel: "noreferrer", text: "Probar" })),
          nfcMsg,
          !canNfc ? h("p", { class: "crm-hint", style: "margin-top:10px", text: "Para grabar la tarjeta desde aquí, abre el panel en Chrome de Android. En iPhone, copia el enlace y grábalo con la app NFC Tools (Escribir → Añadir registro → URL)." }) : null,
          h("p", { class: "crm-hint", style: "margin-top:10px", text: "Para el QR generativo (artístico), usa este mismo enlace como contenido del QR, con corrección de errores alta." }))));
  }

  // ---------- hoja de impresión ----------
  function openPrint(codes) {
    root.className = "crm crm-print-host";
    var grid = h("div", { class: "crm-print" }, codes.map(function (code) {
      return h("figure", null, h("img", { src: qrDataUrl(BASE + "/r/" + code, 600), alt: "QR " + code }), h("figcaption", { text: code.toUpperCase() }));
    }));
    root.replaceChildren(
      h("div", { class: "crm-noprint" },
        topbar(h("button", { class: "crm-iconbtn", text: "← Volver", onclick: renderDashboard }), codes.length + " QR para imprimir",
          h("button", { class: "crm-iconbtn", text: "Imprimir", onclick: function () { window.print(); } })),
        h("div", { class: "crm-wrap" }, h("p", { class: "crm-sub", style: "margin-top:14px", text: "Imprime o guarda como PDF. Cada QR lleva su código debajo. En el chip NFC de esa tarjeta se graba el mismo enlace (abre la tarjeta en la lista y pulsa Grabar tarjeta NFC)." }))),
      grid);
    window.scrollTo(0, 0);
  }

  // ---------- ajustes ----------
  function openSettings() {
    root.className = "crm";
    var cur = h("input", { id: "cur", type: "password", autocomplete: "current-password" });
    var nxt = h("input", { id: "new", type: "password", autocomplete: "new-password" });
    var err = h("div");
    var form = h("form", { class: "crm-wrap" },
      h("h1", { text: "Cambiar contraseña" }),
      field("Contraseña actual", cur, null, "cur"),
      field("Contraseña nueva", nxt, "Mínimo 8 caracteres.", "new"),
      err,
      h("button", { class: "crm-save", style: "margin-top:18px", text: "Guardar contraseña" }),
      h("button", { class: "crm-danger", type: "button", text: "Cerrar sesión", onclick: function () {
        api("/api/auth", "POST", { action: "logout" }).catch(function () {}).then(boot);
      } }));
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      api("/api/auth", "POST", { action: "password", current: cur.value, next: nxt.value })
        .then(function () { toast("Contraseña cambiada"); renderDashboard(); })
        .catch(function (e2) { err.replaceChildren(errorBox(e2.message)); });
    });
    root.replaceChildren(topbar(h("button", { class: "crm-iconbtn", text: "← Volver", onclick: renderDashboard }), "Ajustes"), form);
  }

  boot();
})();
