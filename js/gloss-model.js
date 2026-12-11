import {
  makeToken,
  makeConnector,
  genId
} from './state.js?v=20261210d';
export const STORAGE_KEY = 'syntaxgloss_autosave_v1';
export function isBracket(text) {
  const value = (text || '').trim().replace(/\$/g, '').replace(/\\(?:left|right|,)/g, '');
  if (/^\[\\textsubscript\{[\s\S]*\}$/.test(value)) return true;
  return /^(?:[\[\](){}]+|\\[{}]|\[(?:[A-Za-z]+|\\textsubscript\{[^}]*\})?)$/.test(value);
}
export function makeColumn(word = 'word', gloss = '', options = {}) {
  return {
    id: genId('col'),
    word: makeToken(word),
    gloss: makeToken(gloss),
    skipGloss: false,
    ...options
  };
}
export function makeGlossState() {
  return {
    version: 1,
    columns: [],
    connectors: [],
    translation: '',
    preamble: '',
    columnGap: 7,
    wordGlossGap: 0,
    translationGap: 0,
    annotations: [],
    callouts: []
  };
}
export function hasGloss(column) {
  return !isBracket(column.word.text) && !column.skipGloss && !!column.gloss.text.trim();
}
export function toViewState(state) {
  const word = [],
    gloss = [];
  state.columns.forEach((column, index) => {
    word.push({
      ...column.word,
      name: `w${index+1}`,
      kind: 'token'
    });
    if (hasGloss(column)) gloss.push({
      ...column.gloss,
      name: `g${index+1}`,
      kind: 'token'
    });
  });
  return {
    lines: [{
      id: 'words',
      tokens: word
    }, {
      id: 'glosses',
      tokens: gloss
    }],
    connectors: state.connectors || [],
    annotations: [],
    callouts: [],
    belowSkipMode: 'none',
    glossColumns: state.columns.map((c, i) => ({
      wordId: c.word.id,
      glossId: hasGloss(c) ? c.gloss.id : null,
      bracket: isBracket(c.word.text),
      index: i
    })),
    columnGap: Math.max(0, Number(state.columnGap) || 0),
    wordGlossGap: Math.max(0, Number(state.wordGlossGap) || 0),
    translationGap: Math.max(0, Number(state.translationGap ?? state.rowGap ?? 0) || 0),
    glossTranslation: state.translation || '',
    glossPreamble: state.preamble || ''
  };
}
export function cleanReferences(state) {
  const ids = new Set(toViewState(state).lines.flatMap(l => l.tokens.map(t => t.id)));
  state.connectors = (state.connectors || []).filter(c => ids.has(c.fromId) && ids.has(c.toId));
}
export function findCell(state, id) {
  for (let index = 0; index < state.columns.length; index++) {
    const column = state.columns[index];
    if (column.word.id === id) return {
      column,
      index,
      token: column.word,
      row: 0
    };
    if (column.gloss.id === id) return {
      column,
      index,
      token: column.gloss,
      row: 1
    };
  }
  return null;
}
export function endpointLabel(state, id) {
  const e = findCell(state, id);
  return e ? `${e.row?'Gloss':'Word'} ${e.index+1}: ${e.token.text||'(empty)'}` : '(missing)';
}
export function duplicateColumn(column) {
  return makeColumn(column.word.text, column.gloss.text, {
    word: makeToken(column.word.text, {
      ...column.word,
      id: undefined,
      name: ''
    }),
    gloss: makeToken(column.gloss.text, {
      ...column.gloss,
      id: undefined,
      name: ''
    }),
    skipGloss: column.skipGloss
  });
}
export function demoState() {
  const s = makeGlossState();
  s.columns = [makeColumn('['), makeColumn('I', '\\textsc{1sg}'), makeColumn('saw', 'see.\\textsc{pst}'), makeColumn('the', '\\textsc{def}'), makeColumn('dog$_i$', 'dog$_i$'), makeColumn(']')];
  setBracketLabel(s.columns[0], 'TP');
  s.translation = 'I saw the dog.';
  s.connectors = [makeConnector(s.columns[1].word.id, s.columns[4].word.id, {
    direction: 'above',
    raMode: 'u-above',
    fromAnchor: 'north',
    toAnchor: 'north',
    label: 'movement'
  }), makeConnector(s.columns[2].gloss.id, s.columns[4].gloss.id, {
    direction: 'above',
    raMode: 'u-above',
    fromAnchor: 'north',
    toAnchor: 'north',
    label: 'agree',
    linePattern: 'dotted'
  })];
  return s;
}
export function normalizeState(raw) {
  if (!raw || !Array.isArray(raw.columns)) throw Error('This is not a SyntaxGloss example.');
  const s = {
    ...makeGlossState(),
    ...raw
  };
  s.wordGlossGap = Math.max(0, Number(raw.wordGlossGap) || 0);
  s.translationGap = Math.max(0, Number(raw.translationGap ?? raw.rowGap ?? 0) || 0);
  delete s.rowGap;
  const ids = new Set();
  for (const c of s.columns) {
    for (const key of ['word', 'gloss']) {
      c[key] = makeToken(c[key]?.text || '', c[key] || {});
      if (ids.has(c[key].id)) c[key].id = genId('tok');
      ids.add(c[key].id);
    }
    c.id = c.id || genId('col');
    c.skipGloss = !!c.skipGloss;
  }
  cleanReferences(s);
  return s;
}

// Brackets remain ordinary, aligned endpoint cells. Labels use the class's
// subscript convention without hiding named TikZ nodes in a text box.
export function bracketLabel(column) {
  return column.word.text.match(/^\[\\textsubscript\{(.*)\}$/)?.[1] ?? null;
}
export function setBracketLabel(column, label) {
  column.word.text = label.trim() ? '[\\textsubscript{' + label.trim() + '}' : '[';
}
export function matchingBracketIndex(state, index) {
  const text = state.columns[index]?.word.text || '';
  const opening = isBracket(text) && text.replace(/\$/g, '').startsWith('['), closing = text.replace(/\$/g, '') === ']';
  if (!opening && !closing) return -1;
  const step = opening ? 1 : -1;
  let depth = 0;
  for (let i = index; i >= 0 && i < state.columns.length; i += step) {
    const value = state.columns[i].word.text.replace(/\$/g, '');
    if (isBracket(value) && value.startsWith('[')) depth += step;
    if (value === ']') depth -= step;
    if (depth === 0) return i;
  }
  return -1;
}
export function selectedRange(state, ids) {
  const indices = ids.map(id => findCell(state, id)?.index).filter(i => i !== undefined);
  if (!indices.length) return null;
  let start = Math.min(...indices), end = Math.max(...indices), changed = true;
  // Include whole existing phrases when the range touches a bracket boundary.
  while (changed) {
    changed = false;
    for (let i = start; i <= end; i++) {
      const partner = matchingBracketIndex(state, i);
      if (partner >= 0 && (partner < start || partner > end)) {
        start = Math.min(start, partner); end = Math.max(end, partner); changed = true;
      }
    }
  }
  return {start, end};
}
export function wrapColumns(state, ids, label = '') {
  const range = selectedRange(state, ids);
  if (!range) return null;
  const open = makeColumn('['), close = makeColumn(']');
  setBracketLabel(open, label);
  state.columns.splice(range.end + 1, 0, close);
  state.columns.splice(range.start, 0, open);
  return open;
}
export function deleteColumns(state, ids) {
  const indices = new Set(ids.map(id => findCell(state, id)?.index).filter(i => i !== undefined));
  for (const index of [...indices]) {
    const partner = matchingBracketIndex(state, index);
    if (partner >= 0) indices.add(partner);
  }
  state.columns = state.columns.filter((_, i) => !indices.has(i));
  cleanReferences(state);
}
