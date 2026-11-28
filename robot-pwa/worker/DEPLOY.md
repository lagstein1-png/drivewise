# פריסת ה-Worker ב-Cloudflare — שלב אחר שלב

שתי דרכים. **דרך א׳ (אתר Cloudflare)** לא דורשת להתקין כלום במחשב — התחל בה.
**דרך ב׳ (שורת פקודה)** נוחה יותר לעדכונים חוזרים.

---

## שלב 0 — מה צריך להכין לפני הכול

1. **חשבון Cloudflare** (חינמי):

   ```
   https://dash.cloudflare.com/sign-up
   ```

   לא צריך דומיין משלך ולא כרטיס אשראי. מאשרים את המייל ומסיימים.

2. **מפתח OpenAI API**:

   ```
   https://platform.openai.com/api-keys
   ```

   לוחצים "Create new secret key", נותנים שם (למשל `robot-worker`), מעתיקים את המחרוזת
   שמתחילה ב-`sk-`. **היא מוצגת פעם אחת בלבד** — שומרים אותה זמנית במקום בטוח.

3. **קרדיט ב-OpenAI**. מפתח בלי יתרה מחזיר שגיאה 429. בודקים כאן:

   ```
   https://platform.openai.com/settings/organization/billing/overview
   ```

   `gpt-4o-mini` זול מאוד, אבל היתרה חייבת להיות גדולה מאפס.

---

## דרך א׳ — פריסה מהאתר של Cloudflare (בלי התקנות)

### א1. יצירת Worker ריק

1. נכנסים ל-`https://dash.cloudflare.com` ומתחברים.
2. בתפריט הימני/שמאלי בוחרים **Workers & Pages** (בחשבונות חדשים יופיע **Compute › Workers**).
3. לוחצים **Create application** ואז **Create Worker**
   (במסכים חדשים: **Create** › **Start with Hello World!** › **Get started**).
4. בשדה השם כותבים `robot-worker` (אותיות קטנות ומקפים בלבד).
   זה יהיה חלק מהכתובת הסופית.
5. לוחצים **Deploy**. נוצר Worker עם קוד לדוגמה. זה תקין — מחליפים אותו מיד.

### א2. הדבקת הקוד

1. במסך ה-Worker לוחצים **Edit code** (או **</> Edit Code**).
2. נפתח עורך עם הקובץ `worker.js`. **מוחקים את כל התוכן שבו.**
3. פותחים את `worker/worker.js` מהפרויקט הזה, מעתיקים את **כל** הקובץ ומדביקים בעורך.
4. לוחצים **Deploy** (בפינה העליונה) ומאשרים.
5. חוזרים אחורה עם **← Back**.

### א3. הוספת המפתח כ-Secret

זה החלק שבגללו המפתח לא נמצא בקוד.

1. במסך ה-Worker לוחצים על לשונית **Settings**.
2. נכנסים ל-**Variables and Secrets** (בגרסאות מסוימות: **Variables** › **Environment Variables**).
3. לוחצים **Add** / **Add variable**.
4. ממלאים:
   - **Type**: `Secret` — לא `Text`! (אם אין בחירת סוג, לוחצים **Encrypt** אחרי ההדבקה)
   - **Variable name**: `OPENAI_API_KEY` — בדיוק כך, אותיות גדולות וקו תחתון
   - **Value**: המפתח שמתחיל ב-`sk-`
5. לוחצים **Deploy** / **Save and deploy**.

לאחר השמירה הערך לא ניתן לצפייה יותר — אפשר רק להחליף אותו. זה תקין.

### א4. הכתובת שלך

במסך ה-Worker, תחת שם ה-Worker, מופיעה כתובת בצורה:

```
https://robot-worker.<שם-החשבון-שלך>.workers.dev
```

מעתיקים אותה. אם היא לא מופיעה: **Settings** › **Domains & Routes** › ליד
`workers.dev` לוחצים **Enable**.

---

## דרך ב׳ — פריסה משורת הפקודה (wrangler)

דורש **Node.js 18 ומעלה**. בדיקה:

```
node --version
```

אם אין, מתקינים מ:

```
https://nodejs.org
```

ואז, מתוך תיקיית `worker` של הפרויקט:

```
cd C:\Users\joshua\Desktop\drivewise\robot-pwa\worker
npx wrangler login
```

נפתח דפדפן, מאשרים **Allow**. חוזרים לטרמינל ומריצים:

```
npx wrangler deploy
```

בסוף הפלט מודפסת הכתובת של ה-Worker. עכשיו מוסיפים את המפתח:

```
npx wrangler secret put OPENAI_API_KEY
```

הפקודה תבקש להדביק את המפתח (מה שמקלידים לא מוצג — זה תקין), ו-Enter.

> אחרי כל שינוי ב-`worker.js` מריצים שוב `npx wrangler deploy`. את הסוד לא צריך להזין שוב.

**הרצה מקומית** (רשות): יוצרים בתיקייה קובץ בשם `.dev.vars` עם השורה:

```
OPENAI_API_KEY=sk-...
```

ואז `npx wrangler dev`. הקובץ כבר ב-`.gitignore` ולא יעלה ל-git.

---

## שלב 1 — בדיקה שה-Worker עונה

ב-**Git Bash** או בטרמינל של Claude Code:

```
curl -s -X POST https://robot-worker.XXXX.workers.dev -H "Content-Type: application/json" -d "{\"message\":\"שלום, מי אתה?\"}"
```

ב-**PowerShell** חייבים `curl.exe` (ה-`curl` הרגיל שם הוא כינוי ל-Invoke-WebRequest):

```
curl.exe -s -X POST https://robot-worker.XXXX.workers.dev -H "Content-Type: application/json" -d "{\"message\":\"שלום\"}"
```

תשובה תקינה נראית כך:

```
{"reply":"שלום! אני רובוט. אני כאן לעזור לך."}
```

| מה חזר | המשמעות | הפתרון |
|---|---|---|
| `{"error":"השרת לא מוגדר. חסר OPENAI_API_KEY."}` | הסוד לא נשמר או ששמו שגוי | חזור לשלב א3, ודא את השם המדויק |
| `{"error":"מפתח ה-API לא תקין."}` | המפתח שגוי או נמחק | צור מפתח חדש ב-OpenAI והחלף |
| `{"error":"יותר מדי בקשות או שנגמר הקרדיט."}` | אין יתרה ב-OpenAI | טען קרדיט |
| `Error 1101` / דף שגיאה של Cloudflare | הקוד לא נפרס כמו שצריך | הדבק שוב את `worker.js` ולחץ Deploy |

לוגים חיים לבדיקה: במסך ה-Worker › לשונית **Logs** › **Begin log stream**,
או בטרמינל `npx wrangler tail`.

---

## שלב 2 — חיבור הכתובת לאפליקציה

ב-`index.html`, בראש בלוק ה-JS:

```js
const WORKER_URL = 'https://robot-worker.XXXX.workers.dev';
```

מעלים את `VERSION` ב-`sw.js` (מ-`v1` ל-`v2`), אחרת הדפדפן ימשיך להגיש את הגרסה
הישנה מה-Cache. מרעננים, לוחצים "דבר איתי" — והרובוט עונה מהמודל.

---

## שתי אזהרות אמיתיות

1. **הכתובת פתוחה לכולם.** `Access-Control-Allow-Origin: *` אומר שכל אתר יכול לקרוא
   ל-Worker שלך — וכל קריאה עולה לך כסף ב-OpenAI. אחרי שהאפליקציה עולה לאוויר,
   כדאי לנעול: ב-**Settings › Variables and Secrets** מוסיפים משתנה מסוג **Text**
   בשם `ALLOWED_ORIGIN` עם כתובת האתר שלך (למשל `https://lagstein1-png.github.io`).
   הקוד כבר תומך בזה. שים לב שזה חוסם דפדפנים, לא סקריפטים — להגנה אמיתית צריך
   Cloudflare Rate Limiting.

2. **המפתח לא נכנס ל-git ולא ל-`index.html`.** הוא חי רק כ-Secret ב-Cloudflare.
   אם הודבק בטעות למקום ציבורי — מוחקים אותו מיד ב-`platform.openai.com/api-keys`
   ויוצרים חדש.
