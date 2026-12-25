import { execFile, spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { promisify } from 'node:util';
import type { CDP } from './cdp.js';
import { isValidExecutionContextId } from './cdp.js';
import { isWindows } from './platform/index.js';
import type { WorkspaceLayoutPreferences } from './workspace-prefs.js';
import { assertValidWincPrefsPatch, extractWorkspacePrefsPatch } from './workspace-prefs.js';
import { launchWincProject } from './winc-launcher.js';
import type { DeleteProjectMode, WorkspaceService } from './workspace-service.js';

const execFileAsync = promisify(execFile);

async function defaultPickFolder(): Promise<string> {
  if (isWindows()) {
    const psScript = [
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;',
      'Add-Type -AssemblyName System.Windows.Forms;',
      '$owner = New-Object System.Windows.Forms.Form;',
      '$owner.TopMost = $true;',
      '$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen;',
      '$dlg = New-Object System.Windows.Forms.FolderBrowserDialog;',
      '$dlg.Description = "选择项目目录";',
      '$dlg.UseDescriptionForTitle = $true;',
      '$dlg.ShowNewFolderButton = $true;',
      'if ($dlg.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {',
      '  [Console]::Out.Write($dlg.SelectedPath);',
      '}',
      '$owner.Dispose();',
    ].join(' ');
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-STA', '-Command', psScript],
      { encoding: 'utf8', timeout: 120000, windowsHide: true }
    );
    return typeof stdout === 'string' ? stdout.trim() : '';
  }
  if (process.platform === 'darwin') {
    try {
      const { stdout } = await execFileAsync(
        'osascript',
        ['-e', 'POSIX path of (choose folder with prompt "Select Project Folder")'],
        { encoding: 'utf8', timeout: 120000 }
      );
      return typeof stdout === 'string' ? stdout.trim().replace(/\/+$/, '') : '';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('-128') || msg.toLowerCase().includes('cancel')) return '';
      throw err;
    }
  }
  throw new Error('当前平台暂不支持系统目录选择框，请直接输入完整路径');
}

async function defaultPickSaveFile(options: { defaultFileName: string; locale?: string }): Promise<string> {
  const defaultFileName = typeof options.defaultFileName === 'string' && options.defaultFileName.trim()
    ? options.defaultFileName.trim()
    : 'conversation.md';
  const isEn = options.locale === 'en';

  if (isWindows()) {
    const fileNameB64 = Buffer.from(defaultFileName, 'utf8').toString('base64');
    const titleB64 = Buffer.from(isEn ? 'Export Conversation as Markdown' : '导出会话为 Markdown', 'utf8').toString('base64');
    const filterB64 = Buffer.from(
      isEn ? 'Markdown files (*.md)|*.md|All files (*.*)|*.*' : 'Markdown 文件 (*.md)|*.md|所有文件 (*.*)|*.*',
      'utf8'
    ).toString('base64');
    const uiLangName = isEn ? 'en-US' : 'zh-CN';
    const uiLangId = isEn ? '0x0409' : '0x0804';
    const csCode = [
      'using System;',
      'using System.Globalization;',
      'using System.Runtime.InteropServices;',
      'using System.Threading;',
      'using System.Windows.Forms;',
      'public static class GbSaveFileDlg {',
      '  [DllImport("kernel32.dll")] public static extern ushort SetThreadUILanguage(ushort langId);',
      '  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern bool SetThreadPreferredUILanguages(uint dwFlags, char[] pwszLanguagesBuffer, out uint pulNumLanguages);',
      '  public static string Pick(string title, string filter, string fileName, string uiLangName, ushort uiLangId) {',
      '    string selected = "";',
      '    Exception threadErr = null;',
      '    var thread = new Thread(() => {',
      '      try {',
      '        Thread.CurrentThread.CurrentUICulture = CultureInfo.GetCultureInfo(uiLangName);',
      '        uint cnt = 0;',
      '        SetThreadPreferredUILanguages(8, (uiLangName + "\\0\\0").ToCharArray(), out cnt);',
      '        SetThreadUILanguage(uiLangId);',
      '        using (var owner = new Form()) {',
      '          owner.TopMost = true;',
      '          owner.ShowInTaskbar = false;',
      '          owner.StartPosition = FormStartPosition.CenterScreen;',
      '          using (var dlg = new SaveFileDialog()) {',
      '            dlg.Title = title;',
      '            dlg.Filter = filter;',
      '            dlg.DefaultExt = "md";',
      '            dlg.AddExtension = true;',
      '            dlg.OverwritePrompt = true;',
      '            dlg.FileName = fileName;',
      '            if (dlg.ShowDialog(owner) == DialogResult.OK) {',
      '              selected = dlg.FileName ?? "";',
      '            }',
      '          }',
      '        }',
      '      } catch (Exception ex) {',
      '        threadErr = ex;',
      '      }',
      '    });',
      '    thread.SetApartmentState(ApartmentState.STA);',
      '    thread.Start();',
      '    thread.Join();',
      '    if (threadErr != null) throw threadErr;',
      '    return selected;',
      '  }',
      '}',
    ].join('\n');
    const psScript = [
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;',
      'Add-Type -AssemblyName System.Windows.Forms;',
      `Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition '${csCode.replace(/'/g, "''")}';`,
      `$title = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${titleB64}'));`,
      `$filter = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${filterB64}'));`,
      `$fileName = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${fileNameB64}'));`,
      `$picked = [GbSaveFileDlg]::Pick($title, $filter, $fileName, '${uiLangName}', [uint16]${uiLangId});`,
      'if ($picked) { [Console]::Out.Write([System.Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($picked))); }',
    ].join(' ');
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { encoding: 'utf8', timeout: 120000, windowsHide: true }
    );
    const trimmed = typeof stdout === 'string' ? stdout.trim() : '';
    if (!trimmed) return '';
    return Buffer.from(trimmed, 'base64').toString('utf8').trim();
  }

  if (process.platform === 'darwin') {
    try {
      const promptText = isEn ? 'Export Conversation as Markdown' : '导出会话为 Markdown';
      const { stdout } = await execFileAsync(
        'osascript',
        [
          '-e',
          'on run argv',
          '-e',
          'POSIX path of (choose file name with prompt (item 1 of argv) default name (item 2 of argv))',
          '-e',
          'end run',
          promptText,
          defaultFileName,
        ],
        { encoding: 'utf8', timeout: 120000 }
      );
      return typeof stdout === 'string' ? stdout.trim() : '';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('-128') || msg.toLowerCase().includes('cancel')) return '';
      throw err;
    }
  }

  throw new Error('当前平台暂不支持系统保存文件对话框');
}

async function defaultOpenFolder(folderPath: string, selectFilePath?: string): Promise<void> {
  const rawFile = typeof selectFilePath === 'string' ? selectFilePath.trim() : '';
  if (rawFile) {
    const resolvedFile = resolve(rawFile);
    let isFile = false;
    try {
      isFile = statSync(resolvedFile).isFile();
    } catch {
      isFile = false;
    }
    if (isFile) {
      if (isWindows()) {
        const child = spawn('explorer.exe', [`/select,${resolvedFile}`], {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        });
        child.unref();
        return;
      }
      if (process.platform === 'darwin') {
        const child = spawn('open', ['-R', resolvedFile], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        child.unref();
        return;
      }
    }
  }

  const trimmed = typeof folderPath === 'string' ? folderPath.trim() : '';
  if (!trimmed) {
    throw new Error('项目目录为空');
  }
  const resolved = resolve(trimmed);
  let isDir = false;
  try {
    isDir = statSync(resolved).isDirectory();
  } catch {
    isDir = false;
  }
  if (!isDir) {
    throw new Error(`项目目录不存在: ${resolved}`);
  }
  const cmd = isWindows() ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const child = spawn(cmd, [resolved], {
    detached: true,
    stdio: 'ignore',
    windowsHide: !isWindows(),
  });
  child.unref();
}

export const WORKSPACE_BRIDGE_BINDING_NAME = '__gravityboxWorkspaceBridge';

export interface WorkspaceBridgeTargetEntry {
  cdp: CDP;
  getContextId: () => number | undefined;
  worldName: string;
}

export interface WorkspaceBridgeDeps {
  workspaceService: WorkspaceService;
  getPrefs: () => WorkspaceLayoutPreferences;
  savePrefs: (patch: Partial<WorkspaceLayoutPreferences>) => Promise<WorkspaceLayoutPreferences>;
  getLocale: () => string;
  launchWincImpl?: (wincExePath: string, projectPath: string) => Promise<{ exePath: string; projectPath: string }>;
  pickFolderImpl?: () => Promise<string>;
  pickSaveFileImpl?: (options: { defaultFileName: string; locale?: string }) => Promise<string>;
  openFolderImpl?: (folderPath: string, selectFilePath?: string) => Promise<void>;
}

interface WorkspaceBridgeRequest {
  reqId?: string;
  action?: string;
  payload?: Record<string, unknown>;
}

/**
 * CDP 隔离世界三栏工作台与字体设置双向桥。
 * 独立于 CdpHudBridge，确保即使关闭 HUD 也能独立支撑三栏布局与字体设置。
 */
export class CdpWorkspaceBridge {
  private readonly targets = new Map<string, WorkspaceBridgeTargetEntry>();
  private disposed = false;

  constructor(private readonly deps: WorkspaceBridgeDeps) {}

  public async attachToTarget(
    targetId: string,
    cdp?: CDP,
    getContextId?: () => number | undefined,
    worldName = 'GRAVITYBOX-localization-v1'
  ): Promise<void> {
    if (this.disposed || !cdp || !getContextId) return;
    this.targets.set(targetId, { cdp, getContextId, worldName });
    try {
      await cdp.send('Runtime.addBinding', {
        name: WORKSPACE_BRIDGE_BINDING_NAME,
        executionContextName: worldName,
      });
    } catch {
      // 忽略重复绑定
    }
  }

  public detachTarget(targetId: string): void {
    this.targets.delete(targetId);
  }

  private async evaluateTarget(target: WorkspaceBridgeTargetEntry, expression: string): Promise<void> {
    if (this.disposed) return;
    const contextId = target.getContextId();
    if (!isValidExecutionContextId(contextId)) return;
    try {
      if (typeof target.cdp.evaluateIsolated === 'function') {
        await target.cdp.evaluateIsolated(expression, contextId);
      } else {
        await target.cdp.evaluate(expression, contextId);
      }
    } catch {
      // 忽略页面跳转或销毁期间的瞬时求值错误
    }
  }

  private async pushBridgeResponse(targetId: string, reqId: string, ok: boolean, data?: unknown, error?: string): Promise<void> {
    const target = this.targets.get(targetId);
    if (!target || this.disposed) return;
    const msg = JSON.stringify({ reqId, ok, ...(data !== undefined ? { data } : {}), ...(error ? { error } : {}) });
    await this.evaluateTarget(
      target,
      `globalThis.__GRAVITYBOX_WORKSPACE_V1__?.onBridgeResponse?.(${msg})`
    );
  }

  public async broadcastPrefs(prefs: WorkspaceLayoutPreferences): Promise<void> {
    if (this.disposed || this.targets.size === 0) return;
    const expr = `globalThis.__GRAVITYBOX_WORKSPACE_V1__?.setPrefs?.(${JSON.stringify(prefs)})`;
    await Promise.allSettled([...this.targets.values()].map((target) => this.evaluateTarget(target, expr)));
  }

  public async broadcastLocale(locale: string): Promise<void> {
    if (this.disposed || this.targets.size === 0) return;
    const expr = `globalThis.__GRAVITYBOX_WORKSPACE_V1__?.setLocale?.(${JSON.stringify(locale)})`;
    await Promise.allSettled([...this.targets.values()].map((target) => this.evaluateTarget(target, expr)));
  }

  public handleRawBindingPayload(targetId: string, rawPayload: string): void {
    if (this.disposed || typeof rawPayload !== 'string') return;
    let parsed: WorkspaceBridgeRequest;
    try {
      parsed = JSON.parse(rawPayload) as WorkspaceBridgeRequest;
    } catch {
      return;
    }
    const reqId = typeof parsed?.reqId === 'string' ? parsed.reqId : '';
    const action = typeof parsed?.action === 'string' ? parsed.action : '';
    const payload = parsed?.payload && typeof parsed.payload === 'object' ? parsed.payload : {};
    if (!reqId || !action) return;

    void this.dispatchAction(targetId, reqId, action, payload);
  }

  private async dispatchAction(
    targetId: string,
    reqId: string,
    action: string,
    payload: Record<string, unknown>
  ): Promise<void> {
    try {
      if (action === 'WORKSPACE_INIT') {
        const prefs = this.deps.getPrefs();
        const projects = await this.deps.workspaceService.listProjects(prefs.projectSortOrder);
        await this.pushBridgeResponse(targetId, reqId, true, {
          prefs,
          locale: this.deps.getLocale(),
          projects,
        });
        return;
      }

      if (action === 'LIST_PROJECTS') {
        const sortOrder =
          typeof payload.sortOrder === 'string'
            ? (payload.sortOrder as WorkspaceLayoutPreferences['projectSortOrder'])
            : this.deps.getPrefs().projectSortOrder;
        const projects = await this.deps.workspaceService.listProjects(sortOrder);
        await this.pushBridgeResponse(targetId, reqId, true, { projects });
        return;
      }

      if (action === 'LIST_CONVERSATIONS') {
        const rawProjectIds = Array.isArray(payload.projectIds)
          ? payload.projectIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : undefined;
        const page = await this.deps.workspaceService.listConversationsPage({
          projectId: typeof payload.projectId === 'string' ? payload.projectId : '',
          projectIds: rawProjectIds,
          pageSize: typeof payload.pageSize === 'number' ? payload.pageSize : undefined,
          pageToken: typeof payload.pageToken === 'string' ? payload.pageToken : undefined,
          includeArchived: payload.includeArchived === true,
          onlyArchived: payload.onlyArchived === true,
        });
        await this.pushBridgeResponse(targetId, reqId, true, page);
        return;
      }

      if (action === 'CREATE_CONVERSATION') {
        const conversation = await this.deps.workspaceService.createConversation({
          projectId: typeof payload.projectId === 'string' ? payload.projectId : '',
          title: typeof payload.title === 'string' ? payload.title : undefined,
          model: typeof payload.model === 'string' ? payload.model : undefined,
        });
        await this.pushBridgeResponse(targetId, reqId, true, { conversation });
        return;
      }

      if (action === 'UPDATE_CONVERSATIONS') {
        const conversationIds = Array.isArray(payload.conversationIds)
          ? payload.conversationIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : [];
        const annotationsRaw =
          payload.annotations && typeof payload.annotations === 'object'
            ? (payload.annotations as Record<string, unknown>)
            : {};
        const result = await this.deps.workspaceService.updateConversationsBatch({
          conversationIds,
          annotations: {
            ...(typeof annotationsRaw.pinned === 'boolean' ? { pinned: annotationsRaw.pinned } : {}),
            ...(typeof annotationsRaw.archived === 'boolean' ? { archived: annotationsRaw.archived } : {}),
          },
        });
        await this.pushBridgeResponse(targetId, reqId, true, result);
        return;
      }

      if (action === 'UPDATE_CONVERSATION') {
        const annotationsRaw =
          payload.annotations && typeof payload.annotations === 'object'
            ? (payload.annotations as Record<string, unknown>)
            : {};
        const conversation = await this.deps.workspaceService.updateConversation({
          conversationId: typeof payload.conversationId === 'string' ? payload.conversationId : '',
          annotations: {
            ...(typeof annotationsRaw.title === 'string' ? { title: annotationsRaw.title } : {}),
            ...(typeof annotationsRaw.pinned === 'boolean' ? { pinned: annotationsRaw.pinned } : {}),
            ...(typeof annotationsRaw.archived === 'boolean' ? { archived: annotationsRaw.archived } : {}),
            ...(typeof annotationsRaw.starred === 'boolean' ? { starred: annotationsRaw.starred } : {}),
          },
        });
        await this.pushBridgeResponse(targetId, reqId, true, { conversation });
        return;
      }

      if (action === 'UPDATE_CONVERSATIONS') {
        const conversationIds = Array.isArray(payload.conversationIds)
          ? payload.conversationIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : [];
        const annotationsRaw =
          payload.annotations && typeof payload.annotations === 'object'
            ? (payload.annotations as Record<string, unknown>)
            : {};
        const result = await this.deps.workspaceService.updateConversationsBatch({
          conversationIds,
          annotations: {
            ...(typeof annotationsRaw.pinned === 'boolean' ? { pinned: annotationsRaw.pinned } : {}),
            ...(typeof annotationsRaw.archived === 'boolean' ? { archived: annotationsRaw.archived } : {}),
          },
        });
        await this.pushBridgeResponse(targetId, reqId, true, result);
        return;
      }

      if (action === 'SAVE_PREFS') {
        const patch = extractWorkspacePrefsPatch(payload);
        assertValidWincPrefsPatch(patch, this.deps.getPrefs());
        const nextPrefs = await this.deps.savePrefs(patch);
        await this.pushBridgeResponse(targetId, reqId, true, { prefs: nextPrefs });
        await this.broadcastPrefs(nextPrefs);
        return;
      }

      if (action === 'OPEN_WITH_WINC') {
        const prefs = this.deps.getPrefs();
        if (!prefs.wincOpenEnabled || !prefs.wincExePath) {
          await this.pushBridgeResponse(
            targetId,
            reqId,
            false,
            undefined,
            '使用 Winc 打开功能未启用或未指定 winc.exe 路径'
          );
          return;
        }
        const resolved = await this.deps.workspaceService.resolveProjectFolderForSession({
          projectId: typeof payload.projectId === 'string' ? payload.projectId : '',
          conversationId: typeof payload.conversationId === 'string' ? payload.conversationId : '',
        });
        if (!resolved || !resolved.folderPath) {
          await this.pushBridgeResponse(
            targetId,
            reqId,
            false,
            undefined,
            '当前会话未关联本地项目目录'
          );
          return;
        }
        const launchFn = this.deps.launchWincImpl || launchWincProject;
        const launched = await launchFn(prefs.wincExePath, resolved.folderPath);
        await this.pushBridgeResponse(targetId, reqId, true, {
          projectId: resolved.projectId,
          projectPath: launched.projectPath,
          exePath: launched.exePath,
        });
        return;
      }

      if (action === 'PICK_FOLDER') {
        const pickFn = this.deps.pickFolderImpl || defaultPickFolder;
        const folderPath = await pickFn();
        await this.pushBridgeResponse(targetId, reqId, true, {
          folderPath: typeof folderPath === 'string' ? folderPath : '',
        });
        return;
      }

      if (action === 'OPEN_PROJECT_FOLDER') {
        const folderPath = typeof payload.folderPath === 'string' ? payload.folderPath : '';
        const filePath = typeof payload.filePath === 'string' ? payload.filePath : '';
        const openFn = this.deps.openFolderImpl || defaultOpenFolder;
        await openFn(folderPath, filePath || undefined);
        await this.pushBridgeResponse(targetId, reqId, true, { folderPath, filePath });
        return;
      }

      if (action === 'CREATE_PROJECT') {
        const sortOrder = this.deps.getPrefs().projectSortOrder;
        const result = await this.deps.workspaceService.createProject({
          folderPath: typeof payload.folderPath === 'string' ? payload.folderPath : '',
          name: typeof payload.name === 'string' ? payload.name : undefined,
          sortOrder,
        });
        await this.pushBridgeResponse(targetId, reqId, true, result);
        return;
      }

      if (action === 'UPDATE_PROJECT') {
        const sortOrder = this.deps.getPrefs().projectSortOrder;
        const projectIds = Array.isArray(payload.projectIds)
          ? payload.projectIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : undefined;
        const result = await this.deps.workspaceService.updateProject({
          projectId: typeof payload.projectId === 'string' ? payload.projectId : '',
          projectIds,
          name: typeof payload.name === 'string' ? payload.name : undefined,
          folderPath: typeof payload.folderPath === 'string' ? payload.folderPath : undefined,
          sortOrder,
        });
        await this.pushBridgeResponse(targetId, reqId, true, result);
        return;
      }

      if (action === 'DELETE_PROJECT') {
        const sortOrder = this.deps.getPrefs().projectSortOrder;
        const projectIds = Array.isArray(payload.projectIds)
          ? payload.projectIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : undefined;
        const result = await this.deps.workspaceService.deleteProject({
          projectId: typeof payload.projectId === 'string' ? payload.projectId : '',
          projectIds,
          mode: payload.mode as DeleteProjectMode,
          targetProjectId: typeof payload.targetProjectId === 'string' ? payload.targetProjectId : undefined,
          sortOrder,
        });
        await this.pushBridgeResponse(targetId, reqId, true, result);
        return;
      }

      if (action === 'LIST_MIGRATABLE_CONVERSATIONS') {
        const projectIds = Array.isArray(payload.projectIds)
          ? payload.projectIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : undefined;
        const conversations = await this.deps.workspaceService.listMigratableConversations({
          projectId: typeof payload.projectId === 'string' ? payload.projectId : '',
          projectIds,
        });
        await this.pushBridgeResponse(targetId, reqId, true, { conversations });
        return;
      }

      if (action === 'MOVE_CONVERSATIONS') {
        const sortOrder = this.deps.getPrefs().projectSortOrder;
        const conversationIds = Array.isArray(payload.conversationIds)
          ? payload.conversationIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : [];
        const result = await this.deps.workspaceService.moveConversations({
          conversationIds,
          targetProjectId: typeof payload.targetProjectId === 'string' ? payload.targetProjectId : '',
          sortOrder,
        });
        await this.pushBridgeResponse(targetId, reqId, true, result);
        return;
      }

      if (action === 'DELETE_CONVERSATION') {
        const sortOrder = this.deps.getPrefs().projectSortOrder;
        const result = await this.deps.workspaceService.deleteConversation({
          conversationId: typeof payload.conversationId === 'string' ? payload.conversationId : '',
          sortOrder,
        });
        await this.pushBridgeResponse(targetId, reqId, true, result);
        return;
      }

      if (action === 'DELETE_CONVERSATIONS') {
        const sortOrder = this.deps.getPrefs().projectSortOrder;
        const conversationIds = Array.isArray(payload.conversationIds)
          ? payload.conversationIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : [];
        const result = await this.deps.workspaceService.deleteConversations({
          conversationIds,
          sortOrder,
        });
        await this.pushBridgeResponse(targetId, reqId, true, result);
        return;
      }

      if (action === 'EXPORT_CONVERSATION') {
        const locale = this.deps.getLocale();
        const exported = await this.deps.workspaceService.exportConversationMarkdown({
          conversationId: typeof payload.conversationId === 'string' ? payload.conversationId : '',
          title: typeof payload.title === 'string' ? payload.title : undefined,
          projectId: typeof payload.projectId === 'string' ? payload.projectId : undefined,
          locale,
        });
        const pickSaveFn = this.deps.pickSaveFileImpl || defaultPickSaveFile;
        const selectedRaw = await pickSaveFn({
          defaultFileName: exported.suggestedFileName,
          locale,
        });
        const selectedTrimmed = typeof selectedRaw === 'string' ? selectedRaw.trim() : '';
        if (!selectedTrimmed) {
          await this.pushBridgeResponse(targetId, reqId, true, { canceled: true });
          return;
        }
        const filePath = resolve(selectedTrimmed);
        await mkdir(dirname(filePath), { recursive: true });
        await writeFile(filePath, exported.markdown, 'utf8');
        await this.pushBridgeResponse(targetId, reqId, true, {
          canceled: false,
          filePath,
          folderPath: dirname(filePath),
          fileName: basename(filePath),
          title: exported.title,
          turnCount: exported.turnCount,
          messageCount: exported.messageCount,
        });
        return;
      }

      await this.pushBridgeResponse(targetId, reqId, false, undefined, `Unknown action: ${action}`);
    } catch (error) {
      await this.pushBridgeResponse(
        targetId,
        reqId,
        false,
        undefined,
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.targets.clear();
  }
}
