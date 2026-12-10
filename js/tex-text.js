// Common text accents remain editable as LaTeX, but preview as real Unicode glyphs.
export function normalizeTextAccents(text) {
  const accents = {
    "'": '\u0301',
    '"': '\u0308',
    '`': '\u0300',
    '^': '\u0302',
    '~': '\u0303',
    '=': '\u0304',
    '.': '\u0307',
    u: '\u0306',
    v: '\u030c',
    H: '\u030b',
    c: '\u0327',
    k: '\u0328',
    r: '\u030a'
  };
  let out = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '\\' || !accents[text[i + 1]]) {
      out += text[i];
      continue;
    }
    const command = text[i + 1];
    let at = i + 2;
    if (/[A-Za-z]/.test(command) && text[at] !== '{' && !/\s/.test(text[at] || '')) {
      out += text[i];
      continue;
    }
    while (/\s/.test(text[at] || '') && at < text.length) at++;
    const grouped = text[at] === '{',
      letter = grouped ? text[at + 1] : text[at];
    if (!letter || !/[A-Za-z]/.test(letter) || (grouped && text[at + 2] !== '}')) {
      out += text[i];
      continue;
    }
    out += (letter + accents[command]).normalize('NFC');
    i = at + (grouped ? 2 : 0);
  }
  return out;
}
