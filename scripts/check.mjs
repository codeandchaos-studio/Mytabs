import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const errors = [];

function mustExist(rel) {
  if (!fs.existsSync(path.join(ROOT, rel))) errors.push(`Missing required file: ${rel}`);
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

if (manifest.manifest_version !== 3) errors.push('manifest_version must be 3');
if (manifest.name !== 'MyTabs') errors.push(`manifest.name must be "MyTabs", got "${manifest.name}"`);
if (manifest.name.length > 45) errors.push(`manifest.name exceeds 45 chars (${manifest.name.length})`);
if (!manifest.description || manifest.description.length > 132) {
  errors.push(`manifest.description must be 1..132 chars, got ${manifest.description?.length || 0}`);
}
if (manifest.version !== pkg.version) errors.push(`Version mismatch: manifest=${manifest.version} package.json=${pkg.version}`);
if (!Array.isArray(manifest.permissions) || !manifest.permissions.includes('identity')) {
  errors.push('manifest.permissions must include "identity"');
}

for (const iconPath of Object.values(manifest.icons || {})) mustExist(iconPath);
mustExist('assets/logo.png');
mustExist('assets/favicon.png');
mustExist('assets/screenshot.jpg');
mustExist('newtab.html');
mustExist('engine.html');

if (fs.existsSync(path.join(ROOT, 'js', 'updater.js'))) errors.push('js/updater.js must not exist');
if (fs.existsSync(path.join(ROOT, 'js', 'unzip.js'))) errors.push('js/unzip.js must not exist');

const SECURITY_FORBIDDEN_JS = [
  { name: 'filesystem write API (showDirectoryPicker)', re: /\bshowDirectoryPicker\b/ },
  { name: 'filesystem write API (createWritable)', re: /\bcreateWritable\b/ },
  { name: 'runtime self-reload (chrome.runtime.reload)', re: /\bchrome\.runtime\.reload\b/ },
  { name: 'dynamic code execution (eval/Function/document.write)', re: /(\beval\s*\(|new\s+Function\s*\(|document\.write\s*\()/ },
  { name: 'HTTP Basic Auth feed probe (/feed/atom)', re: /\/feed\/atom\b/i },
];

const wallpapers = ['sunset', 'summit', 'aurora', 'peaks', 'dawn', 'drift', 'emerald', 'valley', 'meadow', 'skyline'];
for (const w of wallpapers) {
  mustExist(`assets/wall-${w}.jpg`);
  mustExist(`assets/wall-${w}-thumb.jpg`);
}

const FORBIDDEN = [
  { name: 'legacy brand', re: new RegExp([['better', 'tab'].join(''), ['better', '-tab'].join(''), ['ra', 'hul'].join('')].join('|'), 'i') },
  { name: 'em dash', re: /\u2014/ },
  { name: 'forbidden term', re: new RegExp('\\b(' + [['cl','aude'],['chat','gpt'],['gem','ini'],['per','plexity'],['cop','ilot'],['open','ai'],['anth','ropic'],['l','lm']].map(p => p.join('')).join('|') + ')\\b', 'i') },
];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.git', 'dist', 'release', 'vendor', 'node_modules', 'website'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (/\.(js|mjs|html|css|json|md|yml)$/i.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      const rel = path.relative(ROOT, full);
      for (const rule of FORBIDDEN) {
        if (rule.re.test(text)) errors.push(`${rel}: matched ${rule.name}`);
      }
      if (/^js[\\/].+\.js$/i.test(rel)) {
        for (const rule of SECURITY_FORBIDDEN_JS) {
          if (rule.re.test(text)) errors.push(`${rel}: matched ${rule.name}`);
        }
      }
    }
  }
}
walk(ROOT);

if (errors.length) {
  console.error('Verification failed:\n' + errors.map((e) => ' - ' + e).join('\n'));
  process.exit(1);
}
console.log(`All checks passed for MyTabs v${manifest.version}.`);
