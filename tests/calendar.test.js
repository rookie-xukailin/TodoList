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
});
