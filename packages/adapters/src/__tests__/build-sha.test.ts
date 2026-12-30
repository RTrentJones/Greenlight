import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSha } from '../index';

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

describe('buildSha', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'greenlight-sha-'));
    // Keep git from walking up out of the temp dir into an enclosing repository.
    vi.stubEnv('GIT_CEILING_DIRECTORIES', tmpdir());
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it('stamps the checked-out commit even when GITHUB_SHA names another one', () => {
    git(dir, 'init', '-q');
    writeFileSync(join(dir, 'f'), 'x');
    git(dir, 'add', 'f');
    git(
      dir,
      ...['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false'],
      ...['commit', '-q', '-m', 'c'],
    );
    const head = git(dir, 'rev-parse', 'HEAD');
    // A promote run dispatched on main: GITHUB_SHA is main's old tip, the tree is the promoted commit.
    vi.stubEnv('GITHUB_SHA', '0'.repeat(40));
    expect(buildSha(dir)).toBe(head);
  });

  it('falls back to GITHUB_SHA outside a git checkout', () => {
    vi.stubEnv('GITHUB_SHA', 'a'.repeat(40));
    expect(buildSha(dir)).toBe('a'.repeat(40));
  });

  it('is undefined with neither', () => {
    vi.stubEnv('GITHUB_SHA', '');
    expect(buildSha(dir)).toBeUndefined();
  });
});
