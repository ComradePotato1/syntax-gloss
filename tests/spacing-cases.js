import {makeGlossState, makeColumn} from '../js/gloss-model.js?v=20261210c';
import {makeConnector, makeToken} from '../js/state.js?v=20261210c';
function plain() {
  const s=makeGlossState();
  s.translationGap=8; // Keep reference fixtures at their original explicit spacing.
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
  add('spacing-below-gloss-default',s=>{s.connectors=[makeConnector(s.columns[0].gloss.id,s.columns[3].gloss.id)];});
  add('spacing-below-gloss-above-label',s=>{s.connectors=[makeConnector(s.columns[0].gloss.id,s.columns[3].gloss.id,{label:'agreement',labelPos:'above'})];});
  add('spacing-curved-no-label',s=>{s.connectors=[makeConnector(s.columns[0].gloss.id,s.columns[3].gloss.id,{routing:'curved',outAngle:-90,inAngle:-90,looseness:1.5})];});
  add('spacing-curved-angled',s=>{s.connectors=[makeConnector(s.columns[0].gloss.id,s.columns[3].gloss.id,{routing:'curved',outAngle:-60,inAngle:-120,looseness:1.3,label:'agreement',labelPos:'below',thickness:'very thick'})];});
  add('spacing-below-gloss-blocked',s=>{s.translationGap=0;s.connectors=[makeConnector(s.columns[0].gloss.id,s.columns[3].gloss.id,{label:'agreement',labelPos:'below',blocked:true})];});
  add('spacing-below-gloss-short',s=>{s.translationGap=0;s.connectors=[makeConnector(s.columns[0].gloss.id,s.columns[3].gloss.id,{useArrowHeight:false,dropDepth:.5})];});
  add('spacing-accented-word-boundaries',s=>{s.columns=[makeColumn('Ám$^!$má','Ama'),makeColumn('kítá','hold',{word:makeToken('kítá',{bold:true})})];s.translation='Ama holds.';});
  add('spacing-accented-inserted-word',s=>{s.columns=[makeColumn('Ám$^!$má','Ama'),makeColumn('word',''),makeColumn('kítá','hold',{word:makeToken('kítá',{bold:true})})];s.translation='Ama holds.';});
  add('spacing-tall-translation',s=>{s.translation='$\\Phi_i^{2}$ saw the dog.';s.columns[3].gloss.text='$\\Phi_i^{2}$';});
  return out;
}
