import {
  toViewState
} from './gloss-model.js?v=20261210c';
import {
  calculateGlossLayout,
  fmt
} from './gloss-layout.js?v=20261210c';
import {
  measureGlossToken, measureGlossTokenExtents
} from './renderer.js?v=20261210c';
import {
  formatTokenContent,
  generateArrowLatex
} from './arrow-latex.js?v=20261210c';
export function generateGlossLatex(state) {
  const view = toViewState(state),
    layout = calculateGlossLayout(view, measureGlossToken, measureGlossTokenExtents);
  const names = new Map(view.lines.flatMap(l => l.tokens.map(t => [t.id, t])));
  const row = (level) => layout.columns.map(c => {
    const token = names.get(level ? c.glossId : c.wordId),
      extent = layout.extents[level];
    const printable = token && ['{', '}'].includes(token.text) ? {
      ...token,
      text: String.fromCharCode(92) + token.text
    } : token;
    const content = token ? `\\sgnode{${token.name}}{${formatTokenContent(printable)}}` : '';
    const strut = `\\rule[-${fmt(extent.below)}pt]{0pt}{${fmt(extent.above+extent.below)}pt}`;
    return `{\\makebox[${fmt(c.width)}pt][l]{${content}${strut}}${c.gap?`\\kern${fmt(c.gap)}pt`:''}}`;
  }).join(' ');
  const lines = [
    '\\providecommand{\\sgnode}[2]{\\tikz[remember picture,baseline=0pt]{\\node[anchor=base,minimum width=0pt,minimum height=0pt,inner xsep=0pt,inner ysep=4pt,outer xsep=0pt,text height=0.65em,text depth=0pt](#1){#2};}}',
    `\\begingl[glspace=0pt,glstruts=false,glwordalign=left,everygla={},everyglb={},extraglskip=0pt,everyglft={\\parskip=0pt\\nointerlineskip\\let\\sgsavedstrut\\strut\\def\\strut{\\let\\strut\\sgsavedstrut\\rule[-${fmt(layout.translationBelow)}pt]{0pt}{${fmt(layout.translationAbove+layout.translationBelow)}pt}}},everyglword={\\offinterlineskip},aboveglbskip=${fmt(layout.wordGlossSkip)}pt,aboveglftskip=${fmt(layout.translationSkip)}pt]`,
  ];
  if (state.preamble?.trim()) lines.push(`\\glpreamble ${state.preamble.trim()} //`);
  lines.push(`\\gla ${row(0)} //`, `\\glb ${row(1)} //`);
  if (state.translation?.trim()) lines.push(`\\glft ${state.translation.trim()} //`);
  lines.push('\\endgl');
  const arrows = generateArrowLatex(view).match(/\\begin\{tikzbracket\}[\s\S]*?\\end\{tikzbracket\}/);
  if (arrows) lines.push(arrows[0]);
  return lines.join('\n');
}
