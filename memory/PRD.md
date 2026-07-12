# PRD - מערכת איתותי מסחר (Stock Trading Signals App)

## Original Problem Statement
מערכת איתותים לקנייה ומכירה של מניות שמפיקה התראות חצי שעה לפני פתיחת/סגירת המסחר, מבוססת על קוד קיים שהמשתמש סיפק (הודבק כטקסט - לא ZIP): סורק פרה-מרקט עם מודל ניקוד משוקלל + אינדיקטור SSL Hybrid (Heikin-Ashi, HMA Baseline, SSL1/SSL2, איתותים weak/med/strong) + סקריפט Python לניטור חי.

## User Choices
- מקור נתונים: yfinance (ללא מפתח)
- התראות: רק בדשבורד (בלי Telegram/מייל בשלב זה)
- ללא מערכת התחברות (מערכת אישית)
- Watchlist ברירת מחדל: "הכל" → מומש כ-12 מניות פופולריות (AAPL, MSFT, NVDA, TSLA, AMZN, GOOGL, META, AMD, NFLX, PLTR, COIN, INTC) + הוספה חופשית מה-UI

## Architecture
- Backend: FastAPI + Motor (MongoDB) + APScheduler + yfinance
  - `indicators.py` - פורט ישיר של המתמטיקה מהקוד המקורי (SMA/WMA/HMA/JMA approx/ATR/RSI, Heikin-Ashi, compute_ssl_signals, compute_scanner_score)
  - `engine.py` - שליפת נתונים מ-yfinance (quotes + cache 60s, scan per ticker), סיבות איתות בעברית
  - `server.py` - API + scheduler (cron 9:00 ו-15:30 America/New_York, ימים א-ו)
- Frontend: React RTL עברית, dark terminal theme (#0A0C0F/#FFB000, Heebo + IBM Plex Mono), recharts sparklines, sonner toasts
- Collections: watchlist, signals, settings (id=global), scans

## API (all /api prefix)
- watchlist: GET/POST/DELETE
- GET /stocks (quotes + sparklines), POST /scan, GET /scan/latest
- GET /signals (filters), POST /signals/{id}/execute|close|dismiss
- GET /history/stats, GET /scheduler/status
- GET/PUT /settings (weights + ssl_params + min_score_alert + signal_lookback_bars)

## Implemented (2026-06)
- [x] מנוע איתותים SSL Hybrid מלא (נרות 5 דק', 5 ימים) על כל ה-watchlist
- [x] מודל ניקוד סורק (gap/vol/float/rsi/atr/vwap; si+catalyst=0 כברירת מחדל - אין מקור נתונים חינמי)
- [x] Scheduler: 30 דק' לפני פתיחה (9:00 NY) ולפני סגירה (15:30 NY) + סריקה ידנית
- [x] דדופ איתותים (אותו טיקר+כיוון פעיל ב-4 שעות אחרונות)
- [x] דשבורד: כרטיסי מניות + sparklines, טבלת איתותים עם חיפוש/פילטרים, סטטוס שוק וסריקה הבאה
- [x] מחזור חיים: פעיל → בוצע (מחיר כניסה) → סגור (P&L סימולטיבי, win/loss/breakeven) / בוטל
- [x] היסטוריה: 8 מדדי סטטיסטיקה (win rate, P&L מצטבר וכו') + טבלה מלאה
- [x] הגדרות: סליידרים למשקלים + פרמטרים SSL + ציון מינימלי + חלון איתות
- [x] גרף SSL Hybrid מלא לכל טיקר (/chart/:ticker): קנבס עם נרות Heikin-Ashi, Baseline+channel, SSL1/SSL2, Exit line, סימוני איתותים, פילטר עוצמה, רענון אוטומטי 60ש' - API: GET /api/chart/{ticker}?bars=N
- [x] צליל התראה בדפדפן (WebAudio, כמו בקוד המקורי) על איתות חדש + toggle צליל נשמר ב-localStorage
- [x] ניווט לגרף מכרטיס מניה ומטיקר בטבלת האיתותים
- [x] Backtest היסטורי (/backtest): GET /api/backtest?days&horizon&ticker - סימולציית כניסה באיתות ויציאה אחרי X נרות על היסטוריית 5 דק' (עד 59 יום), פילוח לפי עוצמה (חזק/בינוני/חלש) וכיוון, טבלה לפי מניה עם "עוצמה מנצחת", גרף עמודות
- [x] Short Interest ופלואט אמיתיים מ-yfinance Ticker.info (shortPercentOfFloat, floatShares) במודל הניקוד, cache 12 שעות
- [x] Backtest עם Stop-Loss/Take-Profit: פרמטרים sl/tp אופציונליים, בדיקת High/Low לכל נר (SL קודם ל-TP - שמרני), פאנל פילוח יציאות (SL/TP/זמן)
- [x] תיקון race בדדופ סריקות (asyncio.Lock על run_scan)
- [x] "אמץ הגדרות" מה-Backtest: best_tier בתשובת ה-API, פאנל המלצה + כפתור אימוץ שמגדיר min_tier; הסורק מסנן איתותים מתחת לעוצמה המינימלית; select במסך ההגדרות (חלש/בינוני/חזק)
- [x] קטליזטור חדשותי אמיתי: yfinance Ticker.news (חלון 24 שעות, cache 30 דק'), מזין את משקל catalyst בניקוד; אייקון עיתון + tooltip עם הכותרת בטבלת האיתותים (news_title נשמר על האיתות)
- [x] Slippage ב-Backtest: פרמטר slippage (0-5%), מוחל נגד העסקה בכניסה וביציאה; שדה ב-UI + ציון בהסבר התוצאות
- [x] דוח סריקה (/report): רשימת סריקות אחרונות (GET /api/scans, /api/scans/{id}), טבלת דירוג מלאה לפי ציון (גאפ/נפח/RSI/ATR/SI/VWAP/חדשות/איתות), כרטיסי סיכום, חיפוש, הרצת סריקה מהעמוד
- [x] WebSocket במקום polling: /api/ws משדר quotes כל 60ש' + new_signals/scan_done אחרי כל סריקה; דשבורד עם באדג' LIVE/POLL, reconnect אוטומטי, ו-polling כ-fallback בלבד; ping keepalive
- [x] אופטימיזציית projection ב-/history/stats (המלצת deployment agent); deployment readiness: PASS עם כל הבדיקות ירוקות
- [x] בדיקות סופיות: 32/32 pytest + כל זרימות ה-UI (iteration_5)

## Backlog / Next
- (בוטל ע"י המשתמש 2026-06: התראות Telegram - רק התראות בתוך המערכת)
- (בוטל ע"י המשתמש 2026-06: שינוי לפורטפוליו מטבעות עם דירוגים - ההוראה בוטלה באותה הודעה)
- P3: cache SI ב-Mongo במקום זיכרון; אגרגציית $facet ב-stats אם הנתונים יגדלו מאוד
- P2: WebSocket/SSE במקום polling; Page Visibility API להפסקת polling בטאב מוסתר

## Deployment
- האפליקציה פרוסה בפרודקשן: https://market-pulse-pro-50.emergent.host (שינויים דורשים redeploy)

## Notes
- אין auth. אין מפתחות API.
- pnl_pct==0 נספר breakeven ולא נכלל ב-win_rate.
- מחוץ לשעות מסחר yfinance מחזיר נתוני יום המסחר האחרון.
