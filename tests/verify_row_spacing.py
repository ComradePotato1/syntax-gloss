#!/usr/bin/env python3
"""Compare painted tier bounds and clear gaps against independently compiled TeX."""
from pathlib import Path
import argparse, json, os, re, shutil, subprocess
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--tex-root',type=Path,required=True)
parser.add_argument('--output',type=Path,default=Path('/tmp/gloss-spacing-comparison'))
args=parser.parse_args();args.output.mkdir(exist_ok=True,parents=True)
env=os.environ.copy()
for key in ['TEXINPUTS','TFMFONTS','VFFONTS','T1FONTS','TEXFONTMAPS','ENCFONTS']:env[key]=str(args.tex_root.resolve())+'//:'
fontconfig=args.output/'fonts.conf'
fontconfig.write_text(f'<fontconfig><include ignore_missing="yes">/etc/fonts/fonts.conf</include><dir>{ROOT}/fonts</dir><cachedir>{args.output}/font-cache</cachedir></fontconfig>')
env['FONTCONFIG_FILE']=str(fontconfig)
NS={'s':'http://www.w3.org/2000/svg'};SVG='{'+NS['s']+'}'
fixtures=json.loads(subprocess.check_output(['gjs','-m',str(ROOT/'tests/export_reference.js')],text=True))
scale=15.5/10.95*72.27/72
reports=[]
def run(cmd,work):
 p=subprocess.run(cmd,cwd=work,env=env,capture_output=True,text=True)
 assert p.returncode==0,p.stdout[-2000:]+p.stderr[-1000:]
 return p.stdout
def measure(svg,path,ids,work):
 svg.set('viewBox','0 0 1000 1000');svg.set('width','1000');svg.set('height','1000')
 ET.ElementTree(svg).write(path,encoding='unicode')
 idsfile=work/'measure-ids.json';idsfile.write_text(json.dumps(ids))
 return json.loads(run(['gjs','-m',str(ROOT/'tests/measure_rows_gjs.js'),str(path),str(idsfile)],work))
def union(bounds):
 return [min(b[0] for b in bounds),min(b[1] for b in bounds),max(b[2] for b in bounds),max(b[3] for b in bounds)]
cases=[(f,'','') for f in fixtures if f['name'].startswith('spacing-')]
for f in fixtures:
 if f['name'] in ['spacing-minimum-gap','spacing-zero-below-gloss','spacing-zero-tall-translation']:
  cases.extend([(f,'-no-parskip',r'\parskip=0pt'),(f,'-custom-paragraph',r'\parskip=18pt\baselineskip=24pt\lineskip=7pt\lineskiplimit=20pt\lingset{extraglskip=12pt}')])
for f,suffix,context in cases:
 case_name=f['name']+suffix
 work=args.output/case_name;work.mkdir(exist_ok=True)
 shutil.copy(ROOT/'ling-200b.cls',work/'ling-200b.cls')
 (work/'fonts.map').write_text('\n'.join(p.read_text() for name in ['libertine.map','newtx.map','MnSymbol.map'] for p in args.tex_root.rglob(name)))
 code=r"\newcommand{\sgmeasure}[2]{\special{dvisvgm:raw <g id='native-#1' data-x='{?x}' data-y='{?y}'>}#2\special{dvisvgm:raw </g>}}"+'\n'+f['markedLatex']
 arrow=0
 def mark_arrow(m):
  global arrow
  result=r"\special{dvisvgm:raw <g id='native-arrow-"+str(arrow)+"'>}"+m[0]+r'\special{dvisvgm:raw </g>}'
  arrow+=1;return result
 code=re.sub(r'\\(?:draw|pic)\b[\s\S]*?;',mark_arrow,code)
 (work/'example.tex').write_text(r'\documentclass{ling-200b}\pagestyle{empty}\begin{document}\ex'+'\n'+context+'\n'+code+'\n'+r'\xe\end{document}')
 for _ in range(2):run(['latex','-interaction=nonstopmode','-halt-on-error','example.tex'],work)
 run(['dvisvgm','--no-fonts','--fontmap=+'+str(work/'fonts.map'),'--output=native.svg','example.dvi'],work)
 native=ET.parse(work/'native.svg').getroot()
 origin=native.find('.//s:g[@id="native-w1"]',NS);ox,oy=float(origin.get('data-x')),float(origin.get('data-y'))
 # dvisvgm places a TikZ node's canvas transform inside the raw marker group.
 # Apply that real transform to its recorded origin before normalizing the page.
 first=next(iter(origin),None)
 if first is not None and first.tag==SVG+'g':
  matrix=re.fullmatch(r'matrix\(([^)]+)\)',first.get('transform',''))
  if matrix:
   a,b,c,d,e,g=map(float,matrix[1].split());ox,oy=a*ox+c*oy+e,b*ox+d*oy+g
 normalize=ET.Element(SVG+'g',{'transform':f'matrix({scale} 0 0 {scale} {-ox*scale} {-oy*scale})'})
 for child in list(native):
  if child.tag not in [SVG+'defs',SVG+'style']:
   native.remove(child);normalize.append(child)
 native.append(normalize)
 (work/'state.json').write_text(json.dumps(f['state']))
 preview=ET.fromstring(run(['gjs','-m',str(ROOT/'tests/render_preview_gjs.js'),'state',str(work/'state.json')],work))
 mapping={c[row]['id']:f'{prefix}{i+1}' for i,c in enumerate(f['state']['columns']) for row,prefix in [('word','w'),('gloss','g')]}
 for node in preview.iter():
  if node.get('data-token-id'):node.set('id','preview-'+mapping[node.get('data-token-id')])
  if node.get('data-gloss-row')=='translation':node.set('id','preview-translation')
  if node.get('data-connector-id'):node.set('id','preview-arrow-'+str(next(i for i,c in enumerate(f['state']['connectors']) if c['id']==node.get('data-connector-id'))))
 # Use the same bundled font family for all SVG text, including arrow labels.
 for node in preview.iter():
  if node.get('font-family')=='var(--font-tree)':node.set('font-family','Linux Libertine O')
  # librsvg uses font-variant for the same OpenType feature browsers select
  # with font-feature-settings; otherwise its fallback lowercase glyphs are taller.
  if '"smcp" 1' in node.get('style',''):node.set('font-variant','small-caps')
 names=f['cells']+['translation']+['arrow-'+str(i) for i in range(arrow)]
 # export_reference uses cells; persisted references derive those names here.
 expected=measure(native,work/'latex.svg',['native-'+n for n in names],work)
 actual=measure(preview,work/'preview.svg',['preview-'+n for n in names],work)
 tiers={}
 for name in ['word','gloss','translation']:
  keys=[n for n in names if n.startswith('w' if name=='word' else 'g')] if name!='translation' else ['translation']
  if not keys:continue
  a=union([actual['preview-'+n] for n in keys]);e=union([expected['native-'+n] for n in keys])
  error=max(abs(a[i]-e[i]) for i in [1,3])
  assert error<.15,(f['name'],name,'painted tier differs from native TeX',a,e,error)
  tiers[name]={'preview':a,'latex':e}
 if f['name'].startswith('spacing-accented-'):
  for kind,bounds in [('preview',actual),('latex',expected)]:
   prefix='preview-' if kind=='preview' else 'native-'
   for i in range(1,len(f['state']['columns'])):
    gap=bounds[prefix+'w'+str(i+1)][0]-bounds[prefix+'w'+str(i)][2]
    assert gap>=f['state']['columnGap']*15.5/10.95-.2,(f['name'],kind,'painted word gap',i,gap)
 clearances={}
 for kind,bounds in [('preview',actual),('latex',expected)]:
  prefix='preview-' if kind=='preview' else 'native-'
  below=tiers.get('gloss',tiers['word'])[kind][3]
  for i,connector in enumerate(f['state']['connectors']):
   # Cross-tier arrows can extend below the gloss; include their painted route.
   below=max(below,bounds[prefix+'arrow-'+str(i)][3])
  translation_gap=tiers['translation'][kind][1]-below
  clearances[kind]=translation_gap*10.95/15.5
  upper=tiers['word'][kind][3]; lower=tiers.get('gloss',tiers['translation'])[kind][1]
  word_ids={c['word']['id'] for c in f['state']['columns']}
  for i,connector in enumerate(f['state']['connectors']):
   route=bounds[prefix+'arrow-'+str(i)]
   if connector['fromId'] in word_ids and connector['toId'] in word_ids:upper=max(upper,route[3])
   if connector['fromId'] not in word_ids and connector['toId'] not in word_ids:lower=min(lower,route[1])
  word_gap=lower-upper
  assert translation_gap>=f['state'].get('translationGap',f['state'].get('rowGap',8))*15.5/10.95-.2,(f['name'],kind,'translation clearance',translation_gap)
  if f['name'] in ['spacing-below-gloss','spacing-zero-below-gloss','spacing-below-gloss-default','spacing-below-gloss-above-label','spacing-curved-below','spacing-curved-no-label']:
   assert clearances[kind] <= f['state'].get('translationGap',8)+4,(f['name'],kind,'excess translation clearance',clearances[kind])
  middle=any((c['fromId'] in word_ids and c['toId'] in word_ids and c.get('direction')!='above') or (c['fromId'] not in word_ids and c['toId'] not in word_ids and c.get('direction')=='above') for c in f['state']['connectors'])
  minimum=(3+f['state'].get('wordGlossGap',0))*15.5/10.95-.2 if middle else 0
  assert word_gap>=minimum,(f['name'],kind,'word/gloss clearance',word_gap)
 crop=union(list(actual.values())+list(expected.values()))
 viewbox=f'{crop[0]-20} {crop[1]-20} {crop[2]-crop[0]+40} {crop[3]-crop[1]+40}'
 for svg,path in [(native,work/'latex.svg'),(preview,work/'preview.svg')]:
  svg.set('viewBox',viewbox);svg.set('width','600');svg.set('height','360');ET.ElementTree(svg).write(path,encoding='unicode')
 reports.append({'name':case_name,'tiers':tiers,'translationClearancePt':clearances})
 print(f"Painted rows match TeX; both gaps clear: {case_name}",flush=True)
(args.output/'results.json').write_text(json.dumps(reports,indent=2))
