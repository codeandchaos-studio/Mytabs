import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();

/** Extract bullet items for a specific version tag from CHANGELOG.md. */
export function extractChangelogBullets(changelogText, tag) {
  const cleanTag = String(tag || '').trim().replace(/^v/i, '');
  const lines = String(changelogText || '').split(/\r?\n/);
  const headingRe = new RegExp(`^##\\s+\\[?v?${cleanTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]?(\\s|$)`, 'i');

  let inside = false;
  const bullets = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!inside) {
      if (headingRe.test(line)) inside = true;
      continue;
    }
    if (/^##\s+/.test(line)) break;
    if (line.startsWith('- ') || line.startsWith('* ')) {
      bullets.push('- ' + line.slice(2).trim());
    }
  }
  return bullets;
}

/** Fallback: turn git commit subjects since the previous tag into plain bullets. */
export function extractGitFallbackBullets(tag, cwd = ROOT) {
  try {
    const tagsRaw = execFileSync('git', ['tag', '--sort=-v:refname'], { cwd, encoding: 'utf8' });
    const tags = tagsRaw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const prevTag = tags.find((t) => t !== tag);
    const range = prevTag ? `${prevTag}..HEAD` : 'HEAD';
    const logRaw = execFileSync('git', ['log', range, '--no-merges', '--pretty=format:%s'], { cwd, encoding: 'utf8' });
    const subjects = logRaw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((s) => !/^merge\b/i.test(s))
      .map((s) => s.replace(/^(feat|fix|chore|docs|style|refactor|release)(\([^)]+\))?:\s*/i, '').trim())
      .map((s) => s.replace(/^release\s+v?\d+\.\d+\.\d+:\s*/i, '').trim())
      .filter(Boolean)
      .map((s) => '- ' + s[0].toUpperCase() + s.slice(1));
    return [...new Set(subjects)].slice(0, 12);
  } catch {
    return [];
  }
}

export function buildReleaseBody({ tag, version, changelogText, fallbackBullets = [] }) {
  const fromChangelog = extractChangelogBullets(changelogText, tag || version);
  const highlights = fromChangelog.length ? fromChangelog : fallbackBullets;
  const highlightsBlock = highlights.length
    ? highlights.join('\n')
    : '- General stability improvements and polish across MyTabs.';

  return `## MyTabs ${tag} (tabs refined)

Built by **CODE & CHAOS** (\`we build stuff.\`). Official portal: https://mytabs.codeandchaos.dpdns.org/
100% free forever, private on your computer, with zero ads and zero tracking.

### What's New & Key Features
${highlightsBlock}

### How to Install on Chrome (1 Minute)
1. Download **MyTabs-Chrome-v${version}.zip** (or **MyTabs.zip**) below.
2. Right-click the ZIP file and click **Extract All** to get your \`MyTabs\` folder.
3. Open \`chrome://extensions\` in Chrome and turn **Developer mode** ON (top right).
4. Click **Load unpacked** and select your extracted \`MyTabs\` folder.

### Already Using MyTabs?
Open a new tab and click **Download** on the bottom-right notice (or open **Settings > About > Check now**), extract the ZIP over your \`MyTabs\` folder, and click **Reload** on \`chrome://extensions\`. All your saved apps, notes, widgets, and wallpapers stay safe.

### Downloads Included
- **For Chrome / Brave / Arc (Manual Install)**: \`MyTabs-Chrome-v${version}.zip\` and \`MyTabs.zip\`
- **For Microsoft Edge Add-ons Store**: \`MyTabs-Edge-v${version}.zip\`
- **Checksums**: \`MyTabs-Chrome-SHA256SUMS.txt\` and \`MyTabs-Edge-SHA256SUMS.txt\`
`;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('release-notes.mjs')) {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const version = manifest.version;
  const tag = process.argv[2] || `v${version}`;
  const outPath = process.argv[3] ? path.resolve(ROOT, process.argv[3]) : path.join(ROOT, 'release', 'RELEASE_NOTES.md');
  const changelogPath = path.join(ROOT, 'CHANGELOG.md');
  const changelogText = fs.existsSync(changelogPath) ? fs.readFileSync(changelogPath, 'utf8') : '';
  const hasChangelog = extractChangelogBullets(changelogText, tag || version).length > 0;
  const fallback = hasChangelog ? [] : extractGitFallbackBullets(tag, ROOT);
  const body = buildReleaseBody({ tag, version, changelogText, fallbackBullets: fallback });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, body, 'utf8');
  console.log(`Generated release notes -> ${path.relative(ROOT, outPath)} (${hasChangelog ? 'CHANGELOG.md' : 'git log fallback'})`);
}
