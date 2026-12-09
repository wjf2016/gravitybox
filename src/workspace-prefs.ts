export type WorkspaceProjectSortOrder = 'recent_desc' | 'recent_asc' | 'name_asc' | 'name_desc';

export interface WorkspaceLayoutPreferences {
  threeColumnEnabled: boolean;
  showArchivedConversations: boolean;
  projectSortOrder: WorkspaceProjectSortOrder;
  proseFontFamily: string;
  codeFontFamily: string;
  fontSizePx: number;
  terminalFontFamily: string;
  terminalFontSizePx: number;
  wincOpenEnabled: boolean;
  wincExePath: string;
}

export const DEFAULT_WORKSPACE_PREFS: Readonly<WorkspaceLayoutPreferences> = Object.freeze({
  threeColumnEnabled: true,
  showArchivedConversations: false,
  projectSortOrder: 'recent_desc',
  proseFontFamily: '',
  codeFontFamily: '',
  fontSizePx: 14,
  terminalFontFamily: '',
  terminalFontSizePx: 13,
  wincOpenEnabled: false,
  wincExePath: '',
});

export function normalizeProjectSortOrder(
  raw: unknown,
  fallback: WorkspaceProjectSortOrder = DEFAULT_WORKSPACE_PREFS.projectSortOrder
): WorkspaceProjectSortOrder {
  if (raw === 'recent_desc' || raw === 'recent_asc' || raw === 'name_asc' || raw === 'name_desc') {
    return raw;
  }
  return fallback;
}

export const MIN_CONVERSATION_FONT_SIZE_PX = 12;
export const MAX_CONVERSATION_FONT_SIZE_PX = 24;
export const MIN_TERMINAL_FONT_SIZE_PX = 10;
export const MAX_TERMINAL_FONT_SIZE_PX = 24;

const UNSAFE_CSS_VALUE_RE = /[;{}\r\n<>/*]|expression\s*\(|url\s*\(|javascript:|@import/i;
const ALLOWED_FONT_FAMILY_CHARS_RE = /^[\p{L}\p{N}\s,'"_.-]+$/u;
const MAX_WINC_EXE_PATH_LENGTH = 512;

/**
 * 清洗用户输入的 winc.exe 路径字符串：
 * 去除首尾空白及成对包裹引号，拒绝含控制字符或超长路径。
 */
export function sanitizeWincExePath(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed || trimmed.length > MAX_WINC_EXE_PATH_LENGTH) return '';
  if (/[\0\r\n]/.test(trimmed)) return '';
  return trimmed;
}

/**
 * 清洗用户输入的字体族字符串，防止 CSS 注入或破坏宿主样式表。
 * 非法或含危险关键字的输入将安全回退为空串（跟随原生默认字体）。
 */
export function sanitizeCssFontFamily(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 160) return '';
  if (UNSAFE_CSS_VALUE_RE.test(trimmed)) return '';
  if (!ALLOWED_FONT_FAMILY_CHARS_RE.test(trimmed)) return '';
  return trimmed;
}

export function clampConversationFontSizePx(raw: unknown, fallback = DEFAULT_WORKSPACE_PREFS.fontSizePx): number {
  return clampFontSizeRange(raw, MIN_CONVERSATION_FONT_SIZE_PX, MAX_CONVERSATION_FONT_SIZE_PX, fallback);
}

/**
 * 将集成终端字号限制在安全可用范围（10px–24px），无效输入回退为默认值。
 */
export function clampTerminalFontSizePx(raw: unknown, fallback = DEFAULT_WORKSPACE_PREFS.terminalFontSizePx): number {
  return clampFontSizeRange(raw, MIN_TERMINAL_FONT_SIZE_PX, MAX_TERMINAL_FONT_SIZE_PX, fallback);
}

function clampFontSizeRange(raw: unknown, min: number, max: number, fallback: number): number {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.round(num);
  return Math.max(min, Math.min(max, rounded));
}

export function normalizeWorkspacePrefs(
  raw: unknown,
  fallback: WorkspaceLayoutPreferences = DEFAULT_WORKSPACE_PREFS
): WorkspaceLayoutPreferences {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const wincExePath =
    obj.wincExePath !== undefined ? sanitizeWincExePath(obj.wincExePath) : sanitizeWincExePath(fallback.wincExePath);
  const rawWincEnabled =
    typeof obj.wincOpenEnabled === 'boolean' ? obj.wincOpenEnabled : fallback.wincOpenEnabled === true;
  // 开启「使用 Winc 打开」时必须指定 winc.exe 路径；路径为空时强制关闭
  const wincOpenEnabled = Boolean(rawWincEnabled && wincExePath);
  return {
    threeColumnEnabled:
      typeof obj.threeColumnEnabled === 'boolean' ? obj.threeColumnEnabled : fallback.threeColumnEnabled,
    showArchivedConversations:
      typeof obj.showArchivedConversations === 'boolean'
        ? obj.showArchivedConversations
        : fallback.showArchivedConversations,
    projectSortOrder:
      obj.projectSortOrder !== undefined
        ? normalizeProjectSortOrder(obj.projectSortOrder, fallback.projectSortOrder)
        : fallback.projectSortOrder,
    proseFontFamily:
      obj.proseFontFamily !== undefined ? sanitizeCssFontFamily(obj.proseFontFamily) : fallback.proseFontFamily,
    codeFontFamily:
      obj.codeFontFamily !== undefined ? sanitizeCssFontFamily(obj.codeFontFamily) : fallback.codeFontFamily,
    fontSizePx:
      obj.fontSizePx !== undefined
        ? clampConversationFontSizePx(obj.fontSizePx, fallback.fontSizePx)
        : fallback.fontSizePx,
    terminalFontFamily:
      obj.terminalFontFamily !== undefined
        ? sanitizeCssFontFamily(obj.terminalFontFamily)
        : fallback.terminalFontFamily,
    terminalFontSizePx:
      obj.terminalFontSizePx !== undefined
        ? clampTerminalFontSizePx(obj.terminalFontSizePx, fallback.terminalFontSizePx)
        : fallback.terminalFontSizePx,
    wincOpenEnabled,
    wincExePath,
  };
}

export function extractWorkspacePrefsPatch(raw: unknown): Partial<WorkspaceLayoutPreferences> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const patch: Partial<WorkspaceLayoutPreferences> = {};
  if (typeof obj.threeColumnEnabled === 'boolean') {
    patch.threeColumnEnabled = obj.threeColumnEnabled;
  }
  if (typeof obj.showArchivedConversations === 'boolean') {
    patch.showArchivedConversations = obj.showArchivedConversations;
  }
  if (obj.projectSortOrder !== undefined) {
    patch.projectSortOrder = normalizeProjectSortOrder(obj.projectSortOrder);
  }
  if (obj.proseFontFamily !== undefined) {
    patch.proseFontFamily = sanitizeCssFontFamily(obj.proseFontFamily);
  }
  if (obj.codeFontFamily !== undefined) {
    patch.codeFontFamily = sanitizeCssFontFamily(obj.codeFontFamily);
  }
  if (obj.fontSizePx !== undefined) {
    patch.fontSizePx = clampConversationFontSizePx(obj.fontSizePx);
  }
  if (obj.terminalFontFamily !== undefined) {
    patch.terminalFontFamily = sanitizeCssFontFamily(obj.terminalFontFamily);
  }
  if (obj.terminalFontSizePx !== undefined) {
    patch.terminalFontSizePx = clampTerminalFontSizePx(obj.terminalFontSizePx);
  }
  if (typeof obj.wincOpenEnabled === 'boolean') {
    patch.wincOpenEnabled = obj.wincOpenEnabled;
  }
  if (obj.wincExePath !== undefined) {
    patch.wincExePath = sanitizeWincExePath(obj.wincExePath);
  }
  return patch;
}

/**
 * 校验显式变更 Winc 开关与路径的补丁：开启后必须具备非空 winc.exe 路径。
 */
export function assertValidWincPrefsPatch(
  patch: Partial<WorkspaceLayoutPreferences>,
  current: WorkspaceLayoutPreferences
): void {
  const nextPath =
    patch.wincExePath !== undefined ? sanitizeWincExePath(patch.wincExePath) : sanitizeWincExePath(current.wincExePath);
  const nextEnabled =
    patch.wincOpenEnabled !== undefined ? patch.wincOpenEnabled : current.wincOpenEnabled;
  if (nextEnabled && !nextPath) {
    throw new Error('开启「使用 Winc 打开」功能前必须指定 winc.exe 路径');
  }
}
