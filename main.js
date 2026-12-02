const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, screen, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const Store = require('./src/store');

// ── Platform detection ──
const IS_MAC = process.platform === 'darwin';
const IS_WIN = process.platform === 'win32';

// Report directory helper:
// - macOS packaged: .app bundle is read-only → use userData (~/Library/...)
// - Windows/Linux packaged: install dir is writable → use exe directory
// - Dev mode: always use __dirname (project root)
function reportDir(type) {
  let base;
  if (!app.isPackaged) {
    base = __dirname;
  } else if (IS_MAC) {
    base = app.getPath('userData');
  } else {
    base = path.dirname(process.execPath);
  }
  const dir = path.join(base, 'Report', type);
  ensureDir(dir);
  return dir;
}
function ensureDir(dir) { if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); }

// ---- Single Instance Lock ----
const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (_closeHideTimer) { clearTimeout(_closeHideTimer); _closeHideTimer = null; }
    if (miniWindow && !miniWindow.isDestroyed()) miniWindow.hide();
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      _notifyMainWindowShown();
    }
  });
}

let mainWindow;
let miniWindow;
let tray;
// P1 fix: track the pending close-toast setTimeout so we can clear it on
// before-quit. Without this, force-quit immediately after pressing X leaves
// the timer running and the callback fires on a torn-down window.
let _closeHideTimer = null;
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
        if (_closeHideTimer) { clearTimeout(_closeHideTimer); _closeHideTimer = null; }
        if (miniWindow && !miniWindow.isDestroyed()) miniWindow.hide();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show();
          mainWindow.focus();
          _notifyMainWindowShown();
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
    if (_closeHideTimer) { clearTimeout(_closeHideTimer); _closeHideTimer = null; }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
      _notifyMainWindowShown();
    }
  });
}

// ---- Main Window ----
// Tell the renderer the main window became visible again, so it can check
// whether the day has rolled over while the app was hidden in the tray.
// (Closing the window only hides it; the renderer keeps its old date.)
function _notifyMainWindowShown() {
  if (mainWindow && !mainWindow.isDestroyed() &&
      mainWindow.webContents && !mainWindow.webContents.isDestroyed()) {
    try { mainWindow.webContents.send('window:shown'); } catch {}
  }
}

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

  // Covers every path that shows a hidden window (tray restore, activate,
  // app:showMain). Explicit calls above cover show() on an already-visible
  // window, where Electron does not emit 'show' again.
  mainWindow.on('show', _notifyMainWindowShown);

  // 关闭按钮 → 隐藏到托盘（不退出）
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      // Show toast first, THEN hide window after user can read it. Guard
      // the webContents call — the window can be torn down before the
      // microtask runs, leaving webContents detached.
      const win = mainWindow;
      try {
        if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
          win.webContents.executeJavaScript(
            "var t=document.createElement('div');t.className='tray-toast';t.textContent='已隐藏到系统托盘，双击图标可重新打开';document.body.appendChild(t);setTimeout(function(){t.style.opacity=0;setTimeout(function(){t.remove();},600)},3500);"
          );
        }
      } catch {}
      // Capture local ref so we don't act on a different window after re-create.
      // Track the timer so before-quit can cancel it; clear any prior pending
      // timer first (rapid close-then-close again would otherwise stack).
      if (_closeHideTimer) {
        try { clearTimeout(_closeHideTimer); } catch {}
        _closeHideTimer = null;
      }
      _closeHideTimer = setTimeout(() => {
        _closeHideTimer = null;
        try { if (win && !win.isDestroyed()) win.hide(); } catch {}
      }, 700);
    }
  });

  // 最小化 → 显示桌面小浮窗
  mainWindow.on('minimize', (event) => {
    event.preventDefault();
    if (_closeHideTimer) { clearTimeout(_closeHideTimer); _closeHideTimer = null; }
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
function getMiniWindowLevel() {
  // 'screen-saver' keeps the widget above full-screen apps on Windows.
  // 'floating' is the macOS equivalent for always-on-top behavior; it sits
  // above normal windows but below modal dialogs and the screensaver.
  if (IS_WIN) return 'screen-saver';
  if (IS_MAC) return 'floating';  // macOS: above normal windows, below screensaver
  return 'floating';              // Linux / other fallback
}

function createMiniWindow() {
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize;
  const w = 240, h = 320;

  const miniLevel = getMiniWindowLevel();

  miniWindow = new BrowserWindow({
    width: w,
    height: h,
    x: screenW - w - 12,
    y: Math.round((screenH - h) / 2),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    level: miniLevel,
    skipTaskbar: true,
    focusable: false,
    resizable: false,
    hasShadow: false,
    // macOS: transparent windows need a specific background color hint
    ...(IS_MAC ? { backgroundColor: '#00000000' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  miniWindow.loadFile(path.join(__dirname, 'src', 'mini.html'));

  // Windows: show on all virtual desktops + full-screen visible.
  // macOS: setVisibleOnAllWorkspaces is supported but has different semantics;
  // we use it on both platforms for consistency.
  try { miniWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch {}

  // Re-assert topmost after page finishes loading (some platforms reset it).
  const win = miniWindow;
  const onFinishLoad = () => {
    try {
      if (win && !win.isDestroyed()) {
        win.setAlwaysOnTop(true, miniLevel);
        win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        // macOS: forcibly re-raise the window level after load
        if (IS_MAC) {
          win.setAlwaysOnTop(true, 'floating');
        }
      }
    } catch {}
  };
  win.webContents.on('did-finish-load', onFinishLoad);

  // Periodically re-assert topmost (some apps steal focus/layer).
  // macOS Spaces changes and full-screen transitions can reset window levels.
  const topmostInterval = setInterval(() => {
    try {
      if (win && !win.isDestroyed()) {
        win.setAlwaysOnTop(true, miniLevel);
      } else {
        clearInterval(topmostInterval);
      }
    } catch { clearInterval(topmostInterval); }
  }, 30000); // every 30 seconds

  win.on('closed', () => {
    clearInterval(topmostInterval);
    try { win.webContents.removeListener('did-finish-load', onFinishLoad); } catch {}
    if (miniWindow === win) {
      miniWindow = null;
    }
  });
}

// ---- Daily Migration Scheduler ----
// Runs in main process so migration happens even when the renderer hasn't
// started yet (e.g. user only opens the mini widget, or the app sits in the
// tray overnight). Uses a two-pronged approach:
//   1. A setInterval that checks every minute.
//   2. A targeted setTimeout that fires exactly at 8:00:30 local time.
// This dual approach ensures we don't miss the 8am window even if the main
// thread is briefly blocked right at 8:00.
let _migrateCheckInterval = null;
let _migrateTargetTimer = null;
let _migratedToday = ''; // YYYY-MM-DD of last successful migration

function _toLocalDateStr(d) {
  const y = String(d.getFullYear()).padStart(4, '0');
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function _scheduleNext8amCheck() {
  // Clear any previously scheduled target timer
  if (_migrateTargetTimer) {
    clearTimeout(_migrateTargetTimer);
    _migrateTargetTimer = null;
  }

  const now = new Date();
  const target = new Date(now);
  target.setHours(8, 0, 30, 0); // 8:00:30 AM today

  // If 8:00:30 has already passed today, schedule for tomorrow
  if (target <= now) {
    target.setDate(target.getDate() + 1);
  }

  const msUntilTarget = target.getTime() - now.getTime();
  _migrateTargetTimer = setTimeout(() => {
    _migrateTargetTimer = null;
    _checkAndMigrate();
    // Schedule the next day's 8am check after this one fires
    _scheduleNext8amCheck();
  }, msUntilTarget);
}

function _performMigration() {
  const now = new Date();
  const today = _toLocalDateStr(now);

  // Reset migration flag if the day has changed since last migration
  if (_migratedToday && _migratedToday !== today) {
    _migratedToday = '';
  }
  if (_migratedToday === today) return 0; // Already migrated today

  let count = 0;
  try {
    count = store.migrateUnfinishedTasks(now);
    _migratedToday = today;
  } catch (e) {
    console.error('Migration failed:', e && e.message);
    return 0;
  }

  // Always notify once per day, even when count is 0. The renderer relies on
  // this event to learn the date has rolled over (a long-lived window may
  // still be showing yesterday's page); it only shows the migration toast
  // when count > 0.
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents && !mainWindow.webContents.isDestroyed()) {
    try { mainWindow.webContents.send('tasks:migrated', { count, today }); } catch {}
  }
  // Notify mini window (if alive) to refresh
  if (miniWindow && !miniWindow.isDestroyed() && miniWindow.webContents && !miniWindow.webContents.isDestroyed()) {
    try { miniWindow.webContents.send('tasks:migrated', { count, today }); } catch {}
  }
  return count;
}

function _checkAndMigrate() {
  try {
    const now = new Date();
    if (now.getHours() < 8) return; // Only after 8:00 local time
    _performMigration();
  } catch (e) { console.error('Migration check failed:', e && e.message); }
}

function startMigrateScheduler() {
  if (_migrateCheckInterval) return;

  // 1. Per-minute polling as a safety net
  _migrateCheckInterval = setInterval(_checkAndMigrate, 60 * 1000);

  // 2. Targeted timer that fires precisely at 8:00:30 each day
  _scheduleNext8amCheck();

  // 3. Run immediately on startup (handles case where app was launched after 8am)
  try {
    const now = new Date();
    if (now.getHours() >= 8) _performMigration();
  } catch (e) { console.error('Startup migration failed:', e); }
}

function stopMigrateScheduler() {
  if (_migrateCheckInterval) {
    clearInterval(_migrateCheckInterval);
    _migrateCheckInterval = null;
  }
  if (_migrateTargetTimer) {
    clearTimeout(_migrateTargetTimer);
    _migrateTargetTimer = null;
  }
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
const safeParseJSON = (s) => { try { return JSON.parse(s); } catch { return {}; } };
const esc = (s) => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

// === Export helpers ===
ipcMain.handle('export:today', (_e, tasksJson, llmHtml) => {
  const now = new Date(); const dateStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const dir = reportDir('日报'); ensureDir(dir);
  const filePath = path.join(dir, `今日进展_${dateStr}.html`);
  if (llmHtml) { fs.writeFileSync(filePath, llmHtml, 'utf-8'); return filePath; }

  const tasks = JSON.parse(tasksJson);
  const weekdays = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
  const section = (t, i) => {
    const d = t.details ? safeParseJSON(t.details) : {};
    const lb = k => ({ completion:'完成情况',deliverables:'产出交付',issues:'遇到的问题',followUp:'后续跟进',notes:'自由备注' }[k]||k);
    const f = ['completion','deliverables','issues','followUp','notes'];
    let h = `<tr><td style="padding:16px 0 0 0;"><p style="font-size:15px;font-weight:bold;color:#2C3E2D;margin:0;">任务${i}：${esc(t.title)}</p>`;
    if (f.some(k=>d[k])) { h+='<table style="margin-top:8px;border-collapse:collapse;">'; f.forEach(k=>{if(d[k])h+=`<tr><td style="padding:4px 0;font-size:12px;color:#6B7D6C;padding-right:12px;">${lb(k)}</td><td style="padding:4px 0;font-size:14px;color:#333;">${esc(d[k])}</td></tr>`}); h+='</table>'; }
    else h+='<p style="font-size:13px;color:#A0B0A1;margin:4px 0 0 0;">暂无详情</p>';
    return h+'</td></tr>';
  };
  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>今日进展 - ${dateStr}</title></head><body style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#F5F9F5;padding:24px;color:#2C3E2D;"><table style="max-width:640px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;width:100%;border-collapse:collapse;box-shadow:0 2px 8px rgba(0,0,0,0.06);"><tr><td><h2 style="font-size:20px;font-weight:700;margin:0 0 4px 0;">今日进展</h2><p style="font-size:13px;color:#6B7D6C;margin:0 0 20px 0;">${dateStr} ${weekdays[now.getDay()]}</p></td></tr>${tasks.map((t,i)=>section(t,i+1)).join('')}<tr><td style="padding-top:24px;border-top:1px solid #DDE8DC;"><p style="font-size:11px;color:#A0B0A1;margin:0;">由 TodoList 生成</p></td></tr></table></body></html>`;
  fs.writeFileSync(filePath, html, 'utf-8'); return filePath;
});

ipcMain.handle('export:analysis', (_e, html) => {
  const now = new Date(); const dw = now.getDay();
  const ws = new Date(now); ws.setDate(now.getDate()-dw+(dw===0?-6:1));
  const ms = `${ws.getFullYear()}-${String(ws.getMonth()+1).padStart(2,'0')}-${String(ws.getDate()).padStart(2,'0')}`;
  const ts = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const dir = reportDir('总结'); ensureDir(dir);
  const filePath = path.join(dir, `效率分析_${ms}_~_${ts}.html`);
  fs.writeFileSync(filePath, html, 'utf-8'); return filePath;
});

ipcMain.handle('export:week', (_e, tasksJson, llmHtml) => {
  const now = new Date(); const dw = now.getDay();
  const monday = new Date(now); monday.setDate(now.getDate()-dw+(dw===0?-6:1));
  const ms = `${monday.getFullYear()}-${String(monday.getMonth()+1).padStart(2,'0')}-${String(monday.getDate()).padStart(2,'0')}`;
  const ts = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const dir = reportDir('周报'); ensureDir(dir);
  const filePath = path.join(dir, `本周周报_${ms}.html`);
  if (llmHtml) { fs.writeFileSync(filePath, llmHtml, 'utf-8'); return filePath; }

  const allTasks = JSON.parse(tasksJson);
  const weekdays = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
  const lb = k => ({ completion:'完成情况',deliverables:'产出交付',issues:'遇到的问题',followUp:'后续跟进',notes:'自由备注' }[k]||k);
  const flds = ['completion','deliverables','issues','followUp','notes'];
  const dateSet = [...new Set(allTasks.map(t=>t.date))].sort();
  const cards = dateSet.map(ds=>{
    const tks = allTasks.filter(t=>t.date===ds); if(tks.length===0)return'';
    const d=new Date(ds+'T00:00:00'); const m=d.getMonth()+1,day=d.getDate();
    let c=`<td style="width:290px;padding:0 6px 12px 6px;vertical-align:top;"><table style="width:100%;background:#fff;border-radius:10px;border:1px solid #E8F0E8;border-collapse:collapse;box-shadow:0 1px 3px rgba(44,62,45,0.05);"><tr><td style="padding:14px 16px 10px 16px;background:#F5FAF5;border-radius:10px 10px 0 0;border-bottom:1px solid #E8F0E8;"><p style="font-size:14px;font-weight:700;color:#2C3E2D;margin:0;">${m}月${day}日 ${weekdays[d.getDay()]}</p></td></tr>`;
    let ti=0; tks.forEach(t=>{ ti++;
      const dt=t.details?safeParseJSON(t.details):{};
      c+=`<tr><td style="padding:10px 16px;"><p style="font-size:13px;font-weight:bold;color:#2C3E2D;margin:0 0 4px 0;">任务${ti}：${esc(t.title)}</p>`;
      if(flds.some(k=>dt[k])){c+='<table style="border-collapse:collapse;">';flds.forEach(k=>{if(dt[k])c+=`<tr><td style="padding:2px 0;font-size:11px;color:#8FA090;padding-right:8px;">${lb(k)}</td><td style="padding:2px 0;font-size:12px;color:#4A5A4B;">${esc(dt[k])}</td></tr>`});c+='</table>';}
      else c+='<p style="font-size:11px;color:#B0BEB0;margin:0;">暂无详情</p>';
      c+='</td></tr>';
    });
    return c+'</table></td>';
  });
  let cb='';const v=cards.filter(Boolean);
  for(let i=0;i<v.length;i+=2)cb+='<tr>'+v[i]+(v[i+1]||'<td style="width:290px;"></td>')+'</tr>';
  const html=`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>本周周报 - ${ms}</title></head><body style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#F0F5F0;padding:24px;color:#2C3E2D;"><table style="max-width:620px;margin:0 auto;border-collapse:collapse;"><tr><td style="padding:0 0 20px 0;"><h2 style="font-size:20px;font-weight:700;margin:0;">本周周报</h2><p style="font-size:13px;color:#6B7D6C;margin:4px 0 0 0;">${ms} ~ ${ts}</p></td></tr></table><table style="max-width:620px;margin:0 auto;border-collapse:collapse;">${cb}</table><table style="max-width:620px;margin:0 auto;border-collapse:collapse;"><tr><td style="padding-top:20px;"><p style="font-size:11px;color:#A0B0A1;margin:0;">由 TodoList 生成</p></td></tr></table></body></html>`;
  fs.writeFileSync(filePath, html, 'utf-8'); return filePath;
});

// IPC: list report files for summary panel
ipcMain.handle('report:open', (_e, type, name) => {
  const typeMap = { '分析': '总结', '周报': '周报', '日报': '日报' };
  const dir = typeMap[type] || type;
  const filePath = path.join(reportDir(dir), name);
  if (fs.existsSync(filePath)) {
    require('electron').shell.openPath(filePath).catch(err => console.error('Failed to open report:', err));
  }
});

ipcMain.handle('report:list', () => {
  const result = { daily: [], weekly: [], analysis: [] };
  ['周报','日报','总结'].forEach(t => {
    const d = reportDir(t); const key = t==='周报'?'weekly':t==='日报'?'daily':'analysis';
    if (fs.existsSync(d)) {
      result[key] = fs.readdirSync(d).filter(f=>f.endsWith('.html')).sort().reverse().slice(0,5);
    }
  });
  return result;
});

// IPC: restore main window from mini
ipcMain.handle('app:showMain', () => {
  if (_closeHideTimer) { clearTimeout(_closeHideTimer); _closeHideTimer = null; }
  if (miniWindow && !miniWindow.isDestroyed()) {
    miniWindow.hide();
  }
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
    mainWindow.restore();
    _notifyMainWindowShown();
  }
});

// IPC: mini window position
ipcMain.handle('mini:getBounds', () => {
  if (miniWindow && !miniWindow.isDestroyed()) {
    try {
      const b = miniWindow.getBounds();
      // Defensive: only return plain numeric values
      if (b && Number.isFinite(b.x) && Number.isFinite(b.y) &&
          Number.isFinite(b.width) && Number.isFinite(b.height)) {
        return { x: b.x, y: b.y, width: b.width, height: b.height };
      }
    } catch {}
  }
  return null;
});

ipcMain.handle('mini:setBounds', (_event, bounds) => {
  if (miniWindow && !miniWindow.isDestroyed() && bounds && typeof bounds === 'object') {
    // Validate the incoming bounds to avoid bad values that could move the
    // window off-screen, NaN values, etc. The renderer normally sends only
    // numeric fields, but we guard defensively.
    const x = Number(bounds.x), y = Number(bounds.y);
    const w = Number(bounds.width), h = Number(bounds.height);
    if (![x, y, w, h].every(n => Number.isFinite(n))) return;
    if (w < 50 || w > 4000 || h < 50 || h > 4000) return;
    miniWindow.setBounds({ x, y, width: w, height: h });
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
    // Reject anything larger than 25 MB to avoid loading huge files into memory
    // and a data URL that the renderer can't realistically use as a background.
    const MAX_BG_BYTES = 25 * 1024 * 1024;
    const stat = fs.statSync(filePath);
    if (stat.size > MAX_BG_BYTES) {
      return { error: '图片太大(>25MB), 请选择更小的图片' };
    }
    // Use async read to avoid blocking the main/UI thread on large files
    // (the 25MB cap helps but a cap-near file still freezes the UI for ~1s).
    const buf = await fs.promises.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase().replace('.', '');
    const mime = ext === 'jpg' ? 'jpeg' : ext;
    const dataUrl = `data:image/${mime};base64,${buf.toString('base64')}`;
    return { dataUrl };
  } catch {
    return { error: '读取图片失败' };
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
    console.error('[llm:generate] url:', (s.apiUrl || '').substring(0, 80));
    console.error('[llm:generate] keyLen:', (s.apiKey || '').length);
    console.error('[llm:generate] systemPromptLen:', (options.systemPrompt || '').length);
    console.error('[llm:generate] userContentLen:', (options.userContent || '').length);
    console.error('[llm:generate] opts:', JSON.stringify(options.opts || {}));
    const text = await LLM.chat(s.apiUrl, s.apiKey, options.systemPrompt, options.userContent, options.opts);
    console.error('[llm:generate] OK, textLen:', (text || '').length);
    return { ok: true, text };
  } catch (e) {
    console.error('[llm:generate] ERROR:', e && e.message, e && e.stack);
    return { ok: false, error: e.message };
  }
});

// ---- App Lifecycle ----
app.whenReady().then(() => {
  setupTray();
  createWindow();
  startMigrateScheduler();

  // macOS: set up the application menu (required for Cmd+Q, Cmd+C, etc.)
  if (IS_MAC) {
    const appMenu = Menu.buildFromTemplate([
      {
        label: app.getName(),
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          { role: 'services' },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { role: 'quit' },
        ],
      },
      {
        label: 'Edit',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' },
        ],
      },
      {
        label: 'Window',
        submenu: [
          { role: 'minimize' },
          { role: 'zoom' },
          { role: 'close' },
        ],
      },
    ]);
    Menu.setApplicationMenu(appMenu);
  }
});

// macOS: when all windows are closed, keep the app running in the dock
// (standard macOS behavior). The tray still provides access.
// On Windows/Linux: the tray keeps the app alive by default.
app.on('window-all-closed', () => {
  // Don't quit — tray mode keeps the app alive on all platforms
});

// macOS Dock click → restore / recreate main window
app.on('activate', () => {
  if (_closeHideTimer) { clearTimeout(_closeHideTimer); _closeHideTimer = null; }
  if (miniWindow && !miniWindow.isDestroyed()) miniWindow.hide();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    _notifyMainWindowShown();
  } else if (BrowserWindow.getAllWindows().length === 0) {
    // macOS: re-create the main window if it was closed
    createWindow();
  } else {
    // Fallback: focus any existing window
    const wins = BrowserWindow.getAllWindows();
    if (wins.length > 0) {
      wins[0].show();
      wins[0].focus();
    }
  }
});

// 确保退出时清理 — before-quit 在所有平台上始终触发
app.on('before-quit', () => {
  app.isQuitting = true;
  stopMigrateScheduler();
  if (_closeHideTimer) {
    try { clearTimeout(_closeHideTimer); } catch {}
    _closeHideTimer = null;
  }
  // Destroy tray to prevent ghost icon lingering in the notification area
  if (tray) { try { tray.destroy(); } catch {} tray = null; }
});
