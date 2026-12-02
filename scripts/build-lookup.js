// Copies the shared Firebase bundle and sync helpers into the Look Up app (lookup/ui/lib).
// Run before building its installer: node scripts/build-lookup.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'lookup', 'ui', 'lib');
fs.mkdirSync(out, { recursive: true });
for (const f of ['core.js', 'sync.js', 'package.json']) fs.copyFileSync(path.join(root, 'shared', f), path.join(out, f));
console.log('Look Up: shared files copied to lookup/ui/lib');
