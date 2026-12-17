/* Aufgaben-Dashboard – reines JavaScript, Daten im localStorage */
'use strict';
(() => {
  const STORAGE_KEY = 'aufgaben-dashboard';
  const DATA_VERSION = 3;
  const ACTION_W = 90;               // so weit rutscht eine Karte beim Wischen
  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const WD_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const TYPES = ['daily', 'weekly', 'once'];
  const TYPE_LABEL = { daily: 'Täglich', weekly: 'Wöchentlich', once: 'Einmalig' };

  const ICON = {
    daily: '<svg viewBox="0 0 24 24"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/></svg>',
    weekly: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M7.5 14h1M11.5 14h1M15.5 14h1M7.5 17.5h1M11.5 17.5h1"/></svg>',
    once: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/></svg>',
    pencil: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/></svg>',
    reset: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 3v5h5"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
    chevron: '<svg class="chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M9 4h6l-1 6 3 3v2H7v-2l3-3z"/><path d="M12 15v5"/></svg>',
    link: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" fill="currentColor" stroke="none"/></svg>',
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Synchronisierung: Grundwerte (die Logik steht weiter unten) */
  const SYNC_SESSION_KEY = 'aufgaben-sync-session';
  const SYNC_LAST_KEY = 'aufgaben-sync-last';
  const SYNC_TABLE = 'aufgaben';
  const MISSED_ID = '__missed__';
  function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function readSyncConfig() {
    let c = window.AUFGABEN_SYNC || {};
    const o = readJSON('aufgaben-sync-config');      // nur für Tests
    if (o && o.url && o.key) c = o;
    // Nur die Projekt-Adresse verwenden, auch wenn ein Pfad wie /rest/v1/ mitkopiert wurde.
    const url = String(c.url || '').trim().replace(/\/+$/, '').replace(/\/(rest|auth)\/v1$/i, '');
    const key = String(c.key || '').trim();
    return /^https?:\/\//.test(url) && key ? { url, key } : null;
  }
  const syncCfg = readSyncConfig();
  let session = syncCfg ? readJSON(SYNC_SESSION_KEY) : null;
  const sync = { running: false, again: false, timer: null, status: 'idle', message: '', lastTry: 0, lastAt: Number(localStorage.getItem(SYNC_LAST_KEY)) || null };
  let pendingRender = false;
  let editingNoteId = null;          // Notiz, die gerade im Editor offen ist
  let noteOpen = false;              // Editor offen (als Fenster oder am PC neben der Liste)

  /* ---------- Datum ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const isDateStr = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); };
  const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 864e5);
  const weekdayOf = (s) => parseDate(s).getDay();
  const fmtLongDate = (d) => new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  function fmtShortDate(s) {
    const diff = daysBetween(dateStr(), s);
    if (diff === 0) return 'Heute';
    if (diff === 1) return 'Morgen';
    if (diff === -1) return 'Gestern';
    const d = parseDate(s);
    const opts = { weekday: 'short', day: 'numeric', month: 'short' };
    if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
    return new Intl.DateTimeFormat('de-DE', opts).format(d);
  }
  const fmtDays = (days) => WEEK_ORDER.filter((d) => days.includes(d)).map((d) => WD_SHORT[d]).join(', ');

  /* ---------- Zahlen und Zeiten ---------- */
  const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
  const round = (n) => Math.round(n * 1e6) / 1e6;
  const fmtNum = (n) => nf.format(round(n));
  function parseNum(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    const s = String(v).trim().replace(/\s/g, '').replace(',', '.');
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  function fmtClock(ms) {
    const s = Math.floor(Math.max(0, ms) / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
  }
  function fmtDur(ms) {
    const min = Math.floor(Math.max(0, ms) / 60000);
    return min < 60 ? `${min} Min` : `${Math.floor(min / 60)}:${pad(min % 60)} Std`;
  }
  const fmtDone = (ms) => (ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} Sek` : fmtDur(ms));

  /* =====================================================================
     Datenstruktur und Migration
     ===================================================================== */
  function newTimer() { return { elapsed: 0, startedAt: null, goalReached: false, dayStart: 0 }; }

  function defaultState() {
    return {
      version: DATA_VERSION,
      lastDate: dateStr(),
      tasks: [],
      notes: [],
      wishes: [],
      deleted: {},                       // Löschmarken für den Abgleich: id -> Zeitpunkt
      missed: { date: null, items: [] },
      ui: { tab: 'today', missedOpen: true, boughtOpen: false, doneOpen: false, groups: { daily: true, weekly: true, once: true } },
    };
  }

  /* ---------- Notizen und Wünsche ---------- */
  // Die Kennung verrät die Art: "n-..." Notiz, "w-..." Wunsch, alles andere Aufgabe.
  const COLLECTIONS = ['tasks', 'notes', 'wishes'];
  const collOf = (id) => (String(id).startsWith('n-') ? 'notes' : String(id).startsWith('w-') ? 'wishes' : 'tasks');
  const withPrefix = (id, p) => (id ? (String(id).startsWith(p) ? String(id) : p + String(id)) : p + uid());

  function normalizeNote(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title ?? '').slice(0, 200);
    const text = String(raw.text ?? raw.body ?? '').slice(0, 50000);
    if (!title.trim() && !text.trim()) return null;
    const createdAt = parseNum(raw.createdAt) || Date.now();
    return {
      id: withPrefix(raw.id, 'n-'),
      title,
      text,
      pinned: !!raw.pinned,
      createdAt,
      editedAt: parseNum(raw.editedAt) || parseNum(raw.updatedAt) || createdAt,
      updatedAt: parseNum(raw.updatedAt) || createdAt,
    };
  }

  function parsePrice(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? round(v) : null;
    let s = String(v).replace(/[^\d,.-]/g, '');
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '');    // 1.299,00
    const n = parseNum(s);
    return n !== null && n >= 0 ? Math.round(n * 100) / 100 : null;
  }

  function normalizeUrl(s) {
    s = String(s || '').trim();
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    try {
      const u = new URL(s);
      // Nur echte Adressen mit Endung wie .de oder .com (oder localhost)
      if (!/^https?:$/.test(u.protocol) || !(/\.[a-z]{2,}$/i.test(u.hostname) || u.hostname === 'localhost')) return null;
      return u.href;
    } catch (e) { return null; }
  }
  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  function normalizeWish(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name ?? raw.title ?? '').trim().slice(0, 200);
    if (!name) return null;
    const createdAt = parseNum(raw.createdAt) || Date.now();
    const bought = !!raw.bought;
    return {
      id: withPrefix(raw.id, 'w-'),
      name,
      url: normalizeUrl(raw.url ?? raw.link) || '',
      price: parsePrice(raw.price),
      note: String(raw.note ?? '').slice(0, 2000),
      important: !!(raw.important || raw.priority === 'important' || raw.priority === 'high'),
      bought,
      boughtAt: bought ? (parseNum(raw.boughtAt) || createdAt) : null,
      createdAt,
      updatedAt: parseNum(raw.updatedAt) || createdAt,
    };
  }

  function normalizeList(list, fn) {
    const seen = new Set();
    const out = [];
    for (const raw of Array.isArray(list) ? list : []) {
      const x = fn(raw);
      if (!x || seen.has(x.id)) continue;
      seen.add(x.id);
      out.push(x);
    }
    return out;
  }

  /* Macht aus beliebigen alten oder importierten Daten eine gültige Aufgabe.
     Alte Aufgaben ohne Typ werden täglich, alte Zeitlimits werden Mindestzeiten,
     Aufgaben ohne Mengenfelder werden Abhaken-Aufgaben. */
  function normalizeTask(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title ?? raw.text ?? raw.name ?? raw.titel ?? '').trim().slice(0, 200);
    if (!title) return null;
    const today = dateStr();

    let type = TYPES.includes(raw.type) ? raw.type : 'daily';
    let weekdays = Array.isArray(raw.weekdays)
      ? [...new Set(raw.weekdays.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
      : [];
    if (type === 'weekly' && !weekdays.length) type = 'daily';
    const date = isDateStr(raw.date) ? raw.date : today;

    const minRaw = parseNum(raw.minMinutes ?? raw.mindestzeit ?? raw.timeLimit ?? raw.limitMinutes ?? raw.zeitlimit ?? raw.limit);
    const minMinutes = minRaw && minRaw > 0 ? Math.round(minRaw) : null;

    let deadline = String(raw.deadline ?? raw.frist ?? '').trim();
    const dm = deadline.match(/^(\d{1,2}):(\d{2})/);
    deadline = dm && +dm[1] < 24 && +dm[2] < 60 ? `${pad(+dm[1])}:${dm[2]}` : '';

    const target = parseNum(raw.target);
    const goal = raw.goal === 'amount' && target > 0 ? 'amount' : 'check';
    const step = parseNum(raw.step);
    const amount = parseNum(raw.amount);

    const tr = raw.timer && typeof raw.timer === 'object' ? raw.timer : raw;
    const elapsed = parseNum(tr.elapsed ?? tr.elapsedMs) ?? 0;
    const startedAt = parseNum(tr.startedAt ?? tr.startTime);

    const task = {
      id: raw.id ? String(raw.id) : uid(),
      title,
      type,
      weekdays: type === 'weekly' ? weekdays : [],
      date,
      goal,
      target: goal === 'amount' ? round(target) : null,
      unit: goal === 'amount' ? String(raw.unit ?? '').trim().slice(0, 20) : '',
      step: goal === 'amount' ? (step > 0 ? round(step) : 1) : null,
      amount: goal === 'amount' ? Math.max(0, round(amount ?? 0)) : 0,
      minMinutes,
      deadline,
      done: !!(raw.done ?? raw.completed ?? raw.checked ?? raw.erledigt),
      doneDate: isDateStr(raw.doneDate) ? raw.doneDate : null,
      createdAt: parseNum(raw.createdAt) || Date.now(),
      updatedAt: parseNum(raw.updatedAt) || parseNum(raw.createdAt) || Date.now(),
      stateDate: isDateStr(raw.stateDate) ? raw.stateDate : null,   // Tag, zu dem Haken/Menge/Timer gehören
      timer: {
        elapsed: Math.max(0, elapsed),
        startedAt: startedAt ? Math.min(startedAt, Date.now()) : null,
        goalReached: !!tr.goalReached,
        dayStart: Math.max(0, parseNum(tr.dayStart) ?? 0),
      },
    };
    if (task.goal === 'amount') task.done = task.amount >= task.target - 1e-9;
    if (task.done && !task.doneDate) task.doneDate = today;
    if (!task.done) task.doneDate = null;
    if (task.minMinutes && elapsedOf(task) >= task.minMinutes * 60000) task.timer.goalReached = true;
    return task;
  }

  function normalizeTasks(list, stateDate) {
    const seen = new Set();
    let running = false;
    const out = [];
    for (const raw of Array.isArray(list) ? list : []) {
      const t = normalizeTask(raw);
      if (!t) continue;
      if (!t.stateDate) t.stateDate = stateDate || dateStr();
      if (seen.has(t.id)) t.id = uid();
      seen.add(t.id);
      if (t.timer.startedAt) {            // immer nur ein laufender Timer
        if (running) pauseTimer(t); else running = true;
      }
      out.push(t);
    }
    return out;
  }

  function normalizeMissed(m) {
    if (!m || !isDateStr(m.date) || !Array.isArray(m.items)) return { date: null, items: [] };
    const items = m.items.filter((i) => i && i.title && i.taskId).map((i) => ({
      mid: String(i.mid || uid()),
      taskId: String(i.taskId),
      title: String(i.title),
      type: TYPES.includes(i.type) ? i.type : 'daily',
      goal: i.goal === 'amount' ? 'amount' : 'check',
      remaining: parseNum(i.remaining),
      target: parseNum(i.target),
      unit: String(i.unit || ''),
      step: parseNum(i.step) || 1,
      minMinutes: parseNum(i.minMinutes),
      deadline: String(i.deadline || ''),
    }));
    return { date: m.date, items };
  }

  function load() {
    const st = defaultState();
    let s = null;
    try { s = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { s = null; }
    if (Array.isArray(s)) s = { tasks: s };          // sehr alte Form: nur eine Liste
    if (s && typeof s === 'object') {
      st.lastDate = isDateStr(s.lastDate) ? s.lastDate : isDateStr(s.date) ? s.date : dateStr();
      st.tasks = normalizeTasks(s.tasks ?? s.aufgaben, st.lastDate);
      st.notes = normalizeList(s.notes, normalizeNote);
      st.wishes = normalizeList(s.wishes, normalizeWish);
      st.missed = normalizeMissed(s.missed);
      if (s.deleted && typeof s.deleted === 'object') {
        for (const [id, ts] of Object.entries(s.deleted)) if (Number(ts) > 0) st.deleted[id] = Number(ts);
      }
      if (s.ui && typeof s.ui === 'object') {
        st.ui.tab = ['today', 'all', 'notes', 'wishes'].includes(s.ui.tab) ? s.ui.tab : 'today';
        st.ui.missedOpen = s.ui.missedOpen !== false;
        st.ui.boughtOpen = s.ui.boughtOpen === true;
        st.ui.doneOpen = s.ui.doneOpen === true;
        st.ui.groups = { ...st.ui.groups, ...(s.ui.groups || {}) };
      }
    }
    return st;
  }

  /* Jede echte Änderung an einer Aufgabe bekommt automatisch einen neuen
     Zeitstempel (updatedAt). Daran erkennt der Abgleich, welche Version neuer ist.
     Der Reset um Mitternacht zählt nicht als Änderung. */
  const fpCache = new Map();
  function fingerprint(t) {
    const { updatedAt, stateDate, timer, ...rest } = t;
    return JSON.stringify([rest, timer.elapsed, timer.startedAt]);
  }
  // Notizen und Wünsche: alles außer dem Zeitstempel zählt.
  function fingerprintAny(x) {
    if (x.timer) return fingerprint(x);
    const { updatedAt, ...rest } = x;
    return JSON.stringify(rest);
  }
  const allItems = () => COLLECTIONS.flatMap((c) => state[c]);
  function rememberAll() {
    fpCache.clear();
    allItems().forEach((x) => fpCache.set(x.id, fingerprintAny(x)));
  }

  let state = load();
  rememberAll();
  function save() {
    const now = Date.now();
    let changed = false;
    const ids = new Set();
    for (const t of allItems()) {
      ids.add(t.id);
      if (state.deleted[t.id]) delete state.deleted[t.id];
      const fp = fingerprintAny(t);
      if (fpCache.get(t.id) !== fp) {
        t.updatedAt = Math.max(now, (t.updatedAt || 0) + 1);
        fpCache.set(t.id, fp);
        changed = true;
      }
    }
    for (const id of [...fpCache.keys()]) {
      if (!ids.has(id)) { fpCache.delete(id); state.deleted[id] = now; changed = true; }
    }
    state.version = DATA_VERSION;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* Speicher voll */ }
    if (changed) scheduleSync();
  }
  save();

  const getTask = (id) => state.tasks.find((t) => t.id === id);

  /* ---------- Zustand einer Aufgabe ---------- */
  function isDone(t) { return t.goal === 'amount' ? t.amount >= t.target - 1e-9 : t.done; }

  function isDueOn(t, day) {
    if (t.type === 'daily') return true;
    if (t.type === 'weekly') return t.weekdays.includes(weekdayOf(day));
    return t.date === day;
  }

  function isVisibleToday(t, today) {
    if (t.type === 'once') {
      if (isDone(t)) return !t.doneDate || t.doneDate === today;  // verschwindet am Folgetag
      return t.date <= today;                                      // auch überfällige
    }
    return isDueOn(t, today);
  }

  /* ---------- Timer (nur Zeitstempel, nie hochzählen) ---------- */
  function elapsedOf(t, now = Date.now()) {
    return t.timer.elapsed + (t.timer.startedAt ? Math.max(0, now - t.timer.startedAt) : 0);
  }
  function pauseTimer(t) {
    if (!t.timer.startedAt) return;
    t.timer.elapsed = elapsedOf(t);
    t.timer.startedAt = null;
  }
  function startTimer(t) {
    state.tasks.forEach((o) => { if (o !== t) pauseTimer(o); });
    if (!t.timer.startedAt) t.timer.startedAt = Date.now();
  }
  function resetTimer(t) { t.timer = newTimer(); }

  function setDone(t, done) {
    const today = dateStr();
    if (done) { pauseTimer(t); t.done = true; t.doneDate = today; }
    else { t.done = false; t.doneDate = null; }
  }

  function setAmount(t, value) {
    const wasDone = isDone(t);
    t.amount = Math.max(0, round(value));
    const nowDone = isDone(t);
    if (nowDone && !wasDone) setDone(t, true);
    if (!nowDone && wasDone) setDone(t, false);
    t.done = nowDone;
  }

  /* =====================================================================
     Reset um Mitternacht und "Gestern verpasst"
     ===================================================================== */
  function checkDayChange() {
    const today = dateStr();
    if (state.lastDate === today) return false;

    const prev = state.lastDate;
    const yesterday = addDays(today, -1);
    const items = [];

    if (prev < today) {
      // Gehört der gespeicherte Stand zu gestern, zählt er. Sonst wurde die
      // Aufgabe gestern nicht angefasst und blieb offen.
      for (const t of state.tasks) {
        const stateIsYesterday = t.stateDate === yesterday;
        const createdDay = dateStr(new Date(t.createdAt));
        let open = false, remaining = null;
        if (t.type === 'once') {
          if (t.date !== yesterday) continue;
          open = !isDone(t);
          if (t.goal === 'amount') remaining = round(t.target - t.amount);
        } else {
          if (!isDueOn(t, yesterday) || createdDay > yesterday) continue;
          open = stateIsYesterday ? !isDone(t) : true;
          if (t.goal === 'amount') remaining = stateIsYesterday ? round(t.target - t.amount) : t.target;
        }
        if (!open) continue;
        items.push({
          mid: uid(), taskId: t.id, title: t.title, type: t.type, goal: t.goal,
          remaining, target: t.target, unit: t.unit, step: t.step,
          minMinutes: t.minMinutes, deadline: t.deadline,
        });
      }
    }
    state.missed = { date: today, items };

    const midnight = parseDate(today).getTime();
    for (const t of state.tasks) {
      if (t.type === 'once') {
        // Einmalige Aufgaben behalten Stand und Zeit. Für die Tageszeit merken
        // wir uns, wie viel bis Mitternacht schon gemessen war.
        if (!isDone(t)) {
          t.timer.dayStart = t.timer.elapsed + (t.timer.startedAt ? Math.max(0, midnight - t.timer.startedAt) : 0);
        }
      }
    }
    resetStale(today);
    purgeOld(today);

    state.lastDate = today;
    save();
    scheduleSync();
    return true;
  }

  /* Täglich und wöchentlich: Haken, Menge, Timer und gemessene Zeit gehören immer
     zu einem Tag (stateDate). Ist das nicht heute, wird zurückgesetzt. Das gilt auch
     für Daten, die gerade vom anderen Gerät kamen. Kein neuer Zeitstempel. */
  function resetStale(today = dateStr()) {
    for (const t of state.tasks) {
      if (t.type === 'once' || t.stateDate === today) continue;
      const remember = fpCache.get(t.id) === fingerprint(t);
      t.done = false;
      t.doneDate = null;
      if (t.goal === 'amount') t.amount = 0;
      resetTimer(t);
      t.stateDate = today;
      if (remember) fpCache.set(t.id, fingerprint(t));
    }
  }

  // Erledigte einmalige Aufgaben nach 7 Tagen löschen.
  function purgeOld(today = dateStr()) {
    state.tasks = state.tasks.filter((t) => !(t.type === 'once' && isDone(t) && t.doneDate && daysBetween(t.doneDate, today) >= 7));
  }

  function visibleMissed() {
    if (state.missed.date !== dateStr()) return [];
    return state.missed.items.filter((i) => {
      const t = getTask(i.taskId);
      if (!t) return false;
      if (i.type === 'once' && isDone(t)) return false;
      return true;
    });
  }

  /* =====================================================================
     Sortierung "Heute"
     ===================================================================== */
  function todayTasks() {
    const today = dateStr();
    return state.tasks
      .filter((t) => isVisibleToday(t, today))
      .map((t) => {
        const overdue = t.type === 'once' && t.date < today;
        return {
          t,
          done: isDone(t) ? 1 : 0,
          group: overdue ? 0 : t.deadline ? 1 : 2,      // überfällig, mit Frist, übrige
          sub: overdue ? t.date : t.deadline || '',
        };
      })
      .sort((a, b) => a.done - b.done || a.group - b.group || (a.sub < b.sub ? -1 : a.sub > b.sub ? 1 : 0) || a.t.createdAt - b.t.createdAt)
      .map((k) => k.t);
  }

  function todayTotals(now = Date.now()) {
    let total = 0, bonus = 0;
    for (const t of state.tasks) {
      const el = elapsedOf(t, now);
      const start = t.type === 'once' ? Math.min(t.timer.dayStart || 0, el) : 0;
      total += el - start;
      if (t.minMinutes) bonus += Math.max(0, el - Math.max(t.minMinutes * 60000, start));
    }
    return { total, bonus };
  }

  /* =====================================================================
     Darstellung
     ===================================================================== */
  function deadlineInfo(t, now = Date.now()) {
    const [h, m] = t.deadline.split(':').map(Number);
    const d = new Date(now); d.setHours(h, m, 0, 0);
    const ms = d.getTime() - now;
    if (ms <= 0) return { cls: 'due-over', text: `bis ${t.deadline} · Überfällig` };
    const mins = Math.ceil(ms / 60000);
    const rest = mins < 60 ? `${mins} Min` : `${Math.floor(mins / 60)}:${pad(mins % 60)} Std`;
    return { cls: ms <= 3600000 ? 'due-soon' : '', text: `bis ${t.deadline} · noch ${rest}` };
  }

  function timerText(t, el) {
    if (!t.minMinutes) return fmtClock(el);
    const min = t.minMinutes * 60000;
    if (el < min) return `${fmtClock(el)} <span class="muted">von ${fmtClock(min)}</span>`;
    return `${fmtClock(min)} ✓ <span class="bonus">+${fmtClock(el - min)} Bonus</span>`;
  }

  function qtyHTML(t) {
    const unit = t.unit ? ` ${esc(t.unit)}` : '';
    const bonus = t.amount > t.target ? `<span class="q-bonus">+${fmtNum(t.amount - t.target)} Bonus</span>` : '';
    return `<span>${fmtNum(t.amount)}/${fmtNum(t.target)}${unit}</span>${bonus}`;
  }

  // Knöpfe hinter der Karte: oben grau (Stift oder Stecknadel), unten rot (Mülleimer).
  const actionsHTML = (top = { act: 'edit', icon: ICON.pencil, label: 'Bearbeiten' }) => `<div class="row-actions">
      <button type="button" class="act act-edit" data-act="${top.act}" aria-label="${top.label}">${top.icon}</button>
      <button type="button" class="act act-del" data-act="delete" aria-label="Löschen">${ICON.trash}</button>
    </div>`;

  const typeIco = (type) => `<span class="type-ico" title="${TYPE_LABEL[type]}" aria-label="${TYPE_LABEL[type]}">${ICON[type]}</span>`;

  function todayCardHTML(t) {
    const today = dateStr();
    const done = isDone(t);
    const el = elapsedOf(t);
    const running = !!t.timer.startedAt;
    const minMs = t.minMinutes ? t.minMinutes * 60000 : 0;
    const reached = minMs > 0 && el >= minMs;
    const isAmount = t.goal === 'amount';

    const cls = ['card', 'swipe-card', 't-row'];
    if (done) cls.push('is-done');
    if (reached && !done) cls.push('is-reached');

    const lead = isAmount
      ? `<button type="button" class="qty" data-act="qty" aria-label="Menge eintragen">${qtyHTML(t)}</button>`
      : `<button type="button" class="check" data-act="toggle" role="checkbox" aria-checked="${done}" aria-label="Erledigt"><span class="box">${ICON.check}</span></button>`;
    const stepper = isAmount && !done
      ? `<div class="stepper"><button type="button" class="step" data-act="minus" aria-label="Weniger">${ICON.minus}</button><button type="button" class="step" data-act="plus" aria-label="Mehr">${ICON.plus}</button></div>`
      : '';
    const bar = isAmount && !done ? `<div class="qty-bar"><div style="width:${Math.min(100, (t.amount / t.target) * 100)}%"></div></div>` : '';

    // Kleine Zeile unter dem Titel: Zeit nur, wenn sie läuft oder schon gezählt hat.
    const sub = [];
    if (done) {
      if (el > 0) sub.push(`<span class="done-time">Erledigt in ${fmtDone(el)}</span>`);
    } else {
      if (el > 0 || running) {
        sub.push(`<span class="t-display">${timerText(t, el)}</span>`);
        if (minMs) sub.push(`<span class="t-bar"><span style="width:${Math.min(100, (el / minMs) * 100)}%"></span></span>`);
        sub.push(`<button type="button" class="tbtn reset" data-act="reset" aria-label="Timer zurücksetzen"${el > 0 ? '' : ' hidden'}>${ICON.reset}</button>`);
      } else if (minMs) {
        sub.push(`<span>mind. ${t.minMinutes} Min</span>`);
      }
      if (t.type === 'once' && t.date < today) {
        const n = daysBetween(t.date, today);
        sub.push(`<span class="due due-over">Überfällig seit ${n} ${n === 1 ? 'Tag' : 'Tagen'}</span>`);
      } else if (t.deadline) {
        const d = deadlineInfo(t);
        sub.push(`<span class="due ${d.cls}" data-deadline>${d.text}</span>`);
      }
    }

    // Timer-Knopf rechts: bei Abhak-Aufgaben immer, bei Mengen nur mit Mindestzeit oder gezählter Zeit.
    const showPlay = !done && (!isAmount || minMs > 0 || el > 0);
    const play = showPlay
      ? `<button type="button" class="tbtn play${running ? ' is-running' : ''}" data-act="${running ? 'pause' : 'play'}" aria-label="${running ? 'Timer pausieren' : 'Timer starten'}"><span class="tb-in">${running ? ICON.pause : ICON.play}</span></button>`
      : '';

    return `<div class="row" data-id="${esc(t.id)}">${actionsHTML()}
      <article class="${cls.join(' ')}">
        <div class="card-main">${lead}<div class="title"><span class="title-text">${esc(t.title)}</span>${sub.length ? `<div class="t-sub">${sub.join('')}</div>` : ''}</div>${play}${stepper}</div>
        ${bar}
      </article></div>`;
  }

  function allCardHTML(t) {
    const today = dateStr();
    const parts = [];
    if (t.type === 'weekly') parts.push(fmtDays(t.weekdays));
    if (t.type === 'once') {
      let s = fmtShortDate(t.date);
      if (isDone(t)) s += ' · erledigt';
      else if (t.date < today) s += ' · <span class="over">überfällig</span>';
      parts.push(s);
    }
    if (t.goal === 'amount') parts.push(`Ziel ${fmtNum(t.target)}${t.unit ? ' ' + esc(t.unit) : ''}`);
    if (t.minMinutes) parts.push(`mind. ${t.minMinutes} Min`);
    if (t.deadline) parts.push(`bis ${t.deadline}`);
    const doneCls = t.type === 'once' && isDone(t) ? ' is-done' : '';
    return `<div class="row" data-id="${esc(t.id)}">${actionsHTML()}
      <article class="card swipe-card all-card${doneCls}">
        <div class="title">${typeIco(t.type)}<span class="title-text">${esc(t.title)}</span></div>
        ${parts.length ? `<div class="all-meta">${parts.join(' · ')}</div>` : ''}
      </article></div>`;
  }

  function renderHeader() {
    $('#date').textContent = fmtLongDate(new Date());
    const list = todayTasks();
    const done = list.filter(isDone).length;
    $('#progressText').textContent = list.length ? `${done} von ${list.length} erledigt` : 'Heute ist nichts fällig';
    $('#progressFill').style.width = list.length ? `${(done / list.length) * 100}%` : '0%';
    renderTime();
    $$('.tab').forEach((b) => {
      const on = b.dataset.tab === state.ui.tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    // Zähler in der Seitenleiste (nur am PC sichtbar)
    const cnt = (n) => (n ? String(n) : '');
    $('#cntToday').textContent = cnt(list.length - done);
    $('#cntAll').textContent = cnt(state.tasks.length);
    $('#cntNotes').textContent = cnt(state.notes.length);
    $('#cntWishes').textContent = cnt(state.wishes.filter((w) => !w.bought).length);
    $('#sideAddLabel').textContent = { notes: 'Neue Notiz', wishes: 'Neuer Wunsch' }[state.ui.tab] || 'Neue Aufgabe';
  }

  function renderTime() {
    const { total, bonus } = todayTotals();
    let s = `Heute ${fmtDur(total)}`;
    if (bonus >= 60000) s += `, davon Bonus ${fmtDur(bonus)}`;
    $('#timeText').textContent = s;
  }

  function renderMissed() {
    const box = $('#missed');
    const items = visibleMissed();
    if (!items.length) { box.innerHTML = ''; return; }
    const open = state.ui.missedOpen;
    box.innerHTML = `<section class="missed-box">
      <button type="button" class="missed-head" data-act="missed-toggle" aria-expanded="${open}">
        <span>Gestern verpasst (${items.length})</span>${ICON.chevron}
      </button>
      <div class="missed-list"${open ? '' : ' hidden'}>
        ${items.map((i) => `<div class="missed-item" data-mid="${esc(i.mid)}">
          <div class="missed-title">${typeIco(i.type)}${esc(i.title)}${i.goal === 'amount' && i.remaining != null ? ` <span class="muted">· noch ${fmtNum(i.remaining)}${i.unit ? ' ' + esc(i.unit) : ''}</span>` : ''}</div>
          <div class="missed-btns">
            <button type="button" class="mbtn primary" data-act="repeat">Wiederholen</button>
            <button type="button" class="mbtn" data-act="ignore">Ignorieren</button>
          </div></div>`).join('')}
      </div></section>`;
  }

  function renderToday() {
    const listEl = $('#todayList');
    const doneEl = $('#todayDone');
    const view = $('#viewToday');
    const animate = view.offsetParent !== null && !reducedMotion();
    const before = new Map();
    if (animate) $$('.row', view).forEach((r) => { if (r.offsetParent) before.set(r.dataset.id, r.getBoundingClientRect().top); });

    const tasks = todayTasks();
    const open = tasks.filter((t) => !isDone(t));
    const done = tasks.filter(isDone);
    listEl.innerHTML = open.map(todayCardHTML).join('');
    const isOpen = state.ui.doneOpen;
    doneEl.innerHTML = done.length ? `<section class="done-group">
        <button type="button" class="done-head" data-act="done-toggle" aria-expanded="${isOpen}">
          <span>Erledigt · ${done.length}</span>${ICON.chevron}
        </button>
        <div class="box-list"${isOpen ? '' : ' hidden'}>${done.map(todayCardHTML).join('')}</div>
      </section>` : '';
    $('#allDone').hidden = !(open.length === 0 && done.length > 0);
    $('#empty').hidden = tasks.length > 0;

    // FLIP: Karten gleiten in ca. 200 ms an ihren neuen Platz
    if (animate && before.size) {
      $$('.row', view).forEach((r) => {
        const b = before.get(r.dataset.id);
        if (b === undefined || !r.offsetParent) return;
        const dy = b - r.getBoundingClientRect().top;
        if (Math.abs(dy) > 1 && r.animate) {
          r.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: 200, easing: 'ease-out' });
        }
      });
    }
  }

  function renderAll() {
    const view = $('#viewAll');
    const groups = TYPES.map((type) => {
      let list = state.tasks.filter((t) => t.type === type);
      if (type === 'once') {
        list.sort((a, b) => (isDone(a) ? 1 : 0) - (isDone(b) ? 1 : 0) || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || a.createdAt - b.createdAt);
      } else {
        list.sort((a, b) => (a.deadline && b.deadline ? (a.deadline < b.deadline ? -1 : 1) : a.deadline ? -1 : b.deadline ? 1 : 0) || a.createdAt - b.createdAt);
      }
      const open = state.ui.groups[type] !== false;
      const empty = { daily: 'Keine täglichen Aufgaben.', weekly: 'Keine wöchentlichen Aufgaben.', once: 'Keine einmaligen Aufgaben.' }[type];
      return `<section class="group">
        <button type="button" class="group-head" data-act="group-toggle" data-g="${type}" aria-expanded="${open}">
          ${typeIco(type)}<span>${TYPE_LABEL[type]}</span><span class="count">${list.length}</span>${ICON.chevron}
        </button>
        ${list.length
          ? `<div class="box-list"${open ? '' : ' hidden'}>${list.map(allCardHTML).join('')}</div>`
          : `<p class="group-empty"${open ? '' : ' hidden'}>${empty}</p>`}
        </section>`;
    });
    view.innerHTML = groups.join('');
  }

  /* =====================================================================
     Notizen: Liste
     ===================================================================== */
  const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'()]+[^\s<>"'().,;:!?]/gi;

  // Text sicher als HTML ausgeben, Links antippbar machen.
  function linkify(text) {
    let out = '';
    let last = 0;
    for (const m of String(text).matchAll(URL_RE)) {
      out += esc(text.slice(last, m.index));
      const href = normalizeUrl(m[0]);
      out += href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(m[0])}</a>` : esc(m[0]);
      last = m.index + m[0].length;
    }
    return out + esc(text.slice(last));
  }
  const linksIn = (text) => [...new Set([...String(text).matchAll(URL_RE)].map((m) => normalizeUrl(m[0])).filter(Boolean))];

  function fmtStamp(ts) {
    const d = new Date(ts);
    const day = dateStr(d);
    const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const diff = daysBetween(day, dateStr());
    if (diff === 0) return `Heute, ${time}`;
    if (diff === 1) return `Gestern, ${time}`;
    const opts = { day: 'numeric', month: 'short' };
    if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
    return new Intl.DateTimeFormat('de-DE', opts).format(d);
  }

  function noteParts(n) {
    const lines = n.text.split('\n');
    if (n.title.trim()) return { head: n.title.trim(), body: n.text.trim() };
    const first = lines.findIndex((l) => l.trim());
    return { head: (lines[first] || '').trim(), body: lines.slice(first + 1).join('\n').trim() };
  }

  function noteCardHTML(n) {
    const { head, body } = noteParts(n);
    const pinTop = n.pinned
      ? { act: 'pin', icon: ICON.pin, label: 'Lösen' }
      : { act: 'pin', icon: ICON.pin, label: 'Anheften' };
    return `<div class="row" data-id="${esc(n.id)}" data-kind="note">${actionsHTML(pinTop)}
      <article class="card swipe-card note-card${n.pinned ? ' is-pinned' : ''}${noteOpen && n.id === editingNoteId ? ' is-active' : ''}" data-act="open-note">
        <div class="note-head">${n.pinned ? `<span class="note-pin" aria-label="Angeheftet">${ICON.pin}</span>` : ''}<span class="note-head-text">${linkify(head)}</span></div>
        ${body ? `<div class="note-preview">${linkify(body)}</div>` : ''}
        <div class="note-date">${fmtStamp(n.editedAt)}</div>
      </article></div>`;
  }

  function renderNotes() {
    const q = $('#noteSearch').value.trim().toLowerCase();
    const all = state.notes.slice().sort((a, b) => (b.pinned - a.pinned) || (b.editedAt - a.editedAt));
    const list = q ? all.filter((n) => (n.title + '\n' + n.text).toLowerCase().includes(q)) : all;
    $('#noteSearch').hidden = !state.notes.length;
    $('#noteEmpty').hidden = state.notes.length > 0;
    $('#noteList').innerHTML = list.length
      ? list.map(noteCardHTML).join('')
      : (state.notes.length ? '<p class="group-empty">Keine Treffer.</p>' : '');
  }

  /* =====================================================================
     Wunschliste: Liste
     ===================================================================== */
  const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

  function wishCardHTML(w) {
    const host = w.url ? hostOf(w.url) : '';
    return `<div class="row" data-id="${esc(w.id)}" data-kind="wish">${actionsHTML()}
      <article class="card swipe-card wish-card${w.bought ? ' is-done' : ''}">
        <div class="card-main">
          <button type="button" class="check" data-act="wish-toggle" role="checkbox" aria-checked="${w.bought}" aria-label="Gekauft"><span class="box">${ICON.check}</span></button>
          <div class="title"><span class="title-text">${esc(w.name)}</span>${w.important ? `<span class="wish-star" title="Wichtig" aria-label="Wichtig">${ICON.star}</span>` : ''}</div>
          ${w.price !== null ? `<span class="wish-price">${eur.format(w.price)}</span>` : ''}
        </div>
        ${host || w.note ? `<div class="wish-meta">
          ${host ? `<a class="wish-link" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer" aria-label="Link öffnen: ${esc(host)}">${ICON.link}<span>${esc(host)}</span></a>` : ''}
          ${w.note ? `<span class="wish-note">${esc(w.note)}</span>` : ''}
        </div>` : ''}
      </article></div>`;
  }

  function renderWishes() {
    const open = state.wishes.filter((w) => !w.bought)
      .sort((a, b) => (b.important - a.important) || (b.createdAt - a.createdAt));
    const bought = state.wishes.filter((w) => w.bought).sort((a, b) => (b.boughtAt || 0) - (a.boughtAt || 0));
    const priced = open.filter((w) => w.price !== null);
    const sum = priced.reduce((s, w) => s + w.price, 0);
    $('#wishSum').textContent = open.length
      ? `${open.length} ${open.length === 1 ? 'Wunsch' : 'Wünsche'}${priced.length ? ` · ${eur.format(sum)}` : ''}`
      : (bought.length ? 'Alle Wünsche erfüllt.' : '');
    $('#wishSum').hidden = !state.wishes.length;
    $('#wishEmpty').hidden = state.wishes.length > 0;
    $('#wishList').innerHTML = open.map(wishCardHTML).join('');
    const isOpen = state.ui.boughtOpen;
    $('#wishBought').innerHTML = bought.length ? `<section class="group">
        <button type="button" class="group-head" data-act="bought-toggle" aria-expanded="${isOpen}">
          <span>Gekauft</span><span class="count">${bought.length}</span>${ICON.chevron}
        </button>
        <div class="box-list wish-grid"${isOpen ? '' : ' hidden'}>${bought.map(wishCardHTML).join('')}</div>
      </section>` : '';
  }

  /* =====================================================================
     Rechte Spalte am PC: Schnellnotiz, Notizen, Wünsche
     ===================================================================== */
  const wideMQ = window.matchMedia('(min-width: 1000px)');
  const railMQ = window.matchMedia('(min-width: 1240px)');
  const railVisible = () => railMQ.matches && (state.ui.tab === 'today' || state.ui.tab === 'all');

  function renderRail() {
    document.body.classList.toggle('rail-on', railVisible());
    if (!railVisible()) return;
    const notes = state.notes.slice().sort((a, b) => (b.pinned - a.pinned) || (b.editedAt - a.editedAt)).slice(0, 5);
    $('#railNotes').innerHTML = notes.length
      ? notes.map((n) => `<button type="button" class="rail-item" data-act="rail-note" data-id="${esc(n.id)}">${n.pinned ? ICON.pin : ''}<span class="ri-text">${esc(noteParts(n).head || 'Notiz')}</span><span class="ri-side">${fmtStamp(n.editedAt).replace(/^Heute, /, '')}</span></button>`).join('')
      : '<p class="rail-empty">Noch keine Notizen.</p>';
    const open = state.wishes.filter((w) => !w.bought).sort((a, b) => (b.important - a.important) || (b.createdAt - a.createdAt));
    const sum = open.reduce((s, w) => s + (w.price || 0), 0);
    $('#railWishSum').textContent = sum > 0 ? eur.format(sum) : 'alle ›';
    $('#railWishes').innerHTML = open.length
      ? open.slice(0, 5).map((w) => `<button type="button" class="rail-item" data-act="tab" data-tab="wishes"><span class="ri-text">${esc(w.name)}</span>${w.important ? `<span class="wish-star" aria-label="Wichtig">${ICON.star}</span>` : ''}<span class="ri-side">${w.price !== null ? eur.format(w.price) : ''}</span></button>`).join('')
        + (open.length > 5 ? `<p class="rail-empty">und ${open.length - 5} weitere</p>` : '')
      : '<p class="rail-empty">Keine offenen Wünsche.</p>';
  }

  function render() {
    openRowEl = null;
    renderHeader();
    const tab = state.ui.tab;
    $('#viewToday').hidden = tab !== 'today';
    $('#viewAll').hidden = tab !== 'all';
    $('#viewNotes').hidden = tab !== 'notes';
    $('#viewWishes').hidden = tab !== 'wishes';
    $('#progress').hidden = !(tab === 'today' || tab === 'all');
    $('#fab').setAttribute('aria-label', { notes: 'Notiz anlegen', wishes: 'Wunsch hinzufügen' }[tab] || 'Aufgabe hinzufügen');
    if (tab === 'today') { renderMissed(); renderToday(); }
    else if (tab === 'all') renderAll();
    else if (tab === 'notes') renderNotes();
    else renderWishes();
    renderRail();
  }

  /* ---------- Tick: nur Anzeigen aktualisieren, nichts hochzählen ---------- */
  function tick() {
    if (checkDayChange()) { safeRender(); return; }
    if (pendingRender) { safeRender(); if (!pendingRender) return; }
    checkGoals();
    renderTime();
    if (state.ui.tab !== 'today') return;
    const now = Date.now();
    $$('#todayList .row').forEach((row) => {
      const t = getTask(row.dataset.id);
      if (!t) return;
      const card = row.querySelector('.card');
      const done = isDone(t);
      const el = elapsedOf(t, now);
      const minMs = t.minMinutes ? t.minMinutes * 60000 : 0;
      card.classList.toggle('is-reached', minMs > 0 && el >= minMs && !done);
      const disp = row.querySelector('.t-display');
      if (disp) disp.innerHTML = timerText(t, el);
      const bar = row.querySelector('.t-bar > span');
      if (bar) bar.style.width = `${Math.min(100, (el / minMs) * 100)}%`;
      const rb = row.querySelector('.tbtn.reset');
      if (rb) rb.hidden = el <= 0;
      const due = row.querySelector('[data-deadline]');
      if (due) {
        const d = deadlineInfo(t, now);
        due.textContent = d.text;
        due.className = `due ${d.cls}`;
      }
    });
  }

  /* ---------- Ton und Vibration bei erreichter Mindestzeit ---------- */
  let audioCtx = null;
  function unlockAudio() {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { /* kein Ton möglich */ }
  }
  function beep() {
    if (!audioCtx) return;
    const t0 = audioCtx.currentTime;
    [[880, 0], [1320, 0.2]].forEach(([freq, off]) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0 + off);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.18);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0 + off);
      o.stop(t0 + off + 0.2);
    });
  }
  function alertGoal() {
    beep();
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
  function checkGoals() {
    const now = Date.now();
    let changed = false;
    for (const t of state.tasks) {
      if (!t.minMinutes || t.timer.goalReached) continue;
      const el = elapsedOf(t, now);
      const min = t.minMinutes * 60000;
      if (el >= min) {
        t.timer.goalReached = true;
        changed = true;
        // Nur melden, wenn es gerade eben passiert ist und die App sichtbar ist.
        if (t.timer.startedAt && el - min < 15000 && !document.hidden) alertGoal();
      }
    }
    if (changed) save();
  }

  /* =====================================================================
     Formular: Hinzufügen und Bearbeiten
     ===================================================================== */
  const form = { editingId: null, type: 'daily', goal: 'check', days: new Set(), timeOpen: false };

  function setSeg(id, value) {
    $$(`#${id} button`).forEach((b) => {
      const on = b.dataset.v === value;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
      b.setAttribute('role', 'radio');
    });
  }
  function syncForm() {
    setSeg('fType', form.type);
    setSeg('fGoal', form.goal);
    $('#fDaysWrap').hidden = form.type !== 'weekly';
    $('#fDateWrap').hidden = form.type !== 'once';
    $$('#fDaysWrap .day').forEach((b) => {
      const on = form.days.has(+b.dataset.d);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    $('#fAmountWrap').hidden = form.goal !== 'amount';
    $('#fTimeWrap').hidden = !form.timeOpen;
    $('#fTimeToggle').setAttribute('aria-expanded', String(form.timeOpen));
    const extra = [];
    const min = parseNum($('#fMin').value);
    if (min > 0) extra.push(`${Math.round(min)} Min`);
    if ($('#fDeadline').value) extra.push(`bis ${$('#fDeadline').value}`);
    $('#fTimeLabel').textContent = 'Zeit und Frist' + (extra.length && !form.timeOpen ? ` · ${extra.join(' · ')}` : '');
  }

  function openForm(task, prefillTitle = '') {
    closeOpenRow(false);
    form.editingId = task ? task.id : null;
    form.type = task ? task.type : 'daily';
    form.goal = task ? task.goal : 'check';
    form.days = new Set(task && task.type === 'weekly' ? task.weekdays : []);
    $('#formTitle').textContent = task ? 'Aufgabe bearbeiten' : 'Neue Aufgabe';
    $('#fSubmit').textContent = task ? 'Speichern' : 'Hinzufügen';
    $('#fTitle').value = task ? task.title : prefillTitle;
    $('#fDate').value = task && task.type === 'once' ? task.date : dateStr();
    $('#fTarget').value = task && task.goal === 'amount' ? fmtNum(task.target) : '';
    $('#fUnit').value = task && task.goal === 'amount' ? task.unit : '';
    $('#fStep').value = task && task.goal === 'amount' ? fmtNum(task.step) : '';
    $('#fMin').value = task && task.minMinutes ? task.minMinutes : '';
    $('#fDeadline').value = task ? task.deadline : '';
    form.timeOpen = false;                  // standardmäßig eingeklappt
    $('#fError').hidden = true;
    syncForm();
    $('#sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    if (!task) $('#fTitle').focus();
  }
  function closeForm() {
    $('#sheet').hidden = true;
    document.body.style.overflow = '';
    $('#fTitle').blur();
  }
  function formError(msg) {
    const e = $('#fError');
    e.textContent = msg;
    e.hidden = false;
  }

  function submitForm() {
    const title = $('#fTitle').value.trim();
    if (!title) return formError('Bitte gib einen Titel ein.');
    if (form.type === 'weekly' && !form.days.size) return formError('Wähle mindestens einen Wochentag.');
    let target = null, step = null, unit = '';
    if (form.goal === 'amount') {
      target = parseNum($('#fTarget').value);
      if (!(target > 0)) return formError('Bitte gib eine Zielmenge größer als 0 ein.');
      const s = $('#fStep').value.trim();
      step = s ? parseNum(s) : 1;
      if (!(step > 0)) return formError('Die Schrittgröße muss größer als 0 sein.');
      unit = $('#fUnit').value.trim().slice(0, 20);
    }
    const minRaw = $('#fMin').value.trim();
    const min = minRaw ? parseNum(minRaw) : null;
    if (minRaw && !(min > 0)) return formError('Die Mindestzeit muss größer als 0 sein.');
    const minMinutes = min ? Math.round(min) : null;
    const deadline = $('#fDeadline').value || '';
    const date = isDateStr($('#fDate').value) ? $('#fDate').value : dateStr();
    const today = dateStr();

    if (form.editingId) {
      const t = getTask(form.editingId);
      if (!t) { closeForm(); return; }
      const wasDone = isDone(t);
      t.title = title.slice(0, 200);
      t.type = form.type;
      t.weekdays = form.type === 'weekly' ? [...form.days] : [];
      if (form.type === 'once') t.date = date;
      if (form.goal === 'amount') {
        if (t.goal !== 'amount') t.amount = wasDone ? target : 0;
        t.goal = 'amount'; t.target = round(target); t.step = round(step); t.unit = unit;
        t.done = isDone(t);
        t.doneDate = t.done ? (t.doneDate || today) : null;
      } else {
        if (t.goal === 'amount') { t.done = wasDone; }
        t.goal = 'check'; t.target = null; t.step = null; t.unit = ''; t.amount = 0;
      }
      // Wird eine früher erledigte einmalige Aufgabe zu einer wiederkehrenden, gilt sie heute als offen.
      if (t.type !== 'once' && t.doneDate && t.doneDate !== today) {
        t.done = false; t.doneDate = null;
        if (t.goal === 'amount') t.amount = 0;
      }
      if (isDone(t) && !t.doneDate) t.doneDate = today;
      t.minMinutes = minMinutes;
      t.deadline = deadline;
      t.timer.goalReached = !!minMinutes && elapsedOf(t) >= minMinutes * 60000;
      // Ist die Aufgabe heute nicht mehr fällig, läuft ihr Timer nicht unsichtbar weiter.
      if (!isVisibleToday(t, today)) pauseTimer(t);
    } else {
      state.tasks.push(normalizeTask({
        id: uid(), title, type: form.type, weekdays: [...form.days], date,
        goal: form.goal, target, unit, step, amount: 0,
        minMinutes, deadline, createdAt: Date.now(), stateDate: today,
      }));
    }
    save();
    closeForm();
    render();
  }

  $('#taskForm').addEventListener('submit', (e) => { e.preventDefault(); submitForm(); });
  $('#fCancel').addEventListener('click', closeForm);
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeForm(); });
  $('#fType').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    form.type = b.dataset.v;
    if (form.type === 'once' && !isDateStr($('#fDate').value)) $('#fDate').value = dateStr();
    $('#fError').hidden = true;
    syncForm();
  });
  $('#fGoal').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    form.goal = b.dataset.v;
    $('#fError').hidden = true;
    syncForm();
  });
  $('#fDaysWrap').addEventListener('click', (e) => {
    const b = e.target.closest('.day'); if (!b) return;
    const d = +b.dataset.d;
    if (form.days.has(d)) form.days.delete(d); else form.days.add(d);
    $('#fError').hidden = true;
    syncForm();
  });
  $('#fTimeToggle').addEventListener('click', () => { form.timeOpen = !form.timeOpen; syncForm(); });
  $('#fDeadlineClear').addEventListener('click', () => { $('#fDeadline').value = ''; syncForm(); });

  /* ---------- Dialog (Bestätigung, Menge, Hinweise) ---------- */
  let dialogResolve = null;
  function showDialog({ title, text = '', input = null, buttons }) {
    return new Promise((resolve) => {
      dialogResolve = resolve;
      $('#dlgTitle').textContent = title;
      $('#dlgText').textContent = text;
      $('#dlgText').hidden = !text;
      const inp = $('#dlgInput');
      inp.hidden = !input;
      inp.value = input ? input.value || '' : '';
      inp.placeholder = input ? input.placeholder || '' : '';
      $('#dlgBtns').innerHTML = buttons.map((b, i) => `<button type="button" class="btn ${b.style || 'ghost'}" data-i="${i}">${esc(b.label)}</button>`).join('');
      $$('#dlgBtns button').forEach((el) => el.addEventListener('click', () => finishDialog(buttons[+el.dataset.i].value)));
      $('#dialog').hidden = false;
      if (input) { inp.focus(); inp.select(); }
      dialogEnterValue = buttons.find((b) => b.enter)?.value;
    });
  }
  let dialogEnterValue;
  function finishDialog(value) {
    const inputValue = $('#dlgInput').value;
    $('#dialog').hidden = true;
    $('#dlgInput').blur();
    const r = dialogResolve; dialogResolve = null;
    if (r) r({ value, input: inputValue });
  }
  $('#dialog').addEventListener('click', (e) => { if (e.target.id === 'dialog') finishDialog(null); });
  $('#dlgInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && dialogEnterValue !== undefined) { e.preventDefault(); finishDialog(dialogEnterValue); }
  });

  /* =====================================================================
     Notiz-Editor: speichert beim Tippen, leere Notizen verschwinden
     ===================================================================== */
  const anyOverlay = () => ['#sheet', '#dialog', '#noteSheet', '#wishSheet'].some((s) => !$(s).hidden);
  let noteSaveT = null;

  const notePanel = $('.note-panel');
  // Am PC im Reiter Notizen steht der Editor neben der Liste, sonst als Fenster.
  const noteDocked = () => wideMQ.matches && state.ui.tab === 'notes';

  function placeNotePanel() {
    const docked = noteDocked();
    if (docked && notePanel.parentElement !== $('#noteDock')) $('#noteDock').appendChild(notePanel);
    if (!docked && notePanel.parentElement !== $('#noteSheet')) $('#noteSheet').appendChild(notePanel);
    notePanel.hidden = !noteOpen;
    $('#noteDockEmpty').hidden = noteOpen;
    $('#noteSheet').hidden = docked || !noteOpen;
    document.body.style.overflow = !docked && noteOpen ? 'hidden' : '';
    notePanel.setAttribute('aria-modal', String(!docked));
  }

  function openNote(note) {
    if (noteOpen) finishNote();             // vorherige Notiz speichern
    closeOpenRow(false);
    noteOpen = true;
    editingNoteId = note ? note.id : null;
    $('#nTitle').value = note ? note.title : '';
    $('#nText').value = note ? note.text : '';
    $('#nStatus').textContent = note ? `Geändert ${fmtStamp(note.editedAt)}` : '';
    updateNoteLinks();
    placeNotePanel();
    if (noteDocked()) renderNotes();        // gewählte Notiz in der Liste markieren
    const ta = $('#nText');
    // Neue Notiz: sofort lostippen. Bestehende: Cursor ans Ende, Tastatur erst beim Antippen (am PC gleich).
    if (!note || noteDocked()) ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

  function updateNoteLinks() {
    const links = linksIn($('#nTitle').value + '\n' + $('#nText').value);
    const box = $('#nLinks');
    box.hidden = !links.length;
    box.innerHTML = links.slice(0, 5).map((u) =>
      `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${ICON.link}<span>${esc(hostOf(u) || u)}</span></a>`).join('');
  }

  // Aktuellen Editor-Inhalt in die Liste schreiben (legt die Notiz beim ersten Zeichen an).
  function flushNote() {
    clearTimeout(noteSaveT);
    noteSaveT = null;
    if (!noteOpen) return;
    const title = $('#nTitle').value;
    const text = $('#nText').value;
    let n = editingNoteId ? state.notes.find((x) => x.id === editingNoteId) : null;
    if (!n && editingNoteId) editingNoteId = null;        // auf dem anderen Gerät gelöscht: neu anlegen
    const empty = !title.trim() && !text.trim();
    if (!n) {
      if (empty) return;
      const now = Date.now();
      n = { id: 'n-' + uid(), title: '', text: '', pinned: false, createdAt: now, editedAt: now, updatedAt: now };
      state.notes.push(n);
      editingNoteId = n.id;
    }
    if (n.title === title && n.text === text) return;
    n.title = title.slice(0, 200);
    n.text = text.slice(0, 50000);
    n.editedAt = Date.now();
    save();
    $('#nStatus').textContent = 'Gespeichert';
    // Am PC die Liste daneben gleich mitziehen.
    if (noteDocked() && !drag && !openRowEl) { renderNotes(); renderHeader(); }
  }

  function onNoteInput() {
    updateNoteLinks();
    clearTimeout(noteSaveT);
    noteSaveT = setTimeout(flushNote, 400);
  }
  $('#nTitle').addEventListener('input', onNoteInput);
  $('#nText').addEventListener('input', onNoteInput);
  $('#nTitle').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#nText').focus(); } });

  // Speichern, leere Notiz verwerfen und den Editor-Zustand beenden (ohne Anzeige).
  function finishNote() {
    flushNote();
    const n = editingNoteId ? state.notes.find((x) => x.id === editingNoteId) : null;
    if (n && !n.title.trim() && !n.text.trim()) {     // leer geworden: verwerfen
      state.notes = state.notes.filter((x) => x !== n);
      save();
    }
    editingNoteId = null;
    noteOpen = false;
    scheduleSync(300);           // Änderungen vom anderen Gerät, die beim Tippen warten mussten
  }

  function closeNote() {
    if (!noteOpen) return;
    finishNote();
    placeNotePanel();
    document.activeElement && document.activeElement.blur();
    render();
  }

  // Bildschirm wird breiter oder schmaler: Editor an die richtige Stelle setzen.
  wideMQ.addEventListener('change', () => { if (noteOpen) placeNotePanel(); });
  $('#nDone').addEventListener('click', closeNote);
  $('#noteSheet').addEventListener('click', (e) => { if (e.target.id === 'noteSheet') closeNote(); });
  $('#nToTask').addEventListener('click', () => {
    const { head } = noteParts({ title: $('#nTitle').value, text: $('#nText').value });
    closeNote();
    openForm(null, head.slice(0, 120));
  });
  // iOS pausiert die App beim Wechsel: vorher speichern.
  window.addEventListener('pagehide', flushNote);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushNote(); });

  async function confirmDeleteNote(n) {
    const { head } = noteParts(n);
    const r = await showDialog({
      title: 'Notiz löschen?',
      text: head ? `„${head.length > 60 ? head.slice(0, 60) + '…' : head}“ wird gelöscht.` : 'Die Notiz wird gelöscht.',
      buttons: [{ label: 'Abbrechen', value: false }, { label: 'Löschen', value: true, style: 'danger' }],
    });
    if (!r.value) return;
    if (noteOpen && editingNoteId === n.id) {          // gerade offen: Editor schließen, ohne zu speichern
      clearTimeout(noteSaveT);
      editingNoteId = null;
      noteOpen = false;
      placeNotePanel();
    }
    state.notes = state.notes.filter((x) => x !== n);
    save();
    render();
  }

  /* Schnellnotiz in der rechten Spalte: Enter speichert, Umschalt + Enter macht eine neue Zeile. */
  function saveQuickNote() {
    const ta = $('#quickNote');
    const text = ta.value.trim();
    if (!text) return;
    const now = Date.now();
    state.notes.push({ id: 'n-' + uid(), title: '', text: text.slice(0, 50000), pinned: false, createdAt: now, editedAt: now, updatedAt: now });
    ta.value = '';
    save();
    $('#quickHint').textContent = 'Gespeichert';
    setTimeout(() => { $('#quickHint').textContent = 'Enter speichert, Umschalt + Enter für eine neue Zeile'; }, 1800);
    renderHeader();
    renderRail();
  }
  $('#quickNote').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); saveQuickNote(); }
  });

  /* =====================================================================
     Wunsch-Formular
     ===================================================================== */
  const wishForm = { editingId: null, important: false, autoName: '' };

  function syncWishPrio() {
    $$('#wPrio button').forEach((b) => {
      const on = (b.dataset.v === 'important') === wishForm.important;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
      b.setAttribute('role', 'radio');
    });
  }

  function openWish(w) {
    closeOpenRow(false);
    wishForm.editingId = w ? w.id : null;
    wishForm.important = w ? w.important : false;
    wishForm.autoName = '';
    $('#wFormTitle').textContent = w ? 'Wunsch bearbeiten' : 'Neuer Wunsch';
    $('#wSubmit').textContent = w ? 'Speichern' : 'Hinzufügen';
    $('#wName').value = w ? w.name : '';
    $('#wUrl').value = w ? w.url : '';
    $('#wPrice').value = w && w.price !== null ? w.price.toFixed(2).replace('.', ',') : '';
    $('#wNote').value = w ? w.note : '';
    $('#wError').hidden = true;
    syncWishPrio();
    $('#wishSheet').hidden = false;
    document.body.style.overflow = 'hidden';
    if (!w) $('#wName').focus();
  }
  function closeWish() {
    $('#wishSheet').hidden = true;
    document.body.style.overflow = '';
    document.activeElement && document.activeElement.blur();
    if (pendingRender) safeRender();
  }

  // Link übernehmen: https ergänzen und, falls leer, den Namen aus der Adresse vorschlagen.
  function applyWishUrl(raw) {
    const url = normalizeUrl(raw);
    if (!url) return false;
    $('#wUrl').value = url;
    const name = $('#wName').value.trim();
    if (!name || name === wishForm.autoName) {
      wishForm.autoName = hostOf(url);
      $('#wName').value = wishForm.autoName;
    }
    return true;
  }
  $('#wUrl').addEventListener('paste', () => setTimeout(() => applyWishUrl($('#wUrl').value), 0));
  $('#wUrl').addEventListener('blur', () => { if ($('#wUrl').value.trim()) applyWishUrl($('#wUrl').value); });
  $('#wPaste').addEventListener('click', async () => {
    $('#wError').hidden = true;
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch (e) { text = null; }
    if (text === null) { wishError('Kein Zugriff auf die Zwischenablage. Halte das Link-Feld gedrückt und wähle „Einfügen“.'); $('#wUrl').focus(); return; }
    // Ersten Link im Text nehmen, auch ohne "https://" (z. B. "amazon.de/dp/…").
    const m = String(text).match(URL_RE);
    const candidates = m ? [m[0]] : String(text).split(/\s+/).map((s) => s.replace(/^[(<"']+|[)>"'.,;:!?]+$/g, ''));
    if (!candidates.some((c) => c && applyWishUrl(c))) wishError('In der Zwischenablage ist kein Link.');
  });
  $('#wPrio').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    wishForm.important = b.dataset.v === 'important';
    syncWishPrio();
  });
  function wishError(msg) { const e = $('#wError'); e.textContent = msg; e.hidden = false; }

  function submitWish() {
    const name = $('#wName').value.trim();
    if (!name) { wishError('Gib einen Namen ein.'); $('#wName').focus(); return; }
    const rawUrl = $('#wUrl').value.trim();
    const url = rawUrl ? normalizeUrl(rawUrl) : '';
    if (url === null) { wishError('Der Link ist ungültig.'); $('#wUrl').focus(); return; }
    const rawPrice = $('#wPrice').value.trim();
    const price = rawPrice ? parsePrice(rawPrice) : null;
    if (rawPrice && price === null) { wishError('Gib einen gültigen Preis ein, z. B. 49,99.'); $('#wPrice').focus(); return; }
    const data = { name: name.slice(0, 200), url, price, note: $('#wNote').value.trim().slice(0, 2000), important: wishForm.important };
    const w = wishForm.editingId ? state.wishes.find((x) => x.id === wishForm.editingId) : null;
    if (w) Object.assign(w, data);
    else state.wishes.push({ id: 'w-' + uid(), ...data, bought: false, boughtAt: null, createdAt: Date.now(), updatedAt: Date.now() });
    save();
    closeWish();
    render();
  }
  $('#wishForm').addEventListener('submit', (e) => { e.preventDefault(); submitWish(); });
  $('#wCancel').addEventListener('click', closeWish);
  $('#wishSheet').addEventListener('click', (e) => { if (e.target.id === 'wishSheet') closeWish(); });

  async function confirmDeleteWish(w) {
    const r = await showDialog({
      title: 'Wunsch löschen?',
      text: `„${w.name}“ wird gelöscht.`,
      buttons: [{ label: 'Abbrechen', value: false }, { label: 'Löschen', value: true, style: 'danger' }],
    });
    if (!r.value) return;
    state.wishes = state.wishes.filter((x) => x !== w);
    save();
    render();
  }

  async function confirmDelete(t) {
    const r = await showDialog({
      title: 'Aufgabe löschen?',
      text: `„${t.title}“ wird gelöscht.`,
      buttons: [{ label: 'Abbrechen', value: false }, { label: 'Löschen', value: true, style: 'danger' }],
    });
    if (!r.value) return;
    state.tasks = state.tasks.filter((x) => x !== t);
    save();
    render();
  }

  async function editAmount(t) {
    const unit = t.unit ? ` ${t.unit}` : '';
    const r = await showDialog({
      title: t.title,
      text: `Stand: ${fmtNum(t.amount)}/${fmtNum(t.target)}${unit}. Gib eine Menge ein.`,
      input: { placeholder: `z. B. ${fmtNum(t.step)}` },
      buttons: [
        { label: 'Abbrechen', value: null },
        { label: 'Stand setzen', value: 'set' },
        { label: 'Hinzufügen', value: 'add', style: 'primary', enter: true },
      ],
    });
    if (!r.value) return;
    const n = parseNum(r.input);
    if (n === null) return;
    setAmount(t, r.value === 'set' ? n : t.amount + n);
    save();
    render();
  }

  /* ---------- Gestern verpasst: Wiederholen / Ignorieren ---------- */
  function repeatMissed(mid) {
    const item = state.missed.items.find((i) => i.mid === mid);
    if (!item) return;
    const orig = getTask(item.taskId);
    const isAmount = item.goal === 'amount' && item.remaining > 0;
    state.tasks.push(normalizeTask({
      id: uid(),
      title: item.title,
      type: 'once',
      date: dateStr(),
      goal: isAmount ? 'amount' : 'check',
      target: isAmount ? item.remaining : null,
      unit: item.unit,
      step: item.step,
      amount: 0,
      minMinutes: item.minMinutes,
      deadline: item.deadline,
      createdAt: Date.now(),
      stateDate: dateStr(),
    }));
    // Eine einmalige Aufgabe wird durch die Kopie ersetzt, sonst stünde sie doppelt in der Liste.
    if (item.type === 'once' && orig && !isDone(orig)) state.tasks = state.tasks.filter((t) => t !== orig);
    state.missed.items = state.missed.items.filter((i) => i !== item);
    save();
    scheduleSync();
    render();
  }
  function ignoreMissed(mid) {
    const item = state.missed.items.find((i) => i.mid === mid);
    if (!item) return;
    if (item.type === 'once') {
      const orig = getTask(item.taskId);
      if (orig && !isDone(orig)) state.tasks = state.tasks.filter((t) => t !== orig);
    }
    state.missed.items = state.missed.items.filter((i) => i !== item);
    save();
    scheduleSync();
    render();
  }

  /* ---------- Export / Import ---------- */
  async function exportData() {
    const data = {
      app: 'aufgaben-dashboard',
      version: DATA_VERSION,
      exportedAt: new Date().toISOString(),
      lastDate: state.lastDate,
      tasks: state.tasks,
      notes: state.notes,
      wishes: state.wishes,
      missed: state.missed,
    };
    const json = JSON.stringify(data, null, 2);
    const name = `aufgaben-backup-${dateStr()}.json`;
    const blob = new Blob([json], { type: 'application/json' });
    // Auf dem iPhone ist das Teilen-Menü der zuverlässigste Weg ("In Dateien sichern").
    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.canShare && window.File) {
      try {
        const file = new File([blob], name, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: 'Aufgaben-Backup' });
          return;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function importFile(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
    const list = Array.isArray(data) ? data : data && (data.tasks || data.aufgaben);
    const exported = data && typeof data.exportedAt === 'string' ? dateStr(new Date(data.exportedAt)) : null;
    const backupDay = data && isDateStr(data.lastDate) ? data.lastDate : (exported && isDateStr(exported) ? exported : dateStr());
    // Nur Bereiche, die in der Datei stehen (und nicht leer sind), werden ersetzt.
    const incoming = {
      tasks: normalizeTasks(list, backupDay),
      notes: normalizeList(data && data.notes, normalizeNote),
      wishes: normalizeList(data && data.wishes, normalizeWish),
    };
    const parts = [];
    const n = (k, one, many) => incoming[k].length && parts.push(`${incoming[k].length} ${incoming[k].length === 1 ? one : many}`);
    n('tasks', 'Aufgabe', 'Aufgaben');
    n('notes', 'Notiz', 'Notizen');
    n('wishes', 'Wunsch', 'Wünsche');
    if (!parts.length) {
      await showDialog({ title: 'Import nicht möglich', text: 'In der Datei wurden keine Aufgaben, Notizen oder Wünsche gefunden.', buttons: [{ label: 'OK', value: true, style: 'primary' }] });
      return;
    }
    const names = { tasks: 'Aufgaben', notes: 'Notizen', wishes: 'Wünsche' };
    const replaced = COLLECTIONS.filter((k) => incoming[k].length);
    const listText = (arr) => (arr.length > 1 ? `${arr.slice(0, -1).join(', ')} und ${arr[arr.length - 1]}` : arr[0]);
    const r = await showDialog({
      title: 'Backup importieren?',
      text: `${listText(parts)} ${parts.length === 1 && parts[0].startsWith('1 ') ? 'wird' : 'werden'} geladen. Deine aktuellen ${listText(replaced.map((k) => names[k]))} werden dabei ersetzt.`,
      buttons: [{ label: 'Abbrechen', value: false }, { label: 'Importieren', value: true, style: 'primary' }],
    });
    if (!r.value) return;
    // Einträge, die im Backup fehlen, gelten als gelöscht (auch auf dem anderen Gerät).
    const now = Date.now();
    for (const k of replaced) {
      const newIds = new Set(incoming[k].map((x) => x.id));
      state[k].forEach((x) => { if (!newIds.has(x.id)) { state.deleted[x.id] = now; fpCache.delete(x.id); } });
      state[k] = incoming[k];
      incoming[k].forEach((x) => { delete state.deleted[x.id]; fpCache.delete(x.id); });   // zählen als neu geändert
    }
    // Altes Backup: Häkchen, Mengen und Timer auf heute zurücksetzen.
    resetStale();
    purgeOld();
    save();
    render();
  }
  $('#importFile').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) importFile(f);
  });

  /* =====================================================================
     Synchronisierung über Supabase (direkt per fetch, ohne Bibliothek)
     Jede Aufgabe ist eine Zeile. Bei Konflikten gewinnt die neuere Änderung.
     Offline arbeitet die App normal weiter und gleicht später ab.
     ===================================================================== */
  function setSession(d, fallback = {}) {
    if (!d || !d.access_token) throw new Error('Anmeldung fehlgeschlagen.');
    const user = d.user || {};
    session = {
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: d.expires_at ? d.expires_at * 1000 : Date.now() + (d.expires_in || 3600) * 1000,
      email: user.email || fallback.email || '',
      user_id: user.id || fallback.user_id || '',
    };
    localStorage.setItem(SYNC_SESSION_KEY, JSON.stringify(session));
  }
  function clearSession() { session = null; localStorage.removeItem(SYNC_SESSION_KEY); }

  const AUTH_MSG = {
    invalid_credentials: 'E-Mail oder Passwort stimmt nicht.',
    invalid_grant: 'E-Mail oder Passwort stimmt nicht.',
    email_not_confirmed: 'Bitte bestätige zuerst den Link in der E-Mail von Supabase.',
    user_already_exists: 'Für diese E-Mail gibt es schon ein Konto. Bitte melde dich an.',
    weak_password: 'Das Passwort ist zu schwach (mindestens 6 Zeichen).',
    signup_disabled: 'Neue Konten sind in Supabase abgeschaltet.',
    over_email_send_rate_limit: 'Zu viele Versuche. Bitte warte ein paar Minuten.',
    over_request_rate_limit: 'Zu viele Versuche. Bitte warte ein paar Minuten.',
  };
  function authError(d, status) {
    const code = d && (d.error_code || d.code || d.error);
    const msg = (d && (d.msg || d.error_description || d.message)) || '';
    let text = AUTH_MSG[code];
    if (!text && /already registered/i.test(msg)) text = AUTH_MSG.user_already_exists;
    if (!text && /invalid login/i.test(msg)) text = AUTH_MSG.invalid_credentials;
    if (!text && /not confirmed/i.test(msg)) text = AUTH_MSG.email_not_confirmed;
    const e = new Error(text || msg || `Serverfehler ${status}`);
    e.status = status;
    return e;
  }

  async function authPost(path, body, token) {
    const headers = { apikey: syncCfg.key, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${syncCfg.url}/auth/v1/${path}`, { method: 'POST', headers, body: JSON.stringify(body || {}) });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) throw authError(data, res.status);
    return data;
  }

  async function refreshSession() {
    try {
      const d = await authPost('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
      setSession(d, session);
    } catch (e) {
      if (e.status >= 400 && e.status < 500) {
        clearSession();
        renderSync();
        throw new Error('Bitte melde dich erneut an.');
      }
      throw e;
    }
  }

  async function db(method, query, body, retried) {
    if (!session) throw new Error('Nicht angemeldet.');
    if (Date.now() > session.expires_at - 60000) await refreshSession();
    const headers = { apikey: syncCfg.key, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' };
    if (method === 'POST') headers.Prefer = 'resolution=merge-duplicates,return=minimal';
    const res = await fetch(`${syncCfg.url}/rest/v1/${SYNC_TABLE}${query}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 401 && !retried) { await refreshSession(); return db(method, query, body, true); }
    if (!res.ok) {
      let d = null;
      try { d = await res.json(); } catch (e) { d = null; }
      const code = d && d.code;
      if (res.status === 404 || code === '42P01' || code === 'PGRST205') {
        throw new Error('Die Tabelle „aufgaben“ fehlt. Bitte führe das SQL aus der Anleitung aus.');
      }
      throw new Error((d && (d.message || d.msg)) || `Serverfehler ${res.status}`);
    }
    return method === 'GET' ? res.json() : null;
  }

  function fixRunningTimers() {
    const running = state.tasks.filter((t) => t.timer.startedAt);
    if (running.length < 2) return;
    running.sort((a, b) => b.timer.startedAt - a.timer.startedAt);
    running.slice(1).forEach(pauseTimer);       // der zuletzt gestartete läuft weiter
  }

  const idSet = (items) => (items || []).map((i) => String(i.taskId)).sort().join('|');

  // "Gestern verpasst": gleicher Tag -> nur was auf beiden Geräten noch offen ist.
  function mergeMissed(data) {
    if (!data || !isDateStr(data.date)) return false;
    const m = state.missed;
    if (!m.date || data.date > m.date) { state.missed = normalizeMissed(data); return true; }
    if (data.date === m.date) {
      const ids = new Set((data.items || []).map((i) => String(i.taskId)));
      const before = m.items.length;
      m.items = m.items.filter((i) => ids.has(i.taskId));
      return m.items.length !== before;
    }
    return false;
  }

  function mergeRemote(rows) {
    let changed = false;
    for (const r of rows) {
      const id = String(r.id);
      const ts = Number(r.updated_at) || 0;
      if (id === MISSED_ID) { if (mergeMissed(r.data)) changed = true; continue; }
      if (id === editingNoteId) continue;           // Notiz wird gerade getippt: lokal gewinnt
      const coll = collOf(id);
      const list = state[coll];
      const idx = list.findIndex((t) => t.id === id);
      const local = idx >= 0 ? list[idx] : null;
      if (r.deleted) {
        if (local && local.updatedAt <= ts) { list.splice(idx, 1); fpCache.delete(id); changed = true; }
        if (!local || local.updatedAt <= ts) state.deleted[id] = Math.max(state.deleted[id] || 0, ts);
        continue;
      }
      const localTs = local ? local.updatedAt : (state.deleted[id] || -1);
      if (ts <= localTs || !r.data) continue;
      const norm = coll === 'notes' ? normalizeNote : coll === 'wishes' ? normalizeWish : normalizeTask;
      const t = norm({ ...r.data, id });
      if (!t) continue;
      t.updatedAt = ts;
      if (coll === 'tasks' && !t.stateDate) t.stateDate = dateStr();
      if (local) list[idx] = t; else list.push(t);
      delete state.deleted[id];
      fpCache.set(id, fingerprintAny(t));
      changed = true;
    }
    if (changed) { fixRunningTimers(); resetStale(); purgeOld(); }
    return changed;
  }

  function scheduleSync(delay = 1200) {
    if (!syncCfg || !session) return;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(runSync, delay);
  }

  async function runSync() {
    if (!syncCfg || !session) return;
    if (sync.running) { sync.again = true; return; }
    clearTimeout(sync.timer);
    sync.timer = null;
    if (navigator.onLine === false) { setSyncStatus('offline'); return; }
    sync.running = true;
    sync.lastTry = Date.now();
    setSyncStatus('busy');
    try {
      const rows = await db('GET', '?select=id,data,deleted,updated_at');
      const remote = new Map(rows.map((r) => [String(r.id), r]));
      const changed = mergeRemote(rows);
      if (changed) save();

      const owner = session.user_id ? { user_id: session.user_id } : {};
      const push = [];
      for (const t of allItems()) {
        const r = remote.get(t.id);
        if (!r || r.deleted || Number(r.updated_at) < t.updatedAt) {
          push.push({ ...owner, id: t.id, data: t, deleted: false, updated_at: t.updatedAt });
        }
      }
      for (const [id, ts] of Object.entries(state.deleted)) {
        const r = remote.get(id);
        if (!r || (!r.deleted && Number(r.updated_at) <= ts) || (r.deleted && Number(r.updated_at) < ts)) {
          push.push({ ...owner, id, data: null, deleted: true, updated_at: ts });
        }
      }
      const m = state.missed;
      const rm = remote.get(MISSED_ID);
      if (m.date && (!rm || !rm.data || rm.data.date !== m.date || idSet(rm.data.items) !== idSet(m.items))) {
        push.push({ ...owner, id: MISSED_ID, data: { date: m.date, items: m.items }, deleted: false, updated_at: Date.now() });
      }
      if (push.length) await db('POST', '?on_conflict=user_id,id', push);

      const cutoff = Date.now() - 60 * 864e5;      // alte Löschmarken aufräumen
      for (const [id, ts] of Object.entries(state.deleted)) if (ts < cutoff) delete state.deleted[id];
      save();
      sync.lastAt = Date.now();
      localStorage.setItem(SYNC_LAST_KEY, String(sync.lastAt));
      setSyncStatus('ok');
      if (changed) safeRender();
    } catch (e) {
      const offline = navigator.onLine === false || e instanceof TypeError;
      setSyncStatus(session ? (offline ? 'offline' : 'error') : 'idle', e.message);
    } finally {
      sync.running = false;
      if (sync.again) { sync.again = false; scheduleSync(300); }
    }
  }

  // Nicht neu zeichnen, während eine Karte offen ist oder ein Formular bearbeitet wird.
  function safeRender() {
    if (drag || openRowEl || anyOverlay()) { pendingRender = true; return; }
    pendingRender = false;
    render();
  }

  function syncStatusText() {
    switch (sync.status) {
      case 'busy': return 'Synchronisiere …';
      case 'offline': return 'Offline. Änderungen werden später übertragen.';
      case 'error': return `Fehler: ${sync.message}`;
      default:
        return sync.lastAt
          ? `Synchronisiert um ${new Date(sync.lastAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`
          : 'Noch nicht synchronisiert.';
    }
  }
  function setSyncStatus(status, message = '') {
    sync.status = status;
    sync.message = message;
    renderSideSync();
    const el = $('#syncStatus');
    if (!el) return;
    el.textContent = syncStatusText();
    el.className = `sync-status is-${status}`;
  }

  // Kurzer Status unten in der Seitenleiste (PC)
  function renderSideSync() {
    let text, cls;
    if (!syncCfg) { text = 'Sync nicht eingerichtet'; cls = ''; }
    else if (!session) { text = 'Sync: nicht angemeldet'; cls = ''; }
    else {
      ({ text, cls } = {
        busy: { text: 'Synchronisiere …', cls: 'is-busy' },
        offline: { text: 'Offline', cls: 'is-offline' },
        error: { text: 'Sync-Fehler', cls: 'is-error' },
      }[sync.status] || { text: 'Synchronisiert', cls: 'is-ok' });
    }
    $('#sideSync').textContent = text;
    $('#sideSyncDot').className = `dot ${cls}`;
  }

  function renderSync() {
    const box = $('#syncContent');
    renderSideSync();
    if (!syncCfg) {
      box.innerHTML = '<p>Noch nicht eingerichtet. Wie das geht, steht in der Anleitung im Abschnitt „Synchronisierung“.</p>';
      return;
    }
    if (!session) {
      box.innerHTML = `<form id="syncForm" class="sync-form" novalidate>
          <input type="email" id="syncEmail" autocomplete="username" inputmode="email" autocapitalize="off" placeholder="E-Mail" aria-label="E-Mail">
          <input type="password" id="syncPass" autocomplete="current-password" placeholder="Passwort (mind. 6 Zeichen)" aria-label="Passwort">
          <p id="syncErr" class="form-error" hidden></p>
          <p id="syncInfo" class="sync-info" hidden></p>
          <div class="backup-btns">
            <button type="submit" class="btn primary">Anmelden</button>
            <button type="button" class="btn ghost" data-act="sync-signup">Konto erstellen</button>
          </div>
        </form>
        <p>Melde dich auf PC und iPhone mit demselben Konto an. Deine Aufgaben werden dann automatisch abgeglichen.</p>`;
      return;
    }
    box.innerHTML = `<p id="syncStatus" class="sync-status"></p>
      <p>Angemeldet als ${esc(session.email || 'unbekannt')}</p>
      <div class="backup-btns">
        <button type="button" class="btn ghost" data-act="sync-now">Jetzt synchronisieren</button>
        <button type="button" class="btn ghost" data-act="sync-logout">Abmelden</button>
      </div>`;
    setSyncStatus(sync.status, sync.message);
  }

  async function syncAuth(mode) {
    const email = $('#syncEmail').value.trim();
    const pass = $('#syncPass').value;
    const err = $('#syncErr');
    const info = $('#syncInfo');
    const fail = (m) => { err.textContent = m; err.hidden = false; info.hidden = true; };
    if (!/^\S+@\S+\.\S+$/.test(email)) return fail('Bitte gib eine gültige E-Mail ein.');
    if (pass.length < 6) return fail('Das Passwort braucht mindestens 6 Zeichen.');
    err.hidden = true;
    const btns = $$('#syncForm button');
    btns.forEach((b) => { b.disabled = true; });
    try {
      if (mode === 'signup') {
        const d = await authPost('signup', { email, password: pass });
        if (!d || !d.access_token) {
          info.textContent = 'Fast geschafft: Öffne den Bestätigungslink in der E-Mail von Supabase und melde dich danach hier an.';
          info.hidden = false;
          return;
        }
        setSession(d, { email });
      } else {
        setSession(await authPost('token?grant_type=password', { email, password: pass }), { email });
      }
      sync.status = 'idle';
      renderSync();
      runSync();
    } catch (e) {
      fail(e instanceof TypeError ? 'Keine Verbindung zum Server.' : e.message);
    } finally {
      btns.forEach((b) => { b.disabled = false; });
    }
  }

  async function syncLogout() {
    const r = await showDialog({
      title: 'Abmelden?',
      text: 'Deine Aufgaben bleiben auf diesem Gerät. Der Abgleich pausiert, bis du dich wieder anmeldest.',
      buttons: [{ label: 'Abbrechen', value: false }, { label: 'Abmelden', value: true, style: 'primary' }],
    });
    if (!r.value) return;
    const token = session && session.access_token;
    clearSession();
    sync.status = 'idle';
    renderSync();
    if (token) authPost('logout', {}, token).catch(() => {});
  }

  document.addEventListener('submit', (e) => {
    if (e.target && e.target.id === 'syncForm') { e.preventDefault(); syncAuth('login'); }
  });

  /* =====================================================================
     Wischgeste (Pointer-Events, senkrechtes Scrollen bleibt erlaubt)
     ===================================================================== */
  let openRowEl = null;
  let drag = null;
  let suppressClickUntil = 0;

  function setCardX(row, x, animate) {
    const card = row.querySelector('.swipe-card');
    if (!card) return;
    card.style.transition = animate && !reducedMotion() ? 'transform .2s ease-out, background-color .3s ease' : 'none';
    card.style.transform = x ? `translateX(${x}px)` : '';
  }
  function openRow(row) {
    if (openRowEl && openRowEl !== row) closeRow(openRowEl);
    clearTimeout(row._hideT);
    row.classList.add('reveal', 'is-open');
    setCardX(row, -ACTION_W, true);
    openRowEl = row;
  }
  function closeRow(row, animate = true) {
    if (!row) return;
    row.classList.remove('is-open');
    setCardX(row, 0, animate);
    if (openRowEl === row) openRowEl = null;
    clearTimeout(row._hideT);
    row._hideT = setTimeout(() => { if (!row.classList.contains('is-open')) row.classList.remove('reveal'); }, animate ? 220 : 0);
  }
  function closeOpenRow(animate = true) { if (openRowEl) closeRow(openRowEl, animate); }

  document.addEventListener('pointerdown', (e) => {
    unlockAudio();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (anyOverlay()) return;
    const card = e.target.closest('.swipe-card');
    // Tippen neben die offene Karte schließt sie wieder (der Tipp löst sonst nichts aus).
    let closedOther = false;
    if (openRowEl && !openRowEl.contains(e.target)) {
      closeRow(openRowEl);
      closedOther = true;
      if (!card) { suppressClickUntil = Date.now() + 450; drag = null; return; }
    }
    if (!card) return;
    const row = card.closest('.row');
    drag = {
      row, card, id: e.pointerId,
      x0: e.clientX, y0: e.clientY,
      base: row.classList.contains('is-open') ? -ACTION_W : 0,
      mode: 'pending', x: null, closedOther,
    };
  }, true);

  document.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (drag.mode === 'pending') {
      // Nur klar waagerechte Bewegungen werden zur Wischgeste.
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        drag.mode = 'h';
        drag.x0 = e.clientX;
        try { drag.card.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
        if (openRowEl && openRowEl !== drag.row) closeRow(openRowEl);
        drag.row.classList.add('reveal');
        clearTimeout(drag.row._hideT);
        drag.card.style.transition = 'none';
      } else if (Math.abs(dy) > 10) {
        drag = null;               // senkrecht: der Browser scrollt
        return;
      } else {
        return;
      }
    }
    let x = drag.base + (e.clientX - drag.x0);
    if (x > 0) x = x / 5;                                        // leichter Widerstand rechts
    if (x < -ACTION_W) x = -ACTION_W + (x + ACTION_W) / 4;       // und links über 90 px hinaus
    drag.x = x;
    drag.card.style.transform = `translateX(${x}px)`;
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  function endDrag(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.mode === 'h') {
      suppressClickUntil = Date.now() + 450;
      const x = d.x === null ? d.base : d.x;
      if (x < -ACTION_W / 2) openRow(d.row); else closeRow(d.row);
    } else if (!cancelled && d.base !== 0) {
      // Tippen auf die geöffnete Karte schließt sie.
      closeRow(d.row);
      suppressClickUntil = Date.now() + 450;
    } else if (!cancelled && d.closedOther) {
      // Der Tipp hat nur die andere offene Karte geschlossen.
      suppressClickUntil = Date.now() + 450;
    }
  }
  document.addEventListener('pointerup', (e) => endDrag(e, false), true);
  document.addEventListener('pointercancel', (e) => endDrag(e, true), true);

  // Nach einer Wischbewegung den folgenden Klick schlucken.
  document.addEventListener('click', (e) => {
    if (suppressClickUntil && Date.now() < suppressClickUntil) {
      suppressClickUntil = 0;
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);

  // Am PC: Rechtsklick öffnet die Knöpfe wie die Wischgeste.
  document.addEventListener('contextmenu', (e) => {
    const card = e.target.closest('.swipe-card');
    if (!card || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    e.preventDefault();
    const row = card.closest('.row');
    if (row.classList.contains('is-open')) closeRow(row); else openRow(row);
  });

  /* =====================================================================
     Klicks
     ===================================================================== */
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const row = el.closest('.row');
    const kind = row ? row.dataset.kind : null;
    const t = row && !kind ? getTask(row.dataset.id) : null;
    const note = kind === 'note' ? state.notes.find((x) => x.id === row.dataset.id) : null;
    const wish = kind === 'wish' ? state.wishes.find((x) => x.id === row.dataset.id) : null;

    // Notizen und Wünsche
    if (note || wish) {
      // Ein Link in der Karte öffnet sich ganz normal, ohne die Notiz zu öffnen.
      if (e.target.closest('a[href]')) return;
      switch (act) {
        case 'open-note': openNote(note); break;
        case 'pin': note.pinned = !note.pinned; closeRow(row, false); save(); render(); break;
        case 'edit': openWish(wish); break;
        case 'delete': closeRow(row); if (note) confirmDeleteNote(note); else confirmDeleteWish(wish); break;
        case 'wish-toggle':
          wish.bought = !wish.bought;
          wish.boughtAt = wish.bought ? Date.now() : null;
          save(); render(); break;
        default: break;
      }
      return;
    }

    switch (act) {
      case 'tab':
        if (state.ui.tab === el.dataset.tab) break;
        if (noteOpen) closeNote();
        state.ui.tab = el.dataset.tab; save(); render(); window.scrollTo(0, 0); break;
      case 'rail-note': {
        const n = state.notes.find((x) => x.id === el.dataset.id);
        state.ui.tab = 'notes'; save(); render(); window.scrollTo(0, 0);
        if (n) openNote(n);
        break;
      }
      case 'goto': {
        const target = document.getElementById(el.dataset.target);
        if (target) target.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
        break;
      }
      case 'done-toggle':
        state.ui.doneOpen = !state.ui.doneOpen; save(); renderToday(); break;
      case 'add':
        if (state.ui.tab === 'notes') openNote(null);
        else if (state.ui.tab === 'wishes') openWish(null);
        else openForm(null);
        break;
      case 'bought-toggle':
        state.ui.boughtOpen = !state.ui.boughtOpen; save(); renderWishes(); break;
      case 'export':
        exportData(); break;
      case 'import':
        $('#importFile').click(); break;
      case 'toggle':
        if (!t) break;
        setDone(t, !isDone(t)); save(); render(); break;
      case 'play':
        if (!t) break;
        startTimer(t); save(); render(); break;
      case 'pause':
        if (!t) break;
        pauseTimer(t); save(); render(); break;
      case 'reset':
        if (!t) break;
        resetTimer(t); save(); render(); break;
      case 'plus':
        if (!t) break;
        setAmount(t, t.amount + t.step); save(); render(); break;
      case 'minus':
        if (!t) break;
        setAmount(t, t.amount - t.step); save(); render(); break;
      case 'qty':
        if (t) editAmount(t); break;
      case 'edit':
        if (t) openForm(t); break;
      case 'delete':
        if (t) { closeRow(row); confirmDelete(t); } break;
      case 'missed-toggle':
        state.ui.missedOpen = !state.ui.missedOpen; save(); renderMissed(); break;
      case 'group-toggle':
        state.ui.groups[el.dataset.g] = state.ui.groups[el.dataset.g] === false; save(); renderAll(); break;
      case 'repeat':
        repeatMissed(el.closest('.missed-item').dataset.mid); break;
      case 'ignore':
        ignoreMissed(el.closest('.missed-item').dataset.mid); break;
      case 'sync-now':
        runSync(); break;
      case 'sync-signup':
        syncAuth('signup'); break;
      case 'sync-logout':
        syncLogout(); break;
      default: break;
    }
  });

  document.addEventListener('keydown', (e) => {
    // Taste N am PC: etwas Neues anlegen (nicht beim Tippen in einem Feld)
    if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey && !e.altKey && !anyOverlay()
        && !(e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]'))) {
      e.preventDefault();
      $('#sideAdd').click();
      return;
    }
    if (e.key !== 'Escape') return;
    if (!$('#dialog').hidden) finishDialog(null);
    else if (!$('#sheet').hidden) closeForm();
    else if (noteOpen) closeNote();
    else if (!$('#wishSheet').hidden) closeWish();
    else closeOpenRow();
  });

  /* ---------- Start ---------- */
  checkDayChange();
  checkGoals();
  render();
  renderSync();
  setInterval(tick, 1000);
  const syncIfStale = (ms) => { if (session && Date.now() - sync.lastTry > ms) runSync(); };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { tick(); syncIfStale(5000); }
    else if (sync.timer) runSync();          // Änderungen noch schnell hochladen, bevor iOS die App pausiert
  });
  window.addEventListener('pageshow', tick);
  window.addEventListener('focus', () => { tick(); syncIfStale(5000); });
  window.addEventListener('online', () => runSync());
  window.addEventListener('offline', () => { if (session) setSyncStatus('offline'); });
  setInterval(() => { if (!document.hidden) syncIfStale(25000); }, 30000);
  if (session) runSync();
  window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) { state = load(); rememberAll(); safeRender(); } });
  $('#noteSearch').addEventListener('input', () => { closeOpenRow(false); renderNotes(); });
  railMQ.addEventListener('change', renderRail);

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('service-worker.js').catch(() => {}); });
  }
})();
