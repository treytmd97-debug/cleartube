const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const hasRepoAdd = (() => { try { execFileSync('which', ['repo-add'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const pkg = fs.existsSync(path.join(root, 'dist'))
  ? fs.readdirSync(path.join(root, 'dist')).find((f) => f.endsWith('.pacman'))
  : null;

test('buildsPacmanSourceWithRealFiles', { skip: !hasRepoAdd || !pkg ? 'needs repo-add and a built .pacman in dist/' : false }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-repo-'));
  execFileSync('bash', [path.join(root, 'scripts/pacman-repo.sh'), path.join(root, 'dist', pkg), out], { stdio: 'ignore' });
  for (const f of ['cleartube.db', 'cleartube.db.tar.gz', 'cleartube.files', 'cleartube.files.tar.gz', pkg]) {
    const st = fs.lstatSync(path.join(out, f));
    assert.ok(st.isFile() && !st.isSymbolicLink(), `${f} should be a real file`);
  }
  const listing = execFileSync('tar', ['-tzf', path.join(out, 'cleartube.db')], { encoding: 'utf8' });
  const { version } = require('../package.json');
  assert.match(listing, new RegExp(`^cleartube-${version.replace(/\./g, '\\.')}-1/`, 'm'));
});
