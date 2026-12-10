"""Optional development tool: regenerate static glyph data; see app-description.txt."""
from pathlib import Path
import re,subprocess,os,json,xml.etree.ElementTree as E,shutil,sys
root=Path(__file__).resolve().parents[1];work=Path('/tmp/gloss-math-paths');work.mkdir(exist_ok=True)
source=(root/'js/renderer.js').read_text();mapping=re.findall(r"(\w+): '([^']+)'",source[source.index('const LATEX_SYMBOLS'):source.index('function replaceLatexSymbols')]);items={ord(c):(c,None) for c in 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-=[]()'}
for name,c in mapping:
 if len(c)==1 and ord(c) not in items:items[ord(c)]=('\\'+name,name)
text=r'\documentclass{ling-200b}\title{Test}\author{Test}\classnum{test}\classtitle{test}\pagestyle{empty}\begin{document}'+'\n'
text+=r'''\def\glyph#1#2#3{\begingroup\fontsize{#1pt}{14pt}\selectfont\noindent\special{dvisvgm:raw <g id='origin' data-code='#2' data-size='#1' data-x='{?x}' data-y='{?y}'/>}$#3$\par\newpage\endgroup}'''+'\n'
for size in [10.95,8,6.5]:
 for code,(expr,name) in items.items():
  line='\\glyph{'+str(size)+'}{'+str(code)+'}{'+expr+'}'
  if name:line='\\ifcsname '+name+'\\endcsname '+line+'\\fi'
  text+=line+'\n'
text+='\\end{document}';(work/'glyphs.tex').write_text(text);shutil.copy(root/'ling-200b.cls',work/'ling-200b.cls')
env=os.environ.copy()
for key in ['TEXINPUTS','TFMFONTS','VFFONTS','T1FONTS','TEXFONTMAPS','ENCFONTS']:env[key]=str(Path(sys.argv[1]).resolve())+'//:'
p=subprocess.run(['latex','-interaction=nonstopmode','-halt-on-error','glyphs.tex'],cwd=work,env=env,capture_output=True,text=True,timeout=40);assert not p.returncode,p.stdout[-2000:]
texroot=Path(sys.argv[1]);mapfiles=[*texroot.rglob('libertine.map'),*texroot.rglob('newtx.map'),*texroot.rglob('MnSymbol.map')];(work/'fonts.map').write_text('\n'.join(p.read_text() for p in mapfiles))
for old in work.glob('glyph-*.svg'):old.unlink()
p=subprocess.run(['dvisvgm','--no-fonts','--fontmap=+'+str(work/'fonts.map'),'--page=1-','--output=glyph-%p.svg','glyphs.dvi'],cwd=work,env=env,capture_output=True,text=True,timeout=60);assert not p.returncode,p.stderr[-1500:]
(work/'conversion.log').write_text(p.stderr)
ns={'s':'http://www.w3.org/2000/svg'};data={'10.95':{},'8':{},'6.5':{}};bounds={'10.95':{},'8':{},'6.5':{}}
for file in work.glob('glyph-*.svg'):
 svg=E.parse(file).getroot();origin=next((g for g in svg.iter() if g.get('id')=='origin'),None)
 if origin is None:continue
 code=chr(int(origin.get('data-code')));size=origin.get('data-size');ox=float(origin.get('data-x'));oy=float(origin.get('data-y'));defs={p.get('id'):p for p in ([] if svg.find('s:defs',ns) is None else svg.find('s:defs',ns))};paths=[]
 def resolve(name, transforms, x, y, seen=()):
  if name in seen:raise ValueError('Circular SVG glyph reference: '+name)
  node=defs.get(name)
  if node is None:return
  if node.tag.endswith('path'):
   paths.append({'d':node.get('d'),'x':round(x,6),'y':round(y,6),'transform':' '.join(transforms)})
  elif node.tag.endswith('use'):
   transform=node.get('transform','')
   offset='translate('+node.get('x','0')+' '+node.get('y','0')+')'
   resolve(node.get('{http://www.w3.org/1999/xlink}href','')[1:],transforms+[offset,transform],x,y,seen+(name,))
 # Definitions can contain scaled <use> references. Only page instances carry
 # the glyph's real baseline; resolve their definition chains separately.
 for page in svg.findall('s:g',ns):
  for use in page.findall('.//s:use',ns):
   name=use.get('{http://www.w3.org/1999/xlink}href','')[1:]
   resolve(name,[use.get('transform','')],float(use.get('x','0'))-ox,float(use.get('y','0'))-oy)
 if paths:
  data[size][code]=paths
  x,y,w,h=map(float,svg.get('viewBox').split())
  bounds[size][code]=[round((y-oy)*72.27/72,6),round((y+h-oy)*72.27/72,6)]
(root/'js/math-paths.js').write_text('// Exact math outlines generated from the reference TeX fonts. Coordinates are bp.\nexport const MATH_PATHS='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\nexport const MATH_BOUNDS='+json.dumps(bounds,ensure_ascii=False,separators=(',',':'))+';\n')
print('Generated',sum(map(len,data.values())),'math glyph variants; bytes:',(root/'js/math-paths.js').stat().st_size)
print(p.stderr[-300:])
