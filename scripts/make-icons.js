// Cross-platform icon preparation script
// - Windows: verifies .ico exists (already generated manually)
// - macOS: generates a 512x512 PNG for electron-builder (accepts PNG >= 512x512)
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const assetsDir = path.join(__dirname, '..', 'assets');
const srcPng = path.join(assetsDir, 'app-icon.png');
const outPng512 = path.join(assetsDir, 'app-icon-512.png');

async function main() {
  if (!fs.existsSync(srcPng)) {
    console.error('Source PNG not found at:', srcPng);
    process.exit(1);
  }

  console.log('Generating 512x512 PNG for macOS...');
  await sharp(srcPng)
    .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(outPng512);

  console.log('macOS icon generated at:', outPng512);

  // On Windows, also verify the .ico exists
  if (process.platform === 'win32') {
    const icoPath = path.join(assetsDir, 'app-icon.ico');
    if (!fs.existsSync(icoPath)) {
      console.warn('WARNING: app-icon.ico not found — Windows builds will lack an icon.');
    } else {
      console.log('Windows ICO found at:', icoPath);
    }
  }

  console.log('Icon preparation complete.');
}

main().catch(e => {
  console.error('Icon generation failed:', e.message);
  process.exit(1);
});
