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
    icon: path.join(__dirname, 'assets', 'app-icon-256.png'),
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
      // Show toast first, THEN hide window after user can read it
      try { mainWindow.webContents.executeJavaScript(
        "var t=document.createElement('div');t.className='tray-toast';t.textContent='已隐藏到系统托盘，双击图标可重新打开';document.body.appendChild(t);setTimeout(function(){t.style.opacity=0;setTimeout(function(){t.remove();},600)},3500);"
      ); } catch {}
      setTimeout(() => { mainWindow.hide(); }, 700);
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

// IPC: export today's tasks as email-style HTML
const esc = (s) => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

ipcMain.handle('export:today', (_event, tasksJson, llmHtml) => {
  if (llmHtml) {
    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    const filePath = require('path').join(require('os').homedir(), 'Desktop', `今日进展_${dateStr}.html`);
    require('fs').writeFileSync(filePath, llmHtml, 'utf-8');
    return filePath;
  }
  const tasks = JSON.parse(tasksJson);
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const weekdays = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];

  const section = (t, i) => {
    const d = t.details ? JSON.parse(t.details) : {};
    const label = (k) => ({ completion:'完成情况', deliverables:'产出交付', issues:'遇到的问题', followUp:'后续跟进', notes:'自由备注' }[k] || k);
    const fields = ['completion','deliverables','issues','followUp','notes'];
    let html = `<tr><td style="padding:16px 0 0 0;"><p style="font-size:15px;font-weight:bold;color:#2C3E2D;margin:0;">任务${i}：${esc(t.title)}</p>`;
    const hasAny = fields.some(k => d[k]);
    if (hasAny) {
      html += '<table style="margin-top:8px;border-collapse:collapse;">';
      fields.forEach(k => {
        if (d[k]) html += `<tr><td style="padding:4px 0;font-size:12px;color:#6B7D6C;white-space:nowrap;vertical-align:top;padding-right:12px;">${label(k)}</td><td style="padding:4px 0;font-size:14px;color:#333;">${esc(d[k])}</td></tr>`;
      });
      html += '</table>';
    } else {
      html += '<p style="font-size:13px;color:#A0B0A1;margin:4px 0 0 0;">暂无详情</p>';
    }
    html += '</td></tr>';
    return html;
  };

  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>今日进展 - ${dateStr}</title></head>
<body style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#F5F9F5;padding:24px;color:#2C3E2D;">
<table style="max-width:640px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;width:100%;border-collapse:collapse;box-shadow:0 2px 8px rgba(0,0,0,0.06);">
<tr><td><h2 style="font-size:20px;font-weight:700;margin:0 0 4px 0;">今日进展</h2><p style="font-size:13px;color:#6B7D6C;margin:0 0 20px 0;">${dateStr} ${weekdays[now.getDay()]}</p></td></tr>
${tasks.map((t,i) => section(t,i+1)).join('')}
<tr><td style="padding-top:24px;border-top:1px solid #DDE8DC;margin-top:24px;"><p style="font-size:11px;color:#A0B0A1;margin:0;">由 TodoList 生成</p></td></tr>
</table></body></html>`;

  const os = require('os');
  const filePath = require('path').join(os.homedir(), 'Desktop', `今日进展_${dateStr}.html`);
  require('fs').writeFileSync(filePath, html, 'utf-8');
  return filePath;
});

ipcMain.handle('export:analysis', (_e, html) => {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1));
  const today = new Date(now);
  const mondayStr = `${weekStart.getFullYear()}-${String(weekStart.getMonth()+1).padStart(2,'0')}-${String(weekStart.getDate()).padStart(2,'0')}`;
  const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const filePath = require('path').join(require('os').homedir(), 'Desktop', `效率分析_${mondayStr}_~_${todayStr}.html`);
  require('fs').writeFileSync(filePath, html, 'utf-8');
  return filePath;
});

ipcMain.handle('export:week', (_event, tasksJson, llmHtml) => {
  if (llmHtml) {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1));
    const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth()+1).padStart(2,'0')}-${String(monday.getDate()).padStart(2,'0')}`;
    const filePath = require('path').join(require('os').homedir(), 'Desktop', `本周周报_${mondayStr}.html`);
    require('fs').writeFileSync(filePath, llmHtml, 'utf-8');
    return filePath;
  }
  const allTasks = JSON.parse(tasksJson);
  const now = new Date();
  const weekdays = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
  const dayOfWeek = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1));
  const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth()+1).padStart(2,'0')}-${String(monday.getDate()).padStart(2,'0')}`;
  const todayStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;

  const label = (k) => ({ completion:'完成情况', deliverables:'产出交付', issues:'遇到的问题', followUp:'后续跟进', notes:'自由备注' }[k] || k);
  const fields = ['completion','deliverables','issues','followUp','notes'];

  const dateSet = [...new Set(allTasks.map(t => t.date))].sort();
  const cards = dateSet.map(dateStr => {
    const tasks = allTasks.filter(t => t.date === dateStr);
    if (tasks.length === 0) return '';
    const d = new Date(dateStr + 'T00:00:00');
    const m = d.getMonth() + 1, day = d.getDate();
    let card = `<td style="width:290px;padding:0 6px 12px 6px;vertical-align:top;"><table style="width:100%;background:#fff;border-radius:10px;border:1px solid #E8F0E8;border-collapse:collapse;box-shadow:0 1px 3px rgba(44,62,45,0.05);"><tr><td style="padding:14px 16px 10px 16px;background:#F5FAF5;border-radius:10px 10px 0 0;border-bottom:1px solid #E8F0E8;"><p style="font-size:14px;font-weight:700;color:#2C3E2D;margin:0;">${m}月${day}日 ${weekdays[d.getDay()]}</p></td></tr>`;
    let taskIdx = 0;
    tasks.forEach(t => {
      taskIdx++;
      const detail = t.details ? JSON.parse(t.details) : {};
      card += `<tr><td style="padding:10px 16px;"><p style="font-size:13px;font-weight:bold;color:#2C3E2D;margin:0 0 4px 0;">任务${taskIdx}：${esc(t.title)}</p>`;
      const hasAny = fields.some(k => detail[k]);
      if (hasAny) {
        card += '<table style="border-collapse:collapse;">';
        fields.forEach(k => {
          if (detail[k]) card += `<tr><td style="padding:2px 0;font-size:11px;color:#8FA090;white-space:nowrap;vertical-align:top;padding-right:8px;">${label(k)}</td><td style="padding:2px 0;font-size:12px;color:#4A5A4B;">${esc(detail[k])}</td></tr>`;
        });
        card += '</table>';
      } else {
        card += '<p style="font-size:11px;color:#B0BEB0;margin:0;">暂无详情</p>';
      }
      card += '</td></tr>';
    });
    card += '</table></td>';
    return card;
  });

  // Arrange cards in rows of 2
  let cardBody = '';
  const visible = cards.filter(Boolean);
  for (let i = 0; i < visible.length; i += 2) {
    cardBody += '<tr>' + visible[i] + (visible[i+1] || '<td style="width:290px;"></td>') + '</tr>';
  }

  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>本周周报 - ${mondayStr}</title></head>
<body style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#F0F5F0;padding:24px;color:#2C3E2D;">
<table style="max-width:620px;margin:0 auto;border-collapse:collapse;">
<tr><td style="padding:0 0 20px 0;"><h2 style="font-size:20px;font-weight:700;margin:0;">本周周报</h2><p style="font-size:13px;color:#6B7D6C;margin:4px 0 0 0;">${mondayStr} ~ ${todayStr}</p></td></tr>
</table>
<table style="max-width:620px;margin:0 auto;border-collapse:collapse;">
${cardBody}
</table>
<table style="max-width:620px;margin:0 auto;border-collapse:collapse;">
<tr><td style="padding-top:20px;"><p style="font-size:11px;color:#A0B0A1;margin:0;">由 TodoList 生成</p></td></tr>
</table></body></html>`;

  const filePath = require('path').join(require('os').homedir(), 'Desktop', `本周周报_${mondayStr}.html`);
  require('fs').writeFileSync(filePath, html, 'utf-8');
  return filePath;
});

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

// ---- LLM ----
const LLM = require('./src/llm');

ipcMain.handle('llm:getSettings', () => store.getLLMSettings());
ipcMain.handle('llm:saveSettings', (_e, fields) => store.setLLMSettings(fields));

ipcMain.handle('llm:test', async (_e, url, key) => {
  const isAnthropic = (url || '').includes('/anthropic');
  return await LLM.testConnection(url, key, isAnthropic);
});

ipcMain.handle('llm:generate', async (_e, options) => {
  try {
    const s = store.getLLMSettings();
    const text = await LLM.chat(s.apiUrl, s.apiKey, options.systemPrompt, options.userContent, options.opts);
    return { ok: true, text };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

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
