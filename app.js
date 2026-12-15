"use strict";

const STORAGE_KEY = "miPastillero.v1";
const COLORS = ["#0e7c6b", "#2563eb", "#e11d48", "#d97706", "#7c3aed", "#db2777"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // lunes a domingo (valores de Date.getDay)
const DAY_LABELS = { 0: "D", 1: "L", 2: "M", 3: "X", 4: "J", 5: "V", 6: "S" };
const DAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const ICS_DAYS = { 0: "SU", 1: "MO", 2: "TU", 3: "WE", 4: "TH", 5: "FR", 6: "SA" };

const $ = (sel) => document.querySelector(sel);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function seedState() {
  return {
    meds: [
      { id: uid(), name: "Pastilla para el azúcar", dose: "1 tableta", tag: "Azúcar / diabetes", times: ["07:00"], days: [0, 1, 2, 3, 4, 5, 6], color: COLORS[3], note: "Ejemplo: edítala con tu receta", stock: null, example: true },
      { id: uid(), name: "Pastilla para la tensión", dose: "1 tableta", tag: "Tensión", times: ["08:00"], days: [0, 1, 2, 3, 4, 5, 6], color: COLORS[1], note: "Ejemplo: edítala con tu receta", stock: null, example: true },
      { id: uid(), name: "Pastilla para el corazón", dose: "1 tableta", tag: "Corazón", times: ["21:00"], days: [0, 1, 2, 3, 4, 5, 6], color: COLORS[2], note: "Ejemplo: edítala con tu receta", stock: null, example: true },
    ],
    logs: {},
    settings: {
      theme: window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
      font: "m",
      advance: 5,
      vibrate: true,
      notified: {},
    },
  };
}

let state;
try {
  const raw = localStorage.getItem(STORAGE_KEY);
  state = raw ? JSON.parse(raw) : seedState();
  if (!Array.isArray(state.meds) || !state.settings) state = seedState();
} catch {
  state = seedState();
}
state.logs = state.logs || {};
state.settings.notified = state.settings.notified || {};

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* almacenamiento no disponible */ }
}

function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function doseDate(time, base = new Date()) {
  const [h, m] = time.split(":").map(Number);
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d;
}
function formatTime(time) {
  const [h, m] = time.split(":").map(Number);
  const suffix = h < 12 ? "a. m." : "p. m.";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}
function periodLabel(time) {
  const h = Number(time.split(":")[0]);
  return h < 12 ? "Mañana" : h < 19 ? "Tarde" : "Noche";
}
function logKey(medId, time, d = new Date()) { return `${dateKey(d)}|${medId}|${time}`; }
function isTaken(medId, time, d = new Date()) { return Boolean(state.logs[logKey(medId, time, d)]); }

function dosesForDay(base = new Date()) {
  const weekday = base.getDay();
  const doses = [];
  for (const med of state.meds) {
    if (!med.days.includes(weekday)) continue;
    for (const time of med.times) doses.push({ med, time, at: doseDate(time, base) });
  }
  return doses.sort((a, b) => a.time.localeCompare(b.time) || a.med.name.localeCompare(b.med.name));
}

function pillSvg() {
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 17h11a7 7 0 0 1 0 14H24Z" fill="currentColor" opacity=".45"/><rect x="6" y="17" width="36" height="14" rx="7" fill="none" stroke="currentColor" stroke-width="3.5"/><line x1="24" y1="17" x2="24" y2="31" stroke="currentColor" stroke-width="3.5"/></svg>`;
}

let toastTimer;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

/* ---------- Apariencia ---------- */
function applyAppearance() {
  document.documentElement.dataset.theme = state.settings.theme;
  document.documentElement.dataset.font = state.settings.font;
  $("#theme-light").classList.toggle("active", state.settings.theme === "light");
  $("#theme-dark").classList.toggle("active", state.settings.theme === "dark");
  document.querySelectorAll("[data-font-btn]").forEach((b) =>
    b.classList.toggle("active", b.dataset.fontBtn === state.settings.font));
  document.querySelector('meta[name="theme-color"]').content =
    state.settings.theme === "dark" ? "#1d2422" : "#7c3aed";
}
$("#theme-light").addEventListener("click", () => { state.settings.theme = "light"; save(); applyAppearance(); });
$("#theme-dark").addEventListener("click", () => { state.settings.theme = "dark"; save(); applyAppearance(); });
document.querySelectorAll("[data-font-btn]").forEach((b) =>
  b.addEventListener("click", () => { state.settings.font = b.dataset.fontBtn; save(); applyAppearance(); }));

/* ---------- Navegación ---------- */
document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-view]").forEach((b) => {
      b.classList.toggle("active", b === btn);
      if (b === btn) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    for (const name of ["hoy", "pastillas", "avisos"]) {
      $(`#view-${name}`).hidden = name !== btn.dataset.view;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});

/* ---------- Hoy ---------- */
function doseStatus(dose, now = new Date()) {
  if (isTaken(dose.med.id, dose.time)) return { key: "taken", label: "Tomada ✓", cls: "ok" };
  const diffMin = (dose.at - now) / 60000;
  if (diffMin < -30) return { key: "overdue", label: "Pendiente", cls: "danger" };
  if (diffMin <= Number(state.settings.advance || 0)) return { key: "due", label: "Es la hora", cls: "warn" };
  return { key: "upcoming", label: periodLabel(dose.time), cls: "" };
}

function nextDose(now = new Date()) {
  for (let offset = 0; offset <= 7; offset++) {
    const day = new Date(now);
    day.setDate(day.getDate() + offset);
    for (const dose of dosesForDay(day)) {
      if (dose.at.getTime() < now.getTime() - 30 * 60000) continue;
      if (offset === 0 && isTaken(dose.med.id, dose.time)) continue;
      return { ...dose, offset };
    }
  }
  return null;
}

function renderToday() {
  const now = new Date();
  $("#today-label").textContent = `Hoy · ${DAY_NAMES[now.getDay()]} ${now.getDate()} de ${MONTHS[now.getMonth()]}`;
  const doses = dosesForDay(now);
  const takenCount = doses.filter((d) => isTaken(d.med.id, d.time)).length;
  const overdue = doses.filter((d) => doseStatus(d, now).key === "overdue");

  $("#progress-text").textContent = `${takenCount}/${doses.length}`;
  const pct = doses.length ? Math.round((takenCount / doses.length) * 100) : 0;
  $("#progress-ring").style.setProperty("--pct", `${pct}%`);
  $("#progress-bar").style.width = `${pct}%`;

  if (!state.meds.length) {
    $("#hero-title").textContent = "Empieza agregando tus pastillas";
    $("#hero-next").textContent = "Ve a «Pastillas» y registra la primera con su horario.";
  } else if (doses.length && takenCount === doses.length) {
    $("#hero-title").textContent = "Todo listo por hoy ✓";
    const next = nextDose(now);
    $("#hero-next").textContent = next
      ? `La próxima es ${next.med.name}, ${next.offset === 1 ? "mañana" : DAY_NAMES[next.at.getDay()]} a las ${formatTime(next.time)}.`
      : "No tienes más tomas programadas.";
  } else if (overdue.length) {
    $("#hero-title").textContent = "Tienes tomas pendientes";
    $("#hero-next").textContent = `La más antigua: ${overdue[0].med.name}, de las ${formatTime(overdue[0].time)}.`;
  } else {
    $("#hero-title").textContent = "Tus tomas de hoy";
    const next = nextDose(now);
    $("#hero-next").textContent = next && next.offset === 0
      ? `Próxima: ${next.med.name} a las ${formatTime(next.time)}.`
      : "No queda ninguna toma por hoy.";
  }

  const banner = $("#due-banner");
  const dueNow = doses.filter((d) => ["overdue", "due"].includes(doseStatus(d, now).key));
  if (dueNow.length) {
    banner.hidden = false;
    banner.innerHTML = `<strong>💊 ${dueNow.length === 1 ? "Tienes una toma pendiente" : `Tienes ${dueNow.length} tomas pendientes`}</strong>` +
      dueNow.map((d) => `${esc(d.med.name)} · ${formatTime(d.time)}`).join("<br>");
  } else {
    banner.hidden = true;
    banner.innerHTML = "";
  }

  const list = $("#today-list");
  if (!doses.length) {
    list.innerHTML = `<div class="empty"><strong>Hoy no toca ninguna pastilla</strong>Si debería tocar alguna, revisa los días en «Pastillas».</div>`;
    return;
  }
  list.innerHTML = doses.map((dose) => {
    const st = doseStatus(dose, now);
    const med = dose.med;
    const stockChip = med.stock === 0
      ? `<span class="chip danger">Sin pastillas registradas</span>`
      : med.stock != null && med.stock <= 5
        ? `<span class="chip warn">Te quedan ${med.stock}</span>` : "";
    return `<article class="dose-card ${st.key === "taken" ? "taken" : ""} ${st.key === "overdue" ? "overdue" : ""}" style="--pill:${esc(med.color)}">
      <div class="pill-badge">${pillSvg()}</div>
      <div class="dose-main">
        <div class="dose-top">
          <span class="dose-time">${formatTime(dose.time)}</span>
          <span class="chip ${st.cls}">${st.label}</span>
          ${med.example ? `<span class="chip">Ejemplo</span>` : ""}
          ${stockChip}
        </div>
        <p class="dose-name">${esc(med.name)}</p>
        <p class="muted">${esc(med.dose || "1 tableta")} · <span class="chip tag">${esc(med.tag)}</span></p>
        ${med.note ? `<p class="muted">${esc(med.note)}</p>` : ""}
      </div>
      <div class="dose-actions">
        ${st.key === "taken"
          ? `<button type="button" class="btn taken-btn" data-untake="${med.id}|${dose.time}">Tomada ✓ · Deshacer</button>`
          : `<button type="button" class="btn primary" data-take="${med.id}|${dose.time}">Ya la tomé</button>`}
      </div>
    </article>`;
  }).join("");

  list.querySelectorAll("[data-take]").forEach((b) => b.addEventListener("click", () => toggleTaken(b.dataset.take, true)));
  list.querySelectorAll("[data-untake]").forEach((b) => b.addEventListener("click", () => toggleTaken(b.dataset.untake, false)));
}

function toggleTaken(key, taking) {
  const [medId, time] = key.split("|");
  const med = state.meds.find((m) => m.id === medId);
  if (!med) return;
  if (taking) {
    state.logs[logKey(medId, time)] = { takenAt: new Date().toISOString() };
    if (med.stock != null && med.stock > 0) med.stock -= 1;
    toast(med.stock != null && med.stock <= 5
      ? `Registrado. Ojo: te quedan ${med.stock} de ${med.name}.`
      : "Registrado. Bien hecho.");
  } else {
    delete state.logs[logKey(medId, time)];
    if (med.stock != null) med.stock += 1;
    toast("Toma desmarcada.");
  }
  save();
  renderAll();
}

/* ---------- Mis pastillas ---------- */
function daysSummary(days) {
  if (days.length === 7) return "Todos los días";
  return DAY_ORDER.filter((d) => days.includes(d)).map((d) => DAY_NAMES[d]).join(", ");
}

function renderMeds() {
  const list = $("#med-list");
  $("#clear-examples").hidden = !state.meds.some((m) => m.example);
  if (!state.meds.length) {
    list.innerHTML = `<div class="empty"><strong>Aún no tienes pastillas registradas</strong>Toca «+ Agregar» y escribe la primera tal como dice tu receta.</div>`;
    return;
  }
  list.innerHTML = state.meds.map((med) => `
    <article class="med-card" style="--pill:${esc(med.color)}">
      <div class="pill-badge">${pillSvg()}</div>
      <div class="med-main">
        <p class="med-name">${esc(med.name)} ${med.example ? `<span class="chip">Ejemplo</span>` : ""}</p>
        <p class="muted">${esc(med.dose || "1 tableta")} · <span class="chip tag">${esc(med.tag)}</span></p>
        <p class="schedule-line">🕐 ${med.times.map(formatTime).join(" · ")} — ${esc(daysSummary(med.days))}</p>
        ${med.note ? `<p class="schedule-line">${esc(med.note)}</p>` : ""}
        ${med.stock != null ? `<p class="schedule-line">Te quedan ${med.stock}.</p>` : ""}
        <div class="med-actions">
          <button type="button" class="btn small" data-edit="${med.id}">Editar</button>
          <button type="button" class="btn small" data-delete="${med.id}">Eliminar</button>
        </div>
      </div>
    </article>`).join("");

  list.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => openDialog(b.dataset.edit)));
  list.querySelectorAll("[data-delete]").forEach((b) => b.addEventListener("click", () => {
    const med = state.meds.find((m) => m.id === b.dataset.delete);
    if (!med || !confirm(`¿Eliminar «${med.name}» y sus horarios?`)) return;
    state.meds = state.meds.filter((m) => m.id !== med.id);
    for (const key of Object.keys(state.logs)) if (key.includes(`|${med.id}|`)) delete state.logs[key];
    save(); renderAll(); toast("Pastilla eliminada.");
  }));
}

$("#clear-examples").addEventListener("click", () => {
  if (!confirm("¿Borrar las pastillas de ejemplo y empezar con las tuyas?")) return;
  const exampleIds = state.meds.filter((m) => m.example).map((m) => m.id);
  state.meds = state.meds.filter((m) => !m.example);
  for (const key of Object.keys(state.logs)) if (exampleIds.some((id) => key.includes(`|${id}|`))) delete state.logs[key];
  save(); renderAll(); toast("Ejemplos borrados. Agrega tus pastillas reales.");
});

/* ---------- Formulario ---------- */
let editingId = null;

function buildStaticFormParts() {
  $("#day-list").innerHTML = DAY_ORDER.map((d) =>
    `<label><input type="checkbox" name="day" value="${d}"><span title="${DAY_NAMES[d]}">${DAY_LABELS[d]}</span></label>`).join("");
  $("#color-list").innerHTML = COLORS.map((c, i) =>
    `<label><input type="radio" name="color" value="${c}" ${i === 0 ? "checked" : ""}><span style="--swatch:${c}"></span></label>`).join("");
}

function addTimeRow(value = "08:00") {
  const row = document.createElement("div");
  row.className = "time-row";
  row.innerHTML = `<input type="time" value="${esc(value)}" required aria-label="Hora de la toma">
    <button type="button" class="btn small" aria-label="Quitar este horario">Quitar</button>`;
  row.querySelector("button").addEventListener("click", () => {
    if ($("#time-list").children.length > 1) row.remove();
    else toast("Debe quedar al menos un horario.");
  });
  $("#time-list").appendChild(row);
}
$("#add-time").addEventListener("click", () => addTimeRow("20:00"));

function openDialog(medId = null) {
  editingId = medId;
  const med = medId ? state.meds.find((m) => m.id === medId) : null;
  $("#dialog-title").textContent = med ? "Editar pastilla" : "Agregar pastilla";
  $("#f-name").value = med?.name || "";
  $("#f-dose").value = med?.dose || "";
  $("#f-tag").value = med?.tag || "Azúcar / diabetes";
  $("#f-note").value = med?.note || "";
  $("#f-stock").value = med?.stock ?? "";
  $("#time-list").innerHTML = "";
  (med?.times?.length ? med.times : ["08:00"]).forEach(addTimeRow);
  document.querySelectorAll('input[name="day"]').forEach((input) => {
    input.checked = med ? med.days.includes(Number(input.value)) : true;
  });
  document.querySelectorAll('input[name="color"]').forEach((input) => {
    input.checked = input.value === (med?.color || COLORS[0]);
  });
  $("#form-error").hidden = true;
  $("#med-dialog").showModal();
  $("#f-name").focus();
}
$("#add-med").addEventListener("click", () => openDialog());
$("#close-dialog").addEventListener("click", () => $("#med-dialog").close());
$("#cancel-dialog").addEventListener("click", () => $("#med-dialog").close());

$("#med-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("#f-name").value.trim();
  const times = [...document.querySelectorAll("#time-list input[type=time]")]
    .map((i) => i.value).filter(Boolean);
  const days = [...document.querySelectorAll('input[name="day"]:checked')].map((i) => Number(i.value));
  const error = $("#form-error");
  const fail = (msg) => { error.textContent = msg; error.hidden = false; };
  if (!name) return fail("Escribe el nombre de la pastilla, tal como dice tu receta.");
  if (!times.length) return fail("Agrega al menos un horario.");
  if (!days.length) return fail("Elige al menos un día de la semana.");
  error.hidden = true;

  const stockRaw = $("#f-stock").value.trim();
  const data = {
    name,
    dose: $("#f-dose").value.trim() || "1 tableta",
    tag: $("#f-tag").value,
    times: [...new Set(times)].sort(),
    days,
    color: document.querySelector('input[name="color"]:checked')?.value || COLORS[0],
    note: $("#f-note").value.trim(),
    stock: stockRaw === "" ? null : Math.max(0, parseInt(stockRaw, 10) || 0),
    example: false,
  };
  if (editingId) {
    const med = state.meds.find((m) => m.id === editingId);
    if (med) Object.assign(med, data);
    toast("Pastilla actualizada.");
  } else {
    state.meds.push({ id: uid(), ...data });
    toast("Pastilla agregada. Revisa «Hoy» para verla en tu día.");
  }
  save();
  $("#med-dialog").close();
  renderAll();
});

/* ---------- Avisos e instalación ---------- */
const ua = navigator.userAgent || "";
const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(ua);
const isInAppBrowser = /FBAN|FBAV|Instagram|WhatsApp|Telegram|Line\/|MicroMessenger|; wv\)/i.test(ua);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

let swRegistration = null;
let swReady = false;
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    // Al llegar una versión nueva, recarga una sola vez para no mezclar archivos viejos y nuevos.
    if (hadController && !sessionStorage.getItem("miPastillero.recargado")) {
      sessionStorage.setItem("miPastillero.recargado", "1");
      location.reload();
    }
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
    .then((reg) => { swRegistration = reg; reg.update().catch(() => {}); })
    .catch(() => { /* la app funciona igual sin caché */ });
  navigator.serviceWorker.ready
    .then((reg) => { swRegistration = reg; swReady = true; renderDeviceStatus(); })
    .catch(() => {});
}

async function showNotification(title, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") return false;
  const options = { body, icon: "icons/icon-192.png?v=4", badge: "icons/icon-192.png?v=4", tag: "mi-pastillero", renotify: true };
  try {
    const reg = swRegistration || await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    if (reg?.showNotification) { await reg.showNotification(title, options); return true; }
  } catch { /* sigue con el método directo */ }
  try { new Notification(title, options); return true; } catch { return false; }
}

function installHelpHtml() {
  if (isInAppBrowser) {
    return `<p><b>Estás dentro de otra app</b> (WhatsApp, Facebook u otra), y desde ahí no se puede instalar ni activar avisos.</p>
      <ol><li>Toca <b>Copiar el enlace</b> aquí arriba.</li>
      <li>Abre <b>${isIOS ? "Safari" : "Chrome"}</b> y pega el enlace.</li>
      <li>Ya en el navegador, sigue los pasos de instalación de abajo.</li></ol>`;
  }
  if (isIOS) {
    return `<p><b>En iPhone o iPad se instala desde Safari:</b></p>
      <ol><li>Toca el botón <b>Compartir</b> (el cuadrito con la flecha hacia arriba).</li>
      <li>Elige <b>Añadir a pantalla de inicio</b> y luego <b>Añadir</b>.</li>
      <li>Cierra Safari y abre <b>Mi Pastillero</b> desde su icono nuevo.</li>
      <li>Ya dentro, vuelve aquí y toca <b>Activar notificaciones</b>.</li></ol>`;
  }
  if (isAndroid) {
    return `<p><b>En Android se instala desde Chrome:</b></p>
      <ol><li>Toca el menú <b>⋮</b> de Chrome, arriba a la derecha.</li>
      <li>Elige <b>Instalar app</b> o <b>Agregar a pantalla principal</b>.</li>
      <li>Abre <b>Mi Pastillero</b> desde su icono nuevo.</li>
      <li>Ya dentro, vuelve aquí y toca <b>Activar notificaciones</b> y acepta el permiso.</li></ol>
      <p>Si en el menú no aparece «Instalar app», espera unos segundos con la página abierta y revisa de nuevo; Chrome a veces tarda en ofrecerla.</p>`;
  }
  return `<p><b>En computadora:</b> en Chrome o Edge, toca el icono de instalar en la barra de direcciones, o el menú <b>⋮ → Instalar Mi Pastillero</b>. En el teléfono, abre este enlace en ${isIOS ? "Safari" : "Chrome"} y sigue los pasos que verás allí.</p>`;
}

let installPrompt = null;
function renderInstallStatus() {
  const status = $("#install-status");
  const btn = $("#install-app");
  const help = $("#install-help");
  if (isStandalone()) {
    status.textContent = "✅ Ya está instalada en este equipo. Ahora activa las notificaciones en el paso 2.";
    btn.textContent = "Ya instalada ✓";
    btn.disabled = true;
    help.hidden = true;
    return;
  }
  btn.disabled = false;
  if (installPrompt) {
    status.textContent = "Este equipo permite instalarla ahora mismo con un toque.";
    btn.textContent = "Instalar la app";
    help.hidden = true;
  } else {
    status.textContent = isInAppBrowser
      ? "Desde esta ventana no se puede instalar: primero hay que abrirla en el navegador."
      : "Si el botón no abre el instalador, te muestro los pasos exactos para tu equipo.";
    btn.textContent = "Cómo instalarla";
  }
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
  renderInstallStatus();
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  renderInstallStatus();
  renderDeviceStatus();
  toast("Mi Pastillero quedó instalada. Ábrela desde su icono.");
});

$("#install-app").addEventListener("click", async () => {
  if (installPrompt) {
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    installPrompt = null;
    renderInstallStatus();
    if (choice.outcome !== "accepted") {
      $("#install-help").innerHTML = installHelpHtml();
      $("#install-help").hidden = false;
    }
    return;
  }
  const help = $("#install-help");
  help.innerHTML = installHelpHtml();
  help.hidden = false;
  help.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

$("#copy-link").addEventListener("click", async () => {
  const url = location.href.split("#")[0].split("?")[0];
  try {
    await navigator.clipboard.writeText(url);
    toast("Enlace copiado. Pégalo en Chrome o Safari.");
  } catch {
    toast(`Copia este enlace: ${url}`);
  }
});

function notifHelpHtml() {
  if (isIOS && !isStandalone()) {
    return `<p><b>En iPhone, primero hay que instalarla.</b> Safari no permite notificaciones de páginas sin instalar. Sigue el paso 1, abre la app desde su icono y vuelve aquí.</p>`;
  }
  if (isInAppBrowser) {
    return `<p><b>Desde esta ventana no se pueden activar.</b> Copia el enlace en el paso 1, ábrelo en ${isIOS ? "Safari" : "Chrome"}, instala la app y actívalas desde ahí.</p>`;
  }
  if ("Notification" in window && Notification.permission === "denied") {
    return isAndroid
      ? `<p><b>El permiso quedó bloqueado.</b> Para desbloquearlo:</p>
        <ol><li>En Chrome, toca el icono junto a la dirección (candado o ajustes).</li>
        <li>Entra en <b>Permisos → Notificaciones → Permitir</b>.</li>
        <li>Si sigue sin sonar, revisa en el teléfono <b>Ajustes → Aplicaciones → Chrome → Notificaciones</b> y actívalas.</li>
        <li>Vuelve aquí y toca <b>Probar un aviso</b>.</li></ol>`
      : `<p><b>El permiso quedó bloqueado.</b> En los ajustes del sitio de tu navegador, permite las notificaciones para esta página y vuelve a tocar <b>Probar un aviso</b>.</p>`;
  }
  return "";
}

function renderNotifStatus() {
  const el = $("#notif-status");
  const help = $("#notif-help");
  if (!("Notification" in window)) {
    el.textContent = isIOS && !isStandalone()
      ? "En este equipo primero hay que instalar la app (paso 1); después podrás activar los avisos aquí."
      : "Este navegador no permite notificaciones. Usa el respaldo del calendario de abajo.";
    help.innerHTML = notifHelpHtml();
    help.hidden = !help.innerHTML;
    renderDeviceStatus();
    return;
  }
  const messages = {
    granted: "✅ Notificaciones activadas en este equipo. Prueba un aviso para confirmar que suena.",
    denied: "🚫 Las notificaciones están bloqueadas en este equipo. Abajo te digo cómo desbloquearlas.",
    default: "Todavía no están activadas. Toca el botón y acepta el permiso cuando el equipo lo pida.",
  };
  el.textContent = messages[Notification.permission] || messages.default;
  $("#enable-notif").textContent = Notification.permission === "granted" ? "Notificaciones activadas ✓" : "Activar notificaciones";
  help.innerHTML = notifHelpHtml();
  help.hidden = !help.innerHTML;
  renderDeviceStatus();
}

function renderDeviceStatus() {
  const list = $("#device-status");
  if (!list) return;
  const permission = "Notification" in window
    ? { granted: "activadas", denied: "bloqueadas", default: "sin activar" }[Notification.permission]
    : "no disponibles en esta ventana";
  const rows = [
    ["Modo", isStandalone() ? "app instalada" : "página en el navegador"],
    ["Notificaciones", permission],
    ["Avisos en segundo plano", swReady ? "listos" : "preparándose…"],
    ["Conexión segura", window.isSecureContext ? "sí" : "no"],
  ];
  list.innerHTML = rows.map(([k, v]) => `<li><span aria-hidden="true">•</span><span><b>${k}:</b> ${v}</span></li>`).join("");
}

async function requestNotifPermission() {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

$("#enable-notif").addEventListener("click", async () => {
  const result = await requestNotifPermission();
  renderNotifStatus();
  if (result === "granted") {
    const ok = await showNotification("Mi Pastillero", "Listo: te avisaré a la hora de cada toma.");
    toast(ok ? "Notificaciones activadas. Te envié un aviso de prueba." : "Permiso aceptado, pero el aviso no se mostró. Revisa los ajustes de notificaciones del equipo.");
  } else if (result === "unsupported") {
    $("#install-help").innerHTML = installHelpHtml();
    $("#install-help").hidden = false;
    $("#install-card").scrollIntoView({ behavior: "smooth" });
    toast("Primero instala la app con el paso 1.");
  } else {
    toast("El permiso no quedó activado. Revisa los pasos de abajo.");
  }
});

$("#test-notif").addEventListener("click", async () => {
  const result = await requestNotifPermission();
  renderNotifStatus();
  if (result === "unsupported") return toast("Primero instala la app con el paso 1.");
  if (result !== "granted") return toast("Primero hay que aceptar el permiso de notificaciones.");
  const ok = await showNotification("💊 Hora de tu pastilla (prueba)", "Así se verá el aviso cuando toque una toma.");
  if (state.settings.vibrate && navigator.vibrate) navigator.vibrate([200, 100, 200]);
  toast(ok ? "Aviso de prueba enviado. ¿Te llegó?" : "No se pudo mostrar el aviso en este equipo.");
});

$("#advance").addEventListener("change", (e) => { state.settings.advance = Number(e.target.value); save(); renderToday(); });
$("#vibrate").addEventListener("change", (e) => { state.settings.vibrate = e.target.checked; save(); });

function checkReminders() {
  const now = new Date();
  const advance = Number(state.settings.advance || 0);
  // Limpia avisos de días anteriores.
  for (const key of Object.keys(state.settings.notified)) {
    if (!key.startsWith(dateKey(now))) delete state.settings.notified[key];
  }
  for (const dose of dosesForDay(now)) {
    if (isTaken(dose.med.id, dose.time)) continue;
    const notifyAt = new Date(dose.at.getTime() - advance * 60000);
    const key = logKey(dose.med.id, dose.time);
    if (now >= notifyAt && now <= new Date(dose.at.getTime() + 60 * 60000) && !state.settings.notified[key]) {
      state.settings.notified[key] = now.toISOString();
      save();
      showNotification(`💊 Hora de tu pastilla: ${dose.med.name}`,
        `${dose.med.dose || "1 tableta"} · ${formatTime(dose.time)}${dose.med.note ? ` · ${dose.med.note}` : ""}`);
      if (state.settings.vibrate && navigator.vibrate) navigator.vibrate([200, 100, 200]);
    }
  }
  renderToday();
}

/* ---------- Calendario y respaldo ---------- */
function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const icsEscape = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
function icsLocal(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
}

$("#export-calendar").addEventListener("click", () => {
  if (!state.meds.length) return toast("Primero agrega al menos una pastilla.");
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const advance = Number(state.settings.advance || 0);
  const events = [];
  for (const med of state.meds) {
    for (const time of med.times) {
      let start = null;
      for (let offset = 0; offset <= 7 && !start; offset++) {
        const day = new Date(now);
        day.setDate(day.getDate() + offset);
        if (!med.days.includes(day.getDay())) continue;
        const candidate = doseDate(time, day);
        if (candidate > now) start = candidate;
      }
      if (!start) continue;
      events.push([
        "BEGIN:VEVENT",
        `UID:${med.id}-${time.replace(":", "")}@mi-pastillero`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${icsLocal(start)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${med.days.map((d) => ICS_DAYS[d]).join(",")}`,
        `SUMMARY:${icsEscape(`💊 Tomar ${med.name}`)}`,
        `DESCRIPTION:${icsEscape(`${med.dose || "1 tableta"} · ${med.tag}${med.note ? ` · ${med.note}` : ""}`)}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${icsEscape(`Hora de tomar ${med.name}`)}`,
        `TRIGGER:${advance ? `-PT${advance}M` : "PT0M"}`,
        "END:VALARM",
        "END:VEVENT",
      ].join("\r\n"));
    }
  }
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mi Pastillero//ES", ...events, "END:VCALENDAR"].join("\r\n");
  download("mi-pastillero-tomas.ics", ics, "text/calendar;charset=utf-8");
  toast("Archivo descargado. Ábrelo para agregar las tomas a tu calendario.");
});

$("#export-backup").addEventListener("click", () => {
  download(`mi-pastillero-respaldo-${dateKey()}.json`, JSON.stringify(state, null, 2), "application/json");
  toast("Respaldo descargado. Guárdalo en un lugar seguro.");
});

$("#import-backup").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.meds)) throw new Error("formato");
    if (!confirm("Restaurar el respaldo reemplazará tus pastillas actuales. ¿Continuar?")) return;
    state.meds = data.meds
      .filter((m) => m && typeof m.name === "string" && Array.isArray(m.times))
      .map((m) => ({
        id: typeof m.id === "string" ? m.id : uid(),
        name: m.name,
        dose: m.dose || "1 tableta",
        tag: m.tag || "Otro",
        times: m.times.filter((t) => /^\d{2}:\d{2}$/.test(t)),
        days: Array.isArray(m.days) ? m.days.filter((d) => d >= 0 && d <= 6) : [0, 1, 2, 3, 4, 5, 6],
        color: COLORS.includes(m.color) ? m.color : COLORS[0],
        note: m.note || "",
        stock: typeof m.stock === "number" ? m.stock : null,
        example: Boolean(m.example),
      }))
      .filter((m) => m.times.length && m.days.length);
    state.logs = data.logs && typeof data.logs === "object" ? data.logs : {};
    save();
    renderAll();
    toast("Respaldo restaurado.");
  } catch {
    toast("Ese archivo no es un respaldo válido de Mi Pastillero.");
  }
});

/* ---------- Arranque ---------- */
function renderAll() {
  renderToday();
  renderMeds();
  renderInstallStatus();
  renderNotifStatus();
}

buildStaticFormParts();
applyAppearance();
$("#advance").value = String(state.settings.advance ?? 5);
$("#vibrate").checked = Boolean(state.settings.vibrate);
$("#year").textContent = new Date().getFullYear();
save();
renderAll();
checkReminders();
setInterval(checkReminders, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkReminders(); });
