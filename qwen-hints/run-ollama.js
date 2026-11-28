#!/usr/bin/env node
/* הרצת QWEN מקומית דרך Ollama — כותב out/batch-NN.hints.json לאצווה אחת.
   הרצה:  node run-ollama.js 14                 (אצווה אחת. התחל ב-14 ו-15)
          node run-ollama.js 14 --model qwen2.5:14b
          node run-ollama.js 14 --chunk 10 --rounds 3 --force
   דרישות: Ollama רץ (http://localhost:11434 או OLLAMA_HOST), Node 18+.
   אין תלויות. כותב רק ל-out/. לא נוגע ב-index.html ולא ב-data/.
   הפרומפט נקרא מפרק 2 של README-QWEN.md — מקור אחד, לא עותק. */

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');

const HERE = __dirname;
const IN   = path.join(HERE, 'in');
const OUT  = path.join(HERE, 'out');
const README = path.join(HERE, 'README-QWEN.md');

const args = process.argv.slice(2);
function opt(name, def) {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
}
const batchArg = args.find(a => /^\d+$/.test(a));
const MODEL  = opt('model', 'qwen2.5:7b');
const CHUNK  = Number(opt('chunk', 15));
const ROUNDS = Number(opt('rounds', 3));
const FORCE  = args.includes('--force');
const HOST   = (process.env.OLLAMA_HOST || 'http://localhost:11434').replace(/\/$/, '').replace(/^(?!https?:)/, 'http://');

if (!batchArg) {
  console.log('חסר מספר אצווה. לדוגמה:  node run-ollama.js 14');
  process.exit(1);
}
const n = String(batchArg).padStart(2, '0');
const inFile  = path.join(IN, `batch-${n}.json`);
const outFile = path.join(OUT, `batch-${n}.hints.json`);
if (!fs.existsSync(inFile)) { console.log(`לא נמצא ${inFile}`); process.exit(1); }
if (fs.existsSync(outFile) && !FORCE) {
  console.log(`כבר קיים ${path.relative(HERE, outFile)}. להרצה מחדש: --force`);
  process.exit(1);
}

/* הפרומפט — מהשורה שאחרי "> העתק מכאן" ועד "עכשיו הנה הקלט:" כולל */
function loadPrompt() {
  const lines = fs.readFileSync(README, 'utf8').split(/\r?\n/);
  const a = lines.findIndex(l => l.startsWith('> העתק מכאן'));
  const b = lines.findIndex(l => l.startsWith('עכשיו הנה הקלט'));
  if (a < 0 || b < 0) throw new Error('לא נמצא פרק 2 ב-README-QWEN.md');
  return lines.slice(a + 1, b + 1).join('\n').replace(/^\s*---\s*\n/, '').trim();
}
const PROMPT = loadPrompt();

const input = JSON.parse(fs.readFileSync(inFile, 'utf8'));
const byId = {};
input.questions.forEach(q => { byId[q.id] = q; });

function slim(q) {
  return { id: q.id, q: q.q, o: q.o, correct_index: q.correct_index, correct_text: q.correct_text, has_image: q.has_image };
}

function post(route, payload) {
  return new Promise((resolve, reject) => {
    const req = http.request(HOST + route, { method: 'POST', headers: { 'Content-Type': 'application/json' } }, res => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', c => { raw += c; });
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`Ollama החזיר ${res.statusCode}: ${raw}`));
        try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.end(JSON.stringify(payload));
  });
}

async function ask(questions, feedback) {
  let content = PROMPT + '\n\n' + JSON.stringify({ questions: questions.map(slim) }, null, 1);
  if (feedback) content += '\n\n' + feedback;
  /* http ולא fetch: ל-fetch יש תקרה של 5 דקות עד הכותרות, ומודל על מעבד בלבד עובר אותה */
  const body = await post('/api/chat', {
    model: MODEL,
    stream: false,
    format: 'json',
    messages: [{ role: 'user', content }],
    options: { temperature: 0.3, num_ctx: 16384 }
  });
  let data;
  try { data = JSON.parse(body.message.content); }
  catch (e) { return {}; }
  /* רק מזהים שביקשנו, ורק שלושת השדות */
  const got = {};
  for (const q of questions) {
    const r = data[q.id];
    if (r && typeof r === 'object') got[q.id] = { h1: String(r.h1 || ''), h2: String(r.h2 || ''), p: String(r.p || '') };
  }
  return got;
}

/* שולח בחלקים קטנים; מזהה שחסר בתשובה נשלח שוב, עד 3 פעמים */
async function fill(questions, feedback, result) {
  for (let i = 0; i < questions.length; i += CHUNK) {
    let part = questions.slice(i, i + CHUNK);
    for (let t = 0; t < 3 && part.length; t++) {
      process.stdout.write(`  ${part[0].id}…${part[part.length - 1].id} (${part.length}) `);
      const got = await ask(part, feedback && feedback(part));
      Object.assign(result, got);
      part = part.filter(q => !(q.id in got));
      console.log(part.length ? `— חסרים ${part.length}, שולח שוב` : '✓');
    }
  }
}

function save(result) {
  const ordered = {};
  input.questions.forEach(q => { if (q.id in result) ordered[q.id] = result[q.id]; });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(ordered, null, 1) + '\n', 'utf8');
}

function validate() {
  const r = spawnSync(process.execPath, [path.join(HERE, 'validate.js'), n], { encoding: 'utf8' });
  const text = r.stdout || '';
  /* "  ✗ q0123  סיבה" — התנגשות עם בנק קיים אינה בעיה של QWEN, לא שולחים שוב */
  const bad = {};
  for (const m of text.matchAll(/✗ (q\d+)\s+(.+)/g)) {
    if (m[2].includes('data/hints.he.json')) continue;
    (bad[m[1]] = bad[m[1]] || []).push(m[2].trim());
  }
  return { ok: r.status === 0, text, bad };
}

(async () => {
  console.log(`אצווה ${n} (${input.category}) — ${input.count} שאלות, מודל ${MODEL}, ${HOST}`);
  const result = {};
  await fill(input.questions, null, result);
  save(result);

  let v = validate();
  for (let round = 1; round <= ROUNDS && !v.ok && Object.keys(v.bad).length; round++) {
    const ids = Object.keys(v.bad);
    console.log(`\nסבב תיקון ${round}: ${ids.length} רשומות נפסלו, שולח אותן שוב`);
    const retry = ids.map(id => byId[id]).filter(Boolean);
    const feedback = part => 'הרמזים הקודמים לשאלות האלה נפסלו. כתוב אותם מחדש ותקן את הסיבה:\n' +
      part.map(q => `${q.id}: ${v.bad[q.id].join('; ')}`).join('\n');
    await fill(retry, feedback, result);
    save(result);
    v = validate();
  }

  console.log(v.text);
  console.log(v.ok
    ? `נשמר ${path.relative(HERE, outFile)}. עברה — אפשר לעבור לאצווה הבאה.`
    : `נשמר ${path.relative(HERE, outFile)}, אבל לא עברה. אפשר להריץ שוב עם --force, או לנסות מודל גדול יותר.`);
  process.exit(v.ok ? 0 : 1);
})().catch(e => {
  if (e.code === 'ECONNREFUSED' || (e.cause && e.cause.code === 'ECONNREFUSED')) console.log(`Ollama לא עונה ב-${HOST}. הוא מותקן ורץ?`);
  else console.log(e.message);
  process.exit(1);
});
