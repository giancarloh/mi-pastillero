"use strict";

const STORAGE_KEY = "miPastillero.v1";
const COLORS = ["#0e7c6b", "#2563eb", "#e11d48", "#d97706", "#7c3aed", "#db2777", "#65a30d", "#92400e"];
const COLOR_NAMES = ["verde azulado", "azul", "rojo", "ámbar", "violeta", "rosado", "verde lima", "marrón"];
const BASE_TAGS = ["Azúcar / diabetes", "Tensión", "Corazón", "Colesterol", "Dolor"];
const NEW_TAG_VALUE = "__nueva_categoria__";
const isHexColor = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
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
    categories: [],
    settings: {
      theme: window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
      font: "m",
      advance: 5,
      followRepeat: 30,
      monitorName: "",
      monitorDelay: 60,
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
// Categorías creadas por la persona (locales). Datos viejos sin el campo:
// se recuperan de las etiquetas ya usadas en sus pastillas.
state.categories = normalizeCategories(state.categories, state.meds);

function normalizeCategories(list, meds = []) {
  const out = [];
  const seen = new Set([...BASE_TAGS, "Otro"].map((t) => t.toLocaleLowerCase("es")));
  const add = (raw) => {
    if (typeof raw !== "string") return;
    const name = raw.trim().replace(/\s+/g, " ").slice(0, 40);
    const key = name.toLocaleLowerCase("es");
    if (!name || seen.has(key)) return;
    seen.add(key);
    out.push(name);
  };
  if (Array.isArray(list)) list.forEach(add);
  (meds || []).forEach((m) => add(m?.tag));
  return out;
}
if (![15, 30, 60].includes(state.settings.followRepeat)) state.settings.followRepeat = 30;
if (![30, 60, 120].includes(state.settings.monitorDelay)) state.settings.monitorDelay = 60;
if (typeof state.settings.monitorName !== "string") state.settings.monitorName = "";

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
const FONT_STEPS = ["s", "m", "l"];
const FONT_LABELS = { s: "Letra pequeña", m: "Letra normal", l: "Letra grande" };
function applyAppearance() {
  document.documentElement.dataset.theme = state.settings.theme;
  document.documentElement.dataset.font = state.settings.font;
  const dark = state.settings.theme === "dark";
  $("#theme-switch").setAttribute("aria-checked", String(dark));
  $("#theme-switch").setAttribute("aria-label", dark ? "Modo oscuro activado. Tocar para modo claro" : "Modo claro activado. Tocar para modo oscuro");
  const font = FONT_STEPS.includes(state.settings.font) ? state.settings.font : "m";
  $("#font-switch").dataset.active = String(FONT_STEPS.indexOf(font));
  document.querySelectorAll("[data-font-btn]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.fontBtn === font)));
  document.querySelector('meta[name="theme-color"]').content =
    dark ? "#232030" : "#7c3aed";
}
$("#theme-switch").addEventListener("click", () => {
  state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
  save(); applyAppearance();
});
document.querySelectorAll("[data-font-btn]").forEach((b) =>
  b.addEventListener("click", () => {
    state.settings.font = FONT_STEPS.includes(b.dataset.fontBtn) ? b.dataset.fontBtn : "m";
    save(); applyAppearance();
  }));

/* ---------- Navegación ---------- */
function showView(name) {
  document.querySelectorAll("[data-view]").forEach((b) => {
    const active = b.dataset.view === name;
    b.classList.toggle("active", active);
    if (active) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  for (const viewName of ["hoy", "pastillas", "avisos"]) {
    $(`#view-${viewName}`).hidden = viewName !== name;
  }
  const inviteView = $("#view-monitor-invite");
  if (inviteView) inviteView.hidden = true;
  if (name === "avisos" && typeof refreshMonitorList === "function") refreshMonitorList();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => showView(btn.dataset.view));
});
$("#alert-go").addEventListener("click", () => showView("avisos"));

/* ---------- Hoy ---------- */
const STATUS_ICONS = {
  taken: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5"/></svg>',
  due: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  overdue: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v9"/><circle cx="12" cy="18" r="1.4" fill="currentColor" stroke="none"/></svg>',
  upcoming: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
};
const NOTE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h11l3 3v15H5Z"/><path d="M16 3v3h3"/><path d="M8.5 11h7M8.5 15h5"/></svg>';
const STOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="3"/><circle cx="9" cy="8" r="1.6"/><circle cx="15" cy="8" r="1.6"/><circle cx="9" cy="13" r="1.6"/><circle cx="15" cy="13" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';

function doseStatus(dose, now = new Date()) {
  if (isTaken(dose.med.id, dose.time)) return { key: "taken", label: "Tomada", cls: "ok" };
  const diffMin = (dose.at - now) / 60000;
  if (diffMin < -30) return { key: "overdue", label: "Vencida · pendiente", cls: "danger" };
  if (diffMin <= Number(state.settings.advance || 0)) return { key: "due", label: "Toca ahora", cls: "warn" };
  return { key: "upcoming", label: `Pendiente · ${periodLabel(dose.time)}`, cls: "" };
}

function relativeLabel(at, now = new Date()) {
  const diffMin = Math.round((at - now) / 60000);
  if (diffMin < -1) {
    const late = Math.abs(diffMin);
    if (late < 60) return `vencida hace ${late} min`;
    const h = Math.floor(late / 60), m = late % 60;
    return `vencida hace ${h} h${m ? ` ${m} min` : ""}`;
  }
  if (diffMin <= 1) return "es la hora";
  if (diffMin < 60) return `en ${diffMin} min`;
  const h = Math.floor(diffMin / 60), m = diffMin % 60;
  return `en ${h} h${m ? ` ${m} min` : ""}`;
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

function renderHero(doses, takenCount, overdue, now) {
  const hero = $("#hero");
  const actions = $("#hero-actions");
  hero.classList.remove("overdue-hero", "done-hero");
  actions.innerHTML = "";

  const heroButton = (dose, label, undo) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = undo ? "btn-hero-undo" : "btn-hero";
    btn.innerHTML = `${undo
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5"/></svg>'}${label}`;
    btn.addEventListener("click", () => toggleTaken(`${dose.med.id}|${dose.time}`, !undo));
    actions.appendChild(btn);
  };
  const fill = (kicker, dose, countdown) => {
    $("#hero-kicker").textContent = kicker;
    $("#hero-time").textContent = formatTime(dose.time);
    $("#hero-name").textContent = dose.med.name;
    $("#hero-meta").textContent = `${dose.med.dose || "1 tableta"} · ${dose.med.tag}${dose.med.note ? ` · ${dose.med.note}` : ""}`;
    $("#hero-countdown").textContent = countdown;
  };

  if (!state.meds.length) {
    $("#hero-kicker").textContent = "Empecemos";
    $("#hero-time").textContent = "—";
    $("#hero-name").textContent = "Agrega tu primera pastilla";
    $("#hero-meta").textContent = "Ve a «Pastillas» y regístrala tal como dice tu receta.";
    $("#hero-countdown").textContent = "";
    return;
  }
  if (overdue.length) {
    const dose = overdue[0];
    hero.classList.add("overdue-hero");
    fill(overdue.length > 1 ? `Toma vencida · ${overdue.length} pendientes` : "Toma vencida", dose, relativeLabel(dose.at, now));
    heroButton(dose, "Ya la tomé", false);
    return;
  }
  const next = nextDose(now);
  if (doses.length && takenCount === doses.length) {
    hero.classList.add("done-hero");
    if (next) {
      fill("Todo listo por hoy · próxima toma", next,
        `${next.offset === 1 ? "mañana" : DAY_NAMES[next.at.getDay()]} · ${relativeLabel(next.at, now)}`);
    } else {
      $("#hero-kicker").textContent = "Todo listo por hoy";
      $("#hero-time").textContent = "—";
      $("#hero-name").textContent = "No tienes más tomas programadas";
      $("#hero-meta").textContent = "";
      $("#hero-countdown").textContent = "";
    }
    return;
  }
  if (next && next.offset === 0) {
    const st = doseStatus(next, now);
    fill(st.key === "due" ? "Toca ahora" : "Próxima toma", next, relativeLabel(next.at, now));
    heroButton(next, "Ya la tomé", false);
    return;
  }
  if (next) {
    fill("Próxima toma", next,
      `${next.offset === 1 ? "mañana" : DAY_NAMES[next.at.getDay()]} · ${relativeLabel(next.at, now)}`);
    return;
  }
  $("#hero-kicker").textContent = "Hoy";
  $("#hero-time").textContent = "—";
  $("#hero-name").textContent = "Hoy no toca ninguna pastilla";
  $("#hero-meta").textContent = "Si debería tocar alguna, revisa los días en «Pastillas».";
  $("#hero-countdown").textContent = "";
}

function renderToday() {
  const now = new Date();
  const dayName = DAY_NAMES[now.getDay()];
  $("#today-date-text").textContent =
    `${dayName[0].toUpperCase()}${dayName.slice(1)}, ${now.getDate()} de ${MONTHS[now.getMonth()]}`;
  const doses = dosesForDay(now);
  const takenCount = doses.filter((d) => isTaken(d.med.id, d.time)).length;
  const overdue = doses.filter((d) => doseStatus(d, now).key === "overdue");

  $("#progress-text").textContent = `${takenCount}/${doses.length}`;
  const pct = doses.length ? Math.round((takenCount / doses.length) * 100) : 0;
  $("#progress-bar").style.width = `${pct}%`;
  $("#progress-track").setAttribute("aria-valuenow", String(pct));
  $("#progress-note").textContent = !doses.length
    ? "Hoy no hay tomas programadas."
    : takenCount === doses.length
      ? "Completaste todas las tomas de hoy."
      : overdue.length
        ? `Te ${overdue.length === 1 ? "falta 1 toma vencida" : `faltan ${overdue.length} tomas vencidas`} y ${doses.length - takenCount - overdue.length} por venir.`
        : `Te ${doses.length - takenCount === 1 ? "falta 1 toma" : `faltan ${doses.length - takenCount} tomas`} hoy.`;

  renderHero(doses, takenCount, overdue, now);

  const list = $("#today-list");
  if (!doses.length) {
    list.innerHTML = `<div class="empty"><strong>Hoy no toca ninguna pastilla</strong>Si debería tocar alguna, revisa los días en «Pastillas».</div>`;
    return;
  }
  list.innerHTML = doses.map((dose) => {
    const st = doseStatus(dose, now);
    const med = dose.med;
    const stockFact = med.stock === 0
      ? `<span class="dose-fact stock danger">${STOCK_ICON}<span>Sin pastillas registradas</span></span>`
      : med.stock != null
        ? `<span class="dose-fact stock${med.stock <= 5 ? " warn" : ""}">${STOCK_ICON}<span>Te quedan <strong>${med.stock}</strong></span></span>` : "";
    const noteFact = med.note
      ? `<span class="dose-fact note">${NOTE_ICON}<span>${esc(med.note)}</span></span>` : "";
    const facts = noteFact || stockFact
      ? `<div class="dose-facts">${noteFact}${stockFact}</div>` : "";
    return `<article class="dose-card ${st.key}" style="--pill:${esc(med.color)}">
      <span class="tl-dot" aria-hidden="true">${STATUS_ICONS[st.key]}</span>
      <div class="pill-badge">${pillSvg()}</div>
      <div class="dose-main">
        <div class="dose-top">
          <span class="dose-time">${formatTime(dose.time)}</span>
          <span class="chip ${st.cls}">${STATUS_ICONS[st.key]}${st.label}</span>
          ${med.example ? `<span class="chip">Ejemplo</span>` : ""}
        </div>
        <p class="dose-name">${esc(med.name)}</p>
        <p class="muted">${esc(med.dose || "1 tableta")} · <span class="chip tag">${esc(med.tag)}</span></p>
      </div>
      ${facts}
      <div class="dose-actions">
        ${st.key === "taken"
          ? `<button type="button" class="btn taken-btn" data-untake="${med.id}|${dose.time}">Tomada · Deshacer</button>`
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
  syncTakenWithServer(time);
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
        <p class="schedule-line"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg><span>${med.times.map(formatTime).join(" · ")} — ${esc(daysSummary(med.days))}</span></p>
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
    save(); renderAll(); schedulePushSync(); toast("Pastilla eliminada.");
  }));
}

$("#clear-examples").addEventListener("click", () => {
  if (!confirm("¿Borrar las pastillas de ejemplo y empezar con las tuyas?")) return;
  const exampleIds = state.meds.filter((m) => m.example).map((m) => m.id);
  state.meds = state.meds.filter((m) => !m.example);
  for (const key of Object.keys(state.logs)) if (exampleIds.some((id) => key.includes(`|${id}|`))) delete state.logs[key];
  save(); renderAll(); schedulePushSync(); toast("Ejemplos borrados. Agrega tus pastillas reales.");
});

/* ---------- Formulario ---------- */
let editingId = null;

let customColorActive = false;

function buildStaticFormParts() {
  $("#day-list").innerHTML = DAY_ORDER.map((d) =>
    `<label><input type="checkbox" name="day" value="${d}"><span title="${DAY_NAMES[d]}">${DAY_LABELS[d]}</span></label>`).join("");
  $("#color-list").innerHTML = COLORS.map((c, i) =>
    `<label><input type="radio" name="color" value="${c}" aria-label="Color ${COLOR_NAMES[i]}" ${i === 0 ? "checked" : ""}><span style="--swatch:${c}"></span></label>`).join("");
  document.querySelectorAll('input[name="color"]').forEach((input) => {
    input.addEventListener("change", () => setCustomColorActive(false));
  });
  const picker = $("#f-custom-color");
  const syncPreview = () => {
    $("#custom-color-wrap").style.setProperty("--custom-swatch", picker.value);
  };
  picker.addEventListener("input", () => { syncPreview(); setCustomColorActive(true); });
  picker.addEventListener("change", () => { syncPreview(); setCustomColorActive(true); });
  syncPreview();
  $("#f-tag").addEventListener("change", () => {
    const creating = $("#f-tag").value === NEW_TAG_VALUE;
    $("#new-tag-wrap").hidden = !creating;
    if (creating) $("#f-new-tag").focus();
  });
}

function setCustomColorActive(active) {
  customColorActive = active;
  $("#custom-color-wrap").classList.toggle("active", active);
  if (active) document.querySelectorAll('input[name="color"]').forEach((i) => { i.checked = false; });
}

function renderTagOptions(selected = "Azúcar / diabetes") {
  const tags = [...BASE_TAGS, ...state.categories, "Otro"];
  $("#f-tag").innerHTML =
    tags.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("") +
    `<option value="${NEW_TAG_VALUE}">+ Crear categoría nueva…</option>`;
  $("#f-tag").value = tags.includes(selected) ? selected : "Otro";
  $("#new-tag-wrap").hidden = true;
  $("#f-new-tag").value = "";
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
  renderTagOptions(med?.tag || "Azúcar / diabetes");
  $("#f-note").value = med?.note || "";
  $("#f-stock").value = med?.stock ?? "";
  $("#time-list").innerHTML = "";
  (med?.times?.length ? med.times : ["08:00"]).forEach(addTimeRow);
  document.querySelectorAll('input[name="day"]').forEach((input) => {
    input.checked = med ? med.days.includes(Number(input.value)) : true;
  });
  const medColor = isHexColor(med?.color) ? med.color.toLowerCase() : COLORS[0];
  const isPreset = COLORS.includes(medColor);
  document.querySelectorAll('input[name="color"]').forEach((input) => {
    input.checked = isPreset && input.value === medColor;
  });
  const picker = $("#f-custom-color");
  picker.value = isPreset ? "#0ea5e9" : medColor;
  $("#custom-color-wrap").style.setProperty("--custom-swatch", picker.value);
  setCustomColorActive(!isPreset);
  $("#form-error").hidden = true;
  for (const id of ["#err-name", "#err-times", "#err-days", "#err-tag"]) $(id).hidden = true;
  $("#f-name").removeAttribute("aria-invalid");
  $("#f-new-tag").removeAttribute("aria-invalid");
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
  const fieldError = (id, msg) => {
    const el = $(id);
    el.textContent = msg || "";
    el.hidden = !msg;
    return !msg;
  };
  const nameOk = fieldError("#err-name", name ? "" : "Escribe el nombre de la pastilla, tal como dice tu receta.");
  $("#f-name").setAttribute("aria-invalid", String(!nameOk));
  const timesOk = fieldError("#err-times", times.length ? "" : "Agrega al menos un horario.");
  const daysOk = fieldError("#err-days", days.length ? "" : "Elige al menos un día de la semana.");
  const creatingTag = $("#f-tag").value === NEW_TAG_VALUE;
  const newTag = $("#f-new-tag").value.trim().replace(/\s+/g, " ").slice(0, 40);
  const tagOk = fieldError("#err-tag", creatingTag && !newTag ? "Escribe el nombre de la categoría, por ejemplo «Estómago»." : "");
  $("#f-new-tag").setAttribute("aria-invalid", String(!tagOk));
  if (!nameOk || !timesOk || !daysOk || !tagOk) {
    error.textContent = "Revisa los campos marcados arriba.";
    error.hidden = false;
    if (!nameOk) $("#f-name").focus();
    else if (!tagOk) $("#f-new-tag").focus();
    return;
  }
  error.hidden = true;

  let tag = $("#f-tag").value;
  if (creatingTag) {
    const existing = [...BASE_TAGS, ...state.categories, "Otro"]
      .find((t) => t.toLocaleLowerCase("es") === newTag.toLocaleLowerCase("es"));
    tag = existing || newTag;
    if (!existing) state.categories.push(tag);
  }

  const stockRaw = $("#f-stock").value.trim();
  const data = {
    name,
    dose: $("#f-dose").value.trim() || "1 tableta",
    tag,
    times: [...new Set(times)].sort(),
    days,
    color: customColorActive && isHexColor($("#f-custom-color").value)
      ? $("#f-custom-color").value.toLowerCase()
      : document.querySelector('input[name="color"]:checked')?.value || COLORS[0],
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
  schedulePushSync();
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
  const options = { body, icon: "icons/icon-192.png?v=6.4", badge: "icons/icon-192.png?v=6.4", tag: "mi-pastillero", renotify: true };
  try {
    const reg = swRegistration || await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    if (reg?.showNotification) { await reg.showNotification(title, options); return true; }
  } catch { /* sigue con el método directo */ }
  try { new Notification(title, options); return true; } catch { return false; }
}

/* ---------- Avisos push (servidor) ----------
   Al servidor solo viajan horarios, días, zona horaria y anticipación.
   Nunca viajan nombre, dosis ni nota de ninguna pastilla. */
const PUSH_API = "https://mi-pastillero-push.giancarlohs-business.workers.dev";
const PUSH_STORAGE_KEY = "miPastillero.push.v1";

function loadPushState() {
  try {
    const raw = localStorage.getItem(PUSH_STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (data && typeof data.token === "string" && data.token) {
      return {
        token: data.token,
        endpoint: typeof data.endpoint === "string" ? data.endpoint : null,
        active: Boolean(data.active && data.endpoint),
        pendingSync: Boolean(data.pendingSync),
        pendingTaken: Array.isArray(data.pendingTaken)
          ? data.pendingTaken.filter((x) => x && Number.isInteger(x.dose_at) && typeof x.taken === "boolean")
          : [],
      };
    }
  } catch { /* almacenamiento no disponible */ }
  return { token: null, endpoint: null, active: false, pendingSync: false, pendingTaken: [] };
}
let pushState = loadPushState();

function savePushState() {
  try { localStorage.setItem(PUSH_STORAGE_KEY, JSON.stringify(pushState)); } catch { /* almacenamiento no disponible */ }
}
function ensurePushToken() {
  if (!pushState.token) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    pushState.token = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
    savePushState();
  }
  return pushState.token;
}
function isPushActive() { return Boolean(pushState.active && pushState.endpoint); }
function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}
function advanceMinutes() {
  const n = Number(state.settings.advance);
  return [0, 5, 10, 15].includes(n) ? n : 5;
}
function advancePhrase() {
  const n = advanceMinutes();
  return n ? `${n} minutos antes de cada toma y también a la hora` : "a la hora exacta de cada toma";
}
function pushSchedules() {
  // Un horario por hora, con la unión de días: si dos pastillas tocan a la
  // misma hora, basta un aviso. No se envía nada que identifique la pastilla.
  const byTime = new Map();
  for (const med of state.meds) {
    for (const time of med.times || []) {
      if (!/^\d{2}:\d{2}$/.test(time)) continue;
      if (!byTime.has(time)) byTime.set(time, new Set());
      for (const day of med.days || []) {
        if (Number.isInteger(day) && day >= 0 && day <= 6) byTime.get(time).add(day);
      }
    }
  }
  return [...byTime.entries()]
    .filter(([, days]) => days.size)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([time, days]) => ({ time, days: [...days].sort((a, b) => a - b) }));
}
function pushTimezone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
}
function followRepeatMinutes() {
  return [15, 30, 60].includes(state.settings.followRepeat) ? state.settings.followRepeat : 30;
}
function monitorDelayMinutes() {
  return [30, 60, 120].includes(state.settings.monitorDelay) ? state.settings.monitorDelay : 60;
}
function monitorDisplayName() {
  return String(state.settings.monitorName || "").trim().replace(/\s+/g, " ").slice(0, 40);
}
function pushPayloadBase() {
  return {
    token: ensurePushToken(),
    timezone: pushTimezone(),
    advance: advanceMinutes(),
    follow_repeat: followRepeatMinutes(),
    monitor_name: monitorDisplayName(),
    monitor_delay: monitorDelayMinutes(),
    schedules: pushSchedules(),
  };
}
function pushPayloadHash() {
  const { token, ...rest } = pushPayloadBase();
  return JSON.stringify(rest);
}

async function pushFetch(path, body) {
  const controller = "AbortController" in window ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
  try {
    const res = await fetch(`${PUSH_API}${path}`, body === undefined
      ? { signal: controller?.signal }
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller?.signal,
        });
    if (!res.ok) {
      const err = new Error("servidor de avisos");
      err.status = res.status;
      throw err;
    }
    return await res.json().catch(() => ({}));
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function urlBase64ToUint8Array(base64) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
function keyToBase64Url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function subscriptionData(sub) {
  const json = typeof sub.toJSON === "function" ? sub.toJSON() : {};
  const p256dh = json.keys?.p256dh || (sub.getKey ? keyToBase64Url(sub.getKey("p256dh")) : null);
  const auth = json.keys?.auth || (sub.getKey ? keyToBase64Url(sub.getKey("auth")) : null);
  if (!sub.endpoint || !p256dh || !auth) throw new Error("suscripción incompleta");
  return { endpoint: sub.endpoint, keys: { p256dh, auth } };
}
async function readyRegistration() {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((resolve) => setTimeout(() => resolve(null), 10000)),
  ]);
  if (reg) swRegistration = reg;
  return reg;
}
function sameServerKey(existingKey, key) {
  if (!existingKey) return false;
  const bytes = new Uint8Array(existingKey);
  return bytes.length === key.length && bytes.every((v, i) => v === key[i]);
}
async function subscribePush(reg, applicationServerKey) {
  const existing = await reg.pushManager.getSubscription();
  if (existing && sameServerKey(existing.options?.applicationServerKey, applicationServerKey)) {
    return { sub: existing, created: false };
  }
  if (existing) await existing.unsubscribe().catch(() => false);
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  return { sub, created: true };
}
async function registerWithServer(sub) {
  await pushFetch("/subscribe", { subscription: subscriptionData(sub), ...pushPayloadBase() });
  pushState.endpoint = sub.endpoint;
  pushState.active = true;
  pushState.pendingSync = false;
  pushState.lastSyncHash = pushPayloadHash();
  savePushState();
}
async function syncWithServer() {
  if (!isPushActive()) return;
  // Sin cambios de horarios/ajustes no se re-sincroniza: el servidor ya
  // tiene los eventos calculados (los seguimientos son muchos).
  if (!pushState.pendingSync && pushState.lastSyncHash === pushPayloadHash()) return;
  try {
    await pushFetch("/sync", { endpoint: pushState.endpoint, ...pushPayloadBase() });
    pushState.pendingSync = false;
    pushState.lastSyncHash = pushPayloadHash();
    savePushState();
  } catch (err) {
    // Si el servidor ya no conoce este equipo, se registra de nuevo completo.
    if (err.status === 404 || err.status === 410) {
      const reg = await readyRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) { await registerWithServer(sub); return; }
      pushState.active = false;
      pushState.endpoint = null;
      pushState.pendingSync = false;
      savePushState();
      return;
    }
    pushState.pendingSync = true;
    savePushState();
    throw err;
  }
}
let pushSyncTimer = null;
function schedulePushSync() {
  if (!isPushActive()) return;
  clearTimeout(pushSyncTimer);
  pushSyncTimer = setTimeout(async () => {
    try {
      await syncWithServer();
      renderNotifStatus();
    } catch {
      renderNotifStatus();
      toast("Guardado en tu teléfono, pero no pudimos actualizar los avisos del servidor. Revisa tu conexión: se reintentará cuando abras la app.");
    }
  }, 800);
}
window.addEventListener("online", () => {
  if (isPushActive() && pushState.pendingSync) schedulePushSync();
  flushPendingTaken();
});

/* ---------- Seguimiento +30/+45/+60 ----------
   Al marcar «Ya la tomé» se avisa al servidor solo la hora de la toma
   para cancelar los seguimientos; al deshacer se reactivan los que
   aún no vencen. Si dos pastillas tocan a la misma hora, solo se
   cancela cuando están marcadas todas las de esa hora. */
function allTakenAtTime(time, base = new Date()) {
  const doses = dosesForDay(base).filter((d) => d.time === time);
  return doses.length > 0 && doses.every((d) => isTaken(d.med.id, d.time, base));
}
function queueTaken(doseAt, taken) {
  pushState.pendingTaken = (pushState.pendingTaken || []).filter((x) => x.dose_at !== doseAt);
  pushState.pendingTaken.push({ dose_at: doseAt, taken });
  savePushState();
}
let flushingTaken = false;
async function flushPendingTaken() {
  if (!isPushActive() || flushingTaken || !(pushState.pendingTaken || []).length) return;
  flushingTaken = true;
  try {
    while (pushState.pendingTaken.length) {
      const item = pushState.pendingTaken[0];
      try {
        await pushFetch("/taken", {
          endpoint: pushState.endpoint, token: ensurePushToken(),
          dose_at: item.dose_at, taken: item.taken,
        });
      } catch (err) {
        // Nunca descartar en silencio: un 400 puede ser una ventana del
        // servidor ya corregida. Se conserva en cola con reintento
        // acotado y aviso visible en Avisos.
        item.attempts = (item.attempts || 0) + 1;
        savePushState();
        renderNotifStatus();
        if (item.attempts >= 8) {
          toast("No pudimos avisar al servidor que ya tomaste tu pastilla. Revisa tu conexión y vuelve a abrir la app.");
          pushState.pendingTaken.shift();
          savePushState();
          continue;
        }
        throw err;
      }
      pushState.pendingTaken.shift();
      savePushState();
    }
  } catch {
    // Sin conexión: queda en cola y se reintenta al abrir o al volver la red.
  } finally {
    flushingTaken = false;
  }
}
function syncTakenWithServer(time) {
  if (!isPushActive()) return;
  queueTaken(doseDate(time).getTime(), allTakenAtTime(time));
  flushPendingTaken();
}
function reconcileTakenToday() {
  if (!isPushActive()) return;
  const now = Date.now();
  const windowStart = now - 24 * 60 * 60 * 1000;
  // Ventana de 24 h (hoy y ayer): una toma marcada hace horas, incluso
  // antes de actualizar la app, debe cancelar sus seguimientos.
  for (const base of [new Date(now), new Date(windowStart)]) {
    const times = [...new Set(dosesForDay(base).map((d) => d.time))];
    for (const time of times) {
      const doseAt = doseDate(time, base).getTime();
      if (doseAt <= now && doseAt >= windowStart && allTakenAtTime(time, base)) {
        queueTaken(doseAt, true);
      }
    }
  }
  flushPendingTaken();
}

async function enablePush() {
  if (isPushActive()) {
    toast("Los avisos ya están activados en este equipo.");
    return;
  }
  if (!pushSupported()) {
    // Sin push en esta ventana: permiso local como antes, sin prometer de más.
    const result = await requestNotifPermission();
    renderNotifStatus();
    if (result === "granted") {
      const ok = await showNotification("Mi Pastillero", "Listo: te avisaré a la hora de cada toma mientras la app esté viva.");
      toast(ok
        ? "Notificaciones activadas en este equipo. Aquí no se pueden activar los avisos con la app cerrada; usa el respaldo del calendario."
        : "Permiso aceptado, pero el aviso no se mostró. Revisa los ajustes de notificaciones del equipo.");
    } else if (result === "unsupported") {
      $("#install-help").innerHTML = installHelpHtml();
      $("#install-help").hidden = false;
      $("#install-card").scrollIntoView({ behavior: "smooth" });
      toast("Primero instala la app con el paso 1.");
    } else {
      toast("El permiso no quedó activado. Revisa los pasos de abajo.");
    }
    return;
  }
  const btn = $("#enable-notif");
  btn.disabled = true;
  btn.textContent = "Activando…";
  let createdSub = null;
  try {
    const permission = await requestNotifPermission();
    if (permission !== "granted") {
      toast(permission === "denied"
        ? "El permiso quedó bloqueado, así que no se activaron los avisos. Abajo están los pasos para desbloquearlo."
        : "No se activaron los avisos: hay que aceptar el permiso cuando el equipo lo pida.");
      return;
    }
    const { key } = await pushFetch("/vapid-public-key");
    if (!key || typeof key !== "string") throw new Error("sin clave");
    const reg = await readyRegistration();
    if (!reg?.pushManager) throw new Error("sin service worker");
    const { sub, created } = await subscribePush(reg, urlBase64ToUint8Array(key));
    if (created) createdSub = sub;
    await registerWithServer(sub);
    toast(`Avisos activados. Te avisaremos ${advancePhrase()}, aunque la app esté cerrada. Toca «Probar un aviso» para confirmar.`);
  } catch {
    // Si el servidor no respondió, no dejamos una suscripción huérfana.
    if (createdSub) await createdSub.unsubscribe().catch(() => false);
    toast("No pudimos activar los avisos. Revisa tu conexión e inténtalo de nuevo; tus pastillas siguen guardadas en tu teléfono.");
  } finally {
    renderNotifStatus();
  }
}

async function disablePush() {
  if (!isPushActive()) return;
  if (!confirm("¿Desactivar los avisos? La app solo podrá avisarte mientras esté abierta. El respaldo del calendario quedará como esté.")) return;
  const btn = $("#disable-notif");
  btn.disabled = true;
  btn.textContent = "Desactivando…";
  let serverOk = true;
  try {
    await pushFetch("/unsubscribe", { endpoint: pushState.endpoint, token: ensurePushToken() });
  } catch {
    serverOk = false;
  }
  try {
    const reg = await readyRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) await sub.unsubscribe();
  } catch { /* el equipo ya no recibirá avisos aunque esto falle */ }
  pushState.active = false;
  pushState.endpoint = null;
  pushState.pendingSync = false;
  savePushState();
  renderNotifStatus();
  toast(serverOk
    ? "Avisos desactivados. La app solo avisará mientras esté abierta."
    : "Avisos desactivados en este teléfono. No pudimos avisar al servidor, pero este equipo ya no recibirá avisos.");
}

async function testNotification() {
  if (isPushActive()) {
    const btn = $("#test-notif");
    btn.disabled = true;
    btn.textContent = "Enviando…";
    try {
      try {
        await pushFetch("/test", { endpoint: pushState.endpoint, token: ensurePushToken() });
      } catch (err) {
        if (err.status !== 404 && err.status !== 410) throw err;
        await syncWithServer();
        if (!isPushActive()) throw err;
        await pushFetch("/test", { endpoint: pushState.endpoint, token: ensurePushToken() });
      }
      toast("Aviso de prueba enviado desde el servidor. ¿Te llegó? Puede tardar unos segundos.");
    } catch {
      toast("No pudimos enviar el aviso de prueba. Revisa tu conexión e inténtalo de nuevo; si sigue fallando, desactiva los avisos y vuelve a activarlos.");
    } finally {
      btn.disabled = false;
      btn.textContent = "Probar un aviso";
      renderNotifStatus();
    }
    return;
  }
  const result = await requestNotifPermission();
  renderNotifStatus();
  if (result === "unsupported") return toast("Primero instala la app con el paso 1.");
  if (result !== "granted") return toast("Primero hay que aceptar el permiso de notificaciones.");
  const ok = await showNotification("Hora de tu pastilla (prueba)", "Así se verá el aviso cuando toque una toma.");
  if (state.settings.vibrate && navigator.vibrate) navigator.vibrate([200, 100, 200]);
  toast(ok ? "Aviso de prueba enviado. ¿Te llegó?" : "No se pudo mostrar el aviso en este equipo.");
}

// Al abrir: si había suscripción guardada, se confirma contra el estado real
// del navegador y se resincronizan horarios, zona y anticipación.
async function verifyPushOnOpen() {
  if (!pushState.active || !pushState.endpoint) return;
  if (!pushSupported()) return; // otra ventana: no tocar el estado guardado
  try {
    const reg = await readyRegistration();
    if (!reg?.pushManager) return;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) {
      pushState.active = false;
      pushState.endpoint = null;
      pushState.pendingSync = false;
      savePushState();
      renderNotifStatus();
      return;
    }
    if (sub.endpoint !== pushState.endpoint) await registerWithServer(sub);
    else await syncWithServer();
    reconcileTakenToday();
  } catch {
    if (isPushActive()) {
      pushState.pendingSync = true;
      savePushState();
    }
  }
  renderNotifStatus();
}


/* ---------- Monitor: persona de confianza ----------
   Invitación de un solo uso (7 días). El monitor acepta en su teléfono y
   recibe UN push si la toma no se marca en el plazo elegido, y el cierre
   cuando se marca. Sin cuentas ni números de teléfono. Al servidor solo
   viaja el nombre para mostrar que la persona escribe para esto. */
const MONITOR_STORAGE_KEY = "miPastillero.monitor.v1";
let monitorRole = (() => {
  try {
    const data = JSON.parse(localStorage.getItem(MONITOR_STORAGE_KEY) || "null");
    if (data && typeof data.token === "string" && data.token) return data;
  } catch { /* almacenamiento no disponible */ }
  return null;
})();
function saveMonitorRole() {
  try {
    if (monitorRole) localStorage.setItem(MONITOR_STORAGE_KEY, JSON.stringify(monitorRole));
    else localStorage.removeItem(MONITOR_STORAGE_KEY);
  } catch { /* almacenamiento no disponible */ }
}
function ensureMonitorToken() {
  if (!monitorRole?.token) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    monitorRole = { ...(monitorRole || {}), token: [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("") };
    saveMonitorRole();
  }
  return monitorRole.token;
}
const EYE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
let monitorInviteUrl = "";

function renderMonitorRole() {
  const box = $("#monitor-role");
  if (!box) return;
  const active = Boolean(monitorRole?.endpoint && monitorRole?.ownerName);
  box.hidden = !active;
  if (active) {
    $("#monitor-role-text").textContent =
      `Eres monitor de ${monitorRole.ownerName}: te avisaremos si no marca su toma a tiempo.`;
  }
}

async function refreshMonitorList() {
  const list = $("#monitor-list");
  if (!list) return;
  renderMonitorRole();
  if (!isPushActive()) {
    list.innerHTML = "";
    $("#monitor-note").textContent = "Primero activa tus avisos en el paso 2; después podrás invitar a tu monitor.";
    return;
  }
  try {
    const data = await pushFetch("/monitor/list", { endpoint: pushState.endpoint, token: ensurePushToken() });
    const monitors = Array.isArray(data.monitors) ? data.monitors : [];
    list.innerHTML = monitors.map((m, i) => `
      <div class="monitor-row">
        <div class="who"><span class="monitor-avatar">${EYE_SVG}</span>
          <div><p>Monitor ${i + 1}</p><p class="muted">Activo desde el ${new Date(m.created_at).toLocaleDateString("es")}</p></div>
        </div>
        <button type="button" class="btn small" data-remove-monitor="${esc(m.id)}">Quitar</button>
      </div>`).join("");
    list.querySelectorAll("[data-remove-monitor]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        if (!confirm("¿Quitar a este monitor? Ya no recibirá avisos de tus tomas.")) return;
        btn.disabled = true;
        try {
          await pushFetch("/monitor/remove", {
            endpoint: pushState.endpoint, token: ensurePushToken(), monitor_id: btn.dataset.removeMonitor,
          });
          toast("Monitor quitado.");
          refreshMonitorList();
        } catch {
          btn.disabled = false;
          toast("No pudimos quitarlo. Revisa tu conexión e inténtalo de nuevo.");
        }
      }));
    $("#monitor-note").textContent = monitors.length >= 3
      ? "Ya tienes 3 monitores, el máximo. Quita uno si quieres invitar a otra persona."
      : `Puedes tener hasta 3 monitores (${monitors.length} activo${monitors.length === 1 ? "" : "s"}${data.pending_invites ? `, ${data.pending_invites} invitación${data.pending_invites === 1 ? "" : "es"} sin usar` : ""}) y quitarlos cuando quieras.`;
    $("#monitor-invite").disabled = monitors.length >= 3;
  } catch {
    list.innerHTML = "";
    $("#monitor-note").textContent = "No pudimos revisar tus monitores. Revisa tu conexión y vuelve a abrir Avisos.";
  }
}

async function createMonitorInvite() {
  const name = monitorDisplayName();
  if (!name) {
    toast("Escribe tu nombre para el aviso: así sabrá tu monitor de quién es.");
    $("#monitor-name").focus();
    return;
  }
  if (!isPushActive()) {
    toast("Primero activa tus avisos en el paso 2.");
    $("#enable-notif").scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  const btn = $("#monitor-invite");
  btn.disabled = true;
  btn.textContent = "Creando enlace…";
  try {
    await syncWithServer().catch(() => {});
    const data = await pushFetch("/monitor/invite", {
      endpoint: pushState.endpoint, token: ensurePushToken(),
      monitor_name: name, monitor_delay: monitorDelayMinutes(),
    });
    monitorInviteUrl = `${location.origin}${location.pathname}?monitor=${encodeURIComponent(data.invite_token)}`;
    $("#monitor-invite-link").textContent = monitorInviteUrl;
    $("#monitor-invite-box").hidden = false;
    $("#monitor-invite-box").scrollIntoView({ behavior: "smooth", block: "nearest" });
    toast("Enlace creado: compártelo con tu monitor.");
    refreshMonitorList();
  } catch (err) {
    toast(err.status === 409
      ? "Ya tienes 3 monitores, el máximo."
      : "No pudimos crear el enlace. Revisa tu conexión e inténtalo de nuevo.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Invitar a un monitor";
  }
}

async function shareMonitorInvite() {
  if (!monitorInviteUrl) return;
  const text = `Hola, te invito a ser mi monitor en Mi Pastillero: si no marco mi toma a tiempo, te llegará un aviso. Abre este enlace y acepta: ${monitorInviteUrl}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Mi Pastillero · Monitor", text, url: monitorInviteUrl }); return; }
    catch { /* cancelado o no disponible: copiar */ }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast("Invitación copiada. Pégala en WhatsApp o donde quieras.");
  } catch {
    toast(`Copia este enlace: ${monitorInviteUrl}`);
  }
}

async function leaveMonitorRole() {
  if (!monitorRole?.endpoint) return;
  if (!confirm(`¿Dejar de ser monitor de ${monitorRole.ownerName || "esta persona"}? Ya no recibirás avisos de sus tomas.`)) return;
  try {
    await pushFetch("/monitor/leave", { endpoint: monitorRole.endpoint, token: ensureMonitorToken() });
  } catch { /* se borra local igual; el servidor dejará de enviar a este equipo al fallar */ }
  monitorRole = null;
  saveMonitorRole();
  renderMonitorRole();
  toast("Listo: ya no eres monitor. No recibirás más avisos de esas tomas.");
}

/* Pantalla de aceptar invitación (?monitor=TOKEN) */
let pendingInviteToken = "";
async function showMonitorInvite(token) {
  pendingInviteToken = token;
  for (const viewName of ["hoy", "pastillas", "avisos"]) $(`#view-${viewName}`).hidden = true;
  $("#view-monitor-invite").hidden = false;
  window.scrollTo({ top: 0 });
  try {
    const data = await pushFetch("/monitor/invite-info", { invite_token: token });
    $("#monitor-invite-detail").innerHTML =
      `<strong>${esc(data.display_name)}</strong> te invita a ser su monitor. Si pasan <strong>${data.monitor_delay_min} minutos</strong> sin que marque «Ya la tomé», te llegará un aviso a este teléfono.`;
    $("#monitor-accept").disabled = false;
  } catch {
    $("#monitor-invite-detail").textContent =
      "Esta invitación ya no sirve: venció o ya se usó. Pide un enlace nuevo.";
    $("#monitor-accept").disabled = true;
  }
}

async function acceptMonitorInvite() {
  const btn = $("#monitor-accept");
  btn.disabled = true;
  btn.textContent = "Activando avisos…";
  try {
    if (!pushSupported()) {
      toast(isIOS && !isStandalone()
        ? "En iPhone primero instala la app desde Safari (Compartir → Añadir a pantalla de inicio) y abre el enlace desde ahí."
        : "Este navegador no permite avisos. Abre el enlace en Chrome o instala la app.");
      return;
    }
    const permission = await requestNotifPermission();
    if (permission !== "granted") {
      toast("Hay que aceptar el permiso de notificaciones para recibir los avisos.");
      return;
    }
    const { key } = await pushFetch("/vapid-public-key");
    const reg = await readyRegistration();
    if (!reg?.pushManager) throw new Error("sin service worker");
    const { sub } = await subscribePush(reg, urlBase64ToUint8Array(key));
    const data = await pushFetch("/monitor/accept", {
      invite_token: pendingInviteToken,
      subscription: subscriptionData(sub),
      token: ensureMonitorToken(),
    });
    monitorRole = { token: ensureMonitorToken(), endpoint: sub.endpoint, ownerName: data.display_name };
    saveMonitorRole();
    history.replaceState(null, "", location.pathname);
    $("#view-monitor-invite").hidden = true;
    showView("avisos");
    renderMonitorRole();
    toast(`Listo: eres monitor de ${data.display_name}. Te avisaremos si no marca su toma en ${data.monitor_delay_min} minutos.`);
  } catch (err) {
    toast(err.status === 410
      ? "Esta invitación ya no sirve: venció o ya se usó. Pide un enlace nuevo."
      : err.status === 409
        ? "Ya hay 3 monitores; no se puede agregar otro."
        : "No pudimos activar los avisos. Revisa tu conexión e inténtalo de nuevo.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Aceptar y activar avisos";
  }
}

function initMonitorUi() {
  const nameInput = $("#monitor-name");
  const delaySelect = $("#monitor-delay");
  if (!nameInput || !delaySelect) return;
  nameInput.value = monitorDisplayName();
  delaySelect.value = String(monitorDelayMinutes());
  nameInput.addEventListener("change", () => {
    state.settings.monitorName = nameInput.value.trim().slice(0, 40);
    save();
    schedulePushSync();
  });
  delaySelect.addEventListener("change", () => {
    state.settings.monitorDelay = Number(delaySelect.value);
    save();
    schedulePushSync();
    toast(`Tu monitor recibirá el aviso si no marcas en ${monitorDelayMinutes()} minutos.`);
  });
  $("#monitor-invite").addEventListener("click", createMonitorInvite);
  $("#monitor-share").addEventListener("click", shareMonitorInvite);
  $("#monitor-copy").addEventListener("click", async () => {
    if (!monitorInviteUrl) return;
    try {
      await navigator.clipboard.writeText(monitorInviteUrl);
      toast("Enlace copiado.");
    } catch {
      toast(`Copia este enlace: ${monitorInviteUrl}`);
    }
  });
  $("#monitor-leave").addEventListener("click", leaveMonitorRole);
  $("#monitor-accept").addEventListener("click", acceptMonitorInvite);
  $("#monitor-decline").addEventListener("click", () => {
    history.replaceState(null, "", location.pathname);
    $("#view-monitor-invite").hidden = true;
    showView("hoy");
  });
  renderMonitorRole();
}

function renderHonestText() {
  const el = $("#honest-text");
  if (!el) return;
  el.innerHTML = `Con los avisos activados, nuestro servidor te avisa <strong>aunque la app esté cerrada</strong>: ${advancePhrase()}. Si no marcas «Ya la tomé», te pregunta de nuevo a los <strong>30, 45 y 60 minutos</strong> (avisos numerados) y después sigue repitiendo cada <strong>${followRepeatMinutes()} minutos</strong> hasta que la marques; en cuanto la marcas, deja de insistir. Al servidor solo le llegan tus <strong>horarios, días, zona horaria y anticipación</strong>; nunca el nombre, la dosis ni la nota de tus pastillas: eso queda solo en tu teléfono. Si invitas a un monitor, también viaja el <strong>nombre que escribas para ese aviso</strong>, solo para eso. Sin los avisos activados, la app solo puede avisarte mientras el teléfono la mantiene viva, y el respaldo confiable es el <strong>calendario del teléfono</strong> (abajo).`;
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
    status.textContent = "Ya está instalada en este equipo. Ahora activa las notificaciones en el paso 2.";
    btn.textContent = "Ya instalada";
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
  const enableBtn = $("#enable-notif");
  const disableBtn = $("#disable-notif");
  renderHonestText();
  disableBtn.hidden = !isPushActive();
  disableBtn.disabled = false;
  disableBtn.textContent = "Desactivar avisos";
  if (!("Notification" in window)) {
    el.textContent = isIOS && !isStandalone()
      ? "En este equipo primero hay que instalar la app (paso 1); después podrás activar los avisos aquí."
      : "Este navegador no permite notificaciones. Usa el respaldo del calendario de abajo.";
    enableBtn.disabled = false;
    enableBtn.textContent = "Activar notificaciones";
    help.innerHTML = notifHelpHtml();
    help.hidden = !help.innerHTML;
    renderDeviceStatus();
    return;
  }
  if (isPushActive() && Notification.permission === "granted") {
    el.textContent = `Avisos activados: te avisaremos ${advancePhrase()}, aunque la app esté cerrada.`
      + (pushState.pendingSync ? " No pudimos confirmar tus horarios con el servidor; se reintentará cuando abras la app." : "")
      + ((pushState.pendingTaken || []).length ? " Hay una toma marcada sin confirmar con el servidor; se reintentará cuando abras la app." : "");
  } else if (Notification.permission === "granted") {
    el.textContent = pushSupported()
      ? "El permiso está aceptado, pero falta activar los avisos con la app cerrada. Toca «Activar notificaciones»."
      : "Notificaciones activadas en este equipo. Aquí no se pueden activar los avisos con la app cerrada; usa el respaldo del calendario.";
  } else if (Notification.permission === "denied") {
    el.textContent = "Las notificaciones están bloqueadas en este equipo. Abajo te digo cómo desbloquearlas.";
  } else {
    el.textContent = "Todavía no están activadas. Toca el botón y acepta el permiso cuando el equipo lo pida.";
  }
  const active = isPushActive() && Notification.permission === "granted";
  enableBtn.textContent = active ? "Avisos activados" : "Activar notificaciones";
  enableBtn.disabled = active;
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
    ["Modo", isStandalone() ? "app instalada" : "página en el navegador", isStandalone() ? "good" : "mid"],
    ["Notificaciones", permission, permission === "activadas" ? "good" : permission === "bloqueadas" ? "bad" : "mid"],
    ["Avisos con la app cerrada", isPushActive() ? "activados" : pushSupported() ? "sin activar" : "no disponibles aquí", isPushActive() ? "good" : "mid"],
    ["Conexión segura", window.isSecureContext ? "sí" : "no", window.isSecureContext ? "good" : "bad"],
  ];
  list.innerHTML = rows.map(([k, v, cls]) =>
    `<li><span class="dot ${cls}" aria-hidden="true"></span><span><b>${k}:</b> <span class="val">${v}</span></span></li>`).join("");
  renderAlertStatus();
}

const BELL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/></svg>';
const BELL_OFF_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.7 3A6 6 0 0 1 18 8c0 7 3 8 3 8H8"/><path d="M6.3 6.3C6.3 7 6 7.5 6 8c0 7-3 8-3 8h18"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/><path d="m3 3 18 18"/></svg>';

function renderAlertStatus() {
  const card = $("#alert-status");
  if (!card) return;
  const advance = Number(state.settings.advance || 0);
  const advanceText = advance ? `${advance} min antes de cada toma` : "a la hora exacta de cada toma";
  card.classList.remove("on", "blocked");
  if (!("Notification" in window)) {
    $("#alert-icon").innerHTML = BELL_OFF_SVG;
    $("#alert-title").textContent = "Avisos no disponibles en esta ventana";
    $("#alert-detail").textContent = "Aquí no se pueden activar notificaciones. Instala la app o usa el respaldo del calendario: ese aviso sí suena con la app cerrada.";
    return;
  }
  if (Notification.permission === "granted") {
    card.classList.add("on");
    $("#alert-icon").innerHTML = BELL_SVG;
    $("#alert-title").textContent = "Avisos activados";
    $("#alert-detail").textContent = isPushActive()
      ? `Te avisaré ${advancePhrase()}, aunque la app esté cerrada. Al servidor solo le llegan tus horarios, sin nombres de pastillas.`
      : `Te avisaré ${advanceText} mientras el teléfono mantenga viva la app. Para que suene con la app cerrada, activa los avisos en «Avisos» o usa el respaldo del calendario.`;
  } else if (Notification.permission === "denied") {
    card.classList.add("blocked");
    $("#alert-icon").innerHTML = BELL_OFF_SVG;
    $("#alert-title").textContent = "Avisos bloqueados";
    $("#alert-detail").textContent = "El permiso quedó bloqueado en este equipo, así que no sonará ningún aviso de la app. En «Avisos» están los pasos para desbloquearlo.";
  } else {
    $("#alert-icon").innerHTML = BELL_OFF_SVG;
    $("#alert-title").textContent = "Avisos sin activar";
    $("#alert-detail").textContent = "Todavía no aceptaste el permiso, así que la app no puede avisarte. Actívalos en «Avisos» o usa el respaldo del calendario.";
  }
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

$("#enable-notif").addEventListener("click", () => { enablePush(); });
$("#test-notif").addEventListener("click", () => { testNotification(); });
$("#disable-notif").addEventListener("click", () => { disablePush(); });

$("#advance").addEventListener("change", (e) => {
  state.settings.advance = Number(e.target.value);
  save();
  renderToday();
  renderNotifStatus();
  schedulePushSync();
});
$("#vibrate").addEventListener("change", (e) => { state.settings.vibrate = e.target.checked; save(); });
$("#follow-repeat").addEventListener("change", (e) => {
  state.settings.followRepeat = Number(e.target.value);
  save();
  renderNotifStatus();
  schedulePushSync();
});

function checkReminders() {
  const now = new Date();
  const advance = Number(state.settings.advance || 0);
  // Limpia avisos de días anteriores.
  for (const key of Object.keys(state.settings.notified)) {
    if (!key.startsWith(dateKey(now))) delete state.settings.notified[key];
  }
  // Con push activo avisa el servidor (antes y a la hora): el temporizador
  // local no duplica el aviso. No se marca como avisado, así que si la
  // persona desactiva el push dentro de la ventana, el aviso local aún sale.
  if (isPushActive()) {
    renderToday();
    return;
  }
  for (const dose of dosesForDay(now)) {
    if (isTaken(dose.med.id, dose.time)) continue;
    const notifyAt = new Date(dose.at.getTime() - advance * 60000);
    const key = logKey(dose.med.id, dose.time);
    if (now >= notifyAt && now <= new Date(dose.at.getTime() + 60 * 60000) && !state.settings.notified[key]) {
      state.settings.notified[key] = now.toISOString();
      save();
      showNotification(`Hora de tu pastilla: ${dose.med.name}`,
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
        `SUMMARY:${icsEscape(`Tomar ${med.name}`)}`,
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
        color: isHexColor(m.color) ? m.color.toLowerCase() : COLORS[0],
        note: m.note || "",
        stock: typeof m.stock === "number" ? m.stock : null,
        example: Boolean(m.example),
      }))
      .filter((m) => m.times.length && m.days.length);
    // Respaldo viejo sin categorías: se recuperan de las etiquetas importadas.
    state.categories = normalizeCategories(data.categories, state.meds);
    state.logs = data.logs && typeof data.logs === "object" ? data.logs : {};
    save();
    renderAll();
    schedulePushSync();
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
initMonitorUi();
const urlParams = new URLSearchParams(location.search);
if (urlParams.get("tema") === "oscuro") state.settings.theme = "dark";
if (urlParams.get("tema") === "claro") state.settings.theme = "light";
applyAppearance();
if (["hoy", "pastillas", "avisos"].includes(urlParams.get("vista"))) showView(urlParams.get("vista"));
$("#advance").value = String(state.settings.advance ?? 5);
$("#follow-repeat").value = String(followRepeatMinutes());
$("#vibrate").checked = Boolean(state.settings.vibrate);
$("#year").textContent = new Date().getFullYear();
save();
renderAll();
if (urlParams.get("monitor")) showMonitorInvite(urlParams.get("monitor"));
checkReminders();
verifyPushOnOpen();
setInterval(checkReminders, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { renderToday(); checkReminders(); } });
