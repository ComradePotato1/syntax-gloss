// Test-only markers: no boxes, kerns or struts may alter native ExPex layout.
import {balanced, splitGlossItems} from '../js/gloss-import.js?v=20261210d';
export function markGlossLatex(latex, view) {
  const mark = (input,name) => {
    if (input.startsWith('\\nogloss{')) return `\\nogloss{${mark(balanced(input,8).content,name)}}`;
    const node = input.match(/^\\tkn\{([^}]+)\}\{/);
    if (node) {
      const body = balanced(input,node[0].length-1);
      return `\\tkn{${node[1]}}{\\sgmeasure{${name}}{${body.content}}}`;
    }
    const group = balanced(input,0);
    return group?.end === input.length ? `{\\sgmeasure{${name}}{${group.content}}}` : `\\sgmeasure{${name}}{${input}}`;
  };
  for (const [command,row] of [['gla',0],['glb',1]]) {
    latex = latex.replace(new RegExp('\\\\'+command+' (.*?) //'),(_,body) => {
      const items=splitGlossItems(body);
      return '\\'+command+' '+items.map((item,i)=>mark(item,view.lines[row].tokens[i].name)).join(' ')+' //';
    });
  }
  for (const [command,name] of [['glft','translation'],['glpreamble','preamble']]) {
    latex=latex.replace(new RegExp('\\\\'+command+' (.*?) //'),(_,body)=>`\\${command} \\sgmeasure{${name}}{${body}} //`);
  }
  return latex;
}
