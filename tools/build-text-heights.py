"""Optional development tool: regenerate static glyph data; see app-description.txt."""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
import json
root=Path(__file__).resolve().parents[1];data={};depths={}
for style,suffix in [('regular','R'),('italic','RI'),('bold','RB'),('boldItalic','RBI')]:
 f=TTFont(root/'fonts'/f'LinLibertine_{suffix}.otf');gs=f.getGlyphSet();cmap=f.getBestCmap();small={}
 for record in f['GSUB'].table.FeatureList.FeatureRecord:
  if record.FeatureTag=='smcp':
   for i in record.Feature.LookupListIndex:
    for table in f['GSUB'].table.LookupList.Lookup[i].SubTable:small.update(getattr(table,'mapping',{}))
 for caps in [False,True]:
  values={};below={}
  for code,name in cmap.items():
   if code>0x3ff and code not in [0x2018,0x2019,0x201c,0x201d,0x2022,0x2713]:continue
   glyph=gs[small.get(name,name) if caps else name];p=BoundsPen(gs);glyph.draw(p)
   values[chr(code)]=round((p.bounds[3] if p.bounds else 0)/f['head'].unitsPerEm,5)
   below[chr(code)]=round(max(0,-p.bounds[1] if p.bounds else 0)/f['head'].unitsPerEm,5)
  data[style+('SmallCaps' if caps else '')]=values
  depths[style+('SmallCaps' if caps else '')]=below
(root/'js/text-heights.js').write_text('// Glyph heights from the bundled Libertine fonts; used for TeX script placement.\nexport const TEXT_HEIGHTS='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\nexport const TEXT_DEPTHS='+json.dumps(depths,ensure_ascii=False,separators=(',',':'))+';\n')
