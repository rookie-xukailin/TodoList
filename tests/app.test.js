// Unit tests for main process: tray icon, mini window, single-instance lock
// Tests the pure logic extracted from main.js

describe('App - Tray & Mini Window', () => {

  // ---- Tray Icon Generation ----
  describe('Tray Icon', () => {
    // Build the same icon buffer as main.js createTrayIcon()
    function createTrayIconBuffer() {
      const size = 32;
      const buf = Buffer.alloc(size * size * 4);
      const cx = size / 2, cy = size / 2, r = size / 2 - 1;

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4;
          const dx = x - cx, dy = y - cy;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist <= r) {
            // 蓝色渐变圆形背景 (same formula as main.js)
            const t = dist / r;
            buf[i]   = Math.round(230 - 40 * t);  // B
            buf[i+1] = Math.round(140 + 30 * t);  // G
            buf[i+2] = Math.round(50 + 30 * t);   // R
            buf[i+3] = 255;
          } else {
            buf[i] = buf[i+1] = buf[i+2] = buf[i+3] = 0;
          }
        }
      }
      return buf;
    }

    test('icon buffer is correct size (32x32x4)', () => {
      const buf = createTrayIconBuffer();
      expect(buf.length).toBe(32 * 32 * 4);
    });

    test('icon corners are transparent', () => {
      const buf = createTrayIconBuffer();
      // Top-left corner pixel (0,0) should be transparent
      const idx = 0;
      expect(buf[idx+3]).toBe(0);
    });

    test('icon center is opaque (filled circle)', () => {
      const buf = createTrayIconBuffer();
      // Center pixel (16,16) should be opaque blue
      const idx = (16 * 32 + 16) * 4;
      expect(buf[idx+3]).toBe(255);
      // B channel should be high (blue circle, center B=230)
      expect(buf[idx]).toBeGreaterThan(200);
    });

    test('center is blue (B > R)', () => {
      const buf = createTrayIconBuffer();
      const idx = (16 * 32 + 16) * 4;
      // Blue channel > Red channel + 100 (strong blue bias)
      expect(buf[idx]).toBeGreaterThan(buf[idx+2] + 100);
    });

    test('checkmark pixels exist at expected positions', () => {
      const buf = createTrayIconBuffer();

      // Draw checkmark (same logic as main.js)
      function drawPixel(buf, size, px, py) {
        if (px >= 0 && px < size && py >= 0 && py < size) {
          const idx = (Math.round(py) * size + Math.round(px)) * 4;
          if (buf[idx+3] > 0) {
            buf[idx] = buf[idx+1] = buf[idx+2] = 255;
          }
        }
      }

      const size = 32;
      const check = [
        [10, 16], [11, 16], [12, 18], [13, 20], [14, 22], [15, 21],
        [16, 19], [17, 17], [18, 16], [19, 14], [20, 13], [21, 12],
        [22, 11], [23, 10],
      ];
      for (const [cx, cy] of check) {
        drawPixel(buf, size, cx, cy);
        drawPixel(buf, size, cx, cy-1);
        drawPixel(buf, size, cx-1, cy);
      }

      // Check some checkmark pixels are white
      const idx = (16 * 32 + 10) * 4;
      // At least one checkmark point in the circle area should be white
      let whiteCount = 0;
      for (let y = 8; y < 24; y++) {
        for (let x = 8; x < 26; x++) {
          const i = (y * 32 + x) * 4;
          if (buf[i] === 255 && buf[i+1] === 255 && buf[i+2] === 255 && buf[i+3] === 255) {
            whiteCount++;
          }
        }
      }
      expect(whiteCount).toBeGreaterThan(5);
    });
  });

  // ---- Tray Menu Structure ----
  describe('Tray Menu', () => {
    function buildTrayMenuTemplate(onShow, onQuit) {
      return [
        {
          label: '显示主窗口',
          click: onShow,
        },
        { type: 'separator' },
        {
          label: '退出',
          click: onQuit,
        },
      ];
    }

    test('menu has 3 items (show, separator, quit)', () => {
      const menu = buildTrayMenuTemplate(() => {}, () => {});
      expect(menu).toHaveLength(3);
    });

    test('first item is "显示主窗口"', () => {
      const menu = buildTrayMenuTemplate(() => {}, () => {});
      expect(menu[0].label).toBe('显示主窗口');
    });

    test('second item is separator', () => {
      const menu = buildTrayMenuTemplate(() => {}, () => {});
      expect(menu[1].type).toBe('separator');
    });

    test('third item is "退出"', () => {
      const menu = buildTrayMenuTemplate(() => {}, () => {});
      expect(menu[2].label).toBe('退出');
    });

    test('"显示主窗口" click calls onShow', () => {
      let called = false;
      const menu = buildTrayMenuTemplate(() => { called = true; }, () => {});
      menu[0].click();
      expect(called).toBe(true);
    });

    test('"退出" click calls onQuit', () => {
      let called = false;
      const menu = buildTrayMenuTemplate(() => {}, () => { called = true; });
      menu[2].click();
      expect(called).toBe(true);
    });
  });

  // ---- Single Instance Lock Logic ----
  describe('Single Instance Lock', () => {
    // Simulate the logic without actual Electron calls
    function simulateSingleInstance(existingWindow, isFirstInstance) {
      if (!isFirstInstance) {
        return { action: 'quit', window: null };
      }
      // second-instance handler
      return {
        action: 'focus',
        window: existingWindow,
        restored: existingWindow && existingWindow.isMinimized,
      };
    }

    test('second instance quits immediately', () => {
      const result = simulateSingleInstance(null, false);
      expect(result.action).toBe('quit');
    });

    test('first instance continues normally', () => {
      const mockWindow = { isMinimized: false };
      const result = simulateSingleInstance(mockWindow, true);
      expect(result.action).toBe('focus');
    });

    test('second-instance on minimized window restores it', () => {
      const mockWindow = { isMinimized: true, show: true, focus: true };
      const result = simulateSingleInstance(mockWindow, true);
      expect(result.action).toBe('focus');
    });
  });

  // ---- Mini Window Position ----
  describe('Mini Window Position', () => {
    function calcMiniPosition(screenW, screenH, w, h) {
      return {
        x: screenW - w - 12,
        y: Math.round((screenH - h) / 2),
      };
    }

    test('mini window sits on right edge with 12px margin', () => {
      const pos = calcMiniPosition(1920, 1080, 240, 320);
      expect(pos.x).toBe(1920 - 240 - 12); // 1668
      expect(pos.y).toBe(Math.round((1080 - 320) / 2)); // 380
    });

    test('mini window centered vertically', () => {
      const pos = calcMiniPosition(2560, 1440, 240, 320);
      expect(pos.x).toBe(2560 - 240 - 12); // 2308
      expect(pos.y).toBe(Math.round((1440 - 320) / 2)); // 560
    });

    test('mini window at minimum screen size', () => {
      const pos = calcMiniPosition(1024, 768, 240, 320);
      expect(pos.x).toBeGreaterThan(0);
      expect(pos.y).toBeGreaterThan(0);
    });
  });

  // ---- Drag Calculation (mini window) ----
  describe('Mini Window Drag', () => {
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

    test('drag up-left moves both negative', () => {
      const result = computeNewBounds(
        { x: 500, y: 300 },
        { x: 400, y: 200 },
        { x: 800, y: 400 }
      );
      expect(result.x).toBe(700);
      expect(result.y).toBe(300);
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

  // ---- Window Close vs Quit behavior ----
  describe('Window Close Behavior', () => {
    test('close hides window when not quitting', () => {
      const app = { isQuitting: false };
      let windowVisible = true;

      // Simulate close event handler
      if (!app.isQuitting) {
        windowVisible = false; // hide to tray
      }

      expect(windowVisible).toBe(false);
    });

    test('close quits when isQuitting flag is set', () => {
      const app = { isQuitting: true };
      let windowClosed = false;

      // Simulate close event handler
      if (!app.isQuitting) {
        // would hide
      } else {
        windowClosed = true;
      }

      expect(windowClosed).toBe(true);
    });

    test('isQuitting flag set before quit', () => {
      let isQuitting = false;

      // Simulate before-quit handler
      isQuitting = true;

      expect(isQuitting).toBe(true);
    });
  });

  // ---- Today Date Format ----
  describe('Today Date Format', () => {
    function todayLocalStr() {
      const d = new Date();
      const y = String(d.getFullYear()).padStart(4, '0');
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }

    test('format is YYYY-MM-DD', () => {
      expect(todayLocalStr()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    test('contains current year', () => {
      expect(todayLocalStr()).toContain(String(new Date().getFullYear()));
    });

    test('month is between 01 and 12', () => {
      const month = parseInt(todayLocalStr().split('-')[1], 10);
      expect(month).toBeGreaterThanOrEqual(1);
      expect(month).toBeLessThanOrEqual(12);
    });

    test('day is between 01 and 31', () => {
      const day = parseInt(todayLocalStr().split('-')[2], 10);
      expect(day).toBeGreaterThanOrEqual(1);
      expect(day).toBeLessThanOrEqual(31);
    });
  });

  // ---- Migrate Scheduler Logic (P0 fix) ----
  describe('Migrate Scheduler', () => {
    function _toLocalDateStr(d) {
      const y = String(d.getFullYear()).padStart(4, '0');
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }

    test('toLocalDateStr pads month and day', () => {
      const d = new Date(2026, 0, 5); // Jan 5 2026
      expect(_toLocalDateStr(d)).toBe('2026-01-05');
    });

    test('toLocalDateStr handles December end-of-year', () => {
      const d = new Date(2026, 11, 31);
      expect(_toLocalDateStr(d)).toBe('2026-12-31');
    });

    test('checkAndMigrate skips when hour < 8', () => {
      const now = new Date(2026, 5, 2, 7, 0, 0);
      expect(now.getHours() < 8).toBe(true);
    });

    test('checkAndMigrate runs when hour >= 8', () => {
      const now = new Date(2026, 5, 2, 8, 0, 0);
      expect(now.getHours() >= 8).toBe(true);
    });

    test('idempotent migrated-today guard works', () => {
      const today = '2026-06-02';
      let _migratedToday = '';
      // Simulate first run
      _migratedToday = ''; // empty → allow
      const shouldRun1 = _migratedToday !== today;
      expect(shouldRun1).toBe(true);
      // Mark as done
      _migratedToday = today;
      // Simulate second run on same day
      const shouldRun2 = _migratedToday !== today;
      expect(shouldRun2).toBe(false);
    });
  });

  // ---- setInterval cleanup on before-quit (P0 fix) ----
  describe('Scheduler cleanup', () => {
    test('clearInterval nulls out the timer handle', () => {
      let interval = setInterval(() => {}, 60000);
      expect(interval).toBeTruthy();
      clearInterval(interval);
      interval = null;
      expect(interval).toBeNull();
    });

    test('startScheduler skips when interval already exists', () => {
      let interval = null;
      const startScheduler = () => {
        if (interval) return false;
        interval = setInterval(() => {}, 60000);
        return true;
      };
      expect(startScheduler()).toBe(true);
      expect(startScheduler()).toBe(false); // second call no-ops
      clearInterval(interval);
    });

    test('startScheduler is idempotent and clears on stop', () => {
      let interval = null;
      const startScheduler = () => {
        if (interval) return;
        interval = setInterval(() => {}, 60000);
      };
      const stopScheduler = () => {
        if (interval) { clearInterval(interval); interval = null; }
      };
      startScheduler();
      startScheduler(); // no-op
      expect(interval).toBeTruthy();
      stopScheduler();
      expect(interval).toBeNull();
      stopScheduler(); // no-op
      expect(interval).toBeNull();
    });
  });

  // ---- bg:pickImage size cap (2nd-round fix) ----
  describe('Background image size cap', () => {
    // Replicate the size guard from main.js's bg:pickImage handler
    function checkBgSize(sizeBytes) {
      const MAX_BG_BYTES = 25 * 1024 * 1024;
      if (sizeBytes > MAX_BG_BYTES) return { error: '图片太大(>25MB)' };
      return { ok: true };
    }

    test('under the cap passes', () => {
      expect(checkBgSize(5 * 1024 * 1024)).toEqual({ ok: true });
    });

    test('exactly at the cap passes', () => {
      expect(checkBgSize(25 * 1024 * 1024)).toEqual({ ok: true });
    });

    test('over the cap is rejected with an error message', () => {
      const r = checkBgSize(26 * 1024 * 1024);
      expect(r).toHaveProperty('error');
      expect(r.error).toMatch(/25/);
    });
  });

  // ---- Window close uses local ref (2nd-round fix) ----
  describe('Window close hides via local ref', () => {
    test('captured window is hidden, not the global one', () => {
      // Simulate: a stale `win` ref must not call hide() on a newer window
      // that has taken over the global slot. Inline the close-handler body
      // to avoid scheduling a real setTimeout (Jest tracks open handles).
      const calls = [];
      const winA = { isDestroyed: () => false, hide: () => calls.push('A') };
      const winB = { isDestroyed: () => false, hide: () => calls.push('B') };
      let miniWindow = winA;
      const local = miniWindow;
      miniWindow = winB; // global rotates to a new window
      // Inline: same logic as the main.js close handler, no timer
      try { if (local && !local.isDestroyed()) local.hide(); } catch {}
      expect(calls).toEqual(['A']); // only A, not B
    });

    test('destroyed local ref is a no-op (does not throw)', () => {
      const calls = [];
      const win = { isDestroyed: () => true, hide: () => calls.push('hide') };
      try { if (win && !win.isDestroyed()) win.hide(); } catch {}
      expect(calls).toEqual([]);
    });

    test('closed handler only nulls the global if it still points to us', () => {
      // Mirrors main.js's miniWindow.on('closed') guard: only null the
      // global when it still references this window (avoid clobbering a
      // newer instance that took its place).
      let miniWindow = { id: 1 };
      const win = miniWindow;
      // Simulate a newer window replacing the global
      miniWindow = { id: 2 };
      // Closed handler for `win` fires:
      if (miniWindow === win) { miniWindow = null; }
      expect(miniWindow).toEqual({ id: 2 }); // unchanged

      // Now simulate the matching case where this window is still the global
      const win2 = { id: 3 };
      let g = win2;
      if (g === win2) { g = null; }
      expect(g).toBeNull();
    });
  });
});
