#!/usr/bin/env python3
"""Compile the maintained app_pro.html layout into worker.js for deployment.

This does not read or update any data. Run after changing the native HTML.
"""
import argparse
import json
import re
from pathlib import Path
root=Path(__file__).resolve().parent
html=(root/'app_pro.html').read_text(encoding='utf-8')
worker=root/'worker.js'
source=worker.read_text(encoding='utf-8')
parts=[
    ('NATIVE_APP_SHELL',r'<!-- BEGIN NATIVE APP LAYOUT -->\n(.*?)<!-- END NATIVE APP LAYOUT -->'),
    ('NATIVE_APP_STYLE',r'<style id="btNativeStyle">(.*?)</style>'),
    ('NATIVE_APP_INTERACTION',r'<script id="btNativeInteraction">(.*?)</script>'),
]
result=source
for name,pattern in parts:
    match=re.search(pattern,html,re.S)
    if not match:raise SystemExit(f'Missing {name} in app_pro.html')
    value=json.dumps(match.group(1),ensure_ascii=False)
    result,count=re.subn(r'^const '+name+r' = .*;$',lambda m:'const '+name+' = '+value+';',result,flags=re.M)
    if count!=1:raise SystemExit(f'Expected one {name} constant, got {count}')
parser=argparse.ArgumentParser()
parser.add_argument('--check',action='store_true')
args=parser.parse_args()
if args.check:
    if result!=source:raise SystemExit('HTML and Worker differ; run python3 sync_native_ui.py')
    print('HTML and Worker match')
else:
    worker.write_text(result,encoding='utf-8')
    print('Compiled app_pro.html into worker.js')
