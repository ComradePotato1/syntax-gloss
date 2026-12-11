import {MATH_PATHS} from '../js/math-paths.js?v=20261210d';
import {normalizeTextAccents} from '../js/tex-text.js?v=20261210d';
import Gio from 'gi://Gio';
import {
  demoState,
  makeGlossState,
  makeColumn,
  toViewState,
  isBracket,
  duplicateColumn,
  normalizeState,
  cleanReferences, bracketLabel, setBracketLabel, matchingBracketIndex, selectedRange, wrapColumns, deleteColumns
} from '../js/gloss-model.js?v=20261210d';
import {
  makeConnector
} from '../js/state.js?v=20261210d';
import {
  parseGlossLatex,
  applyBulk,
  splitGlossItems
} from '../js/gloss-import.js?v=20261210d';
import {
  generateGlossLatex
} from '../js/gloss-latex.js?v=20261210d';
import {
  calculateGlossLayout, cubicRange,
  PT_PX
} from '../js/gloss-layout.js?v=20261210d';
import {
  renderExampleSvg,
  measureGlossToken, measureGlossTokenExtents
} from '../js/renderer.js?v=20261210d';
const passed = [],
  failed = [];
const assert = (v, label) => (v ? passed : failed).push(label);
const reject = (code, label) => {
  try {
    parseGlossLatex(code);
    assert(false, label);
  } catch {
    assert(true, label);
  }
};
const demo = demoState(),
  code = generateGlossLatex(demo),
  restored = parseGlossLatex(code);
assert(restored.columns.length === 6 && restored.connectors.length === 2, 'demo imports both rows and arrows');
assert(generateGlossLatex(restored) === code, 'canonical gloss export/import is stable');
assert(restored.translation === demo.translation, 'translation survives import');
for (const invalid of ['plain lined words', '\\tkn{a}{word}', String.raw`\begin{forest}[TP]\end{forest}`, String.raw`\begingl\gla a //\endgl`, String.raw`\begingl\gla a //\glb x //\glc y //\endgl`, String.raw`\begingl\gla a //\glb x y //\endgl`, code + '\n' + code]) reject(invalid, 'reject invalid gloss: ' + invalid.slice(0, 36));
assert(!/\\(?:sgnode|makebox|rule|providecommand|def|kern)\b/.test(code), 'native gloss export has no per-cell boxes, struts or custom macros');
assert(code.includes('\\pic {mvt-above-label='), 'ordinary movement uses the class pic command');
const endpointNames=new Set(toViewState(demo).connectors.flatMap(c=>[c.fromId,c.toId]));
assert((code.match(/\\tkn\{/g)||[]).length===endpointNames.size, 'only arrow endpoints receive named nodes');
const legacyExports=Gio.File.new_for_uri(import.meta.url).get_parent().get_child('fixtures').get_child('legacy-gloss-exports.json');
for (const f of JSON.parse(new TextDecoder().decode(legacyExports.load_contents(null)[1]))) {
 const imported=parseGlossLatex(f.latex);
 assert(Math.abs(imported.wordGlossGap-f.wordGlossGap)<.001 && Math.abs(imported.translationGap-f.translationGap)<.001 && imported.columnGap===f.columnGap,'previous exports retain independent gaps: '+f.name);
 assert(generateGlossLatex(parseGlossLatex(generateGlossLatex(imported)))===generateGlossLatex(imported),'previous exports migrate to stable native output: '+f.name);
}
const multi=makeGlossState();multi.columns=[makeColumn('two words','\\textsc{one} two'),makeColumn('no gloss','')];
assert(parseGlossLatex(generateGlossLatex(multi)).columns[0].gloss.text===multi.columns[0].gloss.text,'multiword cells including mixed macros stay grouped');
assert(parseGlossLatex(generateGlossLatex(multi)).columns[1].word.text==='no gloss','skipped multiword cells import without extra braces');
assert(generateGlossLatex({...multi,columns:[makeColumn('$x_', 'a')]}).includes('$x_'),'incomplete LaTeX while editing does not interrupt export');
const skipped = parseGlossLatex(String.raw`\begingl\gla {[} {I} {saw} {him} {]} //\glb {1SG} {} {3SG} //\glft I saw him. //\endgl`);
assert(skipped.columns.length === 5 && skipped.columns[2].skipGloss, 'missing gloss keeps an empty aligned cell');
assert(toViewState(skipped).lines[1].tokens.length === 2, 'brackets and skipped cells are not gloss endpoints');
for (const bracket of ['[', ']', '[[', ']]', String.raw`\{`, String.raw`\}`, String.raw`$[$`, String.raw`[\textsubscript{CP}`]) assert(isBracket(bracket), 'recognize bracket ' + bracket);
const nogloss = parseGlossLatex(String.raw`\begingl\gla I \nogloss{really} @ saw him //\glb 1SG see.PST 3SG //\endgl`);
assert(nogloss.columns.length === 4 && nogloss.columns[1].skipGloss && nogloss.columns[2].gloss.text === 'see.PST', 'ExPex nogloss and @ markers do not shift gloss alignment');
const label = parseGlossLatex(String.raw`\begingl\gla \lb{DP}{the dog} //\glb DEF dog //\endgl`);
assert(label.columns.length === 4 && isBracket(label.columns[0].word.text) && !toViewState(label).lines[1].tokens.some(t => t.text === 'DP'), 'labeled brackets receive no gloss');
const decl = parseGlossLatex(String.raw`\begingl\gla {\it word} //\glb {\sc pst} //\endgl`);
assert(decl.columns[0].word.italic && decl.columns[0].gloss.smallCaps, 'common italic and small-caps declarations import');
assert(splitGlossItems(String.raw`{two words} $\phi_i^{2}$`).length === 2, 'groups and math remain single aligned cells');
const bulk = makeGlossState();
applyBulk(bulk, '[ I saw him ]', '1SG _ 3SG');
assert(bulk.columns.length === 5 && bulk.columns[2].skipGloss, 'bulk input skips words without consuming bracket positions');
let error = false;
try {
  applyBulk(bulk, 'a b', 'x');
} catch {
  error = true;
}
assert(error, 'mismatched bulk rows report an error');
const grouped = demoState();
const originalIds = grouped.columns.map(c => c.word.id);
const groupedOpen = wrapColumns(grouped, [grouped.columns[2].word.id, grouped.columns[4].word.id], 'VP');
assert(bracketLabel(groupedOpen) === 'VP' && grouped.columns.length === 8, 'group a range of paired columns with a phrase label');
assert(matchingBracketIndex(grouped, 2) === 6, 'nested labeled bracket finds its closing partner');
assert(originalIds.every(id => grouped.columns.some(c => c.word.id === id)) && grouped.connectors.length === 2, 'grouping preserves stable endpoints and arrows');
assert(generateGlossLatex(parseGlossLatex(generateGlossLatex(grouped))) === generateGlossLatex(grouped), 'labeled nested brackets and arrows round-trip');
const expandedRange = selectedRange(grouped, [groupedOpen.word.id]);
assert(expandedRange.start === 2 && expandedRange.end === 6, 'structural operations include the whole selected bracket pair');
setBracketLabel(groupedOpen, 'DP');
assert(bracketLabel(groupedOpen) === 'DP' && !hasVisibleGloss(groupedOpen), 'phrase labels can be edited without acquiring a gloss');
deleteColumns(grouped, [groupedOpen.word.id]);
assert(grouped.columns.length === 6 && grouped.connectors.length === 2, 'deleting either bracket removes its partner and preserves enclosed words');
deleteColumns(grouped, [grouped.columns[2].word.id, grouped.columns[3].gloss.id]);
assert(grouped.columns.length === 4 && grouped.connectors.length === 1, 'multi-delete removes paired columns and cleans orphan arrows');
function hasVisibleGloss(column) { return toViewState({...makeGlossState(), columns:[column]}).lines[1].tokens.length > 0; }
const dup = duplicateColumn(bulk.columns[1]);
assert(dup.word.id !== bulk.columns[1].word.id && dup.gloss.id !== bulk.columns[1].gloss.id, 'duplicated pairs have distinct identities');
const clone = normalizeState(JSON.parse(JSON.stringify(demo)));
assert(generateGlossLatex(clone) === code, 'saved examples preserve all settings');
const noArrows = {
  ...demo,
  connectors: []
};
const base = calculateGlossLayout(toViewState(noArrows), measureGlossToken, measureGlossTokenExtents);
for (const row of [0, 1])
  for (const direction of ['above', 'below']) {
    const source = row ? demo.columns[1].gloss : demo.columns[1].word,
      target = row ? demo.columns[4].gloss : demo.columns[4].word;
    const arrow = makeConnector(source.id, target.id, {
      direction,
      raMode: direction === 'above' ? 'u-above' : 'u-below',
      fromAnchor: direction === 'above' ? 'north' : 'south',
      toAnchor: direction === 'above' ? 'north' : 'south',
      useArrowHeight: false,
      dropDepth: 7,
      dropUnit: 'ex',
      label: 'relation'
    });
    const s = {
        ...demo,
        connectors: [arrow]
      },
      view = toViewState(s),
      layout = calculateGlossLayout(view, measureGlossToken, measureGlossTokenExtents);
    assert(layout.extents[row][direction === 'above' ? 'above' : 'below'] > base.extents[row][direction === 'above' ? 'above' : 'below'], `${direction} arrow reserves room at row ${row+1}`);
    if ((row === 0 && direction === 'below') || (row === 1 && direction === 'above')) assert(layout.baselines[1] > base.baselines[1], 'inter-row arrow expands the row gap');
    assert(parseGlossLatex(generateGlossLatex(s)).connectors.length === 1, 'arrow on either row round-trips');
  }
const crossing = {
  ...demo,
  connectors: [makeConnector(demo.columns[1].word.id, demo.columns[4].gloss.id, {
    routing: 'curved',
    fromAnchor: 'south',
    toAnchor: 'north',
    fromXShift: .25,
    toXShift: -.5,
    fromYShift: 2,
    toYShift: -1,
    looseness: 1.2,
    label: 'cross'
  })]
};
const crossRestored = parseGlossLatex(generateGlossLatex(crossing));
assert(crossRestored.connectors[0].fromXShift === .25 && crossRestored.connectors[0].toYShift === -1 && crossRestored.connectors[0].routing === 'curved', 'cross-row curved arrows preserve geometry controls');
const hidden = JSON.parse(JSON.stringify(demo));
hidden.columns[2].skipGloss = true;
cleanReferences(hidden);
assert(hidden.connectors.length === 1, 'skipping a referenced gloss cleans its arrow');
class Node {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.children = [];
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  appendChild(c) {
    this.children.push(c);
  }
  querySelectorAll() {
    return [];
  }
  set innerHTML(v) {
    this.children = [];
  }
}
globalThis.document = {
  createElementNS: (_, tag) => new Node(tag),
  createTextNode: text => ({
    text
  })
};

function render(state) {
  const layers = Object.fromEntries(['defs', '#layer-content', '#layer-annotations', '#layer-connectors', '#layer-callouts', '#layer-overlay'].map(k => [k, new Node('g')]));
  const layout = renderExampleSvg({
    querySelector: k => layers[k]
  }, toViewState(state), {});
  return {
    layout,
    layers
  };
}
const referencePath = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('tex-reference.json');
const native = JSON.parse(new TextDecoder().decode(referencePath.load_contents(null)[1]));
let maximumError = 0,
  count = 0;
for (const fixture of native) {
  const {layout} = render(fixture.state), first = [...layout.boxes.values()][0];
  for (const b of layout.boxes.values()) {
    const glyph=fixture.glyphs[b.token.name], n=fixture.native[b.token.name];
    const errors=[b.left-first.left-glyph.start[0]*PT_PX,b.right-b.left-(glyph.end[0]-glyph.start[0])*PT_PX,b.bottom-first.bottom-glyph.start[1]*PT_PX];
    if (n) errors.push(b.tknLeft-first.left-n.west[0]*PT_PX,b.tknRight-first.left-n.east[0]*PT_PX,b.top-first.bottom+4.2*PT_PX-n.north[1]*PT_PX,b.bottom-first.bottom+4.2*PT_PX-n.south[1]*PT_PX);
    maximumError=Math.max(maximumError,...errors.map(Math.abs));count+=errors.length;
    assert(errors.every(e=>Math.abs(e)<.002),`native TeX dimensions: ${fixture.name}/${b.token.name}: ${errors}`);
  }
}
for (const fixture of native) {
  const layout=calculateGlossLayout(toViewState(fixture.state),measureGlossToken,measureGlossTokenExtents);
  // Unaligned nogloss-only text uses font-outline depth instead of a TeX strut.
  const tolerance=toViewState(fixture.state).lines[1].tokens.length ? .002 : .02;
  assert(Math.abs(layout.translationBaseline-fixture.translationBaselinePt)*PT_PX<tolerance,'translation baseline matches native ExPex paragraph: '+fixture.name+' preview='+layout.translationBaseline+' native='+fixture.translationBaselinePt);
  if(fixture.preambleBaselinePt!==undefined)assert(Math.abs(layout.preambleBaseline-fixture.preambleBaselinePt)*PT_PX<.002,'preamble baseline matches native ExPex paragraph');
}
assert(normalizeTextAccents(String.raw`st\"oren`) === 'stören','TeX umlaut accents preview as their Unicode glyphs');
assert(normalizeTextAccents(String.raw`\v{s} \c{c} \vP`) === String.raw`š ç \vP`,'text accents do not consume similarly named macros');
for(const fixture of native){
  const view=toViewState(fixture.state),names=new Map(view.lines.flatMap(l=>l.tokens.map(t=>[t.id,t.name])));
  const {layout,layers}=render(fixture.state),first=[...layout.boxes.values()][0];
  for(const connector of view.connectors){
    const group=layers['#layer-connectors'].children.find(g=>g.attrs['data-connector-id']===connector.id);
    const path=group.children.find(n=>n.attrs.class==='svg-connector-hit').attrs.d;
    const numbers=path.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi).map(Number);
    const from=fixture.native[names.get(connector.fromId)][connector.fromAnchor||'south'];
    const to=fixture.native[names.get(connector.toId)][connector.toAnchor||'south'];
    const expected=[from[0]*PT_PX+Number(connector.fromXShift||0)*15.5,(from[1]-Number(connector.fromYShift||0))*PT_PX,to[0]*PT_PX+Number(connector.toXShift||0)*15.5,(to[1]-Number(connector.toYShift||0))*PT_PX];
    const actual=[numbers[0]-first.left,numbers[1]-first.bottom+4.2*PT_PX,numbers.at(-2)-first.left,numbers.at(-1)-first.bottom+4.2*PT_PX];
    const errors=actual.map((v,i)=>Math.abs(v-expected[i]));maximumError=Math.max(maximumError,...errors);count+=4;
    assert(errors.every(e=>e<.002),'native arrow endpoints and X/Y shifts: '+fixture.name);
  }
}
const scripted = makeGlossState();
scripted.columns = [makeColumn(String.raw`$x_i^{2}$`, String.raw`A\textsuperscript{2}`)];
const {
  layers
} = render(scripted);
const group = layers['#layer-content'].children[0].children.find(c => c.attrs.class === 'svg-text-line');
const sub = group.children.find(c => c.attrs['data-script-role'] === 'sub'),
  sup = group.children.find(c => c.attrs['data-script-role'] === 'sup');
assert(sub && sup && sub.attrs.transform !== sup.attrs.transform, 'paired scripts have distinct native positions');
assert(sub.isMathVector && sup.isMathVector, 'math scripts use native glyph outlines');
for (const size of ['10.95','8','6.5']) {
  assert(MATH_PATHS[size].i.every(path=>Math.abs(path.y)<.001 && Math.abs(path.x)<1), `math i has a baseline-relative origin at ${size}pt`);
}
assert(MATH_PATHS['8'].i.some(path=>path.transform.includes('scale(')), 'scaled script font references preserve their native transform');
const paragraph = render(demo).layers['#layer-content'].children.find(n=>n.attrs['data-gloss-row']==='translation');
assert(paragraph && paragraph.attrs.transform.startsWith('translate(0 '), 'translation shares the interlinear left origin');
assert(paragraph.children.every(n=>n.attrs['text-anchor']==='start' && n.attrs['dominant-baseline']==='alphabetic'), 'translation text explicitly overrides centered inherited alignment');
assert(!generateGlossLatex(demo).split('\n').some(line=>line.trim().startsWith('%')), 'generated LaTeX contains no comments');
const ordinary = makeGlossState();
ordinary.columns = [makeColumn('dog$_i$', 'dog$_i$')];
ordinary.translation = 'The dog.';
const ordinaryLayout = calculateGlossLayout(toViewState(ordinary), measureGlossToken, measureGlossTokenExtents);
assert(Math.abs(ordinaryLayout.baselines[1] - 14.008) < .001, 'plain gloss uses natural ExPex word/gloss spacing');
const narrow = calculateGlossLayout(toViewState({...ordinary,translationGap:4}), measureGlossToken, measureGlossTokenExtents);
assert(Math.abs(narrow.translationBaseline - ordinaryLayout.translationBaseline - 4) < .001, 'clearance setting preserves natural word/gloss spacing');
assert(measureGlossTokenExtents({text:'gyp'}).below > 0, 'row layout measures actual descenders');
const shiftedTarget = {...ordinary,connectors:[makeConnector(ordinary.columns[0].word.id,ordinary.columns[0].gloss.id,{toYShift:-30})]};
const targetLayout = calculateGlossLayout(toViewState(shiftedTarget), measureGlossToken, measureGlossTokenExtents);
assert(targetLayout.extents[1].below >= 34, 'a shifted cross-row target reserves space before translation');
const cycle = normalizeState(JSON.parse(JSON.stringify(ordinary)));
cycle.columns.push(makeColumn('cat', 'cat'));
const beforeArrow = generateGlossLatex(cycle);
cycle.connectors.push(makeConnector(cycle.columns[0].word.id, cycle.columns[1].word.id));
const expanded = calculateGlossLayout(toViewState(cycle), measureGlossToken, measureGlossTokenExtents);
assert(expanded.baselines[1] > ordinaryLayout.baselines[1], 'an arrow between tiers expands natural spacing');
cycle.connectors = [];
assert(generateGlossLatex(cycle) === beforeArrow, 'deleting the arrow restores identical natural-spacing LaTeX');
const overhead = normalizeState(JSON.parse(JSON.stringify(ordinary)));
overhead.connectors = [makeConnector(overhead.columns[0].word.id, overhead.columns[0].word.id, {direction:'above',raMode:'u-above',fromAnchor:'north',toAnchor:'north'})];
assert(calculateGlossLayout(toViewState(overhead),measureGlossToken,measureGlossTokenExtents).baselines[1] === ordinaryLayout.baselines[1], 'an overhead arrow preserves the natural word/gloss gap');
const spaced = {...ordinary, wordGlossGap: 6, translationGap: 2};
const spacedLayout = calculateGlossLayout(toViewState(spaced), measureGlossToken, measureGlossTokenExtents);
assert(Math.abs(spacedLayout.baselines[1] - ordinaryLayout.baselines[1] - 6) < .001, 'word/gloss control adjusts the first gap without arrows');
assert(Math.abs((spacedLayout.translationBaseline-spacedLayout.baselines[1]) - (ordinaryLayout.translationBaseline-ordinaryLayout.baselines[1]) - 2) < .001, 'translation control adjusts only the second gap');
assert(generateGlossLatex(parseGlossLatex(generateGlossLatex(spaced))) === generateGlossLatex(spaced), 'independent spacing survives LaTeX round-trip');
const zeroGap = normalizeState({...ordinary, translationGap: 0});
assert(toViewState(zeroGap).translationGap === 0, 'zero translation gap survives normalization');
const legacy = {...ordinary, rowGap: 5}; delete legacy.translationGap; delete legacy.wordGlossGap;
assert(normalizeState(legacy).translationGap===5 && normalizeState(legacy).wordGlossGap===0, 'legacy row-gap examples migrate to independent controls');
const middle = {...ordinary, columns:[...ordinary.columns, makeColumn('cat','cat')]};
middle.connectors = [makeConnector(middle.columns[0].word.id,middle.columns[1].word.id,{label:'movement',labelPos:'above'})];
const compact = calculateGlossLayout(toViewState(middle),measureGlossToken,measureGlossTokenExtents);
assert(compact.baselines[1] < 34, 'default middle-arrow spacing is compact with an above label');
const adjustedMiddle = calculateGlossLayout(toViewState({...middle,wordGlossGap:5}),measureGlossToken,measureGlossTokenExtents);
assert(Math.abs(adjustedMiddle.baselines[1]-compact.baselines[1]-5)<.001, 'word/gloss control also adjusts arrow clearance');
const customArrowCode = generateGlossLatex({...middle,wordGlossGap:5,translationGap:0});
assert(generateGlossLatex(parseGlossLatex(customArrowCode)) === customArrowCode, 'custom gaps with an arrow and zero translation gap round-trip');
const safeZeroCode = generateGlossLatex({...ordinary,translationGap:0});
assert(Number(safeZeroCode.match(/aboveglftskip=([-\d.]+)pt/)[1]) >= 0, 'zero translation gap exports a nonnegative physical skip');
assert(safeZeroCode.includes('extraglskip=0pt,everyglft={\\parskip=0pt\\nointerlineskip}'), 'translation spacing controls inherited paragraph and interline glue');
const legacyZeroCode = safeZeroCode.replace(/extraglskip=0pt,everyglft=\{.*?\},everyglword=/,'everyglword=').replace(/aboveglftskip=[-\d.]+pt/,'aboveglftskip=-11.7328pt');
const legacyZero = parseGlossLatex(legacyZeroCode);
assert(legacyZero.translationGap===0 && !generateGlossLatex(legacyZero).includes('aboveglftskip=-11.7328pt'), 'previous zero-gap output imports and re-exports with safe spacing');
const arch = cubicRange(0,100,100,0);
assert(arch.min===0 && Math.abs(arch.max-75)<.001, 'curve clearance uses the painted extremum rather than the control point');
const lower = {...ordinary, columns:[...ordinary.columns,makeColumn('cat','cat')]};
lower.connectors=[makeConnector(lower.columns[0].gloss.id,lower.columns[1].gloss.id)];
const lowerLayout=calculateGlossLayout(toViewState(lower),measureGlossToken,measureGlossTokenExtents);
assert(lowerLayout.translationAbove<10 && lowerLayout.translationBaseline-lowerLayout.baselines[1]<34, 'lower arrow avoids duplicated translation node padding');
assert(generateGlossLatex(parseGlossLatex(generateGlossLatex(lower)))===generateGlossLatex(lower), 'tight lower-arrow spacing round-trips');
const controlledStrutCode=String.raw`\providecommand{\sgnode}[2]{}`+safeZeroCode.replace(/everyglft=\{.*?\},everyglword=/,'everyglft={\\parskip=0pt\\nointerlineskip},everyglword=').replace(/aboveglftskip=[-\d.]+pt/,'aboveglftskip=9.5119pt');
assert(Math.abs(parseGlossLatex(controlledStrutCode).translationGap-8)<.001, 'previous controlled-strut exports retain their gap value');
const ammaFile=Gio.File.new_for_uri(import.meta.url).get_parent().get_child('fixtures').get_child('amma-gloss.tex');
const ammaSource=new TextDecoder().decode(ammaFile.load_contents(null)[1]);
const amma=parseGlossLatex(ammaSource);
assert(amma.columns.length===5 && amma.columns[4].skipGloss && amma.connectors.length===1, 'original phonetic gloss imports aligned columns, skipped gap and movement arrow');
assert(amma.columns[2].word.text==='Ám$^!$má' && amma.columns[3].word.bold, 'import preserves accented Amma, tone script and bold kita');
assert(Math.abs(measureGlossToken(amma.columns[2].word)-32.71933)<.001, 'accented Amma and mathematical exclamation match compiled TeX advance');
assert(Math.abs(measureGlossToken(amma.columns[3].word)-19.69899)<.001, 'accented bold kita matches compiled TeX advance');
const ammaLayout=calculateGlossLayout(toViewState(amma),measureGlossToken,measureGlossTokenExtents);
assert(ammaLayout.columns[3].x-ammaLayout.columns[2].x-measureGlossToken(amma.columns[2].word)>=amma.columnGap-.001, 'accented word retains a full column gap before kita');
amma.columns.splice(3,0,makeColumn('word',''));
const insertedLayout=calculateGlossLayout(toViewState(amma),measureGlossToken,measureGlossTokenExtents);
assert(insertedLayout.columns[3].x-insertedLayout.columns[2].x-measureGlossToken(amma.columns[2].word)>=amma.columnGap-.001 && insertedLayout.columns[4].x-insertedLayout.columns[3].x-measureGlossToken(amma.columns[3].word)>=amma.columnGap-.001, 'inserted word keeps gaps on both sides');
assert(generateGlossLatex(parseGlossLatex(generateGlossLatex(amma)))===generateGlossLatex(amma), 'inserted accented gloss and arrow round-trip');
assert(measureGlossToken({text:'ɛ\u0301'})<10 && measureGlossToken({text:'ɛ\u0301'})>0, 'IPA and zero-width combining accents have real advances');
print(JSON.stringify({
  passed,
  failed,
  nativeChecks: count,
  maximumError
}));
if (failed.length) throw Error(failed.join('\n'));
