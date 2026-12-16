// Used by the Release workflow: refuses a version pacman could never upgrade to.
// Usage: node scripts/check-version.js <version>
const FORMAT = /^\d+\.\d+\.\d+$/;

function checkVersion(next, current) {
  if (!FORMAT.test(next)) {
    return { ok: false, message: `"${next}" isn't a version. Type three numbers like 1.2.1 (no "v").` };
  }
  const a = next.split('.').map(Number);
  const b = current.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) break;
    if (a[i] < b[i]) {
      return { ok: false, message: `${next} is lower than the current version ${current}; updates would never install it.` };
    }
  }
  return { ok: true, message: `${next} is OK (current version ${current}).` };
}

if (require.main === module) {
  const { version } = require('../package.json');
  const r = checkVersion(process.argv[2] || '', version);
  console.log(r.message);
  process.exit(r.ok ? 0 : 1);
}

module.exports = { checkVersion };
