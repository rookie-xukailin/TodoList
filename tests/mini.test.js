// Unit tests for mini window logic (pure functions)

describe('Mini Window Logic', () => {
  describe('Task rendering helpers', () => {
    function esc(text) {
      const div = { textContent: '' };
      div.textContent = text;
      return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function getStatsText(tasks) {
      const completed = tasks.filter((t) => t.completed).length;
      const total = tasks.length;
      if (total > 0) return `完成 ${completed} / ${total}`;
      return '';
    }

    function getEmptyMessage(total) {
      return total === 0 ? '今日暂无计划' : null;
    }

    const sampleTasks = [
      { id: '1', title: '买菜', completed: true },
      { id: '2', title: '写报告', completed: false },
      { id: '3', title: '健身', completed: false },
    ];

    test('stats shows completed/total', () => {
      expect(getStatsText(sampleTasks)).toBe('完成 1 / 3');
    });

    test('stats empty string when no tasks', () => {
      expect(getStatsText([])).toBe('');
    });

    test('empty message when no tasks', () => {
      expect(getEmptyMessage(0)).toBe('今日暂无计划');
      expect(getEmptyMessage(3)).toBeNull();
    });

    test('esc escapes HTML', () => {
      const result = esc('<script>alert("xss")</script>');
      expect(result).not.toContain('<script>');
      expect(result).toContain('&lt;');
    });

    test('all tasks done shows 3/3', () => {
      const tasks = [
        { id: '1', title: 'A', completed: true },
        { id: '2', title: 'B', completed: true },
        { id: '3', title: 'C', completed: true },
      ];
      expect(getStatsText(tasks)).toBe('完成 3 / 3');
    });
  });

  describe('Drag delta calculation', () => {
    function computeNewBounds(dragStart, screenEnd, winStart) {
      const dx = screenEnd.x - dragStart.x;
      const dy = screenEnd.y - dragStart.y;
      return {
        x: winStart.x + dx,
        y: winStart.y + dy,
      };
    }

    test('drag right 100px moves x+100', () => {
      const result = computeNewBounds(
        { x: 500, y: 300 },
        { x: 600, y: 300 },
        { x: 1000, y: 400 }
      );
      expect(result.x).toBe(1100);
      expect(result.y).toBe(400);
    });

    test('drag up 50px moves y-50', () => {
      const result = computeNewBounds(
        { x: 500, y: 300 },
        { x: 500, y: 250 },
        { x: 800, y: 200 }
      );
      expect(result.x).toBe(800);
      expect(result.y).toBe(150);
    });

    test('no drag returns same position', () => {
      const result = computeNewBounds(
        { x: 500, y: 300 },
        { x: 500, y: 300 },
        { x: 1000, y: 400 }
      );
      expect(result.x).toBe(1000);
      expect(result.y).toBe(400);
    });
  });

  describe('Today date format', () => {
    function todayLocalStr() {
      const d = new Date();
      const y = String(d.getFullYear()).padStart(4, '0');
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }

    test('format is YYYY-MM-DD', () => {
      const str = todayLocalStr();
      expect(str).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    test('contains current year', () => {
      expect(todayLocalStr()).toContain(String(new Date().getFullYear()));
    });
  });
});
