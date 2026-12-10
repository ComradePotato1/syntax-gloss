#!/usr/bin/env python3
"""Optional two-pass checks against the actual ling-200b.cls document class.

Use --tex-root for a local TeX package tree when these packages are not installed.
Nothing is downloaded. --update explicitly refreshes the recorded references.
"""
from pathlib import Path
import argparse
import json
import os
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--tex-root', type=Path)
parser.add_argument('--update', action='store_true')
args = parser.parse_args()
fixtures = json.loads(subprocess.check_output(['gjs', '-m', str(ROOT/'tests/export_reference.js')], text=True))
env = os.environ.copy()
if args.tex_root:
    for key in ['TEXINPUTS', 'TFMFONTS', 'VFFONTS', 'T1FONTS', 'TEXFONTMAPS', 'ENCFONTS']:
        env[key] = str(args.tex_root.resolve())+'//:'
with tempfile.TemporaryDirectory(prefix='syntaxgloss-tex-') as directory:
    work = Path(directory)
    shutil.copy(ROOT/'ling-200b.cls', work/'ling-200b.cls')
    for fixture in fixtures:
        tex = r'\documentclass{ling-200b}\title{Test}\author{Test}\classnum{test}\classtitle{test}\pdfmapfile{+libertine.map}\pdfmapfile{+newtx.map}\pdfmapfile{+MnSymbol.map}\pagestyle{empty}\begin{document}\ex'+'\n'+fixture['latex'].replace(r'\glft ', r'\glft \tikz[remember picture,baseline=0pt]{\coordinate (sgtranslation);} ').replace(r'\glpreamble ', r'\glpreamble \tikz[remember picture,baseline=0pt]{\coordinate (sgpreamble);} ')+'\n'+r'\begin{tikzbracket}'+'\n'
        for name in fixture.pop('cells') + ['sgtranslation'] + (['sgpreamble'] if fixture['state'].get('preamble') else []):
            for anchor in ['west', 'east', 'north', 'south', 'center', 'base']:
                tex += r'\pgfextractx{\dimen0}{\pgfpointanchor{'+name+'}{'+anchor+r'}}\pgfextracty{\dimen2}{\pgfpointanchor{'+name+'}{'+anchor+r'}}\typeout{CELL '+name+' '+anchor+r' x=\the\dimen0;y=\the\dimen2}'+'\n'
        tex += r'\end{tikzbracket}\xe\end{document}'
        (work/'example.tex').write_text(tex)
        for _ in range(2):
            result = subprocess.run(['pdflatex', '-interaction=nonstopmode', '-halt-on-error', 'example.tex'], cwd=work, env=env, capture_output=True, text=True, timeout=40)
            if result.returncode:
                raise RuntimeError(result.stdout[-3000:])
        measured = {}
        for name, anchor, x, y in re.findall(r'CELL (\w+) (\w+) x=([-\d.]+)pt;y=([-\d.]+)pt', result.stdout):
            measured.setdefault(name, {})[anchor] = [float(x), -float(y)]
        translation = measured.pop('sgtranslation')['center'][1] - measured['w1']['base'][1]
        if 'sgpreamble' in measured:
            preamble = measured.pop('sgpreamble')['center'][1] - measured['w1']['base'][1]
            if args.update: fixture['preambleBaselinePt'] = preamble
            else: assert abs(preamble - fixture['preambleBaselinePt']) < .002
        if args.update:
            fixture['translationBaselinePt'] = translation
            fixture['native'] = measured
        else:
            assert abs(translation - fixture['translationBaselinePt']) < .002, (fixture['name'], 'translation baseline', translation)
            for name, anchors in fixture['native'].items():
                for anchor, expected in anchors.items():
                    assert max(abs(a-b) for a, b in zip(measured[name][anchor], expected)) < .002, (fixture['name'], name, anchor, measured[name][anchor], expected)
        print(f"Compiled {fixture['name']}: {len(measured)} named cells", flush=True)
if args.update:
    (ROOT/'tests/tex-reference.json').write_text(json.dumps(fixtures, indent=2, ensure_ascii=False)+'\n')
