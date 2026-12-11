import {translationSpacing, calculateGlossLayout} from './gloss-layout.js?v=20261210d';
import {measureGlossToken, measureGlossTokenExtents} from './renderer.js?v=20261210d';
import {
  parseLinedLatexToArrowState
} from './arrow-import.js?v=20261210d';
import {
  makeGlossState,
  toViewState,
  makeColumn,
  isBracket,
  cleanReferences
} from './gloss-model.js?v=20261210d';
export function balanced(text, start, open = '{', close = '}') {
  if (text[start] !== open) return null;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '\\' && (text[i + 1] === open || text[i + 1] === close)) {
      i++;
      continue;
    }
    if (text[i] === open) depth++;
    if (text[i] === close && !--depth) return {
      content: text.slice(start + 1, i),
      end: i + 1
    };
  }
  return null;
}

function stripComments(text) {
  return text.replace(/(^|[^\\])%[^\n]*/g, '$1');
}
export function splitGlossItems(text, {
  brackets = false
} = {}) {
  const items = [];
  let item = '',
    depth = 0,
    math = false;
  const flush = () => {
    if (item.trim()) {
      let value = item.trim(),
        g = balanced(value, 0);
      if (g && g.end === value.length) value = g.content;
      items.push(value);
    }
    item = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\' && /[{}%$\[\]]/.test(text[i + 1] || '')) {
      item += c + text[++i];
      continue;
    }
    if (c === '$') math = !math;
    if (!math) {
      if (c === '{') depth++;
      else if (c === '}') depth--;
      if (depth < 0) throw Error('An input group has an unmatched closing brace.');
    }
    if (!math && depth === 0 && /\s/.test(c)) {
      flush();
      continue;
    }
    if (brackets && !math && depth === 0 && /[\[\]()]/.test(c)) {
      flush();
      items.push(c);
      continue;
    }
    item += c;
  }
  if (depth || math) throw Error('Close the braces and math delimiters before applying the input.');
  flush();
  return items;
}

function lineBody(text, start) {
  let depth = 0,
    math = false;
  for (let i = start; i < text.length - 1; i++) {
    if (text[i] === '\\' && /[{}$]/.test(text[i + 1] || '')) {
      i++;
      continue;
    }
    if (text[i] === '$') math = !math;
    if (!math) {
      if (text[i] === '{') depth++;
      if (text[i] === '}') depth--;
      if (!depth && text.slice(i, i + 2) === '//') return {
        content: text.slice(start, i).trim(),
        end: i + 2
      };
    }
  }
  throw Error('Each gloss line must end with //, outside its braces and math.');
}

function formattedToken(text, name = '') {
  const styles = {};
  let changed = true;
  while (changed) {
    changed = false;
    const decl = text.match(/^\\(itshape|it|bfseries|bf|scshape|sc|rmfamily|rm)\b\s*/);
    if (decl) {
      if (decl[1].startsWith('it')) styles.italic = true;
      if (decl[1].startsWith('bf')) styles.bold = true;
      if (decl[1].startsWith('sc')) styles.smallCaps = true;
      text = text.slice(decl[0].length);
      changed = true;
    }
  }
  text = text.replace(/\\\//g, '');
  const safeName = name || 'parsed';
  const escaped = `\\tkn{${safeName}}{${text}}`;
  const result = parseLinedLatexToArrowState(escaped).lines.flatMap(l => l.tokens)[0];
  if (!result) throw Error('Could not read a gloss cell.');
  return {
    ...result,
    ...styles
  };
}

function unwrapCell(input) {
  let text = input.trim(),
    gap = null,
    skip = false;
  if (text.startsWith('\\nogloss{')) {
    const g = balanced(text, 8);
    if (g && g.end === text.length) {
      text = g.content;
      skip = true;
    }
  }
  const group = balanced(text,0);
  if (group && group.end === text.length) text = group.content;
  const mak = text.match(/^\\makebox\[[^\]]*\]\[l\]/);
  if (mak) {
    const g = balanced(text, mak[0].length);
    if (g) {
      const k = text.slice(g.end).match(/\\kern([\d.]+)pt/);
      gap = k ? Number(k[1]) : 0;
      text = g.content.trim();
    }
  }
  const node = text.match(/^\\(?:sgnode|tkn)\{/);
  if (node) {
    const a = balanced(text, node[0].length - 1);
    const b = a && balanced(text, a.end);
    if (b) return {
      token: formattedToken(b.content, a.content),
      name: a.content,
      gap,
      skip,
      empty: false
    };
  }
  text = text.replace(/\\rule\[[^\]]*\]\{0pt\}\{[^}]*\}/g, '').trim();
  if (!text || text === '{}' || text === '_' || text === '—') return {
    token: null,
    name: '',
    gap,
    skip,
    empty: true
  };
  return {
    token: formattedToken(text),
    name: '',
    gap,
    skip,
    empty: false
  };
}

function expandLabeled(items) {
  const out = [];
  for (const item of items) {
    if (item.startsWith('\\lb{')) {
      const label = balanced(item, 3),
        body = label && balanced(item, label.end);
      if (body && body.end === item.length) {
        out.push('[\\textsubscript{' + label.content + '}', ...expandLabeled(splitGlossItems(body.content, {
          brackets: true
        })), ']');
        continue;
      }
    }
    out.push(item);
  }
  return out;
}
export function parseGlossLatex(raw) {
  const text = stripComments(raw || '');
  if (/\\begin\{forest\}/.test(text)) throw Error('Import a glossed example with \\begingl and \\endgl; tree import is not supported.');
  const starts = [...text.matchAll(/\\begingl\b/g)],
    ends = [...text.matchAll(/\\endgl\b/g)];
  if (starts.length !== 1 || ends.length !== 1 || ends[0].index < starts[0].index) throw Error('Paste exactly one glossed example enclosed by \\begingl and \\endgl. Plain lined examples cannot be imported.');
  let start = starts[0].index + starts[0][0].length;
  while (/\s/.test(text[start] || '') && start < text.length) start++;
  const options = text[start] === '[' ? balanced(text, start, '[', ']') : null;
  if (options) start = options.end;
  const body = text.slice(start, ends[0].index),
    lines = {};
  let cursor = 0;
  while (cursor < body.length) {
    const m = /\\(glpreamble|gla|glb|glft|glc|gld)\b/g;
    m.lastIndex = cursor;
    const hit = m.exec(body);
    if (!hit) break;
    if (['glc', 'gld'].includes(hit[1])) throw Error('This editor supports a word line (\\gla) and one gloss line (\\glb).');
    if (lines[hit[1]] !== undefined) throw Error('Use one word line and one gloss line per example.');
    let at = hit.index + hit[0].length;
    while (/\s/.test(body[at] || '') && at < body.length) at++;
    if (body[at] === '[') {
      const opt = balanced(body, at, '[', ']');
      if (opt && (!opt.content.trim() || opt.content.includes('='))) at = opt.end;
    }
    const result = lineBody(body, at);
    lines[hit[1]] = result.content;
    cursor = result.end;
  }
  if (lines.gla === undefined || lines.glb === undefined) throw Error('Both \\gla ... // and \\glb ... // are required.');
  const words = expandLabeled(splitGlossItems(lines.gla).filter(item => item !== '@' && item !== '+')),
    glosses = splitGlossItems(lines.glb);
  if (!words.length) throw Error('The word line is empty.');
  const entries = words.map(unwrapCell),
    lexical = entries.filter(e => !isBracket(e.token?.text || '') && !e.skip).length;
  if (glosses.length !== words.length && glosses.length !== lexical) throw Error(`Found ${words.length} word/bracket cells and ${glosses.length} gloss cells. Supply one gloss per word, using {} to skip a word; brackets may be omitted from the gloss row.`);
  const state = makeGlossState(),
    names = new Map();
  let gi = 0;
  const all = glosses.length === words.length;
  for (let i = 0; i < entries.length; i++) {
    const word = entries[i];
    if (!word.token) throw Error('A first-line word is empty. Use a visible word or bracket.');
    const bracket = isBracket(word.token.text),
      noGloss = bracket || word.skip,
      gloss = all ? unwrapCell(glosses[i]) : noGloss ? {
        empty: true
      } : unwrapCell(glosses[gi++]);
    if (noGloss && !gloss.empty) throw Error('Brackets cannot have glosses. Use {} for their gloss cells.');
    const column = makeColumn(word.token.text, gloss.token?.text || '', {
      word: word.token,
      ...(gloss.token ? {
        gloss: gloss.token
      } : {}),
      skipGloss: !bracket && (word.skip || gloss.empty)
    });
    state.columns.push(column);
    if (word.name) names.set(word.name, column.word.id);
    if (gloss.name) names.set(gloss.name, column.gloss.id);
    if (!bracket && word.gap !== null && word.gap > 2) state.columnGap = word.gap;
  }
  state.translation = lines.glft || '';
  state.preamble = lines.glpreamble || '';
  const columnGap = options?.content.match(/(?:^|,)\s*glspace\s*=\s*([\d.]+)pt/);
  if (columnGap && !/\\providecommand\{\\sgnode\}/.test(text)) state.columnGap = Number(columnGap[1]);
  const nativeExport = /everyglword=\{\\offinterlineskip\}/.test(options?.content || '') && !/\\providecommand\{\\sgnode\}/.test(text);
  const ftSkip = options?.content.match(/aboveglftskip\s*=\s*(-?[\d.]+)pt/);
  const wordSkip = options?.content.match(/aboveglbskip\s*=\s*(-?[\d.]+)pt/);
  const ownExport = /\\providecommand\{\\sgnode\}/.test(text);
  if (!ownExport && !nativeExport && wordSkip && Number(wordSkip[1]) > 0) state.wordGlossGap = Number(wordSkip[1]);
  const dummy = [...names.keys()].map(name => `\\tkn{${name}}{cell}`).join(' '),
    arrows = text.match(/\\begin\{tikzbracket\}[\s\S]*?\\end\{tikzbracket\}/g) || [];
  if (arrows.length) {
    const parsed = parseLinedLatexToArrowState(dummy + '\n' + arrows.join('\n'));
    const map = new Map(parsed.lines.flatMap(l => l.tokens).map(t => [t.id, names.get(t.name)]));
    state.connectors = parsed.connectors.map(c => ({
      ...c,
      fromId: map.get(c.fromId),
      toId: map.get(c.toId)
    }));
  }
  cleanReferences(state);
  if (ownExport || nativeExport) {
    const automatic = calculateGlossLayout({...toViewState({...state,wordGlossGap:0,translationGap:0}),legacyGlossNodes:ownExport},measureGlossToken,measureGlossTokenExtents);
    const baseWordSkip = nativeExport ? automatic.wordGlossSkip : automatic.baselines[1]-automatic.extents[0].below-automatic.extents[1].above;
    if (wordSkip) state.wordGlossGap = Math.max(0,Number((Number(wordSkip[1])-baseWordSkip).toFixed(4)));
    if (ftSkip) {
      const contentSized = options.content.includes('\\let\\sgsavedstrut\\strut');
      const controlled = /everyglft\s*=\s*\{\\parskip=0pt\\nointerlineskip/.test(options.content);
      const baseSkip = nativeExport ? automatic.translationSkip : contentSized ? 0 : translationSpacing(measureGlossTokenExtents({text:state.translation}),0,controlled?'strut':'legacy').skip;
      state.translationGap = Math.max(0,Number((Number(ftSkip[1])-baseSkip).toFixed(4)));
    }
  }

  return state;
}
export function applyBulk(state, wordText, glossText) {
  const words = splitGlossItems(wordText, {
      brackets: true
    }),
    glosses = splitGlossItems(glossText);
  const count = words.filter(w => !isBracket(w)).length;
  if (!words.length) throw Error('Enter at least one word.');
  if (glosses.length && glosses.length !== count) throw Error(`Enter ${count} gloss items, using _ to skip a word. Brackets do not consume a gloss item.`);
  let i = 0;
  state.columns = words.map((word, index) => {
    const col = state.columns[index] || makeColumn();
    col.word.text = word;
    if (!isBracket(word)) {
      const gloss = glosses[i++] || '';
      col.skipGloss = gloss === '_' || gloss === '—';
      col.gloss.text = col.skipGloss ? '' : gloss;
    }
    return col;
  });
  cleanReferences(state);
}
