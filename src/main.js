import './style.css';
import iconSvg from '../public/icon.svg?raw';
import { CATALOG } from './catalog.js';
import { CATS, catOf, guessCat } from './categories.js';
import { createLocalBackend } from './backend-local.js';

const ICON = 'data:image/svg+xml,' + encodeURIComponent(iconSvg);
const $ = (q, r = document) => r.querySelector(q);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = (o) => JSON.parse(JSON.stringify(o));
const num = (v) => { if (v === null || v === undefined || String(v).trim() === '') return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : NaN; };
const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;
const fmt = (n) => (Math.round(n) === r1(n) ? Math.round(n) : r1(n)).toLocaleString('en-US');
const kc = (n) => Math.round(n).toLocaleString('en-US');

const TYPES = [['breakfast', 'בוקר', '#FFD6A5'], ['lunch', 'צהריים', '#A8D5BA'], ['dinner', 'ערב', '#BDB2FF'], ['snack', 'ביניים', '#FFADAD']];
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DSHORT = ["א'", "ב'", "ג'", "ד'", "ה'", "ו'", "ש'"];
const UNITS = { 'יחידה': 'יחידות', 'פרוסה': 'פרוסות', 'חתיכה': 'חתיכות', 'כף': 'כפות', 'כפית': 'כפיות', 'כוס': 'כוסות', 'גביע': 'גביעים', 'קובייה': 'קוביות', 'עלה': 'עלים', 'חצי': 'חצאים' };
const plural = (u) => UNITS[u] || u || 'יחידות';
const I = {
  food: '<path d="M12 7c-2-2-7-2-7 4 0 5 3 10 5 10 1 0 1-.6 2-.6s1 .6 2 .6c2 0 5-5 5-10 0-6-5-6-7-4zM12 7c0-2 1-4 3-4"/>',
  meal: '<circle cx="12" cy="12" r="6"/><path d="M2.500 5v4M2.500 9v10M21.500 5v14"/>',
  week: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  fam: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.300.8 3.500 2.700 3.500 5.500"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', next: '<path d="M15 5l-7 7 7 7"/>', prev: '<path d="M9 5l7 7-7 7"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
};
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

/* ---------- dates ---------- */
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const weekStart = (s) => addDays(s, -parse(s).getDay());
const dm = (s) => { const d = parse(s); return `${d.getDate()}.${d.getMonth() + 1}`; };
const dayName = (s) => 'יום ' + DAYS[parse(s).getDay()];

/* ---------- state ---------- */
let backend; let unsubs = []; let ready = false;
const S = { user: null, family: null, members: [], error: null, foods: [], meals: [], plans: [], tab: 'week', day: iso(new Date()), view: 'day', mode: 'plan', q: '', open: readOpen(), sheets: [] };
function readOpen() { try { const a = JSON.parse(localStorage.getItem('platemate-open')); return Array.isArray(a) ? a : []; } catch { return []; } }
function setOpen(a) { S.open = a; try { localStorage.setItem('platemate-open', JSON.stringify(a)); } catch { /* storage unavailable */ } }
const food = (id) => S.foods.find((f) => f.id === id);
const meal = (id) => S.meals.find((m) => m.id === id);
const byName = (a, b) => a.name.localeCompare(b.name, 'he');
const match = (o, q) => q.trim().toLowerCase().split(/\s+/).every((w) => `${o.name} ${o.brand || ''}`.toLowerCase().includes(w));

/* ---------- nutrition ---------- */
const zero = () => ({ kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, missing: 0 });
const KEYS = ['kcal', 'protein', 'carbs', 'fat', 'fiber'];
function sum(list) { const t = zero(); list.forEach((n) => { KEYS.forEach((k) => { t[k] += n[k]; }); t.missing += n.missing; }); return t; }
function foodN(f, grams) { const t = zero(); if (!f) return t; KEYS.forEach((k) => { t[k] = (f[k] || 0) * (grams || 0) / 100; }); if (f.kcal == null) t.missing = 1; return t; }
const mealN = (m) => sum((m?.items || []).map((i) => foodN(food(i.foodId), i.grams)));
function entryN(e) {
  if (e.foodId) return foodN(food(e.foodId), e.grams);
  const n = mealN(meal(e.mealId)); KEYS.forEach((k) => { n[k] *= e.servings || 1; }); return n;
}
// Each day has up to two documents: the suggested menu ('plan') and what was really eaten ('real').
const planId = (d, m = S.mode) => `${S.user.uid}_${d}${m === 'real' ? '_real' : ''}`;
const plan = (d, m = S.mode) => S.plans.find((p) => p.id === planId(d, m));
const slot = (d, t, m = S.mode) => (plan(d, m)?.slots?.[t] || []).filter((e) => (e.foodId ? food(e.foodId) : meal(e.mealId)));
const hasDay = (d, m = S.mode) => TYPES.some(([t]) => slot(d, t, m).length);
const dayN = (d, m = S.mode) => sum(TYPES.flatMap(([t]) => slot(d, t, m).map(entryN)));
const minePlan = (p) => { const kind = p.kind === 'real' ? 'real' : 'plan'; return { ...p, kind, uid: S.user.uid, id: planId(p.date, kind) }; };

function macros(n) {
  const cal = [n.protein * 4, n.carbs * 4, n.fat * 9]; const all = cal[0] + cal[1] + cal[2];
  return `<div class="bar" aria-hidden="true">${all ? ['p', 'c', 'f'].map((c, i) => `<i class="${c}" style="width:${cal[i] / all * 100}%"></i>`).join('') : ''}</div>
  <div class="mac num"><span><i class="dot p"></i>חלבון ${fmt(n.protein)} ג׳</span><span><i class="dot c"></i>פחמימות ${fmt(n.carbs)} ג׳</span><span><i class="dot f"></i>שומן ${fmt(n.fat)} ג׳</span><span class="muted">סיבים ${fmt(n.fiber)} ג׳</span></div>
  ${n.missing ? '<p class="note" style="margin-top:8px">יש רכיב בלי ערכים, אז הסכום חלקי.</p>' : ''}`;
}
function amount(f, i) {
  const g = `${fmt(i.grams || 0)} ג׳`;
  return i.qty ? `${i.qty === 1 ? f.unitName || 'יחידה' : `${fmt(i.qty)} ${plural(f.unitName)}`} · ${g}` : g;
}
const defaultItem = (f) => { const grams = f.defaultGrams || f.unitGrams || 100; return { foodId: f.id, grams, qty: f.unitGrams ? r1(grams / f.unitGrams) : null }; };

/* ---------- saving ---------- */
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2800); }
const oops = () => toast('השמירה לא הצליחה. כדאי לבדוק חיבור ולנסות שוב.');
function save(coll, o) { S[coll] = [...S[coll].filter((x) => x.id !== o.id), o]; backend.put(coll, clone(o)).catch(oops); }
function remove(coll, id) { S[coll] = S[coll].filter((x) => x.id !== id); backend.del(coll, id).catch(oops); }
function savePlan(d, slots) { save('plans', { id: planId(d), uid: S.user.uid, date: d, kind: S.mode, slots }); }
function editSlots(d, fn) { const s = clone(plan(d)?.slots || {}); TYPES.forEach(([t]) => { s[t] ||= []; }); fn(s); savePlan(d, s); }

/* ---------- pages ---------- */
function render() {
  const app = $('#app');
  if (!ready) return;
  if (!S.user) {
    app.innerHTML = `<main class="login"><img src="${ICON}" alt=""><h1>PlateMate</h1><p class="muted">רכיבים, ארוחות ותפריט שבועי במקום אחד</p>
    ${S.error ? `<p class="err">${esc(S.error)}</p>` : ''}<button class="btn primary" data-a="signin">התחברות עם Google</button></main>`;
    renderSheet(); return;
  }
  const focus = document.activeElement?.id; const pos = document.activeElement?.selectionStart;
  app.innerHTML = `<main class="page">${{ foods: pageFoods, meals: pageMeals, week: pageWeek, family: pageFamily }[S.tab]()}</main>
  <nav class="tabbar">${[['foods', 'רכיבים', 'food'], ['meals', 'ארוחות', 'meal'], ['week', 'תפריט', 'week'], ['family', 'משפחה', 'fam']].map(([t, l, i]) => `<button class="tab ${S.tab === t ? 'on' : ''}" data-a="tab" data-t="${t}" ${S.tab === t ? 'aria-current="page"' : ''}><span>${ic(i)}</span>${l}</button>`).join('')}</nav>`;
  if (focus && !S.sheets.length) { const el = document.getElementById(focus); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* not a text field */ } } }
}
// My own ingredients that are counted by a unit show values per unit; everything else shows per 100 g.
function foodRow(f, a, extra = '') {
  const per = f.id && f.unitGrams > 0 ? f.unitGrams : 100; const n = foodN(f, per); const unit = per === f.unitGrams && f.id;
  return `<button class="item" data-a="${a}" data-id="${esc(f.id || '')}" ${extra}><span class="t"><b>${esc(f.name)}</b>${f.brand ? ` <span class="muted">${esc(f.brand)}</span>` : ''}<br><span class="small muted num">${f.kcal == null ? 'חסרים ערכים' : `חלבון ${fmt(n.protein)} · פחמימות ${fmt(n.carbs)} · שומן ${fmt(n.fat)}`}</span></span><span class="kc num">${f.kcal == null ? '?' : kc(n.kcal)}<small>קק״ל ${unit ? `ל${esc(f.unitName || 'יחידה')}` : 'ל-100 ג׳'}</small>${unit ? `<small>${fmt(f.unitGrams)} ג׳</small>` : ''}</span></button>`;
}
const mealRow = (m, a, extra = '') => `<button class="item" data-a="${a}" data-id="${esc(m.id)}" ${extra}><span class="t"><b>${esc(m.name)}</b><br><span class="small muted">${m.items.map((i) => food(i.foodId)?.name).filter(Boolean).map(esc).join(', ') || 'אין רכיבים'}</span></span><span class="kc num">${kc(mealN(m).kcal)}<small>קק״ל</small></span></button>`;
const none = (t, p, btn) => `<div class="card empty"><img src="${ICON}" alt=""><h2>${t}</h2><p class="muted">${p}</p>${btn}</div>`;

function foodList() {
  const l = S.foods.filter((f) => match(f, S.q)).sort(byName);
  if (!l.length) return '<p class="center muted">לא נמצא רכיב בשם הזה.</p>';
  const searching = !!S.q.trim();
  return CATS.map(([c, label, color]) => {
    const fs = l.filter((f) => catOf(f) === c); if (!fs.length) return '';
    const on = searching || S.open.includes(c);
    return `<section class="card acc"><h2><button id="acc-${c}" data-a="acc" data-c="${c}" aria-expanded="${on}" aria-controls="accb-${c}" ${searching ? 'disabled' : ''}><i class="dot" style="background:${color}"></i><span>${label}</span><small class="num">${fs.length}</small>${searching ? '' : ic('down')}</button></h2><div id="accb-${c}" ${on ? '' : 'hidden'}>${on ? fs.map((f) => foodRow(f, 'edit-food')).join('') : ''}</div></section>`;
  }).join('');
}
function pageFoods() {
  return `<div class="head"><h1>רכיבים</h1><button class="btn primary" data-a="new-food">${ic('plus')}רכיב חדש</button></div>
  ${S.foods.length ? `<input id="q" class="search" type="search" placeholder="חיפוש ברכיבים שלי" aria-label="חיפוש ברכיבים שלי" value="${esc(S.q)}"><div id="food-list">${foodList()}</div>`
    : none('המאגר עוד ריק', 'מזינים רכיב פעם אחת עם הערכים שלו, והוא נשמר לכל הארוחות.', '<button class="btn primary" data-a="new-food">הוספת רכיב ראשון</button>')}`;
}
function pageMeals() {
  const head = `<div class="head"><h1>ארוחות</h1><button class="btn primary" data-a="new-meal">${ic('plus')}ארוחה חדשה</button></div>`;
  if (!S.meals.length) return head + none('עוד אין ארוחות', 'ארוחה היא שילוב קבוע של רכיבים, עם הכמות של כל אחד.', '<button class="btn primary" data-a="new-meal">הרכבת ארוחה</button>');
  return head + TYPES.map(([t, l, c]) => {
    const ms = S.meals.filter((m) => m.type === t).sort(byName);
    return ms.length ? `<div class="group"><i class="dot" style="background:${c}"></i><h2>${l}</h2></div><div class="card" style="padding-block:2px">${ms.map((m) => mealRow(m, 'edit-meal')).join('')}</div>` : '';
  }).join('');
}
const entryName = (e) => (e.foodId ? food(e.foodId) : meal(e.mealId))?.name || '';
const entrySub = (e) => (e.foodId ? amount(food(e.foodId), e) : e.servings && e.servings !== 1 ? `${fmt(e.servings)} מנות` : meal(e.mealId).items.map((i) => food(i.foodId)?.name).filter(Boolean).join(', '));
function pageWeek() {
  const ws = weekStart(S.day); const days = DAYS.map((_, i) => addDays(ws, i)); const today = iso(new Date());
  const totals = days.map((d) => dayN(d)); const filled = totals.filter((n, i) => hasDay(days[i])); const real = S.mode === 'real';
  const nav = `<div class="head"><h1>התפריט שלי</h1>${ws !== weekStart(today) ? '<button class="btn" data-a="today">השבוע</button>' : ''}</div>
  <div class="seg mode ${S.mode}" role="group" aria-label="סוג התפריט">${[['plan', 'מוצע'], ['real', 'בפועל']].map(([m, l]) => `<button class="${S.mode === m ? 'on' : ''}" aria-pressed="${S.mode === m}" data-a="mode" data-v="${m}">${l}</button>`).join('')}</div>
  <div class="weeknav"><button class="icon" data-a="week" data-n="-7" aria-label="שבוע קודם">${ic('prev')}</button><b class="num"><bdi>${dm(ws)}</bdi> עד <bdi>${dm(days[6])}</bdi></b><button class="icon" data-a="week" data-n="7" aria-label="שבוע הבא">${ic('next')}</button></div>
  <div class="seg"><button class="${S.view === 'day' ? 'on' : ''}" data-a="view" data-v="day">יום</button><button class="${S.view === 'week' ? 'on' : ''}" data-a="view" data-v="week">כל השבוע</button></div>`;
  const prevHas = !real && days.some((d) => hasDay(addDays(d, -7)));
  const copyWeek = !filled.length && prevHas ? '<button class="btn" data-a="copy-week">העתקת השבוע הקודם</button>' : '';
  if (S.view === 'week') {
    return nav + (filled.length ? `<p class="center muted num" style="margin-bottom:12px">ממוצע ליום ${real ? 'שנרשם' : 'מתוכנן'}: <b>${kc(sum(filled).kcal / filled.length)} קק״ל</b>, חלבון ${fmt(sum(filled).protein / filled.length)} ג׳</p>` : '')
    + days.map((d, i) => `<section class="card wk"><header><button data-a="day" data-d="${d}">${dayName(d)} <span class="muted num">${dm(d)}</span></button><span class="kc num">${totals[i].kcal ? `${kc(totals[i].kcal)}<small>קק״ל</small>` : ''}</span></header>
      ${hasDay(d) ? `<dl>${TYPES.filter(([t]) => slot(d, t).length).map(([t, l]) => `<dt>${l}</dt><dd>${slot(d, t).map((e) => esc(entryName(e))).join(' + ')}</dd>`).join('')}</dl>` : `<button class="btn plain" data-a="day" data-d="${d}">${real ? 'רישום מה שאכלתי' : 'תכנון היום הזה'}</button>`}</section>`).join('')
    + `<div class="actions">${copyWeek}</div>`;
  }
  const n = dayN(S.day); const has = hasDay(S.day);
  const names = (es) => es.map(entryName).join(' + '); const left = real && TYPES.some(([t]) => !slot(S.day, t).length && slot(S.day, t, 'plan').length);
  const hint = (t, es) => { const ps = real && !es.length ? slot(S.day, t, 'plan') : []; if (!ps.length) return ''; return `<div class="hint"><span class="small muted">מוצע: ${esc(names(ps))}</span><button class="btn" data-a="ate" data-t="${t}">אכלתי את זה</button></div>`; };
  return nav + `<div class="days">${days.map((d, i) => `<button class="day ${d === S.day ? 'on' : ''} ${d === today ? 'today' : ''}" data-a="day" data-d="${d}" aria-label="${dayName(d)} ${dm(d)}" ${d === S.day ? 'aria-current="date"' : ''}><small>${DSHORT[i]}</small><b class="num">${parse(d).getDate()}</b><small class="num">${totals[i].kcal ? kc(totals[i].kcal) : '·'}</small></button>`).join('')}</div>
  <section class="card total ${S.mode}"><div class="row"><h2>${dayName(S.day)}</h2><div class="num"><span class="big">${kc(n.kcal)}</span> קק״ל</div></div>${macros(n)}</section>
  ${left ? '<button class="btn wide" style="margin-bottom:12px" data-a="ate-all">אכלתי הכול לפי המוצע</button>' : ''}
  ${TYPES.map(([t, l, c]) => { const es = slot(S.day, t); return `<section class="card slot"><header><i class="dot" style="background:${c}"></i><h3>${l}</h3>${es.length ? `<span class="muted num">${kc(sum(es.map(entryN)).kcal)} קק״ל</span>` : ''}<button class="icon" data-a="add-entry" data-t="${t}" aria-label="הוספה ל${l}">${ic('plus')}</button></header>
    ${es.map((e) => `<button class="item" data-a="edit-entry" data-t="${t}" data-k="${esc(e.k)}"><span class="t"><b>${esc(entryName(e))}</b><br><span class="small muted num">${esc(entrySub(e))}</span></span><span class="num">${kc(entryN(e).kcal)}</span></button>`).join('')}${hint(t, es)}</section>`; }).join('')}
  <div class="actions">${has && !real ? '<button class="btn" data-a="copy-day">העתקת היום לימים אחרים</button>' : ''}${copyWeek}</div>`;
}
function pageFamily() {
  const fb = backend.mode === 'firebase';
  return `<div class="head"><h1>משפחה</h1></div>` + (fb ? `<section class="card"><h2>${esc(S.family?.name)}</h2><p class="small muted">הרכיבים והארוחות משותפים. לכל אחד תפריט שבועי משלו.</p>
    ${S.members.map((m) => `<div class="member">${/^https:\/\//.test(m.photoURL || '') ? `<img src="${esc(m.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<span class="av">${esc((m.displayName || '?')[0])}</span>`}<div><b>${esc(m.displayName || 'בן משפחה')}</b><br><span class="small muted">${esc(m.email || '')}</span></div></div>`).join('')}
    <div class="actions"><button class="btn primary" data-a="invite">הזמנת בן משפחה</button>${S.family?.ownerUid === S.user.uid ? '<button class="btn" data-a="rename">שינוי שם</button>' : ''}${S.members.length > 1 ? '<button class="btn" data-a="leave">יציאה מהמשפחה</button>' : ''}</div></section>`
    : `<section class="card"><h2>התחברות ושיתוף</h2><p style="margin-top:6px">כניסה עם Google והזמנת בני משפחה בקישור ייפתחו כשהאפליקציה תחובר ל-Firebase. ${backend.mode === 'artifact' ? 'בינתיים הכול נשמר בחשבון Claude שלך.' : 'בינתיים הכול נשמר רק בדפדפן הזה.'}</p></section>`)
  + `<section class="card"><h2>גיבוי</h2><p class="muted" style="margin:6px 0 12px">העתקה של כל הרכיבים, הארוחות והתפריטים, כדי לשמור או להעביר לגרסה אחרת של האפליקציה.</p><div class="actions"><button class="btn" data-a="export">העתקת גיבוי</button><button class="btn" data-a="open" data-s="import">טעינת גיבוי</button></div></section>`
  + (fb ? `<button class="btn plain" data-a="signout">התנתקות מ-${esc(S.user.email)}</button>` : '');
}

/* ---------- sheets (a stack; every entry is plain data) ---------- */
const top = () => S.sheets[S.sheets.length - 1];
function open(s) { S.sheets.push(s); renderSheet(true); }
function close() { S.sheets.pop(); renderSheet(true); render(); }
let returnFocus = null;
function renderSheet(fresh) {
  const root = $('#sheet'); const s = top();
  document.body.style.overflow = s ? 'hidden' : '';
  if (!s) { root.innerHTML = ''; returnFocus?.isConnected && returnFocus.focus(); returnFocus = null; return; }
  const scroll = fresh ? 0 : $('.body', root)?.scrollTop || 0;
  const v = SHEETS[s.type](s);
  root.innerHTML = `<div class="ov" data-a="ov"><section class="sh ${v.tall ? 'tall' : ''}" role="dialog" aria-modal="true" aria-label="${esc(v.title)}" tabindex="-1"><header><h2>${esc(v.title)}</h2>${v.head || ''}<button class="icon" data-a="close" aria-label="סגירה">${ic('x')}</button></header><div class="body">${v.body}</div>${v.foot ? `<footer>${v.foot}</footer>` : ''}</section></div>`;
  $('.body', root).scrollTop = scroll;
  if (fresh) $('.sh', root).focus({ preventScroll: true });
}
const fld = (l, k, d, a = '') => `<label>${l}<input id="f-${k}" data-f="${k}" value="${esc(d[k] ?? '')}" ${a}></label>`;
const NUM = 'inputmode="decimal" autocomplete="off"';
const blankFood = (name = '') => ({ name, brand: '', base: '100', kcal: '', protein: '', carbs: '', fat: '', fiber: '', unitName: 'יחידה', unitGrams: '', defaultGrams: '', source: '', cat: '' });
const draftFood = (f) => ({ ...blankFood(), ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v ?? ''])), base: '100' });
const online = () => backend.mode !== 'artifact';

function foundHtml(s) {
  const q = s.q.trim();
  const l = q.length > 1 ? CATALOG.map((f, i) => ({ f, i })).filter(({ f }) => match(f, q)).slice(0, 12) : [];
  const row = (f, src, i) => foodRow(f, 'use-found', `data-src="${src}" data-i="${i}"`);
  return `${l.length ? `<h3>מהרשימה המוכנה</h3><div class="card" style="padding-block:2px;margin-top:6px">${l.map(({ f, i }) => row(f, 'cat', i)).join('')}</div>` : ''}
  ${online() && q.length > 1 ? (s.busy ? '<p class="center muted">מחפש באינטרנט…</p>' : s.found && s.foundQ === q ? `<h3>מהאינטרנט</h3>${s.found.length ? `<div class="card" style="padding-block:2px;margin-top:6px">${s.found.map((f, i) => row(f, 'web', i)).join('')}</div>` : '<p class="muted">לא נמצא מוצר כזה במאגר. אפשר להזין ידנית.</p>'}` : `${s.err ? `<p class="err" style="margin-bottom:10px">${esc(s.err)}</p>` : ''}<button class="btn wide" data-a="web">חיפוש מוצר באינטרנט</button>`) : ''}
  ${!online() && q.length > 1 && !l.length ? '<p class="muted">לא נמצא ברשימה המוכנה. אפשר להזין ידנית מהאריזה.</p>' : ''}`;
}
const pickFoods = (s) => { const l = S.foods.filter((f) => match(f, s.q)).sort(byName); return `${l.length ? `<div class="pick">${l.map((f) => foodRow(f, 'pick-food')).join('')}</div>` : `<p class="muted center" style="margin:14px 0">${S.foods.length ? 'לא נמצא רכיב בשם הזה.' : 'המאגר עוד ריק.'}</p>`}<button class="btn wide" data-a="new-food">${ic('plus')}${s.q.trim() ? `רכיב חדש: ${esc(s.q.trim())}` : 'רכיב חדש'}</button>`; };
const pickMeals = (s) => { const l = S.meals.filter((m) => match(m, s.q)).sort((a, b) => (b.type === s.slot) - (a.type === s.slot) || byName(a, b)); return `${l.length ? `<div class="pick">${l.map((m) => mealRow(m, 'pick-meal')).join('')}</div>` : `<p class="muted center" style="margin:14px 0">${S.meals.length ? 'לא נמצאה ארוחה בשם הזה.' : 'עוד אין ארוחות במאגר.'}</p>`}<button class="btn wide" data-a="new-meal" data-t="${s.slot}">${ic('plus')}ארוחה חדשה</button>`; };
const mealTotal = (d) => { const n = mealN({ items: d.items.map((i) => ({ ...i, grams: num(i.grams) || 0 })) }); return `<div class="total" style="background:none"><div class="row" style="margin-bottom:8px"><b>סך הכול</b><div class="num"><span class="big" style="font-size:30px">${kc(n.kcal)}</span> קק״ל</div></div>${macros(n)}</div>`; };
function checkFood(d) {
  const v = Object.fromEntries(KEYS.map((k) => [k, num(d[k])])); const est = (v.protein || 0) * 4 + (v.carbs || 0) * 4 + (v.fat || 0) * 9;
  if (v.kcal == null || v.protein == null || v.carbs == null || v.fat == null || KEYS.some((k) => Number.isNaN(v[k]))) return '';
  return Math.abs(est - v.kcal) > Math.max(35, v.kcal * 0.3) ? `<p class="note">לפי החלבון, הפחמימות והשומן יוצא בערך ${kc(est)} קק״ל. כדאי לבדוק שלא נפלה טעות.</p>` : '';
}

const SHEETS = {
  find: (s) => ({ title: 'רכיב חדש', tall: true,
    body: `<input id="sq" class="search" type="search" placeholder="${online() ? 'שם המוצר או ברקוד' : 'שם הרכיב'}" aria-label="חיפוש רכיב" value="${esc(s.q)}"><div id="found">${foundHtml(s)}</div>`,
    foot: '<button class="btn wide" data-a="manual">הזנה ידנית</button>' }),
  food: (s) => { const d = s.d; return { title: d.id ? 'עריכת רכיב' : 'פרטי הרכיב', tall: true, head: d.id ? `<button class="icon" data-a="del-food" aria-label="מחיקת הרכיב">${ic('del')}</button>` : '',
    body: `<div class="stackv">${s.err ? `<p class="err">${esc(s.err)}</p>` : ''}${d.source && !d.id ? `<p class="note">המקור: ${esc(d.source)}. כדאי להשוות לאריזה לפני ששומרים.</p>` : ''}
    <div class="grid2">${fld('שם', 'name', d)}${fld('חברה (לא חובה)', 'brand', d)}</div>
    <label>סוג<select id="f-cat" data-f="cat">${CATS.map(([c, l]) => `<option value="${c}" ${c === (d.cat || guessCat(d.name)) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${fld('הערכים הם לכל כמה גרם?', 'base', d, NUM)}
    <div class="grid2">${fld('קלוריות', 'kcal', d, NUM)}${fld('חלבון (ג׳)', 'protein', d, NUM)}${fld('פחמימות (ג׳)', 'carbs', d, NUM)}${fld('שומן (ג׳)', 'fat', d, NUM)}${fld('סיבים (ג׳)', 'fiber', d, NUM)}</div>
    <div id="chk">${checkFood(d)}</div>
    <div class="grid2"><label>נספר לפי<select id="f-unitName" data-f="unitName">${Object.keys(UNITS).map((u) => `<option ${u === d.unitName ? 'selected' : ''}>${u}</option>`).join('')}</select></label>${fld('משקל של אחת (ג׳)', 'unitGrams', d, NUM + ' placeholder="לא חובה"')}</div>
    ${fld('הכמות הרגילה שלי (ג׳)', 'defaultGrams', d, NUM + ' placeholder="לא חובה"')}</div>`,
    foot: '<button class="btn primary wide" data-a="save-food">שמירה</button>' }; },
  meal: (s) => { const d = s.d; return { title: d.id ? 'עריכת ארוחה' : 'ארוחה חדשה', tall: true, head: d.id ? `<button class="btn plain" data-a="dup-meal">שכפול</button><button class="icon" data-a="del-meal" aria-label="מחיקת הארוחה">${ic('del')}</button>` : '',
    body: `${s.err ? `<p class="err" style="margin-bottom:12px">${esc(s.err)}</p>` : ''}<div class="grid2" style="margin-bottom:14px">${fld('שם הארוחה', 'name', d)}<label>סוג<select id="f-type" data-f="type">${TYPES.map(([t, l]) => `<option value="${t}" ${t === d.type ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    ${d.items.map((i, x) => { const f = food(i.foodId); return f ? `<div class="card mi"><div class="top"><b>${esc(f.name)}</b><button class="icon" data-a="rm-item" data-x="${x}" aria-label="הסרת ${esc(f.name)}">${ic('x')}</button></div><div class="q"><label>${plural(f.unitName)}<input id="q-${x}" data-x="${x}" data-m="qty" ${NUM} value="${esc(i.qty ?? '')}"></label><label>גרם<input id="g-${x}" data-x="${x}" data-m="grams" ${NUM} value="${esc(i.grams ?? '')}"></label><span class="kc num"><span id="k-${x}">${kc(foodN(f, num(i.grams) || 0).kcal)}</span><small>קק״ל</small></span></div></div>` : ''; }).join('')}
    <button class="btn wide" data-a="open" data-s="pickFood">${ic('plus')}הוספת רכיב</button>`,
    foot: `<div id="mt">${mealTotal(d)}</div><button class="btn primary wide" style="margin-top:12px" data-a="save-meal">שמירת הארוחה</button>` }; },
  pickFood: (s) => ({ title: 'בחירת רכיב', tall: true, body: `<input id="pq" class="search" type="search" placeholder="חיפוש" aria-label="חיפוש רכיב" value="${esc(s.q || '')}"><div id="pl">${pickFoods({ ...s, q: s.q || '' })}</div>` }),
  entry: (s) => ({ title: `הוספה ל${TYPES.find(([t]) => t === s.slot)[1]}, ${dayName(s.day)}`, tall: true,
    body: `<div class="seg"><button class="${s.kind === 'meal' ? 'on' : ''}" data-a="kind" data-v="meal">ארוחות</button><button class="${s.kind === 'food' ? 'on' : ''}" data-a="kind" data-v="food">רכיב בודד</button></div><input id="pq" class="search" type="search" placeholder="חיפוש" aria-label="חיפוש" value="${esc(s.q)}"><div id="pl">${s.kind === 'meal' ? pickMeals(s) : pickFoods(s)}</div>` }),
  portion: (s) => { const e = s.e; const f = e.foodId && food(e.foodId); const n = entryN({ ...e, grams: num(e.grams) || 0 }); return { title: entryName(e),
    body: f ? `<div class="grid2">${`<label>${plural(f.unitName)}<input id="e-qty" data-e="qty" ${NUM} value="${esc(e.qty ?? '')}"></label><label>גרם<input id="e-grams" data-e="grams" ${NUM} value="${esc(e.grams ?? '')}"></label>`}</div><div id="en" style="margin-top:14px"><p class="num center"><b>${kc(n.kcal)} קק״ל</b></p></div>`
      : `<p class="center muted">כמה מנות?</p><div class="stepper" style="margin:10px 0 14px"><button data-a="serv" data-n="0.5" aria-label="עוד חצי מנה">+</button><b class="num">${fmt(e.servings || 1)}</b><button data-a="serv" data-n="-0.5" aria-label="פחות חצי מנה">−</button></div><p class="num center" style="margin-bottom:12px"><b>${kc(n.kcal)} קק״ל</b></p>${macros(n)}`,
    foot: `<div class="grid2"><button class="btn" data-a="rm-entry">הסרה מהתפריט</button><button class="btn primary" data-a="save-entry">שמירה</button></div>${f ? '' : '<button class="btn plain wide" data-a="edit-meal" data-id="' + esc(e.mealId) + '">עריכת הארוחה עצמה</button>'}` }; },
  copyDay: (s) => { const ws = weekStart(S.day); return { title: `העתקת ${dayName(S.day)}`, body: `<p style="margin-bottom:12px">לאילו ימים להעתיק? מה שמתוכנן בהם יוחלף.</p><div class="chips">${DAYS.map((_, i) => addDays(ws, i)).filter((d) => d !== S.day).map((d) => `<button class="chip ${s.to.includes(d) ? 'on' : ''}" aria-pressed="${s.to.includes(d)}" data-a="copy-to" data-d="${d}">${DAYS[parse(d).getDay()]}</button>`).join('')}</div>`, foot: `<button class="btn primary wide" data-a="do-copy" ${s.to.length ? '' : 'disabled'}>העתקה</button>` }; },
  confirm: (s) => ({ title: s.title, body: `<p>${esc(s.text)}</p>`, foot: `<div class="grid2"><button class="btn" data-a="close">ביטול</button><button class="btn ${s.danger ? 'danger' : 'primary'}" data-a="yes">${esc(s.yes)}</button></div>` }),
  text: (s) => ({ title: s.title, body: `${s.note ? `<p style="margin-bottom:10px">${esc(s.note)}</p>` : ''}<textarea id="tx" rows="5" readonly dir="ltr">${esc(s.text)}</textarea>${s.share ? `<div class="actions" style="margin-top:12px"><button class="btn primary" data-a="copy-text">העתקת הקישור</button>${navigator.share ? '<button class="btn" data-a="share">שיתוף</button>' : ''}<a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('הצטרפות למשפחה שלי ב"PlateMate": ' + s.text)}">WhatsApp</a></div>` : ''}` }),
  import: (s) => ({ title: 'טעינת גיבוי', body: `${s.err ? `<p class="err" style="margin-bottom:10px">${esc(s.err)}</p>` : ''}<p style="margin-bottom:10px">מדביקים כאן את הטקסט של הגיבוי. פריטים קיימים עם אותו מזהה יתעדכנו, והשאר יישארו.</p><textarea id="imp" data-raw="text" rows="7" dir="ltr" aria-label="טקסט הגיבוי">${esc(s.text || '')}</textarea>`, foot: '<button class="btn primary wide" data-a="do-import">טעינה</button>' }),
  rename: (s) => ({ title: 'שם המשפחה', body: `<input id="rn" data-raw="text" aria-label="שם המשפחה" value="${esc(s.text)}">`, foot: '<button class="btn primary wide" data-a="do-rename">שמירה</button>' }),
};

/* ---------- actions ---------- */
function addToMeal(f) { const m = S.sheets.findLast((s) => s.type === 'meal'); m.d.items.push(defaultItem(f)); }
function addEntry(e) {
  const s = S.sheets.findLast((x) => x.type === 'entry');
  editSlots(s.day, (sl) => sl[s.slot].push({ k: newId(), ...e }));
  S.sheets = []; renderSheet(); render(); toast('נוסף לתפריט');
}
// After a food / meal is saved: go back to whoever asked for it.
function afterSave(kind, o) {
  while (top() && ['find', 'food'].includes(top().type) && kind === 'food') S.sheets.pop();
  if (kind === 'meal') S.sheets.pop();
  const t = top();
  if (kind === 'food' && t?.type === 'pickFood') { S.sheets.pop(); addToMeal(o); } else if (t?.type === 'entry') { addEntry(kind === 'food' ? defaultItem(o) : { mealId: o.id, servings: 1 }); return; }
  renderSheet(true); render(); toast('נשמר');
}
// If a piece's weight was not known and both were typed, remember it on the ingredient.
function learnUnit(i) { const f = food(i.foodId); if (f && !f.unitGrams && i.qty > 0 && i.grams > 0) save('foods', { ...f, unitGrams: r2(i.grams / i.qty) }); }
function linkAmount(o, key, val, f) {
  o[key] = val; const v = num(val);
  if (!f.unitGrams || v == null || Number.isNaN(v)) return null;
  const other = key === 'qty' ? 'grams' : 'qty'; o[other] = r1(key === 'qty' ? v * f.unitGrams : v / f.unitGrams); return other;
}
const cleanItem = (i) => ({ ...i, grams: num(i.grams), qty: num(i.qty) || null });
const badItem = (i) => !(i.grams > 0) || Number.isNaN(i.qty);

// Copy the suggested entries of these meals into what was really eaten.
function ate(ts) { editSlots(S.day, (sl) => ts.forEach((t) => { sl[t] = slot(S.day, t, 'plan').map((e) => ({ ...clone(e), k: newId() })); })); render(); }

const YES = {
  delFood({ id }) {
    S.meals.filter((m) => m.items.some((i) => i.foodId === id)).forEach((m) => save('meals', { ...m, items: m.items.filter((i) => i.foodId !== id) }));
    remove('foods', id); S.sheets = [];
  },
  delMeal({ id }) { remove('meals', id); S.sheets = []; },
  copyWeek() { const ws = weekStart(S.day); for (let i = 0; i < 7; i++) { const d = addDays(ws, i); const p = plan(addDays(d, -7)); if (p) savePlan(d, clone(p.slots)); } },
  signout() { stop(); backend.signOut(); },
  async move() {
    const d = localData();
    try {
      d.plans = d.plans.map(minePlan).filter((p) => !plan(p.date, p.kind));
      for (const c of LOCAL) await backend.putMany(c, d[c]);
      LOCAL.forEach((c) => localStorage.removeItem('myplate-' + c)); toast('הנתונים הועברו לחשבון');
    } catch { oops(); }
  },
  leave() { backend.leaveFamily().catch(oops); },
  async join({ token }) {
    const mine = { foods: S.foods, meals: S.meals, plans: S.plans.filter((p) => p.uid === S.user.uid) };
    try { await backend.acceptInvite(token); for (const c of Object.keys(mine)) await backend.putMany(c, mine[c]); location.replace('/'); } catch (e) { toast(e.message || 'ההצטרפות לא הצליחה'); }
  },
};
const ACT = {
  tab(d) { S.tab = d.t; render(); scrollTo(0, 0); },
  day(d) { S.day = d.d; S.view = 'day'; render(); scrollTo(0, 0); }, acc(d) { setOpen(S.open.includes(d.c) ? S.open.filter((c) => c !== d.c) : [...S.open, d.c]); $('#food-list').innerHTML = foodList(); $('#acc-' + d.c)?.focus({ preventScroll: true }); },
  view(d) { S.view = d.v; render(); },
  mode(d) { S.mode = d.v; render(); },
  ate(d) { ate([d.t]); toast('נרשם'); }, 'ate-all'() { ate(TYPES.map(([t]) => t).filter((t) => !slot(S.day, t).length)); toast('היום נרשם לפי המוצע'); },
  week(d) { S.day = addDays(S.day, +d.n); render(); }, today() { S.day = iso(new Date()); render(); },
  reload() { location.reload(); }, close, open(d) { open({ type: d.s, q: '' }); },
  'new-food'() { open({ type: 'find', q: top()?.q || '' }); },
  manual() { open({ type: 'food', d: blankFood(top().q.trim()) }); },
  'use-found'(d) { open({ type: 'food', d: draftFood(d.src === 'cat' ? CATALOG[d.i] : top().found[d.i]) }); },
  async web() {
    const s = top(); const q = s.q.trim(); s.busy = true; s.err = ''; paintFound(s);
    try {
      const r = await fetch('/api/food?q=' + encodeURIComponent(q)); const j = await r.json();
      if (!r.ok) throw new Error(j.error); s.found = j.foods; s.foundQ = q;
    } catch { s.err = 'החיפוש באינטרנט לא עבד כרגע. אפשר לנסות שוב או להזין ידנית.'; }
    s.busy = false; paintFound(s);
  },
  'edit-food'(d) { open({ type: 'food', d: draftFood(food(d.id)) }); },
  'save-food'() {
    const s = top(); const d = s.d; const v = Object.fromEntries([...KEYS, 'unitGrams', 'defaultGrams', 'base'].map((k) => [k, num(d[k])]));
    if (!d.name.trim()) s.err = 'חסר שם לרכיב.'; else if (Object.values(v).some(Number.isNaN)) s.err = 'אחד הערכים אינו מספר תקין.'; else if (!v.base) s.err = 'צריך למלא לכל כמה גרם הערכים.'; else s.err = '';
    if (s.err) { renderSheet(true); return; }
    const o = { id: d.id || newId(), name: d.name.trim(), brand: d.brand.trim(), unitName: d.unitName, unitGrams: v.unitGrams || null, defaultGrams: v.defaultGrams || null, source: d.source || '', cat: d.cat || guessCat(d.name) };
    KEYS.forEach((k) => { o[k] = v[k] == null ? null : r2(v[k] * 100 / v.base); });
    if (!S.open.includes(o.cat)) setOpen([...S.open, o.cat]);
    save('foods', o); afterSave('food', o);
  },
  'del-food'() { const { id, name } = top().d; const n = S.meals.filter((m) => m.items.some((i) => i.foodId === id)).length; open({ type: 'confirm', title: 'מחיקת רכיב', text: `למחוק את ${name}?` + (n ? ` הוא יוסר גם מ${n === 1 ? 'ארוחה אחת' : `-${n} ארוחות`} ומהתפריט.` : ' הוא יוסר גם מהתפריט.'), yes: 'מחיקה', danger: true, fn: 'delFood', arg: { id } }); },
  'new-meal'(d) { open({ type: 'meal', d: { name: '', type: d.t || 'breakfast', items: [] } }); },
  'edit-meal'(d) { S.sheets = S.sheets.filter((s) => s.type !== 'portion'); open({ type: 'meal', d: clone(meal(d.id)) }); },
  'rm-item'(d) { top().d.items.splice(+d.x, 1); renderSheet(); },
  'save-meal'() {
    const s = top(); const items = s.d.items.filter((i) => food(i.foodId)).map(cleanItem);
    s.err = !s.d.name.trim() ? 'חסר שם לארוחה.' : !items.length ? 'צריך להוסיף לפחות רכיב אחד.' : items.some(badItem) ? 'לכל רכיב צריך משקל בגרמים.' : '';
    if (s.err) { renderSheet(true); return; }
    items.forEach(learnUnit); const o = { ...s.d, id: s.d.id || newId(), name: s.d.name.trim(), items };
    save('meals', o); afterSave('meal', o);
  },
  'dup-meal'() { const d = clone(top().d); delete d.id; d.name += ' (עותק)'; S.sheets.pop(); open({ type: 'meal', d }); },
  'del-meal'() { const { id, name } = top().d; open({ type: 'confirm', title: 'מחיקת ארוחה', text: `למחוק את ${name}? היא תוסר גם מהתפריט.`, yes: 'מחיקה', danger: true, fn: 'delMeal', arg: { id } }); },
  'pick-food'(d) { const f = food(d.id); if (top().type === 'entry') { addEntry(defaultItem(f)); return; } S.sheets.pop(); addToMeal(f); renderSheet(); const b = $('#sheet .body'); b.scrollTop = b.scrollHeight; },
  'pick-meal'(d) { addEntry({ mealId: d.id, servings: 1 }); },
  'add-entry'(d) { open({ type: 'entry', day: S.day, slot: d.t, kind: 'meal', q: '' }); },
  kind(d) { top().kind = d.v; renderSheet(); },
  'edit-entry'(d) { open({ type: 'portion', day: S.day, slot: d.t, e: clone(slot(S.day, d.t).find((e) => e.k === d.k)) }); },
  serv(d) { const e = top().e; e.servings = Math.max(0.5, (e.servings || 1) + +d.n); renderSheet(); },
  'save-entry'() { const s = top(); let e = s.e; if (e.foodId) { e = cleanItem(e); if (badItem(e)) { toast('צריך משקל בגרמים'); return; } learnUnit(e); } editSlots(s.day, (sl) => { sl[s.slot] = sl[s.slot].map((x) => (x.k === e.k ? e : x)); }); close(); },
  'rm-entry'() { const s = top(); editSlots(s.day, (sl) => { sl[s.slot] = sl[s.slot].filter((x) => x.k !== s.e.k); }); close(); },
  'copy-day'() { open({ type: 'copyDay', to: [] }); },
  'copy-to'(d) { const s = top(); s.to = s.to.includes(d.d) ? s.to.filter((x) => x !== d.d) : [...s.to, d.d]; renderSheet(); },
  'do-copy'() { const src = plan(S.day).slots; top().to.forEach((d) => savePlan(d, clone(src))); close(); toast('הועתק'); },
  'copy-week'() { YES.copyWeek(); render(); toast('השבוע הקודם הועתק'); },
  yes() { const s = S.sheets.pop(); YES[s.fn](s.arg || {}); renderSheet(true); render(); },
  async export() {
    const text = JSON.stringify({ app: 'myplate', v: 1, foods: S.foods, meals: S.meals, plans: S.plans.filter((p) => p.uid === S.user.uid) });
    try { await navigator.clipboard.writeText(text); toast('הגיבוי הועתק'); } catch { open({ type: 'text', title: 'גיבוי', note: 'ההעתקה האוטומטית נחסמה. אפשר לסמן ולהעתיק מכאן:', text }); }
  },
  async 'do-import'() {
    const s = top();
    try {
      const j = JSON.parse(s.text || ''); if (j.app !== 'myplate') throw 0;
      const ok = (a) => (Array.isArray(a) ? a.filter((x) => x && typeof x.id === 'string' && !x.id.includes('/')) : []);
      const data = { foods: ok(j.foods).filter((f) => f.name), meals: ok(j.meals).filter((m) => m.name && Array.isArray(m.items)), plans: ok(j.plans).filter((p) => p.date && p.slots).map(minePlan) };
      for (const c of Object.keys(data)) { const ids = new Set(data[c].map((x) => x.id)); S[c] = [...S[c].filter((x) => !ids.has(x.id)), ...data[c]]; await backend.putMany(c, data[c]); }
      close(); toast(`נטענו ${data.foods.length} רכיבים ו-${data.meals.length} ארוחות`);
    } catch { s.err = 'הטקסט הזה אינו גיבוי תקין של האפליקציה, או שהשמירה נכשלה.'; renderSheet(); }
  },
  async signin() { try { S.error = null; await backend.signIn(); } catch (e) { if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return; S.error = 'ההתחברות נכשלה: ' + (e.code || e.message); render(); } },
  signout() { open({ type: 'confirm', title: 'התנתקות', text: 'להתנתק מהחשבון?', yes: 'התנתקות', fn: 'signout' }); },
  leave() { open({ type: 'confirm', title: 'יציאה מהמשפחה', text: 'אחרי היציאה הרכיבים והארוחות המשותפים לא יהיו זמינים לך. כדאי להעתיק גיבוי קודם.', yes: 'יציאה', danger: true, fn: 'leave' }); },
  async invite() { try { open({ type: 'text', title: 'הזמנת בן משפחה', note: 'הקישור תקף לשבוע ולאדם אחד.', text: await backend.createInvite(), share: true }); } catch { toast('לא הצלחנו ליצור קישור'); } },
  async 'copy-text'() { try { await navigator.clipboard.writeText(top().text); toast('הקישור הועתק'); } catch { $('#tx').select(); } },
  share() { navigator.share({ title: 'PlateMate', url: top().text }).catch(() => {}); },
  rename() { open({ type: 'rename', text: S.family.name }); },
  'do-rename'() { const t = (top().text || '').trim(); if (!t) return; backend.renameFamily(t).catch(oops); close(); },
};
function paintFound(s) { if (top() === s && $('#found')) $('#found').innerHTML = foundHtml(s); }

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]'); if (!el) return;
  const a = el.dataset.a;
  if (a === 'ov') { if (ev.target === el && !['food', 'meal', 'import'].includes(top().type)) close(); return; }
  if (!S.sheets.length) returnFocus = el;
  ACT[a](el.dataset);
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && top()) close();
  if (ev.key === 'Enter' && ev.target.id === 'sq' && online() && top().q.trim().length > 1) ACT.web();
  if (ev.key === 'Tab' && top()) {
    const f = [...document.querySelectorAll('#sheet button:not(:disabled),#sheet input,#sheet select,#sheet textarea,#sheet a')]; const first = f[0]; const last = f[f.length - 1];
    if (ev.shiftKey && (document.activeElement === first || document.activeElement.classList.contains('sh'))) { ev.preventDefault(); last.focus(); } else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
  }
});
document.addEventListener('input', (ev) => {
  const t = ev.target; const s = top(); const d = t.dataset;
  if (t.id === 'q') { S.q = t.value; $('#food-list').innerHTML = foodList(); } else if (!s) { /* page-level fields end here */ } else if (t.id === 'sq') { s.q = t.value; s.err = ''; paintFound(s); } else if (t.id === 'pq') { s.q = t.value; $('#pl').innerHTML = s.type === 'entry' && s.kind === 'meal' ? pickMeals(s) : pickFoods(s); } else if (d.f) { s.d[d.f] = t.value; if (s.type === 'food') { $('#chk').innerHTML = checkFood(s.d); if (d.f === 'name' && !s.d.cat) $('#f-cat').value = guessCat(s.d.name); } } else if (d.raw) s[d.raw] = t.value;
  else if (d.m) {
    const i = s.d.items[+d.x]; const f = food(i.foodId); const o = linkAmount(i, d.m, t.value, f);
    if (o) $(`#${o === 'qty' ? 'q' : 'g'}-${d.x}`).value = i[o];
    $(`#k-${d.x}`).textContent = kc(foodN(f, num(i.grams) || 0).kcal); $('#mt').innerHTML = mealTotal(s.d);
  } else if (d.e) {
    const f = food(s.e.foodId); const o = linkAmount(s.e, d.e, t.value, f); if (o) $(`#e-${o}`).value = s.e[o];
    $('#en').innerHTML = `<p class="num center"><b>${kc(foodN(f, num(s.e.grams) || 0).kcal)} קק״ל</b></p>`;
  }
});

/* ---------- boot ---------- */
const t0 = Date.now(); let loaderDone = false;
function hideLoader() {
  if (loaderDone) return; loaderDone = true;
  let seen = false; try { seen = sessionStorage.getItem('dekel-seen'); sessionStorage.setItem('dekel-seen', '1'); } catch { /* storage unavailable */ }
  setTimeout(() => { const l = $('#dekel-loader'); l.classList.add('hide'); setTimeout(() => l.remove(), 400); }, seen ? 0 : Math.max(0, 2800 - (Date.now() - t0)));
}
function stop() { unsubs.forEach((u) => u()); unsubs = []; S.foods = []; S.meals = []; S.plans = []; S.sheets = []; }
function pendingToken() { try { return sessionStorage.getItem('pendingInvite'); } catch { return null; } }

async function boot(kept) {
  if (kept?.tab) { Object.assign(S, { tab: kept.tab, day: kept.day, view: kept.view, mode: kept.mode || 'plan', sheets: kept.sheets || [] }); }
  const env = import.meta.env;
  if (location.pathname === '/join') { const t = new URLSearchParams(location.search).get('token'); if (t) try { sessionStorage.setItem('pendingInvite', t); } catch { /* storage unavailable */ } history.replaceState(null, '', '/'); }
  if (import.meta.env.MODE === 'single') {
    const db = await Promise.race([Promise.resolve(window.claude?.use?.('db')).catch(() => null), new Promise((r) => setTimeout(r, 15000, null))]);
    backend = db ? (await import('./backend-artifact.js')).createArtifactBackend(db) : createLocalBackend();
  } else if (env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID) {
    const { createFirebaseBackend } = await import('./backend-firebase.js');
    backend = createFirebaseBackend({ apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID, storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID, appId: env.VITE_FIREBASE_APP_ID });
  } else backend = createLocalBackend();

  backend.init((st) => {
    const prev = S.user?.uid;
    Object.assign(S, { user: st.user, family: st.family || null, members: st.members || [], error: st.error || null });
    if (!S.user) { stop(); ready = true; render(); hideLoader(); return; }
    if (prev === S.user.uid && unsubs.length) { render(); return; }
    stop(); if (kept?.sheets) { S.sheets = kept.sheets; kept = null; }
    const wait = new Set(['foods', 'meals', 'plans']);
    const done = (c) => { if (!wait.delete(c) || wait.size) return; ready = true; if (!S.foods.length && !S.sheets.length) S.tab = 'foods'; render(); renderSheet(); hideLoader(); askJoin(); askMove(); };
    const failed = () => { if (ready || !wait.size) return; hideLoader(); $('#app').innerHTML = `<main class="login"><img src="${ICON}" alt=""><h2>הנתונים עדיין לא נטענו</h2><p class="muted">כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.</p><button class="btn primary" data-a="reload">ניסיון נוסף</button></main>`; };
    unsubs = [...wait].map((c) => backend.subscribe(c, (a) => { S[c] = a; if (ready) render(); done(c); }, failed));
    setTimeout(failed, 12000);
  });
}
// Data typed on this site before it was connected to Firebase stays in the browser: offer to move it once.
const LOCAL = ['foods', 'meals', 'plans'];
function localData() { try { return Object.fromEntries(LOCAL.map((c) => [c, JSON.parse(localStorage.getItem('myplate-' + c) || '[]')])); } catch { return null; } }
function askMove() {
  if (backend.mode !== 'firebase' || S.sheets.length) return;
  const d = localData(); if (!d || !LOCAL.some((c) => d[c].length)) return;
  open({ type: 'confirm', title: 'העברת נתונים', text: `במכשיר הזה נשמרו ${d.foods.length} רכיבים ו-${d.meals.length} ארוחות מלפני ההתחברות. להעביר אותם לחשבון?`, yes: 'העברה', fn: 'move' });
}
function askJoin() {
  const token = pendingToken(); if (!token || backend.mode !== 'firebase') return;
  try { sessionStorage.removeItem('pendingInvite'); } catch { /* storage unavailable */ }
  open({ type: 'confirm', title: 'הצטרפות למשפחה', text: 'הוזמנת למשפחה אחרת. להצטרף אליה? הרכיבים, הארוחות והתפריט שלך יועתקו לשם.', yes: 'הצטרפות', fn: 'join', arg: { token } });
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ tab: S.tab, day: S.day, view: S.view, mode: S.mode, sheets: clone(S.sheets) }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
