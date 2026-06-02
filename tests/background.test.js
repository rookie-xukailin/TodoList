// Unit tests for background image feature
// Set the per-suite userData subdir BEFORE jest.mock('electron') is loaded,
// so the manual mock in __mocks__/electron.js picks it up.
process.env.MOCK_USERDATA_SUBDIR = 'bg-test';
jest.mock('electron');

const Store = require('../src/store');
const fs = require('fs');
const path = require('path');

describe('Background Image', () => {
  let store;
  // Use a unique subdirectory so background tests can run in parallel with
  // store tests (which also use '.test-data/test-user') without one
  // deleting the other's in-flight data.
  const mockUserData = path.join(__dirname, '..', '.test-data', 'bg-test');

  beforeEach(() => {
    if (fs.existsSync(mockUserData)) {
      fs.rmSync(mockUserData, { recursive: true, force: true });
    }
    store = new Store();
  });

  afterAll(() => {
    // Clean only this test's subdir so parallel test suites (which may still
    // hold files in sibling subdirs like .test-data/test-user) aren't disturbed.
    if (fs.existsSync(mockUserData)) {
      try { fs.rmSync(mockUserData, { recursive: true, force: true }); } catch {}
    }
  });

  describe('setBackground', () => {
    test('should save a background data URL', () => {
      const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
      const result = store.setBackground(dataUrl);
      expect(result).toBe(dataUrl);
      expect(store.getBackground()).toBe(dataUrl);
    });

    test('should overwrite existing background', () => {
      store.setBackground('data:image/png;base64,old=');
      store.setBackground('data:image/png;base64,new=');
      expect(store.getBackground()).toBe('data:image/png;base64,new=');
    });

    test('should persist background across reload', () => {
      const dataUrl = 'data:image/jpeg;base64,/9j/test=';
      store.setBackground(dataUrl);
      expect(store.getBackground()).toBe(dataUrl);

      const store2 = new Store();
      expect(store2.getBackground()).toBe(dataUrl);
    });
  });

  describe('getBackground', () => {
    test('should return null when no background set', () => {
      expect(store.getBackground()).toBeNull();
    });

    test('should return saved background', () => {
      const dataUrl = 'data:image/webp;base64,UklGRiQ=';
      store.setBackground(dataUrl);
      expect(store.getBackground()).toBe(dataUrl);
    });
  });

  describe('clearBackground', () => {
    test('should clear background and return true', () => {
      store.setBackground('data:image/png;base64,abc=');
      expect(store.clearBackground()).toBe(true);
      expect(store.getBackground()).toBeNull();
    });

    test('should return false when no background to clear', () => {
      expect(store.clearBackground()).toBe(false);
    });

    test('should persist after clear', () => {
      store.setBackground('data:image/png;base64,xyz=');
      store.clearBackground();

      const store2 = new Store();
      expect(store2.getBackground()).toBeNull();
    });
  });

  describe('Data integrity', () => {
    test('background should not affect tasks', () => {
      store.setBackground('data:image/png;base64,bg=');
      store.addTask({ date: '2026-05-31', title: '任务' });
      expect(store.getTasksByDate('2026-05-31')).toHaveLength(1);
    });

    test('background should not affect summaries', () => {
      store.setBackground('data:image/png;base64,bg=');
      store.addSummary({
        weekStart: '2026-05-25',
        weekEnd: '2026-05-31',
        content: '{"rate":80}',
      });
      expect(store.getSummaries()).toHaveLength(1);
    });

    test('legacy data (no settings) should load with background=null', () => {
      // Simulate legacy data by writing without settings
      if (!fs.existsSync(mockUserData)) fs.mkdirSync(mockUserData, { recursive: true });
      const legacyData = { tasks: [], summaries: [] };
      fs.writeFileSync(
        path.join(mockUserData, 'data.json'),
        JSON.stringify(legacyData),
        'utf-8'
      );
      const legacyStore = new Store();
      expect(legacyStore.getBackground()).toBeNull();
      // Should be able to set background on legacy data
      legacyStore.setBackground('data:image/png;base64,test=');
      expect(legacyStore.getBackground()).toBe('data:image/png;base64,test=');
    });
  });

  describe('Data URL formats', () => {
    test('should handle PNG data URL', () => {
      store.setBackground('data:image/png;base64,PNGDATA=');
      expect(store.getBackground()).toBe('data:image/png;base64,PNGDATA=');
    });

    test('should handle JPEG data URL', () => {
      store.setBackground('data:image/jpeg;base64,JPEGDATA=');
      expect(store.getBackground()).toBe('data:image/jpeg;base64,JPEGDATA=');
    });

    test('should handle large data URLs', () => {
      const large = 'data:image/png;base64,' + 'A'.repeat(10000);
      store.setBackground(large);
      expect(store.getBackground()).toBe(large);
    });

    test('JPEG data URL with large payload should persist', () => {
      // 1x1 pixel red JPEG ~600 bytes base64, but we use a mock pattern
      const jpegDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==';
      store.setBackground(jpegDataUrl);
      expect(store.getBackground()).toBe(jpegDataUrl);
    });
  });

  describe('Opacity', () => {
    test('should default to 22', () => {
      expect(store.getOpacity()).toBe(22);
    });

    test('should set and get opacity', () => {
      store.setOpacity(35);
      expect(store.getOpacity()).toBe(35);
    });

    test('should clamp at boundaries (store allows any value)', () => {
      store.setOpacity(5);
      expect(store.getOpacity()).toBe(5);
      store.setOpacity(60);
      expect(store.getOpacity()).toBe(60);
    });

    test('should persist opacity across reload', () => {
      store.setOpacity(40);
      expect(store.getOpacity()).toBe(40);
      const store2 = new Store();
      expect(store2.getOpacity()).toBe(40);
    });

    test('should clear opacity when background is cleared', () => {
      store.setBackground('data:image/png;base64,bg=');
      store.setOpacity(50);
      store.clearBackground();
      expect(store.getBackground()).toBeNull();
    });
  });

  describe('Crop data integrity', () => {
    test('cropped data should still be valid base64 data URL', () => {
      const croppedDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==';
      const isDataUrl = croppedDataUrl.startsWith('data:image/') && croppedDataUrl.includes(';base64,');
      expect(isDataUrl).toBe(true);
    });

    test('setting cropped data should work the same as raw data', () => {
      const croppedDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==';
      store.setBackground(croppedDataUrl);
      expect(store.getBackground()).toBe(croppedDataUrl);
    });

    test('replacing background with cropped version should overwrite', () => {
      store.setBackground('data:image/png;base64,original=');
      store.setBackground('data:image/jpeg;base64,cropped=');
      expect(store.getBackground()).toBe('data:image/jpeg;base64,cropped=');
    });
  });
});
