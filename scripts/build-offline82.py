#!/usr/bin/env python3
"""Build the independent edition ONLY from the byte-verified v80 source.
No new subscription policy or key is invented: inherited verifier is unchanged.
"""
from pathlib import Path
import hashlib,json,re,sys
ROOT=Path(__file__).resolve().parents[1]
source=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'private/received-v80/verified-80.html'
b=source.read_bytes()
assert hashlib.sha256(b).hexdigest()=='61ba80dd7b7c5a287a7f05db8198e31cb7f14647a0a2fb4ca6015ab22f76ce95','Unverified original rejected'
original=b.decode('utf8');s=original
assert s.count('80.0.0.0')==3
s=s.replace('80.0.0.0','82.0.0.0')
# No huge renders are bundled in the current native build; do not claim they are.
s=s.replace('۸۸ تصویر علمی در برنامه آفلاین‌اند. فایل‌های ۱۵٬۳۶۰×۹٬۶۰۰ در APK همراه برنامه هستند؛ در HTML و ویندوز، در هر نوبت استفاده بستهٔ اختیاری ۱۶K را انتخاب کن و تصویر دلخواهت را پس از بررسی هش دانلود کن.',
 '۸۸ پیش‌نمایش علمی همراه برنامه‌اند. برای فایل‌های بزرگ ۱۵۳۶۰×۹۶۰۰، بستهٔ اختیاری تصاویر را از بخش مربوط انتخاب کن؛ فایل‌های بزرگ داخل این APK نیستند. ابعاد فایل به‌تنهایی اثبات جزئیات اصیل ۱۶K نیست.')
s=s.replace('All 88 illustrated previews work offline. The Android APK includes the original 15360 x 9600 WebP renders; HTML and Windows can open the optional offline 16K art ZIP to download individual verified images.',
 'All 88 illustrated previews are bundled. Large 15360 x 9600 images require the optional local art ZIP; they are not inside this APK. Dimensions do not prove native 16K detail.')
# Preserve all scripts, including legacy backup/restore and subscription verification.
def literals(text,anchor):return json.JSONDecoder().raw_decode(text,text.index(anchor)+len(anchor))[0]
for anchor in ['const PHYSICS_DATA = ','const ART = Object.freeze(']:assert literals(s,anchor)==literals(original,anchor)
buy=re.search(r"const PRO_BUY_TEXT_FA='([^']+)';",original).group(1)
assert buy in s
for start,end in [('async function proSignedClaims','// A small on-device rollback detector'),('async function proStatus','function proRefreshAnalysisIcon')]:
 assert s[s.index(start):s.index(end)]==original[original.index(start):original.index(end)]
assert '/api/v1/' not in s and 'av82-cloud' not in s
out=ROOT/'web/AtaVision-82.0.0.0-Offline.html';out.write_text(s)
report={'input_sha256':hashlib.sha256(b).hexdigest(),'output_sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'mode':'standalone, original local storage and backup behavior; no mandatory server','physics_data_unchanged':True,'art_previews_unchanged':True,'purchase_text_unchanged':True,'inherited_license_verifier_unchanged':True,'license_policy':'Inherited v80 verifier/keys and storage retained provisionally; no new issuance or transfer policy decided','native_installation_verified':False}
(ROOT/'docs/OFFLINE82-BUILD.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report,ensure_ascii=False,indent=2))
