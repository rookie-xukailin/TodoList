const { contextBridge, ipcRenderer } = require('electron');

// Clean up any listeners left over from a previous page load (page reload
// preserves the ipcRenderer EventEmitter but recreates the JS context).
for (const ch of (ipcRenderer.eventNames ? ipcRenderer.eventNames() : [])) {
  try { ipcRenderer.removeAllListeners(ch); } catch {}
}

// One-time subscribers that hand a cleanup function back to the renderer.
const _subscriptions = new Map();

function _makeOn(channel, cleanupKey) {
  return (handler) => {
    const wrapped = (_event, payload) => {
      try { handler(payload); } catch (e) { console.error('IPC handler error:', channel, e); }
    };
    ipcRenderer.on(channel, wrapped);
    if (!_subscriptions.has(cleanupKey)) _subscriptions.set(cleanupKey, []);
    _subscriptions.get(cleanupKey).push({ channel, wrapped });
    return () => {
      try { ipcRenderer.removeListener(channel, wrapped); } catch {}
      const list = _subscriptions.get(cleanupKey);
      if (list) {
        const i = list.findIndex(e => e.channel === channel && e.wrapped === wrapped);
        if (i !== -1) list.splice(i, 1);
        if (list.length === 0) _subscriptions.delete(cleanupKey);
      }
    };
  };
}

// IPC invoke wrapper with timeout to prevent permanent UI freeze if the
// main process crashes or hangs mid-request.
function _invoke(channel, timeoutMs, ...args) {
  return Promise.race([
    ipcRenderer.invoke(channel, ...args),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('IPC timeout')), timeoutMs)
    ),
  ]);
}

contextBridge.exposeInMainWorld('api', {
  // Tasks
  getTasksByDate: (date) => ipcRenderer.invoke('tasks:getByDate', date),
  getTasksInRange: (startDate, endDate) => ipcRenderer.invoke('tasks:getRange', startDate, endDate),
  addTask: (task) => ipcRenderer.invoke('tasks:add', task),
  toggleTask: (id) => ipcRenderer.invoke('tasks:toggle', id),
  setProgress: (id, progress) => ipcRenderer.invoke('tasks:setProgress', id, progress),
  deleteTask: (id) => ipcRenderer.invoke('tasks:delete', id),
  updateTask: (id, fields) => ipcRenderer.invoke('tasks:update', id, fields),
  migrateTasks: () => ipcRenderer.invoke('tasks:migrate'),
  onTasksMigrated: _makeOn('tasks:migrated', 'tasksMigrated'),
  onWindowShown: _makeOn('window:shown', 'windowShown'),
  exportToday: (tasks, llmHtml) => ipcRenderer.invoke('export:today', JSON.stringify(tasks), llmHtml || null),
  exportWeek: (tasks, llmHtml) => ipcRenderer.invoke('export:week', JSON.stringify(tasks), llmHtml || null),
  exportAnalysis: (html) => ipcRenderer.invoke('export:analysis', html),
  getAllTaskDates: () => ipcRenderer.invoke('tasks:getAllDates'),

  // Summaries
  getSummaries: () => ipcRenderer.invoke('summaries:getAll'),
  hideSummary: (id) => ipcRenderer.invoke('summaries:hide', id),
  showSummary: (id) => ipcRenderer.invoke('summaries:show', id),

  // App
  checkWeeklySummary: () => ipcRenderer.invoke('app:checkWeeklySummary'),
  showMainWindow: () => ipcRenderer.invoke('app:showMain'),
  getMiniBounds: () => ipcRenderer.invoke('mini:getBounds'),
  setMiniBounds: (bounds) => ipcRenderer.invoke('mini:setBounds', bounds),
  getTodayTasks: () => ipcRenderer.invoke('mini:getTodayTasks'),

  // Background
  pickBackgroundImage: () => ipcRenderer.invoke('bg:pickImage'),
  saveBackground: (dataUrl) => ipcRenderer.invoke('bg:save', dataUrl),
  getBackground: () => ipcRenderer.invoke('bg:get'),
  clearBackground: () => ipcRenderer.invoke('bg:clear'),
  getOpacity: () => ipcRenderer.invoke('bg:getOpacity'),
  setOpacity: (value) => ipcRenderer.invoke('bg:setOpacity', value),

  // LLM
  llmGetSettings: () => ipcRenderer.invoke('llm:getSettings'),
  llmSaveSettings: (fields) => ipcRenderer.invoke('llm:saveSettings', fields),
  llmTest: (url, key) => ipcRenderer.invoke('llm:test', url, key),
  llmGenerate: (options) => ipcRenderer.invoke('llm:generate', options),
  listReports: () => ipcRenderer.invoke('report:list'),
  openReport: (type, name) => ipcRenderer.invoke('report:open', type, name),
});
