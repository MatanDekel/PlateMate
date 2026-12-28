# PlateMate

מאגר רכיבים עם ערכים תזונתיים, ארוחות קבועות ותפריט שבועי. Vite + Firebase + Vercel.

- `src/main.js` המסכים והלוגיקה, `src/catalog.js` הרשימה המוכנה
- `api/food.js` חיפוש מוצרים ב-Open Food Facts (פונקציה ב-Vercel)
- `src/backend-*.js` שמירת נתונים: Firebase, דפדפן מקומי, או Claude artifact

## Firebase
האפליקציה יושבת באותו פרויקט Firebase של ספר המתכונים (`reciply-app-b2b5a`), עם אוספים נפרדים: `pm_users`, `pm_families`, `pm_invites`.
לפרויקט יש קובץ כללים אחד לכל האפליקציות. `firestore.rules` כאן הוא רק הקטע של PlateMate: מוסיפים אותו לכללים הקיימים, לפני שתי השורות האחרונות (`}` ו-`}`), ולא מוחקים כלום.
