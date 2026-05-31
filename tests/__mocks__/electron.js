// Jest manual mock for electron
const path = require('path');

const mockUserData = path.join(__dirname, '..', '..', '.test-data', 'test-user');

const mockApp = {
  getPath: (key) => {
    if (key === 'userData') return mockUserData;
    return mockUserData;
  },
};

module.exports = { app: mockApp };
