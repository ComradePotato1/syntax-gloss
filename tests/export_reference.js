import Gio from 'gi://Gio';
import {generateGlossLatex} from '../js/gloss-latex.js?v=20261210b';
import {toViewState} from '../js/gloss-model.js?v=20261210b';
const file=Gio.File.new_for_uri(import.meta.url).get_parent().get_child('tex-reference.json');
const data=JSON.parse(new TextDecoder().decode(file.load_contents(null)[1]));
print(JSON.stringify(data.map(f=>({...f,latex:generateGlossLatex(f.state),cells:toViewState(f.state).lines.flatMap(l=>l.tokens.map(t=>t.name))}))));
