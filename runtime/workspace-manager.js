import {
  WORKSPACE_LAYOUT_CSS,
  WORKSPACE_ROOT_STYLE_ID,
  WORKSPACE_FONT_STYLE_ID,
} from './workspace-styles.js';

const WORKSPACE_I18N = {
  'zh-Hans': {
    projectsTitle: '项目',
    searchProjects: '搜索项目...',
    sortLabel: '排序',
    sortRecentDesc: '最近对话 (新→旧)',
    sortRecentAsc: '对话时间 (旧→新)',
    sortNameAsc: '项目名称 (A→Z)',
    sortNameDesc: '项目名称 (Z→A)',
    newProject: '新建项目',
    unassignedProject: '无项目',
    conversationsTitle: '会话',
    newConversation: '新建会话',
    creating: '创建中...',
    showArchived: '已归档',
    refresh: '刷新',
    refreshProjects: '刷新项目',
    runningBadge: '进行中',
    pinnedBadge: '置顶',
    archivedBadge: '已归档',
    pinAction: '置顶',
    unpinAction: '取消置顶',
    archiveAction: '归档',
    unarchiveAction: '取消归档',
    loading: '加载中...',
    loadMore: '加载更多',
    allLoaded: '已加载全部',
    emptyConversations: '当前项目暂无会话',
    emptyArchivedConversations: '当前项目暂无已归档会话',
    serverOffline: '本地服务暂未就绪，点击刷新重试',
    automations: '自动化',
    plugins: '插件',
    settings: '设置',
    nativeLayout: '原生视图',
    threeColLayout: '三栏模式',
    fabLabel: '排版与布局',
    panelTitle: '工作台与会话排版',
    enableThreeCol: '启用纯三栏布局',
    proseFont: '正文字体',
    codeFont: '代码块字体',
    customFontPlaceholder: '自定义字体名（如 PingFang SC）',
    fontSize: '会话字号',
    resetDefaults: '恢复默认',
    defaultProse: '跟随系统默认',
    defaultCode: '原生等宽 (Google Sans Code)',
    justNow: '刚刚',
    openWithWinc: '使用Winc打开',
    openWithWincTitle: '在Winc编辑器中打开',
    openWithWincOpening: '正在打开...',
    openWithWincNoProject: '当前会话未关联本地项目目录',
    openWithWincFailed: '使用 Winc 打开失败',
    missingFolderBadge: '路径不存在',
    missingFolderHint: '本地目录不存在，点击右侧菜单可重定位或删除',
    projectMoreAction: '项目操作',
    relocateProject: '重定位路径…',
    migrateConversations: '迁移对话到…',
    renameProject: '重命名…',
    openProjectFolder: '打开本地目录',
    deleteProject: '删除项目…',
    nativeNewProject: '使用原生新建方式',
    createProjectTitle: '新建项目',
    relocateProjectTitle: '重定位项目路径',
    renameProjectTitle: '重命名项目',
    folderPathLabel: '本地目录路径',
    folderPathPlaceholder: '输入或选择本地项目文件夹完整路径',
    browseFolder: '浏览…',
    browsing: '选择中…',
    projectNameLabel: '项目名称',
    projectNamePlaceholder: '留空则默认使用目录名（允许不同路径同名）',
    cancel: '取消',
    save: '保存',
    createAction: '创建项目',
    submitting: '处理中…',
    deleteProjectTitle: '删除项目记录',
    deleteProjectDesc: '仅删除 GravityBox/Antigravity 中的项目配置记录，绝不会删除本地磁盘上的代码目录。',
    deleteModeUnassigned: '保留对话并移入「无项目」',
    deleteModeUnassignedSub: '历史对话不会丢失，将在底部「无项目」中可见。',
    deleteModeMove: '将历史对话迁移到其他项目',
    deleteModeMoveSub: '把该项目下的全部历史对话归入指定项目并同步更新目录绑定。',
    deleteModePurge: '同时永久删除该项目下的全部对话',
    deleteModePurgeSub: '将连带销毁该项目的全部历史对话与轨迹（运行中会话会被拦截）。',
    targetProjectLabel: '迁移目标项目',
    deleteTargetHeading: '待删除项目：',
    deleteConvCountSuffix: '条对话',
    noOtherProjects: '暂无其他可选项目',
    migrateTitle: '迁移对话到其他项目',
    migrateSourceLabel: '源项目：',
    migrateSelectAll: '全选 / 取消全选',
    migrateSelectedCount: '已选 {n} 条',
    migrateEmpty: '当前项目暂无可迁移的对话',
    migrateBtn: '开始迁移',
    moveOneAction: '迁移到其他项目',
    reloadHintText: '已更新对话归属与目录绑定；若继续旧对话时工具目录未切换，请重启 Antigravity 同步内存上下文。',
    dismissHint: '知道了',
    runningWarnSuffix: '（进行中）',
    archivedSuffix: '（已归档）',
    renameConversationMenu: '重命名会话…',
    migrateConversationMenu: '迁移会话到…',
    exportConversationMenu: '导出会话…',
    deleteConversationMenu: '删除会话…',
    exportConversationSuccess: '已导出 {count} 轮对话至：{path}',
    exportConversationFailed: '导出会话失败',
    openExportFolder: '打开所在目录',
    renameConversationTitle: '重命名会话',
    conversationNameLabel: '会话名称',
    conversationNamePlaceholder: '输入新的会话标题',
    deleteConversationTitle: '删除会话',
    deleteConversationDesc: '确定要删除会话「{title}」吗？',
    deleteConversationWarn: '将物理删除本地磁盘上对应的会话数据库、标注与脑图产物文件（含关联子智能体文件），操作不可恢复。',
    deleteConversationRunningErr: '该会话正在运行中，请先停止后再删除',
    deleteConversationSubmit: '确认物理删除',
    batchDeleteConversationsTitle: '批量删除会话',
    batchDeleteConversationsDesc: '确定要删除选中的 {count} 个会话吗？',
    batchDeleteRunningErr: '选中的会话中包含正在运行中的会话，请先停止后再删除',
    batchActionPartialErr: '部分会话更新失败（{failed}/{total}）',
    batchActionFailed: '批量操作会话失败',
  },
  en: {
    projectsTitle: 'Projects',
    searchProjects: 'Search projects...',
    sortLabel: 'Sort',
    sortRecentDesc: 'Recent chat (New→Old)',
    sortRecentAsc: 'Chat time (Old→New)',
    sortNameAsc: 'Name (A→Z)',
    sortNameDesc: 'Name (Z→A)',
    newProject: 'New project',
    unassignedProject: 'No Project',
    conversationsTitle: 'Conversations',
    newConversation: 'New chat',
    creating: 'Creating...',
    showArchived: 'Archived',
    refresh: 'Refresh',
    refreshProjects: 'Refresh projects',
    runningBadge: 'Running',
    pinnedBadge: 'Pinned',
    archivedBadge: 'Archived',
    pinAction: 'Pin',
    unpinAction: 'Unpin',
    archiveAction: 'Archive',
    unarchiveAction: 'Unarchive',
    loading: 'Loading...',
    loadMore: 'Load more',
    allLoaded: 'All loaded',
    emptyConversations: 'No conversations in this project',
    emptyArchivedConversations: 'No archived conversations in this project',
    serverOffline: 'Local service unavailable, retry',
    automations: 'Automations',
    plugins: 'Plugins',
    settings: 'Settings',
    nativeLayout: 'Native view',
    threeColLayout: '3-Column',
    fabLabel: 'Layout & Font',
    panelTitle: 'Workspace & Typography',
    enableThreeCol: 'Pure 3-Column Layout',
    proseFont: 'Prose Font',
    codeFont: 'Code Font',
    customFontPlaceholder: 'Custom font family (e.g. Inter)',
    fontSize: 'Font Size',
    resetDefaults: 'Reset defaults',
    defaultProse: 'System Default',
    defaultCode: 'Native Monospace',
    justNow: 'Just now',
    openWithWinc: 'Open in Winc',
    openWithWincTitle: 'Open in Winc Editor',
    openWithWincOpening: 'Opening...',
    openWithWincNoProject: 'No local project directory for this conversation',
    openWithWincFailed: 'Failed to open in Winc',
    missingFolderBadge: 'Missing folder',
    missingFolderHint: 'Local folder does not exist. Relocate or delete from menu.',
    projectMoreAction: 'Project actions',
    relocateProject: 'Relocate folder…',
    migrateConversations: 'Move conversations to…',
    renameProject: 'Rename…',
    openProjectFolder: 'Open local folder',
    deleteProject: 'Delete project…',
    nativeNewProject: 'Use native New Project',
    createProjectTitle: 'New Project',
    relocateProjectTitle: 'Relocate Project Folder',
    renameProjectTitle: 'Rename Project',
    folderPathLabel: 'Local folder path',
    folderPathPlaceholder: 'Enter or browse full path to project folder',
    browseFolder: 'Browse…',
    browsing: 'Browsing…',
    projectNameLabel: 'Project name',
    projectNamePlaceholder: 'Defaults to folder name (same name allowed for different paths)',
    cancel: 'Cancel',
    save: 'Save',
    createAction: 'Create Project',
    submitting: 'Working…',
    deleteProjectTitle: 'Delete Project Record',
    deleteProjectDesc: 'Only removes the project record; local files on disk will never be deleted.',
    deleteModeUnassigned: 'Keep conversations in "No Project"',
    deleteModeUnassignedSub: 'History stays accessible under No Project at the bottom.',
    deleteModeMove: 'Move conversations to another project',
    deleteModeMoveSub: 'Reassign all conversations and workspace URI to the chosen project.',
    deleteModePurge: 'Delete project and all its conversations',
    deleteModePurgeSub: 'Permanently removes history and trajectories (blocked if any chat is running).',
    targetProjectLabel: 'Move conversations to',
    deleteTargetHeading: 'Project to delete: ',
    deleteConvCountSuffix: 'chats',
    noOtherProjects: 'No other projects available',
    migrateTitle: 'Move Conversations',
    migrateSourceLabel: 'Source: ',
    migrateSelectAll: 'Toggle all',
    migrateSelectedCount: '{n} selected',
    migrateEmpty: 'No conversations available to move',
    migrateBtn: 'Move selected',
    moveOneAction: 'Move to another project',
    reloadHintText: 'Conversation ownership updated. Restart Antigravity if an existing chat still uses the old folder.',
    dismissHint: 'Got it',
    runningWarnSuffix: ' (Running)',
    archivedSuffix: ' (Archived)',
    renameConversationMenu: 'Rename conversation…',
    migrateConversationMenu: 'Move to project…',
    exportConversationMenu: 'Export conversation…',
    deleteConversationMenu: 'Delete conversation…',
    exportConversationSuccess: 'Exported {count} turns to: {path}',
    exportConversationFailed: 'Failed to export conversation',
    openExportFolder: 'Open folder',
    renameConversationTitle: 'Rename Conversation',
    conversationNameLabel: 'Conversation title',
    conversationNamePlaceholder: 'Enter a new conversation title',
    deleteConversationTitle: 'Delete Conversation',
    deleteConversationDesc: 'Delete conversation "{title}"?',
    deleteConversationWarn: 'Physically deletes the conversation database, annotations, and brain files on disk (including subagents). Cannot be undone.',
    deleteConversationRunningErr: 'Conversation is running. Stop it before deleting.',
    deleteConversationSubmit: 'Delete Permanently',
    batchDeleteConversationsTitle: 'Delete Conversations',
    batchDeleteConversationsDesc: 'Delete {count} selected conversations?',
    batchDeleteRunningErr: 'Selected items include a running conversation. Stop it before deleting.',
    batchActionPartialErr: 'Failed to update {failed} of {total} conversations',
    batchActionFailed: 'Batch conversation action failed',
  },
};

const UNSAFE_CSS_RE = /[;{}\r\n<>/*]|expression\s*\(|url\s*\(|javascript:|@import/i;
const PROJECTS_AUTO_REFRESH_INTERVAL_MS = 15000;
const OPEN_EDITOR_BTN_SELECTOR = '[data-testid="open-editor-empty"], [data-testid="open-editor-single"], [data-testid="open-editor-multi"]';
const WINC_OPEN_BTN_ATTR = 'data-gb-winc-open-btn';
const WINC_TOAST_ATTR = 'data-gb-winc-toast';
const OVERLAY_ATTR = 'data-gb-ws-overlay';

function sanitizeWincExePath(raw) {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed || trimmed.length > 512 || /[\0\r\n]/.test(trimmed)) return '';
  return trimmed;
}

function sanitizeFontValue(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 160 || UNSAFE_CSS_RE.test(trimmed)) return '';
  return trimmed;
}

function clampFontSize(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 14;
  return Math.max(12, Math.min(24, Math.round(n)));
}

function clampTerminalFontSize(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 13;
  return Math.max(10, Math.min(24, Math.round(n)));
}

function normalizeSortOrder(raw) {
  if (raw === 'recent_desc' || raw === 'recent_asc' || raw === 'name_asc' || raw === 'name_desc') {
    return raw;
  }
  return 'recent_desc';
}

function normalizePrefs(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const wincExePath = sanitizeWincExePath(obj.wincExePath);
  const wincOpenEnabled = Boolean(obj.wincOpenEnabled === true && wincExePath);
  return {
    threeColumnEnabled: typeof obj.threeColumnEnabled === 'boolean' ? obj.threeColumnEnabled : true,
    showArchivedConversations: obj.showArchivedConversations === true,
    projectSortOrder: normalizeSortOrder(obj.projectSortOrder),
    proseFontFamily: sanitizeFontValue(obj.proseFontFamily),
    codeFontFamily: sanitizeFontValue(obj.codeFontFamily),
    fontSizePx: clampFontSize(obj.fontSizePx),
    terminalFontFamily: sanitizeFontValue(obj.terminalFontFamily),
    terminalFontSizePx: clampTerminalFontSize(obj.terminalFontSizePx),
    wincOpenEnabled,
    wincExePath,
  };
}

function sortRealProjects(projects, sortOrder) {
  const list = [...projects];
  const order = normalizeSortOrder(sortOrder);
  list.sort((a, b) => {
    const aConv = Number(a.lastConversationTimeMs) || 0;
    const bConv = Number(b.lastConversationTimeMs) || 0;
    const aMtime = Number(a.mtimeMs) || 0;
    const bMtime = Number(b.mtimeMs) || 0;
    const aName = String(a.name || '');
    const bName = String(b.name || '');

    if (order === 'name_asc') {
      const cmp = aName.localeCompare(bName, undefined, { sensitivity: 'base', numeric: true });
      return cmp !== 0 ? cmp : bConv - aConv;
    }
    if (order === 'name_desc') {
      const cmp = bName.localeCompare(aName, undefined, { sensitivity: 'base', numeric: true });
      return cmp !== 0 ? cmp : bConv - aConv;
    }
    if (order === 'recent_asc') {
      const aHas = aConv > 0;
      const bHas = bConv > 0;
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (aConv !== bConv) return aConv - bConv;
      if (aMtime !== bMtime) return aMtime - bMtime;
      return aName.localeCompare(bName, undefined, { sensitivity: 'base', numeric: true });
    }
    if (bConv !== aConv) return bConv - aConv;
    if (bMtime !== aMtime) return bMtime - aMtime;
    return aName.localeCompare(bName, undefined, { sensitivity: 'base', numeric: true });
  });
  return list;
}

function sortWorkspaceConversationsLocal(conversations) {
  return [...conversations].sort((a, b) => {
    const aPin = Boolean(a && a.pinned);
    const bPin = Boolean(b && b.pinned);
    if (aPin !== bPin) return aPin ? -1 : 1;
    const aRun = Boolean(a && a.isRunning);
    const bRun = Boolean(b && b.isRunning);
    if (aRun !== bRun) return aRun ? -1 : 1;
    const aTs = Number(a && a.updateTimeMs) || Date.parse((a && (a.updateTime || a.createTime)) || '') || 0;
    const bTs = Number(b && b.updateTimeMs) || Date.parse((b && (b.updateTime || b.createTime)) || '') || 0;
    if (bTs !== aTs) return bTs - aTs;
    return String((a && a.id) || '').localeCompare(String((b && b.id) || ''));
  });
}

function normalizeLocale(raw) {
  return String(raw || '').toLowerCase().startsWith('en') ? 'en' : 'zh-Hans';
}

function detectDarkTheme() {
  try {
    const html = document.documentElement;
    if (html.classList.contains('dark') || html.getAttribute('data-theme') === 'dark') return true;
    const bg = getComputedStyle(document.body).backgroundColor;
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) {
      const lum = 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
      return lum < 128;
    }
  } catch {}
  return false;
}

function formatRelativeTime(iso, t) {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return t('justNow');
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${mm}-${dd}`;
}

export class AntigravityWorkspaceManager {
  constructor(boot) {
    this.runtimeId = String(boot?.runtimeId || 'runtime');
    this.locale = normalizeLocale(boot?.locale);
    this.prefs = normalizePrefs(boot?.prefs);
    this.active = false;
    this.projects = [];
    this.projectFilter = '';
    this.selectedProjectId = '';
    this.conversations = [];
    this.nextPageToken = '';
    this.selectedConversationId = '';
    this.multiSelectedConversationIds = new Set();
    this.loadingConversations = false;
    this.creatingConversation = false;
    this.loadError = '';
    this.pendingRequests = new Map();
    this.reqSeq = 0;
    this.rootEl = null;
    this.observer = null;
    this.sentinelObserver = null;
    this.themeObserver = null;
    this.anchorObserver = null;
    this.anchorCleanupTimer = null;
    this.syncTimer = null;
    this.projectsRefreshTimer = null;
    this.projectsAutoRefreshTimer = null;
    this.refreshingProjectsPromise = null;
    this.lastProjectsRefreshAt = 0;
    this.conversationsRefreshTimer = null;
    this.conversationsWatchTimer = null;
    this.conversationsWatchUntilMs = 0;
    this.refreshingConversationsPromise = null;
    this.lastConversationsRefreshAt = 0;
    this.hasLoadedMorePages = false;
    this.resetConvScrollPending = false;
    this.lastDomStreamingActive = false;
    this.domChangeDebounceTimer = null;
    this.wincSyncTimer = null;
    this.wincToastTimer = null;
    this.activeMenuEl = null;
    this.activeMenuProjectId = '';
    this.activeModalEl = null;
    this.activeReloadToastEl = null;
    this.activeExportToastEl = null;
    this.exportToastTimer = null;
    this.exportingConversation = false;
    this.onOverlayMouseDownBound = null;
    this.onOverlayKeyDownBound = null;
    this.lastObservedHref = typeof location !== 'undefined' ? location.href : '';
    this.pendingProjectHomeGuard = null;
    this.onPopStateBound = null;
    this.onWindowFocusBound = null;
    this.onVisibilityChangeBound = null;
    this.onComposerKeyDownBound = null;
    this.onComposerClickBound = null;
    this.onConvEscapeBound = null;
  }

  t(key) {
    const dict = WORKSPACE_I18N[this.locale] || WORKSPACE_I18N['zh-Hans'];
    return dict[key] || WORKSPACE_I18N['zh-Hans'][key] || key;
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.injectLayoutStyles();
    this.applyFontStyles();
    this.applyThemeAttribute();
    this.applyThreeColumnFlag();
    this.sync();
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      this.onConvEscapeBound = (e) => {
        if (!this.active || e.key !== 'Escape') return;
        if (this.activeMenuEl || this.activeModalEl) return;
        if (this.multiSelectedConversationIds.size > 0) {
          this.multiSelectedConversationIds.clear();
          this.renderConversationsColumn();
        }
      };
      document.addEventListener('keydown', this.onConvEscapeBound);
    }
    this.startObservers();
    this.startProjectsAutoRefresh();
    void this.bootstrapData();
  }

  dispose() {
    this.active = false;
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.projectsRefreshTimer) {
      clearTimeout(this.projectsRefreshTimer);
      this.projectsRefreshTimer = null;
    }
    if (this.projectsAutoRefreshTimer) {
      clearInterval(this.projectsAutoRefreshTimer);
      this.projectsAutoRefreshTimer = null;
    }
    if (this.conversationsRefreshTimer) {
      clearTimeout(this.conversationsRefreshTimer);
      this.conversationsRefreshTimer = null;
    }
    if (this.conversationsWatchTimer) {
      clearInterval(this.conversationsWatchTimer);
      this.conversationsWatchTimer = null;
    }
    if (this.domChangeDebounceTimer) {
      clearTimeout(this.domChangeDebounceTimer);
      this.domChangeDebounceTimer = null;
    }
    if (this.wincSyncTimer) {
      clearTimeout(this.wincSyncTimer);
      this.wincSyncTimer = null;
    }
    if (this.wincToastTimer) {
      clearTimeout(this.wincToastTimer);
      this.wincToastTimer = null;
    }
    if (this.onPopStateBound) {
      window.removeEventListener('popstate', this.onPopStateBound);
      this.onPopStateBound = null;
    }
    if (this.onWindowFocusBound) {
      window.removeEventListener('focus', this.onWindowFocusBound);
      this.onWindowFocusBound = null;
    }
    if (this.onVisibilityChangeBound) {
      document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
      this.onVisibilityChangeBound = null;
    }
    if (this.onComposerKeyDownBound) {
      document.removeEventListener('keydown', this.onComposerKeyDownBound, true);
      this.onComposerKeyDownBound = null;
    }
    if (this.onComposerClickBound) {
      document.removeEventListener('click', this.onComposerClickBound, true);
      this.onComposerClickBound = null;
    }
    if (this.onConvEscapeBound) {
      document.removeEventListener('keydown', this.onConvEscapeBound);
      this.onConvEscapeBound = null;
    }
    this.multiSelectedConversationIds.clear();
    this.clearNativeAnchor();
    this.closeProjectMenu();
    this.closeActiveModal();
    this.dismissReloadHint();
    this.dismissExportToast();
    this.pendingProjectHomeGuard = null;
    try { this.observer?.disconnect(); } catch {}
    try { this.sentinelObserver?.disconnect(); } catch {}
    try { this.themeObserver?.disconnect(); } catch {}
    this.observer = null;
    this.sentinelObserver = null;
    this.themeObserver = null;
    try { this.rootEl?.remove(); } catch {}
    try { document.querySelectorAll('[data-gb-floating-controls="true"]').forEach((el) => el.remove()); } catch {}
    try { document.querySelectorAll(`[${WINC_OPEN_BTN_ATTR}="true"]`).forEach((el) => el.remove()); } catch {}
    try { document.querySelectorAll(`[${WINC_TOAST_ATTR}="true"]`).forEach((el) => el.remove()); } catch {}
    this.rootEl = null;
    try { document.documentElement.removeAttribute('data-gb-three-column'); } catch {}
    try { document.getElementById(WORKSPACE_FONT_STYLE_ID)?.remove(); } catch {}
    try { document.getElementById(WORKSPACE_ROOT_STYLE_ID)?.remove(); } catch {}
    for (const waiter of this.pendingRequests.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error('disposed'));
    }
    this.pendingRequests.clear();
  }

  setLocale(nextLocale) {
    const normalized = normalizeLocale(nextLocale);
    if (this.locale === normalized) return;
    this.locale = normalized;
    this.renderProjectsList();
    this.renderConversationsColumn();
    this.syncWincOpenButtons();
  }

  setPrefs(nextPrefs) {
    this.prefs = normalizePrefs(nextPrefs);
    this.applyThreeColumnFlag();
    this.applyFontStyles();
    this.renderProjectsList();
    this.renderConversationsColumn();
    this.syncWincOpenButtons();
  }

  applyThemeAttribute() {
    try {
      document.documentElement.setAttribute('data-gb-theme', detectDarkTheme() ? 'dark' : 'light');
    } catch {}
  }

  applyThreeColumnFlag() {
    try {
      if (this.prefs.threeColumnEnabled) {
        document.documentElement.setAttribute('data-gb-three-column', '1');
      } else {
        document.documentElement.removeAttribute('data-gb-three-column');
      }
    } catch {}
  }

  injectLayoutStyles() {
    try {
      let style = document.getElementById(WORKSPACE_ROOT_STYLE_ID);
      if (!style) {
        style = document.createElement('style');
        style.id = WORKSPACE_ROOT_STYLE_ID;
        (document.head || document.documentElement).appendChild(style);
      }
      if (style.textContent !== WORKSPACE_LAYOUT_CSS) {
        style.textContent = WORKSPACE_LAYOUT_CSS;
      }
    } catch {}
  }

  applyFontStyles() {
    try {
      let style = document.getElementById(WORKSPACE_FONT_STYLE_ID);
      if (!style) {
        style = document.createElement('style');
        style.id = WORKSPACE_FONT_STYLE_ID;
        (document.head || document.documentElement).appendChild(style);
      }
      const prose = sanitizeFontValue(this.prefs.proseFontFamily);
      const code = sanitizeFontValue(this.prefs.codeFontFamily);
      const size = clampFontSize(this.prefs.fontSizePx);
      const isDefaultSize = size === 14;
      if (!prose && !code && isDefaultSize) {
        style.textContent = '';
        return;
      }
      const rules = [];
      const proseDecls = [];
      if (prose) proseDecls.push(`font-family: ${prose} !important;`);
      if (!isDefaultSize) proseDecls.push(`font-size: ${size}px !important;`);
      if (proseDecls.length > 0) {
        rules.push(`
          [data-testid="conversation-view"] [data-testid="planner-response-text"],
          [data-testid="conversation-view"] [data-testid="planner-response-text"] .text-base,
          [data-testid="conversation-view"] [data-testid="planner-response-text"] p,
          [data-testid="conversation-view"] [data-testid="planner-response-text"] li,
          [data-testid="conversation-view"] [data-testid="planner-response-text"] blockquote,
          [data-testid="conversation-view"] [data-testid="planner-response-text"] td,
          [data-testid="conversation-view"] [data-testid="planner-response-text"] th,
          [data-testid="conversation-view"] [data-testid="user-message-content"],
          [data-testid="conversation-view"] [data-testid="user-message-content"] * {
            ${proseDecls.join(' ')}
          }
        `);
        if (!isDefaultSize) {
          rules.push(`
            [data-testid="conversation-view"] [data-testid="planner-response-text"] h1 { font-size: ${Math.round(size * 1.35)}px !important; }
            [data-testid="conversation-view"] [data-testid="planner-response-text"] h2 { font-size: ${Math.round(size * 1.22)}px !important; }
            [data-testid="conversation-view"] [data-testid="planner-response-text"] h3 { font-size: ${Math.round(size * 1.1)}px !important; }
          `);
        }
      }
      const codeDecls = [];
      if (code) codeDecls.push(`font-family: ${code} !important;`);
      if (!isDefaultSize) codeDecls.push(`font-size: ${Math.max(11, Math.round(size * 0.9))}px !important;`);
      if (codeDecls.length > 0) {
        rules.push(`
          [data-testid="conversation-view"] pre,
          [data-testid="conversation-view"] code,
          [data-testid="conversation-view"] pre code,
          [data-testid="conversation-view"] [data-testid*="diff"] {
            ${codeDecls.join(' ')}
          }
        `);
      }
      style.textContent = rules.join('\n');
    } catch {}
  }

  callBridge(action, payload = {}, timeoutMs = 10000) {
    const bridgeFn = globalThis.__gravityboxWorkspaceBridge;
    if (typeof bridgeFn !== 'function') {
      return Promise.reject(new Error('Workspace bridge not ready'));
    }
    const reqId = `ws-${Date.now()}-${++this.reqSeq}`;
    const waitMs = Number(timeoutMs) > 0 ? Number(timeoutMs) : 10000;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(reqId);
        reject(new Error(`Bridge request timeout: ${action}`));
      }, waitMs);
      this.pendingRequests.set(reqId, { resolve, reject, timer });
      try {
        bridgeFn(JSON.stringify({ reqId, action, payload }));
      } catch (err) {
        clearTimeout(timer);
        this.pendingRequests.delete(reqId);
        reject(err);
      }
    });
  }

  onBridgeResponse(msg) {
    if (!msg || typeof msg !== 'object') return;
    const waiter = this.pendingRequests.get(msg.reqId);
    if (!waiter) return;
    clearTimeout(waiter.timer);
    this.pendingRequests.delete(msg.reqId);
    if (msg.ok) waiter.resolve(msg.data);
    else waiter.reject(new Error(msg.error || 'Bridge request failed'));
  }

  readRouteContext() {
    try {
      const url = new URL(location.href);
      const pathMatch = url.pathname.match(/^\/c\/([0-9a-f-]{8,})/i);
      const convId = pathMatch ? pathMatch[1] : '';
      const projectParam = url.searchParams.get('project') || '';
      return { conversationId: convId, projectId: projectParam };
    } catch {
      return { conversationId: '', projectId: '' };
    }
  }

  async bootstrapData() {
    try {
      const init = await this.callBridge('WORKSPACE_INIT', {});
      if (!this.active) return;
      if (init?.prefs) {
        this.setPrefs(init.prefs);
      }
      if (init?.locale) {
        this.locale = normalizeLocale(init.locale);
      }
      if (Array.isArray(init?.projects)) {
        this.projects = init.projects;
      }
      const route = this.readRouteContext();
      this.selectedConversationId = route.conversationId || '';
      const matchedRouteProj = route.projectId
        ? this.projects.find(
            (p) => p.id === route.projectId || (Array.isArray(p.projectIds) && p.projectIds.includes(route.projectId))
          )
        : null;
      const orderedReal = sortRealProjects(
        this.projects.filter((p) => !p.isVirtualUnassigned),
        this.prefs.projectSortOrder
      );
      const initialProject =
        matchedRouteProj?.id ||
        orderedReal[0]?.id ||
        this.projects[0]?.id ||
        'outside-of-project';
      this.selectedProjectId = initialProject;
      this.renderProjectsList();
      await this.loadProjectConversations(initialProject, { autoSelect: !route.conversationId });
    } catch (err) {
      this.loadError = err?.message || String(err);
      this.renderConversationsColumn();
    }
  }

  getProjectMatch(projectId) {
    if (!projectId || projectId === 'outside-of-project') return null;
    for (const p of this.projects) {
      if (p.isVirtualUnassigned) continue;
      if (p.id === projectId || (Array.isArray(p.projectIds) && p.projectIds.includes(projectId))) {
        return p;
      }
    }
    return null;
  }

  getMaxConversationTimeMs(convs) {
    let maxTs = 0;
    if (!Array.isArray(convs)) return 0;
    for (const c of convs) {
      if (!c || typeof c !== 'object') continue;
      const ts = Number(c.updateTimeMs) || Date.parse(c.updateTime || c.createTime || '') || 0;
      if (Number.isFinite(ts) && ts > maxTs) {
        maxTs = ts;
      }
    }
    return maxTs;
  }

  touchProjectActivity(projectId, timestampMs) {
    const ts = Number(timestampMs) || 0;
    if (!Number.isFinite(ts) || ts <= 0) return false;
    const proj = this.getProjectMatch(projectId);
    if (!proj) return false;
    const prevTs = Number(proj.lastConversationTimeMs) || 0;
    if (ts <= prevTs) return false;
    const beforeIds = sortRealProjects(
      this.projects.filter((p) => !p.isVirtualUnassigned),
      this.prefs.projectSortOrder
    ).map((p) => p.id);
    proj.lastConversationTimeMs = ts;
    const afterIds = sortRealProjects(
      this.projects.filter((p) => !p.isVirtualUnassigned),
      this.prefs.projectSortOrder
    ).map((p) => p.id);
    const selectedRankChanged =
      proj.id === this.selectedProjectId &&
      beforeIds.indexOf(proj.id) !== afterIds.indexOf(proj.id);
    this.renderProjectsList({ scrollSelectedIntoView: selectedRankChanged });
    return true;
  }

  projectsSnapshotChanged(prev, next) {
    if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length) return true;
    for (let i = 0; i < prev.length; i++) {
      const a = prev[i];
      const b = next[i];
      if (!a || !b) return true;
      if (
        a.id !== b.id ||
        a.name !== b.name ||
        a.primaryFolder !== b.primaryFolder ||
        Boolean(a.folderExists) !== Boolean(b.folderExists) ||
        String(a.disambiguateLabel || '') !== String(b.disambiguateLabel || '') ||
        (Number(a.conversationCount) || 0) !== (Number(b.conversationCount) || 0) ||
        (Array.isArray(a.projectIds) ? a.projectIds.length : 0) !== (Array.isArray(b.projectIds) ? b.projectIds.length : 0) ||
        (Number(a.lastConversationTimeMs) || 0) !== (Number(b.lastConversationTimeMs) || 0) ||
        (Number(a.mtimeMs) || 0) !== (Number(b.mtimeMs) || 0) ||
        Boolean(a.isVirtualUnassigned) !== Boolean(b.isVirtualUnassigned)
      ) {
        return true;
      }
    }
    return false;
  }

  startProjectsAutoRefresh() {
    if (this.projectsAutoRefreshTimer) {
      clearInterval(this.projectsAutoRefreshTimer);
      this.projectsAutoRefreshTimer = null;
    }
    this.projectsAutoRefreshTimer = setInterval(() => {
      if (!this.active || document.hidden) return;
      if (Date.now() - this.lastProjectsRefreshAt >= PROJECTS_AUTO_REFRESH_INTERVAL_MS - 1000) {
        void this.refreshProjects();
      }
      if (Date.now() - this.lastConversationsRefreshAt >= PROJECTS_AUTO_REFRESH_INTERVAL_MS - 1000) {
        void this.refreshCurrentConversationsSilent();
      }
    }, PROJECTS_AUTO_REFRESH_INTERVAL_MS);
  }

  isPlaceholderConversationTitle(conv) {
    if (!conv || typeof conv !== 'object') return false;
    const title = typeof conv.title === 'string' ? conv.title.trim() : '';
    const id = typeof conv.id === 'string' ? conv.id.trim() : '';
    return !title || (id.length > 0 && title === id);
  }

  conversationsSnapshotChanged(prev, next) {
    if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length) return true;
    for (let i = 0; i < prev.length; i++) {
      const a = prev[i];
      const b = next[i];
      if (!a || !b) return true;
      if (
        a.id !== b.id ||
        a.title !== b.title ||
        Boolean(a.isRunning) !== Boolean(b.isRunning) ||
        Boolean(a.pinned) !== Boolean(b.pinned) ||
        Boolean(a.archived) !== Boolean(b.archived) ||
        String(a.updateTime || '') !== String(b.updateTime || '')
      ) {
        return true;
      }
    }
    return false;
  }

  needsFastConversationWatch() {
    if (!this.active) return false;
    if (Date.now() < this.conversationsWatchUntilMs) return true;
    return this.conversations.some((c) => c && (c.isRunning || this.isPlaceholderConversationTitle(c)));
  }

  syncConversationWatchTimer() {
    if (this.needsFastConversationWatch()) {
      if (!this.conversationsWatchTimer) {
        this.conversationsWatchTimer = setInterval(() => {
          if (!this.active) return;
          if (!this.needsFastConversationWatch()) {
            clearInterval(this.conversationsWatchTimer);
            this.conversationsWatchTimer = null;
            return;
          }
          if (document.hidden) return;
          void this.refreshCurrentConversationsSilent();
        }, 2000);
      }
    } else if (this.conversationsWatchTimer) {
      clearInterval(this.conversationsWatchTimer);
      this.conversationsWatchTimer = null;
    }
  }

  armConversationActivityWatch(durationMs = 30000) {
    if (!this.active) return;
    const nextUntil = Date.now() + Math.max(2000, Number(durationMs) || 30000);
    if (nextUntil > this.conversationsWatchUntilMs) {
      this.conversationsWatchUntilMs = nextUntil;
    }
    this.syncConversationWatchTimer();
  }

  scheduleRefreshConversations(delayMs = 0) {
    if (!this.active) return;
    if (this.conversationsRefreshTimer) {
      clearTimeout(this.conversationsRefreshTimer);
      this.conversationsRefreshTimer = null;
    }
    const wait = Math.max(0, Number(delayMs) || 0);
    this.conversationsRefreshTimer = setTimeout(() => {
      this.conversationsRefreshTimer = null;
      void this.refreshCurrentConversationsSilent();
    }, wait);
  }

  async refreshCurrentConversationsSilent() {
    if (!this.active || !this.selectedProjectId || this.loadingConversations) return;
    if (this.refreshingConversationsPromise) {
      try {
        await this.refreshingConversationsPromise;
      } catch {}
      return;
    }
    const targetProjectId = this.selectedProjectId;
    const targetIncludeArchived = this.prefs.showArchivedConversations;
    const task = (async () => {
      try {
        const activeProj = this.projects.find((p) => p.id === targetProjectId);
        const projectIds =
          activeProj && Array.isArray(activeProj.projectIds) && activeProj.projectIds.length > 0
            ? activeProj.projectIds
            : [targetProjectId];
        const res = await this.callBridge('LIST_CONVERSATIONS', {
          projectId: targetProjectId,
          projectIds,
          pageSize: 30,
          pageToken: '',
          includeArchived: targetIncludeArchived,
          onlyArchived: targetIncludeArchived,
        });
        if (
          !this.active ||
          this.selectedProjectId !== targetProjectId ||
          this.prefs.showArchivedConversations !== targetIncludeArchived
        ) {
          return;
        }
        this.lastConversationsRefreshAt = Date.now();
        const incoming = res && Array.isArray(res.conversations) ? res.conversations : [];
        const incomingNextToken = res && typeof res.nextPageToken === 'string' ? res.nextPageToken : '';
        let nextList = incoming;
        let nextToken = incomingNextToken;
        if (this.hasLoadedMorePages) {
          const incomingIds = new Set(incoming.map((c) => c.id));
          const tail = this.conversations.filter((c) => !incomingIds.has(c.id));
          nextList = sortWorkspaceConversationsLocal(incoming.concat(tail));
          nextToken = this.nextPageToken;
        }
        const maxConvTs = this.getMaxConversationTimeMs(nextList);
        if (maxConvTs > 0) {
          this.touchProjectActivity(targetProjectId, maxConvTs);
        }
        const changed =
          this.conversationsSnapshotChanged(this.conversations, nextList) ||
          (!this.hasLoadedMorePages && this.nextPageToken !== nextToken);
        if (changed) {
          this.conversations = nextList;
          this.nextPageToken = nextToken;
          this.pruneMultiSelectedConversationIds();
          this.renderConversationsColumn();
        }
      } catch {} finally {
        this.refreshingConversationsPromise = null;
        this.syncConversationWatchTimer();
      }
    })();
    this.refreshingConversationsPromise = task;
    await task;
  }

  scheduleRefreshProjects(delayMs = 0) {
    if (!this.active) return;
    if (this.projectsRefreshTimer) {
      clearTimeout(this.projectsRefreshTimer);
      this.projectsRefreshTimer = null;
    }
    const wait = Math.max(0, Number(delayMs) || 0);
    this.projectsRefreshTimer = setTimeout(() => {
      this.projectsRefreshTimer = null;
      void this.refreshProjects();
    }, wait);
  }

  setProjectsRefreshingUi(refreshing) {
    if (!this.rootEl) return;
    const btn = this.rootEl.querySelector('[data-gb-project-refresh]');
    if (!btn) return;
    btn.disabled = Boolean(refreshing);
    btn.classList.toggle('is-refreshing', Boolean(refreshing));
  }

  async refreshProjects(opts = {}) {
    if (!this.active) return;
    const manual = opts.manual === true;
    if (manual && this.projectsRefreshTimer) {
      clearTimeout(this.projectsRefreshTimer);
      this.projectsRefreshTimer = null;
    }
    if (this.refreshingProjectsPromise) {
      if (manual) this.setProjectsRefreshingUi(true);
      try {
        await this.refreshingProjectsPromise;
      } finally {
        if (manual) this.setProjectsRefreshingUi(false);
      }
      return;
    }
    if (manual) this.setProjectsRefreshingUi(true);
    const task = (async () => {
      try {
        const res = await this.callBridge('LIST_PROJECTS', { sortOrder: this.prefs.projectSortOrder });
        if (!this.active) return;
        this.lastProjectsRefreshAt = Date.now();
        if (Array.isArray(res && res.projects)) {
          const incomingProjects = res.projects;
          const selectedConvMaxTs = this.getMaxConversationTimeMs(this.conversations);
          if (selectedConvMaxTs > 0 && this.selectedProjectId && this.selectedProjectId !== 'outside-of-project') {
            for (const p of incomingProjects) {
              if (
                !p.isVirtualUnassigned &&
                (p.id === this.selectedProjectId ||
                  (Array.isArray(p.projectIds) && p.projectIds.includes(this.selectedProjectId)))
              ) {
                if (selectedConvMaxTs > (Number(p.lastConversationTimeMs) || 0)) {
                  p.lastConversationTimeMs = selectedConvMaxTs;
                }
              }
            }
          }
          const sortedIncoming = sortRealProjects(
            incomingProjects.filter((p) => !p.isVirtualUnassigned),
            this.prefs.projectSortOrder
          );
          const unassigned = incomingProjects.filter((p) => p.isVirtualUnassigned);
          const mergedProjects = sortedIncoming.concat(unassigned);
          if (this.projectsSnapshotChanged(this.projects, mergedProjects)) {
            const prevRealIds = sortRealProjects(
              this.projects.filter((p) => !p.isVirtualUnassigned),
              this.prefs.projectSortOrder
            ).map((p) => p.id);
            const nextRealIds = sortedIncoming.map((p) => p.id);
            const selectedMoved =
              Boolean(this.selectedProjectId) &&
              prevRealIds.indexOf(this.selectedProjectId) !== nextRealIds.indexOf(this.selectedProjectId);
            this.projects = mergedProjects;
            this.renderProjectsList({ scrollSelectedIntoView: selectedMoved });
          }
        }
      } catch {} finally {
        this.refreshingProjectsPromise = null;
        if (manual) this.setProjectsRefreshingUi(false);
      }
    })();
    this.refreshingProjectsPromise = task;
    await task;
  }

  armProjectHomeGuard(projectId, previousProjectId = '') {
    const targetProjectId = projectId || 'outside-of-project';
    const routeBefore = this.readRouteContext();
    const fallbackPrev =
      previousProjectId && previousProjectId !== targetProjectId ? previousProjectId : '';
    this.pendingProjectHomeGuard = {
      projectId: targetProjectId,
      previousHref: typeof location !== 'undefined' ? location.href : '',
      previousProjectId: routeBefore.projectId || fallbackPrev,
      previousConversationId: routeBefore.conversationId || '',
      expiresAt: Date.now() + 3000,
    };
  }

  async selectProject(projectId, opts = {}) {
    if (!projectId || (projectId === this.selectedProjectId && opts.force !== true)) return;
    const prevSelectedProjectId = this.selectedProjectId || '';
    this.selectedProjectId = projectId;
    this.armProjectHomeGuard(projectId, prevSelectedProjectId);
    this.conversations = [];
    this.nextPageToken = '';
    this.hasLoadedMorePages = false;
    this.multiSelectedConversationIds.clear();
    this.resetConvScrollPending = true;
    this.conversationsWatchUntilMs = 0;
    this.loadError = '';
    this.renderProjectsList({ scrollSelectedIntoView: true });
    await this.loadProjectConversations(projectId, {
      autoSelect: true,
      previousProjectId: prevSelectedProjectId,
    });
  }

  async loadProjectConversations(projectId, opts = {}) {
    if (this.loadingConversations && opts.append) return;
    const isAppend = opts.append === true;
    if (isAppend && !this.nextPageToken) return;
    this.loadingConversations = true;
    this.loadError = '';
    this.renderConversationsColumn();
    try {
      const activeProj = this.projects.find((p) => p.id === projectId);
      const projectIds = Array.isArray(activeProj?.projectIds) && activeProj.projectIds.length > 0
        ? activeProj.projectIds
        : [projectId];
      const res = await this.callBridge('LIST_CONVERSATIONS', {
        projectId,
        projectIds,
        pageSize: 30,
        pageToken: isAppend ? this.nextPageToken : '',
        includeArchived: this.prefs.showArchivedConversations,
        onlyArchived: this.prefs.showArchivedConversations,
      });
      if (!this.active || this.selectedProjectId !== projectId) return;
      const incoming = Array.isArray(res?.conversations) ? res.conversations : [];
      if (isAppend) {
        const seen = new Set(this.conversations.map((c) => c.id));
        let appendedAny = false;
        for (const item of incoming) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            this.conversations.push(item);
            appendedAny = true;
          }
        }
        if (appendedAny) {
          this.conversations = sortWorkspaceConversationsLocal(this.conversations);
          this.hasLoadedMorePages = true;
        }
      } else {
        this.hasLoadedMorePages = false;
        this.conversations = incoming;
      }
      this.pruneMultiSelectedConversationIds();
      const maxConvTs = this.getMaxConversationTimeMs(this.conversations);
      if (maxConvTs > 0) {
        this.touchProjectActivity(projectId, maxConvTs);
      }
      this.nextPageToken = typeof res?.nextPageToken === 'string' ? res.nextPageToken : '';

      if (opts.autoSelect && !isAppend) {
        const targetId = res?.autoSelectedConversationId || null;
        if (targetId) {
          this.pendingProjectHomeGuard = null;
          this.selectedConversationId = targetId;
          this.navigateToConversation(targetId, projectId);
        } else {
          this.selectedConversationId = '';
          this.navigateToProjectHome(projectId, { previousProjectId: opts.previousProjectId });
        }
      }
    } catch (err) {
      this.loadError = err?.message || String(err);
    } finally {
      this.loadingConversations = false;
      this.lastConversationsRefreshAt = Date.now();
      this.renderConversationsColumn();
      this.syncConversationWatchTimer();
    }
  }

  findMatchingRouteLink(targetUrl, nextFull) {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return null;
    const links = document.querySelectorAll('a');
    let pathnameMatch = null;
    for (const link of links) {
      if (!link || typeof link.getAttribute !== 'function') continue;
      const href = link.getAttribute('href') || '';
      if (!href) continue;
      if (href === nextFull) return link;
      // 仅对非根路径（如 /c/<id>）回退匹配 pathname，避免 /?project=<id> 误点击原生 a[href="/"] 丢失项目参数
      if (targetUrl.pathname !== '/' && href === targetUrl.pathname && !pathnameMatch) {
        pathnameMatch = link;
      }
    }
    return pathnameMatch;
  }

  navigateToRoute(targetPathAndQuery) {
    try {
      const targetUrl = new URL(targetPathAndQuery, location.origin);
      const currentFull = location.pathname + location.search;
      const nextFull = targetUrl.pathname + targetUrl.search;
      if (currentFull === nextFull) return;
      // 优先点击原生页面内对应会话锚点，交由宿主前端路由自然处理
      const matchingLink = this.findMatchingRouteLink(targetUrl, nextFull);
      if (matchingLink && typeof matchingLink.click === 'function') {
        matchingLink.click();
        return;
      }
      history.pushState(null, '', nextFull);
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    } catch {}
  }

  navigateToConversation(conversationId, projectId) {
    if (!conversationId) return;
    this.pendingProjectHomeGuard = null;
    this.multiSelectedConversationIds.clear();
    this.selectedConversationId = conversationId;
    const pid = encodeURIComponent(projectId || this.selectedProjectId || 'outside-of-project');
    this.navigateToRoute(`/c/${encodeURIComponent(conversationId)}?project=${pid}`);
    this.renderConversationsColumn();
  }

  pruneMultiSelectedConversationIds() {
    if (this.multiSelectedConversationIds.size === 0) return;
    const validIds = new Set(this.conversations.map((c) => c.id));
    for (const id of this.multiSelectedConversationIds) {
      if (!validIds.has(id)) {
        this.multiSelectedConversationIds.delete(id);
      }
    }
  }

  toggleConversationMultiSelect(conversationId) {
    if (!conversationId) return;
    if (this.multiSelectedConversationIds.size === 0) {
      if (
        this.selectedConversationId &&
        this.selectedConversationId !== conversationId &&
        this.conversations.some((c) => c.id === this.selectedConversationId)
      ) {
        this.multiSelectedConversationIds.add(this.selectedConversationId);
      }
      this.multiSelectedConversationIds.add(conversationId);
    } else if (this.multiSelectedConversationIds.has(conversationId)) {
      this.multiSelectedConversationIds.delete(conversationId);
    } else {
      this.multiSelectedConversationIds.add(conversationId);
    }
    this.renderConversationsColumn();
  }

  getMultiSelectedConversations() {
    if (this.multiSelectedConversationIds.size === 0) return [];
    return this.conversations.filter((c) => this.multiSelectedConversationIds.has(c.id));
  }

  async batchUpdateConversations(convs, annotations) {
    const ids = [];
    const seen = new Set();
    for (const c of Array.isArray(convs) ? convs : []) {
      if (c && c.id && !seen.has(c.id)) {
        seen.add(c.id);
        ids.push(c.id);
      }
    }
    if (ids.length === 0) return;
    try {
      const res = await this.callBridge('UPDATE_CONVERSATIONS', {
        conversationIds: ids,
        annotations,
      });
      this.multiSelectedConversationIds.clear();
      if (res && Array.isArray(res.failed) && res.failed.length > 0) {
        this.showWincToast(
          this.t('batchActionPartialErr')
            .replace('{failed}', String(res.failed.length))
            .replace('{total}', String(ids.length))
        );
      }
      await this.loadProjectConversations(this.selectedProjectId, { autoSelect: false });
    } catch (err) {
      this.showWincToast((err && err.message) || this.t('batchActionFailed'));
    }
  }

  navigateToProjectHome(projectId, opts = {}) {
    const targetProjectId = projectId || 'outside-of-project';
    const prevSelected = opts && typeof opts.previousProjectId === 'string' ? opts.previousProjectId : '';
    this.armProjectHomeGuard(targetProjectId, prevSelected);
    const pid = encodeURIComponent(targetProjectId);
    this.navigateToRoute(`/?project=${pid}`);
  }

  async handleCreateConversation() {
    if (this.creatingConversation) return;
    this.pendingProjectHomeGuard = null;
    this.creatingConversation = true;
    this.renderConversationsColumn();
    try {
      const projectId = this.selectedProjectId || 'outside-of-project';
      const res = await this.callBridge('CREATE_CONVERSATION', { projectId });
      const created = res?.conversation;
      if (created?.id) {
        this.conversations = sortWorkspaceConversationsLocal([
          created,
          ...this.conversations.filter((c) => c.id !== created.id),
        ]);
        const createdTs = Number(created.updateTimeMs) || Date.parse(created.updateTime || created.createTime || '') || Date.now();
        this.touchProjectActivity(projectId, createdTs);
        this.navigateToConversation(created.id, projectId);
        this.focusComposerSoon();
        this.armConversationActivityWatch(30000);
        this.scheduleRefreshConversations(1200);
        this.scheduleRefreshProjects(1500);
      }
    } catch (err) {
      this.loadError = err?.message || String(err);
    } finally {
      this.creatingConversation = false;
      this.renderConversationsColumn();
    }
  }

  focusComposerSoon() {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts++;
      const el = document.querySelector(
        '[data-testid="agent-input-box"] [contenteditable="true"], [data-testid="agent-input-box"] textarea'
      );
      if (el && typeof el.focus === 'function') {
        el.focus();
        clearInterval(timer);
      } else if (attempts >= 15) {
        clearInterval(timer);
      }
    }, 100);
  }

  async toggleConversationAnnotation(conv, field) {
    try {
      const nextVal = !conv[field];
      const res = await this.callBridge('UPDATE_CONVERSATION', {
        conversationId: conv.id,
        annotations: { [field]: nextVal },
      });
      if (res?.conversation) {
        await this.loadProjectConversations(this.selectedProjectId, { autoSelect: false });
      }
    } catch {}
  }

  async savePrefsPatch(patch) {
    this.setPrefs({ ...this.prefs, ...patch });
    try {
      const res = await this.callBridge('SAVE_PREFS', patch);
      if (res?.prefs) {
        this.setPrefs(res.prefs);
      }
    } catch {}
  }

  clearNativeAnchor() {
    if (this.anchorCleanupTimer) {
      clearTimeout(this.anchorCleanupTimer);
      this.anchorCleanupTimer = null;
    }
    try { this.anchorObserver?.disconnect(); } catch {}
    this.anchorObserver = null;
    try {
      document.documentElement.removeAttribute('data-gb-anchor-active');
    } catch {}
  }

  proxyNativeClick(selector, fallbackRoute, anchorEl) {
    const btn = document.querySelector(selector);
    if (btn && typeof btn.click === 'function') {
      if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
        this.clearNativeAnchor();
        const r = anchorEl.getBoundingClientRect();
        const docStyle = document.documentElement.style;
        docStyle.setProperty('--gb-ws-anchor-top', `${Math.round(r.top)}px`);
        docStyle.setProperty('--gb-ws-anchor-left', `${Math.round(r.left)}px`);
        docStyle.setProperty('--gb-ws-anchor-w', `${Math.max(1, Math.round(r.width))}px`);
        docStyle.setProperty('--gb-ws-anchor-h', `${Math.max(1, Math.round(r.height))}px`);
        document.documentElement.setAttribute('data-gb-anchor-active', 'add-project');
        void btn.offsetHeight;
        btn.click();

        if (typeof MutationObserver === 'function') {
          let sawExpanded = btn.getAttribute('aria-expanded') === 'true';
          this.anchorObserver = new MutationObserver(() => {
            const expanded = btn.getAttribute('aria-expanded');
            if (expanded === 'true') sawExpanded = true;
            else if (sawExpanded && expanded === 'false') {
              setTimeout(() => this.clearNativeAnchor(), 180);
              this.scheduleRefreshProjects(500);
            }
          });
          this.anchorObserver.observe(btn, { attributes: true, attributeFilter: ['aria-expanded'] });
        }
        this.anchorCleanupTimer = setTimeout(() => this.clearNativeAnchor(), 30000);
        return;
      }
      btn.click();
      return;
    }
    if (fallbackRoute) {
      this.navigateToRoute(fallbackRoute);
    }
  }

  syncRouteFromLocation() {
    this.lastObservedHref = location.href;
    const route = this.readRouteContext();
    const guard = this.pendingProjectHomeGuard;
    if (guard) {
      if (Date.now() > guard.expiresAt || this.selectedProjectId !== guard.projectId) {
        this.pendingProjectHomeGuard = null;
      } else {
        const isTargetRoute =
          !route.conversationId && (!route.projectId || route.projectId === guard.projectId);
        if (isTargetRoute) {
          return;
        }
        const isRevertToPrevious =
          (guard.previousHref && location.href === guard.previousHref) ||
          (guard.previousProjectId && route.projectId === guard.previousProjectId) ||
          (guard.previousConversationId && route.conversationId === guard.previousConversationId);
        if (isRevertToPrevious) {
          // 宿主 SPA 尚未同步新建/空项目或自动恢复上一会话时，阻止同步回弹覆盖用户刚选中的项目
          return;
        }
        this.pendingProjectHomeGuard = null;
      }
    }
    let projectChanged = false;
    if (route.projectId) {
      const matched = this.getProjectMatch(route.projectId);
      const targetProjectId = matched ? matched.id : route.projectId === 'outside-of-project' ? 'outside-of-project' : '';
      if (targetProjectId && targetProjectId !== this.selectedProjectId) {
        this.selectedProjectId = targetProjectId;
        this.conversations = [];
        this.nextPageToken = '';
        projectChanged = true;
        this.renderProjectsList({ scrollSelectedIntoView: true });
      }
    }
    if (projectChanged) {
      if (route.conversationId) {
        this.selectedConversationId = route.conversationId;
      }
      void this.loadProjectConversations(this.selectedProjectId, { autoSelect: !route.conversationId });
      this.scheduleRefreshProjects(600);
      return;
    }
    if (route.conversationId && route.conversationId !== this.selectedConversationId) {
      this.selectedConversationId = route.conversationId;
      const known = this.conversations.some((c) => c.id === route.conversationId);
      if (!known && this.selectedProjectId) {
        void this.loadProjectConversations(this.selectedProjectId, { autoSelect: false });
      } else {
        this.renderConversationsColumn();
        this.scheduleRefreshConversations(400);
      }
      this.armConversationActivityWatch(20000);
      this.scheduleRefreshProjects(800);
    }
  }

  scheduleConversationSyncFromDom(delayMs = 1000) {
    if (!this.active || this.domChangeDebounceTimer) return;
    this.domChangeDebounceTimer = setTimeout(() => {
      this.domChangeDebounceTimer = null;
      if (!this.active || document.hidden) return;
      if (Date.now() - this.lastConversationsRefreshAt >= 1200) {
        void this.refreshCurrentConversationsSilent();
      }
    }, Math.max(200, Number(delayMs) || 1000));
  }

  isInternalWincNode(node) {
    if (!node || node.nodeType !== 1 || typeof node.getAttribute !== 'function') return false;
    return (
      node.getAttribute(WINC_OPEN_BTN_ATTR) === 'true' ||
      node.getAttribute(WINC_TOAST_ATTR) === 'true' ||
      node.getAttribute(OVERLAY_ATTR) === 'true'
    );
  }

  isExternalWorkspaceMutation(mutations) {
    if (!Array.isArray(mutations) || mutations.length === 0) return false;
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m && m.type === 'childList') {
        const added = m.addedNodes ? Array.from(m.addedNodes) : [];
        const removed = m.removedNodes ? Array.from(m.removedNodes) : [];
        if (
          (added.length > 0 || removed.length > 0) &&
          added.every((n) => this.isInternalWincNode(n)) &&
          removed.every((n) => this.isInternalWincNode(n))
        ) {
          continue;
        }
      }
      const target = m && m.target;
      if (!target || typeof target.closest !== 'function') {
        const parent = target && target.parentElement;
        if (parent && typeof parent.closest === 'function') {
          if (
            parent.closest('[data-gb-workspace-root="true"]') ||
            parent.closest('[data-testid="agent-input-box"]') ||
            parent.closest(`[${WINC_OPEN_BTN_ATTR}="true"]`) ||
            parent.closest(`[${WINC_TOAST_ATTR}="true"]`) ||
            parent.closest(`[${OVERLAY_ATTR}="true"]`)
          ) {
            continue;
          }
          return true;
        }
        continue;
      }
      if (
        target.closest('[data-gb-workspace-root="true"]') ||
        target.closest('[data-testid="agent-input-box"]') ||
        target.closest(`[${WINC_OPEN_BTN_ATTR}="true"]`) ||
        target.closest(`[${WINC_TOAST_ATTR}="true"]`) ||
        target.closest(`[${OVERLAY_ATTR}="true"]`)
      ) {
        continue;
      }
      return true;
    }
    return false;
  }

  startObservers() {
    if (typeof MutationObserver !== 'function') return;
    this.lastObservedHref = location.href;
    this.lastDomStreamingActive = Boolean(document.querySelector('[data-testid="input-cancel-button"]'));
    this.observer = new MutationObserver((mutations) => {
      if (!this.active) return;
      if (location.href !== this.lastObservedHref) {
        this.syncRouteFromLocation();
      }
      if (!this.rootEl || !this.rootEl.isConnected) {
        this.scheduleSync();
      }
      if (this.prefs.wincOpenEnabled && this.prefs.wincExePath) {
        this.scheduleWincButtonsSync();
      }
      const streamingNow = Boolean(document.querySelector('[data-testid="input-cancel-button"]'));
      if (streamingNow !== this.lastDomStreamingActive) {
        this.lastDomStreamingActive = streamingNow;
        this.armConversationActivityWatch(30000);
        this.scheduleRefreshConversations(400);
        this.scheduleRefreshProjects(1200);
      } else if (this.isExternalWorkspaceMutation(mutations)) {
        const hasPendingPlaceholder = this.conversations.some((c) => this.isPlaceholderConversationTitle(c));
        if (hasPendingPlaceholder || Date.now() - this.lastConversationsRefreshAt > 4000) {
          this.scheduleConversationSyncFromDom(hasPendingPlaceholder ? 700 : 1400);
        }
      }
    });
    if (document.body) {
      this.observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    this.themeObserver = new MutationObserver(() => this.applyThemeAttribute());
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'style'],
    });
    this.onPopStateBound = () => {
      this.syncRouteFromLocation();
    };
    window.addEventListener('popstate', this.onPopStateBound);

    this.onWindowFocusBound = () => {
      if (!this.active) return;
      if (Date.now() - this.lastProjectsRefreshAt > 2500) {
        this.scheduleRefreshProjects(250);
      }
      if (Date.now() - this.lastConversationsRefreshAt > 2500) {
        this.scheduleRefreshConversations(250);
      }
    };
    window.addEventListener('focus', this.onWindowFocusBound);

    this.onVisibilityChangeBound = () => {
      if (!this.active || document.hidden) return;
      if (Date.now() - this.lastProjectsRefreshAt > 2500) {
        this.scheduleRefreshProjects(250);
      }
      if (Date.now() - this.lastConversationsRefreshAt > 2500) {
        this.scheduleRefreshConversations(250);
      }
    };
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);

    this.onComposerKeyDownBound = (e) => {
      if (!this.active || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const target = e.target;
      if (target && typeof target.closest === 'function' && target.closest('[data-testid="agent-input-box"]')) {
        this.armConversationActivityWatch(30000);
        this.scheduleRefreshConversations(600);
        this.scheduleRefreshProjects(1200);
      }
    };
    document.addEventListener('keydown', this.onComposerKeyDownBound, true);

    this.onComposerClickBound = (e) => {
      if (!this.active) return;
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      const inputBox = target.closest('[data-testid="agent-input-box"]');
      if (inputBox && target.closest('button')) {
        this.armConversationActivityWatch(30000);
        this.scheduleRefreshConversations(600);
        this.scheduleRefreshProjects(1200);
      }
    };
    document.addEventListener('click', this.onComposerClickBound, true);
  }

  scheduleSync() {
    if (this.syncTimer) return;
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.sync();
    }, 80);
  }

  sync() {
    if (!this.active || !document.body) return;
    this.injectLayoutStyles();
    this.applyThemeAttribute();
    this.applyThreeColumnFlag();
    this.ensureWorkspaceRootMounted();
    this.syncWincOpenButtons();
    try { document.querySelectorAll('[data-gb-floating-controls="true"]').forEach((el) => el.remove()); } catch {}
  }

  scheduleWincButtonsSync() {
    if (!this.active || this.wincSyncTimer) return;
    this.wincSyncTimer = setTimeout(() => {
      this.wincSyncTimer = null;
      this.syncWincOpenButtons();
    }, 40);
  }

  removeAllWincOpenButtons() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    try {
      document.querySelectorAll(`[${WINC_OPEN_BTN_ATTR}="true"]`).forEach((el) => el.remove());
    } catch {}
  }

  createWincOpenButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gb-ws-winc-open-btn';
    btn.setAttribute(WINC_OPEN_BTN_ATTR, 'true');
    btn.setAttribute('data-gravitybox-protect', 'true');
    btn.textContent = this.t('openWithWinc');
    btn.title = this.t('openWithWincTitle');
    btn.setAttribute('aria-label', this.t('openWithWincTitle'));
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      void this.handleOpenWithWinc(btn);
    });
    return btn;
  }

  syncWincOpenButtons() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    const enabled = Boolean(this.active && this.prefs.wincOpenEnabled && this.prefs.wincExePath);
    if (!enabled) {
      this.removeAllWincOpenButtons();
      return;
    }

    let openBtns = [];
    try {
      openBtns = Array.from(document.querySelectorAll(OPEN_EDITOR_BTN_SELECTOR));
    } catch {
      openBtns = [];
    }

    const keepSet = new Set();
    const labelText = this.t('openWithWinc');
    const titleText = this.t('openWithWincTitle');

    for (const openBtn of openBtns) {
      if (!openBtn || !openBtn.isConnected || !openBtn.parentElement) continue;
      const next = openBtn.nextElementSibling;
      if (next && typeof next.getAttribute === 'function' && next.getAttribute(WINC_OPEN_BTN_ATTR) === 'true') {
        if (next.dataset && next.dataset.gbWincBusy !== '1') {
          if (next.textContent !== labelText) next.textContent = labelText;
          if (next.title !== titleText) next.title = titleText;
          if (next.getAttribute('aria-label') !== titleText) next.setAttribute('aria-label', titleText);
        }
        keepSet.add(next);
        continue;
      }
      const wincBtn = this.createWincOpenButton();
      if (typeof openBtn.insertAdjacentElement === 'function') {
        openBtn.insertAdjacentElement('afterend', wincBtn);
      } else {
        openBtn.parentElement.insertBefore(wincBtn, openBtn.nextSibling || null);
      }
      keepSet.add(wincBtn);
    }

    try {
      const existing = document.querySelectorAll(`[${WINC_OPEN_BTN_ATTR}="true"]`);
      for (const el of existing) {
        if (!keepSet.has(el)) {
          el.remove();
        }
      }
    } catch {}
  }

  extractConversationIdFromDom(node) {
    if (!node || typeof node.getAttribute !== 'function') return '';
    const direct =
      node.getAttribute('data-cascade-id') ||
      node.getAttribute('data-conversation-id') ||
      '';
    if (direct && direct.trim()) return direct.trim();
    if (typeof node.querySelector === 'function') {
      const link = node.querySelector('a[href*="/c/"]');
      if (link && typeof link.getAttribute === 'function') {
        const href = link.getAttribute('href') || '';
        const match = href.match(/\/c\/([0-9a-f-]{8,})/i);
        if (match && match[1]) return match[1];
      }
    }
    return '';
  }

  resolveWincContextForButton(btn) {
    const route = this.readRouteContext();
    let conversationId = '';
    if (btn && typeof btn.closest === 'function') {
      const scopedPane = btn.closest(
        '[data-testid="subagent-tab-conversation"], [data-testid="side-question-tab-conversation"], [data-media-drop-scope="subpane"], [data-testid="conversation-view"], [data-cascade-id], [data-conversation-id]'
      );
      if (scopedPane) {
        conversationId = this.extractConversationIdFromDom(scopedPane);
      }
    }
    if (!conversationId) {
      conversationId = route.conversationId || this.selectedConversationId || '';
    }
    const projectId = route.projectId || this.selectedProjectId || '';
    return { projectId, conversationId };
  }

  showWincToast(message) {
    if (typeof document === 'undefined' || !document.body) return;
    if (this.wincToastTimer) {
      clearTimeout(this.wincToastTimer);
      this.wincToastTimer = null;
    }
    try {
      document.querySelectorAll(`[${WINC_TOAST_ATTR}="true"]`).forEach((el) => el.remove());
    } catch {}
    const toast = document.createElement('div');
    toast.className = 'gb-ws-winc-toast';
    toast.setAttribute(WINC_TOAST_ATTR, 'true');
    toast.setAttribute('data-gravitybox-protect', 'true');
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    document.body.appendChild(toast);
    this.wincToastTimer = setTimeout(() => {
      this.wincToastTimer = null;
      try { toast.remove(); } catch {}
    }, 3600);
  }

  async handleOpenWithWinc(btn) {
    if (!btn || (btn.dataset && btn.dataset.gbWincBusy === '1')) return;
    if (btn.dataset) btn.dataset.gbWincBusy = '1';
    btn.disabled = true;
    btn.textContent = this.t('openWithWincOpening');
    try {
      const ctx = this.resolveWincContextForButton(btn);
      await this.callBridge('OPEN_WITH_WINC', ctx);
    } catch (err) {
      const rawMsg = err && err.message ? String(err.message) : '';
      const displayMsg = rawMsg || this.t('openWithWincFailed');
      this.showWincToast(displayMsg);
    } finally {
      if (btn.dataset) delete btn.dataset.gbWincBusy;
      btn.disabled = false;
      btn.textContent = this.t('openWithWinc');
    }
  }

  ensureWorkspaceRootMounted() {
    const split = document.querySelector('[data-testid="sidebar-split"]');
    if (!split) return;
    if (!this.rootEl || this.rootEl.parentElement !== split) {
      if (!this.rootEl) {
        this.rootEl = this.buildWorkspaceRoot();
      }
      split.insertBefore(this.rootEl, split.firstElementChild);
      this.renderProjectsList();
      this.renderConversationsColumn();
    }
  }

  buildWorkspaceRoot() {
    const root = document.createElement('div');
    root.setAttribute('data-gb-workspace-root', 'true');

    // 第 1 栏：项目栏
    const col1 = document.createElement('div');
    col1.className = 'gb-ws-col gb-ws-col-projects';

    const searchWrap = document.createElement('div');
    searchWrap.className = 'gb-ws-search-wrap';
    const searchInput = document.createElement('input');
    searchInput.className = 'gb-ws-search';
    searchInput.type = 'search';
    searchInput.setAttribute('data-gb-project-search', 'true');
    searchInput.placeholder = this.t('searchProjects');
    searchInput.addEventListener('input', () => {
      this.projectFilter = searchInput.value || '';
      this.renderProjectsList();
    });

    const sortRow = document.createElement('div');
    sortRow.className = 'gb-ws-sort-row';
    const sortLabel = document.createElement('span');
    sortLabel.className = 'gb-ws-sort-label';
    sortLabel.setAttribute('data-gb-project-sort-label', 'true');
    sortLabel.textContent = this.t('sortLabel');
    const sortSelect = document.createElement('select');
    sortSelect.className = 'gb-ws-sort-select';
    sortSelect.setAttribute('data-gb-project-sort', 'true');
    sortSelect.addEventListener('change', () => {
      const nextSort = normalizeSortOrder(sortSelect.value);
      void this.savePrefsPatch({ projectSortOrder: nextSort });
    });
    const projRefreshBtn = document.createElement('button');
    projRefreshBtn.type = 'button';
    projRefreshBtn.className = 'gb-ws-icon-btn gb-ws-proj-refresh-btn';
    projRefreshBtn.setAttribute('data-gb-project-refresh', 'true');
    projRefreshBtn.textContent = '↻';
    projRefreshBtn.title = this.t('refreshProjects');
    projRefreshBtn.setAttribute('aria-label', this.t('refreshProjects'));
    projRefreshBtn.addEventListener('click', () => void this.refreshProjects({ manual: true }));
    sortRow.append(sortLabel, sortSelect, projRefreshBtn);

    searchWrap.append(searchInput, sortRow);
    col1.appendChild(searchWrap);

    const projList = document.createElement('div');
    projList.className = 'gb-ws-list';
    projList.setAttribute('data-gb-project-list', 'true');
    col1.appendChild(projList);

    const projFooter = document.createElement('div');
    projFooter.className = 'gb-ws-projects-footer';
    projFooter.setAttribute('data-gb-project-footer', 'true');
    col1.appendChild(projFooter);

    // 栏间拖拽条 1
    const resizer1 = this.createColumnResizer('--gb-ws-col1-width', 220, 320);

    // 第 2 栏：会话栏
    const col2 = document.createElement('div');
    col2.className = 'gb-ws-col gb-ws-col-conversations';
    col2.setAttribute('data-gb-conv-col', 'true');

    // 栏间拖拽条 2
    const resizer2 = this.createColumnResizer('--gb-ws-col2-width', 240, 520);

    root.append(col1, resizer1, col2, resizer2);
    return root;
  }

  createColumnResizer(cssVar, minW, maxW) {
    const bar = document.createElement('div');
    bar.className = 'gb-ws-resizer';
    bar.addEventListener('mousedown', (downEvt) => {
      downEvt.preventDefault();
      bar.classList.add('is-dragging');
      const startX = downEvt.clientX;
      const targetCol = bar.previousElementSibling;
      const startW = targetCol ? targetCol.getBoundingClientRect().width : minW;
      const onMove = (moveEvt) => {
        const nextW = Math.max(minW, Math.min(maxW, Math.round(startW + (moveEvt.clientX - startX))));
        document.documentElement.style.setProperty(cssVar, `${nextW}px`);
      };
      const onUp = () => {
        bar.classList.remove('is-dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
    return bar;
  }

  renderProjectsList(opts = {}) {
    if (!this.rootEl) return;
    const searchEl = this.rootEl.querySelector('[data-gb-project-search]');
    if (searchEl) searchEl.placeholder = this.t('searchProjects');

    const sortLabelEl = this.rootEl.querySelector('[data-gb-project-sort-label]');
    if (sortLabelEl) sortLabelEl.textContent = this.t('sortLabel');
    const projRefreshEl = this.rootEl.querySelector('[data-gb-project-refresh]');
    if (projRefreshEl) {
      projRefreshEl.title = this.t('refreshProjects');
      projRefreshEl.setAttribute('aria-label', this.t('refreshProjects'));
    }
    const sortSelectEl = this.rootEl.querySelector('[data-gb-project-sort]');
    if (sortSelectEl) {
      if (sortSelectEl.dataset.locale !== this.locale) {
        const opts = [
          { value: 'recent_desc', label: this.t('sortRecentDesc') },
          { value: 'recent_asc', label: this.t('sortRecentAsc') },
          { value: 'name_asc', label: this.t('sortNameAsc') },
          { value: 'name_desc', label: this.t('sortNameDesc') },
        ];
        sortSelectEl.replaceChildren();
        for (const opt of opts) {
          const optionEl = document.createElement('option');
          optionEl.value = opt.value;
          optionEl.textContent = opt.label;
          sortSelectEl.appendChild(optionEl);
        }
        sortSelectEl.dataset.locale = this.locale;
      }
      sortSelectEl.value = normalizeSortOrder(this.prefs.projectSortOrder);
    }

    const listEl = this.rootEl.querySelector('[data-gb-project-list]');
    const footerEl = this.rootEl.querySelector('[data-gb-project-footer]');
    if (!listEl || !footerEl) return;

    const prevScrollTop = listEl.scrollTop;
    listEl.replaceChildren();
    footerEl.replaceChildren();

    const keyword = this.projectFilter.trim().toLowerCase();
    const realProjects = sortRealProjects(
      this.projects.filter((p) => !p.isVirtualUnassigned),
      this.prefs.projectSortOrder
    );
    const unassigned = this.projects.find((p) => p.isVirtualUnassigned) || {
      id: 'outside-of-project',
      name: this.t('unassignedProject'),
      isVirtualUnassigned: true,
    };

    let selectedBtn = null;
    for (const proj of realProjects) {
      const folderStr = proj.primaryFolder || '';
      if (
        keyword &&
        !proj.name.toLowerCase().includes(keyword) &&
        !folderStr.toLowerCase().includes(keyword)
      ) {
        continue;
      }
      const isSelected = this.selectedProjectId === proj.id;
      const isMissingFolder = Boolean(folderStr) && proj.folderExists === false;
      const isMenuOpen = this.activeMenuProjectId === proj.id;
      const row = document.createElement('div');
      row.className =
        'gb-ws-project-row' +
        (isSelected ? ' is-selected' : '') +
        (isMissingFolder ? ' is-missing-folder' : '') +
        (isMenuOpen ? ' is-menu-open' : '');
      row.setAttribute('data-gb-project-id', proj.id);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gb-ws-project-item gb-ws-project-btn' + (isSelected ? ' is-selected' : '');
      btn.title = isMissingFolder
        ? `${folderStr || proj.name} (${this.t('missingFolderHint')})`
        : (folderStr || proj.name);

      const icon = document.createElement('span');
      icon.className = 'gb-ws-project-icon';
      icon.textContent = '📁';

      const textWrap = document.createElement('span');
      textWrap.className = 'gb-ws-project-text-wrap';

      const label = document.createElement('span');
      label.className = 'gb-ws-project-name';
      label.textContent = proj.name;
      textWrap.appendChild(label);

      if (proj.disambiguateLabel) {
        const disambig = document.createElement('span');
        disambig.className = 'gb-ws-project-disambig';
        disambig.textContent = proj.disambiguateLabel;
        textWrap.appendChild(disambig);
      }

      btn.append(icon, textWrap);
      if (isMissingFolder) {
        const warn = document.createElement('span');
        warn.className = 'gb-ws-project-warn';
        warn.textContent = '⚠';
        warn.title = this.t('missingFolderBadge');
        btn.appendChild(warn);
      }
      btn.addEventListener('click', () => void this.selectProject(proj.id));

      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'gb-ws-project-more-btn';
      moreBtn.setAttribute('data-gb-project-more', 'true');
      moreBtn.title = this.t('projectMoreAction');
      moreBtn.setAttribute('aria-label', this.t('projectMoreAction'));
      moreBtn.textContent = '⋯';
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openProjectMenu(proj, { anchorEl: moreBtn });
      });

      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.openProjectMenu(proj, { clientX: e.clientX, clientY: e.clientY });
      });

      row.append(btn, moreBtn);
      listEl.appendChild(row);
      if (isSelected) selectedBtn = btn;
    }
    if (opts.scrollSelectedIntoView && selectedBtn && typeof selectedBtn.scrollIntoView === 'function') {
      selectedBtn.scrollIntoView({ block: 'nearest' });
    } else {
      listEl.scrollTop = prevScrollTop;
    }

    // 底部：新建项目（GravityBox 自建弹窗为主，内留原生方式入口）+ 固定「无项目」+ 全局导航收拢菜单
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'gb-ws-project-item';
    const addIcon = document.createElement('span');
    addIcon.className = 'gb-ws-project-icon';
    addIcon.textContent = '➕';
    const addLabel = document.createElement('span');
    addLabel.className = 'gb-ws-project-name';
    addLabel.textContent = this.t('newProject');
    addBtn.append(addIcon, addLabel);
    addBtn.setAttribute('data-gb-add-project-btn', 'true');
    addBtn.addEventListener('click', () => {
      this.openCreateProjectModal(addBtn);
    });
    footerEl.appendChild(addBtn);

    const noProjBtn = document.createElement('button');
    noProjBtn.type = 'button';
    noProjBtn.className = `gb-ws-project-item${this.selectedProjectId === unassigned.id ? ' is-selected' : ''}`;
    const npIcon = document.createElement('span');
    npIcon.className = 'gb-ws-project-icon';
    npIcon.textContent = '⊘';
    const npLabel = document.createElement('span');
    npLabel.className = 'gb-ws-project-name';
    npLabel.textContent = this.t('unassignedProject');
    noProjBtn.append(npIcon, npLabel);
    if (this.selectedProjectId === unassigned.id) {
      const check = document.createElement('span');
      check.textContent = '✓';
      noProjBtn.appendChild(check);
    }
    noProjBtn.addEventListener('click', () => void this.selectProject(unassigned.id));
    footerEl.appendChild(noProjBtn);

    const navStrip = document.createElement('div');
    navStrip.className = 'gb-ws-nav-strip';

    const navItems = [
      { label: this.t('automations'), sel: '[data-testid="automations-button"]', route: '' },
      { label: this.t('plugins'), sel: '[data-testid="plugins-button"]', route: '/customizations' },
      { label: this.t('settings'), sel: '[data-testid="settings-button"]', route: '/settings' },
    ];
    for (const item of navItems) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gb-ws-icon-btn';
      b.textContent = item.label;
      b.addEventListener('click', () => this.proxyNativeClick(item.sel, item.route));
      navStrip.appendChild(b);
    }

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.className = 'gb-ws-icon-btn';
    collapseBtn.textContent = this.t('nativeLayout');
    collapseBtn.addEventListener('click', () => void this.savePrefsPatch({ threeColumnEnabled: false }));
    navStrip.appendChild(collapseBtn);

    footerEl.appendChild(navStrip);
  }

  renderConversationsColumn() {
    if (!this.rootEl) return;
    const col2 = this.rootEl.querySelector('[data-gb-conv-col]');
    if (!col2) return;

    const prevListEl = col2.querySelector('.gb-ws-list');
    const prevScrollTop = prevListEl ? prevListEl.scrollTop : 0;

    try { this.sentinelObserver?.disconnect(); } catch {}
    col2.replaceChildren();

    const toolbar = document.createElement('div');
    toolbar.className = 'gb-ws-conv-toolbar';

    const newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = 'gb-ws-primary-btn';
    newBtn.disabled = this.creatingConversation;
    newBtn.textContent = this.creatingConversation ? this.t('creating') : `+ ${this.t('newConversation')}`;
    newBtn.addEventListener('click', () => void this.handleCreateConversation());

    const rightBtns = document.createElement('div');
    rightBtns.style.display = 'flex';
    rightBtns.style.gap = '4px';

    const archBtn = document.createElement('button');
    archBtn.type = 'button';
    archBtn.className = `gb-ws-icon-btn${this.prefs.showArchivedConversations ? ' is-active' : ''}`;
    archBtn.setAttribute('data-gb-archived-toggle', 'true');
    archBtn.textContent = this.t('showArchived');
    archBtn.addEventListener('click', async () => {
      this.multiSelectedConversationIds.clear();
      this.resetConvScrollPending = true;
      await this.savePrefsPatch({ showArchivedConversations: !this.prefs.showArchivedConversations });
      await this.loadProjectConversations(this.selectedProjectId, { autoSelect: false });
    });

    const refBtn = document.createElement('button');
    refBtn.type = 'button';
    refBtn.className = 'gb-ws-icon-btn';
    refBtn.textContent = '↻';
    refBtn.title = this.t('refresh');
    refBtn.addEventListener('click', () => {
      void this.loadProjectConversations(this.selectedProjectId, { autoSelect: false });
      this.scheduleRefreshProjects(0);
    });

    rightBtns.append(archBtn, refBtn);
    toolbar.append(newBtn, rightBtns);
    col2.appendChild(toolbar);

    const listEl = document.createElement('div');
    const isMultiSelecting = this.multiSelectedConversationIds.size > 0;
    listEl.className = `gb-ws-list${isMultiSelecting ? ' is-multi-selecting' : ''}`;
    listEl.addEventListener('click', (e) => {
      if (e && e.target === listEl && this.multiSelectedConversationIds.size > 0) {
        this.multiSelectedConversationIds.clear();
        this.renderConversationsColumn();
      }
    });

    if (this.loadError && this.conversations.length === 0) {
      const errBox = document.createElement('div');
      errBox.className = 'gb-ws-empty';
      errBox.textContent = this.t('serverOffline');
      listEl.appendChild(errBox);
    } else if (!this.loadingConversations && this.conversations.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'gb-ws-empty';
      empty.textContent = this.prefs.showArchivedConversations
        ? this.t('emptyArchivedConversations')
        : this.t('emptyConversations');
      listEl.appendChild(empty);
    } else {
      for (const conv of this.conversations) {
        const isCurrent = this.selectedConversationId === conv.id;
        const isMultiSelected = this.multiSelectedConversationIds.has(conv.id);
        const card = document.createElement('div');
        card.className =
          `gb-ws-conv-item${isCurrent ? ' is-selected' : ''}${isMultiSelected ? ' is-multi-selected' : ''}`;
        card.setAttribute('data-gb-conv-id', conv.id);
        card.setAttribute('role', 'button');
        if (isMultiSelected) {
          card.setAttribute('aria-selected', 'true');
        }
        card.tabIndex = 0;
        card.title = conv.title;

        if (conv.isRunning) {
          const dot = document.createElement('span');
          dot.className = 'gb-ws-dot-running';
          dot.title = this.t('runningBadge');
          card.appendChild(dot);
        } else if (conv.pinned) {
          const pin = document.createElement('span');
          pin.className = 'gb-ws-conv-pin';
          pin.textContent = '📌';
          pin.title = this.t('pinnedBadge');
          card.appendChild(pin);
        }

        const title = document.createElement('span');
        title.className = 'gb-ws-conv-title';
        title.textContent = conv.title;
        card.appendChild(title);

        const right = document.createElement('div');
        right.className = 'gb-ws-conv-right';

        const time = document.createElement('span');
        time.className = 'gb-ws-conv-time';
        time.textContent = formatRelativeTime(conv.updateTime, (k) => this.t(k));
        right.appendChild(time);

        const actions = document.createElement('div');
        actions.className = 'gb-ws-conv-actions';
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'gb-ws-mini-act';
        pinBtn.textContent = conv.pinned ? '📌' : '📍';
        pinBtn.title = conv.pinned ? this.t('unpinAction') : this.t('pinAction');
        pinBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          void this.toggleConversationAnnotation(conv, 'pinned');
        });
        const archAct = document.createElement('button');
        archAct.type = 'button';
        archAct.className = 'gb-ws-mini-act';
        archAct.textContent = conv.archived ? '↩' : '🗄';
        archAct.title = conv.archived ? this.t('unarchiveAction') : this.t('archiveAction');
        archAct.addEventListener('click', (e) => {
          e.stopPropagation();
          void this.toggleConversationAnnotation(conv, 'archived');
        });
        const moveAct = document.createElement('button');
        moveAct.type = 'button';
        moveAct.className = 'gb-ws-mini-act';
        moveAct.setAttribute('data-gb-conv-move-btn', 'true');
        moveAct.textContent = '↗';
        moveAct.title = this.t('moveOneAction');
        moveAct.addEventListener('click', (e) => {
          e.stopPropagation();
          const currentProj = this.projects.find((p) => p.id === this.selectedProjectId) || null;
          if (currentProj) {
            void this.openMigrateConversationsModal(currentProj, [conv.id]);
          }
        });
        actions.append(pinBtn, archAct, moveAct);
        right.appendChild(actions);

        card.appendChild(right);
        card.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (this.multiSelectedConversationIds.size > 0 && !this.multiSelectedConversationIds.has(conv.id)) {
            this.multiSelectedConversationIds.clear();
            this.renderConversationsColumn();
          }
          const multiConvs = this.getMultiSelectedConversations();
          if (this.multiSelectedConversationIds.has(conv.id) && multiConvs.length >= 2) {
            this.openBatchConversationMenu(multiConvs, { clientX: e.clientX, clientY: e.clientY });
          } else {
            this.openConversationMenu(conv, { clientX: e.clientX, clientY: e.clientY });
          }
        });
        card.addEventListener('click', (e) => {
          if (e && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            e.stopPropagation();
            this.closeProjectMenu();
            this.toggleConversationMultiSelect(conv.id);
            return;
          }
          this.multiSelectedConversationIds.clear();
          this.navigateToConversation(conv.id, this.selectedProjectId);
        });
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (e.ctrlKey || e.metaKey) {
              this.closeProjectMenu();
              this.toggleConversationMultiSelect(conv.id);
            } else {
              this.multiSelectedConversationIds.clear();
              this.navigateToConversation(conv.id, this.selectedProjectId);
            }
          }
        });
        listEl.appendChild(card);
      }

      if (this.nextPageToken) {
        const sentinel = document.createElement('div');
        sentinel.className = 'gb-ws-sentinel';
        if (this.loadingConversations) {
          sentinel.textContent = this.t('loading');
        } else {
          const moreBtn = document.createElement('button');
          moreBtn.type = 'button';
          moreBtn.className = 'gb-ws-icon-btn';
          moreBtn.textContent = this.t('loadMore');
          moreBtn.addEventListener('click', () =>
            void this.loadProjectConversations(this.selectedProjectId, { append: true })
          );
          sentinel.appendChild(moreBtn);
        }
        listEl.appendChild(sentinel);
        if (typeof IntersectionObserver === 'function') {
          this.sentinelObserver = new IntersectionObserver(
            (entries) => {
              if (entries.some((e) => e.isIntersecting) && !this.loadingConversations && this.nextPageToken) {
                void this.loadProjectConversations(this.selectedProjectId, { append: true });
              }
            },
            { root: listEl, threshold: 0.1 }
          );
          this.sentinelObserver.observe(sentinel);
        }
      } else if (this.conversations.length > 0) {
        const doneEl = document.createElement('div');
        doneEl.className = 'gb-ws-sentinel';
        doneEl.textContent = this.loadingConversations ? this.t('loading') : this.t('allLoaded');
        listEl.appendChild(doneEl);
      }
    }

    col2.appendChild(listEl);
    if (prevScrollTop > 0 && !this.resetConvScrollPending) {
      listEl.scrollTop = prevScrollTop;
    }
    this.resetConvScrollPending = false;
  }

  applyProjectsListUpdate(nextProjects) {
    if (!Array.isArray(nextProjects)) return;
    this.projects = nextProjects;
    this.lastProjectsRefreshAt = Date.now();
    this.renderProjectsList();
  }

  syncProjectMenuOpenClass() {
    if (!this.rootEl || typeof this.rootEl.querySelectorAll !== 'function') return;
    const rows = this.rootEl.querySelectorAll('[data-gb-project-id]');
    for (const row of rows) {
      const pid = row.getAttribute('data-gb-project-id') || '';
      const baseClass = row.className.replace(/\bis-menu-open\b/g, '').replace(/\s+/g, ' ').trim();
      row.className = pid && pid === this.activeMenuProjectId ? `${baseClass} is-menu-open` : baseClass;
    }
  }

  closeProjectMenu() {
    if (this.onOverlayMouseDownBound) {
      document.removeEventListener('mousedown', this.onOverlayMouseDownBound, true);
      this.onOverlayMouseDownBound = null;
    }
    if (this.onOverlayKeyDownBound) {
      document.removeEventListener('keydown', this.onOverlayKeyDownBound, true);
      this.onOverlayKeyDownBound = null;
    }
    const hadOpen = Boolean(this.activeMenuEl || this.activeMenuProjectId);
    if (this.activeMenuEl) {
      try { this.activeMenuEl.remove(); } catch {}
      this.activeMenuEl = null;
    }
    this.activeMenuProjectId = '';
    if (hadOpen) {
      this.syncProjectMenuOpenClass();
    }
  }

  openOverlayMenu(entries, pos = {}, opts = {}) {
    if (typeof document === 'undefined' || !document.body) return;

    // 先测量锚点或鼠标坐标，避免状态变更导致节点脱离 DOM 后坐标归零
    let rawLeft = Number(pos.clientX);
    let rawTop = Number(pos.clientY);
    if (pos.anchorEl && typeof pos.anchorEl.getBoundingClientRect === 'function') {
      const r = pos.anchorEl.getBoundingClientRect();
      if (r && (r.width > 0 || r.height > 0 || r.top > 0 || r.left > 0)) {
        rawLeft = Math.round(r.right + 4);
        rawTop = Math.round(r.top);
      }
    }
    if (!Number.isFinite(rawLeft) || rawLeft <= 0) rawLeft = 120;
    if (!Number.isFinite(rawTop) || rawTop <= 0) rawTop = 120;

    if (typeof opts.onBeforeShow === 'function') {
      opts.onBeforeShow();
    }

    const menu = document.createElement('div');
    menu.className = 'gb-ws-context-menu';
    menu.setAttribute(OVERLAY_ATTR, 'true');
    menu.setAttribute('data-gravitybox-protect', 'true');
    menu.setAttribute('role', 'menu');
    if (opts.menuScope) {
      menu.setAttribute('data-gb-menu-scope', opts.menuScope);
    }

    const maxW = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1280;
    const maxH = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 760;
    const estMenuW = 196;
    const estMenuH = Math.max(120, entries.length * 32 + 16);
    let leftPx = Math.round(rawLeft);
    let topPx = Math.round(rawTop);
    if (leftPx + estMenuW > maxW - 8) {
      leftPx = Math.max(8, leftPx - estMenuW);
    }
    if (topPx + estMenuH > maxH - 8) {
      topPx = Math.max(8, topPx - estMenuH);
    }
    leftPx = Math.max(8, leftPx);
    topPx = Math.max(8, topPx);
    document.documentElement.style.setProperty('--gb-ws-menu-left', `${leftPx}px`);
    document.documentElement.style.setProperty('--gb-ws-menu-top', `${topPx}px`);

    for (const entry of entries) {
      if (entry && entry.divider) {
        const divider = document.createElement('div');
        divider.className = 'gb-ws-menu-divider';
        menu.appendChild(divider);
        continue;
      }
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'gb-ws-menu-item' + (entry.danger ? ' is-danger' : '');
      if (entry.attrName && entry.testId) {
        item.setAttribute(entry.attrName, entry.testId);
      } else if (entry.testId) {
        item.setAttribute('data-gb-menu-action', entry.testId);
      }
      item.disabled = Boolean(entry.disabled);
      item.textContent = entry.label;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closeProjectMenu();
        entry.onClick();
      });
      menu.appendChild(item);
    }

    document.body.appendChild(menu);
    this.activeMenuEl = menu;
    if (typeof menu.getBoundingClientRect === 'function') {
      const mr = menu.getBoundingClientRect();
      if (mr && mr.width > 0 && mr.height > 0) {
        let adjLeft = leftPx;
        let adjTop = topPx;
        if (adjLeft + mr.width > maxW - 8) {
          adjLeft = Math.max(8, Math.round(rawLeft - mr.width));
        }
        if (adjTop + mr.height > maxH - 8) {
          adjTop = Math.max(8, Math.round(rawTop - mr.height));
        }
        if (adjLeft !== leftPx) {
          document.documentElement.style.setProperty('--gb-ws-menu-left', `${adjLeft}px`);
        }
        if (adjTop !== topPx) {
          document.documentElement.style.setProperty('--gb-ws-menu-top', `${adjTop}px`);
        }
      }
    }

    this.onOverlayMouseDownBound = (e) => {
      const target = e.target;
      if (target && typeof target.closest === 'function' && target.closest('.gb-ws-context-menu')) {
        return;
      }
      this.closeProjectMenu();
    };
    document.addEventListener('mousedown', this.onOverlayMouseDownBound, true);

    this.onOverlayKeyDownBound = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.closeProjectMenu();
      }
    };
    document.addEventListener('keydown', this.onOverlayKeyDownBound, true);
  }

  openProjectMenu(proj, pos = {}) {
    if (!proj || proj.isVirtualUnassigned || typeof document === 'undefined' || !document.body) return;
    const prevId = this.activeMenuProjectId;
    this.closeProjectMenu();
    if (prevId === proj.id && pos.anchorEl) return;

    const entries = [
      {
        label: this.t('relocateProject'),
        testId: 'relocate',
        onClick: () => this.openRelocateProjectModal(proj),
      },
      {
        label: this.t('migrateConversations'),
        testId: 'migrate',
        onClick: () => void this.openMigrateConversationsModal(proj),
      },
      {
        label: this.t('renameProject'),
        testId: 'rename',
        onClick: () => this.openRenameProjectModal(proj),
      },
      {
        label: this.t('openProjectFolder'),
        testId: 'open-folder',
        disabled: !proj.primaryFolder || proj.folderExists === false,
        onClick: () => {
          void this.callBridge('OPEN_PROJECT_FOLDER', { folderPath: proj.primaryFolder || '' }).catch((err) => {
            this.showWincToast((err && err.message) || this.t('missingFolderBadge'));
          });
        },
      },
      { divider: true },
      {
        label: this.t('deleteProject'),
        testId: 'delete',
        danger: true,
        onClick: () => this.openDeleteProjectModal(proj),
      },
    ];

    this.openOverlayMenu(entries, pos, {
      menuScope: 'project',
      onBeforeShow: () => {
        this.activeMenuProjectId = proj.id;
        this.syncProjectMenuOpenClass();
      },
    });
  }

  openConversationMenu(conv, pos = {}) {
    if (!conv || !conv.id || typeof document === 'undefined' || !document.body) return;
    this.closeProjectMenu();

    const currentProj = this.projects.find((p) => p.id === this.selectedProjectId) || {
      id: this.selectedProjectId || 'outside-of-project',
      projectIds: [this.selectedProjectId || 'outside-of-project'],
      name: this.selectedProjectId || 'outside-of-project',
      isVirtualUnassigned: !this.selectedProjectId || this.selectedProjectId === 'outside-of-project',
    };

    const entries = [
      {
        label: this.t('renameConversationMenu'),
        attrName: 'data-gb-conv-menu-action',
        testId: 'rename',
        onClick: () => this.openRenameConversationModal(conv),
      },
      {
        label: this.t('migrateConversationMenu'),
        attrName: 'data-gb-conv-menu-action',
        testId: 'migrate',
        onClick: () => void this.openMigrateConversationsModal(currentProj, [conv.id]),
      },
      {
        label: this.t('exportConversationMenu'),
        attrName: 'data-gb-conv-menu-action',
        testId: 'export',
        onClick: () => void this.exportConversation(conv, currentProj),
      },
      {
        label: conv.pinned ? this.t('unpinAction') : this.t('pinAction'),
        attrName: 'data-gb-conv-menu-action',
        testId: 'pin',
        onClick: () => void this.toggleConversationAnnotation(conv, 'pinned'),
      },
      {
        label: conv.archived ? this.t('unarchiveAction') : this.t('archiveAction'),
        attrName: 'data-gb-conv-menu-action',
        testId: 'archive',
        onClick: () => void this.toggleConversationAnnotation(conv, 'archived'),
      },
      { divider: true },
      {
        label: this.t('deleteConversationMenu'),
        attrName: 'data-gb-conv-menu-action',
        testId: 'delete',
        danger: true,
        onClick: () => this.openDeleteConversationModal(conv),
      },
    ];

    this.openOverlayMenu(entries, pos, { menuScope: 'conversation' });
  }

  openBatchConversationMenu(convs, pos = {}) {
    const list = Array.isArray(convs) ? convs.filter((c) => c && c.id) : [];
    if (list.length < 2 || typeof document === 'undefined' || !document.body) return;
    this.closeProjectMenu();

    const allPinned = list.every((c) => Boolean(c.pinned));
    const allArchived = list.every((c) => Boolean(c.archived));

    const entries = [
      {
        label: allPinned ? this.t('unpinAction') : this.t('pinAction'),
        attrName: 'data-gb-conv-menu-action',
        testId: 'pin',
        onClick: () => void this.batchUpdateConversations(list, { pinned: !allPinned }),
      },
      {
        label: allArchived ? this.t('unarchiveAction') : this.t('archiveAction'),
        attrName: 'data-gb-conv-menu-action',
        testId: 'archive',
        onClick: () => void this.batchUpdateConversations(list, { archived: !allArchived }),
      },
      { divider: true },
      {
        label: this.t('deleteConversationMenu'),
        attrName: 'data-gb-conv-menu-action',
        testId: 'delete',
        danger: true,
        onClick: () => this.openBatchDeleteConversationsModal(list),
      },
    ];

    this.openOverlayMenu(entries, pos, { menuScope: 'conversation-batch' });
  }

  openRenameConversationModal(conv) {
    if (!conv || !conv.id) return;
    const shell = this.openModalShell(this.t('renameConversationTitle'), 'rename-conversation');
    if (!shell) return;

    const field = document.createElement('div');
    field.className = 'gb-ws-field';
    const label = document.createElement('label');
    label.className = 'gb-ws-field-label';
    label.textContent = this.t('conversationNameLabel');
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'gb-ws-input';
    input.setAttribute('data-gb-rename-conv-input', 'true');
    input.placeholder = this.t('conversationNamePlaceholder');
    input.value = conv.title || '';
    field.append(label, input);

    const errBox = document.createElement('div');
    errBox.className = 'gb-ws-error-box';
    shell.body.appendChild(field);

    const footerRight = document.createElement('div');
    footerRight.className = 'gb-ws-modal-footer-right';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'gb-ws-secondary-btn';
    cancelBtn.textContent = this.t('cancel');
    cancelBtn.addEventListener('click', () => this.closeActiveModal());

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'gb-ws-confirm-btn';
    submitBtn.setAttribute('data-gb-modal-submit', 'true');
    submitBtn.textContent = this.t('save');

    const doSubmit = async () => {
      const nextTitle = input.value.trim();
      if (!nextTitle) {
        errBox.textContent = this.t('conversationNamePlaceholder');
        if (!errBox.parentElement) shell.body.appendChild(errBox);
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = this.t('submitting');
      try {
        if (errBox.parentElement) errBox.remove();
        const res = await this.callBridge('UPDATE_CONVERSATION', {
          conversationId: conv.id,
          annotations: { title: nextTitle },
        });
        if (res && res.conversation) {
          this.conversations = this.conversations.map((item) =>
            item.id === conv.id ? { ...item, title: nextTitle } : item
          );
          this.renderConversationsColumn();
        }
        this.closeActiveModal();
        await this.loadProjectConversations(this.selectedProjectId, { autoSelect: false });
      } catch (err) {
        errBox.textContent = (err && err.message) || String(err);
        shell.body.appendChild(errBox);
        submitBtn.disabled = false;
        submitBtn.textContent = this.t('save');
      }
    };

    submitBtn.addEventListener('click', () => void doSubmit());
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void doSubmit();
      }
    });

    footerRight.append(cancelBtn, submitBtn);
    shell.footer.appendChild(footerRight);
  }

  openDeleteConversationModal(conv) {
    if (!conv || !conv.id) return;
    this.openDeleteConversationsModal([conv]);
  }

  openBatchDeleteConversationsModal(convs) {
    const list = Array.isArray(convs) ? convs.filter((c) => c && c.id) : [];
    if (list.length === 0) return;
    if (list.length === 1) {
      this.openDeleteConversationModal(list[0]);
      return;
    }
    this.openDeleteConversationsModal(list);
  }

  openDeleteConversationsModal(convs) {
    const list = Array.isArray(convs) ? convs.filter((c) => c && c.id) : [];
    if (list.length === 0) return;
    const isBatch = list.length > 1;
    const modalTitle = isBatch
      ? this.t('batchDeleteConversationsTitle')
      : this.t('deleteConversationTitle');
    const modalKey = isBatch ? 'delete-conversations' : 'delete-conversation';
    const shell = this.openModalShell(modalTitle, modalKey);
    if (!shell) return;

    const infoBox = document.createElement('div');
    infoBox.className = 'gb-ws-info-box';
    infoBox.textContent = isBatch
      ? this.t('batchDeleteConversationsDesc').replace('{count}', String(list.length))
      : this.t('deleteConversationDesc').replace('{title}', list[0].title || list[0].id);

    shell.body.appendChild(infoBox);

    if (isBatch) {
      const previewList = document.createElement('div');
      previewList.className = 'gb-ws-mig-list';
      for (const item of list) {
        const row = document.createElement('div');
        row.className = `gb-ws-mig-row gb-ws-del-row${item.isRunning ? ' is-running' : ''}`;
        const titleEl = document.createElement('span');
        titleEl.className = 'gb-ws-mig-title';
        titleEl.textContent = `${item.title || item.id}${item.isRunning ? this.t('runningWarnSuffix') : ''}`;
        row.appendChild(titleEl);
        previewList.appendChild(row);
      }
      shell.body.appendChild(previewList);
    }

    const warnDesc = document.createElement('p');
    warnDesc.className = 'gb-ws-modal-desc';
    warnDesc.textContent = this.t('deleteConversationWarn');
    shell.body.appendChild(warnDesc);

    const errBox = document.createElement('div');
    errBox.className = 'gb-ws-error-box';

    const footerRight = document.createElement('div');
    footerRight.className = 'gb-ws-modal-footer-right';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'gb-ws-secondary-btn';
    cancelBtn.textContent = this.t('cancel');
    cancelBtn.addEventListener('click', () => this.closeActiveModal());

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'gb-ws-confirm-btn is-danger';
    submitBtn.setAttribute('data-gb-modal-submit', 'true');
    submitBtn.textContent = this.t('deleteConversationSubmit');

    const hasRunning = list.some((c) => Boolean(c.isRunning));
    if (hasRunning) {
      submitBtn.disabled = true;
      errBox.textContent = isBatch
        ? this.t('batchDeleteRunningErr')
        : this.t('deleteConversationRunningErr');
      shell.body.appendChild(errBox);
    }

    submitBtn.addEventListener('click', async () => {
      submitBtn.disabled = true;
      submitBtn.textContent = this.t('submitting');
      try {
        if (errBox.parentElement) errBox.remove();
        const targetIds = list.map((c) => c.id);
        const res = isBatch
          ? await this.callBridge('DELETE_CONVERSATIONS', { conversationIds: targetIds })
          : await this.callBridge('DELETE_CONVERSATION', { conversationId: targetIds[0] });
        const deletedIds = res && Array.isArray(res.deletedIds) ? res.deletedIds : targetIds;
        const deletedSet = new Set(deletedIds);
        this.conversations = this.conversations.filter((item) => !deletedSet.has(item.id));
        this.multiSelectedConversationIds.clear();
        if (res && Array.isArray(res.projects)) {
          this.applyProjectsListUpdate(res.projects);
        }
        const deletedCurrent = deletedSet.has(this.selectedConversationId);
        this.closeActiveModal();
        if (deletedCurrent) {
          const nextConv = this.conversations[0] || null;
          if (nextConv && nextConv.id) {
            this.navigateToConversation(nextConv.id, this.selectedProjectId);
          } else {
            this.selectedConversationId = '';
            this.navigateToProjectHome(this.selectedProjectId);
            this.renderConversationsColumn();
          }
        } else {
          this.renderConversationsColumn();
        }
        await this.loadProjectConversations(this.selectedProjectId, { autoSelect: false });
      } catch (err) {
        errBox.textContent = (err && err.message) || String(err);
        shell.body.appendChild(errBox);
        submitBtn.disabled = false;
        submitBtn.textContent = this.t('deleteConversationSubmit');
      }
    });

    footerRight.append(cancelBtn, submitBtn);
    shell.footer.appendChild(footerRight);
  }

  closeActiveModal() {
    if (this.onModalEscapeBound) {
      document.removeEventListener('keydown', this.onModalEscapeBound, true);
      this.onModalEscapeBound = null;
    }
    if (this.activeModalEl) {
      try { this.activeModalEl.remove(); } catch {}
      this.activeModalEl = null;
    }
  }

  openModalShell(titleText, testKey) {
    this.closeProjectMenu();
    this.closeActiveModal();
    if (typeof document === 'undefined' || !document.body) return null;

    const backdrop = document.createElement('div');
    backdrop.className = 'gb-ws-modal-backdrop';
    backdrop.setAttribute(OVERLAY_ATTR, 'true');
    backdrop.setAttribute('data-gravitybox-protect', 'true');
    if (testKey) backdrop.setAttribute('data-gb-modal', testKey);

    const modal = document.createElement('div');
    modal.className = 'gb-ws-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');

    const header = document.createElement('div');
    header.className = 'gb-ws-modal-header';
    const title = document.createElement('h3');
    title.className = 'gb-ws-modal-title';
    title.textContent = titleText;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'gb-ws-modal-close';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.closeActiveModal());
    header.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'gb-ws-modal-body';

    const footer = document.createElement('div');
    footer.className = 'gb-ws-modal-footer';

    modal.append(header, body, footer);
    backdrop.appendChild(modal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.closeActiveModal();
    });
    this.onModalEscapeBound = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.closeActiveModal();
      }
    };
    document.addEventListener('keydown', this.onModalEscapeBound, true);

    document.body.appendChild(backdrop);
    this.activeModalEl = backdrop;
    return { backdrop, modal, body, footer };
  }

  dismissReloadHint() {
    if (this.activeReloadToastEl) {
      try { this.activeReloadToastEl.remove(); } catch {}
      this.activeReloadToastEl = null;
    }
  }

  showReloadHintBanner() {
    if (typeof document === 'undefined' || !document.body) return;
    this.dismissReloadHint();
    const banner = document.createElement('div');
    banner.className = 'gb-ws-reload-toast';
    banner.setAttribute(OVERLAY_ATTR, 'true');
    banner.setAttribute('data-gravitybox-protect', 'true');
    banner.setAttribute('data-gb-reload-hint', 'true');

    const text = document.createElement('span');
    text.textContent = this.t('reloadHintText');

    const acts = document.createElement('div');
    acts.className = 'gb-ws-reload-toast-actions';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'gb-ws-secondary-btn';
    closeBtn.textContent = this.t('dismissHint');
    closeBtn.addEventListener('click', () => this.dismissReloadHint());
    acts.appendChild(closeBtn);

    banner.append(text, acts);
    document.body.appendChild(banner);
    this.activeReloadToastEl = banner;
  }

  dismissExportToast() {
    if (this.exportToastTimer) {
      clearTimeout(this.exportToastTimer);
      this.exportToastTimer = null;
    }
    if (this.activeExportToastEl) {
      try { this.activeExportToastEl.remove(); } catch {}
      this.activeExportToastEl = null;
    }
  }

  showExportResultBanner(options) {
    if (typeof document === 'undefined' || !document.body) return;
    this.dismissExportToast();

    const isError = Boolean(options && options.isError);
    const banner = document.createElement('div');
    banner.className = isError ? 'gb-ws-export-toast is-error' : 'gb-ws-export-toast';
    banner.setAttribute(OVERLAY_ATTR, 'true');
    banner.setAttribute('data-gravitybox-protect', 'true');
    banner.setAttribute('data-gb-export-toast', isError ? 'error' : 'success');
    banner.setAttribute('role', 'status');

    const text = document.createElement('div');
    text.className = 'gb-ws-export-toast-text';
    text.textContent = (options && options.message) || '';

    const acts = document.createElement('div');
    acts.className = 'gb-ws-export-toast-actions';

    if (!isError && options && options.folderPath) {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'gb-ws-secondary-btn';
      openBtn.setAttribute('data-gb-export-open-folder', 'true');
      openBtn.textContent = this.t('openExportFolder');
      openBtn.addEventListener('click', () => {
        void this.callBridge('OPEN_PROJECT_FOLDER', {
          folderPath: options.folderPath,
          filePath: options.filePath || '',
        }).catch((err) => {
          const msg = (err && err.message) || String(err);
          this.showWincToast(msg);
        });
      });
      acts.appendChild(openBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'gb-ws-secondary-btn';
    closeBtn.setAttribute('data-gb-export-close', 'true');
    closeBtn.textContent = this.t('dismissHint');
    closeBtn.addEventListener('click', () => this.dismissExportToast());
    acts.appendChild(closeBtn);

    banner.append(text, acts);
    document.body.appendChild(banner);
    this.activeExportToastEl = banner;

    this.exportToastTimer = setTimeout(() => {
      this.exportToastTimer = null;
      this.dismissExportToast();
    }, isError ? 8000 : 12000);
  }

  async exportConversation(conv, proj) {
    if (!conv || !conv.id || this.exportingConversation) return;
    this.exportingConversation = true;
    try {
      const res = await this.callBridge(
        'EXPORT_CONVERSATION',
        {
          conversationId: conv.id,
          title: conv.title || '',
          projectId: conv.projectId || (proj && proj.id) || '',
        },
        125000
      );
      if (!res || res.canceled) {
        return;
      }
      const msg = this.t('exportConversationSuccess')
        .replace('{count}', String(res.turnCount !== undefined && res.turnCount !== null ? res.turnCount : 0))
        .replace('{path}', String(res.filePath || res.fileName || ''));
      this.showExportResultBanner({
        isError: false,
        message: msg,
        folderPath: res.folderPath || '',
        filePath: res.filePath || '',
      });
    } catch (err) {
      const errMsg = (err && err.message) || String(err);
      this.showExportResultBanner({
        isError: true,
        message: `${this.t('exportConversationFailed')}: ${errMsg}`,
      });
    } finally {
      this.exportingConversation = false;
    }
  }

  extractBaseNameFromPath(rawPath) {
    const cleaned = String(rawPath || '').trim().replace(/^["']|["']$/g, '').replace(/[\\/]+$/, '');
    if (!cleaned) return '';
    const parts = cleaned.split(/[\\/]/).filter(Boolean);
    return parts.length > 0 ? parts[parts.length - 1] : '';
  }

  openCreateProjectModal(anchorBtn) {
    const shell = this.openModalShell(this.t('createProjectTitle'), 'create-project');
    if (!shell) return;

    const pathField = document.createElement('div');
    pathField.className = 'gb-ws-field';
    const pathLabel = document.createElement('label');
    pathLabel.className = 'gb-ws-field-label';
    pathLabel.textContent = this.t('folderPathLabel');
    const pathRow = document.createElement('div');
    pathRow.className = 'gb-ws-path-row';
    const pathInput = document.createElement('input');
    pathInput.type = 'text';
    pathInput.className = 'gb-ws-input';
    pathInput.setAttribute('data-gb-create-folder-input', 'true');
    pathInput.placeholder = this.t('folderPathPlaceholder');

    const nameField = document.createElement('div');
    nameField.className = 'gb-ws-field';
    const nameLabel = document.createElement('label');
    nameLabel.className = 'gb-ws-field-label';
    nameLabel.textContent = this.t('projectNameLabel');
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'gb-ws-input';
    nameInput.setAttribute('data-gb-create-name-input', 'true');
    nameInput.placeholder = this.t('projectNamePlaceholder');

    let nameManuallyEdited = false;
    nameInput.addEventListener('input', () => {
      nameManuallyEdited = Boolean(nameInput.value.trim());
    });
    pathInput.addEventListener('input', () => {
      if (!nameManuallyEdited) {
        nameInput.value = this.extractBaseNameFromPath(pathInput.value);
      }
    });

    const browseBtn = document.createElement('button');
    browseBtn.type = 'button';
    browseBtn.className = 'gb-ws-secondary-btn';
    browseBtn.textContent = this.t('browseFolder');
    browseBtn.addEventListener('click', async () => {
      browseBtn.disabled = true;
      browseBtn.textContent = this.t('browsing');
      try {
        const res = await this.callBridge('PICK_FOLDER', {}, 125000);
        const picked = res && typeof res.folderPath === 'string' ? res.folderPath.trim() : '';
        if (picked) {
          pathInput.value = picked;
          if (!nameManuallyEdited) {
            nameInput.value = this.extractBaseNameFromPath(picked);
          }
        }
      } catch (err) {
        errBox.textContent = (err && err.message) || String(err);
        shell.body.appendChild(errBox);
      } finally {
        browseBtn.disabled = false;
        browseBtn.textContent = this.t('browseFolder');
      }
    });

    pathRow.append(pathInput, browseBtn);
    pathField.append(pathLabel, pathRow);
    nameField.append(nameLabel, nameInput);

    const errBox = document.createElement('div');
    errBox.className = 'gb-ws-error-box';

    shell.body.append(pathField, nameField);

    const nativeBtn = document.createElement('button');
    nativeBtn.type = 'button';
    nativeBtn.className = 'gb-ws-link-btn';
    nativeBtn.setAttribute('data-gb-native-add-project-btn', 'true');
    nativeBtn.textContent = this.t('nativeNewProject');
    nativeBtn.addEventListener('click', () => {
      this.closeActiveModal();
      this.proxyNativeClick('[data-testid="sidebar-add-project-button"]', '', anchorBtn);
      setTimeout(() => void this.refreshProjects(), 2000);
    });

    const footerRight = document.createElement('div');
    footerRight.className = 'gb-ws-modal-footer-right';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'gb-ws-secondary-btn';
    cancelBtn.textContent = this.t('cancel');
    cancelBtn.addEventListener('click', () => this.closeActiveModal());

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'gb-ws-confirm-btn';
    submitBtn.setAttribute('data-gb-modal-submit', 'true');
    submitBtn.textContent = this.t('createAction');
    submitBtn.addEventListener('click', async () => {
      submitBtn.disabled = true;
      submitBtn.textContent = this.t('submitting');
      try {
        if (errBox.parentElement) errBox.remove();
        const res = await this.callBridge('CREATE_PROJECT', {
          folderPath: pathInput.value.trim(),
          name: nameInput.value.trim(),
        });
        if (res && Array.isArray(res.projects)) {
          this.applyProjectsListUpdate(res.projects);
        }
        this.closeActiveModal();
        if (res && res.project && res.project.id) {
          await this.selectProject(res.project.id, { force: true });
        }
      } catch (err) {
        errBox.textContent = (err && err.message) || String(err);
        shell.body.appendChild(errBox);
        submitBtn.disabled = false;
        submitBtn.textContent = this.t('createAction');
      }
    });

    footerRight.append(cancelBtn, submitBtn);
    shell.footer.append(nativeBtn, footerRight);
  }

  openRelocateProjectModal(proj) {
    const shell = this.openModalShell(this.t('relocateProjectTitle'), 'relocate-project');
    if (!shell) return;

    const desc = document.createElement('p');
    desc.className = 'gb-ws-modal-desc';
    desc.textContent = `${proj.name} (${proj.primaryFolder || proj.id})`;

    const pathField = document.createElement('div');
    pathField.className = 'gb-ws-field';
    const pathLabel = document.createElement('label');
    pathLabel.className = 'gb-ws-field-label';
    pathLabel.textContent = this.t('folderPathLabel');
    const pathRow = document.createElement('div');
    pathRow.className = 'gb-ws-path-row';
    const pathInput = document.createElement('input');
    pathInput.type = 'text';
    pathInput.className = 'gb-ws-input';
    pathInput.setAttribute('data-gb-relocate-folder-input', 'true');
    pathInput.value = proj.primaryFolder || '';
    pathInput.placeholder = this.t('folderPathPlaceholder');

    const errBox = document.createElement('div');
    errBox.className = 'gb-ws-error-box';

    const browseBtn = document.createElement('button');
    browseBtn.type = 'button';
    browseBtn.className = 'gb-ws-secondary-btn';
    browseBtn.textContent = this.t('browseFolder');
    browseBtn.addEventListener('click', async () => {
      browseBtn.disabled = true;
      browseBtn.textContent = this.t('browsing');
      try {
        const res = await this.callBridge('PICK_FOLDER', {}, 125000);
        const picked = res && typeof res.folderPath === 'string' ? res.folderPath.trim() : '';
        if (picked) pathInput.value = picked;
      } catch (err) {
        errBox.textContent = (err && err.message) || String(err);
        shell.body.appendChild(errBox);
      } finally {
        browseBtn.disabled = false;
        browseBtn.textContent = this.t('browseFolder');
      }
    });

    pathRow.append(pathInput, browseBtn);
    pathField.append(pathLabel, pathRow);
    shell.body.append(desc, pathField);

    const footerRight = document.createElement('div');
    footerRight.className = 'gb-ws-modal-footer-right';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'gb-ws-secondary-btn';
    cancelBtn.textContent = this.t('cancel');
    cancelBtn.addEventListener('click', () => this.closeActiveModal());

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'gb-ws-confirm-btn';
    submitBtn.setAttribute('data-gb-modal-submit', 'true');
    submitBtn.textContent = this.t('save');
    submitBtn.addEventListener('click', async () => {
      submitBtn.disabled = true;
      submitBtn.textContent = this.t('submitting');
      try {
        if (errBox.parentElement) errBox.remove();
        const res = await this.callBridge('UPDATE_PROJECT', {
          projectId: proj.id,
          projectIds: proj.projectIds,
          folderPath: pathInput.value.trim(),
        });
        if (res && Array.isArray(res.projects)) {
          this.applyProjectsListUpdate(res.projects);
        }
        this.closeActiveModal();
        if (res && res.needsReloadHint) {
          this.showReloadHintBanner();
        }
      } catch (err) {
        errBox.textContent = (err && err.message) || String(err);
        shell.body.appendChild(errBox);
        submitBtn.disabled = false;
        submitBtn.textContent = this.t('save');
      }
    });

    footerRight.append(cancelBtn, submitBtn);
    shell.footer.appendChild(footerRight);
  }

  openRenameProjectModal(proj) {
    const shell = this.openModalShell(this.t('renameProjectTitle'), 'rename-project');
    if (!shell) return;

    const nameField = document.createElement('div');
    nameField.className = 'gb-ws-field';
    const nameLabel = document.createElement('label');
    nameLabel.className = 'gb-ws-field-label';
    nameLabel.textContent = this.t('projectNameLabel');
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'gb-ws-input';
    nameInput.setAttribute('data-gb-rename-input', 'true');
    nameInput.value = proj.name || '';
    nameField.append(nameLabel, nameInput);

    const errBox = document.createElement('div');
    errBox.className = 'gb-ws-error-box';
    shell.body.appendChild(nameField);

    const footerRight = document.createElement('div');
    footerRight.className = 'gb-ws-modal-footer-right';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'gb-ws-secondary-btn';
    cancelBtn.textContent = this.t('cancel');
    cancelBtn.addEventListener('click', () => this.closeActiveModal());

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'gb-ws-confirm-btn';
    submitBtn.setAttribute('data-gb-modal-submit', 'true');
    submitBtn.textContent = this.t('save');
    submitBtn.addEventListener('click', async () => {
      submitBtn.disabled = true;
      submitBtn.textContent = this.t('submitting');
      try {
        if (errBox.parentElement) errBox.remove();
        const res = await this.callBridge('UPDATE_PROJECT', {
          projectId: proj.id,
          projectIds: proj.projectIds,
          name: nameInput.value.trim(),
        });
        if (res && Array.isArray(res.projects)) {
          this.applyProjectsListUpdate(res.projects);
        }
        this.closeActiveModal();
      } catch (err) {
        errBox.textContent = (err && err.message) || String(err);
        shell.body.appendChild(errBox);
        submitBtn.disabled = false;
        submitBtn.textContent = this.t('save');
      }
    });

    footerRight.append(cancelBtn, submitBtn);
    shell.footer.appendChild(footerRight);
  }

  buildTargetProjectSelect(excludeProjectId, includeUnassigned = true) {
    const select = document.createElement('select');
    select.className = 'gb-ws-modal-select';
    select.setAttribute('data-gb-target-project-select', 'true');
    const candidates = sortRealProjects(
      this.projects.filter((p) => !p.isVirtualUnassigned && p.id !== excludeProjectId),
      this.prefs.projectSortOrder
    );
    for (const p of candidates) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.disambiguateLabel ? `${p.name} (${p.disambiguateLabel})` : p.name;
      select.appendChild(opt);
    }
    if (includeUnassigned && excludeProjectId !== 'outside-of-project') {
      const npOpt = document.createElement('option');
      npOpt.value = 'outside-of-project';
      npOpt.textContent = this.t('unassignedProject');
      select.appendChild(npOpt);
    }
    if (select.children.length === 0) {
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = this.t('noOtherProjects');
      select.appendChild(emptyOpt);
      select.disabled = true;
    }
    return select;
  }

  openDeleteProjectModal(proj) {
    const shell = this.openModalShell(this.t('deleteProjectTitle'), 'delete-project');
    if (!shell) return;

    const infoBox = document.createElement('div');
    infoBox.className = 'gb-ws-info-box';
    const countPart = `${proj.conversationCount || 0} ${this.t('deleteConvCountSuffix')}`;
    infoBox.textContent = `${this.t('deleteTargetHeading')}${proj.name}${proj.primaryFolder ? ` · ${proj.primaryFolder}` : ''}（${countPart}）`;

    const desc = document.createElement('p');
    desc.className = 'gb-ws-modal-desc';
    desc.textContent = this.t('deleteProjectDesc');

    let selectedMode = 'move_to_unassigned';
    const radioGroup = document.createElement('div');
    radioGroup.className = 'gb-ws-radio-group';

    const targetSelect = this.buildTargetProjectSelect(proj.id, false);
    const targetWrap = document.createElement('div');
    targetWrap.className = 'gb-ws-sub-field is-hidden';
    targetWrap.setAttribute('data-gb-delete-target-wrap', 'true');
    const targetLabel = document.createElement('label');
    targetLabel.className = 'gb-ws-field-label';
    targetLabel.textContent = this.t('targetProjectLabel');
    targetWrap.append(targetLabel, targetSelect);
    targetWrap.addEventListener('click', (e) => e.stopPropagation());

    const modes = [
      {
        value: 'move_to_unassigned',
        title: this.t('deleteModeUnassigned'),
        sub: this.t('deleteModeUnassignedSub'),
      },
      {
        value: 'move_to_project',
        title: this.t('deleteModeMove'),
        sub: this.t('deleteModeMoveSub'),
      },
      {
        value: 'delete_conversations',
        title: this.t('deleteModePurge'),
        sub: this.t('deleteModePurgeSub'),
      },
    ];

    const cardEls = [];
    const syncCards = () => {
      for (const item of cardEls) {
        const active = item.value === selectedMode;
        item.card.className = 'gb-ws-radio-card' + (active ? ' is-active' : '');
        item.input.checked = active;
      }
      const isMoveMode = selectedMode === 'move_to_project';
      targetWrap.className = isMoveMode ? 'gb-ws-sub-field' : 'gb-ws-sub-field is-hidden';
      targetSelect.disabled = !isMoveMode || !targetSelect.value;
    };

    for (const m of modes) {
      const card = document.createElement('label');
      card.className = 'gb-ws-radio-card';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'gb-delete-mode';
      radio.value = m.value;
      radio.checked = m.value === selectedMode;
      radio.addEventListener('change', () => {
        if (radio.checked) {
          selectedMode = m.value;
          syncCards();
        }
      });
      const textWrap = document.createElement('div');
      textWrap.className = 'gb-ws-radio-text';
      const titleEl = document.createElement('span');
      titleEl.className = 'gb-ws-radio-title';
      titleEl.textContent = m.title;
      const subEl = document.createElement('span');
      subEl.className = 'gb-ws-radio-sub';
      subEl.textContent = m.sub;
      textWrap.append(titleEl, subEl);
      if (m.value === 'move_to_project') {
        textWrap.appendChild(targetWrap);
      }
      card.append(radio, textWrap);
      radioGroup.appendChild(card);
      cardEls.push({ value: m.value, card, input: radio });
    }
    syncCards();

    const errBox = document.createElement('div');
    errBox.className = 'gb-ws-error-box';

    shell.body.append(infoBox, desc, radioGroup);

    const footerRight = document.createElement('div');
    footerRight.className = 'gb-ws-modal-footer-right';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'gb-ws-secondary-btn';
    cancelBtn.textContent = this.t('cancel');
    cancelBtn.addEventListener('click', () => this.closeActiveModal());

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'gb-ws-confirm-btn is-danger';
    submitBtn.setAttribute('data-gb-modal-submit', 'true');
    submitBtn.textContent = this.t('deleteProject');
    submitBtn.addEventListener('click', async () => {
      submitBtn.disabled = true;
      submitBtn.textContent = this.t('submitting');
      try {
        if (errBox.parentElement) errBox.remove();
        const res = await this.callBridge('DELETE_PROJECT', {
          projectId: proj.id,
          projectIds: proj.projectIds,
          mode: selectedMode,
          targetProjectId: selectedMode === 'move_to_project' ? targetSelect.value : '',
        });
        if (res && Array.isArray(res.projects)) {
          this.applyProjectsListUpdate(res.projects);
        }
        const deletedCurrent =
          this.selectedProjectId === proj.id ||
          (Array.isArray(proj.projectIds) && proj.projectIds.includes(this.selectedProjectId));
        this.closeActiveModal();
        if (res && res.needsReloadHint) {
          this.showReloadHintBanner();
        }
        if (deletedCurrent) {
          const fallbackProj =
            this.projects.find((p) => !p.isVirtualUnassigned) ||
            this.projects[0] ||
            { id: 'outside-of-project' };
          this.selectedProjectId = '';
          await this.selectProject(fallbackProj.id);
        } else {
          await this.loadProjectConversations(this.selectedProjectId, { autoSelect: false });
        }
      } catch (err) {
        errBox.textContent = (err && err.message) || String(err);
        shell.body.appendChild(errBox);
        submitBtn.disabled = false;
        submitBtn.textContent = this.t('deleteProject');
      }
    });

    footerRight.append(cancelBtn, submitBtn);
    shell.footer.appendChild(footerRight);
  }

  async openMigrateConversationsModal(sourceProj, presetConversationIds = null) {
    if (!sourceProj) return;
    const shell = this.openModalShell(this.t('migrateTitle'), 'migrate-conversations');
    if (!shell) return;

    const sourceLabel = document.createElement('p');
    sourceLabel.className = 'gb-ws-modal-desc';
    const sourceDisplay = sourceProj.isVirtualUnassigned ? this.t('unassignedProject') : sourceProj.name;
    sourceLabel.textContent = `${this.t('migrateSourceLabel')}${sourceDisplay}`;

    const targetField = document.createElement('div');
    targetField.className = 'gb-ws-field';
    const targetLabel = document.createElement('label');
    targetLabel.className = 'gb-ws-field-label';
    targetLabel.textContent = this.t('targetProjectLabel');
    const targetSelect = this.buildTargetProjectSelect(sourceProj.id, true);
    targetField.append(targetLabel, targetSelect);

    const toolbar = document.createElement('div');
    toolbar.className = 'gb-ws-mig-toolbar';
    const toggleAllBtn = document.createElement('button');
    toggleAllBtn.type = 'button';
    toggleAllBtn.className = 'gb-ws-link-btn';
    toggleAllBtn.textContent = this.t('migrateSelectAll');
    const countLabel = document.createElement('span');
    toolbar.append(toggleAllBtn, countLabel);

    const listBox = document.createElement('div');
    listBox.className = 'gb-ws-mig-list';
    listBox.textContent = this.t('loading');

    const errBox = document.createElement('div');
    errBox.className = 'gb-ws-error-box';

    shell.body.append(sourceLabel, targetField, toolbar, listBox);

    const footerRight = document.createElement('div');
    footerRight.className = 'gb-ws-modal-footer-right';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'gb-ws-secondary-btn';
    cancelBtn.textContent = this.t('cancel');
    cancelBtn.addEventListener('click', () => this.closeActiveModal());

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'gb-ws-confirm-btn';
    submitBtn.setAttribute('data-gb-modal-submit', 'true');
    submitBtn.textContent = this.t('migrateBtn');
    submitBtn.disabled = true;

    footerRight.append(cancelBtn, submitBtn);
    shell.footer.appendChild(footerRight);

    const selectedSet = new Set(Array.isArray(presetConversationIds) ? presetConversationIds : []);
    let items = [];

    const syncSelectedCount = () => {
      countLabel.textContent = this.t('migrateSelectedCount').replace('{n}', String(selectedSet.size));
      submitBtn.disabled = selectedSet.size === 0 || !targetSelect.value;
    };

    try {
      const res = await this.callBridge('LIST_MIGRATABLE_CONVERSATIONS', {
        projectId: sourceProj.id,
        projectIds: sourceProj.projectIds,
      });
      items = res && Array.isArray(res.conversations) ? res.conversations : [];
      if (!Array.isArray(presetConversationIds)) {
        for (const item of items) {
          if (!item.archived) selectedSet.add(item.id);
        }
      }
      listBox.replaceChildren();
      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'gb-ws-empty';
        empty.textContent = this.t('migrateEmpty');
        listBox.appendChild(empty);
      } else {
        const checkboxes = [];
        for (const conv of items) {
          const row = document.createElement('label');
          row.className = 'gb-ws-mig-row';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.value = conv.id;
          cb.checked = selectedSet.has(conv.id);
          cb.addEventListener('change', () => {
            if (cb.checked) selectedSet.add(conv.id);
            else selectedSet.delete(conv.id);
            syncSelectedCount();
          });
          const titleEl = document.createElement('span');
          titleEl.className = 'gb-ws-mig-title';
          const suffix =
            (conv.isRunning ? this.t('runningWarnSuffix') : '') +
            (conv.archived ? this.t('archivedSuffix') : '');
          titleEl.textContent = `${conv.title || conv.id}${suffix}`;
          const metaEl = document.createElement('span');
          metaEl.className = 'gb-ws-mig-meta';
          metaEl.textContent = formatRelativeTime(conv.updateTime, (k) => this.t(k));
          row.append(cb, titleEl, metaEl);
          listBox.appendChild(row);
          checkboxes.push({ id: conv.id, cb });
        }
        toggleAllBtn.addEventListener('click', () => {
          const allSelected = selectedSet.size === items.length;
          selectedSet.clear();
          for (const entry of checkboxes) {
            entry.cb.checked = !allSelected;
            if (!allSelected) selectedSet.add(entry.id);
          }
          syncSelectedCount();
        });
      }
      syncSelectedCount();
    } catch (err) {
      listBox.textContent = (err && err.message) || String(err);
    }

    targetSelect.addEventListener('change', () => syncSelectedCount());

    submitBtn.addEventListener('click', async () => {
      submitBtn.disabled = true;
      submitBtn.textContent = this.t('submitting');
      try {
        if (errBox.parentElement) errBox.remove();
        const res = await this.callBridge('MOVE_CONVERSATIONS', {
          conversationIds: Array.from(selectedSet),
          targetProjectId: targetSelect.value,
        });
        if (res && Array.isArray(res.projects)) {
          this.applyProjectsListUpdate(res.projects);
        }
        this.closeActiveModal();
        if (res && res.needsReloadHint) {
          this.showReloadHintBanner();
        }
        await this.loadProjectConversations(this.selectedProjectId, { autoSelect: false });
      } catch (err) {
        errBox.textContent = (err && err.message) || String(err);
        shell.body.appendChild(errBox);
        submitBtn.disabled = false;
        submitBtn.textContent = this.t('migrateBtn');
      }
    });
  }
}

(function bootstrapWorkspaceInstance() {
  const boot = globalThis.__GRAVITYBOX_WORKSPACE_BOOT__ || {};
  const prev = globalThis.__GRAVITYBOX_WORKSPACE_V1__;
  if (prev && prev.active && prev.runtimeId === boot.runtimeId) {
    if (boot.prefs) prev.setPrefs?.(boot.prefs);
    if (boot.locale) prev.setLocale?.(boot.locale);
    prev.sync?.();
    return;
  }
  if (prev && typeof prev.dispose === 'function') {
    prev.dispose();
  }
  const manager = new AntigravityWorkspaceManager(boot);
  globalThis.__GRAVITYBOX_WORKSPACE_V1__ = manager;
  manager.start();
})();
