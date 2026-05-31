const { app, BrowserWindow, ipcMain, dialog, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const Store = require('./src/store');

let mainWindow;
let miniWindow;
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

  // Minimize → show mini window
  mainWindow.on('minimize', (e) => {
    e.preventDefault();
    mainWindow.hide();
    if (!miniWindow || miniWindow.isDestroyed()) {
      createMiniWindow();
    } else {
      miniWindow.show();
      try { miniWindow.webContents.executeJavaScript('window._refreshTasks && window._refreshTasks()'); } catch {}
    }
  });
}

function createMiniWindow() {
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize;
  const w = 240, h = 320;

  miniWindow = new BrowserWindow({
    width: w,
    height: h,
    x: screenW - w - 12,
    y: Math.round((screenH - h) / 2),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    resizable: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  miniWindow.loadFile(path.join(__dirname, 'src', 'mini.html'));
  miniWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // Double-click on mini → restore main window
  miniWindow.on('show', () => {
    if (mainWindow) mainWindow.hide();
  });
}

// IPC: restore main window from mini
ipcMain.handle('app:showMain', () => {
  if (miniWindow && !miniWindow.isDestroyed()) {
    miniWindow.hide();
  }
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
    mainWindow.restore();
  }
});

// IPC: mini window position
ipcMain.handle('mini:getBounds', () => {
  if (miniWindow && !miniWindow.isDestroyed()) {
    return miniWindow.getBounds();
  }
  return null;
});

ipcMain.handle('mini:setBounds', (_event, bounds) => {
  if (miniWindow && !miniWindow.isDestroyed()) {
    miniWindow.setBounds(bounds);
  }
});

// IPC: get today's tasks for mini window
function todayLocalStr() {
  const d = new Date();
  const y = String(d.getFullYear()).padStart(4, '0');
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

ipcMain.handle('mini:getTodayTasks', () => {
  const tasks = store.getTasksByDate(todayLocalStr());
  return tasks;
});

// IPC Handlers - Tasks
ipcMain.handle('tasks:getByDate', (_event, date) => store.getTasksByDate(date));
ipcMain.handle('tasks:getRange', (_event, startDate, endDate) => store.getTasksInRange(startDate, endDate));
ipcMain.handle('tasks:add', (_event, task) => store.addTask(task));
ipcMain.handle('tasks:toggle', (_event, id) => store.toggleTask(id));
ipcMain.handle('tasks:setProgress', (_event, id, progress) => store.setProgress(id, progress));
ipcMain.handle('tasks:delete', (_event, id) => store.deleteTask(id));
ipcMain.handle('tasks:getAllDates', () => store.getAllTaskDates());
ipcMain.handle('tasks:migrate', () => store.migrateUnfinishedTasks());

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
