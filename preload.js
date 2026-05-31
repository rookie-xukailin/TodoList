const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Tasks
  getTasksByDate: (date) => ipcRenderer.invoke('tasks:getByDate', date),
  getTasksInRange: (startDate, endDate) => ipcRenderer.invoke('tasks:getRange', startDate, endDate),
  addTask: (task) => ipcRenderer.invoke('tasks:add', task),
  toggleTask: (id) => ipcRenderer.invoke('tasks:toggle', id),
  deleteTask: (id) => ipcRenderer.invoke('tasks:delete', id),
  getAllTaskDates: () => ipcRenderer.invoke('tasks:getAllDates'),

  // Summaries
  getSummaries: () => ipcRenderer.invoke('summaries:getAll'),
  getLatestSummary: () => ipcRenderer.invoke('summaries:getLatest'),
  addSummary: (summary) => ipcRenderer.invoke('summaries:add', summary),
  hideSummary: (id) => ipcRenderer.invoke('summaries:hide', id),
  showSummary: (id) => ipcRenderer.invoke('summaries:show', id),

  // App
  checkWeeklySummary: () => ipcRenderer.invoke('app:checkWeeklySummary'),

  // Background
  pickBackgroundImage: () => ipcRenderer.invoke('bg:pickImage'),
  getBackground: () => ipcRenderer.invoke('bg:get'),
  clearBackground: () => ipcRenderer.invoke('bg:clear'),
});
