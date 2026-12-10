// Controller interaction checks without a display or network listener.
// Geometry and TeX fidelity are covered by run_gjs.js and native references.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
const root = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent();
const html = new TextDecoder().decode(root.get_child('index.html').load_contents(null)[1]);
const nodes = new Map(), storage = new Map();
class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.attrs = {}; this.dataset = {}; this.listeners = {};
    this.style = {}; this.value = ''; this.clientWidth = 900; this.clientHeight = 650; this.disabled = false;
    const classes = new Set();
    this.classList = {add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, on = !classes.has(c)) => on ? classes.add(c) : classes.delete(c)};
  }
  setAttribute(k,v) { this.attrs[k] = String(v); }
  appendChild(c) { this.children.push(c); return c; }
  append(...children) { children.forEach(c => this.appendChild(c)); }
  replaceChildren(...children) { this.children = children; }
  set innerHTML(_) { this.children = []; }
  get options() { return this.children; }
  querySelector(s) { if (s.startsWith('#')) return nodes.get(s.slice(1)); if (s === 'defs') return nodes.get('defs'); return null; }
  querySelectorAll() { return []; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  focus() { document.activeElement = this; this.onfocus?.(); }
  select() {}
  scrollIntoView() {}
  click() { if (!this.disabled) this.onclick?.(); }
}
for (const match of html.matchAll(/<([\w-]+)\b([^>]*\bid="([^"]+)"[^>]*)>/g)) {
  const e = new Element(match[1]); e.id = match[3];
  for (const c of (match[2].match(/class="([^"]*)"/)?.[1] || '').split(' ')) e.classList.add(c);
  const tab = match[2].match(/data-tab="([^"]+)"/); if (tab) e.dataset.tab = tab[1];
  nodes.set(e.id,e);
}
nodes.set('defs', new Element('defs'));
const tabs = [...nodes.values()].filter(e => e.dataset.tab);
// Tab buttons don't have IDs in the HTML.
for (const m of html.matchAll(/<button class="tab-btn[^\"]*" data-tab="([^"]+)"/g)) { const e = new Element('button'); e.dataset.tab = m[1]; tabs.push(e); }
const bulk = new Element('details');
globalThis.document = {
  getElementById: id => nodes.get(id), createElement: t => new Element(t), createElementNS: (_,t) => new Element(t), createTextNode: text => ({text}),
  querySelectorAll: s => s === '.tab-btn' ? tabs : s === '.tab-pane' ? [...nodes.values()].filter(e => e.id?.startsWith('tab-')) : [],
  querySelector: s => s === 'details.bulk-box' ? bulk : null,
  fonts: {load: () => Promise.resolve()}, body: {contains: () => true}, activeElement: null
};
globalThis.addEventListener = () => {};
globalThis.localStorage = {getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v)};
globalThis.setTimeout = () => 1;
globalThis.clearTimeout = () => {};
await import('../js/app.js?v=20261209h');
await new Promise(resolve => GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {resolve(); return GLib.SOURCE_REMOVE;}));
const $ = id => nodes.get(id), state = () => JSON.parse(storage.get('syntaxgloss_autosave_v1'));
let checks = 0;
function assert(value, label) { if (!value) throw Error(label); checks++; }
function press(id, modifiers = {}) {
  const group = {dataset:{tokenId:id}};
  $('example-svg').listeners.mousedown({target:{closest:s => s === '[data-token-id]' ? group : null}, stopPropagation(){}, ...modifiers});
}
function change(id,value) { $(id).value=value; $(id).oninput?.(); $(id).onchange?.(); }
assert(state().columns.length===6, 'controller initializes');
const initial = state();
press(initial.columns[1].word.id); press(initial.columns[4].word.id,{shiftKey:true});
assert($('selection-count').textContent==='4 selected','shift range selection');
assert($('token-float-bar').classList.contains('visible') && $('token-float-bar').attrs['aria-hidden']==='false','selection opens floating toolbar');
const floatX=$('token-float-bar').style.left;
$('zoom-in-btn').click();
assert($('token-float-bar').style.left!==floatX,'floating toolbar follows zoom');
function quick(action) { $('token-float-bar').listeners.click({target:{closest:()=>({dataset:{q:action}})}}); }
quick('strike'); assert(state().columns.slice(1,5).every(c=>c.word.strike),'floating toolbar formats the selection');
quick('strike');
$('wrap-brackets').click(); assert(!$('bracket-modal').classList.contains('hidden'),'phrase dialog opens');
$('bracket-label').value='DP'; $('bracket-form').onsubmit({preventDefault(){}});
assert(state().columns.length===8 && state().columns[1].word.text==='[\\textsubscript{DP}','range grouped with a label');
assert(state().connectors.length===initial.connectors.length,'arrows preserved through grouping');
change('phrase-label','TP'); assert(state().columns[1].word.text==='[\\textsubscript{TP}','label edited');
$('delete-column').click(); assert(state().columns.length===6,'paired bracket deletion');
$('undo-btn').click(); assert(state().columns.length===8,'undo restores group');
press(state().columns[1].word.id); $('duplicate-column').click();
assert(state().columns.length===14,'duplicating a bracket includes the enclosed phrase');
$('undo-btn').click();
press(state().columns[2].word.id); const moveId=state().columns[2].word.id; $('move-right').click();
assert(state().columns[3].word.id===moveId,'move a selected word and gloss together');
$('undo-btn').click();
press(state().columns[2].word.id); change('paired-text','new gloss'); assert(state().columns[2].gloss.text==='new gloss','right paired editor');
press(state().columns[3].word.id,{ctrlKey:true}); $('fmt-bold').click();
assert(state().columns[2].word.bold && state().columns[3].word.bold,'format multiple cells');
$('duplicate-column').click(); assert(state().columns.length===10,'duplicate multiple pairs');
$('undo-btn').click(); assert(state().columns.length===8,'undo duplicate');
press(state().columns[2].word.id); $('mode-connect-btn').click(); press(state().columns[2].word.id); press(state().columns[4].gloss.id);
assert(state().connectors.length===initial.connectors.length+1,'draw cross-row arrow');
$('example-svg').listeners.dblclick({target:{closest:()=>({dataset:{tokenId:state().columns[2].word.id}})}});
assert(document.activeElement===$('token-text'),'double click focuses right editor');
$('symbol-mode').value='new'; document.activeElement=null;
$('symbol-chips').children.find(b=>b.title==='\\gap').click();
assert(state().columns.length===9,'gap palette inserts a pair');
change('token-index','j'); assert(state().columns.some(c=>c.word.index==='j'),'right inspector edits coindex');
quick('arrow'); assert(!$('token-float-bar').classList.contains('visible'),'floating toolbar hides while drawing');
$('mode-select-btn').click(); quick('deselect'); assert(!$('token-float-bar').classList.contains('visible'),'Done hides floating toolbar');
$('example-select').value='blank'; $('example-select').onchange();
$('bulk-words').value='I saw the dog'; $('bulk-glosses').value='1SG see.PST DEF dog'; $('bulk-apply').click();
const originalCode=$('latex-output').textContent;
change('word-gloss-gap','4.5');
assert(state().wordGlossGap===4.5 && $('latex-output').textContent!==originalCode,'first spacing control updates the layout');
change('translation-gap','2');
assert(state().translationGap===2 && state().wordGlossGap===4.5,'second spacing control is independent');
const plainCode=$('latex-output').textContent;
$('conn-add-manual-btn').click();
assert(state().connectors.length===1 && $('latex-output').textContent!==plainCode,'adding an inter-row arrow updates compiled spacing');
$('conn-delete-btn').click();
assert(state().connectors.length===0 && $('latex-output').textContent===plainCode,'deleting the arrow restores the exact original LaTeX');
print(`Controller: ${checks} interaction checks passed`);
