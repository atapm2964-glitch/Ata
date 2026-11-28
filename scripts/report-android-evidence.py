#!/usr/bin/env python3
"""Expose bounded non-secret blank-emulator diagnostics via check annotations.
Actions log storage can be inaccessible to the development sandbox.
"""
from pathlib import Path
import json
folder=Path('evidence')
checks={}
for name in ['android-api.txt','integrity.txt','install.txt','launch.txt','process.txt','same-artifact-reinstall.txt','crashes.txt','hierarchy-status.txt']:
 p=folder/name
 text=p.read_text(errors='replace') if p.exists() else '(not generated; inspect emulator setup or earlier step)'
 checks[name]=text[:2500]
 escaped=(name+': '+text[:2500]).replace('%','%25').replace('\r','%0D').replace('\n','%0A')
 print('::notice title=Android evidence::'+escaped)
folder.mkdir(exist_ok=True)
(folder/'summary.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n')
