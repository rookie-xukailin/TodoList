const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const Store = require('./src/store');

let mainWindow;
const store = new Store();

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'TodoList - 每日计划',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    backgroundColor: '#F0F7F0',
    show: false,
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());
}

// IPC Handlers - Tasks
ipcMain.handle('tasks:getByDate', (_event, date) => store.getTasksByDate(date));
ipcMain.handle('tasks:getRange', (_event, startDate, endDate) => store.getTasksInRange(startDate, endDate));
ipcMain.handle('tasks:add', (_event, task) => store.addTask(task));
ipcMain.handle('tasks:toggle', (_event, id) => store.toggleTask(id));
ipcMain.handle('tasks:delete', (_event, id) => store.deleteTask(id));
ipcMain.handle('tasks:getAllDates', () => store.getAllTaskDates());

// IPC Handlers - Summaries
ipcMain.handle('summaries:getAll', () => store.getSummaries());
ipcMain.handle('summaries:getLatest', () => store.getLatestSummary());
ipcMain.handle('summaries:add', (_event, summary) => store.addSummary(summary));
ipcMain.handle('summaries:hide', (_event, id) => store.hideSummary(id));
ipcMain.handle('summaries:show', (_event, id) => store.showSummary(id));

// IPC Handlers - Weekly check
ipcMain.handle('app:checkWeeklySummary', () => store.checkAndGenerateSummary());

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
