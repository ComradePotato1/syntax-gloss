#!/usr/bin/env python3
"""Version the complete ES-module graph for GitHub Pages cache-safe releases.

Usage: python3 tools/version-assets.py RELEASE
       python3 tools/version-assets.py --check
"""
from pathlib import Path
import argparse,re
ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('release',nargs='?')
parser.add_argument('--check',action='store_true')
args=parser.parse_args()
html=(ROOT/'index.html').read_text()
entry=re.search(r'js/app\.js\?v=([^"\s]+)',html)
release=args.release or (entry[1] if args.check and entry else None)
if not release or not re.fullmatch(r'[A-Za-z0-9._-]+',release):parser.error('Provide a release identifier, or use --check with an existing versioned entry point.')
imports=re.compile(r'''((?:\bfrom\s*|\bimport\s*\(\s*)['"])(\.\.?/[^'"?]+\.js)(?:\?v=([^'"]+))?(['"])''')
errors=[];count=0
for path in sorted([*(ROOT/'js').glob('*.js'),*(ROOT/'tests').glob('*.js')]):
 source=path.read_text()
 for match in imports.finditer(source):
  count+=1
  if match[3]!=release:errors.append(f'{path.relative_to(ROOT)}: {match[2]} needs ?v={release}')
 if not args.check:
  updated=imports.sub(lambda m:m[1]+m[2]+'?v='+release+m[4],source)
  if updated!=source:path.write_text(updated)
for asset in ['styles.css','js/app.js']:
 pattern=re.compile(re.escape(asset)+r'\?v=([^"\s]+)')
 if not pattern.search(html) or pattern.search(html)[1]!=release:errors.append(f'index.html: {asset} needs ?v={release}')
 if not args.check:html=pattern.sub(asset+'?v='+release,html)
if args.check and errors:raise SystemExit('\n'.join(errors))
if not args.check:(ROOT/'index.html').write_text(html)
print(f'Asset release {release}: {count} module imports '+('verified' if args.check else 'versioned'))
