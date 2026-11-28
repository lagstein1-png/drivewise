/**
 * Cloudflare Worker - המוח של "רובוט מדבר".
 *
 * מקבל:  POST { "message": "...", "lang": "he-IL", "history": [{role, content}] }
 * מחזיר: { "reply": "..." }
 *
 * משתני סביבה (Secrets - לא בקוד!):
 *   OPENAI_API_KEY   חובה. המפתח מ-platform.openai.com
 *   ALLOWED_ORIGIN   רשות. ברירת מחדל "*" (כל אתר). אפשר לנעול לדומיין אחד.
 */

const MODEL = 'gpt-4o-mini';

const SYSTEM_PROMPT =
  'אתה רובוט מדריך סבלני לאנשים עם קשיי למידה. ' +
  'דבר בעברית פשוטה, משפטים קצרים מאוד (עד 10 מילים). ' +
  'הימנע ממושגים מורכבים.';

const MAX_MESSAGE_CHARS = 2000;   // חסימת בקשות ענק
const MAX_HISTORY_TURNS = 8;      // כמה הודעות קודמות נשלחות למודל

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };

    const json = (body, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
      });

    // ---- preflight ----
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    // ---- רק POST ----
    if (request.method !== 'POST') {
      return json({ error: 'השתמש ב-POST עם JSON: { "message": "..." }' }, 405);
    }

    // ---- המפתח חייב להיות מוגדר כ-Secret ----
    if (!env.OPENAI_API_KEY) {
      console.error('OPENAI_API_KEY לא מוגדר ב-Worker');
      return json({ error: 'השרת לא מוגדר. חסר OPENAI_API_KEY.' }, 500);
    }

    // ---- קריאת גוף הבקשה ----
    let body;
    try {
      body = await request.json();
    } catch (_) {
      return json({ error: 'גוף הבקשה אינו JSON תקין.' }, 400);
    }

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      return json({ error: 'חסר שדה message.' }, 400);
    }
    if (message.length > MAX_MESSAGE_CHARS) {
      return json({ error: 'ההודעה ארוכה מדי.' }, 413);
    }

    // ---- היסטוריית שיחה (רשות) ----
    const history = Array.isArray(body.history)
      ? body.history
          .filter(m => m && (m.role === 'user' || m.role === 'assistant')
                        && typeof m.content === 'string' && m.content.trim())
          .slice(-MAX_HISTORY_TURNS)
          .map(m => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_CHARS) }))
      : [];

    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history,
      { role: 'user', content: message },
    ];

    // ---- קריאה ל-OpenAI ----
    const ctrl  = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);

    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + env.OPENAI_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: MODEL,
          messages,
          temperature: 0.6,
          max_tokens: 200,      // תשובות קצרות - גם זול יותר וגם מהיר להקראה
        }),
        signal: ctrl.signal,
      });

      if (!res.ok) {
        // המפתח עצמו לעולם לא נכנס ללוג
        const detail = await res.text();
        console.error('OpenAI ' + res.status + ': ' + detail.slice(0, 500));
        const human = res.status === 401 ? 'מפתח ה-API לא תקין.'
                    : res.status === 429 ? 'יותר מדי בקשות או שנגמר הקרדיט.'
                    : 'שירות ה-AI לא זמין כרגע.';
        return json({ error: human }, 502);
      }

      const data  = await res.json();
      const reply = (data.choices?.[0]?.message?.content || '').trim();

      if (!reply) {
        return json({ error: 'המודל החזיר תשובה ריקה.' }, 502);
      }

      return json({ reply });

    } catch (err) {
      const timedOut = err.name === 'AbortError';
      console.error('שגיאה בקריאה ל-OpenAI:', err.message);
      return json(
        { error: timedOut ? 'התשובה לקחה יותר מדי זמן.' : 'שגיאת שרת.' },
        timedOut ? 504 : 500
      );
    } finally {
      clearTimeout(timer);
    }
  },
};
