const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'text') n.textContent = v; else n[k] = v;
  }
  for (const c of kids.flat()) if (c != null) n.append(c);
  return n;
};
function load() {
  try { return Object.assign({ entries: [], budget: 0, catsOut: [], catsIn: [], hideOut: [], hideIn: [], installments: [], dues: [], accounts: [], defaultAccount: '', catBudgets: {} }, JSON.parse(localStorage.getItem('daftar') || '{}')); }
  catch (e) { return { entries: [], budget: 0, catsOut: [], catsIn: [], hideOut: [], hideIn: [], installments: [], dues: [], accounts: [], defaultAccount: '', catBudgets: {} }; }
}

// ---------- انقضای نسخه‌ی آزمایشی ----------
// برای تمدید یا برداشتن: مقدار را عوض کن (میلی‌ثانیه‌ی یونیکس) یا null بگذار.
const EXPIRES_AT = 1796915861973;
function expired() { return EXPIRES_AT && Date.now() > EXPIRES_AT; }
function showExpired() {
  document.body.replaceChildren(el('div', { id: 'intro' },
    el('div', { class: 'em', text: '⏳' }), el('h2', { text: 'این نسخه‌ی آزمایشی منقضی شده' }),
    el('p', { text: 'مهلت استفاده از این لینک تمام شد. اطلاعات ثبت‌شده‌ات روی همین گوشی مانده است؛ پیش از رفتن، از آن پشتیبان بگیر.' }),
    el('div', { style: 'height:24px' }),
    el('button', { text: 'گرفتن پشتیبان', onclick: () => {
      const url = URL.createObjectURL(new Blob([exportBackup(load())], { type: 'application/json' }));
      const a = el('a', { href: url, download: 'daftar-kharj-backup.json' }); document.body.append(a); a.click(); a.remove();
    } })));
}
if (expired()) showExpired();
document.addEventListener('visibilitychange', () => { if (!document.hidden && expired()) showExpired(); });
let db = load();
const save = () => { try { localStorage.setItem('daftar', JSON.stringify(db)); } catch (e) { toast('ذخیره نشد؛ حافظه‌ی مرورگر پر یا بسته است'); } };
function toast(t) { const n = $('#toast'); n.textContent = t; n.classList.add('show'); setTimeout(() => n.classList.remove('show'), 2200); }
const cats = income => {
  const base = income ? INCOME_CATS : EXPENSE_CATS, custom = income ? db.catsIn : db.catsOut, hidden = income ? db.hideIn : db.hideOut;
  return [...base.filter(c => c !== 'سایر' && !hidden.includes(c)), ...custom.filter(c => !hidden.includes(c)), 'سایر'].filter((c, i, a) => a.indexOf(c) === i);
};

const defAcc = () => (db.accounts.find(a => a.id === db.defaultAccount) || db.accounts[0] || {}).id || '';
const accName = id => (db.accounts.find(a => a.id === id) || {}).name || '';
let catIncome = false;
let tab = 'entry', month = monthKey(todayIso()), form = { income: false, cat: null, catTouched: false };

function render() {
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === (['cats', 'accounts', 'limits'].includes(tab) ? 'settings' : tab)));
  const main = $('#main'); main.replaceChildren(); if (!['cats', 'accounts', 'limits'].includes(tab)) $('#back').hidden = true;
  main.classList.remove('anim'); void main.offsetWidth; main.classList.add('anim');
  $('#fab').hidden = tab === 'entry';
  ({ entry: viewEntry, list: viewList, plans: viewPlans, cats: viewCats, accounts: viewAccounts, limits: viewLimits, report: viewReport, settings: viewSettings })[tab](main);
}
document.querySelectorAll('#nav button').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; render(); scrollTo(0, 0); }));

function monthNav(main) {
  main.append(el('div', { class: 'nav2' },
    el('button', { class: 'ghost', text: 'ماه قبل ›', onclick: () => { month = shiftMonth(month, -1); render(); } }),
    el('b', { text: monthTitle(month) }),
    el('button', { class: 'ghost', text: '‹ ماه بعد', onclick: () => { month = shiftMonth(month, 1); render(); } })));
}

function summaryCard(list) {
  const out = total(list, false), inc = total(list, true);
  const card = el('div', { class: 'card' },
    el('div', { class: 'row' }, el('span', { class: 'mut', text: 'خرج' }), el('b', { class: 'out', text: '\u200F−' + money(out) })),
    el('div', { class: 'row' }, el('span', { class: 'mut', text: 'درآمد' }), el('b', { class: 'inc', text: '\u200F＋' + money(inc) })),
    el('div', { class: 'row' }, el('span', { class: 'mut', text: 'مانده' }), el('b', { text: (inc - out < 0 ? '−' : '') + money(Math.abs(inc - out)) })));
  if (db.budget > 0) {
    const pct = Math.min(100, Math.round(out * 100 / db.budget));
    const left = db.budget - out;
    card.append(el('div', { class: 'mut', style: 'margin-top:10px', text: `بودجه ماه: ${money(out)} از ${money(db.budget)}` }),
      el('div', { class: 'bar ' + (left < 0 ? 'over' : pct >= 85 ? 'near' : '') }, el('div', { style: `width:${pct}%` })),
      el('div', { class: left < 0 ? 'out b' : 'b', text: left < 0 ? `${money(-left)} تومان بیشتر از بودجه` : `${money(left)} تومان مانده` }));
  }
  return card;
}

function heroCard(list) {
  const out = total(list, false), inc = total(list, true);
  const c = el('div', { class: 'hero' },
    el('div', { class: 'mut', text: 'مانده‌ی ' + monthTitle(monthKey(todayIso())) }),
    el('div', { class: 'big2', text: signedMoney(inc - out) + ' تومان' }),
    el('div', { class: 'two' }, el('div', {}, el('div', { class: 'mut', text: 'خرج' }), el('b', { text: money(out) })),
      el('div', {}, el('div', { class: 'mut', text: 'درآمد' }), el('b', { text: money(inc) }))));
  if (db.budget > 0) {
    const pct = Math.min(100, Math.round(out * 100 / db.budget)), left = db.budget - out;
    c.append(el('div', { class: 'mut', style: 'margin-top:12px', text: `بودجه: ${money(out)} از ${money(db.budget)}` }),
      el('div', { class: 'bar' }, el('div', { style: `width:${pct}%` })),
      el('div', { class: 'b', text: left < 0 ? `${money(-left)} تومان بیشتر از بودجه` : `${money(left)} تومان مانده` }));
  }
  const days = [6, 5, 4, 3, 2, 1, 0].map(d => addDaysIso(todayIso(), -d));
  const vals = days.map(d => db.entries.filter(e => !e.income && e.date === d).reduce((s, e) => s + e.amount, 0)), mx = Math.max(1, ...vals);
  const sp = el('div', { class: 'spark', title: 'خرج ۷ روز اخیر' });
  vals.forEach((v, i) => sp.append(el('i', { class: i === 6 ? 't' : '', style: `height:${Math.max(6, Math.round(v * 100 / mx))}%` })));
  c.append(el('div', { class: 'mut', style: 'margin-top:12px', text: 'خرج ۷ روز اخیر' }), sp);
  return c;
}

function showIntro() {
  try { if (localStorage.getItem('intro')) return; } catch (e) { return; }
  const pages = [['📒', 'دفتر خرج', 'خرج و درآمد روزانه‌ات را با تاریخ و ساعت شمسی ثبت کن؛ ساده و سریع.'],
    ['📊', 'بودجه و گزارش', 'بودجه‌ی ماه و سقف هر دسته را بگذار و با نمودار ببین پولت کجا می‌رود.'],
    ['🔒', 'خصوصی و آفلاین', 'همه‌چیز فقط روی گوشی خودت می‌ماند. بدون حساب کاربری، بدون اینترنت.']];
  let i = 0;
  const box = el('div', { id: 'intro' });
  const draw = () => {
    const [em, h, t] = pages[i];
    box.replaceChildren(...[el('div', { class: 'em', text: em }), el('h2', { text: h }), el('p', { text: t }),
      el('div', { class: 'dots' }, ...pages.map((_, k) => el('i', { class: k === i ? 'on' : '' }))),
      el('button', { text: i === pages.length - 1 ? 'شروع' : 'بعدی', onclick: () => { if (i < pages.length - 1) { i++; draw(); } else end(); } }),
      i < pages.length - 1 ? el('button', { class: 'skip', text: 'رد کردن', onclick: end }) : null].filter(Boolean));
  };
  const end = () => { try { localStorage.setItem('intro', '1'); } catch (e) {} box.remove(); };
  draw(); document.body.append(box);
}
$('#fab') && $('#fab').addEventListener('click', () => { tab = 'entry'; render(); scrollTo(0, 0); setTimeout(() => { const a = $('input.big'); a && a.focus(); }, 50); });

// ---------- راهنمای نصب ----------
const ua = navigator.userAgent || '';
const isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const isStandalone = (matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const isIosSafari = isIos && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV/.test(ua);
let deferredInstall = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (tab === 'entry' || tab === 'settings') render(); });
const SHARE_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px"><path d="M12 16V3M7 8l5-5 5 5M5 12v8h14v-8"/></svg>';
const html = (tag, h, props = {}) => { const n = el(tag, props); n.innerHTML = h; return n; };
function installSteps() {
  const steps = isIos && !isIosSafari
    ? ['این لینک را در **Safari** باز کن (نه Chrome یا داخل برنامه‌ی دیگر). برای کپی لینک، منوی همین مرورگر را بزن.']
    : isIos
      ? [`پایین صفحه دکمه‌ی اشتراک‌گذاری ${SHARE_SVG} را بزن.`, 'کمی پایین بیا و **Add to Home Screen** (افزودن به صفحه‌ی اصلی) را انتخاب کن.', 'بالای صفحه **Add** را بزن. آیکن «دفتر خرج» روی صفحه‌ی اصلی می‌آید.', 'از این به بعد از همان آیکن باز کن، نه از Safari.']
      : ['منوی سه‌نقطه‌ی بالای مرورگر را بزن.', '**Install app** یا **Add to Home screen** (نصب برنامه) را انتخاب کن.', 'آیکن «دفتر خرج» روی صفحه‌ی اصلی می‌آید.'];
  const ol = el('div');
  steps.forEach((t, i) => ol.append(html('div', `<b>${faDigits(i + 1)}.</b> ` + t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'), { style: 'margin:8px 0;line-height:1.9' })));
  return ol;
}
function installCard() {
  if (isStandalone) return null;
  try { if (localStorage.getItem('hideInstall')) return null; } catch (e) {}
  const c = el('div', { class: 'card', style: 'border:2px solid var(--pri)' },
    el('div', { class: 'row' }, el('b', { text: '📲 نصب روی گوشی' }),
      el('button', { class: 'ghost', text: 'بعداً', onclick: () => { try { localStorage.setItem('hideInstall', '1'); } catch (e) {} render(); } })));
  if (deferredInstall) c.append(el('button', { style: 'width:100%;margin-top:10px', text: 'نصب اپ', onclick: async () => { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; render(); } }));
  else c.append(el('div', { class: 'mut', style: 'margin-top:6px', text: 'برای باز شدن تمام‌صفحه و کار کردن بدون اینترنت، آن را نصب کن:' }), installSteps());
  return c;
}

function viewEntry(main) {
  $('#title').textContent = 'دفتر خرج';
  main.append(heroCard(monthEntries(db.entries, monthKey(todayIso()))));
  const ic = installCard(); if (ic) main.append(ic);
  const names = cats(form.income);
  if (!form.cat || !names.includes(form.cat)) form.cat = names[0];
  const amount = el('input', { class: 'big', placeholder: 'مبلغ (هزار تومان)', inputMode: 'decimal', autocomplete: 'off' });
  const title = el('input', { placeholder: 'عنوان، مثلاً نان و پنیر', autocomplete: 'off' });
  const j = jalaliOf(todayIso());
  const date = el('input', { value: faDigits(`${j.y}/${pad(j.m)}/${pad(j.d)}`), inputMode: 'numeric' });
  const dueAlert = soonCard(); if (dueAlert) main.append(dueAlert);
  const lw = limitCard(); if (lw) main.append(lw);
  const time = el('input', { value: faDigits(nowTime()), inputMode: 'numeric', placeholder: '۲۴:۰۰', maxLength: 5 });
  const acc = db.accounts.length ? el('select', {}, ...db.accounts.map(a => el('option', { value: a.id, text: 'از حساب: ' + a.name, selected: a.id === defAcc() }))) : null;
  const chips = el('div', { class: 'chips' });
  const drawChips = () => {
    chips.replaceChildren(...cats(form.income).map(c => el('button', { class: c === form.cat ? 'on' : '', text: catIcon(c) + ' ' + c,
      onclick: () => { form.cat = c; form.catTouched = true; drawChips(); } })));
  };
  drawChips();
  title.addEventListener('input', () => {
    if (form.catTouched) return;
    const g = guessCategory(title.value, form.income);
    if (cats(form.income).includes(g)) { form.cat = g; drawChips(); }
  });
  const seg = el('div', { class: 'seg' },
    el('button', { class: form.income ? '' : 'on', text: '− خرج', onclick: () => { form.income = false; form.catTouched = false; form.cat = null; render(); } }),
    el('button', { class: form.income ? 'on' : '', text: '＋ دریافتی', onclick: () => { form.income = true; form.catTouched = false; form.cat = null; render(); } }));
  const add = () => {
    const value = thousandsToToman(amount.value);
    if (value <= 0) { toast('مبلغ را بنویس'); amount.focus(); return; }
    const iso = parseJalaliInput(date.value);
    const tp = latinDigits(time.value).trim().replace(/[٫.]/g, ':').match(/^(\d{1,2}):(\d{2})$/);
    if (!tp || +tp[1] > 23 || +tp[2] > 59) { toast('ساعت را ۲۴ ساعته بنویس، مثل ۱۴:۳۰'); return; }
    const tm = pad(+tp[1]) + ':' + pad(+tp[2]);
    if (!iso) { toast('تاریخ درست نیست؛ مثل ۱۴۰۵/۰۹/۱۷'); return; }
    if (value >= 10000000 && !confirm(`${money(value)} تومان ثبت شود؟`)) return;
    db.entries.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), amount: value,
      title: title.value.trim() || form.cat, cat: form.cat, income: form.income, date: iso, time: tm, account: acc ? acc.value : '' });
    const key = monthKey(iso), before = monthEntries(db.entries.slice(0, -1), key), after = monthEntries(db.entries, key);
    const alerts = budgetAlerts(before, after, db.budget, db.catBudgets);
    try { navigator.vibrate && navigator.vibrate(alerts.length ? [30, 40, 30] : 15); } catch (e) {}
    save(); form.catTouched = false; toast(alerts.length ? alerts.join(' ') : 'ثبت شد'); render();
  };
  amount.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  main.append(seg, el('div', { class: 'card' }, amount, title, chips,
    el('div', { class: 'row' }, el('div', { style: 'flex:1' }, el('div', { class: 'mut', text: 'تاریخ (شمسی)' }), date),
      el('div', { style: 'flex:1' }, el('div', { class: 'mut', text: 'ساعت' }), time)),
    acc, el('button', { style: 'width:100%;margin-top:8px', text: 'ثبت', onclick: add })));
  const recent = [...db.entries].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 5);
  if (recent.length) main.append(el('div', { class: 'card' }, el('div', { class: 'mut', text: 'آخرین ثبت‌ها' }), ...recent.map(entryRow)));
}

function entryRow(e) {
  return el('div', { class: 'item' },
    el('div', { class: 'l' }, el('span', { class: 'ico', text: catIcon(e.cat) }), el('div', {}, el('div', { class: 'b', text: e.title }), el('div', { class: 'mut', text: `${e.cat}${accName(e.account) ? ' · ' + accName(e.account) : ''} · ${faDigits(e.time)} · ${jalaliText(e.date)}` }))),
    el('div', { class: (e.income ? 'inc' : 'out') + ' b', text: '\u200F' + (e.income ? '＋' : '−') + money(e.amount) }));
}

function viewList(main) {
  $('#title').textContent = 'فهرست';
  monthNav(main);
  const list = monthEntries(db.entries, month).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  main.append(summaryCard(list));
  const q = el('input', { placeholder: 'جستجو در این ماه', type: 'search' });
  const box = el('div');
  const draw = () => {
    box.replaceChildren();
    const f = latinDigits(q.value).trim();
    const shown = list.filter(e => !f || (e.title + e.cat + e.amount).includes(f));
    if (!shown.length) { box.append(el('div', { class: 'card mut', text: 'موردی نیست' })); return; }
    let last = '';
    for (const e of shown) {
      if (e.date !== last) { last = e.date; box.append(el('div', { class: 'day', text: jalaliText(e.date) })); }
      box.append(el('div', { class: 'card', style: 'padding:6px 16px' }, entryRow(e),
        el('div', { style: 'text-align:left;padding-bottom:8px' }, el('button', { class: 'ghost', text: 'حذف', onclick: () => {
          if (!confirm('این ثبت حذف شود؟')) return;
          db.entries = db.entries.filter(x => x.id !== e.id); save(); render();
        } }))));
    }
  };
  q.addEventListener('input', draw); draw();
  main.append(q, box);
}


const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtDue = iso => iso ? jalaliText(iso) : 'بدون تاریخ';

function soonCard() {
  const t = todayIso(), tm = addDaysIso(t, 1);
  const soon = openDues(db.dues).filter(d => d.date && d.date <= tm);
  const jt = jalaliOf(t);
  const insts = db.installments.filter(i => !instFinished(i) && !paidThrough(i, jt) && i.day <= jt.d + 1 && i.day >= jt.d);
  if (!soon.length && !insts.length) return null;
  const c = el('div', { class: 'card', style: 'border:2px solid var(--warn)' }, el('div', { class: 'b warn', text: '🔔 سررسید نزدیک' }));
  for (const d of soon) c.append(el('div', { class: 'row', style: 'margin-top:6px' }, el('span', { text: dueLabel(d) }),
    el('span', { class: 'mut', text: (d.date < t ? 'گذشته · ' : d.date === t ? 'امروز · ' : 'فردا · ') + money(d.amount) })));
  for (const i of insts) c.append(el('div', { class: 'row', style: 'margin-top:6px' }, el('span', { text: 'قسط ' + i.name }),
    el('span', { class: 'mut', text: `روز ${faDigits(i.day)} · ${money(i.amount)}` })));
  return c;
}

function field(label, node) { return el('div', {}, el('div', { class: 'mut', text: label }), node); }

function viewPlans(main) {
  $('#title').textContent = 'برنامه';
  const jt = jalaliOf(todayIso());
  const alert = soonCard(); if (alert) main.append(alert);

  // اقساط
  const ic = el('div', { class: 'card' }, el('div', { class: 'row' }, el('b', { text: 'اقساط ماهانه' }),
    el('button', { class: 'ghost', text: '＋ قسط', onclick: () => instForm() })));
  const insts = db.installments.filter(i => !instFinished(i)).sort((a, b) => a.day - b.day);
  if (!insts.length) ic.append(el('div', { class: 'mut', style: 'margin-top:8px', text: 'قسطی ثبت نشده' }));
  for (const i of insts) {
    const paid = paidThrough(i, jt);
    ic.append(el('div', { class: 'item' },
      el('div', {}, el('div', { class: 'b', text: i.name }),
        el('div', { class: 'mut', text: `${money(i.amount)} · روز ${faDigits(i.day)} هر ماه` + (i.total ? ` · ${faDigits(i.done)} از ${faDigits(i.total)}` : '') })),
      el('div', { style: 'display:flex;gap:6px;align-items:center' },
        paid ? el('span', { class: 'inc b', text: 'پرداخت شد ✓' }) : el('button', { text: 'پرداخت شد', onclick: () => payInst(i) }),
        el('button', { class: 'ghost', text: '✎', onclick: () => instForm(i) }))));
  }
  main.append(ic);

  // طلب و بدهی و چک
  const dc = el('div', { class: 'card' }, el('div', { class: 'row' }, el('b', { text: 'طلب، بدهی و چک' }),
    el('button', { class: 'ghost', text: '＋ مورد', onclick: () => dueForm() })));
  const open = openDues(db.dues);
  const owe = open.filter(d => d.owe).reduce((s, d) => s + d.amount, 0), recv = open.filter(d => !d.owe).reduce((s, d) => s + d.amount, 0);
  if (open.length) dc.append(el('div', { class: 'mut', style: 'margin-top:6px', text: `بدهکارم: ${money(owe)} · طلب دارم: ${money(recv)}` }));
  else dc.append(el('div', { class: 'mut', style: 'margin-top:8px', text: 'موردی ثبت نشده' }));
  const today = todayIso();
  for (const d of open) dc.append(el('div', { class: 'item' },
    el('div', {}, el('div', { class: 'b', text: dueLabel(d) }),
      el('div', { class: d.date && d.date < today ? 'out' : 'mut', text: fmtDue(d.date) + (d.date && d.date < today ? ' · گذشته' : '') + (d.note ? ' · ' + d.note : '') })),
    el('div', { style: 'text-align:left' }, el('div', { class: (d.owe ? 'out' : 'inc') + ' b', text: money(d.amount) }),
      el('div', { style: 'display:flex;gap:6px;margin-top:6px' },
        el('button', { text: d.cheque ? 'پاس شد' : 'تسویه', onclick: () => settleForm(d) }),
        el('button', { class: 'ghost', text: '✎', onclick: () => dueForm(d) })))));
  main.append(dc);
}

function modal(title, body, onSave, onDelete) {
  const back = el('div', { style: 'position:fixed;inset:0;background:#0007;z-index:10;display:flex;align-items:flex-end;justify-content:center' });
  const close = () => back.remove();
  const box = el('div', { class: 'card', style: 'width:100%;max-width:560px;border-radius:22px 22px 0 0;margin:0;max-height:90vh;overflow:auto' },
    el('b', { text: title }), ...body,
    el('div', { class: 'row', style: 'margin-top:10px' },
      el('button', { text: 'ذخیره', onclick: () => { if (onSave() !== false) { close(); save(); render(); } } }),
      onDelete ? el('button', { class: 'danger', text: 'حذف', onclick: () => { if (confirm('حذف شود؟')) { onDelete(); close(); save(); render(); } } }) : null,
      el('button', { class: 'ghost', text: 'انصراف', onclick: close })));
  back.addEventListener('click', e => { if (e.target === back) close(); });
  back.append(box); document.body.append(back);
}

function instForm(old) {
  const name = el('input', { placeholder: 'نام، مثلاً قسط وام', value: old ? old.name : '' });
  const amount = el('input', { placeholder: 'مبلغ (هزار تومان)', inputMode: 'decimal', value: old ? faDigits(old.amount / 1000) : '' });
  const day = el('input', { placeholder: 'روز ماه (۱ تا ۳۱)', inputMode: 'numeric', value: old ? faDigits(old.day) : '' });
  const total = el('input', { placeholder: 'تعداد کل اقساط (خالی = بدون پایان)', inputMode: 'numeric', value: old && old.total ? faDigits(old.total) : '' });
  const cat = el('select', {}, ...cats(false).map(c => el('option', { value: c, text: c, selected: old ? old.cat === c : c === 'سایر' })));
  modal(old ? 'ویرایش قسط' : 'قسط جدید', [name, amount, day, total, cat], () => {
    const a = thousandsToToman(amount.value), d = parseInt(latinDigits(day.value), 10), t = parseInt(latinDigits(total.value), 10) || 0;
    if (!name.value.trim() || a <= 0 || !(d >= 1 && d <= 31)) { toast('نام، مبلغ و روز ماه (۱ تا ۳۱) را درست بنویس'); return false; }
    const item = { id: old ? old.id : newId(), name: name.value.trim(), amount: a, day: d, cat: cat.value, paid: old ? old.paid : '', total: t, done: old ? old.done : 0 };
    db.installments = db.installments.filter(x => x.id !== item.id).concat(item);
  }, old ? () => { db.installments = db.installments.filter(x => x.id !== old.id); } : null);
}

function payInst(i) {
  const jt = jalaliOf(todayIso());
  db.entries.push({ id: newId(), amount: i.amount, title: i.name, cat: i.cat, income: false, date: todayIso(), time: nowTime(), account: defAcc() });
  Object.assign(i, { paid: jalaliKey(jt), done: i.done + 1 });
  save(); toast('به خرج‌ها اضافه شد'); render();
}

function dueForm(old) {
  let owe = old ? old.owe : false, cheque = old ? old.cheque : false;
  const name = el('input', { placeholder: 'طرف حساب', value: old ? old.name : '' });
  const amount = el('input', { placeholder: 'مبلغ (هزار تومان)', inputMode: 'decimal', value: old ? faDigits(old.amount / 1000) : '' });
  const date = el('input', { placeholder: 'سررسید شمسی، مثل ۱۴۰۵/۰۹/۲۰ (اختیاری)', inputMode: 'numeric', value: old && old.date ? faDigits(jalaliText2(old.date)) : '' });
  const note = el('input', { placeholder: 'یادداشت (اختیاری)', value: old ? old.note : '' });
  const seg1 = el('div', { class: 'seg' }), seg2 = el('div', { class: 'seg' });
  const draw = () => {
    seg1.replaceChildren(el('button', { class: owe ? '' : 'on', text: 'طلب دارم', onclick: () => { owe = false; draw(); } }), el('button', { class: owe ? 'on' : '', text: 'بدهکارم', onclick: () => { owe = true; draw(); } }));
    seg2.replaceChildren(el('button', { class: cheque ? '' : 'on', text: 'عادی', onclick: () => { cheque = false; draw(); } }), el('button', { class: cheque ? 'on' : '', text: 'چک', onclick: () => { cheque = true; draw(); } }));
  };
  draw();
  modal(old ? 'ویرایش' : 'طلب، بدهی یا چک', [seg1, seg2, name, amount, date, note], () => {
    const a = thousandsToToman(amount.value);
    if (!name.value.trim() || a <= 0) { toast('طرف حساب و مبلغ را بنویس'); return false; }
    let iso = '';
    if (date.value.trim()) { iso = parseJalaliInput(date.value); if (!iso) { toast('تاریخ درست نیست'); return false; } }
    const item = { id: old ? old.id : newId(), name: name.value.trim(), amount: a, owe, cheque, date: iso, note: note.value.trim(), done: false };
    db.dues = db.dues.filter(x => x.id !== item.id).concat(item);
  }, old ? () => { db.dues = db.dues.filter(x => x.id !== old.id); } : null);
}
function jalaliText2(iso) { const j = jalaliOf(iso); return `${j.y}/${pad(j.m)}/${pad(j.d)}`; }

function settleForm(d) {
  const amount = el('input', { placeholder: 'مبلغ تسویه (هزار تومان)', inputMode: 'decimal', value: faDigits(d.amount / 1000) });
  const rec = el('input', { type: 'checkbox', checked: true, style: 'width:auto;margin:0 0 0 8px' });
  const note = el('label', { class: 'mut', style: 'display:block;margin:8px 0' }, rec, d.owe ? 'پرداخت به خرج‌ها هم اضافه شود' : 'دریافتی به درآمدها هم اضافه شود');
  modal(dueLabel(d), [el('div', { class: 'mut', text: `مانده: ${money(d.amount)} تومان` }), amount, note], () => {
    let a = thousandsToToman(amount.value);
    if (a <= 0) { toast('مبلغ را بنویس'); return false; }
    a = Math.min(a, d.amount);
    const parts = settleDue(d, a, newId());
    db.dues = db.dues.filter(x => x.id !== d.id).concat(parts);
    if (rec.checked) db.entries.push({ id: newId(), amount: a, title: dueLabel(d), cat: d.owe ? 'سایر' : 'طلب برگشتی', income: !d.owe, date: todayIso(), time: nowTime(), account: defAcc() });
    toast('تسویه شد');
  });
}

function cleanCatName(t) { return t.replace(/\s+/g, ' ').trim().slice(0, 20); }

function viewCats(main) {
  $('#title').textContent = 'دسته‌ها';
  const base = catIncome ? INCOME_CATS : EXPENSE_CATS;
  const custom = catIncome ? 'catsIn' : 'catsOut', hide = catIncome ? 'hideIn' : 'hideOut';
  main.append(el('div', { class: 'seg' },
    el('button', { class: catIncome ? '' : 'on', text: 'خرج', onclick: () => { catIncome = false; render(); } }),
    el('button', { class: catIncome ? 'on' : '', text: 'درآمد', onclick: () => { catIncome = true; render(); } })));
  const name = el('input', { placeholder: 'نام دسته‌ی تازه', maxLength: 20 });
  const add = () => {
    const n = cleanCatName(name.value);
    if (!n) { toast('نام دسته را بنویس'); return; }
    if (db[hide].includes(n)) db[hide] = db[hide].filter(x => x !== n);
    else if (cats(catIncome).includes(n)) { toast('این دسته هست'); return; }
    else db[custom] = [...db[custom], n];
    save(); toast('اضافه شد'); render();
  };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  main.append(el('div', { class: 'card' }, name, el('button', { style: 'width:100%', text: '＋ افزودن دسته', onclick: add })));
  const card = el('div', { class: 'card' });
  for (const c of cats(catIncome)) card.append(el('div', { class: 'item', style: 'align-items:center' }, el('span', { class: 'b', text: catIcon(c) + ' ' + c }),
    c === 'سایر' ? el('span', { class: 'mut', text: 'ثابت' }) : el('button', { class: 'ghost', text: 'حذف', onclick: () => {
      if (!confirm(`دسته‌ی «${c}» حذف شود؟ ثبت‌های قبلی‌اش می‌مانند.`)) return;
      if (db[custom].includes(c)) db[custom] = db[custom].filter(x => x !== c); else db[hide] = [...db[hide], c];
      save(); render();
    } })));
  main.append(card);
  const hidden = db[hide].filter(c => base.includes(c));
  if (hidden.length) main.append(el('div', { class: 'card' }, el('div', { class: 'mut', text: 'دسته‌های حذف‌شده' }),
    el('div', { class: 'chips' }, ...hidden.map(c => el('button', { text: '＋ ' + c, onclick: () => { db[hide] = db[hide].filter(x => x !== c); save(); render(); } })))));
  const b = $('#back'); b.hidden = false;
  b.onclick = () => { b.hidden = true; tab = 'settings'; render(); };
}

function viewAccounts(main) {
  $('#title').textContent = 'حساب‌ها';
  const b = $('#back'); b.hidden = false; b.onclick = () => { b.hidden = true; tab = 'settings'; render(); };
  const bal = a => accountBalance(a, db.entries);
  const sum = db.accounts.reduce((s, a) => s + bal(a), 0);
  const card = el('div', { class: 'card' }, el('div', { class: 'row' }, el('b', { text: 'حساب‌ها' }),
    el('button', { class: 'ghost', text: '＋ حساب', onclick: () => accForm() })));
  if (!db.accounts.length) card.append(el('div', { class: 'mut', style: 'margin-top:8px', text: 'هنوز حسابی نیست. مثلاً «نقد» و «کارت بانک» بساز تا موجودی هر کدام جدا حساب شود.' }));
  else card.append(el('div', { class: 'mut', style: 'margin-top:6px', text: 'جمع موجودی: ' + signedMoney(sum) + ' تومان' }));
  for (const a of db.accounts) card.append(el('div', { class: 'item', style: 'align-items:center' },
    el('div', {}, el('div', { class: 'b', text: a.name + (a.id === defAcc() ? ' ★' : '') }),
      el('div', { class: bal(a) < 0 ? 'out' : 'mut', text: signedMoney(bal(a)) + ' تومان' })),
    el('button', { class: 'ghost', text: '✎', onclick: () => accForm(a) })));
  main.append(card);
  if (db.accounts.length > 1) main.append(el('button', { style: 'width:100%', text: '⇄ انتقال بین حساب‌ها', onclick: transferForm }));
}

function accForm(old) {
  const name = el('input', { placeholder: 'نام حساب، مثلاً کارت ملی', value: old ? old.name : '' });
  const cur = old ? accountBalance(old, db.entries) : 0;
  const amount = el('input', { placeholder: old ? 'موجودی فعلی (هزار تومان)' : 'موجودی اول (هزار تومان)، می‌شود خالی ماند', inputMode: 'decimal',
    value: old ? faDigits(cur / 1000) : '' });
  let makeDefault = old ? old.id === defAcc() : !db.accounts.length;
  const def = el('input', { type: 'checkbox', checked: makeDefault, style: 'width:auto;margin:0 0 0 8px' });
  const lab = el('label', { class: 'mut', style: 'display:block;margin:8px 0' }, def, 'حساب پیش‌فرض ثبت‌ها');
  modal(old ? 'ویرایش حساب' : 'حساب جدید', [name, amount, lab], () => {
    const n = cleanCatName(name.value);
    if (!n) { toast('نام حساب را بنویس'); return false; }
    if (db.accounts.some(x => x.name === n && (!old || x.id !== old.id))) { toast('این نام هست'); return false; }
    const raw = latinDigits(amount.value).trim();
    const neg = /^[-−]/.test(raw), v = thousandsToToman(raw.replace(/^[-−]/, '')) * (neg ? -1 : 1);
    let item = old ? { ...old, name: n } : { id: newId(), name: n, opening: v };
    if (old && raw !== '') item = withBalance(item, v, db.entries);
    db.accounts = db.accounts.filter(x => x.id !== item.id).concat(item);
    db.accounts.sort((a, b) => 0); // ترتیب ساخت
    if (def.checked) db.defaultAccount = item.id;
  }, old ? () => {
    db.accounts = db.accounts.filter(x => x.id !== old.id);
    db.entries.forEach(e => { if (e.account === old.id) e.account = ''; });
    if (db.defaultAccount === old.id) db.defaultAccount = '';
  } : null);
}

function transferForm() {
  const opt = sel => db.accounts.map((a, i) => el('option', { value: a.id, text: a.name, selected: i === sel }));
  const from = el('select', {}, ...opt(0)), to = el('select', {}, ...opt(1));
  const amount = el('input', { placeholder: 'مبلغ (هزار تومان)', inputMode: 'decimal' });
  modal('انتقال پول', [el('div', { class: 'mut', text: 'از حساب' }), from, el('div', { class: 'mut', text: 'به حساب' }), to, amount,
    el('div', { class: 'mut', text: 'انتقال خرج یا درآمد حساب نمی‌شود.' })], () => {
    const v = thousandsToToman(amount.value);
    if (v <= 0) { toast('مبلغ را بنویس'); return false; }
    if (from.value === to.value) { toast('دو حساب باید فرق داشته باشند'); return false; }
    const f = db.accounts.find(a => a.id === from.value), t = db.accounts.find(a => a.id === to.value);
    const [nf, nt] = transferMoney(f, t, v);
    db.accounts = db.accounts.map(a => a.id === nf.id ? nf : a.id === nt.id ? nt : a);
    toast('انتقال ثبت شد');
  });
}

function limitCard() {
  const st = catBudgetStatus(monthEntries(db.entries, monthKey(todayIso())), db.catBudgets).filter(x => x.over || x.near);
  if (!st.length) return null;
  const c = el('div', { class: 'card' }, el('div', { class: 'b', text: 'سقف دسته‌ها' }));
  for (const x of st) c.append(el('div', { style: 'margin-top:8px' },
    el('div', { class: 'row' }, el('span', { text: x.cat }), el('span', { class: x.over ? 'out b' : 'warn b', text: x.over ? `${money(x.spent - x.budget)} بیشتر از سقف` : 'نزدیک سقف' })),
    el('div', { class: 'bar ' + (x.over ? 'over' : 'near') }, el('div', { style: `width:${Math.min(100, Math.round(x.spent * 100 / x.budget))}%` })),
    el('div', { class: 'mut', text: `${money(x.spent)} از ${money(x.budget)}` })));
  return c;
}

function viewLimits(main) {
  $('#title').textContent = 'سقف دسته‌ها';
  const b = $('#back'); b.hidden = false; b.onclick = () => { b.hidden = true; tab = 'settings'; render(); };
  main.append(el('div', { class: 'mut', style: 'margin:0 4px 10px', text: 'برای هر دسته‌ی خرج می‌توانی سقف ماهانه بگذاری (هزار تومان). خالی یعنی بدون سقف. با رسیدن به ۸۰٪ هشدار می‌گیری و با رد شدن، هنگام ثبت پیغام می‌آید.' }));
  const inputs = {};
  const card = el('div', { class: 'card' });
  const used = Object.fromEntries(sumByCat(monthEntries(db.entries, monthKey(todayIso())).filter(e => !e.income)));
  for (const c of cats(false)) {
    inputs[c] = el('input', { inputMode: 'decimal', placeholder: 'بدون سقف', value: db.catBudgets[c] > 0 ? faDigits(db.catBudgets[c] / 1000) : '', style: 'width:130px;margin:0;text-align:center' });
    card.append(el('div', { class: 'item', style: 'align-items:center' },
      el('div', {}, el('div', { class: 'b', text: catIcon(c) + ' ' + c }), el('div', { class: 'mut', text: 'این ماه: ' + money(used[c] || 0) })), inputs[c]));
  }
  main.append(card, el('button', { style: 'width:100%', text: 'ذخیره', onclick: () => {
    const next = { ...db.catBudgets };
    for (const [c, i] of Object.entries(inputs)) { const v = thousandsToToman(i.value); if (v > 0) next[c] = v; else delete next[c]; }
    db.catBudgets = next; save(); toast('ذخیره شد'); render();
  } }));
}

function viewReport(main) {
  $('#title').textContent = 'گزارش';
  monthNav(main);
  const list = monthEntries(db.entries, month);
  main.append(summaryCard(list));
  const rows = sumByCat(list.filter(e => !e.income)), sum = total(list, false);
  const card = el('div', { class: 'card' }, el('div', { class: 'b', text: 'خرج هر دسته' }));
  if (!rows.length) card.append(el('div', { class: 'mut', text: 'خرجی ثبت نشده' }));
  else {
    let acc = 0; const stops = rows.map(([, v], i) => { const a = acc; acc += v * 100 / sum; return `${CHART_COLORS[i % 8]} ${a}% ${acc}%`; });
    const dn = el('div', { class: 'donut', style: `background:conic-gradient(${stops.join(',')})` });
    const lg = el('div', { style: 'flex:1;font-size:14px' }, ...rows.slice(0, 6).map(([c, v], i) => el('div', { style: 'margin:4px 0' },
      el('span', { class: 'dot', style: `background:${CHART_COLORS[i % 8]}` }), catIcon(c) + ' ' + c + ' ' + faDigits(Math.round(v * 100 / sum)) + '٪')));
    card.append(el('div', { class: 'donutbox' }, dn, lg));
  }
  for (const [c, v] of rows) {
    const lim = db.catBudgets[c] > 0 ? db.catBudgets[c] : 0, cls = lim ? (v > lim ? ' over' : v * 100 >= lim * 80 ? ' near' : '') : '';
    card.append(el('div', { style: 'margin-top:10px' },
      el('div', { class: 'row' }, el('span', { text: catIcon(c) + ' ' + c }), el('span', { class: 'mut', text: `${money(v)} · ${faDigits(Math.round(v * 100 / sum))}٪` })),
      el('div', { class: 'bar' + cls }, el('div', { style: `width:${lim ? Math.min(100, Math.round(v * 100 / lim)) : Math.round(v * 100 / sum)}%` })),
      lim ? el('div', { class: 'mut', text: `سقف: ${money(lim)}` + (v > lim ? ` · ${money(v - lim)} بیشتر` : '') }) : null));
  }
  main.append(card);
  // روند ۶ ماه
  const t = el('div', { class: 'card' }, el('div', { class: 'b', text: 'خرج ۶ ماه اخیر' }));
  const keys = [5, 4, 3, 2, 1, 0].map(d => shiftMonth(month, -d));
  const vals = keys.map(k => total(monthEntries(db.entries, k), false)), max = Math.max(1, ...vals);
  const cols = el('div', { class: 'cols' });
  keys.forEach((k, i) => cols.append(el('div', { class: i === 5 ? 'cur' : '' }, el('span', { text: faDigits(Math.round(vals[i] / 1000)) }),
    el('b', { style: `height:${Math.max(2, Math.round(vals[i] * 100 / max * 0.95))}%` }), el('span', { text: MONTHS[(k % 100) - 1] }))));
  t.append(cols, el('div', { class: 'mut', style: 'text-align:center;margin-top:6px', text: 'هزار تومان' }));
  main.append(t);
  main.append(el('button', { style: 'width:100%;margin-bottom:12px', text: '📄 گزارش PDF این ماه', onclick: () => printReport(month) }));
}

function printReport(key) {
  const list = monthEntries(db.entries, key).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const out = total(list, false), inc = total(list, true);
  const box = el('div', { id: 'print', dir: 'rtl' },
    el('h2', { text: 'دفتر خرج — گزارش ' + monthTitle(key) }),
    el('div', { text: `تاریخ تهیه: ${jalaliText(todayIso())}` }));
  const sum = el('table', {});
  for (const [k, v] of [['جمع خرج', money(out) + ' تومان'], ['جمع درآمد', money(inc) + ' تومان'], ['مانده', signedMoney(inc - out) + ' تومان']]
    .concat(db.budget > 0 ? [['بودجه ماه', money(db.budget) + ' تومان'], ['باقی‌مانده بودجه', signedMoney(db.budget - out) + ' تومان']] : []))
    sum.append(el('tr', {}, el('td', { text: k }), el('td', { class: 'l', text: v })));
  box.append(el('h3', { text: 'خلاصه' }), sum);
  const rows = sumByCat(list.filter(e => !e.income));
  if (rows.length) {
    const ct = el('table', {});
    for (const [c, v] of rows) ct.append(el('tr', {}, el('td', { text: c }), el('td', { class: 'l', text: faDigits(Math.round(v * 100 / out)) + '٪' }), el('td', { class: 'l', text: money(v) })));
    box.append(el('h3', { text: 'خرج هر دسته' }), ct);
  }
  if (db.accounts.length) {
    const at = el('table', {});
    for (const a of db.accounts) at.append(el('tr', {}, el('td', { text: a.name }), el('td', { class: 'l', text: signedMoney(accountBalance(a, db.entries)) + ' تومان' })));
    box.append(el('h3', { text: 'موجودی حساب‌ها (امروز)' }), at);
  }
  const lt = el('table', {}, el('tr', {}, ...['تاریخ', 'عنوان', 'دسته', 'مبلغ'].map(h => el('th', { text: h }))));
  for (const e of list) lt.append(el('tr', {}, el('td', { text: faDigits(jalaliText2(e.date)) }), el('td', { text: e.title }), el('td', { text: e.cat }),
    el('td', { class: 'l', text: '\u200F' + (e.income ? '＋' : '−') + money(e.amount) })));
  box.append(el('h3', { text: `همه‌ی ثبت‌ها (${faDigits(list.length)})` }), list.length ? lt : el('div', { text: 'ثبتی نیست' }));
  document.body.append(box);
  const done = () => { box.remove(); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  setTimeout(() => print(), 100);
}

function viewSettings(main) {
  $('#title').textContent = 'تنظیمات';
  const budget = el('input', { placeholder: 'بودجه ماه (هزار تومان)، خالی = بدون بودجه', inputMode: 'decimal',
    value: db.budget ? faDigits(db.budget / 1000) : '' });
  main.append(el('div', { class: 'card' }, el('div', { class: 'b', text: 'بودجه ماهانه' }), budget,
    el('button', { text: 'ذخیره بودجه', onclick: () => { db.budget = thousandsToToman(budget.value); save(); toast('ذخیره شد'); } })));
  main.append(el('div', { class: 'card' }, el('div', { class: 'b', text: 'راهنمای نصب' }),
    el('div', { class: 'mut', style: 'margin-top:4px', text: isStandalone ? 'اپ همین‌جا نصب است ✓' : 'برای نصب روی صفحه‌ی اصلی:' }),
    isStandalone ? null : (deferredInstall ? el('button', { style: 'margin-top:8px', text: 'نصب اپ', onclick: async () => { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; render(); } }) : installSteps())));
  const file = el('input', { type: 'file', accept: '.json,application/json,text/plain', hidden: true });
  file.addEventListener('change', async () => {
    try { const n = importBackup(db, await file.files[0].text()); save(); toast(`${faDigits(n)} ثبت جدید وارد شد`); render(); }
    catch (e) { toast('فایل پشتیبان درست نیست'); }
  });
  main.append(el('div', { class: 'card' }, el('div', { class: 'row' }, el('div', {}, el('div', { class: 'b', text: 'سقف دسته‌ها' }),
    el('div', { class: 'mut', text: 'سقف ماهانه برای هر دسته با هشدار نزدیک شدن' })),
    el('button', { class: 'ghost', text: 'تنظیم', onclick: () => { tab = 'limits'; render(); } }))));
  main.append(el('div', { class: 'card' }, el('div', { class: 'row' }, el('div', {}, el('div', { class: 'b', text: 'حساب‌ها' }),
    el('div', { class: 'mut', text: 'نقد، کارت‌ها و انتقال پول بین آن‌ها' })),
    el('button', { class: 'ghost', text: 'مدیریت', onclick: () => { tab = 'accounts'; render(); } }))));
  main.append(el('div', { class: 'card' }, el('div', { class: 'row' }, el('div', {}, el('div', { class: 'b', text: 'دسته‌ها' }),
    el('div', { class: 'mut', text: 'اضافه، حذف و بازگرداندن دسته‌های خرج و درآمد' })),
    el('button', { class: 'ghost', text: 'ویرایش', onclick: () => { tab = 'cats'; render(); } }))));
  main.append(el('div', { class: 'card' }, el('div', { class: 'b', text: 'پشتیبان' }),
    el('div', { class: 'mut', style: 'margin:6px 0 10px', text: 'اطلاعات فقط داخل همین مرورگر ذخیره می‌شود. پاک کردن اطلاعات مرورگر آن را از بین می‌برد؛ پشتیبان بگیر. فایل با نسخه‌ی اندروید سازگار است.' }),
    el('div', { class: 'row' },
      el('button', { text: 'گرفتن پشتیبان', onclick: () => {
        const url = URL.createObjectURL(new Blob([exportBackup(db)], { type: 'application/json' }));
        const a = el('a', { href: url, download: `daftar-kharj-${todayIso()}.json` }); document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } }),
      el('button', { class: 'ghost', text: 'بازیابی از فایل', onclick: () => file.click() })), file));
  main.append(el('div', { class: 'card' }, el('div', { class: 'b', text: 'درباره' }),
    el('div', { class: 'mut', style: 'margin-top:6px', text: 'دفتر خرج، نسخه‌ی وب. بدون حساب کاربری، بدون اینترنت. سازنده: amirmohammadmhd08@gmail.com' })));
}

if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
if (!expired()) {
  render();
  showIntro();
}
