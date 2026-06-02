// Mini window logic
const miniApp = document.getElementById('mini-app');
const taskList = document.getElementById('miniTaskList');
const statsEl = document.getElementById('miniStats');
const dragHandle = document.getElementById('dragHandle');

let winBounds = null;

async function initBounds() {
  winBounds = await window.api.getMiniBounds();
}

function _progress(t) { return t.progress ?? (t.completed ? 100 : 0); }

async function loadTasks() {
  const tasks = await window.api.getTodayTasks();
  const completed = tasks.filter((t) => _progress(t) === 100).length;
  const total = tasks.length;

  if (total > 0) {
    statsEl.textContent = '完成 ' + completed + ' / ' + total;
  } else {
    statsEl.textContent = '';
  }

  if (total === 0) {
    taskList.innerHTML = '<div class="mini-empty">今日暂无计划</div>';
  } else {
    taskList.innerHTML = tasks
      .map((t) => {
        const prio = t.priority || 'P2';
        const pct = _progress(t);
        const doneClass = pct === 100 ? ' done' : '';
        const color = pct >= 100 ? '#4CAF50' : pct >= 60 ? '#8BC34A' : pct >= 30 ? '#FFC107' : pct >= 10 ? '#FF9800' : '#81D4FA';
        return `
      <div class="mini-task-item${doneClass}">
        <span class="mini-prio ${prio}">${prio}</span>
        <div class="mini-task-check">${pct === 100 ? '✓' : ''}</div>
        <span class="mini-task-text">${esc(t.title)}</span>
        <span class="mini-progress-text" style="color:${color}">${pct}%</span>
      </div>`;
      })
      .join('');
  }
}

function esc(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Hover: dimmed ↔ enhanced
miniApp.addEventListener('mouseenter', () => {
  miniApp.classList.remove('dimmed');
  miniApp.classList.add('enhanced');
});

miniApp.addEventListener('mouseleave', () => {
  miniApp.classList.add('dimmed');
  miniApp.classList.remove('enhanced');
});

// Double-click → restore main window
miniApp.addEventListener('dblclick', async (e) => {
  e.preventDefault();
  e.stopPropagation();
  await window.api.showMainWindow();
});

// Block single click / mousedown from doing anything (only dblclick counts)
miniApp.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
});

// Drag logic
let dragging = false;
let dragSX = 0, dragSY = 0, dragBX = 0, dragBY = 0;

dragHandle.addEventListener('mousedown', async (e) => {
  dragging = true;
  dragSX = e.screenX;
  dragSY = e.screenY;
  const b = await window.api.getMiniBounds();
  if (b) {
    dragBX = b.x;
    dragBY = b.y;
  }
  e.preventDefault();
  e.stopPropagation();
});

document.addEventListener('mousemove', (e) => {
  if (!dragging) return;
  const dx = e.screenX - dragSX;
  const dy = e.screenY - dragSY;
  miniApp.style.transform = `translate(${dx}px, ${dy}px)`;
});

document.addEventListener('mouseup', async (e) => {
  if (!dragging) return;
  dragging = false;
  miniApp.style.transform = '';
  const dx = e.screenX - dragSX;
  const dy = e.screenY - dragSY;
  const b = await window.api.getMiniBounds();
  if (b && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
    await window.api.setMiniBounds({
      x: dragBX + dx,
      y: dragBY + dy,
      width: b.width,
      height: b.height,
    });
  }
});

// Init
let _miniInterval = null;
let _isCleaningUp = false;
let _unsubscribeMigrated = null; // Cleanup function for IPC listener

function _cleanupMini() {
  if (_isCleaningUp) return;
  _isCleaningUp = true;
  if (_miniInterval) {
    clearInterval(_miniInterval);
    _miniInterval = null;
  }
  // Remove IPC listener so the wrapper in preload.js releases its reference
  if (typeof _unsubscribeMigrated === 'function') {
    try { _unsubscribeMigrated(); } catch {}
    _unsubscribeMigrated = null;
  }
}

(async () => {
  await initBounds();
  await loadTasks();
  _miniInterval = setInterval(loadTasks, 10000);
})();

// Expose for main process to force-refresh
window._refreshTasks = loadTasks;

// Listen for background-migration events from the main process
if (window.api && typeof window.api.onTasksMigrated === 'function') {
  try {
    _unsubscribeMigrated = window.api.onTasksMigrated((payload) => {
      if (payload && payload.count > 0) loadTasks();
    });
  } catch {}
}

// Cleanup on page unload (fires when BrowserWindow is destroyed/closed)
window.addEventListener('beforeunload', _cleanupMini);
// pagehide is the modern, more reliable event for browser/page lifecycle
window.addEventListener('pagehide', _cleanupMini);
