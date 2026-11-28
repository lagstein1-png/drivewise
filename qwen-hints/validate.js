#!/usr/bin/env node
/* בדיקת פלט QWEN לפני מיזוג — תאוריה מדברת, בנק הרמזים.
   הרצה:  node validate.js          (מהתיקייה qwen-hints)
          node validate.js 14       (אצווה אחת)
   אין תלויות. Node בלבד. אינו כותב כלום. */

const fs = require('fs');
const path = require('path');

const HERE = __dirname;
const IN   = path.join(HERE, 'in');
const OUT  = path.join(HERE, 'out');
const EXISTING = path.join(HERE, '..', 'data', 'hints.he.json');

const MAX = { h1: 60, h2: 110, p: 55 };
const MIN = { h1: 10, h2: 25,  p: 4  };

/* מילות עצירה — מופיעות בכל תשובה שנייה, אינן "חושפות" */
const STOP = new Set(('של את על לא כן זה זו הוא היא הם הן אם כי גם רק אין יש אל כל מה מי איך למה אשר אבל או עם בלי אחרי לפני בין תמיד לעולם צריך חייב אסור מותר יכול ניתן כדי בעת בזמן מפני משום ולכן לכן כאשר בכל בכך שאר יותר פחות מאוד ' +
  /* מילים שחוזרות בכל שאלה שנייה בתחום — אינן חושפות כלום */
  'רכב רכבים נהג נהגים נהיגה כביש כבישים דרך דרכים תמרור תמרורים תנועה נסיעה לנסוע נוסע עצירה לעצור להיעצר מותרת אסורה חייבים צריכים מקרה מצב שימוש להשתמש אפשר אפשרות תשובה שאלה').split(/\s+/));

const NIKUD   = /[֑-ׇ]/;
const EMOJI   = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const ANSLET  = /(תשובה|אפשרות|סעיף)\s*(מספר\s*)?[אבגד]['׳]?\b|\b[אבגד]['׳]\s*(היא|הוא)\b|האפשרות\s+(הראשונה|השנייה|השלישית|הרביעית)/;
const REG     = /(תקנה|תקנות|סעיף|פקודת|חוק)\s*(מספר\s*)?\d/;
const MD      = /[*_`#]|\[|\]/;

function words(s) {
  return (s || '')
    .replace(/["'׳״(),.:;?!\-–—]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 4 && !STOP.has(w));
}
/* התאמה סלחנית לצורות סופיות ולאותיות שימוש */
function stem(w) {
  return w.replace(/[םןץףך]$/, m => ({ 'ם': 'מ', 'ן': 'נ', 'ץ': 'צ', 'ף': 'פ', 'ך': 'כ' }[m]))
          .replace(/^(ה|ו|ב|ל|כ|מ|ש)/, '');
}

let existing = {};
try { existing = JSON.parse(fs.readFileSync(EXISTING, 'utf8')); }
catch (e) { console.log('אזהרה: לא נמצא ../data/hints.he.json — בדיקת ההתנגשות מדולגת.\n'); }

const only = process.argv[2] ? String(process.argv[2]).padStart(2, '0') : null;
const inFiles = fs.readdirSync(IN).filter(f => /^batch-\d\d\.json$/.test(f)).sort();

let anyFound = false, totalOk = 0, totalBad = 0;

for (const f of inFiles) {
  const n = f.match(/batch-(\d\d)/)[1];
  if (only && n !== only) continue;
  const outFile = path.join(OUT, `batch-${n}.hints.json`);
  if (!fs.existsSync(outFile)) continue;
  anyFound = true;

  const input = JSON.parse(fs.readFileSync(path.join(IN, f), 'utf8'));
  const byId = {};
  input.questions.forEach(q => { byId[q.id] = q; });

  let data, errs = [];
  try {
    data = JSON.parse(fs.readFileSync(outFile, 'utf8'));
  } catch (e) {
    console.log(`\n=== אצווה ${n} (${input.category}) ===`);
    console.log(`  ✗ JSON לא תקין: ${e.message}`);
    console.log('  → שלח את האצווה שוב. סיבה שכיחה: QWEN עטף את הפלט ב-```json או הוסיף משפט הסבר.');
    totalBad++;
    continue;
  }

  const gotIds = Object.keys(data);
  const wantIds = input.questions.map(q => q.id);
  const missing = wantIds.filter(id => !(id in data));
  const extra   = gotIds.filter(id => !(id in byId));

  if (missing.length) errs.push({ id: '—', why: `חסרים ${missing.length} מזהים: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? '…' : ''}` });
  if (extra.length)   errs.push({ id: '—', why: `מזהים שלא היו בקלט: ${extra.slice(0, 8).join(', ')}` });

  for (const id of gotIds) {
    const q = byId[id];
    if (!q) continue;
    const r = data[id];
    const push = why => errs.push({ id, why });

    if (typeof r !== 'object' || r === null) { push('אינו אובייקט'); continue; }
    const ks = Object.keys(r).sort().join(',');
    if (ks !== 'h1,h2,p') { push(`שדות שגויים: ${ks || '(ריק)'} — נדרש h1,h2,p`); continue; }

    for (const k of ['h1', 'h2', 'p']) {
      const v = r[k];
      if (typeof v !== 'string' || !v.trim()) { push(`${k} ריק או אינו מחרוזת`); continue; }
      if (v.length > MAX[k]) push(`${k} ארוך מדי (${v.length} > ${MAX[k]})`);
      if (v.length < MIN[k]) push(`${k} קצר מדי (${v.length} < ${MIN[k]})`);
      if (NIKUD.test(v))  push(`${k} מכיל ניקוד`);
      if (EMOJI.test(v))  push(`${k} מכיל אימוג׳י`);
      if (MD.test(v))     push(`${k} מכיל markdown או סוגריים מרובעים`);
      if (ANSLET.test(v)) push(`${k} מפנה לאות/מספר תשובה`);
      if (REG.test(v))    push(`${k} מצטט מספר תקנה או סעיף`);
    }

    /* הבדיקה החשובה: h1 אינו חושף את התשובה */
    if (typeof r.h1 === 'string') {
      const qw = new Set(words(q.q).map(stem));
      q.o.forEach((opt, i) => { if (i !== q.correct_index) words(opt).map(stem).forEach(w => qw.add(w)); });
      const ans = words(q.correct_text).map(stem).filter(w => !qw.has(w) && w.length >= 4);
      const h1  = new Set(words(r.h1).map(stem));
      const leak = ans.filter(w => h1.has(w));
      if (leak.length) push(`h1 חושף את התשובה (${leak.join(', ')})`);
    }

    if (id in existing) push('כבר יש לו רמז ב-data/hints.he.json — לא לדרוס');
  }

  console.log(`\n=== אצווה ${n} (${input.category}) — ${input.count} בקלט, ${gotIds.length} בפלט ===`);
  if (!errs.length) {
    console.log('  ✓ עברה. אפשר למזג.');
    totalOk++;
  } else {
    const shown = errs.slice(0, 25);
    shown.forEach(e => console.log(`  ✗ ${e.id}  ${e.why}`));
    if (errs.length > shown.length) console.log(`  … ועוד ${errs.length - shown.length} ממצאים`);
    console.log(`  → ${errs.length} ממצאים. שלח את האצווה שוב ל-QWEN עם רשימת המזהים האלה בלבד.`);
    totalBad++;
  }
}

if (!anyFound) {
  console.log('לא נמצא אף קובץ פלט ב-out/. צפוי: out/batch-01.hints.json וכדומה.');
  process.exit(0);
}
console.log(`\nסיכום: ${totalOk} אצוות עברו, ${totalBad} נפלו.`);
process.exit(totalBad ? 1 : 0);
