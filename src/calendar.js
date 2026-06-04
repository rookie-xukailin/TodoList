// Calendar component

// Local date helpers (avoid UTC timezone shift from toISOString)
function toLocalDateStr(year, month, day) {
  // Handle month overflow/underflow for cross-year calendar cells
  if (month < 0) { year--; month += 12; }
  if (month > 11) { year++; month -= 12; }
  const y = String(year).padStart(4, '0');
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayLocalStr() {
  const d = new Date();
  return toLocalDateStr(d.getFullYear(), d.getMonth(), d.getDate());
}

class Calendar {
  constructor(container, onDateSelect) {
    this.container = container;
    this.onDateSelect = onDateSelect;
    this.currentMonth = new Date().getMonth();
    this.currentYear = new Date().getFullYear();
    this.selectedDate = todayLocalStr();
    this.today = todayLocalStr();
    this.taskDates = new Set();
    this.dateStatus = {}; // date -> 'all-done' | 'partial' | 'none'
  }

  setTaskData(dates, statusMap) {
    this.taskDates = new Set(dates);
    this.dateStatus = statusMap || {};
    this.render();
  }

  navigate(delta) {
    this.currentMonth += delta;
    if (this.currentMonth < 0) {
      this.currentMonth = 11;
      this.currentYear--;
    } else if (this.currentMonth > 11) {
      this.currentMonth = 0;
      this.currentYear++;
    }
    this.render();
  }

  selectDate(dateStr) {
    this.selectedDate = dateStr;
    const parts = dateStr.split('-');
    const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    this.currentMonth = d.getMonth();
    this.currentYear = d.getFullYear();
    this.render();
    this.onDateSelect(dateStr);
  }

  render() {
    const monthNames = [
      '一月', '二月', '三月', '四月', '五月', '六月',
      '七月', '八月', '九月', '十月', '十一月', '十二月',
    ];
    const weekdayNames = ['日', '一', '二', '三', '四', '五', '六'];

    let html = '';

    // Nav
    html += '<div class="calendar-nav">';
    html += `<button class="calendar-nav-btn" data-cal-nav="-1">&lt;</button>`;
    html += `<span class="calendar-month">${this.currentYear}年 ${monthNames[this.currentMonth]}</span>`;
    html += `<button class="calendar-nav-btn" data-cal-nav="1">&gt;</button>`;
    html += '</div>';

    // Weekday headers
    html += '<div class="calendar-weekdays">';
    weekdayNames.forEach((w) => {
      html += `<span>${w}</span>`;
    });
    html += '</div>';

    // Grid
    const firstDay = new Date(this.currentYear, this.currentMonth, 1).getDay();
    const daysInMonth = new Date(this.currentYear, this.currentMonth + 1, 0).getDate();
    const daysInPrev = new Date(this.currentYear, this.currentMonth, 0).getDate();
    const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

    html += '<div class="calendar-grid">';
    for (let i = 0; i < totalCells; i++) {
      let dayNum, dateStr, isOtherMonth;
      if (i < firstDay) {
        dayNum = daysInPrev - firstDay + i + 1;
        dateStr = toLocalDateStr(this.currentYear, this.currentMonth - 1, dayNum);
        isOtherMonth = true;
      } else if (i - firstDay >= daysInMonth) {
        dayNum = i - firstDay - daysInMonth + 1;
        dateStr = toLocalDateStr(this.currentYear, this.currentMonth + 1, dayNum);
        isOtherMonth = true;
      } else {
        dayNum = i - firstDay + 1;
        dateStr = toLocalDateStr(this.currentYear, this.currentMonth, dayNum);
        isOtherMonth = false;
      }

      let cssClass = 'calendar-cell';
      if (isOtherMonth) cssClass += ' other-month';
      if (dateStr === todayLocalStr()) cssClass += ' today';
      if (dateStr === this.selectedDate) cssClass += ' selected';

      html += `<div class="${cssClass}" data-date="${dateStr}">`;
      html += `<span>${dayNum}</span>`;

      if (!isOtherMonth && this.taskDates.has(dateStr)) {
        const status = this.dateStatus[dateStr] || 'none';
        html += `<span class="calendar-dot ${status}"></span>`;
      }

      html += '</div>';
    }
    html += '</div>';

    this.container.innerHTML = html;
    this._bindEvents();
  }

  _bindEvents() {
    this.container.querySelectorAll('.calendar-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.navigate(parseInt(btn.dataset.calNav));
      });
    });

    this.container.querySelectorAll('.calendar-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        if (cell.classList.contains('other-month')) return;
        this.selectDate(cell.dataset.date);
      });
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Calendar;
}
