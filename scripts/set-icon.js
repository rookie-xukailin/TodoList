// Manually embed icon into TodoList.exe using local rcedit
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const rcedit = path.join(__dirname, '..', 'node_modules', 'electron-winstaller', 'vendor', 'rcedit.exe');
const exe = path.join(__dirname, '..', 'dist', 'win-unpacked', 'TodoList.exe');
const icon = path.join(__dirname, '..', 'assets', 'app-icon.ico');

if (!fs.existsSync(rcedit)) {
  console.error('rcedit.exe not found at:', rcedit);
  process.exit(1);
}
if (!fs.existsSync(exe)) {
  console.error('TodoList.exe not found at:', exe);
  process.exit(1);
}
if (!fs.existsSync(icon)) {
  console.error('icon not found at:', icon);
  process.exit(1);
}

try {
  console.log('Embedding icon into TodoList.exe...');
  execSync(`"${rcedit}" "${exe}" --set-icon "${icon}"`, { stdio: 'inherit' });
  console.log('Icon embedded successfully.');
} catch (e) {
  console.error('rcedit failed:', e.message);
  process.exit(1);
}
