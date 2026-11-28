# وضعیت تحویل AtaVision 82 Preview

## بیلد موفق
- Commit: `1bf52a89cd221f726282ef7ce7e57274454da19f`
- Actions: https://github.com/atapm2964-glitch/Ata/actions/runs/46153648083
- HTML: success
- Android: success
- Windows portable + installer: success
- Release: عمداً غیرفعال، انتشار نهایی نشده است.

## دریافت باینری‌ها
در بخش Artifacts اجرای بالا:
- `apk-82`: شامل `AtaVision-82.0.0.0-Android.apk`
- `windows-82`: شامل EXE پرتابل و پوشهٔ Output با EXE نصب‌کننده
- `html-82`: HTML و metadata بیلد

برای دریافت Artifacts ممکن است ورود به GitHub لازم باشد. فایل‌ها در ZIP قرار دارند؛ اندازهٔ Artifact با اندازهٔ APK/EXE داخل آن متفاوت است.

## Drive
https://drive.google.com/drive/folders/1yE6LbABGLYh5F8rjdLI9jwNUDcIPM5Sp

HTML، گزارش ساخت، گزارش آزمون استاتیک، metadata و SHA256SUMS بارگذاری شدند. هش SHA-256 فایل HTML از metadata گوگل درایو با فایل محلی تطبیق داده شد:
`13b06593705902ad3055644b4e5074b1a157256460c96d573ad99c10ee5fbc67`

**APK و EXE در Drive بارگذاری نشده‌اند.** انتقال از GitHub Actions در این محیط به علت مسدودبودن میزبان Azure Blob Storage خروجی‌ها شکست خورد. برای تکمیل دستی، Artifacts را از لینک اجرای موفق دانلود و ZIP را استخراج کنید؛ سپس APK و هر دو EXE را در پوشهٔ Drive بالا بارگذاری کنید. هیچ توکن یا رمز عبوری نباید در چت ارسال شود.

## این موارد انجام نشده‌اند
- آزمون نصب/اجرای واقعی Android و Windows، Defender/SmartScreen
- اثبات تطابق کامل با v80 یا همهٔ اجزای iOS 27
- تبدیل یا جایگزینی همهٔ عکس‌ها با منابع اصیل ۱۶K
- تضمین صفر باگ یا بررسی مستقل چند هوش مصنوعی

APK با گواهی debug موقت CI امضا شده، EXEها Authenticode ندارند و WebView2 Runtime لازم است. نسخهٔ قبلی را برای نصب آزمایشی حذف نکنید. تکمیل نسخهٔ نهایی نیازمند مبنای تأییدشدهٔ ۸۰، منابع تصویری اصلی با وضوح بالا و آزمون دستگاه واقعی است.
