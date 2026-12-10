// Emit an actual renderer SVG for visual inspection without a browser/display.
import Gio from 'gi://Gio';
import {demoState, toViewState, makeGlossState, makeColumn} from '../js/gloss-model.js?v=20261209h';
import {renderExampleSvg} from '../js/renderer.js?v=20261209h';
class Node {
  constructor(tag) { this.tag=tag; this.attrs={}; this.children=[]; }
  setAttribute(k,v) { this.attrs[k]=String(v); }
  appendChild(c) { this.children.push(c); }
  querySelectorAll() { return []; }
  set innerHTML(_) { this.children=[]; }
}
globalThis.document={createElementNS:(_,tag)=>new Node(tag),createTextNode:text=>({text})};
const layers=Object.fromEntries(['defs','#layer-content','#layer-annotations','#layer-connectors','#layer-callouts','#layer-overlay'].map(k=>[k,new Node('g')]));
let state=demoState();
if (ARGV[0]==='scripts') {
  state=makeGlossState();
  state.columns=[makeColumn('dog$_i$', 'dog$_i$'),makeColumn('$x_i^{2}$', '$\\Phi_i^{2}$'),makeColumn('word\\ind{i}', 'N\\textsubscript{i}')];
  state.translation='The translation starts here.';
}
if (ARGV[0]==='atom') { state=makeGlossState(); state.columns=[makeColumn(ARGV[1], '')]; }
if (ARGV[0]==='state') state=JSON.parse(new TextDecoder().decode(Gio.File.new_for_path(ARGV[1]).load_contents(null)[1]));
const layout=renderExampleSvg({querySelector:k=>layers[k]},toViewState(state),{});
function escape(s) {return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');}
function serialize(n) {if(n.text!==undefined)return escape(n.text);return `<${n.tag} ${Object.entries(n.attrs).map(([k,v])=>`${k}="${escape(v)}"`).join(' ')}>${n.children.map(serialize).join('')}</${n.tag}>`;}
const b=layout.bounds;
print(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="500" viewBox="${b.minX} ${b.minY} ${Math.max(b.width,380)} ${b.height}"><style>.svg-token-bg,.svg-connector-hit,.svg-connector-sel{display:none}.svg-text-line{font-family:'Linux Libertine O';font-size:15.5px;text-anchor:middle;dominant-baseline:central}.svg-token-group .svg-text-line,.svg-token-group .svg-text-line>text,.svg-text-line[data-gloss-row],.svg-text-line[data-gloss-row]>text{dominant-baseline:alphabetic;text-anchor:start}</style>${Object.values(layers).map(serialize).join('')}</svg>`);
