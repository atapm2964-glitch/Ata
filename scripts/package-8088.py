#!/usr/bin/env python3
"""Deterministic allowlisted handoff; no secrets, owner issuer, node_modules or DBs."""
from pathlib import Path
import hashlib,json,subprocess,zipfile
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'.cache/deliverables';OUT.mkdir(exist_ok=True,parents=True)
def write(z,name,data,stored=False):
 i=zipfile.ZipInfo(name,(2026,1,1,0,0,0));i.compress_type=zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED;i.create_system=3;i.external_attr=0o100644<<16;z.writestr(i,data)
def checksum(p):
 h=hashlib.sha256(p.read_bytes()).hexdigest();p.with_suffix(p.suffix+'.sha256').write_text(h+'  '+p.name+'\n');return h
def verify(p):
 with zipfile.ZipFile(p) as z:assert z.testzip() is None
art=json.loads((ROOT/'backend/art-manifest.json').read_text());assert len(art['items'])==88
artfile=OUT/'AtaVision-80.8.8-ArtPack.zip'
with zipfile.ZipFile(artfile,'w') as z:
 for _,item in sorted(art['items'].items()):
  b=(ROOT/'private/server-art'/item['name']).read_bytes()
  assert len(b)==item['bytes'] and hashlib.sha256(b).hexdigest()==item['sha256']
  write(z,item['name'],b,stored=True)
 write(z,'MANIFEST-16K-80.json',json.dumps(art,ensure_ascii=False,indent=2).encode(),stored=True)
verify(artfile);print(artfile.name,artfile.stat().st_size,checksum(artfile))
tracked=subprocess.check_output(['git','ls-files','android','windows','tests/fixtures'],cwd=ROOT,text=True).splitlines()
# No prebuilt outputs or keystore paths are part of the native source allowlist.
paths=[x for x in tracked if not any(part in x.split('/') for part in ['build','publish','.gradle']) and not x.endswith(('.keystore','.jks','.pfx','.pem'))]
paths += ['web/AtaVision-80.8.8-Offline.html','web/version.json','docs/RELEASE-80.8.8-fa.md','docs/START-80.8.8-fa.md','docs/RELEASE8088-BUILD.json','docs/TEST-SUMMARY-8088.json','docs/SCIENCE8088.json','docs/BROWSER8088.json','scripts/build-8088.py','scripts/package-8088.py','scripts/browser-offline82.mjs','scripts/check-v82.py','scripts/audit-server82-science.py','scripts/check-android-install.sh','scripts/report-android-evidence.py','backend/package.json','backend/package-lock.json','.github/workflows/build-all.yml']
if (ROOT/'docs/DELIVERY8088.json').exists():paths.append('docs/DELIVERY8088.json')
package=OUT/'AtaVision-80.8.8-HTML-Art-Source.zip';manifest=[]
with zipfile.ZipFile(package,'w') as z:
 def add(name,b):
  write(z,name,b);manifest.append({'path':name,'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()})
 for name in sorted(set(paths)):add(name,(ROOT/name).read_bytes())
 b=(ROOT/'private/received-v80/verified-80.html').read_bytes();assert hashlib.sha256(b).hexdigest()=='61ba80dd7b7c5a287a7f05db8198e31cb7f14647a0a2fb4ca6015ab22f76ce95';add('source/verified-80.html',b)
 add(artfile.name,artfile.read_bytes())
 write(z,'MANIFEST-SHA256.json',json.dumps(manifest,ensure_ascii=False,indent=2).encode())
verify(package)
with zipfile.ZipFile(package) as z:
 assert len(z.namelist())==len(set(z.namelist()))
 for row in json.loads(z.read('MANIFEST-SHA256.json')):
  b=z.read(row['path']);assert len(b)==row['bytes'] and hashlib.sha256(b).hexdigest()==row['sha256']
print(package.name,package.stat().st_size,checksum(package))
