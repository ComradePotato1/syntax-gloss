import {toViewState} from './gloss-model.js?v=20261210d';
import {calculateGlossLayout, fmt} from './gloss-layout.js?v=20261210d';
import {measureGlossToken, measureGlossTokenExtents} from './renderer.js?v=20261210d';
import {formatTokenContent, generateArrowLatex} from './arrow-latex.js?v=20261210d';

function needsCellGroup(content) {
  let depth=0, math=false;
  for (let i=0;i<content.length;i++) {
    if (content[i]==='\\' && /[{}$]/.test(content[i+1] || '')) { i++; continue; }
    if (content[i]==='$') math=!math;
    if (math) continue;
    if (content[i]==='{') depth++;
    else if (content[i]==='}') depth--;
    else if (!depth && /\s/.test(content[i])) return true;
  }
  return false;
}

// Only arrow endpoints need named TikZ nodes. ExPex aligns the remaining text.
function glossCellContent(token, referenced) {
  const printable = ['{', '}'].includes(token.text) ? {...token, text: '\\' + token.text} : token;
  let content = formatTokenContent(printable);
  if (referenced.has(token.id)) return `\\tkn{${token.name}}{${content}}`;
  // A group keeps a multiword cell together without changing ordinary words.
  if (needsCellGroup(content)) content = `{${content}}`;
  return content || '{}';
}

function movementPic(c, names) {
  const above = c.raMode === 'u-above' || c.direction === 'above';
  const anchor = above ? 'north' : 'south';
  if (c.routing === 'curved' || c.arrowHead !== '->' || c.linePattern !== 'solid' ||
      c.thickness !== 'semithick' || c.roundedCorners === false || !c.useArrowHeight ||
      c.blocked || c.color || c.fromAnchor !== anchor || c.toAnchor !== anchor ||
      [c.fromXShift,c.fromYShift,c.toXShift,c.toYShift].some(Number)) return null;
  const label = c.label?.trim();
  if (label && (c.labelItalic === false || Number(c.labelFraction ?? .25) !== .25 ||
      c.labelPos !== (above ? 'below' : 'above'))) return null;
  const kind = `mvt${above ? '-above' : ''}${label ? '-label' : ''}`;
  return `    \\pic {${kind}={${names.get(c.fromId)}}{${names.get(c.toId)}}${label ? `{${label}}` : ''}};`;
}

export function generateGlossLatex(state) {
  const view = toViewState(state);
  const layout = calculateGlossLayout(view, measureGlossToken, measureGlossTokenExtents);
  const referenced = new Set(view.connectors.flatMap(c => [c.fromId,c.toId]));
  const tokens = new Map(view.lines.flatMap(l => l.tokens.map(t => [t.id,t])));
  const words = [], glosses = [];
  for (const column of view.glossColumns) {
    let word = glossCellContent(tokens.get(column.wordId), referenced);
    if (!column.glossId) word = `\\nogloss{${word}}`;
    else glosses.push(glossCellContent(tokens.get(column.glossId), referenced));
    words.push(word);
  }
  const options = [
    `glspace=${fmt(view.columnGap)}pt`,
    'everyglword={\\offinterlineskip}',
    'extraglskip=0pt',
    'everyglft={\\parskip=0pt\\nointerlineskip}',
  ];
  if (state.preamble?.trim()) options.push(`belowglpreambleskip=${fmt(layout.extents[0].above-layout.nativeRows[0].above)}pt`);
  if (Math.abs(layout.wordGlossSkip) > .0001) options.push(`aboveglbskip=${fmt(layout.wordGlossSkip)}pt`);
  options.push(`aboveglftskip=${fmt(layout.translationSkip)}pt`);
  const lines = [`\\begingl[${options.join(',')}]`];
  if (state.preamble?.trim()) lines.push(`    \\glpreamble ${state.preamble.trim()} //`);
  lines.push(`    \\gla ${words.join(' ')} //`, `    \\glb ${glosses.join(' ')} //`);
  if (state.translation?.trim()) lines.push(`    \\glft ${state.translation.trim()} //`);
  lines.push('\\endgl');
  if (view.connectors.length) {
    const names = new Map([...tokens].map(([id,t])=>[id,t.name]));
    const paths = view.connectors.map(c => {
      const pic = movementPic(c,names);
      if (pic) return pic;
      const block = generateArrowLatex({...view,connectors:[c]}).match(/\\begin\{tikzbracket\}([\s\S]*?)\\end\{tikzbracket\}/);
      return block?.[1].trimEnd().replace(/^\n/,'') || '';
    });
    lines.push('\\begin{tikzbracket}',...paths,'\\end{tikzbracket}');
  }
  return lines.join('\n');
}
