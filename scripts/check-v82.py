#!/usr/bin/env python3
"""Reproducible static checks; does NOT certify runtime correctness."""
import hashlib
import json
import re
import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
path = ROOT / 'web/AtaVision-82.0.0.0-Offline.html'
text = path.read_text()

class Scripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.current = None
        self.items = []
    def handle_starttag(self, tag, attrs):
        if tag == 'script':
            self.current = (dict(attrs), [])
    def handle_data(self, data):
        if self.current is not None:
            self.current[1].append(data)
    def handle_endtag(self, tag):
        if tag == 'script' and self.current is not None:
            self.items.append(self.current)
            self.current = None

parser = Scripts()
parser.feed(text)
checks = []
for i, (attrs, data) in enumerate(parser.items):
    if attrs.get('src') or attrs.get('type', '') not in ('', 'text/javascript', 'application/javascript', 'module'):
        continue
    with tempfile.TemporaryDirectory() as tmp:
        js = Path(tmp) / ('script.mjs' if attrs.get('type') == 'module' else 'script.js')
        js.write_text(''.join(data))
        result = subprocess.run(['node', '--check', str(js)], capture_output=True, text=True)
        checks.append({'name': f'inline_script_{i}_syntax', 'passed': result.returncode == 0,
                       'error': result.stderr[:1000] if result.returncode else None})
for name, ok in {
    'version_metadata': '82.0.0.0' in text,
    'rtl': 'dir="rtl"' in text,
    'functional_selectors': '.glass-dock,.ios-toolbar,.dock-menu,.av82-appearance{' in text,
    'transparency_connected': 'calc(var(--av-transparency) * 100%)' in text,
    'reduced_motion': 'prefers-reduced-motion' in text,
    'high_contrast': 'forced-colors:active' in text,
}.items():
    checks.append({'name': name, 'passed': ok})
report = {'version': '82.0.0.0', 'status': 'preview',
          'html_sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
          'checks': checks, 'static_passed': all(x['passed'] for x in checks),
          'browser_runtime_tested': False, 'actual_android_install_tested': False,
          'actual_windows_install_tested': False, 'antivirus_tested': False,
          'v80_feature_parity_verified': False, 'all_images_16k': False,
          'independent_multi_model_review': False}
(ROOT / 'docs/TEST-SUMMARY-82.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
print(json.dumps(report, ensure_ascii=False, indent=2))
raise SystemExit(0 if report['static_passed'] else 1)
