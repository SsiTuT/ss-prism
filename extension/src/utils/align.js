const SNAP_PX = 8;

let layerEl = null;

function getLayer() {
  if (!layerEl) {
    layerEl = document.getElementById('align-guides-layer');
  }
  return layerEl;
}

export function clearAlignmentGuides() {
  const layer = getLayer();
  if (layer) layer.innerHTML = '';
}

function collectReferenceTargets(group, excludeEls = []) {
  const excluded = new Set(excludeEls.filter(Boolean));
  const refs = [];

  let selector = '';
  if (group === 'icon') {
    selector = '#desktop-icons-layer > .shortcut-item[data-sc-zone="grid"]';
  } else if (group === 'panel') {
    selector = '.custom-panel[data-panel-id], .glass-widget[data-widget-id]';
  } else {
    // 'module': align top-level layout modules with each other & viewport center X
    selector = '#status-bar, #hero-clock, #search-container, #bottom-dock';
    refs.push({
      left: window.innerWidth / 2,
      right: window.innerWidth / 2,
      centerX: window.innerWidth / 2,
      top: -99999,
      bottom: -99999,
      centerY: -99999,
    });
  }

  for (const el of document.querySelectorAll(selector)) {
    if (excluded.has(el) || el.classList.contains('hidden')) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    refs.push({
      left: r.left,
      right: r.right,
      centerX: r.left + r.width / 2,
      top: r.top,
      bottom: r.bottom,
      centerY: r.top + r.height / 2,
    });
  }

  return refs;
}

export function computeAndRenderAlignment(candidateRect, group = 'panel', excludeEls = []) {
  const refs = collectReferenceTargets(group, excludeEls);
  if (!refs.length) {
    clearAlignmentGuides();
    return { dx: 0, dy: 0 };
  }

  const cLeft = candidateRect.left;
  const cRight = candidateRect.right;
  const cCenterX = candidateRect.left + candidateRect.width / 2;
  const cTop = candidateRect.top;
  const cBottom = candidateRect.bottom;
  const cCenterY = candidateRect.top + candidateRect.height / 2;

  let bestX = null;
  let bestY = null;

  for (const ref of refs) {
    const xPairs = [
      [cLeft, ref.left],
      [cRight, ref.right],
      [cCenterX, ref.centerX],
      [cLeft, ref.right],
      [cRight, ref.left],
    ];
    for (const [mine, theirs] of xPairs) {
      const diff = theirs - mine;
      if (Math.abs(diff) <= SNAP_PX && (!bestX || Math.abs(diff) < Math.abs(bestX.diff))) {
        bestX = { diff, guidePos: theirs };
      }
    }

    if (ref.top > -90000) {
      const yPairs = [
        [cTop, ref.top],
        [cBottom, ref.bottom],
        [cCenterY, ref.centerY],
        [cTop, ref.bottom],
        [cBottom, ref.top],
      ];
      for (const [mine, theirs] of yPairs) {
        const diff = theirs - mine;
        if (Math.abs(diff) <= SNAP_PX && (!bestY || Math.abs(diff) < Math.abs(bestY.diff))) {
          bestY = { diff, guidePos: theirs };
        }
      }
    }
  }

  const layer = getLayer();
  if (layer) {
    layer.innerHTML = '';
    if (bestX) {
      const line = document.createElement('div');
      line.className = 'align-guide-v';
      line.style.left = `${Math.round(bestX.guidePos)}px`;
      layer.appendChild(line);
    }
    if (bestY) {
      const line = document.createElement('div');
      line.className = 'align-guide-h';
      line.style.top = `${Math.round(bestY.guidePos)}px`;
      layer.appendChild(line);
    }
  }

  return {
    dx: bestX ? Math.round(bestX.diff) : 0,
    dy: bestY ? Math.round(bestY.diff) : 0,
  };
}

export function computeEdgeResizeAlignment({ edgeX = null, edgeY = null }, group = 'panel', excludeEls = []) {
  const refs = collectReferenceTargets(group, excludeEls);
  if (!refs.length) {
    clearAlignmentGuides();
    return { dx: 0, dy: 0 };
  }

  let bestX = null;
  let bestY = null;

  for (const ref of refs) {
    if (edgeX !== null) {
      for (const theirs of [ref.left, ref.right, ref.centerX]) {
        const diff = theirs - edgeX;
        if (Math.abs(diff) <= SNAP_PX && (!bestX || Math.abs(diff) < Math.abs(bestX.diff))) {
          bestX = { diff, guidePos: theirs };
        }
      }
    }
    if (edgeY !== null && ref.top > -90000) {
      for (const theirs of [ref.top, ref.bottom, ref.centerY]) {
        const diff = theirs - edgeY;
        if (Math.abs(diff) <= SNAP_PX && (!bestY || Math.abs(diff) < Math.abs(bestY.diff))) {
          bestY = { diff, guidePos: theirs };
        }
      }
    }
  }

  const layer = getLayer();
  if (layer) {
    layer.innerHTML = '';
    if (bestX) {
      const line = document.createElement('div');
      line.className = 'align-guide-v';
      line.style.left = `${Math.round(bestX.guidePos)}px`;
      layer.appendChild(line);
    }
    if (bestY) {
      const line = document.createElement('div');
      line.className = 'align-guide-h';
      line.style.top = `${Math.round(bestY.guidePos)}px`;
      layer.appendChild(line);
    }
  }

  return {
    dx: bestX ? Math.round(bestX.diff) : 0,
    dy: bestY ? Math.round(bestY.diff) : 0,
  };
}
