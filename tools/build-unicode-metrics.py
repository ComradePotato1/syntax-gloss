#!/usr/bin/env python3
"""Extend TeX-calibrated text metrics with bundled-font advances and kerning.

Requires fonttools for development only; the browser uses generated static data.
"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
import json
ROOT=Path(__file__).resolve().parents[1]
source=(ROOT/'js/tex-metrics.js').read_text()
existing=json.JSONDecoder().raw_decode(source.split('export const TEXT_METRICS = ',1)[1].lstrip())[0]
result={};punctuation={}
for style,suffix in [('regular','R'),('italic','RI'),('bold','RB'),('boldItalic','RBI')]:
 font=TTFont(ROOT/'fonts'/f'LinLibertine_{suffix}.otf');up=font['head'].unitsPerEm;cmap=font.getBestCmap();glyphs=font.getGlyphSet();small={}
 if style=='regular':punctuation={c:font['hmtx'][cmap[ord(c)]][0]/up for c in '!'}
 for record in font['GSUB'].table.FeatureList.FeatureRecord:
  if record.FeatureTag=='smcp':
   for index in record.Feature.LookupListIndex:
    for subtable in font['GSUB'].table.LookupList.Lookup[index].SubTable:small.update(getattr(subtable,'mapping',{}))
 for caps in [False,True]:
  key=style+('SmallCaps' if caps else '');base=existing[key]
  chars={chr(code):(small.get(name,name) if caps else name) for code,name in cmap.items() if 32<=code<=0x3ff}
  missing={char:name for char,name in chars.items() if char not in base['widths']}
  widths={char:round(font['hmtx'][name][0]/up,6) for char,name in missing.items()}
  corrections={}
  if 'italic' in style.lower():
   for char,name in missing.items():
    pen=BoundsPen(glyphs);glyphs[name].draw(pen)
    value=max(0,(pen.bounds[2] if pen.bounds else 0)-font['hmtx'][name][0])/up
    if value:corrections[char]=round(value,6)
  reverse={}
  for char,name in chars.items():reverse.setdefault(name,[]).append(char)
  kerns={};class_tables=[]
  def add(first,second,value):
   if not value:return
   for a in reverse.get(first,[]):
    for b in reverse.get(second,[]):
     if (a in missing or b in missing) and a+b not in base['kerns']:kerns[a+b]=round(kerns.get(a+b,0)+value/up,6)
  # Only the normal kerning feature, not optional stylistic substitutions.
  indices=set()
  for record in font['GPOS'].table.FeatureList.FeatureRecord:
   if record.FeatureTag=='kern':indices.update(record.Feature.LookupListIndex)
  for index in sorted(indices):
   lookup=font['GPOS'].table.LookupList.Lookup[index]
   for table in lookup.SubTable:
    if lookup.LookupType==9:table=table.ExtSubTable
    if not hasattr(table,'PairSet') and not hasattr(table,'Class1Record'):continue
    if table.Format==1:
     for first,pairset in zip(table.Coverage.glyphs,table.PairSet):
      for pair in pairset.PairValueRecord:add(first,pair.SecondGlyph,getattr(pair.Value1,'XAdvance',0) if pair.Value1 else 0)
    elif table.Format==2:
     covered=set(table.Coverage.glyphs)
     first={char:table.ClassDef1.classDefs.get(name,0) for char,name in chars.items() if name in covered}
     second={char:table.ClassDef2.classDefs.get(name,0) for char,name in chars.items()}
     values={}
     for i,row in enumerate(table.Class1Record):
      for j,record in enumerate(row.Class2Record):
       value=getattr(record.Value1,'XAdvance',0) if record.Value1 else 0
       if value:values[f'{i},{j}']=round(value/up,6)
     if values:class_tables.append({'first':first,'second':second,'values':values})
  result[key]={'widths':widths,'kerns':kerns,'italicCorrections':corrections,'kernClasses':class_tables}
math_punctuation={c:[round(advance*size,6) for size in [10.95,8,6.5]] for c,advance in punctuation.items()}
(ROOT/'js/unicode-metrics.js').write_text('// Supplemental advances and kerning from the bundled Libertine fonts.\nexport const UNICODE_TEXT_METRICS='+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';\nexport const MATH_PUNCTUATION_WIDTHS='+json.dumps(math_punctuation,separators=(',',':'))+';\n')
print('Generated',sum(len(m['widths']) for m in result.values()),'extra glyph advances and',sum(len(m['kerns']) for m in result.values()),'explicit kerning pairs and',sum(len(t['values']) for m in result.values() for t in m['kernClasses']),'kerning class pairs')
