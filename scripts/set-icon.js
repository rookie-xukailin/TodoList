// Post-build: embed icon into the packaged executable
// Windows: uses rcedit.exe from electron-winstaller to embed .ico into .exe
// macOS: electron-builder handles .icns embedding automatically (no action needed)
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';

if (IS_MAC) {
  console.log('macOS: electron-builder embeds the icon automatically via the .icns/.png config.');
  console.log('No post-build icon step needed. Skipping.');
  process.exit(0);
}

if (!IS_WIN) {
  console.log('Unsupported platform for set-icon. Skipping.');
  process.exit(0);
}

// ── Windows: embed ICO into the exe ──
const rcedit = path.join(__dirname, '..', 'node_modules', 'electron-winstaller', 'vendor', 'rcedit.exe');
const exe = path.join(__dirname, '..', 'dist', 'win-unpacked', 'TodoList.exe');
const icon = path.join(__dirname, '..', 'assets', 'app-icon.ico');

if (!fs.existsSync(rcedit)) {
  console.error('rcedit.exe not found at:', rcedit);
  console.error('Skipping icon embedding — the exe will use the default Electron icon.');
  process.exit(0);
}
if (!fs.existsSync(exe)) {
  console.error('TodoList.exe not found at:', exe);
  console.error('Run electron-builder --win --dir first.');
  process.exit(1);
}
if (!fs.existsSync(icon)) {
  console.error('app-icon.ico not found at:', icon);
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
