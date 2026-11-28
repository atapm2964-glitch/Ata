#!/usr/bin/env python3
"""Rebuild server UI from the hash-verified v80 release. Never accepts other input."""
from pathlib import Path
import hashlib
import json
import re
import sys
ROOT = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'private/received-v80/verified-80.html'
raw = source.read_bytes()
assert hashlib.sha256(raw).hexdigest() == '61ba80dd7b7c5a287a7f05db8198e31cb7f14647a0a2fb4ca6015ab22f76ce95', 'Unverified v80 input rejected'
s = raw.decode('utf8')
original = s
s = s.replace('content="80.0.0.0"', 'content="82.0.0.0"').replace("APP_VERSION='80.0.0.0'", "APP_VERSION='82.0.0.0'")
s = s.replace("connect-src 'none'", "connect-src 'self'", 1).replace("script-src 'unsafe-inline'", "script-src 'self' 'unsafe-inline'", 1)
s = s.replace("img-src data: file: blob:", "img-src 'self' data: file: blob:", 1)
s = s.replace('</head>', '<style>html{visibility:hidden}</style></head>', 1)
# Retain v80 signed-code verifier ONLY for importing/exporting archived backup data.
# Live entitlement functions are overridden by the server-authoritative integration.
s = s.replace('placeholder="AV80.…"', 'placeholder="AV82.…"')
# The exact purchase paragraph and displayed prices are deliberately not changed.
s = s.replace('اعتبار هر کد از لحظهٔ صدور آغاز و پس از ماه‌های تقویمی تعیین‌شده پایان می‌یابد. در حالت آفلاین ساعت دستگاه قابل دستکاری است.',
              'اعتبار کد از صدور آغاز می‌شود. در نسخهٔ سرور، بررسی اعتبار و ابطال آنلاین است؛ کدهای قدیمی فقط دادهٔ پشتیبان‌اند.')
# Correct inherited offline/privacy statements for the new server edition.
s = s.replace('هیچ داده‌ای به سرور ارسال نمی‌شود.', 'حساب روی سرور است؛ پشتیبان فقط با تأیید شما ارسال می‌شود.')
s = s.replace('Hich dadeh-i be server ersal nemishavad.', 'Account data is stored on the server; backup upload requires consent.')
s = s.replace("offline:['آفلاین و امن','Aflayn va Amn']", "offline:['متصل به سرور','Server Edition']")
s = s.replace('Physics · Offline', 'Physics · Server')
s = s.replace('آفلاین و حریم خصوصی', 'سرور و حریم خصوصی')
s = s.replace('محتوا و محاسبات داخل برنامه‌اند؛ برای اجرای HTML، ویندوز یا اندروید به اینترنت نیاز نیست. پیشرفت در حافظهٔ محلی همین برنامه/مرورگر ذخیره می‌شود؛ حساب ابری یا همگام‌سازی نداریم. برای انتقال، فایل JSON پشتیبان را از تنظیمات دریافت و در دستگاه مقصد بازیابی کن.', 'رابط و محاسبات تعاملی در مرورگر اجرا می‌شوند. ورود و اشتراک به سرور نیاز دارند. پیشرفت محلی است؛ پشتیبان کامل را با دکمهٔ حساب و سرور و تأیید خود روی سرور ذخیره یا بازیابی کنید. روی دستگاه مشترک، برای هر حساب از نمایهٔ مرورگر جداگانه استفاده کنید.')
s = s.replace('Mohtava va mohasebat dakhel-e barnameh-and; HTML, Windows va Android offline-and. Pishraft ruye hamin dastgah zakhireh mishavad; baraye enteghal az backup JSON estefadeh kon.', 'Server login and license checks need a connection. Full-backup upload and restore are explicit; changes are not automatically synced.')
s = s.replace('۸۸ تصویر علمی در برنامه آفلاین‌اند. فایل‌های ۱۵٬۳۶۰×۹٬۶۰۰ در APK همراه برنامه هستند؛ در HTML و ویندوز، در هر نوبت استفاده بستهٔ اختیاری ۱۶K را انتخاب کن و تصویر دلخواهت را پس از بررسی هش دانلود کن.', '۸۸ پیش‌نمایش حفظ شده‌اند. تصاویر بزرگ ۱۵۳۶۰×۹۶۰۰ از بخش حساب و سرور دریافت می‌شوند، اگر بستهٔ تصاویر روی سرور نصب باشد. ابعاد فایل اثبات جزئیات اصیل ۱۶K نیست. روش واردکردن ZIP محلی نیز باقی است.')
s = s.replace('All 88 illustrated previews work offline. The Android APK includes the original 15360 x 9600 WebP renders; HTML and Windows can open the optional offline 16K art ZIP to download individual verified images.', '88 previews are retained. Large images are available through the server panel if the art pack is installed, or through the local ZIP importer. Dimensions alone do not prove native detail.')
s = s.replace('</body>', '<script>\n'+(ROOT/'web/cloud82.js').read_text()+'\n</script>\n</body>')
def literal(text, anchor):
    return json.JSONDecoder().raw_decode(text, text.index(anchor)+len(anchor))[0]
for anchor in ['const PHYSICS_DATA = ', 'const ART = Object.freeze(']:
    assert literal(s,anchor)==literal(original,anchor), 'Scientific content changed'
oldbuy=re.search(r"const PRO_BUY_TEXT_FA='([^']+)';",original).group(1)
assert oldbuy in s
out=ROOT/'web/AtaVision-82.0.0.0-Offline.html'
out.write_text(s)
report={'input_sha256':hashlib.sha256(raw).hexdigest(),'output_sha256':hashlib.sha256(out.read_bytes()).hexdigest(),
 'physics_data_unchanged':True,'art_previews_unchanged':True,'purchase_text_unchanged':True,
 'source':'verified v80 recovered from hash-verified APK','mode':'server-backed, authenticated, explicit full-backup sync',
 'offline_entitlement':False,'legacy_code_import_is_not_server_entitlement':True}
(ROOT/'docs/SERVER82-BUILD.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
