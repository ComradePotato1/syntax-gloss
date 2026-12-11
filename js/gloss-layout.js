export const PT_PX = 15.5 / 10.95;
export const NODE_TOP = 0.65 * 10.95 + 4.2;
export const NODE_BOTTOM = 4.2;
export const ARROW_CLEARANCE = 3;
export const NATURAL_STRUT_TOP = 9.8056;
export const NATURAL_STRUT_BOTTOM = 4.2024;
export const fmt = n => String(Number(Number(n).toFixed(4)));

export function translationSpacing(ink, gap, paragraphMode = 'sized', compact = false) {
  // A half-point allowance covers rounding between TeX metrics and glyph ink.
  // Native ExPex paragraph spacing is adjusted by a single skip value.
  const textHeight = ink.above + (paragraphMode === 'sized' ? .5 : 0);
  const above = compact && paragraphMode === 'sized' ? textHeight : Math.max(NODE_TOP, textHeight);
  const nativeAbove = paragraphMode === 'legacy' ? 23.0503 + Math.max(0, ink.above - NATURAL_STRUT_TOP) : paragraphMode === 'strut' ? Math.max(NATURAL_STRUT_TOP, ink.above) : above;
  return {above, skip: gap + above - nativeAbove};
}

// Extrema of a cubic, rather than the much larger control-point envelope.
export function cubicRange(a, b, c, d) {
  const A = -a + 3*b - 3*c + d, B = 2*(a - 2*b + c), C = b - a;
  const roots = Math.abs(A) < 1e-9 ? (Math.abs(B) < 1e-9 ? [] : [-C/B]) : B*B-4*A*C < 0 ? [] : [(-B+Math.sqrt(B*B-4*A*C))/(2*A),(-B-Math.sqrt(B*B-4*A*C))/(2*A)];
  const values = [a,d,...roots.filter(t=>t>0&&t<1).map(t=>(1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d)];
  return {min:Math.min(...values),max:Math.max(...values)};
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
  const legacy = view.legacyGlossNodes;
  const referenced = new Set(view.connectors.flatMap(c => [c.fromId,c.toId]));
  const ex = 10.95 * .429, prefix = 10.95 * .25 - .5 * ex;
  const cellWidths = new Map([...tokens].map(([id,{token}])=>[id,measure(token)]));
  const hasGlosses = view.lines[1].tokens.length > 0;
  const nativeRows = [0,1].map(row => {
    const sizes = [...tokens.values()].filter(t=>t.row===row).map(({token}) => referenced.has(token.id) ?
      {above: NODE_TOP-.2, below: NODE_BOTTOM-.2} : measureExtents(token));
    return {above:Math.max(hasGlosses ? NATURAL_STRUT_TOP : 0,...sizes.map(s=>s.above)),below:Math.max(hasGlosses ? NATURAL_STRUT_BOTTOM : 0,...sizes.map(s=>s.below))};
  });
  const tokenPadding = id => !legacy && referenced.has(id) ? Math.max(0,1-(cellWidths.get(id)-.5*ex))/2 : 0;
  const occupiedWidth = id => cellWidths.get(id) + (!legacy && referenced.has(id) ? prefix+2*tokenPadding(id) : 0);
  let cursor = 0;
  const positions = new Map();
  const columns = view.glossColumns.map((c, index) => {
    const width = Math.max(1, ...[c.wordId, c.glossId].filter(Boolean).map(id => occupiedWidth(id)));
    const next = view.glossColumns[index + 1];
    const gap = index === view.glossColumns.length - 1 ? 0 : (legacy && (c.bracket || next?.bracket) ? 2 : view.columnGap);
    for (const id of [c.wordId, c.glossId].filter(Boolean)) positions.set(id, {
      x: cursor + (!legacy && referenced.has(id) ? prefix+tokenPadding(id) : 0),
      width,
      tokenWidth: cellWidths.get(id),
      nodeLeft: !legacy && referenced.has(id) ? .5*ex-tokenPadding(id) : 0,
      nodeRight: !legacy && referenced.has(id) ? tokenPadding(id) : 0,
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
    let min = y, max = y, labelY = y;
    if (c.routing === 'curved' && a.row === b.row) {
      const x = (p,anchor,shift) => p.x + (anchor?.includes('west') ? p.nodeLeft : anchor?.includes('east') ? p.tokenWidth+p.nodeRight : (p.nodeLeft+p.tokenWidth+p.nodeRight)/2) + Number(shift||0)*10.95;
      const span = x(b,c.toAnchor,c.toXShift)-x(a,c.fromAnchor,c.fromXShift);
      const distance = Math.hypot(span,target-y) || 40/PT_PX;
      const strength = distance * Number(c.looseness ?? 1) * .3915;
      const control1 = y - Math.sin(Number(c.outAngle ?? -90)*Math.PI/180)*strength;
      const control2 = target - Math.sin(Number(c.inAngle ?? -90)*Math.PI/180)*strength;
      ({min,max}=cubicRange(y,control1,control2,target));
      labelY = .125*y + .375*control1 + .375*control2 + .125*target;
    } else if (c.routing === 'curved') {
      // Cross-tier curves depend on the final row distance; retain a safe bound.
      const span = Math.abs((b.x+b.width/2)-(a.x+a.width/2)) + Math.abs(Number(c.fromXShift||0)-Number(c.toXShift||0))*10.95;
      const d = Math.hypot(span,30)*Math.max(.3,Number(c.looseness)||1)*.5;
      min = y-d; max = y+d;
    } else {
      labelY = y + (above ? -dropPt(c) : dropPt(c));
      min = Math.min(y,labelY,a.row===b.row?target:y);
      max = Math.max(y,labelY,a.row===b.row?target:y);
    }
    const stroke = c.thickness === 'very thick' ? 1.1 : .8;
    let top = min-stroke, bottom = max+stroke;
    if (c.label?.trim()) {
      const side = c.labelPos || 'above', extra = c.blocked ? 4 : 0;
      const topPad = side==='below' ? 1 : side==='above' ? 12+extra : 8+extra;
      const bottomPad = side==='above' ? 1 : side==='below' ? 14+extra : 5+extra;
      top = Math.min(top,(c.routing==='curved'&&a.row!==b.row?min:labelY)-topPad);
      bottom = Math.max(bottom,(c.routing==='curved'&&a.row!==b.row?max:labelY)+bottomPad);
    }
    if (c.blocked) { top=Math.min(top,labelY-5); bottom=Math.max(bottom,labelY+5); }
    const sourceMarker = ['<-','<->','o->','o-o'].includes(c.arrowHead) ? 6 : stroke;
    const targetMarker = ['->','<->','o->','o-o'].includes(c.arrowHead) ? 6 : stroke;
    extents[a.row].above = Math.max(extents[a.row].above,-top,-y+sourceMarker);
    extents[a.row].below = Math.max(extents[a.row].below,bottom,y+sourceMarker);
    extents[b.row].above = Math.max(extents[b.row].above,-target+targetMarker);
    extents[b.row].below = Math.max(extents[b.row].below,target+targetMarker);
  }
  const gap = Math.max(0, Number(view.translationGap ?? view.rowGap ?? 0) || 0);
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
  const wordGlossBaseline = hasGlosses ? automaticBaseline + wordGlossGap : 0;
  const baselines = [0, wordGlossBaseline];
  // Cancel only the padding of our invisible endpoint boxes. With no arrow in
  // the middle, the visible tiers retain ExPex's natural strut-to-strut spacing.
  const wordGlossSkip = hasGlosses ? wordGlossBaseline - nativeRows[0].below - nativeRows[1].above : 0;
  const translationInk = measureExtents({text: view.glossTranslation || ''});
  const lastRow = hasGlosses ? 1 : 0;
  const {above: translationAbove} = translationSpacing(translationInk, gap, 'sized', extents[lastRow].below > textNodeExtents[lastRow].below + .0001);
  return {
    columns,
    positions,
    nativeRows,
    extents,
    baselines,
    naturalBaseline,
    hasInterRowArrow,
    wordGlossSkip,
    gap,
    width: cursor,
    // These paragraph offsets include ExPex’s default struts, calibrated at 11pt.
    translationSkip: extents[lastRow].below + gap + translationAbove - nativeRows[lastRow].below - Math.max(NATURAL_STRUT_TOP,translationInk.above),
    translationAbove,
    translationBaseline: baselines[lastRow] + extents[lastRow].below + gap + translationAbove,
    preambleBaseline: -extents[0].above - 15.0903
  };
}
