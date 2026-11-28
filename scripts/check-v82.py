#!/usr/bin/env python3
"""Parse every actual inline script; static checks are not runtime certification."""
import hashlib,json,subprocess,tempfile,argparse
args=argparse.ArgumentParser()
args.add_argument('--server',action='store_true')
args.add_argument('--version',default='82.0.0.0',choices=['82.0.0.0','80.8.8'])
options=args.parse_args()
server=options.server
version=options.version
from html.parser import HTMLParser
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
p=ROOT/(f'web/AtaVision-{version}-Server.html' if server else f'web/AtaVision-{version}-Offline.html');s=p.read_text()
class Scripts(HTMLParser):
 def __init__(self):super().__init__();self.current=None;self.items=[]
 def handle_starttag(self,tag,attrs):
  if tag=='script':self.current=(dict(attrs),[])
 def handle_data(self,data):
  if self.current is not None:self.current[1].append(data)
 def handle_endtag(self,tag):
  if tag=='script' and self.current is not None:self.items.append(self.current);self.current=None
parser=Scripts();parser.feed(s);checks=[]
for i,(attrs,data) in enumerate(parser.items):
 if attrs.get('src') or attrs.get('type','') not in ('','text/javascript','application/javascript','module'):continue
 with tempfile.TemporaryDirectory() as tmp:
  js=Path(tmp)/('script.mjs' if attrs.get('type')=='module' else 'script.js');js.write_text(''.join(data))
  result=subprocess.run(['node','--check',str(js)],capture_output=True,text=True)
  checks.append({'name':f'inline_script_{i}_syntax','passed':result.returncode==0})
for name,ok in {'version':version in s,'rtl':'dir="rtl"' in s,'edition_correct':('/api/v1/' in s and 'av82-cloud' in s) if server else ('/api/v1/' not in s and 'av82-cloud' not in s and "connect-src 'none'" in s),'privacy_matches_mode':('هیچ داده‌ای به سرور ارسال نمی‌شود.' not in s) if server else ('هیچ داده‌ای به سرور ارسال نمی‌شود.' in s),'motion_accessibility':'prefers-reduced-motion' in s,'contrast_accessibility':'forced-colors' in s}.items():checks.append({'name':name,'passed':ok})
r={'status':'server-release-candidate' if server else 'standalone-release-candidate','html_sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'checks':checks,'static_passed':all(c['passed'] for c in checks),'actual_android_install_tested':False,'actual_windows_install_tested':False,'antivirus_tested':False,'independent_multi_model_review':False,'zero_bug_guarantee':False}
(ROOT/('docs/TEST-SUMMARY-8088.json' if version=='80.8.8' else 'docs/TEST-SUMMARY-82.json' if server else 'docs/TEST-SUMMARY-OFFLINE82.json')).write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n');print(json.dumps(r,indent=2));raise SystemExit(0 if r['static_passed'] else 1)
