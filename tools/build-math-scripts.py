"""Optional development tool: regenerate static glyph data; see app-description.txt."""
from pathlib import Path
import json,re,subprocess,os,sys
root=Path(__file__).resolve().parents[1];work=Path('/tmp/gloss-script-metrics');work.mkdir(exist_ok=True)
source=(root/'js/renderer.js').read_text();mapping=dict(re.findall(r"(\w+): '([^']+)'",source[source.index('const LATEX_SYMBOLS'):source.index('function replaceLatexSymbols')]))
items=[(c,c,None) for c in 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789']
items +=[(c,'\\'+name,name) for name,c in mapping.items() if len(c)==1 and '\u0370'<=c<='\u03ff']
text=r'\documentclass{ling-200b}\title{Test}\author{Test}\classnum{test}\classtitle{test}\pdfmapfile{+libertine.map}\pdfmapfile{+newtx.map}\pdfmapfile{+MnSymbol.map}\begin{document}'+'\n'
text+=r'\def\measureic#1#2#3{\setbox0\hbox{$#3$}\setbox2\hbox{$#3_{\hbox{}}$}\dimen0=\wd0\advance\dimen0 by -\wd2\advance\dimen0 by .5pt\typeout{IC #1 #2 =\the\dimen0}}'+'\n'
for size in [10.95,8,6.5]:
 text+='\\begingroup\\fontsize{'+str(size)+'pt}{12pt}\\selectfont\n'
 for c,expr,name in items:
  line='\\measureic{'+str(size)+'}{'+str(ord(c))+'}{'+expr+'}'
  if name:line='\\ifcsname '+name+'\\endcsname '+line+'\\fi'
  text+=line+'\n'
 text+=r'\setbox0\hbox{$x$}'+'\n'
 for index in [13,14,15,16,17]:text+='\\typeout{PARAM '+str(size)+' '+str(index)+' =\\the\\fontdimen'+str(index)+'\\textfont2}\n'
 text+='\\endgroup\n'
text+='\\end{document}'
(work/'metrics.tex').write_text(text)
import shutil;shutil.copy(root/'ling-200b.cls',work/'ling-200b.cls')
env=os.environ.copy()
for key in ['TEXINPUTS','TFMFONTS','VFFONTS','T1FONTS','TEXFONTMAPS','ENCFONTS']:env[key]=str(Path(sys.argv[1]).resolve())+'//:'
p=subprocess.run(['pdflatex','-interaction=nonstopmode','-halt-on-error','metrics.tex'],cwd=work,env=env,capture_output=True,text=True,timeout=30)
assert not p.returncode,p.stdout[-1800:]
values={str(s):{} for s in [10.95,8,6.5]}
for size,code,num in re.findall(r'IC ([\d.]+) (\d+) =([-\d.]+)pt',p.stdout):values[size][chr(int(code))]=float(num)
params={}
for size,key,num in re.findall(r'PARAM ([\d.]+) (\d+) =([-\d.]+)pt',p.stdout):params.setdefault(size,{})[key]=float(num)
(root/'js/math-scripts.js').write_text('// Measured with ling-200b.cls, newtxmath and MnSymbol. Values are TeX pt.\nexport const MATH_ITALIC_CORRECTIONS='+json.dumps(values,ensure_ascii=False,separators=(',',':'))+';\nexport const SCRIPT_PARAMETERS='+json.dumps(params,separators=(',',':'))+';\n')
print(params);print('x correction',values['10.95']['x'])
