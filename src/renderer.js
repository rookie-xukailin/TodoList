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

  let today = todayLocalStr();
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
    // 始终显示添加区域，因为新任务始终添加到今天
    addTaskArea.style.display = 'flex';
  }

  // Init components
  const calendar = new Calendar(calendarEl, async (dateStr) => {
    formatDateHeader(dateStr);
    const emptyMsg = getEmptyMessage(dateStr);
    await taskManager.load(dateStr, true, emptyMsg);
    setEditable(true);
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
    const today = todayLocalStr();
    await window.api.addTask({ date: today, title, priority });
    taskInput.value = '';
    if (calendar.selectedDate === today) {
      await taskManager.load(today, true, getEmptyMessage(today));
    }
    await refreshCalendarData();
    showToast('已添加到今日计划', 'ok');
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

  // 当前选中日期已过去时，切到新的今天；返回是否真的切换了。
  // _lastSeenToday 记录最近一次观察到的"今天"，供兜底轮询检测跨天。
  let _lastSeenToday = today;
  async function _switchToTodayIfStale(newToday) {
    _lastSeenToday = newToday;
    if (calendar.selectedDate < newToday) {
      today = newToday;
      calendar.today = newToday;
      formatDateHeader(today);
      calendar.selectDate(today); // 触发 onDateSelect → load + setEditable
      return true;
    }
    return false;
  }

  // When the main-process scheduler migrates tasks (e.g. at 8:00 while the
  // app has been left open), refresh today's view so the user sees them.
  // 主进程现在即使 count=0 也发事件（用于通知"日期已跨天"）。
  let _unsubscribeMigrated = null;
  let _unsubscribeWindowShown = null;
  if (window.api.onTasksMigrated) {
    _unsubscribeMigrated = window.api.onTasksMigrated(async (payload) => {
      if (!payload) return;
      const t = payload.today || todayLocalStr();
      const switched = await _switchToTodayIfStale(t);
      if (!switched && calendar.selectedDate === t) {
        // 已经在今天视图，但迁移可能加了任务，reload 一下
        await taskManager.load(t, true, getEmptyMessage(t));
      }
      await refreshCalendarData();
      if (payload.count > 0) showToast(`已自动迁移 ${payload.count} 项未完成任务`, 'ok');
    });
  }

  // 窗口从托盘恢复显示时（关闭按钮只是 hide），检查日期是否已跨天。
  if (window.api.onWindowShown) {
    _unsubscribeWindowShown = window.api.onWindowShown(async () => {
      await _switchToTodayIfStale(todayLocalStr());
      await refreshCalendarData();
    });
  }

  // 兜底：窗口可能连续开着/藏在托盘数天，且当天没有任务需要迁移时主进程
  // 不会发迁移事件。渲染进程自己定期检查日期是否变化，变化后切到今天。
  async function _checkDayRollover() {
    const nowToday = todayLocalStr();
    if (nowToday === _lastSeenToday) return;
    await _switchToTodayIfStale(nowToday);
    await refreshCalendarData();
  }
  const _dayRolloverTimer = setInterval(() => {
    _checkDayRollover().catch((e) => console.error('Day rollover check failed:', e));
  }, 60 * 1000);
  // 窗口重新可见时立即检查（例如笔记本睡眠超过一天后唤醒）。
  const _onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      _checkDayRollover().catch((e) => console.error('Day rollover check failed:', e));
    }
  };
  document.addEventListener('visibilitychange', _onVisibilityChange);

  // ---- Cleanup on unload: release IPC listener wrapper ----
  let _cleaningUp = false;
  function _cleanupRenderer() {
    if (_cleaningUp) return;
    _cleaningUp = true;
    if (typeof _unsubscribeMigrated === 'function') {
      try { _unsubscribeMigrated(); } catch {}
      _unsubscribeMigrated = null;
    }
    if (typeof _unsubscribeWindowShown === 'function') {
      try { _unsubscribeWindowShown(); } catch {}
      _unsubscribeWindowShown = null;
    }
    // Stop the fallback date-rollover polling.
    if (_dayRolloverTimer) {
      try { clearInterval(_dayRolloverTimer); } catch {}
    }
    try { document.removeEventListener('visibilitychange', _onVisibilityChange); } catch {}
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
    const defaultDaily = [
      '# 今日工作进展',
      '',
      '{{tasks}}',
      '',
      '## 跨日关联分析',
      '{{issues}}',
      '',
      '## 明日计划',
      '',
    ].join('\n');
    const defaultWeekly = [
      '# 本周工作总结（{{weekRange}}）',
      '',
      '## 一、完成情况',
      '{{tasks}}',
      '',
      '## 二、数据统计',
      '{{stats}}',
      '',
      '## 三、风险与遗留',
      '{{issues}}',
      '',
      '## 四、下周规划',
      '',
    ].join('\n');
    document.getElementById('llmDailyTemplate').value = llmSettings.dailyTemplate || defaultDaily;
    document.getElementById('llmWeeklyTemplate').value = llmSettings.weeklyTemplate || defaultWeekly;
    document.getElementById('llmDailyPrompt').value = llmSettings.dailyPrompt || '';
    document.getElementById('llmWeeklyPrompt').value = llmSettings.weeklyPrompt || '';
    document.getElementById('llmAnalysisPrompt').value = llmSettings.analysisPrompt || '';
  });
  document.getElementById('llmSettingsClose').addEventListener('click', () => { llmModal.style.display = 'none'; });
  document.getElementById('llmSettingsModal').querySelector('.llm-settings-overlay').addEventListener('click', () => { llmModal.style.display = 'none'; });

  document.getElementById('llmSaveBtn').addEventListener('click', async () => {
    llmSettings = await window.api.llmSaveSettings({
      apiUrl: document.getElementById('llmApiUrl').value,
      apiKey: document.getElementById('llmApiKey').value,
      dailyTemplate: document.getElementById('llmDailyTemplate').value,
      weeklyTemplate: document.getElementById('llmWeeklyTemplate').value,
      dailyPrompt: document.getElementById('llmDailyPrompt').value,
      weeklyPrompt: document.getElementById('llmWeeklyPrompt').value,
      analysisPrompt: document.getElementById('llmAnalysisPrompt').value,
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
    // Build a structured, detailed task report for the LLM to work with.
    // Include all fields so the LLM can write rich, professional prose instead
    // of just listing task titles.
    let text = dateLabel + '\n';
    tasks.forEach((t, i) => {
      const pct = t.progress ?? 0;
      const status = pct === 100 ? '已完成' : pct > 0 ? '进行中' : '待启动';
      text += `\n任务${i+1}：${t.title}`;
      text += `\n  优先级：${t.priority||'P2'}  |  进度：${pct}%  |  状态：${status}`;
      if (t.details) {
        try {
          const d = JSON.parse(t.details);
          if (d.completion) text += `\n  完成情况：${d.completion}`;
          if (d.deliverables) text += `\n  产出交付：${d.deliverables}`;
          if (d.issues) text += `\n  遇到的问题：${d.issues}`;
          if (d.followUp) text += `\n  后续跟进：${d.followUp}`;
          if (d.notes) text += `\n  自由备注：${d.notes}`;
        } catch {}
      }
      text += '\n';
    });
    return text;
  }

  async function smartExport(tasks, template, dateLabel, opts) {
    if (!hasLLM() || !template) return null;
    const { systemPrompt, extraContext } = (opts || {});
    const effectivePrompt = systemPrompt ||
      '你是工作汇报助手。根据任务数据按用户模板生成HTML汇报。只输出完整HTML代码，用微软雅黑。';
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

      let userContent = (template || '')
        .replace(/{{tasks}}/g, rawData)
        .replace(/{{stats}}/g, statsText)
        .replace(/{{total}}/g, String(total))
        .replace(/{{completed}}/g, String(completed))
        .replace(/{{date}}/g, dateLabel)
        .replace(/{{weekRange}}/g, dateLabel)
        .replace(/{{issues}}/g, issuesText);

      // Append extra context (e.g. yesterday's unfinished tasks for daily report)
      if (extraContext) {
        userContent += '\n\n---\n' + extraContext;
      }

      showProgress('正在连接 AI...', 30);
      const r = await window.api.llmGenerate({
        systemPrompt: effectivePrompt,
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
      // Fetch yesterday's tasks for cross-day correlation analysis
      const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
      const ys = `${yesterday.getFullYear()}-${String(yesterday.getMonth()+1).padStart(2,'0')}-${String(yesterday.getDate()).padStart(2,'0')}`;
      const yesterdayTasks = await window.api.getTasksByDate(ys);
      const unfinished = yesterdayTasks.filter(t => (t.progress ?? 0) < 100);
      let extraContext = '';
      if (unfinished.length > 0) {
        extraContext = '【昨日未完成任务（用于跨日关联分析）】\n' + buildTaskText(unfinished, ys);
      }
      const dailyPrompt = llmSettings.dailyPrompt || [
        '你是一名资深技术项目经理，正在为技术团队负责人撰写每日工作进展汇报。',
        '读者期望看到：结构清晰、逻辑严密、用词精准专业的汇报，而非简单罗列。',
        '',
        '【关键约束：严禁编造】你只能使用下方提供的任务数据来撰写汇报。',
        '- 禁止凭空编造用户没有写的任务、成果、故障、评审、绩效等任何信息',
        '- 如果某任务没有填写完成情况/产出交付等详情字段，直接用任务标题概括，不要自行补充细节',
        '- 如果所有任务都没有内容，"跨日关联分析"板块可以写"昨日无未完成任务，今日均为新启动项"',
        '- 如果任务数据很少（1-2 项），汇报篇幅相应简洁，不要刻意拉长',
        '',
        '撰写要求：',
        '1. 每个任务用 1-2 句概括，仅基于用户实际填写的内容（标题+详情字段），不要脑补',
        '2. 如果有昨日未完成任务（见末尾附带的上下文），分析承接关系；没有就跳过',
        '3. 风险只写用户明确在"遇到的问题"字段中填写的内容，没有就写"暂无"',
        '4. 明日计划基于今日未完成任务写，没有就写"待规划"',
        '5. 用词专业但克制：只有在用户实际写了相关内容时才使用交付/联调等术语',
        '',
        '输出格式：',
        '- 微软雅黑，白色背景卡片布局，标题 #2C3E2D，重点数据 #4CAF50',
        '- 只输出完整 HTML 代码',
      ].join('\n');
      const llmResult = await smartExport(tasks, llmSettings.dailyTemplate, dateLabel, {
        systemPrompt: dailyPrompt,
        extraContext,
      });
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
      const weeklyPrompt = llmSettings.weeklyPrompt || [
        '你是一名资深技术项目经理，正在为技术团队负责人撰写本周工作总结。',
        '',
        '【关键约束：严禁编造】你只能使用下方提供的任务数据来撰写周报。',
        '- 禁止凭空编造用户没有写的任务、成果、故障、评审、绩效等任何信息',
        '- 如果某任务没有填写详情字段，直接用任务标题概括，不要自行补充',
        '- 「关键成果与亮点」板块：只从用户实际写的「产出交付」字段中提炼。如果所有任务都没有填写该字段，该板块输出"本周以日常开发任务为主，各任务产出详见完成情况"',
        '- 「风险与遗留问题」板块：只汇总用户实际写在「遇到的问题」字段的内容。如果全部为空，写"本周未记录风险项"',
        '- 「下周规划」板块：基于用户实际写的「后续跟进」字段和未完成任务来写。如果没有任何信息，写"下周计划待规划"',
        '- 如果本周任务很少（≤3 项），周报篇幅相应简洁，不必填充虚假内容',
        '',
        '撰写要求：',
        '1. 每个任务用 1-2 句概括，仅基于标题和用户填写的详情字段',
        '2. 数据统计如实呈现完成率，不做过度解读',
        '3. 用词专业但克制：只有在用户实际写了相关内容时才使用交付/联调/排期等术语',
        '',
        '输出格式：',
        '- 微软雅黑，白色背景卡片布局，标题 #2C3E2D，关键数据 #4CAF50，统计区浅灰底色',
        '- 只输出完整 HTML 代码',
      ].join('\n');
      const llmResult = await smartExport(tasks, llmSettings.weeklyTemplate, dateLabel, {
        systemPrompt: weeklyPrompt,
      });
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
      const systemPrompt = llmSettings.analysisPrompt || [
        '你是一名技术团队效能分析师，负责对团队本周的工作数据进行分析并输出报告。',
        '',
        '【关键约束：严禁编造】你只能使用下方提供的数据，禁止凭空编造任务、事故、评审等任何信息。',
        '',
        '报告包含两个板块：',
        '',
        '## 板块1：效率趋势',
        '- 以表格展示每天的任务数量和完成数量',
        '- 标注效率最高和最低的日期（基于数据如实计算）',
        '- 如果数据量太少（≤3项/天），不做过度解读，直接呈现数字即可',
        '',
        '## 板块2：卡点任务分析',
        '- 列出进度停滞（>0%但<100%）且跨越多天的任务',
        '- 如果没有卡点任务，如实写"本周无卡点任务"',
        '',
        '输出格式：',
        '- 微软雅黑，白色背景卡片布局，标题 #4CAF50，数据表格浅灰间隔行',
        '- 只输出完整 HTML 代码',
      ].join('\n');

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
