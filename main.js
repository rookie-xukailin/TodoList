const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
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

// IPC Handlers - Background
ipcMain.handle('bg:pickImage', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择背景图片',
    filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'bmp', 'gif', 'webp'] }],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  try {
    const buf = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase().replace('.', '');
    const mime = ext === 'jpg' ? 'jpeg' : ext;
    const dataUrl = `data:image/${mime};base64,${buf.toString('base64')}`;
    return dataUrl;
  } catch {
    return null;
  }
});

ipcMain.handle('bg:save', (_event, dataUrl) => store.setBackground(dataUrl));
ipcMain.handle('bg:get', () => store.getBackground());
ipcMain.handle('bg:clear', () => store.clearBackground());
ipcMain.handle('bg:getOpacity', () => store.getOpacity());
ipcMain.handle('bg:setOpacity', (_event, value) => store.setOpacity(value));

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
