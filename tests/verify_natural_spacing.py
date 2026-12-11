#!/usr/bin/env python3
"""Compile bare ExPex and the editor's before/with/after arrow states."""
from pathlib import Path
import argparse,json,os,re,shutil,subprocess,tempfile
ROOT=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--tex-root',type=Path,required=True);args=p.parse_args()
env=os.environ.copy()
for key in ['TEXINPUTS','TFMFONTS','VFFONTS','T1FONTS','TEXFONTMAPS','ENCFONTS']:env[key]=str(args.tex_root.resolve())+'//:'
fixtures=json.loads(subprocess.check_output(['gjs','-m',str(ROOT/'tests/export_reference.js')],text=True))
plain=next(f['latex'] for f in fixtures if f['name']=='spacing-plain')
arrow=next(f['latex'] for f in fixtures if f['name']=='spacing-between-rows')
natural=r'''\begingl
\gla {\markpos{word}I} saw the dog$_i$ //
\glb {\markpos{gloss}\textsc{1sg}} see.\textsc{pst} \textsc{def} dog$_i$ //
\glft I saw the dog. //
\endgl'''
preamble=r'''\documentclass{ling-200b}\pagestyle{empty}\pdfmapfile{+libertine.map}\pdfmapfile{+newtx.map}\pdfmapfile{+MnSymbol.map}
\newwrite\positions\immediate\openout\positions=positions.txt
\def\markpos#1{\pdfsavepos\write\positions{#1 y=\the\pdflastypos}}
\begin{document}\ex
'''
with tempfile.TemporaryDirectory(prefix='gloss-natural-') as directory:
 work=Path(directory);shutil.copy(ROOT/'ling-200b.cls',work/'ling-200b.cls');distances={}
 for name,code in [('bare ExPex',natural),('before arrow',plain),('with arrow',arrow),('after deletion',plain)]:
  code=code.replace(r'\gla I ',r'\gla \markpos{word}I ').replace(r'\gla \tkn{w1}{I}',r'\gla \tkn{w1}{\markpos{word}I}').replace(r'\glb \textsc{1sg}',r'\glb \markpos{gloss}\textsc{1sg}')
  (work/'example.tex').write_text(preamble+code+'\n'+r'\xe\end{document}')
  for _ in range(2):
   result=subprocess.run(['pdflatex','-interaction=nonstopmode','-halt-on-error','example.tex'],cwd=work,env=env,capture_output=True,text=True)
   assert result.returncode==0,result.stdout[-2000:]
  positions={name:int(y) for name,y in re.findall(r'(word|gloss) y=(\d+)',(work/'positions.txt').read_text())}
  distances[name]=(positions['word']-positions['gloss'])/65536
 for name in ['before arrow','after deletion']:assert abs(distances[name]-distances['bare ExPex'])<.001,distances
 assert distances['with arrow']>distances['bare ExPex'],distances
 print('Compiled word/gloss baseline distances (pt):',json.dumps(distances))
