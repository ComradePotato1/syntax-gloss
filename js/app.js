import {
  LATEX_COLORS,
  colorToCss,
  makeConnector,
  HistoryManager,
  collectTokens as collectViewTokens,
  tokenSummaryLabel
} from './state.js?v=20261209h';
import {
  STORAGE_KEY,
  makeGlossState,
  makeColumn,
  demoState,
  normalizeState,
  toViewState,
  cleanReferences,
  findCell,
  hasGloss,
  isBracket,
  endpointLabel,
  duplicateColumn, bracketLabel, setBracketLabel, matchingBracketIndex, selectedRange, wrapColumns, deleteColumns
} from './gloss-model.js?v=20261209h';
import {
  generateGlossLatex
} from './gloss-latex.js?v=20261209h';
import {
  parseGlossLatex,
  applyBulk
} from './gloss-import.js?v=20261209h';
import {
  renderExampleSvg
} from './renderer.js?v=20261209h';
const $ = id => document.getElementById(id),
  svg = $('example-svg'),
  wrap = $('canvas-wrap'),
  viewport = $('viewport-group');
let state = demoState();
const history = new HistoryManager(80);
const ui = {
  mode: 'select',
  selectedTokenId: null,
  selectedTokenIds: [],
  selectedConnectorId: null,
  connectSourceId: null,
  mouseWorldPt: null,
  showNodeBadges: false,
  zoom: 1,
  panX: 70,
  panY: 140,
  lastLayout: null
};
let lastInput = null,
  toastTimer;

function collectTokens(s) {
  return collectViewTokens(toViewState(s));
}

function toast(text) {
  $('status-toast').textContent = text;
  $('status-toast').classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('status-toast').classList.add('hidden'), 2300);
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
  updateHistory();
}

function updateHistory() {
  $('undo-btn').disabled = !history.canUndo();
  $('redo-btn').disabled = !history.canRedo();
}

function record() {
  history.push(state);
  save();
}

function commitState() {
  record();
  renderAll();
}

function applyTransform() {
  viewport.setAttribute('transform', `translate(${ui.panX} ${ui.panY}) scale(${ui.zoom})`);
  $('zoom-label').textContent = Math.round(ui.zoom * 100) + '%';
  positionFloatingBar();
}

function positionFloatingBar() {
  const bar = $('token-float-bar');
  const wasVisible = bar.classList.contains('visible');
  const boxes = ui.mode === 'select' ? ui.selectedTokenIds.map(id => ui.lastLayout?.boxes.get(id)).filter(Boolean) : [];
  const visible = boxes.length > 0;
  bar.classList.toggle('visible', visible);
  bar.setAttribute('aria-hidden', String(!visible));
  bar.inert = !visible;
  if (!visible) return;
  const left = Math.min(...boxes.map(b => b.left)), right = Math.max(...boxes.map(b => b.right));
  const top = Math.min(...boxes.map(b => b.top)), bottom = Math.max(...boxes.map(b => b.bottom));
  const halfWidth = Math.min((bar.offsetWidth || 390) / 2, Math.max(0, wrap.clientWidth / 2 - 8));
  const height = bar.offsetHeight || 30;
  const above = top * ui.zoom + ui.panY - height - 12;
  const x = Math.max(halfWidth + 8, Math.min(wrap.clientWidth - halfWidth - 8, (left + right) / 2 * ui.zoom + ui.panX));
  const y = Math.max(8, Math.min(wrap.clientHeight - height - 8, above < 8 ? bottom * ui.zoom + ui.panY + 12 : above));
  if (!wasVisible) bar.classList.add('no-pos-anim');
  bar.style.left = `${x}px`;
  bar.style.top = `${y}px`;
  if (!wasVisible) { void bar.offsetWidth; bar.classList.remove('no-pos-anim'); }
  const token = findCell(state, ui.selectedTokenId)?.token;
  for (const [action, key] of [['strike', 'strike'], ['gray', 'unpronounced']]) {
    bar.querySelector(`[data-q="${action}"]`)?.classList.toggle('active', !!token?.[key]);
  }
}

function renderCanvasAndCode() {
  const selected = findCell(state, ui.selectedTokenId);
  ui.matchingBracketId = selected && selected.row === 0 ? state.columns[matchingBracketIndex(state, selected.index)]?.word.id : null;
  ui.lastLayout = renderExampleSvg(svg, toViewState(state), ui);
  $('latex-output').textContent = generateGlossLatex(state);
  applyTransform();
  save();
}

function fit() {
  const b = ui.lastLayout?.bounds;
  if (!b) return;
  ui.zoom = Math.min(1.7, Math.max(.15, Math.min((wrap.clientWidth - 55) / b.width, (wrap.clientHeight - 75) / b.height)));
  ui.panX = (wrap.clientWidth - b.width * ui.zoom) / 2 - b.minX * ui.zoom;
  ui.panY = (wrap.clientHeight - b.height * ui.zoom) / 2 - b.minY * ui.zoom;
  applyTransform();
}

function switchTab(name) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
}

function selectToken(id, event = {}) {
  const entry = findCell(state, id);
  if (event.shiftKey && entry && ui.selectionAnchorId) {
    const anchor = findCell(state, ui.selectionAnchorId);
    if (anchor) {
      const start = Math.min(anchor.index, entry.index), end = Math.max(anchor.index, entry.index);
      ui.selectedTokenIds = state.columns.slice(start, end + 1).map(c => entry.row && hasGloss(c) ? c.gloss.id : c.word.id);
    } else {
      ui.selectedTokenIds = [id];
      ui.selectionAnchorId = id;
    }
  } else if ((event.ctrlKey || event.metaKey) && id) {
    ui.selectedTokenIds = ui.selectedTokenIds.includes(id) ? ui.selectedTokenIds.filter(t => t !== id) : [...ui.selectedTokenIds, id];
    ui.selectionAnchorId = id;
  } else {
    ui.selectedTokenIds = id ? [id] : [];
    ui.selectionAnchorId = id;
  }
  ui.selectedTokenId = ui.selectedTokenIds.includes(id) ? id : ui.selectedTokenIds.at(-1) || null;
  ui.selectedConnectorId = null;
  lastInput = $('token-text');
  document.querySelectorAll('.gloss-pair').forEach(row => row.classList.toggle('active', ui.selectedTokenIds.some(t => findCell(state,t)?.column.id === row.dataset.column)));
  renderTokenEditor();
  renderCanvasAndCode();
}

function openBracketModal() {
  const range = selectedRange(state, ui.selectedTokenIds);
  if (!range) { toast('Select the words to group first'); return; }
  $('bracket-preview').textContent = state.columns.slice(range.start, range.end + 1).map(c => c.word.text).join(' ');
  $('bracket-modal').classList.remove('hidden');
  $('bracket-label').focus();
  $('bracket-label').select();
}

function setMode(mode) {
  ui.mode = mode;
  ui.connectSourceId = null;
  $('mode-select-btn').classList.toggle('active', mode === 'select');
  $('mode-connect-btn').classList.toggle('active', mode === 'connect');
  $('connect-banner').classList.toggle('hidden', mode !== 'connect');
  $('connect-banner-text').textContent = 'Click a source word or gloss cell…';
  svg.classList.toggle('connect-mode', mode === 'connect');
  renderCanvasAndCode();
}

function startArrow(id) {
  setMode('connect');
  ui.connectSourceId = id;
  $('connect-banner-text').textContent = 'Now click the destination on either row…';
  renderCanvasAndCode();
}

function columnIndex() {
  return findCell(state, ui.selectedTokenId)?.index ?? Math.max(0, state.columns.length - 1);
}

function addColumn(side = 1) {
  const index = state.columns.length ? columnIndex() + (side > 0 ? 1 : 0) : 0;
  const col = makeColumn('word', '');
  state.columns.splice(index, 0, col);
  ui.selectedTokenId = col.word.id;
  ui.selectedTokenIds = [col.word.id];
  commitState();
  switchTab('token');
  $('token-text').focus();
  $('token-text').select();
}

function renderPairs() {
  const grid = $('pair-grid');
  grid.replaceChildren();
  $('column-count').textContent = state.columns.length;
  $('delete-column').disabled = !ui.selectedTokenIds.length;
  for (const id of ['duplicate-column', 'move-left', 'move-right', 'wrap-brackets']) $(id).disabled = !ui.selectedTokenIds.length;
  state.columns.forEach((col, index) => {
    const row = document.createElement('div');
    row.className = 'gloss-pair';
    row.dataset.column = col.id;
    row.classList.toggle('active', findCell(state, ui.selectedTokenId)?.column.id === col.id);
    const left = document.createElement('div'),
      right = document.createElement('div');
    left.className = 'pair-word';
    right.className = 'pair-gloss';
    const word = document.createElement('input'),
      gloss = document.createElement('input');
    word.type = gloss.type = 'text';
    word.value = col.word.text;
    gloss.value = col.gloss.text;
    word.dataset.cell = col.word.id;
    gloss.dataset.cell = col.gloss.id;
    word.setAttribute('aria-label', `Word ${index+1}`);
    gloss.setAttribute('aria-label', `Gloss ${index+1}`);
    word.placeholder = 'word';
    gloss.placeholder = 'gloss';
    const meta = document.createElement('span');
    meta.className = 'pair-meta';
    meta.textContent = `${index+1} · word / gloss`;
    const skip = document.createElement('label');
    skip.className = 'skip-control';
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = col.skipGloss;
    const caption = document.createElement('span');
    const availability = () => {
      const bracket = isBracket(col.word.text);
      gloss.disabled = bracket || col.skipGloss;
      check.disabled = bracket;
      caption.textContent = bracket ? 'Bracket · no gloss' : 'Skip gloss';
      if (bracket) {
        gloss.value = '';
        gloss.placeholder = 'No gloss';
      } else {
        gloss.value = col.gloss.text;
        gloss.placeholder = col.skipGloss ? 'Skipped' : 'gloss';
      }
    };
    availability();
    check.onchange = () => {
      col.skipGloss = check.checked;
      cleanReferences(state);
      commitState();
    };
    skip.append(check, caption);
    for (const [input, token] of [
        [word, col.word],
        [gloss, col.gloss]
      ]) {
      input.onfocus = () => {
        selectToken(token.id);
        lastInput = input;
      };
      input.oninput = () => {
        token.text = input.value;
        if (input === word) availability();
        renderCanvasAndCode();
        if (ui.selectedTokenId === token.id) $('token-text').value = token.text;
      };
      input.onchange = () => {
        if (input === word && !word.value.trim()) {
          token.text = 'word';
          word.value = 'word';
        }
        record();
        renderConnectorsInspector();
      };
      input.onkeydown = e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (input === word && !gloss.disabled) gloss.focus();
        else {
          const next = state.columns[index + 1];
          if (next) document.querySelector(`[data-cell="${next.word.id}"]`)?.focus();
          else addColumn(1);
        }
      };
    }
    left.append(word, meta);
    right.append(gloss, skip);
    row.append(left, right);
    grid.append(row);
  });
}

function renderTokenEditor() {
  for (const id of ['delete-column', 'duplicate-column', 'move-left', 'move-right', 'wrap-brackets', 'group-selection']) $(id).disabled = !ui.selectedTokenIds.length;
  const entry = findCell(state, ui.selectedTokenId);
  $('no-token-msg').classList.toggle('hidden', !!entry);
  $('token-inspector-body').classList.toggle('hidden', !entry);
  if (!entry) return;
  const token = entry.token;
  $('selection-count').textContent = ui.selectedTokenIds.length > 1 ? `${ui.selectedTokenIds.length} selected` : '';
  $('token-title').textContent = `${entry.row?'Gloss':'Word'} ${entry.index+1}`;
  $('token-index').value = token.index || '';
  $('token-index').oninput = () => { token.index = $('token-index').value; renderCanvasAndCode(); };
  $('token-index').onchange = record;
  $('token-text').value = token.text;
  const paired = entry.row ? entry.column.word : entry.column.gloss;
  $('paired-title').textContent = entry.row ? 'Paired word' : 'Paired gloss';
  $('paired-text').value = paired.text;
  $('paired-text').disabled = !entry.row && (isBracket(token.text) || entry.column.skipGloss);
  $('paired-text').onfocus = () => { lastInput = $('paired-text'); };
  $('paired-text').oninput = () => { paired.text = $('paired-text').value; renderCanvasAndCode(); renderPairs(); };
  $('paired-text').onchange = record;
  const bracketIndex = isBracket(token.text) && token.text.startsWith('[') ? entry.index : token.text === ']' ? matchingBracketIndex(state, entry.index) : -1;
  const bracket = entry.row === 0 && bracketIndex >= 0 ? state.columns[bracketIndex] : null;
  $('phrase-field').classList.toggle('hidden', !bracket);
  if (bracket) {
    $('phrase-label').value = bracketLabel(bracket) || '';
    $('phrase-label').oninput = () => { setBracketLabel(bracket, $('phrase-label').value); renderCanvasAndCode(); renderPairs(); if (bracket === entry.column) $('token-text').value = bracket.word.text; };
    $('phrase-label').onchange = record;
  }

  $('token-text').onfocus = () => {
    lastInput = $('token-text');
  };
  $('token-text').oninput = () => {
    token.text = $('token-text').value;
    renderCanvasAndCode();
    renderPairs();
  };
  $('token-text').onchange = () => record();
  for (const [id, key] of [
      ['fmt-bold', 'bold'],
      ['fmt-italic', 'italic'],
      ['fmt-smallcaps', 'smallCaps'],
      ['fmt-strike', 'strike'],
      ['fmt-subscript', 'subscript']
    ]) {
    $(id).classList.toggle('active', !!token[key]);
    $(id).onclick = () => {
      const value = !token[key];
      ui.selectedTokenIds.forEach(id => { const cell = findCell(state, id); if (cell) cell.token[key] = value; });
      commitState();
    };
  }
  syncColorControl($('token-color'), $('token-custom-color'), token.color, val => {
    ui.selectedTokenIds.forEach(id => { const cell = findCell(state, id); if (cell) cell.token.color = val; });
    commitState();
  });
  $('arrow-from-cell').onclick = () => startArrow(token.id);
  $('skip-selected').disabled = isBracket(entry.column.word.text);
  $('skip-selected').textContent = entry.column.skipGloss ? 'Restore this word’s gloss' : 'Skip this word’s gloss';
  $('skip-selected').onclick = () => {
    entry.column.skipGloss = !entry.column.skipGloss;
    cleanReferences(state);
    selectToken(entry.column.word.id);
    commitState();
  };
}

function renderAll() {
  renderPairs();
  renderCanvasAndCode();
  renderTokenEditor();
  renderConnectorsInspector();
  $('translation-input').value = state.translation;
  $('preamble-input').value = state.preamble;
  $('column-gap').value = state.columnGap;
  $('word-gloss-gap').value = state.wordGlossGap;
  $('translation-gap').value = state.translationGap;
}

function insertText(text) {
  const input = lastInput && document.body.contains(lastInput) && !lastInput.disabled ? lastInput : $('token-text');
  if (!input || input.disabled) return;
  const start = input.selectionStart ?? input.value.length,
    end = input.selectionEnd ?? start;
  input.value = input.value.slice(0, start) + text + input.value.slice(end);
  input.dispatchEvent(new Event('input', {
    bubbles: true
  }));
  input.dispatchEvent(new Event('change', {
    bubbles: true
  }));
  input.focus();
  input.setSelectionRange(start + text.length, start + text.length);
}

function scriptText(sup) {
  const input = lastInput && document.body.contains(lastInput) ? lastInput : $('token-text'),
    start = input.selectionStart ?? 0,
    end = input.selectionEnd ?? start,
    selected = input.value.slice(start, end) || (sup ? '2' : 'i');
  insertText('\\text' + (sup ? 'super' : 'sub') + 'script{' + selected + '}');
}

function download(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], {
      type
    })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function copy() {
  const text = generateGlossLatex(state);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const input = document.createElement('textarea');
    input.value = text;
    document.body.append(input);
    input.select();
    document.execCommand('copy');
    input.remove();
  }
  toast('LaTeX copied');
}
async function exportSvg() {
  const target = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  target.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  target.style.cssText = 'position:absolute;opacity:0;pointer-events:none';
  target.innerHTML = '<defs/><g id="layer-annotations"/><g id="layer-content"/><g id="layer-connectors"/><g id="layer-callouts"/><g id="layer-overlay"/>';
  document.body.append(target);
  try {
    const layout = renderExampleSvg(target, toViewState(state), {
        showNodeBadges: false
      }),
      b = layout.bounds;
    target.removeAttribute('style');
    target.setAttribute('viewBox', `${b.minX} ${b.minY} ${b.width} ${b.height}`);
    target.setAttribute('width', b.width);
    target.setAttribute('height', b.height);
    const css = await (await fetch('styles.css')).text();
    const faces = css.match(/@font-face\s*\{[^}]*\}/g) || [];
    const embedded = await Promise.all(faces.map(async face => {
      const match = face.match(/url\("([^"\)]+)"\)/);
      if (!match) return face;
      const response = await fetch(match[1]);
      if (!response.ok) throw Error('Font could not be embedded.');
      const bytes = new Uint8Array(await response.arrayBuffer()),
        binary = Array.from(bytes, b => String.fromCharCode(b)).join('');
      return face.replace(match[0], `url(data:${match[1].endsWith('woff2')?'font/woff2':'font/otf'};base64,${btoa(binary)})`);
    }));
    const style = document.createElementNS(target.namespaceURI, 'style');
    style.textContent = embedded.join('\n') + 'svg{--font-tree:"SyntaxArrow Libertine",serif;font-family:"SyntaxArrow Libertine",serif}.svg-text-line{font-family:var(--font-tree);font-size:15.5px;font-synthesis:none;text-anchor:start;dominant-baseline:alphabetic}.svg-token-group .svg-text-line>text{dominant-baseline:alphabetic;text-anchor:start}.svg-token-bg,.svg-connector-hit,.svg-connector-sel{display:none}';
    target.prepend(style);
    download(new XMLSerializer().serializeToString(target), 'syntaxgloss.svg', 'image/svg+xml');
    toast('SVG exported with embedded fonts');
  } catch (error) {
    toast(error.message);
  } finally {
    target.remove();
  }
}

function populateColorSelect(sel) {
  sel.innerHTML = '';
  for (const c of LATEX_COLORS) {
    const opt = document.createElement('option');
    opt.value = c.value;
    opt.textContent = c.label;
    sel.appendChild(opt);
  }
  const cust = document.createElement('option');
  cust.value = '__custom__';
  cust.textContent = 'Custom…';
  sel.appendChild(cust);
}

function syncColorControl(selectEl, customEl, value, onChange) {
  const isNamed = LATEX_COLORS.some((c) => c.value === (value || ''));
  if (isNamed) {
    selectEl.value = value || '';
    const found = LATEX_COLORS.find((c) => c.value === (value || ''));
    if (found) customEl.value = found.css;
  } else if (value) {
    selectEl.value = '__custom__';
    if (value.startsWith('#')) customEl.value = value;
  } else {
    selectEl.value = '';
  }
  selectEl.onchange = () => {
    if (selectEl.value === '__custom__') onChange(customEl.value);
    else onChange(selectEl.value);
  };
  customEl.oninput = () => {
    selectEl.value = '__custom__';
    onChange(customEl.value);
  };
}


function renderConnectorsInspector() {
  document.getElementById('conn-count-badge').textContent = String(state.connectors.length);
  const list = document.getElementById('connectors-list');
  list.innerHTML = '';

  const entries = collectTokens(state);
  const entryMap = new Map(entries.map((e) => [e.token.id, e]));

  if (!state.connectors.length) {
    list.innerHTML = '<div class="hint-text">No arrows yet. Click <strong>+ Draw</strong> (or press <strong>C</strong>) then click two tokens.</div>';
  }

  state.connectors.forEach((c) => {
    const row = document.createElement('div');
    row.className = `item-row ${ui.selectedConnectorId === c.id ? 'active' : ''}`;
    const fe = entryMap.get(c.fromId);
    const te = entryMap.get(c.toId);
    const shapeTag = c.routing === 'curved' ? '◠' : '└┘';
    row.textContent = `${shapeTag} ${endpointLabel(state,c.fromId)} → ${endpointLabel(state,c.toId)}${c.label ? ' · '+c.label : ''}`;
    row.onclick = () => {
      ui.selectedConnectorId = c.id;
      renderAll();
    };
    list.appendChild(row);
  });

  const editor = document.getElementById('conn-editor');
  if (!ui.selectedConnectorId && state.connectors.length > 0) {
    ui.selectedConnectorId = state.connectors[0].id;
  }
  const conn = state.connectors.find((c) => c.id === ui.selectedConnectorId);
  if (!conn) {
    editor.classList.add('hidden');
    return;
  }
  editor.classList.remove('hidden');

  const fromSel = document.getElementById('conn-from-select');
  const toSel = document.getElementById('conn-to-select');
  [fromSel, toSel].forEach((sel) => {
    sel.innerHTML = '';
    for (const e of entries) {
      const o = document.createElement('option');
      o.value = e.token.id;
      o.textContent = endpointLabel(state, e.token.id);
      sel.appendChild(o);
    }
  });
  fromSel.value = conn.fromId;
  toSel.value = conn.toId;
  fromSel.onchange = () => {
    conn.fromId = fromSel.value;
    commitState();
  };
  toSel.onchange = () => {
    conn.toId = toSel.value;
    commitState();
  };

  document.getElementById('conn-swap-btn').onclick = () => {
    [conn.fromId, conn.toId] = [conn.toId, conn.fromId];
    [conn.fromAnchor, conn.toAnchor] = [conn.toAnchor, conn.fromAnchor];
    [conn.fromXShift, conn.toXShift] = [conn.toXShift, conn.fromXShift];
    [conn.fromYShift, conn.toYShift] = [conn.toYShift, conn.fromYShift];
    commitState();
  };
  document.getElementById('conn-delete-btn').onclick = () => {
    state.connectors = state.connectors.filter((x) => x.id !== conn.id);
    ui.selectedConnectorId = state.connectors[0]?.id || null;
    commitState();
  };

  document.querySelectorAll('#conn-style-pills .pill-btn').forEach((btn) => {
    btn.onclick = () => {
      const p = btn.dataset.cpreset;
      if (p === 'mvt') {
        conn.arrowHead = '->';
        conn.linePattern = 'solid';
        conn.thickness = 'semithick';
      } else if (p === 'mvt-dashed') {
        conn.arrowHead = '->';
        conn.linePattern = 'dashed';
        conn.thickness = 'semithick';
      } else if (p === 'binding') {
        conn.arrowHead = 'o-o';
        conn.linePattern = 'solid';
        conn.thickness = 'semithick';
      } else if (p === 'agree') {
        conn.arrowHead = 'o-o';
        conn.linePattern = 'dotted';
        conn.thickness = 'very thick';
      } else if (p === 'dot-arrow') {
        conn.arrowHead = 'o->';
        conn.linePattern = 'solid';
        conn.thickness = 'semithick';
      } else if (p === 'dotted') {
        conn.arrowHead = '->';
        conn.linePattern = 'dotted';
        conn.thickness = 'thick';
      }
      commitState();
    };
  });

  const activeRouting = conn.routing === 'curved' ? 'curved' : 'right-angle';
  document.querySelectorAll('#conn-routing-seg .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.routing === activeRouting);
    btn.onclick = () => {
      conn.routing = btn.dataset.routing;
      commitState();
    };
  });

  document.getElementById('conn-right-angle-opts').classList.toggle('hidden', activeRouting !== 'right-angle');
  document.getElementById('conn-curved-opts').classList.toggle('hidden', activeRouting !== 'curved');

  const curRaMode = conn.raMode === 'u-above' || conn.direction === 'above' ? 'u-above' : 'u-below';
  document.querySelectorAll('#conn-ra-modes .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.ramode === curRaMode);
    btn.onclick = () => {
      const m = btn.dataset.ramode;
      conn.raMode = m;
      if (m === 'u-below') {
        conn.direction = 'below';
        conn.fromAnchor = 'south';
        conn.toAnchor = 'south';
        if (!conn.label) conn.labelPos = 'above';
      } else {
        conn.direction = 'above';
        conn.fromAnchor = 'north';
        conn.toAnchor = 'north';
        if (!conn.label) conn.labelPos = 'below';
      }
      commitState();
    };
  });

  const useAhChk = document.getElementById('conn-use-ah-chk');
  const customDropRow = document.getElementById('conn-custom-drop-row');
  useAhChk.checked = Boolean(conn.useArrowHeight);
  customDropRow.classList.toggle('hidden', Boolean(conn.useArrowHeight));
  useAhChk.onchange = () => {
    conn.useArrowHeight = useAhChk.checked;
    if (conn.useArrowHeight) {
      conn.dropDepth = 2.5;
      conn.dropUnit = 'ex';
    }
    commitState();
  };

  const dropRange = document.getElementById('conn-drop-range');
  const dropNum = document.getElementById('conn-drop-num');
  const dropVal = document.getElementById('conn-drop-val');
  const dropUnit = document.getElementById('conn-drop-unit');
  const dropUnitLbl = document.getElementById('conn-drop-unit-lbl');
  const curDrop = conn.dropDepth ?? 2.5;
  dropRange.value = Math.max(0.5, Math.min(12, curDrop));
  dropNum.value = curDrop;
  dropVal.textContent = String(curDrop);
  dropUnit.value = conn.dropUnit || 'ex';
  dropUnitLbl.textContent = conn.dropUnit || 'ex';

  const applyDrop = (val, fromRange) => {
    const n = parseFloat(val);
    if (Number.isNaN(n)) return;
    conn.useArrowHeight = false;
    conn.dropDepth = n;
    dropRange.value = Math.max(0.5, Math.min(12, n));
    if (fromRange) dropNum.value = n;
    dropVal.textContent = String(n);
    renderCanvasAndCode();
  };
  dropRange.oninput = () => applyDrop(dropRange.value, true);
  dropRange.onchange = () => commitState();
  dropNum.oninput = () => applyDrop(dropNum.value, false);
  dropNum.onchange = () => commitState();
  dropUnit.onchange = () => {
    conn.useArrowHeight = false;
    conn.dropUnit = dropUnit.value;
    commitState();
  };

  const roundChk = document.getElementById('conn-rounded-chk');
  roundChk.checked = conn.roundedCorners !== false;
  roundChk.onchange = () => {
    conn.roundedCorners = roundChk.checked;
    commitState();
  };

  document.querySelectorAll('#conn-curve-presets .pill-btn').forEach((btn) => {
    btn.onclick = () => {
      const a = btn.dataset.carc;
      if (a === 'below') {
        conn.direction = 'below';
        conn.fromAnchor = 'south';
        conn.toAnchor = 'south';
        conn.outAngle = -100;
        conn.inAngle = -80;
        conn.looseness = 1.0;
      } else if (a === 'above') {
        conn.direction = 'above';
        conn.fromAnchor = 'north';
        conn.toAnchor = 'north';
        conn.outAngle = 100;
        conn.inAngle = 80;
        conn.looseness = 1.0;
      } else if (a === 'scurve') {
        conn.direction = 'below';
        conn.fromAnchor = 'east';
        conn.toAnchor = 'west';
        conn.outAngle = 0;
        conn.inAngle = 180;
        conn.looseness = 1.0;
      } else if (a === 'left') {
        conn.direction = 'below';
        conn.fromAnchor = 'west';
        conn.toAnchor = 'west';
        conn.outAngle = 180;
        conn.inAngle = 180;
        conn.looseness = 1.2;
      } else if (a === 'right') {
        conn.direction = 'below';
        conn.fromAnchor = 'east';
        conn.toAnchor = 'east';
        conn.outAngle = 0;
        conn.inAngle = 0;
        conn.looseness = 1.2;
      }
      commitState();
    };
  });

  const outR = document.getElementById('conn-out-range');
  const inR = document.getElementById('conn-in-range');
  const looseR = document.getElementById('conn-loose-range');
  outR.value = conn.outAngle ?? -90;
  inR.value = conn.inAngle ?? -90;
  looseR.value = conn.looseness ?? 1.0;
  document.getElementById('conn-out-val').textContent = String(outR.value);
  document.getElementById('conn-in-val').textContent = String(inR.value);
  document.getElementById('conn-loose-val').textContent = String(looseR.value);
  outR.oninput = () => {
    conn.outAngle = parseFloat(outR.value);
    document.getElementById('conn-out-val').textContent = outR.value;
    renderCanvasAndCode();
  };
  outR.onchange = () => commitState();
  inR.oninput = () => {
    conn.inAngle = parseFloat(inR.value);
    document.getElementById('conn-in-val').textContent = inR.value;
    renderCanvasAndCode();
  };
  inR.onchange = () => commitState();
  looseR.oninput = () => {
    conn.looseness = parseFloat(looseR.value);
    document.getElementById('conn-loose-val').textContent = looseR.value;
    renderCanvasAndCode();
  };
  looseR.onchange = () => commitState();

  const ahSel = document.getElementById('conn-arrowhead');
  const patSel = document.getElementById('conn-pattern');
  const thSel = document.getElementById('conn-thickness');
  const faSel = document.getElementById('conn-from-anchor');
  const taSel = document.getElementById('conn-to-anchor');
  ahSel.value = conn.arrowHead || '->';
  patSel.value = conn.linePattern || 'solid';
  thSel.value = conn.thickness || 'semithick';
  faSel.value = conn.fromAnchor || 'south';
  taSel.value = conn.toAnchor || 'south';
  ahSel.onchange = () => {
    conn.arrowHead = ahSel.value;
    commitState();
  };
  patSel.onchange = () => {
    conn.linePattern = patSel.value;
    commitState();
  };
  thSel.onchange = () => {
    conn.thickness = thSel.value;
    commitState();
  };
  faSel.onchange = () => {
    conn.fromAnchor = faSel.value;
    commitState();
  };
  taSel.onchange = () => {
    conn.toAnchor = taSel.value;
    commitState();
  };

  syncColorControl(
    document.getElementById('conn-color-select'),
    document.getElementById('conn-color-custom'),
    conn.color,
    (val) => {
      conn.color = val;
      commitState();
    }
  );

  // Left/right (X) and up/down (Y) fine-tune shifts
  const fxs = document.getElementById('conn-from-xshift');
  const txs = document.getElementById('conn-to-xshift');
  const fys = document.getElementById('conn-from-yshift');
  const tys = document.getElementById('conn-to-yshift');
  fxs.value = conn.fromXShift ?? 0;
  txs.value = conn.toXShift ?? 0;
  fys.value = conn.fromYShift ?? 0;
  tys.value = conn.toYShift ?? 0;

  fxs.oninput = () => {
    conn.fromXShift = parseFloat(fxs.value) || 0;
    renderCanvasAndCode();
  };
  fxs.onchange = () => commitState();
  txs.oninput = () => {
    conn.toXShift = parseFloat(txs.value) || 0;
    renderCanvasAndCode();
  };
  txs.onchange = () => commitState();
  fys.oninput = () => {
    conn.fromYShift = parseFloat(fys.value) || 0;
    renderCanvasAndCode();
  };
  fys.onchange = () => commitState();
  tys.oninput = () => {
    conn.toYShift = parseFloat(tys.value) || 0;
    renderCanvasAndCode();
  };
  tys.onchange = () => commitState();

  const lblInp = document.getElementById('conn-label-input');
  const lblPos = document.getElementById('conn-label-pos');
  const lblIt = document.getElementById('conn-label-italic');
  const blockedChk = document.getElementById('conn-blocked-chk');
  lblInp.value = conn.label || '';
  lblPos.value = conn.labelPos || 'above';
  lblIt.checked = conn.labelItalic !== false;
  blockedChk.checked = Boolean(conn.blocked);
  lblInp.oninput = () => {
    conn.label = lblInp.value;
    renderCanvasAndCode();
  };
  lblInp.onchange = () => commitState();
  lblPos.onchange = () => {
    conn.labelPos = lblPos.value;
    commitState();
  };
  lblIt.onchange = () => {
    conn.labelItalic = lblIt.checked;
    commitState();
  };
  blockedChk.onchange = () => {
    conn.blocked = blockedChk.checked;
    commitState();
  };
}

function wire() {
  const floatBar = $('token-float-bar');
  // Keep input carets intact and keep canvas pan/selection handlers out of toolbar actions.
  floatBar.addEventListener('mousedown', event => { event.preventDefault(); event.stopPropagation(); });
  floatBar.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.q;
    if (!action) return;
    if (action === 'deselect') { selectToken(null); return; }
    const token = findCell(state, ui.selectedTokenId)?.token;
    if (!token) return;
    if (action === 'add-right') addColumn(1);
    else if (action === 'arrow') startArrow(token.id);
    else if (action === 'wrap-lb') openBracketModal();
    else if (action === 'duplicate') $('duplicate-column').click();
    else if (action === 'delete') $('delete-column').click();
    else if (action === 'strike' || action === 'gray') {
      const key = action === 'strike' ? 'strike' : 'unpronounced';
      const value = !token[key];
      ui.selectedTokenIds.forEach(id => { const cell = findCell(state, id); if (cell) cell.token[key] = value; });
      commitState();
    }
  });
  document.querySelectorAll('.tab-btn').forEach(b => b.onclick = () => switchTab(b.dataset.tab));
  $('mode-select-btn').onclick = () => setMode('select');
  $('mode-connect-btn').onclick = () => setMode('connect');
  $('conn-draw-mode-btn').onclick = () => {
    setMode('connect');
    switchTab('connectors');
  };
  $('connect-cancel-btn').onclick = () => setMode('select');
  $('conn-add-manual-btn').onclick = () => {
    const entries = collectTokens(state);
    if (entries.length < 2) return;
    const from = findCell(state, ui.selectedTokenId) && entries.find(e => e.token.id === ui.selectedTokenId)?.token.id || entries[0].token.id,
      to = entries.find(e => e.token.id !== from).token.id;
    const conn = makeConnector(from, to);
    state.connectors.push(conn);
    ui.selectedConnectorId = conn.id;
    commitState();
  };
  $('conn-auto-stack').onclick = () => {
    const placed = [];
    for (const c of state.connectors) {
      if (c.routing === 'curved') continue;
      const a = findCell(state, c.fromId),
        b = findCell(state, c.toId);
      if (!a || !b) continue;
      let track = 0;
      const start = Math.min(a.index, b.index),
        end = Math.max(a.index, b.index),
        above = c.raMode === 'u-above' || c.direction === 'above';
      while (placed.some(p => p.row === a.row && p.above === above && p.track === track && !(end < p.start || start > p.end))) track++;
      c.useArrowHeight = track === 0;
      c.dropDepth = 2.5 + track * 1.75;
      c.dropUnit = 'ex';
      placed.push({
        row: a.row,
        above,
        track,
        start,
        end
      });
    }
    commitState();
  };
  $('add-before').onclick = () => addColumn(-1);
  $('add-after').onclick = () => addColumn(1);
  $('duplicate-column').onclick = () => {
    const range = selectedRange(state, ui.selectedTokenIds);
    if (!range) return;
    const copies = state.columns.slice(range.start, range.end + 1).map(duplicateColumn);
    state.columns.splice(range.end + 1, 0, ...copies);
    ui.selectedTokenId = copies[0].word.id;
    ui.selectedTokenIds = copies.map(c => c.word.id);
    commitState();
  };
  $('delete-column').onclick = () => {
    deleteColumns(state, ui.selectedTokenIds);
    ui.selectedTokenId = null;
    ui.selectedTokenIds = [];
    commitState();
  };
  for (const [id, delta] of [
      ['move-left', -1],
      ['move-right', 1]
    ]) $(id).onclick = () => {
    const range = selectedRange(state, ui.selectedTokenIds);
    if (!range || range.start + delta < 0 || range.end + delta >= state.columns.length) return;
    const neighborIndex = delta < 0 ? range.start - 1 : range.end + 1;
    if (isBracket(state.columns[neighborIndex].word.text)) { toast('Select the whole phrase to move across a bracket'); return; }
    const columns = state.columns.splice(range.start, range.end - range.start + 1);
    state.columns.splice(range.start + delta, 0, ...columns);
    commitState();
  };
  $('wrap-brackets').onclick = $('group-selection').onclick = openBracketModal;
  const closeBracket = () => { $('bracket-modal').classList.add('hidden'); svg.focus(); };
  $('bracket-close').onclick = $('bracket-cancel').onclick = closeBracket;
  $('bracket-form').onsubmit = e => {
    e.preventDefault();
    const open = wrapColumns(state, ui.selectedTokenIds, $('bracket-label').value);
    if (!open) return;
    closeBracket();
    selectToken(open.word.id);
    commitState();
    switchTab('token');
  };
  for (const label of ['DP', 'NP', 'VP', 'vP', 'TP', 'CP', 'PP', 'AP']) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pill-btn'; b.textContent = label;
    b.onclick = () => { $('bracket-label').value = label; $('bracket-label').focus(); };
    $('phrase-presets').append(b);
  }
  $('bulk-apply').onclick = () => {
    try {
      applyBulk(state, $('bulk-words').value, $('bulk-glosses').value);
      $('bulk-error').classList.add('hidden');
      ui.selectedTokenId = state.columns[0].word.id;
      ui.selectedTokenIds = [ui.selectedTokenId];
      commitState();
      fit();
    } catch (e) {
      $('bulk-error').textContent = e.message;
      $('bulk-error').classList.remove('hidden');
    }
  };
  document.querySelector('details.bulk-box').addEventListener('toggle', e => {
    if (!e.target.open) return;
    const unit = s => /\s/.test(s) ? '{' + s + '}' : s;
    $('bulk-words').value = state.columns.map(c => unit(c.word.text)).join(' ');
    $('bulk-glosses').value = state.columns.filter(c => !isBracket(c.word.text)).map(c => c.skipGloss || !c.gloss.text ? '_' : unit(c.gloss.text)).join(' ');
  });
  for (const [id, key, numeric] of [
      ['translation-input', 'translation', false],
      ['preamble-input', 'preamble', false],
      ['column-gap', 'columnGap', true],
      ['word-gloss-gap', 'wordGlossGap', true],
      ['translation-gap', 'translationGap', true]
    ]) {
    $(id).oninput = () => {
      state[key] = numeric ? Math.max(0, Number($(id).value) || 0) : $(id).value;
      renderCanvasAndCode();
    };
    $(id).onchange = () => record();
  }
  $('undo-btn').onclick = () => {
    const previous = history.undo();
    if (previous) {
      state = normalizeState(previous);
      ui.selectedTokenId = null;
      ui.selectedTokenIds = [];
      ui.selectedConnectorId = state.connectors[0]?.id || null;
      renderAll();
    }
  };
  $('redo-btn').onclick = () => {
    const next = history.redo();
    if (next) {
      state = normalizeState(next);
      ui.selectedTokenId = null;
      ui.selectedTokenIds = [];
      ui.selectedConnectorId = state.connectors[0]?.id || null;
      renderAll();
    }
  };
  $('example-select').onchange = () => {
    if ($('example-select').value === 'demo') state = demoState();
    else {
      state = makeGlossState();
      state.columns = [makeColumn('word', 'gloss')];
    }
    ui.selectedTokenId = state.columns[0].word.id;
    ui.selectedTokenIds = [ui.selectedTokenId];
    ui.selectedConnectorId = null;
    commitState();
    fit();
    $('example-select').value = '';
  };
  $('zoom-in-btn').onclick = () => {
    ui.zoom = Math.min(4, ui.zoom * 1.15);
    applyTransform();
  };
  $('zoom-out-btn').onclick = () => {
    ui.zoom = Math.max(.15, ui.zoom / 1.15);
    applyTransform();
  };
  $('zoom-fit-btn').onclick = fit;
  $('toggle-badges-btn').onclick = () => {
    ui.showNodeBadges = !ui.showNodeBadges;
    $('toggle-badges-btn').classList.toggle('active', ui.showNodeBadges);
    renderCanvasAndCode();
  };
  let pan = null;
  svg.addEventListener('mousedown', event => {
    const group = event.target.closest('[data-token-id]'),
      arrow = event.target.closest('[data-connector-id]');
    if (group) {
      event.stopPropagation();
      const id = group.dataset.tokenId;
      if (ui.mode === 'connect') {
        if (!ui.connectSourceId) {
          ui.connectSourceId = id;
          $('connect-banner-text').textContent = 'Now click the destination on either row…';
          renderCanvasAndCode();
        } else {
          if (ui.connectSourceId === id) { toast('Choose a different destination cell'); return; }
          const from = findCell(state, ui.connectSourceId),
            to = findCell(state, id);
          const above = from.row === to.row ? from.row === 0 : from.row > to.row;
          const conn = makeConnector(from.token.id, id, {
            direction: above ? 'above' : 'below',
            raMode: above ? 'u-above' : 'u-below',
            fromAnchor: above ? 'north' : 'south',
            toAnchor: above ? 'north' : 'south'
          });
          state.connectors.push(conn);
          ui.selectedConnectorId = conn.id;
          setMode('select');
          switchTab('connectors');
          commitState();
        }
      } else {
        selectToken(id, event);
        switchTab('token');
        document.querySelector(`[data-column="${findCell(state,id)?.column.id}"]`)?.scrollIntoView({
          block: 'nearest'
        });
      }
      return;
    }
    if (arrow) {
      selectToken(null);
      ui.selectedConnectorId = arrow.dataset.connectorId;
      switchTab('connectors');
      renderAll();
      return;
    }
    if (event.button !== 0 && event.button !== 1) return;
    if (!event.shiftKey && !event.ctrlKey && !event.metaKey) selectToken(null);
    pan = {
      x: event.clientX,
      y: event.clientY,
      px: ui.panX,
      py: ui.panY
    };
  });
  svg.addEventListener('dblclick', event => {
    const group = event.target.closest('[data-token-id]');
    if (!group) return;
    selectToken(group.dataset.tokenId);
    switchTab('token');
    $('token-text').focus();
    $('token-text').select();
  });
  window.addEventListener('mousemove', e => {
    if (pan) {
      ui.panX = pan.px + e.clientX - pan.x;
      ui.panY = pan.py + e.clientY - pan.y;
      applyTransform();
    } else if (ui.mode === 'connect' && ui.connectSourceId) {
      const r = svg.getBoundingClientRect();
      ui.mouseWorldPt = {
        x: (e.clientX - r.left - ui.panX) / ui.zoom,
        y: (e.clientY - r.top - ui.panY) / ui.zoom
      };
      renderCanvasAndCode();
    }
  });
  window.addEventListener('mouseup', () => {
    pan = null;
  });
  wrap.addEventListener('wheel', e => {
    e.preventDefault();
    const r = wrap.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top,
      old = ui.zoom;
    ui.zoom = Math.max(.15, Math.min(4, old * (e.deltaY < 0 ? 1.08 : .925)));
    ui.panX = x - (x - ui.panX) * ui.zoom / old;
    ui.panY = y - (y - ui.panY) * ui.zoom / old;
    applyTransform();
  }, {
    passive: false
  });
  $('insert-sup').onmousedown = $('insert-sub').onmousedown = e => e.preventDefault();
  $('insert-sup').onclick = () => scriptText(true);
  $('insert-sub').onclick = () => scriptText(false);
  const symbols = [
    ['φ', '$\\phi$'],
    ['Φ', '$\\Phi$'],
    ['α', '$\\alpha$'],
    ['Γ', '$\\Gamma$'],
    ['∅', '$\\emptyset$'],
    ['t₁', '\\tr{1}'],
    ['ᵢ', '\\ind{i}'],
    ['X̄', '\\xbar{X}'],
    ['X⁰', '\\head{X}'],
    ['…', '$\\ldots$'],
    ['____', '\\gap'],
    ['1SG', '\\textsc{1sg}'],
    ['PST', '\\textsc{pst}'],
    ['✓', '\\ja'],
    ['×', '\\nej']
  ];
  for (const [label, text] of symbols) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = label;
    b.title = text;
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => {
      if ($('symbol-mode').value === 'insert' || ['token-text', 'paired-text'].includes(document.activeElement?.id) || document.activeElement?.dataset?.cell) {
        if (!ui.selectedTokenId) { toast('Select a cell first'); return; }
        insertText(text);
      } else {
        const c = makeColumn(text, '');
        state.columns.splice(state.columns.length ? columnIndex() + 1 : 0, 0, c);
        selectToken(c.word.id);
        commitState();
        switchTab('token');
      }
    };
    $('symbol-chips').append(b);
  }
  $('copy-btn').onclick = $('copy-code-btn').onclick = copy;
  $('export-svg-btn').onclick = exportSvg;
  $('download-tex').onclick = () => download(generateGlossLatex(state), 'syntaxgloss.tex', 'application/x-tex');
  $('save-json').onclick = () => download(JSON.stringify(state, null, 2), 'syntaxgloss-example.json', 'application/json');
  $('load-json').onchange = async () => {
    const file = $('load-json').files[0];
    if (!file) return;
    try {
      state = normalizeState(JSON.parse(await file.text()));
      ui.selectedTokenId = null;
      ui.selectedTokenIds = [];
      commitState();
      fit();
      toast('Example opened');
    } catch (e) {
      toast('Could not open example: ' + e.message);
    }
    $('load-json').value = '';
  };
  let pendingImport = null;
  const preview = () => {
    try {
      pendingImport = parseGlossLatex($('import-textarea').value);
      $('import-error').classList.add('hidden');
      $('import-preview').textContent = generateGlossLatex(pendingImport);
      $('import-confirm').disabled = false;
    } catch (e) {
      pendingImport = null;
      $('import-error').textContent = e.message;
      $('import-error').classList.remove('hidden');
      $('import-preview').textContent = '';
      $('import-confirm').disabled = true;
    }
  };
  $('import-btn').onclick = () => {
    $('import-modal').classList.remove('hidden');
    $('import-textarea').focus();
    preview();
  };
  $('import-textarea').oninput = preview;
  for (const id of ['import-close', 'import-cancel']) $(id).onclick = () => $('import-modal').classList.add('hidden');
  $('import-confirm').onclick = () => {
    if (!pendingImport) return;
    state = pendingImport;
    ui.selectedTokenId = state.columns[0]?.word.id || null;
    ui.selectedTokenIds = ui.selectedTokenId ? [ui.selectedTokenId] : [];
    ui.selectedConnectorId = null;
    $('import-modal').classList.add('hidden');
    commitState();
    fit();
    toast('Gloss imported');
  };
  $('help-btn').onclick = () => $('help-modal').classList.remove('hidden');
  $('help-close').onclick = () => $('help-modal').classList.add('hidden');
  $('open-syntax-arrow').onclick = () => location.assign('https://comradepotato1.github.io/syntax-arrow/');
  $('open-syntax-forest').onclick = () => location.assign('https://comradepotato1.github.io/syntax-forest/');
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      $('import-modal').classList.add('hidden');
      $('help-modal').classList.add('hidden');
      $('bracket-modal').classList.add('hidden');
      selectToken(null);
      setMode('select');
      return;
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      $(e.shiftKey ? 'redo-btn' : 'undo-btn').click();
    } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); $('delete-column').click();
    } else if (e.key === 'Enter') { e.preventDefault(); addColumn(1);
    } else if (e.key.toLowerCase() === 'v' && !e.ctrlKey && !e.metaKey) setMode('select');
    else if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey) setMode('connect');
  });
  window.addEventListener('resize', () => {
    applyTransform();
  });
}
async function init() {
  await Promise.allSettled([document.fonts.load('15.5px "SyntaxArrow Libertine"'), document.fonts.load('italic 15.5px "SyntaxArrow Libertine"'), document.fonts.load('700 15.5px "SyntaxArrow Libertine"'), document.fonts.load('italic 700 15.5px "SyntaxArrow Libertine"'), ...[6, 8, 10].map(size => document.fonts.load(`15.5px "SyntaxArrow MnSymbol ${size}"`))]);
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) state = normalizeState(JSON.parse(saved));
  } catch {}
  for (const id of ['token-color', 'conn-color-select']) populateColorSelect($(id));
  wire();
  history.push(state);
  renderAll();
  fit();
}
init();
