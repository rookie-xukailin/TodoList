// Main renderer - wires everything together

// Main renderer - wires everything together

function todayLocalStr() {
  const d = new Date();
  const y = String(d.getFullYear()).padStart(4, '0');
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function init() {
  // Elements
  const calendarEl = document.getElementById('calendar');
  const taskListEl = document.getElementById('taskList');
  const statsBar = document.getElementById('statsBar');
  const dateTextEl = document.getElementById('selectedDateText');
  const weekdayEl = document.getElementById('selectedWeekday');
  const taskInput = document.getElementById('taskInput');
  const addBtn = document.getElementById('addBtn');
  const addTaskArea = document.querySelector('.add-task-area');
  const summaryContent = document.getElementById('summaryContent');
  const historyList = document.getElementById('historyList');
  const toggleHistoryBtn = document.getElementById('toggleHistoryBtn');

  const today = todayLocalStr();
  let _isExporting = false; // Export mutex: prevent concurrent progress-bar races

  // Format date display
  function formatDateHeader(dateStr) {
    const parts = dateStr.split('-');
    const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const month = d.getMonth() + 1;
    const day = d.getDate();
    dateTextEl.textContent = `${month}月${day}日`;
    weekdayEl.textContent = weekdays[d.getDay()];
  }

  // Week-based: check if date is in current week (Mon-Sun). Prevents editing
  // past-week tasks even if system clock is changed.
  function getCurrentWeekRange() {
    const d = new Date();
    const day = d.getDay();
    const monday = new Date(d);
    monday.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
    const start = toLocalDateStr(monday);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const end = toLocalDateStr(sunday);
    return { start, end };
  }

  function toLocalDateStr(date) {
    const y = String(date.getFullYear()).padStart(4, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  // Recompute on each call so the week range stays correct after midnight.
  function getCurrentWeek() { return getCurrentWeekRange(); }

  function isDateInCurrentWeek(dateStr) {
    const cw = getCurrentWeek();
    return dateStr >= cw.start && dateStr <= cw.end;
  }

  function getDateCategory(dateStr) {
    const cw = getCurrentWeek();
    if (dateStr < cw.start) return 'past';
    if (dateStr > cw.end) return 'future-far';
    return 'current';
  }

  function getEmptyMessage(dateStr) {
    const cat = getDateCategory(dateStr);
    if (cat === 'past') return '那天还没有计划，从今天开始制定计划吧';
    if (cat === 'future-far') return '暂时只支持本周的计划';
    if (dateStr === todayLocalStr()) return '今天还没有计划，添加一个吧';
    return '还没有计划，添加一个吧';
  }

  function setEditable(editable) {
    if (editable) {
      addTaskArea.style.display = 'flex';
    } else {
      addTaskArea.style.display = 'none';
    }
  }

  // Init components
  const calendar = new Calendar(calendarEl, async (dateStr) => {
    formatDateHeader(dateStr);
    const category = getDateCategory(dateStr);
    const editable = category === 'current';
    const emptyMsg = getEmptyMessage(dateStr);
    await taskManager.load(dateStr, editable, emptyMsg);
    setEditable(editable);
  });

  const taskManager = new TaskManager(taskListEl, statsBar, async () => {
    await refreshCalendarData();
  });
  taskManager.bindGlobalDrag();

  const summaryMgr = new SummaryManager(summaryContent, historyList, toggleHistoryBtn);

  // Refresh calendar dots – generation counter prevents stale overwrites.
  let _refreshGen = 0;
  async function refreshCalendarData() {
    const gen = ++_refreshGen;
    const dates = await window.api.getAllTaskDates();
    const statusMap = {};
    for (const date of dates) {
      if (gen !== _refreshGen) return;
      const tasks = await window.api.getTasksByDate(date);
      const completed = tasks.filter((t) => (t.progress ?? (t.completed ? 100 : 0)) === 100).length;
      const total = tasks.length;
      if (total === 0) {
        statusMap[date] = 'dot-none';
      } else if (completed === total) {
        statusMap[date] = 'dot-all-done';
      } else {
        statusMap[date] = 'dot-partial';
      }
    }
    if (gen !== _refreshGen) return;
    calendar.setTaskData(dates, statusMap);
  }

  // Add task
  const prioritySelect = document.getElementById('prioritySelect');

  async function addTask() {
    const title = taskInput.value.trim();
    if (!title) return;
    const priority = prioritySelect.value;
    await window.api.addTask({ date: calendar.selectedDate, title, priority });
    taskInput.value = '';
    await taskManager.load(calendar.selectedDate, true, getEmptyMessage(calendar.selectedDate));
    await refreshCalendarData();
  }

  addBtn.addEventListener('click', addTask);
  taskInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addTask();
  });

  // --- Background Image ---
  const bgLayer = document.getElementById('bg-layer');
  const pickBgBtn = document.getElementById('pickBgBtn');
  const resetBgBtn = document.getElementById('resetBgBtn');
  const opacityWrap = document.getElementById('opacitySliderWrap');
  const opacitySlider = document.getElementById('opacitySlider');
  const opacityValue = document.getElementById('opacityValue');

  function applyBackground(dataUrl) {
    if (dataUrl) {
      bgLayer.style.backgroundImage = `url(${dataUrl})`;
      document.body.classList.add('has-bg');
      opacityWrap.style.display = 'block';
    } else {
      bgLayer.style.backgroundImage = '';
      document.body.classList.remove('has-bg');
      opacityWrap.style.display = 'none';
    }
  }

  function applyOpacity(val) {
    document.documentElement.style.setProperty('--bg-opacity', val / 100);
    opacitySlider.value = val;
    opacityValue.textContent = val + '%';
  }

  // Opacity slider
  opacitySlider.addEventListener('input', async () => {
    const val = parseInt(opacitySlider.value);
    applyOpacity(val);
    await window.api.setOpacity(val);
  });

  // Pick image → open crop modal
  pickBgBtn.addEventListener('click', async () => {
    const result = await window.api.pickBackgroundImage();
    if (!result) return;
    if (result.error) { showToast(result.error, 'err'); return; }
    if (result.dataUrl) showCropModal(result.dataUrl);
  });

  resetBgBtn.addEventListener('click', async () => {
    await window.api.clearBackground();
    applyBackground(null);
    applyOpacity(22);
    await window.api.setOpacity(22);
  });

  // --- Crop Modal ---
  const cropModal = document.getElementById('cropModal');
  const cropCanvas = document.getElementById('cropCanvas');
  const cropBox = document.getElementById('cropBox');
  const cropCanvasWrap = document.getElementById('cropCanvasWrap');

  let cropImage = null;
  let cropImgW = 0, cropImgH = 0;
  let cropState = { x: 0, y: 0, w: 0, h: 0 };
  let dragMode = null;
  let dragStart = { x: 0, y: 0, bx: 0, by: 0, bw: 0, bh: 0 };
  // Module-scope refs for the document-level crop listeners so cleanup can
  // detach them on page unload.
  let _cropMoveHandler = null;
  let _cropUpHandler = null;

  function showCropModal(dataUrl) {
    cropModal.classList.remove('hidden');
    cropCanvas.width = 0;
    cropCanvas.height = 0;
    cropBox.style.display = 'none';
    cropImage = null;

    const img = new Image();
    img.onload = () => {
      cropImage = img;
      // Use window dimensions (reliable, not dependent on hidden element)
      const maxW = Math.min(window.innerWidth * 0.85, 760);
      const maxH = Math.min(window.innerHeight * 0.5, 500);
      const scale = Math.min(maxW / img.width, maxH / img.height, 1);
      cropImgW = Math.round(img.width * scale);
      cropImgH = Math.round(img.height * scale);

      cropCanvas.width = cropImgW;
      cropCanvas.height = cropImgH;
      const ctx = cropCanvas.getContext('2d');
      ctx.drawImage(img, 0, 0, cropImgW, cropImgH);

      // Initial crop box: centered, ~70% of image
      const boxW = Math.round(cropImgW * 0.7);
      const boxH = Math.round(cropImgH * 0.7);
      const boxX = Math.round((cropImgW - boxW) / 2);
      const boxY = Math.round((cropImgH - boxH) / 2);
      setCropBox(boxX, boxY, boxW, boxH);
      cropBox.style.display = 'block';
    };
    img.onerror = () => {
      cropModal.classList.add('hidden');
    };
    img.src = dataUrl;
  }

  function setCropBox(x, y, w, h) {
    cropState = { x, y, w, h };
    cropBox.style.left = x + 'px';
    cropBox.style.top = y + 'px';
    cropBox.style.width = w + 'px';
    cropBox.style.height = h + 'px';
  }

  function hideCropModal() {
    cropModal.classList.add('hidden');
    cropImage = null;
  }

  function getPos(e) {
    const rect = cropCanvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  cropBox.addEventListener('mousedown', (e) => {
    if (e.target !== cropBox) return;
    dragMode = 'move';
    dragStart = { ...getPos(e), bx: cropState.x, by: cropState.y, bw: cropState.w, bh: cropState.h };
    e.preventDefault();
  });

  cropBox.querySelectorAll('.crop-handle').forEach(h => {
    h.addEventListener('mousedown', (e) => {
      dragMode = h.dataset.dir;
      dragStart = { ...getPos(e), bx: cropState.x, by: cropState.y, bw: cropState.w, bh: cropState.h };
      e.preventDefault();
      e.stopPropagation();
    });
  });

  // Bind once at module level; keep references so cleanup can detach.
  _cropMoveHandler = (e) => {
    if (!dragMode || !cropImage) return;
    const pos = getPos(e);
    let { bx, by, bw, bh } = dragStart;
    const dx = pos.x - dragStart.x;
    const dy = pos.y - dragStart.y;

    if (dragMode === 'move') {
      bx = Math.max(0, Math.min(cropImgW - bw, bx + dx));
      by = Math.max(0, Math.min(cropImgH - bh, by + dy));
    } else {
      const dir = dragMode;
      if (dir.includes('e')) { bw = Math.max(40, Math.min(cropImgW - bx, bw + dx)); }
      if (dir.includes('w')) { const nw = Math.max(4, Math.min(bx + bw - 40, bx + dx)); bw = bx + bw - nw; bx = nw; }
      if (dir.includes('s')) { bh = Math.max(40, Math.min(cropImgH - by, bh + dy)); }
      if (dir.includes('n')) { const nh = Math.max(4, Math.min(by + bh - 40, by + dy)); bh = by + bh - nh; by = nh; }
    }
    setCropBox(bx, by, bw, bh);
  };
  document.addEventListener('mousemove', _cropMoveHandler);

  _cropUpHandler = () => { dragMode = null; };
  document.addEventListener('mouseup', _cropUpHandler);

  // Crop modal buttons
  document.getElementById('cropCancelBtn').addEventListener('click', hideCropModal);
  document.getElementById('cropCancelBtn2').addEventListener('click', hideCropModal);

  document.getElementById('cropConfirmBtn').addEventListener('click', async () => {
    if (!cropImage) return;
    const { x, y, w, h } = cropState;
    const scaleX = cropImage.naturalWidth / cropImgW;
    const scaleY = cropImage.naturalHeight / cropImgH;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = Math.round(w * scaleX);
    outCanvas.height = Math.round(h * scaleY);
    const ctx = outCanvas.getContext('2d');
    ctx.drawImage(cropImage, x * scaleX, y * scaleY, outCanvas.width, outCanvas.height, 0, 0, outCanvas.width, outCanvas.height);
    const croppedUrl = outCanvas.toDataURL('image/jpeg', 0.85);

    await window.api.saveBackground(croppedUrl);
    applyBackground(croppedUrl);
    hideCropModal();
  });

  // Load saved opacity on startup
  const savedOpacity = await window.api.getOpacity();
  applyOpacity(savedOpacity);

  // Load saved background on startup
  const savedBg = await window.api.getBackground();
  if (savedBg) applyBackground(savedBg);

  // Migrate yesterday's unfinished tasks
  await window.api.migrateTasks();

  // When the main-process scheduler migrates tasks (e.g. at 8:00 while the
  // app has been left open), refresh today's view so the user sees them.
  let _unsubscribeMigrated = null;
  if (window.api.onTasksMigrated) {
    _unsubscribeMigrated = window.api.onTasksMigrated(async (payload) => {
      if (!payload || !payload.count) return;
      const t = payload.today || todayLocalStr();
      await taskManager.load(t, true, getEmptyMessage(t));
      await refreshCalendarData();
      showToast(`已自动迁移 ${payload.count} 项未完成任务`, 'ok');
    });
  }

  // ---- Cleanup on unload: release IPC listener wrapper ----
  let _cleaningUp = false;
  function _cleanupRenderer() {
    if (_cleaningUp) return;
    _cleaningUp = true;
    if (typeof _unsubscribeMigrated === 'function') {
      try { _unsubscribeMigrated(); } catch {}
      _unsubscribeMigrated = null;
    }
    // Detach document-level crop drag listeners.
    if (typeof _cropMoveHandler === 'function') {
      try { document.removeEventListener('mousemove', _cropMoveHandler); } catch {}
      _cropMoveHandler = null;
    }
    if (typeof _cropUpHandler === 'function') {
      try { document.removeEventListener('mouseup', _cropUpHandler); } catch {}
      _cropUpHandler = null;
    }
    dragMode = null;
    // Detach the task progress-bar document drag listeners.
    if (taskManager && typeof taskManager.unbindGlobalDrag === 'function') {
      try { taskManager.unbindGlobalDrag(); } catch {}
    }
    if (taskManager && typeof taskManager.cancelPendingTimers === 'function') {
      try { taskManager.cancelPendingTimers(); } catch {}
    }
    // Clear any pending toast/progress timers
    hideAllToasts();
    hideProgress();
    // Clear the LLM test result-reset timer if it exists
    const llmBtn = document.getElementById('llmTestBtn');
    if (llmBtn) {
      if (llmBtn._resetTimer) {
        try { clearTimeout(llmBtn._resetTimer); } catch {}
        llmBtn._resetTimer = null;
      }
      // The 15s in-flight test timeout is a closure-scoped setTimeout; if the
      // window is torn down mid-test, the callback would fire on a destroyed
      // document. Clear it here so cleanup is deterministic.
      if (llmBtn._testTimeout) {
        try { clearTimeout(llmBtn._testTimeout); } catch {}
        llmBtn._testTimeout = null;
      }
    }
  }
  window.addEventListener('beforeunload', _cleanupRenderer);
  window.addEventListener('pagehide', _cleanupRenderer);

  // ─── LLM Settings Panel ───
  const llmModal = document.getElementById('llmSettingsModal');
  let llmSettings = await window.api.llmGetSettings();

  // ─── LLM Status Indicator ───
  function updateLLMStatus(online) {
    const sidebar = document.querySelector('.sidebar-header .app-title');
    if (!sidebar) return;
    let dot = sidebar.querySelector('.llm-status-dot');
    if (!dot) {
      dot = document.createElement('span');
      dot.className = 'llm-status-dot';
      sidebar.appendChild(dot);
    }
    dot.className = 'llm-status-dot' + (online ? ' online' : '');
    dot.title = online ? '已连接 LLM' : '未连接 LLM';
  }
  // Startup: default grey (unknown), only turn purple on successful connection
  updateLLMStatus(false);

  document.getElementById('settingsBtn').addEventListener('click', () => {
    llmModal.style.display = 'flex';
    document.getElementById('llmApiUrl').value = llmSettings.apiUrl || '';
    document.getElementById('llmApiKey').value = llmSettings.apiKey || '';
    const defaultDaily = '## 今日工作进展\n\n{{tasks}}\n\n## 风险与问题\n{{issues}}\n\n## 明日计划\n待定';
    const defaultWeekly = '## 本周工作总结 ({{weekRange}})\n\n### 完成情况\n{{tasks}}\n\n### 数据统计\n{{stats}}\n\n### 下周计划\n待定';
    document.getElementById('llmDailyTemplate').value = llmSettings.dailyTemplate || defaultDaily;
    document.getElementById('llmWeeklyTemplate').value = llmSettings.weeklyTemplate || defaultWeekly;
  });
  document.getElementById('llmSettingsClose').addEventListener('click', () => { llmModal.style.display = 'none'; });
  document.getElementById('llmSettingsModal').querySelector('.llm-settings-overlay').addEventListener('click', () => { llmModal.style.display = 'none'; });

  document.getElementById('llmSaveBtn').addEventListener('click', async () => {
    llmSettings = await window.api.llmSaveSettings({
      apiUrl: document.getElementById('llmApiUrl').value,
      apiKey: document.getElementById('llmApiKey').value,
      dailyTemplate: document.getElementById('llmDailyTemplate').value,
      weeklyTemplate: document.getElementById('llmWeeklyTemplate').value,
    });
    llmModal.style.display = 'none';
    showToast('设置已保存', 'ok');
  });

  document.getElementById('llmTestBtn').addEventListener('click', async () => {
    const btn = document.getElementById('llmTestBtn');
    if (btn.disabled) return; // already running, ignore re-clicks
    const orig = btn.textContent;
    btn.textContent = '测试中...'; btn.disabled = true;
    let timeoutFired = false;
    const timeout = setTimeout(() => {
      timeoutFired = true;
      // Guard against firing after the page is torn down — textContent on a
      // detached node is a no-op (safe), but showToast would throw if
      // document.body is gone.
      try {
        if (document.body && document.body.isConnected !== false) {
          btn.textContent = orig; btn.disabled = false;
          showToast('连接超时(15s)', 'err');
        }
      } catch {}
    }, 15000);
    // Expose to the cleanup pass so beforeunload can release it
    btn._testTimeout = timeout;
    let r;
    try {
      r = await window.api.llmTest(
        document.getElementById('llmApiUrl').value,
        document.getElementById('llmApiKey').value
      );
    } catch (e) {
      clearTimeout(timeout);
      btn._testTimeout = null;
      if (timeoutFired) return;
      btn.textContent = orig;
      btn.disabled = false;
      showToast('连接测试异常: ' + (e && e.message || '未知错误'), 'err');
      return;
    }
    clearTimeout(timeout);
    btn._testTimeout = null;
    if (timeoutFired) return;
    btn.textContent = r.ok ? '✓ 已连接' : '✗ 失败';
    btn.disabled = false;
    const resetTimer = setTimeout(() => { btn.textContent = orig; }, 2000);
    btn._resetTimer = resetTimer;
    if (r.ok) {
      updateLLMStatus(true);
      showToast('连接成功', 'ok');
    } else {
      updateLLMStatus(false);
      showToast('连接失败: ' + (r.error || '未知错误'), 'err');
    }
  });

  // ─── Progress bar (reusable) ───
  function showProgress(stage, pct) {
    let bar = document.getElementById('llm-progress-bar');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'llm-progress-bar'; bar.className = 'llm-progress-container';
      bar.innerHTML = '<div class="llm-progress-track"><div class="llm-progress-fill"></div></div><span class="llm-progress-label">准备中...</span>';
      document.body.appendChild(bar);
    }
    bar.querySelector('.llm-progress-label').textContent = stage;
    bar.querySelector('.llm-progress-fill').style.width = pct + '%';
    return bar;
  }
  function hideProgress() {
    const bar = document.getElementById('llm-progress-bar');
    if (!bar) return;
    // Clear any pending self-removal timer (e.g. the setTimeout(hideProgress, 1500)
    // in smartExport paths) by clearing timers stored on the bar
    if (bar._selfHideTimer) {
      clearTimeout(bar._selfHideTimer);
      bar._selfHideTimer = null;
    }
    bar.remove();
  }

  function showToast(text, type) {
    const msg = document.createElement('div');
    msg.className = 'export-toast' + (type === 'ok' ? ' export-toast-ok' : type === 'err' ? ' export-toast-err' : '');
    msg.textContent = text.charAt(0).toUpperCase() + text.slice(1);
    // Mark with a known selector so hideToast() can target it
    msg.setAttribute('data-toast', '1');
    document.body.appendChild(msg);
    const fadeTimer = setTimeout(() => { msg.style.opacity = 0; }, 3500);
    const removeTimer = setTimeout(() => { if (msg.parentNode) msg.remove(); }, 4100);
    msg._fadeTimer = fadeTimer;
    msg._removeTimer = removeTimer;
  }

  function hideAllToasts() {
    document.querySelectorAll('[data-toast="1"]').forEach(el => {
      if (el._fadeTimer) { clearTimeout(el._fadeTimer); el._fadeTimer = null; }
      if (el._removeTimer) { clearTimeout(el._removeTimer); el._removeTimer = null; }
      if (el.parentNode) el.remove();
    });
  }

  function hasLLM() { return !!(llmSettings.apiUrl && llmSettings.apiKey); }

  function buildTaskText(tasks, dateLabel) {
    let text = dateLabel + '\n';
    tasks.forEach((t, i) => {
      text += `\n任务${i+1}：${t.title} (优先级:${t.priority||'P2'}, 进度:${t.progress??0}%)\n`;
      if (t.details) {
        try {
          const d = JSON.parse(t.details);
          if (d.completion) text += `  完成情况: ${d.completion}\n`;
          if (d.deliverables) text += `  产出交付: ${d.deliverables}\n`;
          if (d.issues) text += `  遇到的问题: ${d.issues}\n`;
          if (d.followUp) text += `  后续跟进: ${d.followUp}\n`;
          if (d.notes) text += `  备注: ${d.notes}\n`;
        } catch {}
      }
    });
    return text;
  }

  async function smartExport(tasks, template, dateLabel, fileName) {
    if (!hasLLM() || !template) return null;
    try {
      const rawData = buildTaskText(tasks, dateLabel);
      const total = tasks.length, completed = tasks.filter(t => (t.progress??0)===100).length;
      const statsText = `共${total}项，完成${completed}项，完成率${total>0?Math.round(completed/total*100):0}%`;

      // Build issues text safely
      let issuesText = '';
      tasks.forEach(t => {
        try {
          const d = JSON.parse(t.details || '{}');
          if (d.issues) issuesText += (issuesText?'\n':'') + t.title + ': ' + d.issues;
        } catch {}
      });
      if (!issuesText) issuesText = '无';

      const userContent = (template || '')
        .replace(/{{tasks}}/g, rawData)
        .replace(/{{stats}}/g, statsText)
        .replace(/{{total}}/g, String(total))
        .replace(/{{completed}}/g, String(completed))
        .replace(/{{date}}/g, dateLabel)
        .replace(/{{weekRange}}/g, dateLabel)
        .replace(/{{issues}}/g, issuesText);

      showProgress('正在连接 AI...', 30);
      const r = await window.api.llmGenerate({
        systemPrompt: '你是工作汇报助手。根据任务数据按用户模板生成HTML汇报。只输出完整HTML代码，用微软雅黑。',
        userContent,
        opts: { temperature: 0.4, maxTokens: 4096 },
      });
      showProgress('AI 正在生成...', 70);
      if (r.ok && r.text) {
        updateLLMStatus(true);
        const html = extractHTML(r.text);
        showProgress('正在保存...', 90);
        return { html };
      }
      updateLLMStatus(false);
      throw new Error(r.error || '空响应');
    } catch (e) {
      hideProgress();
      showToast('生成失败: ' + e.message, 'err');
      return null;
    }
  }

  function extractHTML(text) {
    const m = text.match(/<!DOCTYPE html>[\s\S]*<\/html>/i);
    return m ? m[0] : text;
  }

  // === Export today ===
  document.getElementById('exportTodayBtn').addEventListener('click', async () => {
    if (_isExporting) return;
    _isExporting = true;
    try {
    document.querySelectorAll('.edit-modal-overlay').forEach(el => el.remove());
    const tasks = await window.api.getTasksByDate(todayLocalStr());
    if (tasks.length === 0) { showToast('今日暂无任务'); return; }
    const dateLabel = `${todayLocalStr()} ${['日','一','二','三','四','五','六'][new Date().getDay()]}`;

    if (hasLLM() && llmSettings.dailyTemplate) {
      showProgress('正在收集数据...', 10);
      const llmResult = await smartExport(tasks, llmSettings.dailyTemplate, dateLabel, 'today');
      if (llmResult && llmResult.html) {
        showProgress('正在保存...', 90);
        const filePath = await window.api.exportToday(tasks, llmResult.html);
        const bar = showProgress('完成', 100);
        if (bar) bar._selfHideTimer = setTimeout(hideProgress, 1500);
        showToast('已保存至 ' + filePath, 'ok');
      } else {
        try { const filePath = await window.api.exportToday(tasks); hideProgress(); showToast('已保存至 ' + filePath, 'ok'); } catch(e) { hideProgress(); showToast('导出失败: '+e.message,'err'); }
      }
    } else {
      try { const filePath = await window.api.exportToday(tasks); showToast('已保存至 ' + filePath, 'ok'); } catch(e) { showToast('导出失败: '+e.message,'err'); }
    }
    } finally {
      _isExporting = false;
    }
  });

  // === Export week ===
  document.getElementById('exportWeekBtn').addEventListener('click', async () => {
    if (_isExporting) return;
    _isExporting = true;
    try {
    document.querySelectorAll('.edit-modal-overlay').forEach(el => el.remove());
    const tasks = await window.api.getTasksInRange(getCurrentWeek().start, getCurrentWeek().end);
    if (tasks.length === 0) { showToast('本周暂无任务'); return; }
    const dateLabel = `${getCurrentWeek().start} ~ ${getCurrentWeek().end}`;

    if (hasLLM() && llmSettings.weeklyTemplate) {
      showProgress('正在收集数据...', 10);
      const llmResult = await smartExport(tasks, llmSettings.weeklyTemplate, dateLabel, 'week');
      if (llmResult && llmResult.html) {
        showProgress('正在保存...', 90);
        const filePath = await window.api.exportWeek(tasks, llmResult.html);
        const bar = showProgress('完成', 100);
        if (bar) bar._selfHideTimer = setTimeout(hideProgress, 1500);
        showToast('已保存至 ' + filePath, 'ok');
      } else {
        try { const filePath = await window.api.exportWeek(tasks); hideProgress(); showToast('已保存至 ' + filePath, 'ok'); } catch(e) { hideProgress(); showToast('导出失败: '+e.message,'err'); }
      }
    } else {
      try { const filePath = await window.api.exportWeek(tasks); showToast('已保存至 ' + filePath, 'ok'); } catch(e) { showToast('导出失败: '+e.message,'err'); }
    }
    } finally {
      _isExporting = false;
    }
  });

  // === Analysis button ===
  document.getElementById('llmAnalysisBtn').addEventListener('click', async () => {
    if (_isExporting) return;
    _isExporting = true;
    try {
      document.querySelectorAll('.edit-modal-overlay').forEach(el => el.remove());
      const tasks = await window.api.getTasksInRange(getCurrentWeek().start, getCurrentWeek().end);
      if (tasks.length === 0) { showToast('本周暂无任务'); return; }
      if (!hasLLM()) { showToast('请先在 ⚙️ 中配置 LLM', 'err'); return; }

      showProgress('正在收集数据...', 10);
      const days = [...new Set(tasks.map(t => t.date))].sort();
      let perDay = '';
      days.forEach(d => {
        const dt = tasks.filter(t => t.date === d);
        perDay += `\n${d}: ${dt.length}项, 完成${dt.filter(t=>(t.progress??0)===100).length}项`;
      });

      const stuckMap = {};
      tasks.forEach(t => { if ((t.progress??0)<100 && (t.progress??0)>0) { const k=t.title; if(!stuckMap[k])stuckMap[k]=[]; stuckMap[k].push({date:t.date,progress:t.progress}); } });
      let stuckText = '';
      Object.entries(stuckMap).forEach(([title,r])=>{ if(r.length>1) stuckText+=`\n- 「${title}」在 ${r.map(x=>x.date+'('+x.progress+'%)').join(', ')} 出现`; });
      if (!stuckText) stuckText='\n本周无反复迁移的任务';

      showProgress('正在连接 AI...', 30);
      const systemPrompt = '你是工作数据分析师。请根据提供的任务数据生成一份完整的HTML分析报告。报告必须包含以下两个板块：\n\n## 板块1：效率趋势\n- 以表格展示本周每天的任务数量和完成数量\n- 指出效率最高的日期和最低的日期\n- 分析可能的原因\n\n## 板块2：卡点任务分析\n- 列出进度停滞、反复出现的任务\n- 分析可能的阻塞原因\n- 给出改进建议\n\n要求：使用微软雅黑字体，白色背景卡片布局，标题使用#4CAF50绿色，代码块用浅灰背景。只输出完整HTML，不要解释。';

      const userContent = `本周（${getCurrentWeek().start} ~ ${getCurrentWeek().end}）任务数据：\n${perDay}\n\n任务总数：${tasks.length}项\n\n卡点任务：${stuckText}`;

      const r = await window.api.llmGenerate({ systemPrompt, userContent, opts: { temperature: 0.5, maxTokens: 4096 } });

      if (r.ok) {
        updateLLMStatus(true);
        showProgress('正在保存...', 90);
        const filePath = await window.api.exportAnalysis(extractHTML(r.text));
        const bar = showProgress('完成', 100);
        if (bar) bar._selfHideTimer = setTimeout(hideProgress, 1500);
        showToast('已保存至 ' + filePath, 'ok');
        await summaryMgr.refresh();
      } else {
        updateLLMStatus(false);
        hideProgress();
        console.error('[analysis] LLM error:', r.error);
        showToast('分析失败: ' + (r.error||'无响应'), 'err');
      }
    } catch (e) {
      hideProgress();
      console.error('[analysis] Exception:', e && e.message, e && e.stack);
      showToast('分析导出失败: ' + (e && e.message || '未知错误'), 'err');
    } finally {
      _isExporting = false;
    }
  });

  // Init data
  formatDateHeader(today);
  await refreshCalendarData();
  calendar.selectDate(today); // triggers taskManager.load via onDateSelect callback
  await summaryMgr.init();
}

document.addEventListener('DOMContentLoaded', () => { init().catch(e => console.error('Init failed:', e)); });
