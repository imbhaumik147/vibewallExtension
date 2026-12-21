/**
 * Helper to make any element draggable on the viewport
 * with automatic boundary constraints, focus z-index management, and position saving.
 */

const WidgetLayout = {
  topZ: 10,
  resizeTimer: null,
  resizeBound: false,

  bringToFront(element) {
    if (!element) return;
    this.topZ += 1;
    if (this.topZ >= 45) {
      const widgets = Array.from(document.querySelectorAll('.screen-widget'));
      widgets.sort((a, b) => (parseInt(a.style.zIndex || 10, 10) - parseInt(b.style.zIndex || 10, 10)));
      widgets.forEach((w, idx) => {
        w.style.zIndex = String(10 + idx);
      });
      this.topZ = 10 + widgets.length;
    }
    element.style.zIndex = String(this.topZ);
  },

  bindFocus(element) {
    if (!element || element.dataset.focusBound === 'true') return;
    element.dataset.focusBound = 'true';
    element.addEventListener('mousedown', () => this.bringToFront(element));
  },

  overlapArea(a, b) {
    const xOverlap = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const yOverlap = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return xOverlap * yOverlap;
  },

  expandRect(rect, pad) {
    return {
      left: rect.left - pad,
      top: rect.top - pad,
      right: rect.right + pad,
      bottom: rect.bottom + pad
    };
  },

  getObstacles(vw) {
    const obstacles = [];
    const header = document.querySelector('.dashboard-header');
    let headerBottom = 76;
    if (header) {
      const hr = header.getBoundingClientRect();
      if (hr.height > 0) {
        headerBottom = Math.max(hr.bottom, 64);
      }
    }
    obstacles.push({ left: 0, top: 0, right: vw, bottom: headerBottom + 12 });

    const centerSelectors = ['#clock-container', '#search-container', '#shortcuts-container'];
    let centerBottom = headerBottom + 12;
    centerSelectors.forEach((sel) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        obstacles.push(this.expandRect(r, 14));
        centerBottom = Math.max(centerBottom, r.bottom + 14);
      }
    });

    return { obstacles, headerSafeTop: headerBottom + 12, centerBottom };
  },

  getPriorityAndSide(el) {
    const id = el.id || '';
    if (id === 'screen-todo-widget') return { priority: 1, side: 'left' };
    if (id === 'screen-notes-widget') return { priority: 2, side: 'right' };
    if (id === 'screen-goals-widget') return { priority: 3, side: 'left' };
    if (id.startsWith('widget-goal-')) return { priority: 4, side: 'left' };
    if (id.startsWith('widget-note-')) return { priority: 5, side: 'right' };
    if (id.startsWith('widget-task-')) return { priority: 6, side: 'right' };
    return { priority: 7, side: 'any' };
  },

  /**
   * Automatically arrange visible .screen-widget containers so they don't overlap
   * each other or the central Clock/Search/Shortcuts/Header elements.
   */
  arrangeWidgets(forceAll = false) {
    const allWidgets = Array.from(document.querySelectorAll('.screen-widget'));
    const visibleWidgets = allWidgets.filter((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && el.offsetWidth > 0 && el.offsetHeight > 0;
    });

    document.body.classList.toggle('has-side-widgets', visibleWidgets.length > 0);

    if (visibleWidgets.length === 0) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const { obstacles, headerSafeTop, centerBottom } = this.getObstacles(vw);
    const edgeMargin = 16;
    const widgetGap = 12;

    if (forceAll) {
      visibleWidgets.forEach((el) => {
        delete el.dataset.userPositioned;
      });
    }

    const occupied = [];
    const autoQueue = [];

    // 1. Respect manually dragged widgets, clamped inside viewport & below header
    visibleWidgets.forEach((el) => {
      this.bindFocus(el);
      if (el.dataset.userPositioned === 'true') {
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        const rect = el.getBoundingClientRect();
        const maxLeft = Math.max(edgeMargin, vw - w - edgeMargin);
        const maxTop = Math.max(headerSafeTop, vh - h - edgeMargin);
        const clampedX = Math.max(edgeMargin, Math.min(rect.left, maxLeft));
        const clampedY = Math.max(headerSafeTop, Math.min(rect.top, maxTop));

        el.style.left = `${Math.round(clampedX)}px`;
        el.style.top = `${Math.round(clampedY)}px`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';

        occupied.push(this.expandRect({
          left: clampedX,
          top: clampedY,
          right: clampedX + w,
          bottom: clampedY + h
        }, widgetGap));
      } else {
        autoQueue.push(el);
      }
    });

    // 2. Sort auto-placed widgets by structural priority
    autoQueue.sort((a, b) => this.getPriorityAndSide(a).priority - this.getPriorityAndSide(b).priority);

    // 3. Place each auto-queued widget in a collision-free slot
    autoQueue.forEach((el) => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const maxX = Math.max(edgeMargin, vw - w - edgeMargin);
      const maxY = Math.max(headerSafeTop, vh - h - edgeMargin);
      const { side } = this.getPriorityAndSide(el);

      const leftX1 = edgeMargin;
      const leftX2 = Math.min(maxX, edgeMargin + w + widgetGap);
      const rightX1 = maxX;
      const rightX2 = Math.max(edgeMargin, maxX - w - widgetGap);

      const preferredXs = side === 'left'
        ? [leftX1, rightX1, leftX2, rightX2]
        : [rightX1, leftX1, rightX2, leftX2];

      const candidates = [];
      const seen = new Set();
      const pushCandidate = (x, y) => {
        const rx = Math.round(Math.max(edgeMargin, Math.min(x, maxX)));
        const ry = Math.round(Math.max(headerSafeTop, Math.min(y, maxY)));
        const key = `${rx},${ry}`;
        if (!seen.has(key)) {
          seen.add(key);
          candidates.push({ x: rx, y: ry });
        }
      };

      // Primary vertical rails (left & right)
      for (const px of preferredXs) {
        for (let y = headerSafeTop; y <= maxY; y += 16) {
          pushCandidate(px, y);
        }
        pushCandidate(px, maxY);
      }

      // Bottom strip below central shortcuts
      if (centerBottom <= maxY) {
        for (let y = centerBottom; y <= maxY; y += 20) {
          for (let x = edgeMargin; x <= maxX; x += 24) {
            pushCandidate(x, y);
          }
        }
      }

      // Full viewport fallback grid
      for (let y = headerSafeTop; y <= maxY; y += 24) {
        for (let x = edgeMargin; x <= maxX; x += 28) {
          pushCandidate(x, y);
        }
      }

      let best = candidates[0] || { x: edgeMargin, y: headerSafeTop };
      let bestScore = Infinity;

      for (const cand of candidates) {
        const rect = {
          left: cand.x,
          top: cand.y,
          right: cand.x + w,
          bottom: cand.y + h
        };

        let widgetOverlap = 0;
        for (const occ of occupied) {
          widgetOverlap += this.overlapArea(rect, occ);
        }
        let obstacleOverlap = 0;
        for (const obs of obstacles) {
          obstacleOverlap += this.overlapArea(rect, obs);
        }

        const score = (widgetOverlap * 2) + obstacleOverlap;
        if (score === 0) {
          best = cand;
          bestScore = 0;
          break;
        }
        if (score < bestScore) {
          bestScore = score;
          best = cand;
        }
      }

      el.style.left = `${best.x}px`;
      el.style.top = `${best.y}px`;
      el.style.right = 'auto';
      el.style.bottom = 'auto';

      occupied.push(this.expandRect({
        left: best.x,
        top: best.y,
        right: best.x + w,
        bottom: best.y + h
      }, widgetGap));
    });

    if (!this.resizeBound) {
      this.resizeBound = true;
      window.addEventListener('resize', () => {
        clearTimeout(this.resizeTimer);
        this.resizeTimer = setTimeout(() => {
          this.arrangeWidgets(false);
        }, 120);
      });
    }
  }
};

function makeDraggable(element, handle, onPositionSaved) {
  let isDragging = false;
  let startX, startY;
  let initialLeft, initialTop;

  WidgetLayout.bindFocus(element);
  handle.addEventListener('mousedown', startDrag);

  function startDrag(e) {
    if (e.button !== 0) return;
    isDragging = true;
    WidgetLayout.bringToFront(element);
    element.classList.add('dragging');

    const rect = element.getBoundingClientRect();
    initialLeft = rect.left;
    initialTop = rect.top;

    startX = e.clientX;
    startY = e.clientY;

    element.style.left = `${initialLeft}px`;
    element.style.top = `${initialTop}px`;
    element.style.right = 'auto';
    element.style.bottom = 'auto';

    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', stopDrag);
    e.preventDefault();
  }

  function onDrag(e) {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    let newLeft = initialLeft + dx;
    let newTop = initialTop + dy;

    const maxLeft = Math.max(10, window.innerWidth - element.offsetWidth - 10);
    const maxTop = Math.max(10, window.innerHeight - element.offsetHeight - 10);

    newLeft = Math.max(10, Math.min(newLeft, maxLeft));
    newTop = Math.max(10, Math.min(newTop, maxTop));

    element.style.left = `${newLeft}px`;
    element.style.top = `${newTop}px`;
  }

  function stopDrag() {
    if (!isDragging) return;
    isDragging = false;
    element.classList.remove('dragging');
    element.dataset.userPositioned = 'true';

    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('mouseup', stopDrag);

    const finalRect = element.getBoundingClientRect();
    if (onPositionSaved) {
      onPositionSaved({
        x: Math.round(finalRect.left),
        y: Math.round(finalRect.top),
        userPositioned: true
      });
    }
  }
}

/**
 * Helper to make any element resizable by dragging from edges/corners
 */
function makeResizable(element, handle, onSizeSaved) {
  let isResizing = false;
  let startX, startY;
  let startWidth, startHeight;

  handle.addEventListener('mousedown', startResize);

  function startResize(e) {
    if (e.button !== 0) return;
    isResizing = true;
    WidgetLayout.bringToFront(element);
    element.classList.add('resizing');

    startX = e.clientX;
    startY = e.clientY;
    startWidth = element.offsetWidth;
    startHeight = element.offsetHeight;

    document.addEventListener('mousemove', onResize);
    document.addEventListener('mouseup', stopResize);
    e.preventDefault();
    e.stopPropagation();
  }

  function onResize(e) {
    if (!isResizing) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    const minWidth = 220;
    const maxWidth = Math.min(800, window.innerWidth - 40);
    const minHeight = 120;
    const maxHeight = Math.min(800, window.innerHeight - 40);

    const newWidth = Math.max(minWidth, Math.min(startWidth + dx, maxWidth));
    const newHeight = Math.max(minHeight, Math.min(startHeight + dy, maxHeight));

    element.style.width = `${newWidth}px`;
    element.style.height = `${newHeight}px`;

    const body = element.querySelector('.widget-body');
    if (body) {
      body.style.maxHeight = `${newHeight - 45}px`;
    }
    const listWrapper = element.querySelector('.todo-list-wrapper');
    if (listWrapper) {
      listWrapper.style.maxHeight = `${newHeight - 140}px`;
    }
    const textarea = element.querySelector('.notes-textarea');
    if (textarea) {
      textarea.style.height = `${newHeight - 90}px`;
    }
  }

  function stopResize() {
    if (!isResizing) return;
    isResizing = false;
    element.classList.remove('resizing');

    document.removeEventListener('mousemove', onResize);
    document.removeEventListener('mouseup', stopResize);

    if (onSizeSaved) {
      onSizeSaved({
        width: element.offsetWidth,
        height: element.offsetHeight
      });
    }
  }
}

window.WidgetLayout = WidgetLayout;
window.makeDraggable = makeDraggable;
window.makeResizable = makeResizable;
