import type { CDP } from './cdp.js';
import {
  clampTerminalFontSizePx,
  DEFAULT_WORKSPACE_PREFS,
  sanitizeCssFontFamily,
  type WorkspaceLayoutPreferences,
} from './workspace-prefs.js';

export const TERMINAL_TYPOGRAPHY_GLOBAL_KEY = '__GRAVITYBOX_TERMINAL_TYPOGRAPHY_V1__';

export interface TerminalTypographyPayload {
  fontFamily: string;
  fontSize: number;
  primaryFont: string;
}

const GENERIC_FONT_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-monospace',
  'ui-sans-serif',
  'ui-serif',
  'ui-rounded',
]);

/**
 * 判断终端字体与字号配置是否处于与 Antigravity 原生一致的默认值（空字体 / 13px）。
 */
export function isDefaultTerminalTypography(
  prefs: Pick<WorkspaceLayoutPreferences, 'terminalFontFamily' | 'terminalFontSizePx'>
): boolean {
  const cleanFamily = sanitizeCssFontFamily(prefs.terminalFontFamily);
  const clampedSize = clampTerminalFontSizePx(prefs.terminalFontSizePx, DEFAULT_WORKSPACE_PREFS.terminalFontSizePx);
  return cleanFamily === '' && clampedSize === DEFAULT_WORKSPACE_PREFS.terminalFontSizePx;
}

/**
 * 规整面向 xterm.js 的 fontFamily 字符串，确保安全清洗并始终兜底 monospace。
 */
export function resolveXtermFontFamily(rawFontFamily: unknown): string {
  const cleaned = sanitizeCssFontFamily(rawFontFamily);
  if (!cleaned) return 'monospace';
  const rawParts = cleaned
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);
  if (rawParts.length === 0) return 'monospace';

  const normalizedParts: string[] = [];
  let hasMonospace = false;
  for (const part of rawParts) {
    const lower = part.toLowerCase();
    if (lower === 'monospace') {
      hasMonospace = true;
      normalizedParts.push('monospace');
      continue;
    }
    const isQuoted =
      (part.startsWith('"') && part.endsWith('"') && part.length >= 2) ||
      (part.startsWith("'") && part.endsWith("'") && part.length >= 2);
    if (isQuoted || GENERIC_FONT_FAMILIES.has(lower) || !/\s/.test(part)) {
      normalizedParts.push(part);
    } else {
      normalizedParts.push(`"${part}"`);
    }
  }
  if (!hasMonospace) {
    normalizedParts.push('monospace');
  }
  return normalizedParts.join(', ');
}

function extractPrimaryFont(resolvedFontFamily: string): string {
  const parts = resolvedFontFamily.split(',');
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;
    const lower = part.toLowerCase();
    if (GENERIC_FONT_FAMILIES.has(lower)) continue;
    return part;
  }
  return '';
}

/**
 * 构建用于 Main World 执行的幂等终端字体与字号同步脚本。
 */
export function buildTerminalTypographyScript(
  prefs: Pick<WorkspaceLayoutPreferences, 'terminalFontFamily' | 'terminalFontSizePx'>
): string {
  const fontFamily = resolveXtermFontFamily(prefs.terminalFontFamily);
  const fontSize = clampTerminalFontSizePx(prefs.terminalFontSizePx, DEFAULT_WORKSPACE_PREFS.terminalFontSizePx);
  const payload: TerminalTypographyPayload = {
    fontFamily,
    fontSize,
    primaryFont: extractPrimaryFont(fontFamily),
  };

  return `(() => {
  try {
    const KEY = ${JSON.stringify(TERMINAL_TYPOGRAPHY_GLOBAL_KEY)};
    const nextCfg = ${JSON.stringify(payload)};
    const existing = globalThis[KEY];
    if (existing && typeof existing.update === 'function') {
      existing.update(nextCfg);
      return true;
    }

    function isXtermInstance(candidate) {
      if (!candidate || typeof candidate !== 'object') return false;
      if (!candidate.options || typeof candidate.options !== 'object') return false;
      if (typeof candidate.cols !== 'number' || typeof candidate.rows !== 'number') return false;
      if (typeof candidate.resize !== 'function' || typeof candidate.refresh !== 'function') return false;
      const core = candidate._core;
      return Boolean(core && core._renderService && core._renderService.dimensions);
    }

    function findFiberStart(el) {
      if (!el || typeof el !== 'object') return null;
      const keys = Object.keys(el);
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i];
        if (k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')) {
          return el[k];
        }
      }
      return null;
    }

    function inspectHooksForXterm(memoizedState) {
      let hook = memoizedState;
      let steps = 0;
      while (hook && typeof hook === 'object' && steps < 32) {
        steps += 1;
        const val = hook.memoizedState;
        if (val && typeof val === 'object') {
          if (isXtermInstance(val)) return val;
          if (val.current && isXtermInstance(val.current)) return val.current;
        }
        hook = hook.next;
      }
      return null;
    }

    function findXtermBinding(xtermEl) {
      const startFiber = findFiberStart(xtermEl && xtermEl.parentElement) || findFiberStart(xtermEl);
      if (!startFiber) return null;
      let fiber = startFiber;
      let term = null;
      let processHandle = null;
      for (let depth = 0; fiber && depth < 24; depth += 1) {
        const props = fiber.memoizedProps;
        if (!processHandle && props && typeof props === 'object') {
          const proc = props.process;
          if (proc && typeof proc === 'object' && typeof proc.resize === 'function') {
            processHandle = proc;
          }
        }
        if (!term) {
          if (isXtermInstance(fiber.stateNode)) {
            term = fiber.stateNode;
          } else if (fiber.memoizedState) {
            term = inspectHooksForXterm(fiber.memoizedState);
          }
        }
        if (term && processHandle) break;
        fiber = fiber.return;
      }
      if (!term) return null;
      return { term, process: processHandle };
    }

    function fitTerminal(xtermEl, binding, forceRefresh) {
      const parent = xtermEl && xtermEl.parentElement;
      if (!parent || !xtermEl.isConnected) return false;
      const cs = getComputedStyle(parent);
      const width = parseFloat(cs.width) || parent.clientWidth || 0;
      const height = parseFloat(cs.height) || parent.clientHeight || 0;
      if (!(width > 0 && height > 0)) return false;

      const core = binding.term._core;
      const renderService = core && core._renderService;
      const cssDim = renderService && renderService.dimensions && renderService.dimensions.css;
      const cell = cssDim && cssDim.cell;
      if (!cell || !(cell.width > 0 && cell.height > 0)) return false;

      const padV = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const padH = (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.paddingLeft) || 0);
      const scrollback = binding.term.options.scrollback;
      const overviewRuler = binding.term.options.overviewRuler;
      const rulerW = scrollback === 0
        ? 0
        : (overviewRuler && typeof overviewRuler.width === 'number' ? overviewRuler.width : 14);

      const availW = Math.max(0, width - padH - rulerW);
      const availH = Math.max(0, height - padV);
      const cols = Math.max(2, Math.floor(availW / cell.width));
      const rows = Math.max(1, Math.floor(availH / cell.height));

      if (cols !== binding.term.cols || rows !== binding.term.rows) {
        if (renderService && typeof renderService.clear === 'function') {
          renderService.clear();
        }
        binding.term.resize(cols, rows);
        if (binding.process && typeof binding.process.resize === 'function') {
          binding.process.resize(cols, rows);
        }
      } else if (forceRefresh && binding.term.rows > 0) {
        binding.term.refresh(0, binding.term.rows - 1);
      }
      return true;
    }

    const controller = {
      config: nextCfg,
      revision: 1,
      observedContainers: new WeakSet(),
      fittedSignature: new WeakMap(),
      pendingRetryTimer: 0,
      fontLoadedRevisions: new Set(),
      resizeObserver: null,
      mutationObserver: null,
      update(cfg) {
        this.config = cfg;
        this.revision += 1;
        this.applyAll(true);
      },
      observeParent(xtermEl) {
        const parent = xtermEl && xtermEl.parentElement;
        if (!parent || !this.resizeObserver || this.observedContainers.has(parent)) return;
        this.observedContainers.add(parent);
        this.resizeObserver.observe(parent);
      },
      scheduleFontRevalidate(cfg, rev) {
        if (!cfg.primaryFont || !document.fonts || typeof document.fonts.load !== 'function') return;
        const cacheKey = String(rev) + ':' + String(cfg.fontSize) + ':' + cfg.primaryFont;
        if (this.fontLoadedRevisions.has(cacheKey)) return;
        this.fontLoadedRevisions.add(cacheKey);
        if (this.fontLoadedRevisions.size > 16) {
          this.fontLoadedRevisions.clear();
          this.fontLoadedRevisions.add(cacheKey);
        }
        document.fonts.load(String(cfg.fontSize) + 'px ' + cfg.primaryFont).then(() => {
          if (this.revision !== rev) return;
          const nodes = document.querySelectorAll('.xterm');
          for (let i = 0; i < nodes.length; i += 1) {
            const binding = findXtermBinding(nodes[i]);
            if (!binding) continue;
            const charSvc = binding.term._core && binding.term._core._charSizeService;
            if (charSvc && typeof charSvc.measure === 'function') {
              charSvc.measure();
            }
            fitTerminal(nodes[i], binding, true);
          }
        }).catch(() => {});
      },
      applyToElement(xtermEl, forceRefresh) {
        this.observeParent(xtermEl);
        const binding = findXtermBinding(xtermEl);
        if (!binding) return false;
        const cfg = this.config;
        const term = binding.term;
        const changed = term.options.fontFamily !== cfg.fontFamily || term.options.fontSize !== cfg.fontSize;
        if (changed) {
          term.options.fontFamily = cfg.fontFamily;
          term.options.fontSize = cfg.fontSize;
          this.scheduleFontRevalidate(cfg, this.revision);
        }
        const parent = xtermEl.parentElement;
        const sig = String(this.revision) + ':' + String(parent ? parent.clientWidth : 0) + 'x' + String(parent ? parent.clientHeight : 0);
        const prevSig = this.fittedSignature.get(term);
        if (changed || forceRefresh || prevSig !== sig) {
          if (fitTerminal(xtermEl, binding, changed || forceRefresh)) {
            this.fittedSignature.set(term, sig);
          }
        }
        return true;
      },
      applyAll(forceRefresh) {
        const nodes = document.querySelectorAll('.xterm');
        let hasUnbound = false;
        for (let i = 0; i < nodes.length; i += 1) {
          const ok = this.applyToElement(nodes[i], forceRefresh);
          if (!ok) hasUnbound = true;
        }
        if (hasUnbound && !this.pendingRetryTimer) {
          this.pendingRetryTimer = setTimeout(() => {
            this.pendingRetryTimer = 0;
            this.applyAll(false);
          }, 120);
        }
      },
    };

    if (typeof ResizeObserver === 'function') {
      controller.resizeObserver = new ResizeObserver(() => {
        controller.applyAll(false);
      });
    }

    if (typeof MutationObserver === 'function') {
      const root = document.documentElement || document.body;
      if (root) {
        let scheduled = false;
        const scheduleScan = () => {
          if (scheduled) return;
          scheduled = true;
          setTimeout(() => {
            scheduled = false;
            controller.applyAll(false);
          }, 40);
        };
        controller.mutationObserver = new MutationObserver(mutations => {
          for (let i = 0; i < mutations.length; i += 1) {
            const added = mutations[i].addedNodes;
            for (let j = 0; j < added.length; j += 1) {
              const node = added[j];
              if (!node || node.nodeType !== 1) continue;
              if ((node.classList && node.classList.contains('xterm')) || (typeof node.querySelector === 'function' && node.querySelector('.xterm'))) {
                scheduleScan();
                return;
              }
            }
          }
        });
        controller.mutationObserver.observe(root, { childList: true, subtree: true });
      }
    }

    globalThis[KEY] = controller;
    controller.applyAll(true);
    return true;
  } catch {
    return false;
  }
})()`;
}

/**
 * 通过 loopback CDP 在 Main World 执行脚本，实时更新目标页面内置终端的字体与字号。
 */
export async function applyTerminalTypographyToTarget(
  cdp: Pick<CDP, 'evaluate'>,
  prefs: Pick<WorkspaceLayoutPreferences, 'terminalFontFamily' | 'terminalFontSizePx'>,
  timeoutMs = 1200
): Promise<boolean> {
  if (!cdp || typeof cdp.evaluate !== 'function') return false;
  const expr = buildTerminalTypographyScript(prefs);
  let timer: NodeJS.Timeout | undefined;
  try {
    const res = await Promise.race([
      cdp.evaluate<boolean>(expr),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('terminal_typography_timeout')), timeoutMs);
      }),
    ]);
    return (res as unknown) === true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
