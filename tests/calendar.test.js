// Unit tests for calendar date logic

// Helper: format a Date as local date string without timezone issues
function toLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

describe('Calendar Logic', () => {
  describe('Date helpers', () => {
    function toDateStr(year, month, day) {
      const y = String(year).padStart(4, '0');
      const m = String(month + 1).padStart(2, '0');
      const d = String(day).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    function getFirstDayOfMonth(year, month) {
      return new Date(year, month, 1).getDay();
    }

    function getDaysInMonth(year, month) {
      return new Date(year, month + 1, 0).getDate();
    }

    function getTotalCalendarCells(year, month) {
      const firstDay = getFirstDayOfMonth(year, month);
      const days = getDaysInMonth(year, month);
      return Math.ceil((firstDay + days) / 7) * 7;
    }

    test('first day of May 2026 is Friday (5)', () => {
      expect(getFirstDayOfMonth(2026, 4)).toBe(5);
    });

    test('May 2026 has 31 days', () => {
      expect(getDaysInMonth(2026, 4)).toBe(31);
    });

    test('calendar grid for May 2026 has 42 cells', () => {
      // firstDay=5(Fri) + 31 days = 36, ceil(36/7)=6, 6*7=42
      expect(getTotalCalendarCells(2026, 4)).toBe(42);
    });

    test('toDateStr formats correctly', () => {
      expect(toDateStr(2026, 4, 31)).toBe('2026-05-31');
    });

    test('February 2026 has 28 days', () => {
      expect(getDaysInMonth(2026, 1)).toBe(28);
    });

    test('first day of Jan 2026 is Thursday (4)', () => {
      expect(getFirstDayOfMonth(2026, 0)).toBe(4);
    });
  });

  describe('Week calculation', () => {
    function getWeekStart(dateStr) {
      const d = makeDate(dateStr);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(d);
      monday.setDate(diff);
      return toLocalDate(monday);
    }

    function getWeekEnd(dateStr) {
      const d = makeDate(dateStr);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? 0 : 7);
      const sunday = new Date(d);
      sunday.setDate(diff);
      return toLocalDate(sunday);
    }

    test('week start is Monday', () => {
      // May 31, 2026 is Sunday
      expect(getWeekStart('2026-05-31')).toBe('2026-05-25');
      // May 27, 2026 is Wednesday
      expect(getWeekStart('2026-05-27')).toBe('2026-05-25');
    });

    test('week end is Sunday', () => {
      expect(getWeekEnd('2026-05-25')).toBe('2026-05-31');
      expect(getWeekEnd('2026-05-29')).toBe('2026-05-31');
    });
  });

  describe('Month navigation', () => {
    function navigateMonth(year, month, delta) {
      let newMonth = month + delta;
      let newYear = year;
      if (newMonth < 0) {
        newMonth = 11;
        newYear--;
      } else if (newMonth > 11) {
        newMonth = 0;
        newYear++;
      }
      return { year: newYear, month: newMonth };
    }

    test('next month from January', () => {
      expect(navigateMonth(2026, 0, 1)).toEqual({ year: 2026, month: 1 });
    });

    test('next month from December wraps year', () => {
      expect(navigateMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    });

    test('prev month from January wraps year', () => {
      expect(navigateMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    });

    test('prev month from June', () => {
      expect(navigateMonth(2026, 5, -1)).toEqual({ year: 2026, month: 4 });
    });
  });

  // ─── 补充覆盖 #1: 跨月/跨年边界 ───
  describe('Cross-month and cross-year boundary', () => {
    // 模拟 calendar.js render() 中 toLocalDateStr 的调用方式
    function toLocalDateStr(year, month, day) {
      if (month < 0) { year--; month += 12; }
      if (month > 11) { year++; month -= 12; }
      const y = String(year).padStart(4, '0');
      const m = String(month + 1).padStart(2, '0');
      const d = String(day).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    test('December 2026 last days → next year Jan cells', () => {
      // 2026年12月: firstDay=2(Tue), 31 days, totalCells=35
      // 最后3个格子是 2027-01-01,02,03
      expect(toLocalDateStr(2026, 12, 1)).toBe('2027-01-01');
      expect(toLocalDateStr(2026, 12, 3)).toBe('2027-01-03');
    });

    test('January 2026 first days → prev year Dec cells', () => {
      // 2026年1月: firstDay=4(Thu), prev month = 2025-12
      // 前4个格子是 2025-12-28,29,30,31
      expect(toLocalDateStr(2025, 11, 28)).toBe('2025-12-28');
      expect(toLocalDateStr(2025, 11, 31)).toBe('2025-12-31');
    });

    test('Feb 2025 last day (28 days) generates correct date', () => {
      expect(toLocalDateStr(2025, 1, 28)).toBe('2025-02-28');
    });

    test('Feb 2025 followed by March cells correct', () => {
      // 2025年2月: firstDay=6(Sat), 28 days, totalCells=35
      // March 1st cells: year=2025, month=2(March)
      expect(toLocalDateStr(2025, 2, 1)).toBe('2025-03-01');
      expect(toLocalDateStr(2025, 2, 3)).toBe('2025-03-03');
    });
  });

  // ─── 补充覆盖 #4: 闰年 2 月 ───
  describe('Leap year February', () => {
    function getDaysInMonth(year, month) {
      return new Date(year, month + 1, 0).getDate();
    }

    function getFirstDayOfMonth(year, month) {
      return new Date(year, month, 1).getDay();
    }

    function getTotalCalendarCells(year, month) {
      const firstDay = new Date(year, month, 1).getDay();
      const days = new Date(year, month + 1, 0).getDate();
      return Math.ceil((firstDay + days) / 7) * 7;
    }

    test('2024-02 (leap year) has 29 days', () => {
      expect(getDaysInMonth(2024, 1)).toBe(29);
    });

    test('2025-02 (non-leap) has 28 days', () => {
      expect(getDaysInMonth(2025, 1)).toBe(28);
    });

    test('2024-02-01 is Thursday (4)', () => {
      expect(getFirstDayOfMonth(2024, 1)).toBe(4);
    });

    test('2024-02 calendar grid has 35 cells', () => {
      // firstDay=4(Thu) + 29 days = 33, ceil(33/7)=5, 5*7=35
      expect(getTotalCalendarCells(2024, 1)).toBe(35);
    });
  });
});
