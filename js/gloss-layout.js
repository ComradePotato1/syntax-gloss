export const PT_PX = 15.5 / 10.95;
export const NODE_TOP = 0.65 * 10.95 + 4.2;
export const NODE_BOTTOM = 4.2;
export const ARROW_CLEARANCE = 3;
export const NATURAL_STRUT_TOP = 9.8056;
export const NATURAL_STRUT_BOTTOM = 4.2024;
export const fmt = n => String(Number(Number(n).toFixed(4)));

export function translationSpacing(ink, gap, legacyParagraph = false) {
  const above = Math.max(NODE_TOP, ink.above);
  // The exporter disables inherited paragraph/interline glue for glft. Its
  // paragraph height is therefore just the taller of the strut and its text.
  // Retain the previous calibration only when reading older generated code.
  const nativeAbove = legacyParagraph ? 23.0503 + Math.max(0, ink.above - NATURAL_STRUT_TOP) : Math.max(NATURAL_STRUT_TOP, ink.above);
  return {above, skip: gap + above - nativeAbove};
}

function anchorOffset(anchor) {
  return anchor?.includes('north') ? -NODE_TOP : anchor?.includes('south') ? NODE_BOTTOM : (NODE_BOTTOM - NODE_TOP) / 2;
}

function dropPt(c) {
  if(c.useArrowHeight)return 2.5*10.95*.429;
  const n = Number(c.dropDepth ?? 2.5);
  return n * (c.dropUnit === 'em' ? 10.95 : c.dropUnit === 'pt' ? 1 : 10.95 * .429);
}
export function calculateGlossLayout(view, measure, measureExtents = () => ({above: 0, below: 0})) {
  const tokens = new Map(view.lines.flatMap((line, row) => line.tokens.map(t => [t.id, {
    token: t,
    row
  }])));
  let cursor = 0;
  const positions = new Map();
  const columns = view.glossColumns.map((c, index) => {
    const width = Math.max(1, ...[c.wordId, c.glossId].filter(Boolean).map(id => measure(tokens.get(id).token)));
    const next = view.glossColumns[index + 1];
    const gap = index === view.glossColumns.length - 1 ? 0 : (c.bracket || next?.bracket ? 2 : view.columnGap);
    for (const id of [c.wordId, c.glossId].filter(Boolean)) positions.set(id, {
      x: cursor,
      width,
      row: tokens.get(id).row
    });
    const col = {
      ...c,
      x: cursor,
      width,
      gap
    };
    cursor += width + gap;
    return col;
  });
  const extents = [{
    above: NODE_TOP,
    below: NODE_BOTTOM
  }, {
    above: NODE_TOP,
    below: NODE_BOTTOM
  }];
  const textExtents = [{above: 0, below: 0}, {above: 0, below: 0}];
  for (const {token, row} of tokens.values()) {
    const ink = measureExtents(token);
    textExtents[row].above = Math.max(textExtents[row].above, ink.above);
    textExtents[row].below = Math.max(textExtents[row].below, ink.below);
    extents[row].above = Math.max(extents[row].above, ink.above);
    extents[row].below = Math.max(extents[row].below, ink.below);
  }
  const textNodeExtents = extents.map(e => ({...e}));
  for (const c of view.connectors) {
    const a = positions.get(c.fromId),
      b = positions.get(c.toId);
    if (!a || !b) continue;
    const y = anchorOffset(c.fromAnchor) - Number(c.fromYShift || 0),
      target = anchorOffset(c.toAnchor) - Number(c.toYShift || 0);
    const above = c.raMode === 'u-above' || c.direction === 'above';
    let min = y,
      max = y;
    if (c.routing === 'curved') {
      const span = Math.abs((b.x + b.width / 2) - (a.x + a.width / 2)) + Math.abs(Number(c.fromXShift || 0) - Number(c.toXShift || 0)) * 10.95;
      const d = Math.hypot(span, a.row === b.row ? target - y : 30) * Math.max(.3, Number(c.looseness) || 1) * .5;
      const out = c.outAngle ?? (above ? 90 : -90),
        incoming = c.inAngle ?? out;
      min = Math.min(min, y - Math.sin(out * Math.PI / 180) * d, a.row === b.row ? target - Math.sin(incoming * Math.PI / 180) * d : y - d);
      max = Math.max(max, y - Math.sin(out * Math.PI / 180) * d, a.row === b.row ? target - Math.sin(incoming * Math.PI / 180) * d : y + d);
    } else {
      min = Math.min(min, y + (above ? -dropPt(c) : dropPt(c)));
      max = Math.max(max, y + (above ? -dropPt(c) : dropPt(c)));
    }
    if (a.row === b.row) {
      min = Math.min(min, target);
      max = Math.max(max, target);
    }
    // A shifted target on another tier must also reserve room on its own row.
    extents[b.row].above = Math.max(extents[b.row].above, -target + 4);
    extents[b.row].below = Math.max(extents[b.row].below, target + 4);
    // A label above the route needs no extra padding below it (and vice versa).
    // The previous symmetric 12pt margin made ordinary middle arrows too tall.
    const side = c.labelPos || 'above';
    const endpointMargin = c.blocked ? 6 : 4;
    const topMargin = c.label && side !== 'below' ? (c.blocked ? 16 : 12) : endpointMargin;
    const bottomMargin = c.label && side !== 'above' ? (c.blocked ? 16 : 12) : endpointMargin;
    extents[a.row].above = Math.max(extents[a.row].above, -min + topMargin);
    extents[a.row].below = Math.max(extents[a.row].below, max + bottomMargin);
  }
  const gap = Math.max(0, Number(view.translationGap ?? view.rowGap ?? 8) || 0);
  const wordGlossGap = Math.max(0, Number(view.wordGlossGap) || 0);
  const wordDepth = Math.max(NATURAL_STRUT_BOTTOM, textExtents[0].below);
  const glossHeight = Math.max(NATURAL_STRUT_TOP, textExtents[1].above);
  const naturalBaseline = wordDepth + glossHeight;
  const arrowBelowWords = extents[0].below > textNodeExtents[0].below + .0001;
  const arrowAboveGloss = extents[1].above > textNodeExtents[1].above + .0001;
  const hasInterRowArrow = arrowBelowWords || arrowAboveGloss;
  const automaticBaseline = hasInterRowArrow ? Math.max(naturalBaseline,
    (arrowBelowWords ? extents[0].below : wordDepth) + ARROW_CLEARANCE +
    (arrowAboveGloss ? extents[1].above : glossHeight)) : naturalBaseline;
  const wordGlossBaseline = automaticBaseline + wordGlossGap;
  const baselines = [0, wordGlossBaseline];
  // Cancel only the padding of our invisible endpoint boxes. With no arrow in
  // the middle, the visible tiers retain ExPex's natural strut-to-strut spacing.
  const wordGlossSkip = wordGlossBaseline - extents[0].below - extents[1].above;
  const translationInk = measureExtents({text: view.glossTranslation || ''});
  const {above: translationAbove, skip: translationSkip} = translationSpacing(translationInk, gap);
  return {
    columns,
    positions,
    extents,
    baselines,
    naturalBaseline,
    hasInterRowArrow,
    wordGlossSkip,
    gap,
    width: cursor,
    // These paragraph offsets include ExPex’s default struts, calibrated at 11pt.
    translationSkip,
    translationAbove,
    translationBaseline: baselines[1] + extents[1].below + gap + translationAbove,
    preambleBaseline: -extents[0].above - 15.0903
  };
}
