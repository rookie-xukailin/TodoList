// Main renderer - wires everything together
async function init() {
  // Elements
  const calendarEl = document.getElementById('calendar');
  const taskListEl = document.getElementById('taskList');
  const statsBar = document.getElementById('statsBar');
  const dateTextEl = document.getElementById('selectedDateText');
  const weekdayEl = document.getElementById('selectedWeekday');
  const taskInput = document.getElementById('taskInput');
  const addBtn = document.getElementById('addBtn');
  const summaryContent = document.getElementById('summaryContent');
  const historyList = document.getElementById('historyList');
  const toggleHistoryBtn = document.getElementById('toggleHistoryBtn');

  const today = new Date().toISOString().slice(0, 10);

  // Format date display
  function formatDateHeader(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const month = d.getMonth() + 1;
    const day = d.getDate();
    dateTextEl.textContent = `${month}月${day}日`;
    weekdayEl.textContent = weekdays[d.getDay()];
  }

  // Init components
  const calendar = new Calendar(calendarEl, async (dateStr) => {
    formatDateHeader(dateStr);
    await taskManager.load(dateStr);
  });

  const taskManager = new TaskManager(taskListEl, statsBar, async () => {
    await refreshCalendarData();
  });

  const summaryMgr = new SummaryManager(summaryContent, historyList, toggleHistoryBtn);

  // Refresh calendar dots
  async function refreshCalendarData() {
    const dates = await window.api.getAllTaskDates();
    const statusMap = {};
    for (const date of dates) {
      const tasks = await window.api.getTasksByDate(date);
      const completed = tasks.filter((t) => t.completed).length;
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
  async function addTask() {
    const title = taskInput.value.trim();
    if (!title) return;
    await window.api.addTask({ date: calendar.selectedDate, title });
    taskInput.value = '';
    await taskManager.load(calendar.selectedDate);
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

  async function applyBackground(dataUrl) {
    if (dataUrl) {
      bgLayer.style.backgroundImage = `url(${dataUrl})`;
      document.body.classList.add('has-bg');
    } else {
      bgLayer.style.backgroundImage = '';
      document.body.classList.remove('has-bg');
    }
  }

  pickBgBtn.addEventListener('click', async () => {
    const dataUrl = await window.api.pickBackgroundImage();
    if (dataUrl) applyBackground(dataUrl);
  });

  resetBgBtn.addEventListener('click', async () => {
    await window.api.clearBackground();
    applyBackground(null);
  });

  // Load saved background on startup
  const savedBg = await window.api.getBackground();
  if (savedBg) applyBackground(savedBg);

  // Init data
  formatDateHeader(today);
  await refreshCalendarData();
  calendar.selectDate(today);
  await taskManager.load(today);
  await summaryMgr.init();
}

document.addEventListener('DOMContentLoaded', init);
