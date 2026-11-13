import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Windows Installer reserves one byte for the minor version and two for the patch.
const maxMinor = 255;
const maxPatch = 65535;

function isVersionNumber(text) {
  if (text.length === 0) return false;
  if (text.length > 1 && text.startsWith('0')) return false;

  for (const digit of text) {
    if (digit < '0' || digit > '9') return false;
  }
  return true;
}

function parseReleaseTag(tag) {
  const parts = tag.split('.');
  if (parts.length !== 3) return null;

  const [major, minor, patch] = parts;
  if (major !== 'v1') return null;
  if (!isVersionNumber(minor) || !isVersionNumber(patch)) return null;

  return { minor: Number(minor), patch: Number(patch) };
}

export function nextVersion(tags, currentTags = []) {
  if (currentTags.some(tag => parseReleaseTag(tag) !== null)) return null;

  let latest = null;
  for (const tag of tags) {
    const version = parseReleaseTag(tag);
    if (!version) continue;

    if (!latest || version.minor > latest.minor) {
      latest = version;
    } else if (version.minor === latest.minor && version.patch > latest.patch) {
      latest = version;
    }
  }
  if (!latest) return '1.0.0';

  let { minor, patch } = latest;
  if (patch >= maxPatch) {
    minor++;
    patch = 0;
  } else {
    patch++;
  }
  if (minor > maxMinor) {
    throw new Error('No more Windows installer versions are available under v1.');
  }
  return `1.${minor}.${patch}`;
}

function listTags(...args) {
  const result = execFileSync('git', ['tag', '--list', 'v1.*', ...args], { encoding: 'utf8' });
  return result.trim().split(/\r?\n/);
}

if (import.meta.main) {
  const allTags = listTags();
  const currentTags = listTags('--points-at', 'HEAD');
  const version = nextVersion(allTags, currentTags);
  if (version) {
    const config = join(process.env.RUNNER_TEMP, 'dashed-version.json');
    writeFileSync(config, JSON.stringify({ version }));
    appendFileSync(process.env.GITHUB_OUTPUT, `tag=v${version}\n`);
  }
}
