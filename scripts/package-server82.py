#!/usr/bin/env python3
"""Package only allowlisted server source, verified UI and optional verified art."""
from pathlib import Path
import hashlib,json,subprocess,zipfile,argparse
parser=argparse.ArgumentParser()
parser.add_argument('--name',default='AtaVision-82.0.0.0-Server-RC1.zip',help='Output basename')
args=parser.parse_args()
assert Path(args.name).name==args.name and args.name.endswith('.zip'), 'Use a ZIP basename only'
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'.cache/deliverables';OUT.mkdir(parents=True,exist_ok=True)
p=OUT/args.name
paths=subprocess.check_output(['git','ls-files','backend','web/cloud82.js','web/portal.html','web/portal.js','web/AtaVision-82.0.0.0-Offline.html','web/version.json','scripts','tests','docs','.dockerignore','README.md','LOCAL-START-fa.md','Start-Local.cmd','Setup-Local.cmd','local82.sh'],cwd=ROOT,text=True).splitlines()
# Keep historical milestone documents out of this installable package.
docs=['docs/SERVER82-BUILD.json','docs/TEST-SUMMARY-82.json','docs/BROWSER-SERVER82.json','docs/SCIENCE82-REAUDIT.json','docs/BACKEND-SCIENCE-82.json','docs/SERVER82-MEDIA-TEST.json','docs/SERVER82-RC1-r2-fa.md','docs/SERVER82-RC1-r3-fa.md']
paths=[s for s in paths if not s.startswith('docs/') or s in docs]
paths=[s for s in paths if not s.startswith('scripts/') or s in ['scripts/build-server82.py','scripts/check-v82.py','scripts/audit-server82-science.py','scripts/audit-backend-science.py','scripts/browser-server82.mjs','scripts/package-server82.py','scripts/check-server82-media.mjs','scripts/local82.mjs','scripts/local82.test.mjs']]
manifest=[]
with zipfile.ZipFile(p,'w',compression=zipfile.ZIP_DEFLATED) as z:
 def write(name,b):
  info=zipfile.ZipInfo(name,date_time=(2026,1,1,0,0,0))
  info.compress_type=zipfile.ZIP_DEFLATED
  info.create_system=3
  info.external_attr=0o100644 << 16
  z.writestr(info,b)
 def add(name,b):
  write(name,b);manifest.append({'path':name,'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()})
 for name in sorted(paths):add(name,(ROOT/name).read_bytes())
 baseline=ROOT/'private/received-v80/verified-80.html'
 if baseline.exists():
  b=baseline.read_bytes();assert hashlib.sha256(b).hexdigest()=='61ba80dd7b7c5a287a7f05db8198e31cb7f14647a0a2fb4ca6015ab22f76ce95';add('source/verified-80.html',b)
 art=json.loads((ROOT/'backend/art-manifest.json').read_text())
 for _,item in sorted(art['items'].items()):
  b=(ROOT/'private/server-art'/item['name']).read_bytes();assert hashlib.sha256(b).hexdigest()==item['sha256'];add('art/'+item['name'],b)
 write('MANIFEST-SHA256.json',json.dumps(manifest,indent=2))
# Verify the final archive, not only its source files.
with zipfile.ZipFile(p) as z:
 assert z.testzip() is None
 assert len(z.namelist())==len(set(z.namelist()))
 for item in json.loads(z.read('MANIFEST-SHA256.json')):
  b=z.read(item['path']);assert len(b)==item['bytes'] and hashlib.sha256(b).hexdigest()==item['sha256']
hash=hashlib.sha256(p.read_bytes()).hexdigest();p.with_suffix('.sha256').write_text(hash+'  '+p.name+'\n')
print(p,len(p.read_bytes()),hash)
