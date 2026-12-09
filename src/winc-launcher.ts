import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { basename, delimiter, join, resolve } from 'node:path';
import { isWindows } from './platform/index.js';
import { sanitizeWincExePath } from './workspace-prefs.js';

export interface WincPathDetectResult {
  found: boolean;
  path: string;
}

export interface WincPathDetectDeps {
  env?: Record<string, string | undefined>;
  isWindowsPlatform?: boolean;
  pathDelimiter?: string;
  existsSyncImpl?: (targetPath: string) => boolean;
  isFileImpl?: (targetPath: string) => boolean;
}

export type WincSpawnLike = (
  command: string,
  args: readonly string[],
  options: {
    detached: boolean;
    stdio: 'ignore';
    windowsHide?: boolean;
  }
) => Pick<ChildProcess, 'once' | 'unref'>;

export interface WincLaunchDeps {
  existsSyncImpl?: (targetPath: string) => boolean;
  isFileImpl?: (targetPath: string) => boolean;
  isDirectoryImpl?: (targetPath: string) => boolean;
  spawnImpl?: WincSpawnLike;
}

function defaultIsFile(targetPath: string): boolean {
  try {
    return statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function defaultIsDirectory(targetPath: string): boolean {
  try {
    return statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

function readPathEnvValue(env: Record<string, string | undefined>): string {
  if (typeof env.PATH === 'string' && env.PATH) return env.PATH;
  if (typeof env.Path === 'string' && env.Path) return env.Path;
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === 'PATH') {
      const val = env[key];
      if (typeof val === 'string' && val) return val;
    }
  }
  return '';
}

function cleanPathSegment(raw: string): string {
  let trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * 通过 PATH 环境变量自动探测 winc.exe 路径。
 * 兼容 PATH 指向安装根目录（如 ...\winc）及指向 bin 子目录（如 ...\winc\bin，其上层目录存放 winc.exe）两种常见布局。
 */
export function detectWincExeFromPath(deps: WincPathDetectDeps = {}): WincPathDetectResult {
  const env = deps.env || process.env;
  const isWin = deps.isWindowsPlatform !== undefined ? deps.isWindowsPlatform : isWindows();
  const pathDelim = deps.pathDelimiter || (isWin ? ';' : delimiter);
  const checkExists = deps.existsSyncImpl || existsSync;
  const checkIsFile = deps.isFileImpl || defaultIsFile;

  const rawPathEnv = readPathEnvValue(env);
  if (!rawPathEnv) {
    return { found: false, path: '' };
  }

  const seenDirs = new Set<string>();
  const seenCandidates = new Set<string>();
  const segments = rawPathEnv.split(pathDelim);

  const isExistingExe = (candidate: string): boolean => {
    const key = isWin ? candidate.toLowerCase() : candidate;
    if (seenCandidates.has(key)) return false;
    seenCandidates.add(key);
    return checkExists(candidate) && checkIsFile(candidate);
  };

  for (const rawSegment of segments) {
    const dir = cleanPathSegment(rawSegment);
    if (!dir) continue;
    const dirKey = isWin ? dir.toLowerCase() : dir;
    if (seenDirs.has(dirKey)) continue;
    seenDirs.add(dirKey);

    const directExe = join(dir, 'winc.exe');
    if (isExistingExe(directExe)) {
      return { found: true, path: directExe };
    }

    const hasShimInDir =
      checkExists(join(dir, 'winc.cmd')) ||
      checkExists(join(dir, 'winc.bat')) ||
      checkExists(join(dir, 'winc')) ||
      basename(dir).toLowerCase() === 'bin';

    if (hasShimInDir) {
      const parentExe = resolve(dir, '..', 'winc.exe');
      if (isExistingExe(parentExe)) {
        return { found: true, path: parentExe };
      }
    }
  }

  return { found: false, path: '' };
}

/**
 * 使用指定的 winc.exe 打开目标项目目录，执行形式等效于：
 * "<winc.exe>" "<projectPath>"
 */
export async function launchWincProject(
  rawWincExePath: string,
  rawProjectPath: string,
  deps: WincLaunchDeps = {}
): Promise<{ exePath: string; projectPath: string }> {
  const exePath = sanitizeWincExePath(rawWincExePath);
  if (!exePath) {
    throw new Error('未指定有效的 winc.exe 路径');
  }
  const projectPath = typeof rawProjectPath === 'string' ? rawProjectPath.trim() : '';
  if (!projectPath) {
    throw new Error('当前会话未关联本地项目目录');
  }

  const checkExists = deps.existsSyncImpl || existsSync;
  const checkIsFile = deps.isFileImpl || defaultIsFile;
  const checkIsDir = deps.isDirectoryImpl || defaultIsDirectory;
  const spawnFn: WincSpawnLike =
    deps.spawnImpl ||
    ((cmd, args, opts) => spawn(cmd, args, opts));

  if (!checkExists(exePath) || !checkIsFile(exePath)) {
    throw new Error(`指定的 winc.exe 不存在或不可访问: ${exePath}`);
  }
  if (!checkExists(projectPath) || !checkIsDir(projectPath)) {
    throw new Error(`项目目录不存在或不可访问: ${projectPath}`);
  }

  await new Promise<void>((resolveLaunch, rejectLaunch) => {
    let settled = false;
    const child = spawnFn(exePath, [projectPath], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.once('error', (err) => {
      if (settled) return;
      settled = true;
      rejectLaunch(err instanceof Error ? err : new Error(String(err)));
    });
    child.once('spawn', () => {
      if (settled) return;
      settled = true;
      try {
        child.unref();
      } catch {
        // ignore unref error
      }
      resolveLaunch();
    });
  });

  return { exePath, projectPath };
}
