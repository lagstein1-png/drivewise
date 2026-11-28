/* =====================================================================
   תאוריה מדברת · בדיקת הערבוב והתור של "המשך ללמוד"
   כלי פיתוח. אפס תלויות.

   שומרת על שלושה דברים:
   1. תרגול ובחינה מגרילים מכל המאגר, ובסדר אחר בכל פעם.
   2. תור "המשך ללמוד" מעורבב — גם בסבב חדש וגם בחזרה לאפליקציה.
   3. כשהמאגר המלא מגיע באמצע שאלה מהמאגר המובנה, התשובה לא מוחקת
      שאלה אחרת מהתור, ומזהה שאינו במאגר לא תוקע את המסך.
   ===================================================================== */
'use strict';

const ROOT = require('path').resolve(__dirname, '..');
const fs = require('fs'), vm = require('vm');
const B = require(ROOT + '/tools/bank');
const src = fs.readFileSync(ROOT + '/index.html', 'utf8').split('\r\n').join('\n');
const line = (re) => { const m = src.match(re); if(!m) throw new Error('לא נמצא: ' + re); return m[0]; };

const code = [
  B.appBlock(src, 'const PROG = {', '{', '}') + ';',
  line(/^const GAP_WRONG = .*$/m),
  line(/^const GAP_RIGHT = .*$/m),
  line(/^const MASTER_AT = .*$/m),
  B.appBlock(src, 'function shuffle(', '{', '}'),
  B.appBlock(src, 'function buildQueue(', '{', '}'),
  B.appBlock(src, 'function deckFromBank(', '{', '}'),
  B.appBlock(src, 'function currentQ(', '{', '}'),
  B.appBlock(src, 'function scheduleNext(', '{', '}'),
  B.appBlock(src, 'function saveProg(', '{', '}'),
  B.appBlock(src, 'function loadProg(', '{', '}'),
  'module1 = { PROG, buildQueue, deckFromBank, currentQ, scheduleNext, saveProg, loadProg };'
].join('\n');

const real = JSON.parse(fs.readFileSync(ROOT + '/data/questions.he.json', 'utf8'));
const builtin = [1,2,3,4,5,6].map(n => ({ id:'b' + n, q:'מובנית ' + n, o:['א','ב'], c:0 }));

const mem = {};
const ctx = {
  module1: null, console,
  S: { lang:'he', cat:'' },
  BANK: { items: [], source: 'builtin' },
  Store: { get: k => mem[k] || null, set: (k, v) => { mem[k] = v; } }
};
vm.createContext(ctx);
vm.runInContext(code, ctx);
const A = ctx.module1;

const useReal    = () => { ctx.BANK.items = real;    ctx.BANK.source = 'file'; };
const useBuiltin = () => { ctx.BANK.items = builtin; ctx.BANK.source = 'builtin'; };
const resetProg  = () => { A.PROG.streak = {}; A.PROG.queue = []; A.PROG.mastered = {}; A.PROG.saved = null; };
const ids = arr => arr.map(x => typeof x === 'string' ? x : x.id);

let pass = 0, fail = 0;
const is = (name, got, want) => {
  const ok = got === want;
  console.log((ok ? '✓ ' : '✗ ') + name + '  →  ' + JSON.stringify(got));
  ok ? pass++ : fail++;
};

/* ---- 1. תרגול ובחינה ---- */
useReal(); ctx.S.cat = '';
const d1 = A.deckFromBank(15), d2 = A.deckFromBank(15);
is('חפיסת תרגול: 15 שאלות', d1.length, 15);
is('חפיסת בחינה: 30 שאלות שונות', new Set(ids(A.deckFromBank(30))).size, 30);
is('שתי חפיסות תרגול אינן זהות', ids(d1).join() === ids(d2).join(), false);
const seen = new Set();
for(let i = 0; i < 200; i++) ids(A.deckFromBank(15)).forEach(x => seen.add(x));
is('200 חפיסות מגיעות ליותר מ-1,000 שאלות שונות (לא מערך קבוע)', seen.size > 1000, true);

/* ---- 2. סבב חדש ב"המשך ללמוד" ---- */
resetProg(); A.buildQueue();
const q1 = A.PROG.queue.slice();
is('התור מכיל את כל המאגר', q1.length, real.length);
is('התור אינו בסדר המאגר', q1.slice(0, 20).join() === ids(real).slice(0, 20).join(), false);
resetProg(); A.buildQueue();
is('שני סבבים חדשים מתחילים אחרת', A.PROG.queue.slice(0, 10).join() === q1.slice(0, 10).join(), false);

/* שאלות שנלמדו לא חוזרות */
resetProg(); A.PROG.mastered = { [real[0].id]: 1, [real[1].id]: 1 };
A.buildQueue();
is('שאלות שנלמדו לא בתור', A.PROG.queue.includes(real[0].id) || A.PROG.queue.includes(real[1].id), false);

/* נושא נבחר */
const cat = real.find(x => x.cat).cat;
resetProg(); ctx.S.cat = cat; A.buildQueue();
is('נושא נבחר — רק שאלות מהנושא', A.PROG.queue.every(id => real.find(x => x.id === id).cat === cat), true);
ctx.S.cat = '';

/* ---- 3. חזרה לאפליקציה ---- */
resetProg(); A.buildQueue();
A.scheduleNext(A.currentQ().id, true);              /* saveProg נקרא מבפנים */
const before = A.PROG.queue.slice();
resetProg(); A.loadProg(); A.buildQueue();
is('אחרי פתיחה מחדש — אותן שאלות', A.PROG.queue.slice().sort().join() === before.slice().sort().join(), true);
is('אחרי פתיחה מחדש — בסדר אחר', A.PROG.queue.slice(0, 10).join() === before.slice(0, 10).join(), false);

/* ---- 4. המאגר המלא מגיע באמצע שאלה מובנית ---- */
/* פתיחה ראשונה, רשת איטית: המשתמש לוחץ "התחל" לפני שהמאגר הגיע */
resetProg(); useBuiltin(); A.buildQueue();
const shown = A.currentQ();
is('לפני הטעינה מוצגת שאלה מובנית', /^b\d$/.test(shown.id), true);
/* המאגר המלא מגיע, והתור נבנה מחדש (כמו ב-loadBank().then) */
useReal(); A.buildQueue();
const full = A.PROG.queue.slice();
/* המשתמש עונה נכון על השאלה המובנית שעדיין על המסך ולוחץ "הבא" */
A.scheduleNext(shown.id, true);
is('לא נמחקה שאלה אמיתית שלא נראתה', A.PROG.queue.includes(full[0]), true);
is('המזהה המובנה לא נכנס לתור האמיתי', A.PROG.queue.includes(shown.id), false);
/* שאלה מובנית שנתקעה בתור לא מחזירה את המשתמש הביתה שוב ושוב */
A.PROG.queue.unshift('b3');
const next = A.currentQ();
is('מזהה שאינו במאגר — מדלגים לשאלה אמיתית', !!next && real.some(x => x.id === next.id), true);

/* דילוג (נספר כטעות בתור) — מוציא את השאלה הנכונה גם כשהיא לא ראשונה */
resetProg(); A.buildQueue();
const target = A.PROG.queue[3], len = A.PROG.queue.length;
A.scheduleNext(target, false);
is('דילוג: אורך התור נשמר', A.PROG.queue.length, len);
is('דילוג: השאלה מופיעה פעם אחת בלבד', A.PROG.queue.filter(x => x === target).length, 1);

console.log('\n' + pass + ' עברו, ' + fail + ' נכשלו');
process.exit(fail ? 1 : 0);
