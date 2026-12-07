import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const defaultRoot = fileURLToPath(new URL('../', import.meta.url));
export const LOCAL_TOOLCHAIN_CONFIG_NAME = '.gravitybox.local.json';

const vcvarsEnvCache = new Map();

/**
 * 读取根目录被 .gitignore 忽略的本机工具链配置文件 `.gravitybox.local.json`。
 * 文件不存在或内容无效时安全返回空对象。
 */
export function readLocalToolchainConfig(projectRoot = defaultRoot) {
  const configPath = join(projectRoot, LOCAL_TOOLCHAIN_CONFIG_NAME);
  if (!existsSync(configPath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(configPath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function hasMsvcEnv(env) {
  return Boolean(env && (env.VCINSTALLDIR || env.VCToolsInstallDir));
}

function resolveCmdExe(env) {
  const sysRoot = (env && (env.SystemRoot || env.WINDIR) ? String(env.SystemRoot || env.WINDIR).trim() : '') || 'C:\\Windows';
  return join(sysRoot, 'System32', 'cmd.exe');
}

/**
 * 在 Windows 下若尚未激活 MSVC 环境且配置了有效的 `vcvars64Path`，
 * 通过 cmd 子进程执行一次 vcvars64.bat 并捕获其环境变量映射。
 */
export async function loadVcvarsEnv(vcvars64Path, baseEnv = process.env) {
  const target = typeof vcvars64Path === 'string' ? vcvars64Path.trim() : '';
  if (!target || !existsSync(target)) return null;
  if (vcvarsEnvCache.has(target)) {
    return vcvarsEnvCache.get(target);
  }
  const cmdExe = resolveCmdExe(baseEnv);
  const { stdout } = await execFileAsync(
    cmdExe,
    ['/d', '/s', '/c', `"call "${target}" & set"`],
    {
      env: baseEnv,
      maxBuffer: 16e6,
      windowsHide: true,
      windowsVerbatimArguments: true,
    }
  );
  const captured = {};
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx);
    const val = line.slice(eqIdx + 1);
    captured[key] = val;
  }
  vcvarsEnvCache.set(target, captured);
  return captured;
}

/**
 * 合并本机 `.gravitybox.local.json` 中配置的 `vcvars64Path` 与 `makensisPath` 到构建环境变量中。
 */
export async function resolveWinBuildEnv(baseEnv = process.env, projectRoot = defaultRoot) {
  if (process.platform !== 'win32') return { ...baseEnv };
  const cfg = readLocalToolchainConfig(projectRoot);
  let merged = { ...baseEnv };

  if (!hasMsvcEnv(merged) && typeof cfg.vcvars64Path === 'string' && cfg.vcvars64Path.trim()) {
    try {
      const vcEnv = await loadVcvarsEnv(cfg.vcvars64Path, merged);
      if (vcEnv) {
        merged = { ...merged, ...vcEnv };
      }
    } catch {
      // 回退保留原始环境，交给下游工具报错提示
    }
  }

  const explicitMakensis = merged.MAKENSIS_PATH ? String(merged.MAKENSIS_PATH).trim() : '';
  if (!explicitMakensis && typeof cfg.makensisPath === 'string' && cfg.makensisPath.trim()) {
    const candidate = cfg.makensisPath.trim();
    if (existsSync(candidate)) {
      merged.MAKENSIS_PATH = candidate;
    }
  }

  return merged;
}
