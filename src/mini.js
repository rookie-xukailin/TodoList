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

// Drag logic — pointer capture prevents stuck-drag when mouse is released
// outside the mini window (the pointer is tiny so this is easy to trigger).
let dragging = false;
let dragSX = 0, dragSY = 0, dragBX = 0, dragBY = 0;
let _docMouseMove = null;
let _docMouseUp = null;
let _dragLostCapture = null;

dragHandle.addEventListener('mousedown', async (e) => {
  dragging = true;
  dragSX = e.screenX;
  dragSY = e.screenY;
  try {
    const b = await window.api.getMiniBounds();
    if (b) { dragBX = b.x; dragBY = b.y; }
  } catch {}
  try { dragHandle.setPointerCapture(e.pointerId || 0); } catch {}
  e.preventDefault();
  e.stopPropagation();
});

_dragLostCapture = () => { if (dragging) endDrag(dragSX, dragSY); };
dragHandle.addEventListener('lostpointercapture', _dragLostCapture);

function endDrag(screenX, screenY) {
  if (!dragging) return;
  dragging = false;
  miniApp.style.transform = '';
  const dx = screenX - dragSX;
  const dy = screenY - dragSY;
  if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
    window.api.getMiniBounds().then(b => {
      if (b) {
        window.api.setMiniBounds({
          x: dragBX + dx, y: dragBY + dy,
          width: b.width, height: b.height,
        }).catch(() => {});
      }
    }).catch(() => {});
  }
}

_docMouseMove = (e) => {
  if (!dragging) return;
  const dx = e.screenX - dragSX;
  const dy = e.screenY - dragSY;
  miniApp.style.transform = `translate(${dx}px, ${dy}px)`;
};
document.addEventListener('mousemove', _docMouseMove);

_docMouseUp = (e) => { endDrag(e.screenX, e.screenY); };
document.addEventListener('mouseup', _docMouseUp);

// Init
let _miniInterval = null;
let _isCleaningUp = false;
let _unsubscribeMigrated = null; // Cleanup function for IPC listener

function _cleanupMini() {
  if (_isCleaningUp) return;
  _isCleaningUp = true;
  // Reset drag state BEFORE removing listeners so any pending drag events
  // see dragging===false and bail; avoids racing with endDrag.
  dragging = false;
  try { miniApp.style.transform = ''; } catch {}
  if (_miniInterval) {
    clearInterval(_miniInterval);
    _miniInterval = null;
  }
  if (_docMouseMove) {
    try { document.removeEventListener('mousemove', _docMouseMove); } catch {}
    _docMouseMove = null;
  }
  if (_docMouseUp) {
    try { document.removeEventListener('mouseup', _docMouseUp); } catch {}
    _docMouseUp = null;
  }
  if (_dragLostCapture) {
    try { dragHandle.removeEventListener('lostpointercapture', _dragLostCapture); } catch {}
    _dragLostCapture = null;
  }
  if (typeof _unsubscribeMigrated === 'function') {
    try { _unsubscribeMigrated(); } catch {}
    _unsubscribeMigrated = null;
  }
}

(async () => {
  await initBounds();
  if (_isCleaningUp) return;
  await loadTasks();
  _miniInterval = setInterval(() => { loadTasks().catch(e => console.error('mini refresh failed:', e)); }, 10000);
})().catch(e => console.error('mini init failed:', e));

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
