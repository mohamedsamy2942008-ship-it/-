# GOAL FIGHT — 2D Combat Soccer & Sports Wrestling

لعبة كرة قدم قتالية ومصارعة رياضية ثنائية الأبعاد (2D) خفيفة وسلسة مع نظام تحكم احترافي للموبايل، ومولتي بلاير حقيقي عبر WebSocket، وتكامل Firebase كامل (Authentication + Cloud Firestore + Security Rules).

## المجلدات الأساسية
- `src/game/` — محرك اللعب والملعب ثنائي الأبعاد (`GoalFight2DEngine.ts`)، الفيزياء المشتركة (`physics.ts`)، والمؤثرات الصوتية Web Audio (`audio.ts`).
- `server.ts` — خادم Express + WebSocket السلطوي لإدارة الغرف، البحث عن منافس، مزامنة الحركة والكرة والنتيجة (30Hz)، معالجة الانقطاع وإعادة الاتصال، وواجهة رفع الأصول الآمنة `/api/assets/*`.
- `src/firebase/` — تهيئة Firebase (`config.ts`)، تسجيل الدخول (`auth.ts`)، خدمات Firestore (`firestoreService.ts`)، ومعالج الأخطاء (`errors.ts`).
- `src/components/` — شاشات اللعبة، الجوي ستيك والأزرار القابلة للتخصيص للموبايل، المتجر، البطولات، الملف الشخصي، الأونلاين، ولوحة الإدارة المحمية.
- `Assets/Players/` — ضع صور اللاعبين هنا (PNG / JPG / WebP) أو ارفعها مباشرة من داخل شاشة **PLAYERS**.
- `Assets/Stadiums/` — ضع صور وتصميمات الملاعب هنا أو ارفعها من داخل شاشة **STADIUMS**.
- `Assets/Animations/` — مجلد ملفات ووصف الحركات (GLB / JSON).

## التشغيل المحلي
```bash
npm install
npm run dev
```
ثم افتح المتصفح على: `http://localhost:3000`

## بناء النسخة النهائية
```bash
npm run build
npm start
```

## إعداد Firebase
1. تأكد من ملف `firebase-applet-config.json` الناتج عن ربط المشروع.
2. لتفعيل تسجيل الدخول بالبريد الإلكتروني وكلمة المرور بجانب **Google Sign-In**:
   افتح Firebase Console -> Authentication -> Sign-in method -> فعّل **Email/Password**.
3. قواعد الأمان موجودة في `firestore.rules`، وبنية البيانات في `firebase-blueprint.json`.

## إضافة لاعب جديد أو ملعب جديد
- أضف كائناً جديداً داخل `src/data/roster.ts` (أو من لوحة الإدارة داخل اللعبة).
- ارفع صورته داخل مجلد `Assets/Players/<id>.png` أو عبر زر **رفع صورة اللاعب** في واجهة **PLAYERS**.
- لا تحتاج لتعديل محرك اللعبة أو الفيزياء.

## التصدير إلى Android APK
المشروع جاهز بالكامل للتصدير إلى تطبيق أندرويد (ملف `capacitor.config.json` جاهز بالفعل مع وضع العرض الأفقي الكامل).

### الطريقة الأسهل (تلقائياً عبر GitHub بدون Android Studio)
1. اربط وصدّر المشروع إلى حسابك في GitHub (من زر GitHub).
2. بمجرد رفع الملفات، سيبدأ المسار التلقائي الموجود في `.github/workflows/build-android-apk.yml`.
3. افتح تبويب **Actions** داخل المستودع، وبعد انتهاء البناء حمّل الملف **`GOAL-FIGHT-Android-APK`** (`app-debug.apk`) وثبّته على هاتفك مباشرة.

### الطريقة المحلية (عبر Android Studio)
```bash
npm install
npm run build
npm install --no-save @capacitor/core@^7.0.0 @capacitor/cli@^7.0.0 @capacitor/android@^7.0.0
npx cap add android
npx cap sync android
npx cap open android
```
بعد فتح المشروع في Android Studio، اختر **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.

> ملاحظة للمباريات أونلاين داخل الـ APK: تأكد من استضافة الخادم (`server.ts`) على رابط HTTPS عام وتحديث رابط WebSocket إذا كان خارج النطاق نفسه.

