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

  const currentWeek = getCurrentWeekRange();

  function isDateInCurrentWeek(dateStr) {
    return dateStr >= currentWeek.start && dateStr <= currentWeek.end;
  }

  function getDateCategory(dateStr) {
    if (dateStr < currentWeek.start) return 'past';          // 过去日期
    if (dateStr > currentWeek.end) return 'future-far';      // 未来超出一周
    return 'current';                                         // B类：本周可写
  }

  function getEmptyMessage(dateStr) {
    const cat = getDateCategory(dateStr);
    if (cat === 'past') return '那天还没有计划，从今天开始制定计划吧';
    if (cat === 'future-far') return '暂时只支持本周的计划';
    if (dateStr === today) return '今天还没有计划，添加一个吧';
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

  // Refresh calendar dots
  async function refreshCalendarData() {
    const dates = await window.api.getAllTaskDates();
    const statusMap = {};
    for (const date of dates) {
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
    const dataUrl = await window.api.pickBackgroundImage();
    if (dataUrl) showCropModal(dataUrl);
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

  document.addEventListener('mousemove', (e) => {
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
  });

  document.addEventListener('mouseup', () => { dragMode = null; });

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

  // Export today button
  document.getElementById('exportTodayBtn').addEventListener('click', async () => {
    // Clean up any leftover edit overlays
    document.querySelectorAll('.edit-modal-overlay').forEach(el => el.remove());
    const tasks = await window.api.getTasksByDate(today);
    if (tasks.length === 0) {
      const msg = document.createElement('div');
      msg.className = 'export-toast';
      msg.textContent = '今日暂无任务';
      document.body.appendChild(msg);
      setTimeout(() => msg.remove(), 2000);
      return;
    }
    try {
      const path = await window.api.exportToday(tasks);
      const msg = document.createElement('div');
      msg.className = 'export-toast export-toast-ok';
      msg.textContent = '已导出到桌面';
      document.body.appendChild(msg);
      setTimeout(() => msg.remove(), 3000);
    } catch (e) {
      const msg = document.createElement('div');
      msg.className = 'export-toast export-toast-err';
      msg.textContent = '导出失败：' + e.message;
      document.body.appendChild(msg);
      setTimeout(() => msg.remove(), 3000);
    }
  });

  // Export week report button
  document.getElementById('exportWeekBtn').addEventListener('click', async () => {
    document.querySelectorAll('.edit-modal-overlay').forEach(el => el.remove());
    const tasks = await window.api.getTasksInRange(currentWeek.start, currentWeek.end);
    if (tasks.length === 0) {
      const msg = document.createElement('div'); msg.className = 'export-toast'; msg.textContent = '本周暂无任务'; document.body.appendChild(msg);
      setTimeout(() => msg.remove(), 2000); return;
    }
    try {
      const path = await window.api.exportWeek(tasks);
      const msg = document.createElement('div'); msg.className = 'export-toast export-toast-ok'; msg.textContent = '周报已导出到桌面'; document.body.appendChild(msg);
      setTimeout(() => msg.remove(), 3000);
    } catch (e) {
      const msg = document.createElement('div'); msg.className = 'export-toast export-toast-err'; msg.textContent = '导出失败：' + e.message; document.body.appendChild(msg);
      setTimeout(() => msg.remove(), 3000);
    }
  });

  // Init data
  formatDateHeader(today);
  await refreshCalendarData();
  calendar.selectDate(today);
  await taskManager.load(today);
  await summaryMgr.init();
}

document.addEventListener('DOMContentLoaded', init);
