// Jest manual mock for electron
const path = require('path');
const fs = require('fs');

// Each test file uses its own subdirectory under .test-data so they can run
// in parallel without one suite deleting another's in-flight data.json.
const dataDir = path.join(__dirname, '..', '..', '.test-data');
// Allow individual tests to pick a subdir via MOCK_USERDATA_SUBDIR env var
const subdir = process.env.MOCK_USERDATA_SUBDIR || 'test-user';
const mockUserData = path.join(dataDir, subdir);
if (!fs.existsSync(mockUserData)) {
  try { fs.mkdirSync(mockUserData, { recursive: true }); } catch {}
}

const mockApp = {
  getPath: (key) => {
    if (key === 'userData') return mockUserData;
    return mockUserData;
  },
};

module.exports = { app: mockApp };
