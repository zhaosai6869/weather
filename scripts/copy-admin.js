const fs = require('fs');
const path = require('path');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(from, to);
    } else {
      if (entry.name.endsWith('.map')) continue;
      fs.copyFileSync(from, to);
    }
  }
}

const root = path.resolve(__dirname, '..');
const layuiSrc = path.join(root, 'node_modules', 'layui', 'dist');
const layuiDest = path.join(root, 'admin', 'lib', 'layui');

if (!fs.existsSync(layuiSrc)) {
  console.warn('未找到 node_modules/layui/dist，请先 npm install');
  process.exit(0);
}

fs.rmSync(layuiDest, { recursive: true, force: true });
copyDir(layuiSrc, layuiDest);
console.log('已复制 Layui 到 admin/lib/layui');
