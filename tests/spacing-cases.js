import {makeGlossState, makeColumn} from '../js/gloss-model.js?v=20261209h';
import {makeConnector} from '../js/state.js?v=20261209h';
function plain() {
  const s=makeGlossState();
  s.columns=[makeColumn('I','\\textsc{1sg}'),makeColumn('saw','see.\\textsc{pst}'),makeColumn('the','\\textsc{def}'),makeColumn('dog$_i$','dog$_i$')];
  s.translation='I saw the dog.';
  return s;
}
export function spacingCases() {
  const out=[];
  const add=(name,change=()=>{})=>{const state=plain();change(state);out.push({name,state});};
  add('spacing-plain');
  add('spacing-minimum-gap',s=>{s.translationGap=0;});
  add('spacing-below-gloss',s=>{s.connectors=[makeConnector(s.columns[0].gloss.id,s.columns[3].gloss.id,{label:'agreement',labelPos:'below'})];});
  add('spacing-between-rows',s=>{s.connectors=[makeConnector(s.columns[0].word.id,s.columns[3].word.id,{label:'movement',labelPos:'below'})];});
  add('spacing-shifted-cross-row',s=>{s.connectors=[makeConnector(s.columns[0].word.id,s.columns[3].gloss.id,{toYShift:-28})];});
  add('spacing-above-gloss',s=>{s.connectors=[makeConnector(s.columns[0].gloss.id,s.columns[3].gloss.id,{direction:'above',raMode:'u-above',fromAnchor:'north',toAnchor:'north',label:'agreement'})];});
  add('spacing-above-words',s=>{s.connectors=[makeConnector(s.columns[0].word.id,s.columns[3].word.id,{direction:'above',raMode:'u-above',fromAnchor:'north',toAnchor:'north',label:'movement'})];});
  add('spacing-curved-below',s=>{s.connectors=[makeConnector(s.columns[0].gloss.id,s.columns[3].gloss.id,{routing:'curved',outAngle:-90,inAngle:-90,looseness:1.5,label:'agreement',labelPos:'below'})];});
  add('spacing-independent-controls',s=>{s.wordGlossGap=6;s.translationGap=2;});
  add('spacing-compact-middle-arrow',s=>{s.translationGap=0;s.connectors=[makeConnector(s.columns[0].word.id,s.columns[3].word.id,{label:'movement',labelPos:'above'})];});
  add('spacing-adjusted-middle-arrow',s=>{s.wordGlossGap=5;s.translationGap=3;s.connectors=[makeConnector(s.columns[0].word.id,s.columns[3].word.id,{label:'movement',labelPos:'above'})];});
  add('spacing-zero-below-gloss',s=>{s.translationGap=0;s.connectors=[makeConnector(s.columns[0].gloss.id,s.columns[3].gloss.id,{label:'agreement',labelPos:'below'})];});
  add('spacing-zero-tall-translation',s=>{s.translationGap=0;s.columns[3].gloss.text='gyp$_j$';s.translation='$\\Phi_i^{2}$ saw the dog.';});
  add('spacing-tall-translation',s=>{s.translation='$\\Phi_i^{2}$ saw the dog.';s.columns[3].gloss.text='$\\Phi_i^{2}$';});
  return out;
}
