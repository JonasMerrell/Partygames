/**
 * Semicircular Wavelength Dial (1–100) with smooth touch/pointer dragging,
 * fine-tune buttons, and color-coded scoring zones.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const CX = 180;
const CY = 188;
const R = 132;
const VB_W = 360;
const VB_H = 216;

export const ZONES = [
  { maxDiff: 2, points: 4, label: 'BULLSEYE!', color: '#f59e0b', badgeClass: 'zone-bullseye' },
  { maxDiff: 6, points: 3, label: 'SO CLOSE!', color: '#10b981', badgeClass: 'zone-close' },
  { maxDiff: 12, points: 2, label: 'WARM', color: '#38bdf8', badgeClass: 'zone-warm' },
  { maxDiff: 18, points: 1, label: 'NEAR', color: '#818cf8', badgeClass: 'zone-near' },
];

export function scoreGuess(guess, target) {
  const diff = Math.abs(guess - target);
  for (const z of ZONES) {
    if (diff <= z.maxDiff) {
      return { ...z, diff };
    }
  }
  return { maxDiff: Infinity, points: 0, label: 'OFF TRACK', color: '#64748b', badgeClass: 'zone-miss', diff };
}

function clampVal(v) {
  return Math.max(1, Math.min(100, Math.round(v)));
}

function valToPoint(val, radius = R) {
  const t = (clampVal(val) - 1) / 99;
  const theta = Math.PI * (1 - t);
  return {
    x: CX + radius * Math.cos(theta),
    y: CY - radius * Math.sin(theta),
    theta,
  };
}

function arcPath(vStart, vEnd, radius = R) {
  const a = clampVal(Math.min(vStart, vEnd));
  const b = clampVal(Math.max(vStart, vEnd));
  if (a === b) return '';
  const p1 = valToPoint(a, radius);
  const p2 = valToPoint(b, radius);
  // Semicircle is <= 180 deg, so large-arc-flag is always 0, sweep-flag 1 (clockwise in SVG screen coords)
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Creates an interactive semicircular dial widget.
 * Returns { el, update(opts) }.
 */
export function createDial(initialOpts = {}) {
  let state = {
    guess: 50,
    target: null,
    showTarget: false,
    interactive: true,
    onChange: null,
    ...initialOpts,
  };

  const wrap = document.createElement('div');
  wrap.className = 'rw-dial-wrap';

  const svg = svgEl('svg', {
    class: 'rw-dial-svg',
    viewBox: `0 0 ${VB_W} ${VB_H}`,
    role: 'slider',
    'aria-label': 'Wavelength Dial',
    'aria-valuemin': '1',
    'aria-valuemax': '100',
    'aria-valuenow': String(state.guess),
  });

  // Background track
  const bgTrack = svgEl('path', {
    d: arcPath(1, 100, R),
    fill: 'none',
    stroke: '#1e293b',
    'stroke-width': '26',
    'stroke-linecap': 'round',
  });

  const bgInner = svgEl('path', {
    d: arcPath(1, 100, R),
    fill: 'none',
    stroke: '#334155',
    'stroke-width': '2',
    'stroke-dasharray': '2 10',
  });

  // Group for scoring zone arcs (only populated when showTarget is true)
  const zonesGroup = svgEl('g', { class: 'rw-dial-zones' });

  // Tick marks at 1, 25, 50, 75, 100
  const ticksGroup = svgEl('g', { class: 'rw-dial-ticks' });
  for (const tv of [1, 25, 50, 75, 100]) {
    const pIn = valToPoint(tv, R - 20);
    const pOut = valToPoint(tv, R - 13);
    ticksGroup.append(
      svgEl('line', {
        x1: pIn.x.toFixed(1),
        y1: pIn.y.toFixed(1),
        x2: pOut.x.toFixed(1),
        y2: pOut.y.toFixed(1),
        stroke: '#64748b',
        'stroke-width': tv === 50 ? '2.5' : '1.5',
        'stroke-linecap': 'round',
      }),
    );
  }

  // Target marker group
  const targetGroup = svgEl('g', { class: 'rw-dial-target' });

  // Guess needle + knob
  const needleLine = svgEl('line', {
    x1: CX,
    y1: CY,
    x2: CX,
    y2: CY - R,
    stroke: '#f8fafc',
    'stroke-width': '4',
    'stroke-linecap': 'round',
  });
  const centerHub = svgEl('circle', {
    cx: CX,
    cy: CY,
    r: '12',
    fill: '#0f172a',
    stroke: '#f59e0b',
    'stroke-width': '4',
  });
  const knobOuter = svgEl('circle', {
    cx: CX,
    cy: CY - R,
    r: '16',
    fill: '#f59e0b',
    stroke: '#0f172a',
    'stroke-width': '3.5',
    class: 'rw-dial-knob',
  });
  const knobInner = svgEl('circle', {
    cx: CX,
    cy: CY - R,
    r: '5',
    fill: '#0f172a',
  });

  // Center readout inside the semicircle
  const readoutVal = svgEl('text', {
    x: CX,
    y: CY - 34,
    'text-anchor': 'middle',
    class: 'rw-dial-readout',
  });
  const readoutLabel = svgEl('text', {
    x: CX,
    y: CY - 16,
    'text-anchor': 'middle',
    class: 'rw-dial-sub',
  });

  svg.append(
    bgTrack,
    bgInner,
    zonesGroup,
    ticksGroup,
    targetGroup,
    needleLine,
    centerHub,
    knobOuter,
    knobInner,
    readoutVal,
    readoutLabel,
  );

  // Fine-tune nudge bar for bumpy roads
  const nudgeBar = document.createElement('div');
  nudgeBar.className = 'rw-nudge-bar';
  const nudges = [
    { delta: -5, text: '−5' },
    { delta: -1, text: '−1' },
    { delta: 1, text: '+1' },
    { delta: 5, text: '+5' },
  ];
  const nudgeButtons = nudges.map(({ delta, text }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rw-nudge-btn';
    btn.textContent = text;
    btn.addEventListener('click', () => {
      if (!state.interactive) return;
      setGuess(state.guess + delta);
    });
    nudgeBar.append(btn);
    return btn;
  });

  wrap.append(svg, nudgeBar);

  function setGuess(next) {
    const clamped = clampVal(next);
    if (clamped === state.guess) return;
    state.guess = clamped;
    render();
    state.onChange?.(clamped);
  }

  function valueFromPointer(e) {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return state.guess;
    const svgX = ((e.clientX - rect.left) / rect.width) * VB_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * VB_H;
    const dx = svgX - CX;
    const dy = CY - svgY;
    const theta = Math.atan2(Math.max(0, dy), dx);
    const t = 1 - theta / Math.PI;
    return clampVal(1 + t * 99);
  }

  let dragging = false;
  svg.addEventListener('pointerdown', (e) => {
    if (!state.interactive) return;
    dragging = true;
    svg.setPointerCapture(e.pointerId);
    setGuess(valueFromPointer(e));
  });
  svg.addEventListener('pointermove', (e) => {
    if (!dragging || !state.interactive) return;
    setGuess(valueFromPointer(e));
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    try {
      svg.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
  };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);

  function render() {
    const pGuess = valToPoint(state.guess, R);
    const pNeedle = valToPoint(state.guess, R - 14);

    needleLine.setAttribute('x2', pNeedle.x.toFixed(2));
    needleLine.setAttribute('y2', pNeedle.y.toFixed(2));
    knobOuter.setAttribute('cx', pGuess.x.toFixed(2));
    knobOuter.setAttribute('cy', pGuess.y.toFixed(2));
    knobInner.setAttribute('cx', pGuess.x.toFixed(2));
    knobInner.setAttribute('cy', pGuess.y.toFixed(2));

    svg.setAttribute('aria-valuenow', String(state.guess));
    svg.classList.toggle('is-locked', !state.interactive);
    nudgeBar.classList.toggle('is-hidden', !state.interactive);
    for (const btn of nudgeButtons) btn.disabled = !state.interactive;

    readoutVal.textContent = String(state.guess);
    readoutLabel.textContent = state.interactive ? 'DIAL POSITION' : 'LOCKED IN';

    // Clear zones & target when hidden (Spoiler-Safe!)
    zonesGroup.replaceChildren();
    targetGroup.replaceChildren();

    if (state.showTarget && typeof state.target === 'number') {
      // Draw from widest zone to narrowest so narrowest sits on top
      const reversed = [...ZONES].reverse();
      for (const z of reversed) {
        const d = arcPath(state.target - z.maxDiff, state.target + z.maxDiff, R);
        if (!d) continue;
        zonesGroup.append(
          svgEl('path', {
            d,
            fill: 'none',
            stroke: z.color,
            'stroke-width': '26',
            'stroke-linecap': 'butt',
            opacity: z.points === 4 ? '0.92' : '0.45',
          }),
        );
      }

      // Target beacon pin
      const pTargetOut = valToPoint(state.target, R + 19);
      const pTargetIn = valToPoint(state.target, R - 18);
      const pTargetBadge = valToPoint(state.target, R + 27);

      targetGroup.append(
        svgEl('line', {
          x1: pTargetIn.x.toFixed(2),
          y1: pTargetIn.y.toFixed(2),
          x2: pTargetOut.x.toFixed(2),
          y2: pTargetOut.y.toFixed(2),
          stroke: '#fef3c7',
          'stroke-width': '3',
          'stroke-linecap': 'round',
        }),
        svgEl('circle', {
          cx: pTargetBadge.x.toFixed(2),
          cy: pTargetBadge.y.toFixed(2),
          r: '11',
          fill: '#f59e0b',
          stroke: '#0f172a',
          'stroke-width': '2',
        }),
      );
      const tText = svgEl('text', {
        x: pTargetBadge.x.toFixed(2),
        y: (pTargetBadge.y + 3.5).toFixed(2),
        'text-anchor': 'middle',
        fill: '#0f172a',
        'font-size': '10',
        'font-weight': '800',
      });
      tText.textContent = String(state.target);
      targetGroup.append(tText);
    }
  }

  render();

  return {
    el: wrap,
    update(nextOpts) {
      state = { ...state, ...nextOpts };
      render();
    },
  };
}
