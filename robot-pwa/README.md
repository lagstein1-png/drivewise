# רובוט מדבר — PWA

רובוט תלת-ממד שמקשיב בעברית, שולח את מה ששמע ל-Cloudflare Worker, מקריא את התשובה
ומזיז את הלסת בתנועה סינוסית בזמן הדיבור (Lip Sync).

Vanilla JS + HTML + CSS בלבד — בלי npm, בלי Build, בלי פריימוורק.

## קבצים

| קובץ | תפקיד |
|---|---|
| `index.html` | כל האפליקציה — HTML + CSS + JS בקובץ אחד |
| `manifest.json` | הגדרות ה-PWA (שם, אייקונים, צבעים) |
| `sw.js` | Service Worker — שומר את קבצי האפליקציה ואת Three.js ב-Cache |
| `robot.glb` | מודל דמה (Placeholder) עם עצם בשם `Jaw` |
| `icon-192.png` / `icon-512.png` | אייקוני האפליקציה |

## הרצה מקומית

חובה שרת HTTP — מודולים, `fetch` ו-Service Worker לא עובדים מ-`file://`:

```
cd robot-pwa
python -m http.server 8080
```

ואז בדפדפן:

```
http://localhost:8080
```

זיהוי הדיבור דורש Chrome או Edge, וכן `localhost` או HTTPS.

## חיבור ה-Worker

ב-`index.html`, בראש בלוק ה-JS:

```js
const WORKER_URL = 'https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev';
```

כל עוד הכתובת היא ה-Placeholder, `askAI` מחזירה תשובת הדגמה מקומית כדי שהזרימה תעבוד.

האפליקציה שולחת POST עם:

```json
{ "message": "מה שהמשתמש אמר", "lang": "he-IL", "history": [ { "role": "user", "content": "..." } ] }
```

ומצפה לקבל:

```json
{ "reply": "תשובת הרובוט" }
```

שלד Worker מינימלי (`worker.js`):

```js
export default {
  async fetch(request) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    const { message } = await request.json();
    // כאן קוראים למודל שפה כלשהו ומקבלים תשובה
    const reply = 'שמעתי: ' + message;

    return new Response(JSON.stringify({ reply }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  },
};
```

## החלפת המודל

פשוט מחליפים את `robot.glb` בקובץ GLB אחר — אין מה לשנות בקוד.

**התאמה אוטומטית לסצנה.** המודל נכנס למעטפת (`THREE.Group`), מוקטן או מוגדל לגובה
`TARGET_HEIGHT` (2.4 יחידות), ממורכז אופקית ומונח עם הרגליים על `FLOOR_Y`.
עובד גם על מודל שנבנה בסנטימטרים, גם על כזה שנקודת הציר שלו רחוקה מהגוף.
המצלמה מתמקמת מעצמה כך שהכול נכנס למסך, כולל במסך צר של טלפון.
כל הסיבובים מתבצעים על המעטפת — כך המודל מסתובב סביב עצמו ולא בקשת.

**אנימציית דיבור — שרשרת נסיגה.** הקוד בוחר לבד לפי מה שקיים במודל:

| עדיפות | מה מחפש | מה קורה בזמן דיבור |
|---|---|---|
| 1 | morph target ששמו מכיל `jawOpen` / `mouthOpen` / `viseme` | הפה נפתח ונסגר |
| 2 | צומת/עצם ששמה מכילה `Jaw` / `לסת` / `chin` / `mouth` | סיבוב סביב ציר X |
| 3 | צומת/עצם ששמה מכילה `Head` / `ראש` / `neck` | הנהון ראש עדין |
| 4 | אין כלום | כל הגוף עולה ויורד (bobbing) |

מה נבחר בפועל מודפס ל-console ונגיש גם ב-`robot.mouthKind`. בין שתי התאמות לאותו
שם נבחרת עצם אמיתית, ואחריה השם הקצר ביותר (`Jaw` מנצח את `JawMesh_low`).
הכוונון: `JAW_OPEN`, `HEAD_NOD`, `BOB_RISE`, `JAW_SPEED`.

**אנימציות מובנות.** אם יש קליפים בתוך ה-GLB, מתנגן אוטומטית זה ששמו מכיל
`idle` / `stand` / `breath`, ואם אין — הראשון. במקרה כזה הסיבוב האוטומטי מושבת
כדי לא להתנגש בקליפ. שים לב: אם הקליפ עצמו מזיז את הלסת, אנימציית הדיבור גוברת עליו.

## אחרי שינוי בקבצים

קבצי האפליקציה מוגשים ב-stale-while-revalidate: הגרסה השמורה נטענת מיד והחדשה
נמשכת ברקע, כך שרענון **שני** כבר מציג את השינוי. להחלפה מיידית — או כשמשנים את
רשימת הקבצים — מעלים את `VERSION` ב-`sw.js`.
