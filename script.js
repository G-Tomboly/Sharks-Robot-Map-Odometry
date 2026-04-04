/**
 * ═══════════════════════════════════════════════════════════
 * RoboMap — Field Obstacle Mapper
 * script.js — Full application logic
 *
 * Module structure:
 *   1. AppState       — single source of truth
 *   2. CanvasRenderer — all drawing operations
 *   3. GridController — mouse/touch interaction
 *   4. CoordEngine    — real-world coordinate math
 *   5. ExportManager  — Python/JSON generation & file download
 *   6. UIController   — DOM wiring, stats, output preview
 *   7. App.init()     — bootstraps everything
 * ═══════════════════════════════════════════════════════════
 */

'use strict';

/* ═══════════════════════════════════════════════════════════
   1. APP STATE — Single Source of Truth
   ═══════════════════════════════════════════════════════════ */
const AppState = (() => {

  /** Internal mutable state object */
  let state = {
    rows:      20,
    cols:      20,
    scale:     50,       // mm per grid cell
    opacity:   0.55,     // obstacle overlay opacity (0–1)
    showGrid:  true,     // show grid lines
    image:     null,     // HTMLImageElement | null
    imageFile: null,     // File reference
    grid:      [],       // 2D array: grid[row][col] = 0|1
    hoverCell: null,     // { row, col } | null
    isDragging: false,
    dragMode:  null,     // 'paint' | 'erase' — determined on mousedown
    canvasRect: null,    // cached bounding rect of canvas
  };

  /** Initialize (or re-initialize) the grid to all zeros */
  function initGrid() {
    state.grid = Array.from({ length: state.rows }, () =>
      new Array(state.cols).fill(0)
    );
  }

  /** Toggle or set a cell value */
  function setCell(row, col, value) {
    if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return;
    state.grid[row][col] = value;
  }

  /** Toggle a cell between 0 and 1 */
  function toggleCell(row, col) {
    if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return;
    state.grid[row][col] = state.grid[row][col] === 0 ? 1 : 0;
    return state.grid[row][col];
  }

  /** Count total obstacle cells */
  function obstacleCount() {
    return state.grid.flat().filter(v => v === 1).length;
  }

  /** Clear all obstacles */
  function clearAll() {
    initGrid();
  }

  return { state, initGrid, setCell, toggleCell, obstacleCount, clearAll };
})();


/* ═══════════════════════════════════════════════════════════
   2. CANVAS RENDERER — All visual drawing
   ═══════════════════════════════════════════════════════════ */
const CanvasRenderer = (() => {

  const canvas = document.getElementById('field-canvas');
  const ctx    = canvas.getContext('2d');

  // Colors
  const COLOR_GRID        = 'rgba(255,255,255,0.18)';
  const COLOR_OBSTACLE    = 'rgba(255,140,0,';   // opacity appended
  const COLOR_HOVER       = 'rgba(96,62,148,0.45)';
  const COLOR_GRID_BORDER = '#603e94';

  /**
   * Resize canvas to match its CSS container size,
   * then redraw everything.
   */
  function resize() {
    const wrapper = canvas.parentElement;
    const toolbar = document.getElementById('canvas-toolbar');
    const toolbarH = toolbar && !toolbar.hidden ? toolbar.offsetHeight : 0;

    const maxW = wrapper.clientWidth  - 32;
    const maxH = wrapper.clientHeight - toolbarH - 32;

    const { state } = AppState;

    if (!state.image) {
      canvas.width  = maxW;
      canvas.height = maxH;
      return;
    }

    // Fit image maintaining aspect ratio
    const imgRatio = state.image.naturalWidth / state.image.naturalHeight;
    const boxRatio = maxW / maxH;

    let w, h;
    if (imgRatio > boxRatio) {
      w = maxW;
      h = maxW / imgRatio;
    } else {
      h = maxH;
      w = maxH * imgRatio;
    }

    canvas.width  = Math.round(w);
    canvas.height = Math.round(h);
  }

  /**
   * Full render pass: image → grid lines → obstacle overlays → hover
   */
  function render() {
    const { state } = AppState;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Draw background image
    if (state.image) {
      ctx.drawImage(state.image, 0, 0, canvas.width, canvas.height);
    } else {
      // Placeholder dark background
      ctx.fillStyle = '#0a0810';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const cellW = canvas.width  / state.cols;
    const cellH = canvas.height / state.rows;

    // 2. Draw obstacle cell overlays
    ctx.save();
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        if (state.grid[r][c] === 1) {
          ctx.fillStyle = COLOR_OBSTACLE + state.opacity + ')';
          ctx.fillRect(
            Math.floor(c * cellW),
            Math.floor(r * cellH),
            Math.ceil(cellW),
            Math.ceil(cellH)
          );
          // Inner border for crispness
          ctx.strokeStyle = 'rgba(255,140,0,0.7)';
          ctx.lineWidth = 1;
          ctx.strokeRect(
            Math.floor(c * cellW) + 0.5,
            Math.floor(r * cellH) + 0.5,
            Math.ceil(cellW) - 1,
            Math.ceil(cellH) - 1
          );
        }
      }
    }
    ctx.restore();

    // 3. Draw hover cell
    if (state.hoverCell) {
      const { row, col } = state.hoverCell;
      ctx.save();
      ctx.fillStyle = COLOR_HOVER;
      ctx.fillRect(
        Math.floor(col * cellW),
        Math.floor(row * cellH),
        Math.ceil(cellW),
        Math.ceil(cellH)
      );
      ctx.restore();
    }

    // 4. Draw grid lines
    if (state.showGrid) {
      ctx.save();
      ctx.strokeStyle = COLOR_GRID;
      ctx.lineWidth = 0.5;
      ctx.beginPath();

      // Vertical lines
      for (let c = 0; c <= state.cols; c++) {
        const x = Math.round(c * cellW);
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
      }
      // Horizontal lines
      for (let r = 0; r <= state.rows; r++) {
        const y = Math.round(r * cellH);
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
      }
      ctx.stroke();

      // Outer border accent
      ctx.strokeStyle = COLOR_GRID_BORDER;
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
  }

  /**
   * Given pixel coordinates on the canvas, return { row, col }
   * Returns null if out of bounds.
   */
  function pixelToCell(px, py) {
    const { state } = AppState;
    const cellW = canvas.width  / state.cols;
    const cellH = canvas.height / state.rows;
    const col = Math.floor(px / cellW);
    const row = Math.floor(py / cellH);
    if (col < 0 || col >= state.cols || row < 0 || row >= state.rows) return null;
    return { row, col };
  }

  /** Convert a DOM mouse/touch event to canvas-local pixel coords */
  function eventToCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    // Support both mouse and touch events
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    // Scale from CSS pixels to canvas pixels
    const scaleX = canvas.width  / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top)  * scaleY,
    };
  }

  return { canvas, ctx, resize, render, pixelToCell, eventToCanvasPos };
})();


/* ═══════════════════════════════════════════════════════════
   3. COORDINATE ENGINE — Grid → Real-World mm coordinates
   ═══════════════════════════════════════════════════════════ */
const CoordEngine = (() => {

  /**
   * Returns an array of obstacle objects with real-world coordinates.
   * Each cell at (row, col) maps to:
   *   x_start = col  * scale
   *   x_end   = (col+1) * scale
   *   y_start = row  * scale
   *   y_end   = (row+1) * scale
   *
   * @returns {Array<{row, col, x: [x1,x2], y: [y1,y2]}>}
   */
  function getObstacleCoords() {
    const { state } = AppState;
    const obstacles = [];

    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        if (state.grid[r][c] === 1) {
          obstacles.push({
            row: r,
            col: c,
            x: [c * state.scale, (c + 1) * state.scale],
            y: [r * state.scale, (r + 1) * state.scale],
          });
        }
      }
    }
    return obstacles;
  }

  return { getObstacleCoords };
})();


/* ═══════════════════════════════════════════════════════════
   4. EXPORT MANAGER — Generate Python / JSON output
   ═══════════════════════════════════════════════════════════ */
const ExportManager = (() => {

  /**
   * Generates a Python-compatible string:
   * OBSTACULOS = [
   *   {"x": (x1, x2), "y": (y1, y2)},
   *   ...
   * ]
   */
  function toPythonString() {
    const obstacles = CoordEngine.getObstacleCoords();
    const { state } = AppState;

    const header = [
      `# ═══════════════════════════════════════════════════`,
      `# RoboMap — Generated obstacle coordinates`,
      `# Grid: ${state.rows} rows × ${state.cols} cols`,
      `# Scale: ${state.scale} mm/cell`,
      `# Total obstacles: ${obstacles.length}`,
      `# ═══════════════════════════════════════════════════`,
      ``,
    ].join('\n');

    if (obstacles.length === 0) {
      return header + 'OBSTACULOS = []\n';
    }

    const entries = obstacles.map(o =>
      `    {"x": (${o.x[0]}, ${o.x[1]}), "y": (${o.y[0]}, ${o.y[1]})},`
    ).join('\n');

    return header + `OBSTACULOS = [\n${entries}\n]\n`;
  }

  /**
   * Generates a JSON string array:
   * [
   *   {"x": [x1, x2], "y": [y1, y2]},
   *   ...
   * ]
   */
  function toJSONString() {
    const obstacles = CoordEngine.getObstacleCoords();
    const data = obstacles.map(o => ({ x: o.x, y: o.y }));
    return JSON.stringify(data, null, 2);
  }

  /** Trigger a file download in the browser */
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function downloadPython() {
    downloadFile('obstaculos.py', toPythonString(), 'text/x-python');
  }

  function downloadJSON() {
    downloadFile('obstaculos.json', toJSONString(), 'application/json');
  }

  /** Copy text to clipboard, returns a Promise */
  async function copyToClipboard() {
    const text = toPythonString();
    await navigator.clipboard.writeText(text);
  }

  return { toPythonString, toJSONString, downloadPython, downloadJSON, copyToClipboard };
})();


/* ═══════════════════════════════════════════════════════════
   5. GRID CONTROLLER — Mouse / Touch interaction
   ═══════════════════════════════════════════════════════════ */
const GridController = (() => {

  const { canvas, render, pixelToCell, eventToCanvasPos } = CanvasRenderer;
  const { state, setCell, toggleCell } = AppState;

  /** Handle a cell interaction (toggle or paint/erase) */
  function handleCellInteraction(e, mode) {
    const pos  = eventToCanvasPos(e);
    const cell = pixelToCell(pos.x, pos.y);
    if (!cell) return;

    const { row, col } = cell;

    if (mode === 'toggle') {
      // On initial click, determine the drag mode based on result
      const newVal = toggleCell(row, col);
      state.dragMode = newVal === 1 ? 'paint' : 'erase';
    } else if (mode === 'drag') {
      // During drag, use the drag mode established on mousedown
      const targetVal = state.dragMode === 'paint' ? 1 : 0;
      setCell(row, col, targetVal);
    }

    UIController.update();
    render();
    updateToolbarCoords(cell);
  }

  function updateToolbarCoords(cell) {
    const el = document.getElementById('toolbar-coords');
    if (!cell) { el.textContent = '—'; return; }
    const { state: s } = AppState;
    const x1 = cell.col * s.scale;
    const x2 = (cell.col + 1) * s.scale;
    const y1 = cell.row * s.scale;
    const y2 = (cell.row + 1) * s.scale;
    el.textContent =
      `row ${cell.row}, col ${cell.col}  →  x:(${x1}–${x2})mm  y:(${y1}–${y2})mm`;
  }

  /* ── Event handlers ── */

  function onMouseDown(e) {
    if (!state.image) return;
    e.preventDefault();
    state.isDragging = true;
    handleCellInteraction(e, 'toggle');
  }

  function onMouseMove(e) {
    if (!state.image) return;
    const pos  = eventToCanvasPos(e);
    const cell = pixelToCell(pos.x, pos.y);
    state.hoverCell = cell;

    if (state.isDragging) {
      handleCellInteraction(e, 'drag');
    } else {
      render();
      if (cell) updateToolbarCoords(cell);
      else {
        document.getElementById('toolbar-coords').textContent = '—';
      }
    }
  }

  function onMouseUp() {
    state.isDragging = false;
    state.dragMode   = null;
  }

  function onMouseLeave() {
    state.hoverCell  = null;
    state.isDragging = false;
    state.dragMode   = null;
    render();
  }

  /* Touch support */
  function onTouchStart(e) { onMouseDown(e); }
  function onTouchMove(e)  { e.preventDefault(); onMouseMove(e); }
  function onTouchEnd()    { onMouseUp(); }

  function attachEvents() {
    canvas.addEventListener('mousedown',  onMouseDown);
    canvas.addEventListener('mousemove',  onMouseMove);
    canvas.addEventListener('mouseup',    onMouseUp);
    canvas.addEventListener('mouseleave', onMouseLeave);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove',  onTouchMove,  { passive: false });
    canvas.addEventListener('touchend',   onTouchEnd);

    // Prevent context menu on right-click over canvas
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  return { attachEvents };
})();


/* ═══════════════════════════════════════════════════════════
   6. UI CONTROLLER — DOM wiring and state → UI sync
   ═══════════════════════════════════════════════════════════ */
const UIController = (() => {

  /* ── Sidebar Controls ── */

  function bindControls() {
    const { state } = AppState;

    // Rows slider
    const rowsSlider = document.getElementById('rows-slider');
    const rowsVal    = document.getElementById('rows-val');
    rowsSlider.addEventListener('input', () => {
      state.rows    = +rowsSlider.value;
      rowsVal.textContent = state.rows;
      AppState.initGrid();
      updateStatsDisplay();
      CanvasRenderer.render();
      updateOutput();
    });

    // Cols slider
    const colsSlider = document.getElementById('cols-slider');
    const colsVal    = document.getElementById('cols-val');
    colsSlider.addEventListener('input', () => {
      state.cols    = +colsSlider.value;
      colsVal.textContent = state.cols;
      AppState.initGrid();
      updateStatsDisplay();
      CanvasRenderer.render();
      updateOutput();
    });

    // Scale slider
    const scaleSlider = document.getElementById('scale-slider');
    const scaleVal    = document.getElementById('scale-val');
    scaleSlider.addEventListener('input', () => {
      state.scale   = +scaleSlider.value;
      scaleVal.textContent = state.scale;
      updateOutput();
    });

    // Opacity slider
    const opacitySlider = document.getElementById('opacity-slider');
    const opacityVal    = document.getElementById('opacity-val');
    opacitySlider.addEventListener('input', () => {
      state.opacity = +opacitySlider.value / 100;
      opacityVal.textContent = opacitySlider.value + '%';
      CanvasRenderer.render();
    });

    // Grid toggle
    const gridToggle = document.getElementById('grid-toggle');
    gridToggle.addEventListener('change', () => {
      state.showGrid = gridToggle.checked;
      CanvasRenderer.render();
    });
  }

  /* ── Upload / File Handling ── */

  function bindFileInput() {
    const fileInput  = document.getElementById('file-input');
    const uploadZone = document.getElementById('upload-zone');
    const wrapper    = CanvasRenderer.canvas.parentElement;

    // Click to upload
    fileInput.addEventListener('change', e => {
      const file = e.target.files[0];
      if (file) loadImage(file);
    });

    // Drag-over the upload zone
    uploadZone.addEventListener('dragover', e => {
      e.preventDefault();
      uploadZone.classList.add('drag-over');
    });
    uploadZone.addEventListener('dragleave', () => {
      uploadZone.classList.remove('drag-over');
    });
    uploadZone.addEventListener('drop', e => {
      e.preventDefault();
      uploadZone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith('image/')) loadImage(file);
    });

    // Drag-over the entire canvas wrapper (for drag & drop from desktop)
    wrapper.addEventListener('dragover', e => {
      e.preventDefault();
      document.getElementById('drop-overlay').classList.add('active');
    });
    wrapper.addEventListener('dragleave', () => {
      document.getElementById('drop-overlay').classList.remove('active');
    });
    wrapper.addEventListener('drop', e => {
      e.preventDefault();
      document.getElementById('drop-overlay').classList.remove('active');
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith('image/')) loadImage(file);
    });
  }

  /**
   * Load an image file into AppState and trigger a re-render.
   * Also resets the grid.
   */
  function loadImage(file) {
    const { state } = AppState;
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      state.image     = img;
      state.imageFile = file;

      // Reset grid on new image
      AppState.initGrid();

      // Show canvas, hide empty state
      CanvasRenderer.canvas.hidden = false;
      document.getElementById('empty-state').hidden    = true;
      document.getElementById('canvas-toolbar').hidden = false;

      // Update filename display
      const fnEl = document.getElementById('upload-filename');
      fnEl.hidden = false;
      document.getElementById('filename-text').textContent = file.name;

      // Resize & render
      CanvasRenderer.resize();
      CanvasRenderer.render();
      updateStatsDisplay();
      updateOutput();

      showToast(`✓ Loaded: ${file.name}`, 'success');
    };

    img.onerror = () => {
      showToast('⚠ Failed to load image', 'error');
    };

    img.src = url;
  }

  /* ── Action Buttons ── */

  function bindButtons() {
    document.getElementById('btn-export-py').addEventListener('click', () => {
      ExportManager.downloadPython();
      showToast('✓ Downloaded obstaculos.py', 'success');
    });

    document.getElementById('btn-export-json').addEventListener('click', () => {
      ExportManager.downloadJSON();
      showToast('✓ Downloaded obstaculos.json', 'success');
    });

    document.getElementById('btn-copy').addEventListener('click', async () => {
      try {
        await ExportManager.copyToClipboard();
        showToast('✓ Copied to clipboard!', 'success');
      } catch {
        showToast('⚠ Clipboard access denied', 'error');
      }
    });

    document.getElementById('btn-clear').addEventListener('click', () => {
      AppState.clearAll();
      updateStatsDisplay();
      CanvasRenderer.render();
      updateOutput();
      showToast('Grid cleared', 'success');
    });
  }

  /* ── Output Tab Switching ── */

  function bindTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        document.getElementById('output-python').classList.toggle('hidden', tab !== 'python');
        document.getElementById('output-json').classList.toggle('hidden', tab !== 'json');
      });
    });
  }

  /* ── Update Routines ── */

  /** Call after any grid change to refresh stats, output, and obstacle list */
  function update() {
    updateStatsDisplay();
    updateOutput();
  }

  function updateStatsDisplay() {
    const { state, obstacleCount } = AppState;
    const total    = state.rows * state.cols;
    const obstacles = obstacleCount();
    const free     = total - obstacles;
    const pct      = total > 0 ? Math.round((obstacles / total) * 100) : 0;

    document.getElementById('stat-obstacles').textContent = obstacles;
    document.getElementById('stat-free').textContent      = free;
    document.getElementById('stat-total').textContent     = total;
    document.getElementById('stat-pct').textContent       = pct + '%';
    document.getElementById('progress-bar').style.width   = pct + '%';
  }

  function updateOutput() {
    const pyCode   = ExportManager.toPythonString();
    const jsonCode = ExportManager.toJSONString();

    // Syntax-highlighted Python output
    document.getElementById('code-python').innerHTML = syntaxHighlightPython(pyCode);

    // Simple JSON output
    document.getElementById('code-json').innerHTML = syntaxHighlightJSON(jsonCode);

    // Update obstacle list sidebar
    updateObstacleList();
  }

  function updateObstacleList() {
    const listEl   = document.getElementById('obstacle-list');
    const obstacles = CoordEngine.getObstacleCoords();

    if (obstacles.length === 0) {
      listEl.innerHTML = '<p class="list-empty">No obstacles marked yet</p>';
      return;
    }

    listEl.innerHTML = obstacles.map(o =>
      `<div class="obs-item">
        <span class="obs-dot"></span>
        <span>r${o.row} c${o.col}</span>
        <span class="obs-coords">x:(${o.x[0]},${o.x[1]}) y:(${o.y[0]},${o.y[1]})</span>
       </div>`
    ).join('');
  }

  /* ── Syntax Highlighting ── */

  function syntaxHighlightPython(code) {
    return code
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      // Comments
      .replace(/(#[^\n]*)/g, '<span class="code-comment">$1</span>')
      // Keywords
      .replace(/\b(OBSTACULOS|True|False|None)\b/g, '<span class="code-var">$1</span>')
      // Strings
      .replace(/(".*?")/g, '<span class="code-string">$1</span>')
      // Numbers
      .replace(/\b(\d+)\b/g, '<span class="code-number">$1</span>')
      // Punctuation
      .replace(/([{}\[\],])/g, '<span class="code-punct">$1</span>');
  }

  function syntaxHighlightJSON(code) {
    return code
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/(\/\/[^\n]*)/g, '<span class="code-comment">$1</span>')
      .replace(/("(?:x|y)")/g, '<span class="code-keyword">$1</span>')
      .replace(/\b(\d+)\b/g, '<span class="code-number">$1</span>')
      .replace(/([{}\[\],])/g, '<span class="code-punct">$1</span>');
  }

  /* ── Toast Notification ── */

  let toastTimer = null;

  function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className   = `toast toast-${type} show`;

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }

  /* ── Window resize handler ── */

  function bindResize() {
    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        CanvasRenderer.resize();
        CanvasRenderer.render();
      }, 120);
    });
  }

  return {
    bindControls,
    bindFileInput,
    bindButtons,
    bindTabs,
    bindResize,
    update,
    updateStatsDisplay,
    updateOutput,
    showToast,
  };
})();


/* ═══════════════════════════════════════════════════════════
   7. APP INIT — Bootstrap everything
   ═══════════════════════════════════════════════════════════ */
const App = (() => {

  function init() {
    // Initialize the grid with default dimensions
    AppState.initGrid();

    // Wire all UI controls
    UIController.bindControls();
    UIController.bindFileInput();
    UIController.bindButtons();
    UIController.bindTabs();
    UIController.bindResize();

    // Attach canvas mouse/touch events
    GridController.attachEvents();

    // Initial UI state
    UIController.updateStatsDisplay();
    UIController.updateOutput();

    console.log('%c🤖 RoboMap ready', 'color:#603e94;font-weight:bold;font-size:14px');
    console.log('%cUpload a field image and start mapping obstacles!',
      'color:#ff8c00;font-size:12px');
  }

  return { init };
})();

// Launch the application when DOM is ready
document.addEventListener('DOMContentLoaded', App.init);
