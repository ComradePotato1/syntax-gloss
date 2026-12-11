import Gio from 'gi://Gio';
import {markGlossLatex} from './mark_gloss.js?v=20261210d';
import {generateGlossLatex} from '../js/gloss-latex.js?v=20261210d';
import {toViewState} from '../js/gloss-model.js?v=20261210d';
const file=Gio.File.new_for_uri(import.meta.url).get_parent().get_child('tex-reference.json');
const data=JSON.parse(new TextDecoder().decode(file.load_contents(null)[1]));
print(JSON.stringify(data.map(f=>{
 const view=toViewState(f.state),latex=generateGlossLatex(f.state);
 return {...f,latex,markedLatex:markGlossLatex(latex,view),cells:view.lines.flatMap(l=>l.tokens.map(t=>t.name)),endpoints:[...new Set(view.connectors.flatMap(c=>[c.fromId,c.toId]))].map(id=>view.lines.flatMap(l=>l.tokens).find(t=>t.id===id).name)};
})));
