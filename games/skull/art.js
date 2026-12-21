const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, ...kids) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v != null && v !== false) node.setAttribute(k, String(v));
  }
  for (const kid of kids) {
    if (kid) node.append(kid);
  }
  return node;
}

export function roseSvg(cls = 'sk-svg-disc') {
  const svg = el('svg', { viewBox: '0 0 100 100', class: cls, 'aria-hidden': 'true' });
  svg.append(
    el('circle', { cx: 50, cy: 50, r: 47, fill: '#f7efe2', stroke: '#c77d3b', 'stroke-width': 3.5 }),
    el('circle', { cx: 50, cy: 50, r: 40, fill: 'none', stroke: '#e6b882', 'stroke-width': 1.8, 'stroke-dasharray': '4 3' }),
    // Courtyard leaves
    el('path', { d: 'M50 50 C34 22, 16 24, 22 44 C26 52, 40 52, 50 50 Z', fill: '#266857' }),
    el('path', { d: 'M50 50 C66 22, 84 24, 78 44 C74 52, 60 52, 50 50 Z', fill: '#266857' }),
    el('path', { d: 'M50 50 C26 62, 22 82, 42 78 C48 75, 50 62, 50 50 Z', fill: '#1e5446' }),
    el('path', { d: 'M50 50 C74 62, 78 82, 58 78 C52 75, 50 62, 50 50 Z', fill: '#1e5446' }),
    // Outer crimson petals
    el('circle', { cx: 50, cy: 32, r: 16, fill: '#b51d2b' }),
    el('circle', { cx: 33, cy: 46, r: 16, fill: '#b51d2b' }),
    el('circle', { cx: 67, cy: 46, r: 16, fill: '#b51d2b' }),
    el('circle', { cx: 40, cy: 64, r: 15, fill: '#9f1824' }),
    el('circle', { cx: 60, cy: 64, r: 15, fill: '#9f1824' }),
    // Mid bright petals
    el('circle', { cx: 50, cy: 40, r: 14, fill: '#e63946' }),
    el('circle', { cx: 41, cy: 52, r: 13, fill: '#e63946' }),
    el('circle', { cx: 59, cy: 52, r: 13, fill: '#e63946' }),
    // Inner swirl petals
    el('circle', { cx: 50, cy: 49, r: 10, fill: '#ff6b78' }),
    el('path', { d: 'M43 49 A7 7 0 1 1 56 52 A5 5 0 1 1 46 47', fill: 'none', stroke: '#f7efe2', 'stroke-width': 2.2, 'stroke-linecap': 'round' }),
    el('circle', { cx: 50, cy: 50, r: 3.5, fill: '#f4a261' }),
  );
  return svg;
}

export function skullSvg(cls = 'sk-svg-disc') {
  const svg = el('svg', { viewBox: '0 0 100 100', class: cls, 'aria-hidden': 'true' });
  svg.append(
    el('circle', { cx: 50, cy: 50, r: 47, fill: '#f7efe2', stroke: '#b51d2b', 'stroke-width': 3.5 }),
    el('circle', { cx: 50, cy: 50, r: 40, fill: 'none', stroke: '#23141a', 'stroke-width': 1.8, 'stroke-dasharray': '3 4' }),
    // Cranium & jaw
    el('path', {
      d: 'M50 18 C32 18, 22 30, 22 46 C22 57, 28 64, 34 68 L34 78 C34 81, 37 83, 41 83 L59 83 C63 83, 66 81, 66 78 L66 68 C72 64, 78 57, 78 46 C78 30, 68 18, 50 18 Z',
      fill: '#23141a',
    }),
    // Forehead painted ceramic diamond
    el('polygon', { points: '50,24 56,32 50,40 44,32', fill: '#e63946' }),
    el('circle', { cx: 50, cy: 32, r: 2.3, fill: '#f4a261' }),
    // Marigold-ringed eye sockets
    el('circle', { cx: 38, cy: 49, r: 8.5, fill: '#f4a261' }),
    el('circle', { cx: 62, cy: 49, r: 8.5, fill: '#f4a261' }),
    el('circle', { cx: 38, cy: 49, r: 4.5, fill: '#23141a' }),
    el('circle', { cx: 62, cy: 49, r: 4.5, fill: '#23141a' }),
    // Nasal cavity
    el('path', { d: 'M50 54 L45.5 63 L54.5 63 Z', fill: '#e63946' }),
    // Teeth
    el('rect', { x: 39, y: 69, width: 4.5, height: 10, rx: 1.5, fill: '#f7efe2' }),
    el('rect', { x: 47.7, y: 69, width: 4.5, height: 10, rx: 1.5, fill: '#f7efe2' }),
    el('rect', { x: 56.5, y: 69, width: 4.5, height: 10, rx: 1.5, fill: '#f7efe2' }),
    // Cheek petals
    el('circle', { cx: 28, cy: 55, r: 2.2, fill: '#e63946' }),
    el('circle', { cx: 72, cy: 55, r: 2.2, fill: '#e63946' }),
  );
  return svg;
}

export function backSvg(cls = 'sk-svg-disc', rimColor = '#f4a261') {
  const svg = el('svg', { viewBox: '0 0 100 100', class: cls, 'aria-hidden': 'true' });
  svg.append(
    el('circle', { cx: 50, cy: 50, r: 47, fill: '#2e1921', stroke: '#f7efe2', 'stroke-width': 3.5 }),
    el('circle', { cx: 50, cy: 50, r: 39, fill: '#47212b', stroke: rimColor, 'stroke-width': 2.2 }),
    // Geometric ceramic star tile
    el('polygon', { points: '50,15 60,40 85,50 60,60 50,85 40,60 15,50 40,40', fill: '#b51d2b', stroke: '#f7efe2', 'stroke-width': 1.6 }),
    el('polygon', { points: '50,23 57,43 77,50 57,57 50,77 43,57 23,50 43,43', fill: '#23141a' }),
    el('circle', { cx: 50, cy: 50, r: 12, fill: '#f4a261' }),
    el('circle', { cx: 50, cy: 50, r: 5.5, fill: '#23141a' }),
  );
  return svg;
}

export function lanternSvg(lit = false, cls = 'sk-svg-lantern') {
  const svg = el('svg', { viewBox: '0 0 32 42', class: cls, 'aria-hidden': 'true' });
  svg.append(
    el('line', { x1: 16, y1: 1, x2: 16, y2: 7, stroke: lit ? '#f4a261' : '#9c838e', 'stroke-width': 2.4 }),
    el('rect', { x: 10, y: 6, width: 12, height: 3.5, rx: 1.5, fill: lit ? '#f4a261' : '#735764' }),
    el('ellipse', {
      cx: 16, cy: 21, rx: 10, ry: 12,
      fill: lit ? '#f4a261' : '#2e1e26',
      stroke: lit ? '#ffe6c7' : '#8a6d7a',
      'stroke-width': 2.2,
    }),
    lit && el('ellipse', { cx: 16, cy: 21, rx: 5, ry: 7.5, fill: '#fff4dc' }),
    el('rect', { x: 11, y: 32, width: 10, height: 3.2, rx: 1.2, fill: lit ? '#f4a261' : '#735764' }),
    el('line', { x1: 16, y1: 35, x2: 16, y2: 40, stroke: lit ? '#e63946' : '#735764', 'stroke-width': 2.4 }),
  );
  return svg;
}
