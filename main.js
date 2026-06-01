const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, screen, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const Store = require('./src/store');

// ---- Single Instance Lock ----
const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

let mainWindow;
let miniWindow;
let tray;
const store = new Store();

// ---- Tray Icon ----
// 32x32 蓝色清单风格图标
function createTrayIcon() {
  const size = 32;
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2, cy = size / 2, r = size / 2 - 1;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const dx = x - cx, dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= r) {
        // 蓝色渐变圆形背景 (中心深蓝→边缘浅蓝)
        const t = dist / r;
        buf[i]   = Math.round(230 - 40 * t);  // B (中心230→边缘190)
        buf[i+1] = Math.round(140 + 30 * t);  // G (中心140→边缘170)
        buf[i+2] = Math.round(50 + 30 * t);   // R (中心50→边缘80，保持低红=蓝调)
        buf[i+3] = 255;
      } else {
        // 透明
        buf[i] = buf[i+1] = buf[i+2] = buf[i+3] = 0;
      }
    }
  }

  // 绘制白色勾号 (checkmark)
  function drawPixel(px, py) {
    if (px >= 0 && px < size && py >= 0 && py < size) {
      const idx = (Math.round(py) * size + Math.round(px)) * 4;
      if (buf[idx+3] > 0) { // only on non-transparent
        buf[idx] = buf[idx+1] = buf[idx+2] = 255;
      }
    }
  }

  // Checkmark path: start at roughly (10, 16), bend to (14, 22), end at (23, 11)
  const check = [
    [10, 16], [11, 16], [12, 18], [13, 20], [14, 22], [15, 21],
    [16, 19], [17, 17], [18, 16], [19, 14], [20, 13], [21, 12], [22, 11], [23, 10],
  ];
  // Thicken the checkmark
  for (const [cx, cy] of check) {
    drawPixel(cx, cy);
    drawPixel(cx, cy-1);
    drawPixel(cx-1, cy);
  }

  return nativeImage.createFromBuffer(buf, { width: size, height: size });
}

function setupTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('TodoList - 每日计划');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示主窗口',
      click: () => {
        if (miniWindow && !miniWindow.isDestroyed()) miniWindow.hide();
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  // 双击托盘图标 → 显示主窗口
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

// ---- Main Window ----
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
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  // 关闭按钮 → 隐藏到托盘（不退出）
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  // 最小化 → 显示桌面小浮窗
  mainWindow.on('minimize', (event) => {
    event.preventDefault();
    mainWindow.hide();
    if (!miniWindow || miniWindow.isDestroyed()) {
      createMiniWindow();
    } else {
      miniWindow.show();
      try { miniWindow.webContents.executeJavaScript('window._refreshTasks && window._refreshTasks()'); } catch {}
    }
  });
}

// ---- Mini Window (desktop floating widget) ----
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
}

// ---- IPC Handlers ----
ipcMain.handle('tasks:getByDate', (_event, date) => store.getTasksByDate(date));
ipcMain.handle('tasks:getRange', (_event, startDate, endDate) => store.getTasksInRange(startDate, endDate));
ipcMain.handle('tasks:add', (_event, task) => store.addTask(task));
ipcMain.handle('tasks:toggle', (_event, id) => store.toggleTask(id));
ipcMain.handle('tasks:setProgress', (_event, id, progress) => store.setProgress(id, progress));
ipcMain.handle('tasks:delete', (_event, id) => store.deleteTask(id));
ipcMain.handle('tasks:update', (_event, id, fields) => store.updateTask(id, fields));
ipcMain.handle('tasks:getAllDates', () => store.getAllTaskDates());
ipcMain.handle('tasks:migrate', () => store.migrateUnfinishedTasks());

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

ipcMain.handle('summaries:getAll', () => store.getSummaries());
ipcMain.handle('summaries:getLatest', () => store.getLatestSummary());
ipcMain.handle('summaries:add', (_event, summary) => store.addSummary(summary));
ipcMain.handle('summaries:hide', (_event, id) => store.hideSummary(id));
ipcMain.handle('summaries:show', (_event, id) => store.showSummary(id));

ipcMain.handle('app:checkWeeklySummary', () => store.checkAndGenerateSummary());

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

// ---- App Lifecycle ----
app.whenReady().then(() => {
  setupTray();
  createWindow();
});

// 全部窗口关闭 + 非退出状态 → 不退出（托盘模式）
app.on('window-all-closed', (event) => {
  // 托盘模式下不退出
});

// macOS dock 点击恢复窗口
app.on('activate', () => {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  }
});

// 确保退出时清理
app.on('before-quit', () => {
  app.isQuitting = true;
});
