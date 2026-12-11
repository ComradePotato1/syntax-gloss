#!/usr/bin/env python3
"""Measure native ExPex cells using zero-size test markers; --update records them."""
from pathlib import Path
import argparse,json,os,re,shutil,subprocess,tempfile
ROOT=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--tex-root',type=Path);p.add_argument('--update',action='store_true');args=p.parse_args()
fixtures=json.loads(subprocess.check_output(['gjs','-m',str(ROOT/'tests/export_reference.js')],text=True))
env=os.environ.copy()
if args.tex_root:
 for key in ['TEXINPUTS','TFMFONTS','VFFONTS','T1FONTS','TEXFONTMAPS','ENCFONTS']:env[key]=str(args.tex_root.resolve())+'//:'
with tempfile.TemporaryDirectory(prefix='syntaxgloss-tex-') as directory:
 work=Path(directory);shutil.copy(ROOT/'ling-200b.cls',work/'ling-200b.cls')
 for f in fixtures:
  markers=r'\newcommand{\sgmeasure}[2]{\tikz[remember picture,overlay,baseline=0pt]{\coordinate (start-#1);}#2\tikz[remember picture,overlay,baseline=0pt]{\coordinate (end-#1);}}'
  tex=r'\documentclass{ling-200b}\pdfmapfile{+libertine.map}\pdfmapfile{+newtx.map}\pdfmapfile{+MnSymbol.map}\pagestyle{empty}'+markers+r'\begin{document}\ex'+'\n'+f.pop('markedLatex')+'\n'+r'\begin{tikzbracket}'+'\n'
  cells=f.pop('cells');endpoints=f.pop('endpoints');names=['start-'+n for n in cells+['translation']+(['preamble'] if f['state'].get('preamble') else [])]+['end-'+n for n in cells]+endpoints
  for name in names:
   for anchor in (['west','east','north','south','center','base'] if name in endpoints else ['center']):
    tex+=r'\pgfextractx{\dimen0}{\pgfpointanchor{'+name+'}{'+anchor+r'}}\pgfextracty{\dimen2}{\pgfpointanchor{'+name+'}{'+anchor+r'}}\typeout{CELL '+name+' '+anchor+r' x=\the\dimen0;y=\the\dimen2}'+'\n'
  tex+=r'\end{tikzbracket}\xe\end{document}';(work/'example.tex').write_text(tex)
  for _ in range(2):
   result=subprocess.run(['pdflatex','-interaction=nonstopmode','-halt-on-error','example.tex'],cwd=work,env=env,capture_output=True,text=True,timeout=40)
   if result.returncode:raise RuntimeError(result.stdout[-3000:])
  measured={}
  for name,anchor,x,y in re.findall(r'CELL ([\w-]+) (\w+) x=([-\d.]+)pt;y=([-\d.]+)pt',result.stdout):measured.setdefault(name,{})[anchor]=[float(x),-float(y)]
  origin=measured['start-w1']['center'];glyphs={n:{'start':[a-b for a,b in zip(measured['start-'+n]['center'],origin)],'end':[a-b for a,b in zip(measured['end-'+n]['center'],origin)]} for n in cells}
  native={n:{anchor:[a-b for a,b in zip(value,origin)] for anchor,value in measured[n].items()} for n in endpoints}
  values={'translationBaselinePt':measured['start-translation']['center'][1]-origin[1],'native':native,'glyphs':glyphs}
  if 'start-preamble' in measured:values['preambleBaselinePt']=measured['start-preamble']['center'][1]-origin[1]
  if args.update:f.update(values)
  else:
   def compare(a,b):
    if isinstance(a,dict):
     assert a.keys()==b.keys(),(f['name'],a.keys(),b.keys())
     for k in a:compare(a[k],b[k])
    elif isinstance(a,list):
     for x,y in zip(a,b):compare(x,y)
    else:assert abs(a-b)<.002,(f['name'],a,b)
   for k,v in values.items():compare(v,f[k])
  print(f"Compiled {f['name']}: {len(cells)} cells, {len(endpoints)} arrow endpoints",flush=True)
if args.update:(ROOT/'tests/tex-reference.json').write_text(json.dumps(fixtures,indent=2,ensure_ascii=False)+'\n')
