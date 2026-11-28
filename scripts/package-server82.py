#!/usr/bin/env python3
"""Package only allowlisted server source, verified UI and optional verified art."""
from pathlib import Path
import hashlib,json,subprocess,zipfile
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'.cache/deliverables';OUT.mkdir(parents=True,exist_ok=True)
p=OUT/'AtaVision-82.0.0.0-Server-RC1.zip'
paths=subprocess.check_output(['git','ls-files','backend','web/cloud82.js','web/portal.html','web/portal.js','web/AtaVision-82.0.0.0-Offline.html','web/version.json','scripts','tests','docs','.dockerignore','README.md'],cwd=ROOT,text=True).splitlines()
# Keep historical milestone documents out of this installable package.
docs=['docs/SERVER82-BUILD.json','docs/TEST-SUMMARY-82.json','docs/BROWSER-SERVER82.json','docs/SCIENCE82-REAUDIT.json','docs/BACKEND-SCIENCE-82.json']
paths=[s for s in paths if not s.startswith('docs/') or s in docs]
paths=[s for s in paths if not s.startswith('scripts/') or s in ['scripts/build-server82.py','scripts/check-v82.py','scripts/audit-server82-science.py','scripts/audit-backend-science.py','scripts/browser-server82.mjs','scripts/package-server82.py']]
manifest=[]
with zipfile.ZipFile(p,'w',compression=zipfile.ZIP_DEFLATED) as z:
 def add(name,b):
  z.writestr(name,b);manifest.append({'path':name,'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()})
 for name in paths:add(name,(ROOT/name).read_bytes())
 baseline=ROOT/'private/received-v80/verified-80.html'
 if baseline.exists():
  b=baseline.read_bytes();assert hashlib.sha256(b).hexdigest()=='61ba80dd7b7c5a287a7f05db8198e31cb7f14647a0a2fb4ca6015ab22f76ce95';add('source/verified-80.html',b)
 art=json.loads((ROOT/'backend/art-manifest.json').read_text())
 for item in art['items'].values():
  b=(ROOT/'private/server-art'/item['name']).read_bytes();assert hashlib.sha256(b).hexdigest()==item['sha256'];add('art/'+item['name'],b)
 z.writestr('MANIFEST-SHA256.json',json.dumps(manifest,indent=2))
hash=hashlib.sha256(p.read_bytes()).hexdigest();(OUT/'AtaVision-82.0.0.0-Server-RC1.sha256').write_text(hash+'  '+p.name+'\n')
print(p,len(p.read_bytes()),hash)
