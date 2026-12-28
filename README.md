# PlateMate

מאגר רכיבים עם ערכים תזונתיים, ארוחות קבועות ותפריט שבועי. Vite + Firebase + Vercel.

- `src/main.js` המסכים והלוגיקה, `src/catalog.js` הרשימה המוכנה
- `api/food.js` חיפוש מוצרים ב-Open Food Facts (פונקציה ב-Vercel)
- `src/backend-*.js` שמירת נתונים: Firebase, דפדפן מקומי, או Claude artifact

## הקמה
1. ב-Firebase: פרויקט חדש, הפעלת Google ב-Authentication, יצירת Firestore, והדבקת `firestore.rules`.
2. ב-`vercel.json`: החלפת `FIREBASE_PROJECT_ID` במזהה הפרויקט.
3. ב-Vercel: המשתנים מ-`.env.example`. את `VITE_FIREBASE_AUTH_DOMAIN` ממלאים בכתובת האתר עצמה, כדי שההתחברות תעבוד גם באייפון.
4. ב-Firebase, Authentication, Authorized domains: הוספת כתובת האתר. ב-Google Cloud, OAuth client: הוספת `https://<האתר>/__/auth/handler` ל-Redirect URIs.
