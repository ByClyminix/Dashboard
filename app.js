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
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
      missed: { date: null, items: [] },
      ui: { tab: 'today', missedOpen: true, groups: { daily: true, weekly: true, once: true } },
    };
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
      timer: {
        elapsed: Math.max(0, elapsed),
        startedAt: startedAt && startedAt <= Date.now() ? startedAt : null,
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

  function normalizeTasks(list) {
    const seen = new Set();
    let running = false;
    const out = [];
    for (const raw of Array.isArray(list) ? list : []) {
      const t = normalizeTask(raw);
      if (!t) continue;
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
      st.tasks = normalizeTasks(s.tasks ?? s.aufgaben);
      st.missed = normalizeMissed(s.missed);
      if (s.ui && typeof s.ui === 'object') {
        st.ui.tab = s.ui.tab === 'all' ? 'all' : 'today';
        st.ui.missedOpen = s.ui.missedOpen !== false;
        st.ui.groups = { ...st.ui.groups, ...(s.ui.groups || {}) };
      }
    }
    return st;
  }

  let state = load();
  function save() {
    state.version = DATA_VERSION;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* Speicher voll */ }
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
      // War die App gestern offen, stimmt der gespeicherte Stand für gestern.
      // Wurde sie gestern gar nicht geöffnet, blieb alles von gestern offen.
      const stateIsYesterday = prev === yesterday;
      for (const t of state.tasks) {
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
        continue;
      }
      // Täglich und wöchentlich: Haken, Menge, Timer und gemessene Zeit zurücksetzen.
      t.done = false;
      t.doneDate = null;
      if (t.goal === 'amount') t.amount = 0;
      resetTimer(t);
    }
    // Erledigte einmalige Aufgaben nach 7 Tagen löschen.
    state.tasks = state.tasks.filter((t) => !(t.type === 'once' && isDone(t) && t.doneDate && daysBetween(t.doneDate, today) >= 7));

    state.lastDate = today;
    save();
    return true;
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

  const actionsHTML = `<div class="row-actions">
      <button type="button" class="act act-edit" data-act="edit" aria-label="Bearbeiten">${ICON.pencil}</button>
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

    const cls = ['card', 'swipe-card'];
    if (done) cls.push('is-done');
    if (reached && !done) cls.push('is-reached');

    const lead = isAmount
      ? `<button type="button" class="qty" data-act="qty" aria-label="Menge eintragen">${qtyHTML(t)}</button>`
      : `<button type="button" class="check" data-act="toggle" role="checkbox" aria-checked="${done}" aria-label="Erledigt"><span class="box">${ICON.check}</span></button>`;
    const stepper = isAmount
      ? `<div class="stepper"><button type="button" class="step" data-act="minus" aria-label="Weniger">${ICON.minus}</button><button type="button" class="step" data-act="plus" aria-label="Mehr">${ICON.plus}</button></div>`
      : '';
    const bar = isAmount ? `<div class="qty-bar"><div style="width:${Math.min(100, (t.amount / t.target) * 100)}%"></div></div>` : '';

    let left = '';
    if (done) {
      if (el > 0) left = `<span class="done-time">Erledigt in ${fmtDone(el)}</span>`;
    } else {
      left = `<button type="button" class="tbtn play${running ? ' is-running' : ''}" data-act="${running ? 'pause' : 'play'}" aria-label="${running ? 'Pause' : 'Start'}"><span class="tb-in">${running ? ICON.pause : ICON.play}</span></button>
        <span class="t-display">${timerText(t, el)}</span>
        ${minMs ? `<span class="t-bar"><span style="width:${Math.min(100, (el / minMs) * 100)}%"></span></span>` : ''}
        <button type="button" class="tbtn reset" data-act="reset" aria-label="Timer zurücksetzen"${el > 0 ? '' : ' hidden'}>${ICON.reset}</button>`;
    }

    let right = '';
    if (!done) {
      if (t.type === 'once' && t.date < today) {
        const n = daysBetween(t.date, today);
        right = `<span class="due due-over">Überfällig seit ${n} ${n === 1 ? 'Tag' : 'Tagen'}</span>`;
      } else if (t.deadline) {
        const d = deadlineInfo(t);
        right = `<span class="due ${d.cls}" data-deadline>${d.text}</span>`;
      }
    }
    const meta = left || right ? `<div class="card-meta"><div class="t-left">${left}</div>${right}</div>` : '';

    return `<div class="row" data-id="${esc(t.id)}">${actionsHTML}
      <article class="${cls.join(' ')}">
        <div class="card-main">${lead}<div class="title">${typeIco(t.type)}<span class="title-text">${esc(t.title)}</span></div>${stepper}</div>
        ${bar}${meta}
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
    return `<div class="row" data-id="${esc(t.id)}">${actionsHTML}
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
    const animate = listEl.offsetParent !== null && !reducedMotion();
    const before = new Map();
    if (animate) $$('.row', listEl).forEach((r) => before.set(r.dataset.id, r.getBoundingClientRect().top));

    const tasks = todayTasks();
    listEl.innerHTML = tasks.map(todayCardHTML).join('');
    $('#empty').hidden = tasks.length > 0;

    // FLIP: Karten gleiten in ca. 200 ms an ihren neuen Platz
    if (animate && before.size) {
      $$('.row', listEl).forEach((r) => {
        const b = before.get(r.dataset.id);
        if (b === undefined) return;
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
        <div class="list"${open ? '' : ' hidden'}>
          ${list.length ? list.map(allCardHTML).join('') : `<p class="group-empty">${empty}</p>`}
        </div></section>`;
    });
    view.innerHTML = groups.join('');
  }

  function render() {
    openRowEl = null;
    renderHeader();
    const isToday = state.ui.tab === 'today';
    $('#viewToday').hidden = !isToday;
    $('#viewAll').hidden = isToday;
    if (isToday) { renderMissed(); renderToday(); } else { renderAll(); }
  }

  /* ---------- Tick: nur Anzeigen aktualisieren, nichts hochzählen ---------- */
  function tick() {
    if (checkDayChange()) { render(); return; }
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

  function openForm(task) {
    closeOpenRow(false);
    form.editingId = task ? task.id : null;
    form.type = task ? task.type : 'daily';
    form.goal = task ? task.goal : 'check';
    form.days = new Set(task && task.type === 'weekly' ? task.weekdays : []);
    $('#formTitle').textContent = task ? 'Aufgabe bearbeiten' : 'Neue Aufgabe';
    $('#fSubmit').textContent = task ? 'Speichern' : 'Hinzufügen';
    $('#fTitle').value = task ? task.title : '';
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
        minMinutes, deadline, createdAt: Date.now(),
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
    }));
    // Eine einmalige Aufgabe wird durch die Kopie ersetzt, sonst stünde sie doppelt in der Liste.
    if (item.type === 'once' && orig && !isDone(orig)) state.tasks = state.tasks.filter((t) => t !== orig);
    state.missed.items = state.missed.items.filter((i) => i !== item);
    save();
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
    const tasks = normalizeTasks(list);
    if (!tasks.length) {
      await showDialog({ title: 'Import nicht möglich', text: 'In der Datei wurden keine Aufgaben gefunden.', buttons: [{ label: 'OK', value: true, style: 'primary' }] });
      return;
    }
    const r = await showDialog({
      title: 'Backup importieren?',
      text: `${tasks.length} ${tasks.length === 1 ? 'Aufgabe wird' : 'Aufgaben werden'} geladen. Deine aktuellen Aufgaben werden dabei ersetzt.`,
      buttons: [{ label: 'Abbrechen', value: false }, { label: 'Importieren', value: true, style: 'primary' }],
    });
    if (!r.value) return;
    state.tasks = tasks;
    const exported = data && typeof data.exportedAt === 'string' ? dateStr(new Date(data.exportedAt)) : null;
    state.lastDate = data && isDateStr(data.lastDate) ? data.lastDate : (exported && isDateStr(exported) ? exported : dateStr());
    state.missed = normalizeMissed(data && data.missed);
    // Altes Backup: Häkchen, Mengen und Timer auf heute zurücksetzen.
    // Ein "Gestern verpasst" aus einem alten Backup wäre irreführend, daher leer.
    if (checkDayChange()) state.missed = { date: dateStr(), items: [] };
    save();
    render();
  }
  $('#importFile').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) importFile(f);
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
    if (!$('#sheet').hidden || !$('#dialog').hidden) return;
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
    const t = row ? getTask(row.dataset.id) : null;

    switch (act) {
      case 'tab':
        state.ui.tab = el.dataset.tab; save(); render(); window.scrollTo(0, 0); break;
      case 'add':
        openForm(null); break;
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
      default: break;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#dialog').hidden) finishDialog(null);
    else if (!$('#sheet').hidden) closeForm();
    else closeOpenRow();
  });

  /* ---------- Start ---------- */
  checkDayChange();
  checkGoals();
  render();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  window.addEventListener('pageshow', tick);
  window.addEventListener('focus', tick);
  window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) { state = load(); render(); } });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('service-worker.js').catch(() => {}); });
  }
})();
