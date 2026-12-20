const SVG_NS = 'http://www.w3.org/2000/svg';

export const FACE_NAMES = {
  1: 'Wild ★',
  2: 'Twos',
  3: 'Threes',
  4: 'Fours',
  5: 'Fives',
  6: 'Sixes',
};

const PIPS = {
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

function svgEl(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v != null && v !== false) el.setAttribute(k, String(v));
  }
  for (const kid of kids) {
    if (kid) el.append(kid);
  }
  return el;
}

/**
 * Render a crisp bone-ivory die SVG. Face 1 renders a bold gold-amber ★ Wild star.
 * @param {number} face 1..6
 * @param {{ highlight?: boolean, muted?: boolean, cls?: string, label?: string }} opts
 */
export function renderDieSvg(face, opts = {}) {
  const isWild = face === 1;
  const { highlight = false, muted = false, cls = '' } = opts;
  const bg = highlight ? '#fde68a' : muted ? '#b8a992' : '#f7eed7';
  const stroke = highlight ? '#f59e0b' : isWild ? '#d97706' : muted ? '#6e5c48' : '#b89b72';
  const innerStroke = highlight ? '#f59e0b' : '#dfd0b4';
  const pipFill = muted ? '#3b2d20' : '#1c140d';

  const svg = svgEl('svg', {
    viewBox: '0 0 100 100',
    class: ['ld-die-svg', isWild && 'is-wild', highlight && 'is-match', muted && 'is-muted', cls].filter(Boolean).join(' '),
    role: 'img',
    'aria-label': isWild ? '1 (Wild Star)' : `Die ${face}`,
  },
    svgEl('rect', { x: 4, y: 4, width: 92, height: 92, rx: 18, ry: 18, fill: bg, stroke, 'stroke-width': highlight ? 6 : 4 }),
    svgEl('rect', { x: 11, y: 11, width: 78, height: 78, rx: 13, ry: 13, fill: 'none', stroke: innerStroke, 'stroke-width': 2 }),
  );

  if (isWild) {
    // 5-pointed star centered at (50, 50)
    svg.append(svgEl('polygon', {
      points: '50,18 59,39 82,41 64,56 70,79 50,66 30,79 36,56 18,41 41,39',
      fill: highlight ? '#b45309' : '#d97706',
      stroke: '#78350f',
      'stroke-width': 3.5,
      'stroke-linejoin': 'round',
    }));
  } else {
    for (const [cx, cy] of PIPS[face] || []) {
      svg.append(svgEl('circle', { cx, cy, r: 8.8, fill: pipFill }));
    }
  }
  return svg;
}

/**
 * Render a stitched leather dice cup SVG for hidden hands on the TV table.
 */
export function renderCupSvg(active = false) {
  return svgEl('svg', {
    viewBox: '0 0 120 110',
    class: `ld-cup-svg${active ? ' is-active' : ''}`,
    'aria-hidden': 'true',
  },
    // Shadow
    svgEl('ellipse', { cx: 60, cy: 98, rx: 44, ry: 8, fill: '#0b0806' }),
    // Leather cup body (inverted cup resting on table)
    svgEl('path', {
      d: 'M22 94 L32 22 C33 16 87 16 88 22 L98 94 C98 100 22 100 22 94 Z',
      fill: active ? '#6b3e21' : '#4a2b17',
      stroke: active ? '#f59e0b' : '#d4a373',
      'stroke-width': 3.5,
    }),
    // Top cap rim
    svgEl('ellipse', {
      cx: 60, cy: 22, rx: 28, ry: 6,
      fill: '#351e10', stroke: '#d4a373', 'stroke-width': 2.5,
    }),
    // Brass rim band near bottom
    svgEl('path', {
      d: 'M24 85 Q60 92 96 85',
      fill: 'none', stroke: active ? '#fbbf24' : '#d4a373', 'stroke-width': 3.5, 'stroke-linecap': 'round',
    }),
    // Stitched leather seam lines
    svgEl('line', {
      x1: 42, y1: 28, x2: 36, y2: 83,
      stroke: '#d4a373', 'stroke-width': 2, 'stroke-dasharray': '5 5', 'stroke-linecap': 'round',
    }),
    svgEl('line', {
      x1: 78, y1: 28, x2: 84, y2: 83,
      stroke: '#d4a373', 'stroke-width': 2, 'stroke-dasharray': '5 5', 'stroke-linecap': 'round',
    }),
  );
}

/** Check if candidate (qty, face) is strictly higher than current bid (or any valid opening bid). */
export function isHigherBid(candidate, currentBid, totalDice) {
  if (!candidate) return false;
  const { qty, face } = candidate;
  if (!Number.isInteger(qty) || !Number.isInteger(face)) return false;
  if (face < 2 || face > 6) return false;
  if (qty < 1 || qty > totalDice) return false;
  if (!currentBid) return true;
  return qty > currentBid.qty || (qty === currentBid.qty && face > currentBid.face);
}

/** Return the minimum valid quantity for a chosen face given the current bid. */
export function minQtyForFace(face, currentBid) {
  if (!currentBid) return 1;
  return face > currentBid.face ? currentBid.qty : currentBid.qty + 1;
}

/** Return the lowest legal next bid, or null if max bid (totalDice x 6) is already reached. */
export function lowestNextBid(currentBid, totalDice) {
  if (!currentBid) return totalDice >= 1 ? { qty: 1, face: 2 } : null;
  if (currentBid.face < 6) return { qty: currentBid.qty, face: currentBid.face + 1 };
  if (currentBid.qty < totalDice) return { qty: currentBid.qty + 1, face: 2 };
  return null;
}

/** Up to 2 crisp quick-raise options for the active player. */
export function quickRaises(currentBid, totalDice) {
  if (!currentBid) {
    const opts = [{ qty: 1, face: 2 }];
    if (totalDice >= 2) opts.push({ qty: 2, face: 5 });
    else opts.push({ qty: 1, face: 3 });
    return opts;
  }
  const opts = [];
  if (currentBid.face < 6) {
    opts.push({ qty: currentBid.qty, face: currentBid.face + 1 });
  }
  if (currentBid.qty < totalDice) {
    opts.push({ qty: currentBid.qty + 1, face: currentBid.face });
  }
  if (opts.length < 2 && currentBid.qty < totalDice && currentBid.face === 6) {
    opts.unshift({ qty: currentBid.qty + 1, face: 2 });
  }
  return opts.slice(0, 2);
}
