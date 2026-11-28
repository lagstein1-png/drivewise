#!/usr/bin/env node
/* מיזוג רמזי QWEN אל data/hints.he.json — תאוריה מדברת.
   הרצה:  node merge.js            (כל אצווה שיש לה פלט)
          node merge.js 14         (אצווה אחת)
          node merge.js --dry      (מדפיס בלבד, לא כותב)
   אין תלויות. מוסיף בלבד — לא דורס רמז קיים. */

const fs = require('fs');
const path = require('path');

const HERE = __dirname;
const IN   = path.join(HERE, 'in');
const OUT  = path.join(HERE, 'out');
const TARGET = path.join(HERE, '..', 'data', 'hints.he.json');

const args = process.argv.slice(2);
const dry  = args.includes('--dry');
const onlyArg = args.find(a => /^\d+$/.test(a));
const only = onlyArg ? String(onlyArg).padStart(2, '0') : null;

if (!fs.existsSync(TARGET)) {
  console.error(`לא נמצא ${TARGET}. הרץ מתוך qwen-hints/ שבתוך הריפו.`);
  process.exit(1);
}

const target = JSON.parse(fs.readFileSync(TARGET, 'utf8'));
const before = Object.keys(target).length;

const files = fs.readdirSync(OUT).filter(f => /^batch-\d\d\.hints\.json$/.test(f)).sort();
if (!files.length) { console.log('אין קבצי פלט ב-out/. אין מה למזג.'); process.exit(0); }

let added = 0, skipped = 0, unknown = 0;
const addedPerBatch = [];

for (const f of files) {
  const n = f.match(/batch-(\d\d)/)[1];
  if (only && n !== only) continue;

  const inFile = path.join(IN, `batch-${n}.json`);
  if (!fs.existsSync(inFile)) { console.log(`אצווה ${n}: אין קובץ קלט מתאים — מדולגת.`); continue; }
  const allowed = new Set(JSON.parse(fs.readFileSync(inFile, 'utf8')).questions.map(q => q.id));

  const data = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
  let a = 0, s = 0, u = 0;
  for (const [id, r] of Object.entries(data)) {
    if (!allowed.has(id)) { u++; continue; }                 /* לא היה בקלט — לא נכנס */
    if (id in target)     { s++; continue; }                 /* קיים — לא נדרס */
    if (!r || typeof r !== 'object') { u++; continue; }
    const out = {};
    for (const k of ['h1', 'h2', 'p']) {
      if (typeof r[k] === 'string' && r[k].trim()) out[k] = r[k].trim();
    }
    if (Object.keys(out).length !== 3) { u++; continue; }
    target[id] = out;
    a++;
  }
  added += a; skipped += s; unknown += u;
  addedPerBatch.push(`  אצווה ${n}: +${a} נוספו, ${s} קיימים כבר, ${u} נדחו`);
}

console.log(addedPerBatch.join('\n'));

/* כתיבה ממוינת לפי מזהה, כדי שה-diff יהיה קריא */
const sorted = {};
Object.keys(target).sort().forEach(k => { sorted[k] = target[k]; });
const json = JSON.stringify(sorted, null, 1) + '\n';

console.log(`\nלפני: ${before} רמזים · אחרי: ${Object.keys(sorted).length} · נוספו ${added} · דולגו ${skipped} · נדחו ${unknown}`);

if (dry) { console.log('\n--dry — לא נכתב כלום.'); process.exit(0); }
if (!added) { console.log('\nלא נוסף כלום — הקובץ לא נגע.'); process.exit(0); }

fs.copyFileSync(TARGET, TARGET + '.bak');
fs.writeFileSync(TARGET, json, 'utf8');
console.log(`\nנכתב ${TARGET}. גיבוי: ${TARGET}.bak`);
console.log('\nשני דברים שנשארו, ובלעדיהם זה לא יופיע בטלפון:');
console.log('  1. העלה את מפתח הקאש ב-sw.js — hints.he.json נשלף ב-fetch ויוגש מהקאש הישן.');
console.log('  2. מזג ל-main מיד. תיקון שיושב בענף חוזר ונופל.');
