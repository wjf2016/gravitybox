import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { Script, runInNewContext } from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

import {
  DEFAULT_WORKSPACE_PREFS,
  assertValidWincPrefsPatch,
  clampConversationFontSizePx,
  clampTerminalFontSizePx,
  extractWorkspacePrefsPatch,
  normalizeWorkspacePrefs,
  sanitizeCssFontFamily,
  sanitizeWincExePath,
} from '../dist/workspace-prefs.js';
import {
  detectWincExeFromPath,
  launchWincProject,
} from '../dist/winc-launcher.js';
import {
  TERMINAL_TYPOGRAPHY_GLOBAL_KEY,
  applyTerminalTypographyToTarget,
  buildTerminalTypographyScript,
  isDefaultTerminalTypography,
  resolveXtermFontFamily,
} from '../dist/terminal-typography.js';
import {
  UNASSIGNED_PROJECT_ID,
  WorkspaceService,
  listLocalProjects,
  pickAutoSelectedConversation,
  rewriteAgyhubSummariesProto,
  rewriteRawSummaryProject,
  rewriteTrajectoryMetadataProject,
  sortWorkspaceConversations,
  sortWorkspaceProjects,
} from '../dist/workspace-service.js';
import { ProtobufReader, ProtobufWriter } from '../dist/protobuf.js';
import {
  cleanUserPromptText,
  extractTurnEventsFromRpcSteps,
  extractTurnEventsFromSqliteRows,
  formatConversationAsMarkdown,
  groupConversationTurns,
  sanitizeExportFileName,
} from '../dist/conversation-export.js';
import { CdpWorkspaceBridge } from '../dist/workspace-bridge.js';
import { applicationTarget, resolveBundleLayout } from '../dist/application-target.js';
import { resolveCockpitAccountsPaths } from '../dist/account-backup.js';
import { AccountsManager } from '../dist/accounts.js';

test('workspace-prefs: CSS 字体安全清洗与字号 clamp', () => {
  assert.equal(sanitizeCssFontFamily('"PingFang SC", Inter, sans-serif'), '"PingFang SC", Inter, sans-serif');
  assert.equal(sanitizeCssFontFamily('Microsoft YaHei; color: red'), '');
  assert.equal(sanitizeCssFontFamily('foo } body { display: none'), '');
  assert.equal(sanitizeCssFontFamily('url(https://evil.example/a.woff2)'), '');
  assert.equal(sanitizeCssFontFamily('expression(alert(1))'), '');
  assert.equal(sanitizeCssFontFamily('a'.repeat(200)), '');

  assert.equal(clampConversationFontSizePx(8), 12);
  assert.equal(clampConversationFontSizePx(36), 24);
  assert.equal(clampConversationFontSizePx(16.6), 17);
  assert.equal(clampConversationFontSizePx('abc', 14), 14);

  assert.equal(clampTerminalFontSizePx(6), 10);
  assert.equal(clampTerminalFontSizePx(40), 24);
  assert.equal(clampTerminalFontSizePx(15.4), 15);
  assert.equal(clampTerminalFontSizePx('bad', 13), 13);

  const normalized = normalizeWorkspacePrefs({
    threeColumnEnabled: false,
    showArchivedConversations: true,
    projectSortOrder: 'name_asc',
    proseFontFamily: '"Noto Sans SC", sans-serif',
    codeFontFamily: 'evil;injection',
    fontSizePx: 18,
    terminalFontFamily: '"JetBrains Mono", monospace',
    terminalFontSizePx: 16,
  });
  assert.deepEqual(normalized, {
    threeColumnEnabled: false,
    showArchivedConversations: true,
    projectSortOrder: 'name_asc',
    proseFontFamily: '"Noto Sans SC", sans-serif',
    codeFontFamily: '',
    fontSizePx: 18,
    terminalFontFamily: '"JetBrains Mono", monospace',
    terminalFontSizePx: 16,
    wincOpenEnabled: false,
    wincExePath: '',
  });

  const fallbackSort = normalizeWorkspacePrefs({ projectSortOrder: 'invalid_order' });
  assert.equal(fallbackSort.projectSortOrder, 'recent_desc');

  const patch = extractWorkspacePrefsPatch({
    fontSizePx: 22,
    terminalFontFamily: '"Cascadia Code", monospace',
    terminalFontSizePx: 15,
    threeColumnEnabled: true,
    projectSortOrder: 'recent_asc',
    ignored: 123,
  });
  assert.deepEqual(patch, {
    fontSizePx: 22,
    terminalFontFamily: '"Cascadia Code", monospace',
    terminalFontSizePx: 15,
    threeColumnEnabled: true,
    projectSortOrder: 'recent_asc',
  });
});

test('workspace-service: listLocalProjects 读取本地项目并在底部固定「无项目」', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-ws-projects-'));
  try {
    const projDir = join(root, 'config', 'projects');
    mkdirSync(projDir, { recursive: true });
    writeFileSync(
      join(projDir, 'proj-alpha.json'),
      JSON.stringify({
        id: 'proj-alpha',
        name: 'Alpha Repo',
        projectResources: {
          resources: [{ gitFolder: { folderUri: 'file:///D:/work/alpha' } }],
        },
      })
    );
    writeFileSync(
      join(projDir, 'proj-beta.json'),
      JSON.stringify({
        id: 'proj-beta',
        name: 'Beta App',
        projectResources: {
          resources: [{ folder: { folderUri: 'file:///D:/work/beta' } }],
        },
      })
    );
    writeFileSync(join(projDir, 'broken.json'), '{not-valid-json');

    const projects = await listLocalProjects(root);
    assert.equal(projects.length, 3);
    assert.equal(projects[projects.length - 1].id, UNASSIGNED_PROJECT_ID);
    assert.equal(projects[projects.length - 1].isVirtualUnassigned, true);
    const realNames = projects.filter((p) => !p.isVirtualUnassigned).map((p) => p.name).sort();
    assert.deepEqual(realNames, ['Alpha Repo', 'Beta App']);
    const alpha = projects.find((p) => p.id === 'proj-alpha');
    assert.ok(alpha && alpha.primaryFolder.toLowerCase().includes('alpha'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('workspace-service: 分页会话过滤、排序与切换项目自动选中进行中会话', async () => {
  const expectedLsExe = resolveBundleLayout(applicationTarget().appPath).languageServerPath;
  const service = new WorkspaceService({
    isWindowsPlatform: true,
    lsInspectImpl: async () => [
      {
        pid: 12345,
        exePath: expectedLsExe,
        cmdLine: `"${expectedLsExe}"`,
        ports: [54418],
        csrfToken: 'test-csrf',
      },
    ],
    rpcFetchImpl: async (_proto, _port, path, _csrf, body) => {
      const req = JSON.parse(body || '{}');
      if (path.endsWith('/ListConversations') && req.pageSize === 1 && !req.projectId) {
        return { conversations: [] };
      }
      if (path.endsWith('/ListConversations')) {
        return {
          conversations: [
            {
              id: 'conv-child',
              metadata: { projectId: req.projectId, parentConversationId: 'conv-idle-new' },
              annotations: { title: 'Subagent Child' },
              state: { runState: 'RUN_STATE_RUNNING', updateTime: '2026-12-07T02:00:00Z' },
            },
            {
              id: 'conv-idle-new',
              metadata: { projectId: req.projectId },
              annotations: { title: 'Idle Newest', pinned: false },
              state: { runState: 'RUN_STATE_IDLE', updateTime: '2026-12-07T01:55:00Z' },
            },
            {
              id: 'conv-run-older',
              metadata: { projectId: req.projectId },
              annotations: { title: 'Running Older' },
              state: { runState: 'RUN_STATE_RUNNING', updateTime: '2026-12-07T01:40:00Z' },
            },
            {
              id: 'conv-run-newer',
              metadata: { projectId: req.projectId },
              annotations: { title: 'Running Newer' },
              state: { runState: 'RUN_STATE_RUNNING', updateTime: '2026-12-07T01:50:00Z' },
            },
            {
              id: 'conv-pinned',
              metadata: { projectId: req.projectId },
              annotations: { title: 'Pinned Idle', pinned: true },
              state: { runState: 'RUN_STATE_IDLE', updateTime: '2026-12-06T10:00:00Z' },
            },
          ],
          nextPageToken: 'next-tok-2',
        };
      }
      if (path.endsWith('/CreateConversation')) {
        return {
          conversation: {
            id: 'conv-created-1',
            metadata: { projectId: req.projectId, createTime: '2026-12-07T02:05:00Z' },
            annotations: {},
            state: { summary: '', runState: 'RUN_STATE_IDLE', updateTime: '2026-12-07T02:05:00Z' },
          },
        };
      }
      throw new Error(`Unexpected path: ${path}`);
    },
  });

  const page1 = await service.listConversationsPage({ projectId: 'proj-alpha', pageSize: 30 });
  assert.equal(page1.nextPageToken, 'next-tok-2');
  // 应自动排除子智能体会话 conv-child
  assert.equal(page1.conversations.some((c) => c.id === 'conv-child'), false);
  // 置顶会话始终排在最前面，其次进行中（按更新时间降序），再普通
  assert.deepEqual(
    page1.conversations.map((c) => c.id),
    ['conv-pinned', 'conv-run-newer', 'conv-run-older', 'conv-idle-new']
  );
  // 切换项目自动选中最近更新的进行中会话
  assert.equal(page1.autoSelectedConversationId, 'conv-run-newer');

  // 无进行中会话时，自动选中最新非归档会话
  const idleOnly = sortWorkspaceConversations([
    {
      id: 'a-old-pinned',
      projectId: 'p',
      title: 'Old Pinned',
      summary: '',
      runState: 'RUN_STATE_IDLE',
      isRunning: false,
      pinned: true,
      starred: false,
      archived: false,
      createTime: '',
      updateTime: '2026-12-01T00:00:00Z',
      updateTimeMs: Date.parse('2026-12-01T00:00:00Z'),
    },
    {
      id: 'b-newest-idle',
      projectId: 'p',
      title: 'Newest Idle',
      summary: '',
      runState: 'RUN_STATE_IDLE',
      isRunning: false,
      pinned: false,
      starred: false,
      archived: false,
      createTime: '',
      updateTime: '2026-12-07T00:00:00Z',
      updateTimeMs: Date.parse('2026-12-07T00:00:00Z'),
    },
  ]);
  assert.equal(pickAutoSelectedConversation(idleOnly), 'b-newest-idle');
  assert.equal(pickAutoSelectedConversation([]), null);

  const created = await service.createConversation({ projectId: 'proj-alpha' });
  assert.equal(created.id, 'conv-created-1');
  assert.equal(created.projectId, 'proj-alpha');
});

test('workspace-bridge & runtime bundle: 双向通信持久化偏好并校验 IIFE 产物可解析', async () => {
  const bundleSource = await readFile(new URL('../dist/workspace-runtime.js', import.meta.url), 'utf8');
  assert.doesNotThrow(() => new Script(bundleSource, { filename: 'workspace-runtime.js' }));

  let savedPrefs = { ...DEFAULT_WORKSPACE_PREFS };
  const evaluated = [];
  const fakeCdp = {
    async send() {
      return {};
    },
    async evaluateIsolated(expr, contextId) {
      evaluated.push({ expr, contextId });
      return undefined;
    },
  };

  const fakeService = new WorkspaceService({
    isWindowsPlatform: true,
    lsInspectImpl: async () => [],
  });
  const bridge = new CdpWorkspaceBridge({
    workspaceService: fakeService,
    getPrefs: () => ({ ...savedPrefs }),
    savePrefs: async (patch) => {
      savedPrefs = normalizeWorkspacePrefs({ ...savedPrefs, ...patch });
      return { ...savedPrefs };
    },
    getLocale: () => 'zh-Hans',
  });

  await bridge.attachToTarget('t-1', fakeCdp, () => 42);
  bridge.handleRawBindingPayload(
    't-1',
    JSON.stringify({
      reqId: 'req-1',
      action: 'SAVE_PREFS',
      payload: { proseFontFamily: '"Inter", sans-serif', fontSizePx: 17 },
    })
  );

  await new Promise((r) => setTimeout(r, 30));
  assert.equal(savedPrefs.proseFontFamily, '"Inter", sans-serif');
  assert.equal(savedPrefs.fontSizePx, 17);
  assert.ok(evaluated.some((item) => item.contextId === 42 && item.expr.includes('onBridgeResponse')));
  assert.ok(evaluated.some((item) => item.contextId === 42 && item.expr.includes('setPrefs')));
  bridge.dispose();
});

test('WorkspaceService SQLite fast-path: 分页、未分配兜底、归档过滤与进行中自动选中', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gb-ws-sqlite-'));
  const dbPath = join(dir, 'conversation_summaries.db');
  try {
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY,
        title TEXT,
        preview TEXT,
        project_id TEXT,
        status TEXT,
        not_fully_idle INTEGER DEFAULT 0,
        parent_conversation_id TEXT DEFAULT '',
        last_modified_time TEXT
      );
      CREATE VIRTUAL TABLE conversations_fts USING fts5(
        conversation_id UNINDEXED,
        title,
        archived UNINDEXED
      );
    `);

    const insertRow = db.prepare(`
      INSERT INTO conversation_summaries
      (conversation_id, title, preview, project_id, status, not_fully_idle, parent_conversation_id, last_modified_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertFts = db.prepare(`INSERT INTO conversations_fts (conversation_id, title, archived) VALUES (?, ?, ?)`);

    // 目标项目会话：1 个运行中（较旧但应置顶并自动选中），2 个空闲，1 个已归档，1 个子智能体
    insertRow.run('c-idle-new', 'Idle New', 'p1', 'proj-1', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-07T08:00:00Z');
    insertRow.run('c-run-1', 'Running One', 'p2', 'proj-1', 'CASCADE_RUN_STATUS_RUNNING', 1, '', '2026-12-06T08:00:00Z');
    insertRow.run('c-idle-old', 'Idle Old', 'p3', 'proj-1', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-05T08:00:00Z');
    insertRow.run('c-archived', 'Archived Conv', 'p4', 'proj-1', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-07T09:00:00Z');
    insertRow.run('c-child', 'Child Agent', 'p5', 'proj-1', 'CASCADE_RUN_STATUS_RUNNING', 1, 'c-run-1', '2026-12-07T10:00:00Z');

    insertFts.run('c-idle-new', 'Idle New', 0);
    insertFts.run('c-run-1', 'Running One', 0);
    insertFts.run('c-idle-old', 'Idle Old', 0);
    insertFts.run('c-archived', 'Archived Conv', 1);

    // 未分配项目（outside-of-project / '' / default-cli-project）
    insertRow.run('u-empty', 'Legacy Empty Project', 'u1', '', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-07T01:00:00Z');
    insertRow.run('u-cli', 'CLI Default', 'u2', 'default-cli-project', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-07T02:00:00Z');
    insertRow.run('u-outside', 'Outside Project', 'u3', UNASSIGNED_PROJECT_ID, 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-07T03:00:00Z');
    db.close();

    const service = new WorkspaceService({
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [],
    });

    const page1 = await service.listConversationsPage({ projectId: 'proj-1', pageSize: 2 });
    assert.equal(page1.autoSelectedConversationId, 'c-run-1');
    assert.deepEqual(page1.conversations.map((c) => c.id), ['c-run-1', 'c-idle-new']);
    assert.equal(page1.nextPageToken, 'sqlite_offset:2');

    const page2 = await service.listConversationsPage({
      projectId: 'proj-1',
      pageSize: 2,
      pageToken: page1.nextPageToken,
    });
    assert.deepEqual(page2.conversations.map((c) => c.id), ['c-idle-old']);
    assert.equal(page2.nextPageToken, '');

    const withArchived = await service.listConversationsPage({
      projectId: 'proj-1',
      pageSize: 10,
      includeArchived: true,
    });
    assert.equal(withArchived.conversations.some((c) => c.id === 'c-archived'), true);
    assert.equal(withArchived.conversations.some((c) => c.id === 'c-child'), false);

    // onlyArchived: true 仅返回已归档会话，绝不混入未归档会话
    const onlyArchived = await service.listConversationsPage({
      projectId: 'proj-1',
      pageSize: 10,
      includeArchived: true,
      onlyArchived: true,
    });
    assert.deepEqual(onlyArchived.conversations.map((c) => c.id), ['c-archived']);

    const unassignedPage = await service.listConversationsPage({
      projectId: UNASSIGNED_PROJECT_ID,
      pageSize: 10,
    });
    assert.deepEqual(
      unassignedPage.conversations.map((c) => c.id),
      ['u-outside', 'u-cli', 'u-empty']
    );
    assert.equal(unassignedPage.autoSelectedConversationId, 'u-outside');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('workspace-service: 同路径项目自动去重、过滤 sidecar 并按 4 种方式正确排序且可联合查会话', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-ws-dedup-sort-'));
  try {
    const projDir = join(root, 'config', 'projects');
    const dbDir = join(root, 'antigravity');
    mkdirSync(projDir, { recursive: true });
    mkdirSync(dbDir, { recursive: true });
    const dbPath = join(dbDir, 'conversation_summaries.db');

    // 同一路径的两个重复项目 + 带编号后缀 + sidecar + 另外两个项目
    writeFileSync(
      join(projDir, 'dup-old.json'),
      JSON.stringify({
        id: 'dup-old',
        name: 'my_app 18',
        projectResources: { resources: [{ gitFolder: { folderUri: 'file:///D:/work/my_app' } }] },
      })
    );
    writeFileSync(
      join(projDir, 'dup-new.json'),
      JSON.stringify({
        id: 'dup-new',
        name: 'my_app 25',
        projectResources: { resources: [{ gitFolder: { folderUri: 'file:///d:/work/my_app/' } }] },
      })
    );
    writeFileSync(
      join(projDir, 'zebra.json'),
      JSON.stringify({
        id: 'proj-zebra',
        name: 'Zebra Tool',
        projectResources: { resources: [{ folder: { folderUri: 'file:///D:/work/zebra' } }] },
      })
    );
    writeFileSync(
      join(projDir, 'alpha.json'),
      JSON.stringify({
        id: 'proj-alpha',
        name: 'Alpha Empty',
        projectResources: { resources: [{ folder: { folderUri: 'file:///D:/work/alpha' } }] },
      })
    );
    writeFileSync(
      join(projDir, 'sidecar-swarm.json'),
      JSON.stringify({
        id: 'sidecar-swarm',
        name: 'swarm/swarm_board',
        sidecar: { sidecarId: 'swarm/swarm_board' },
      })
    );

    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY,
        title TEXT,
        preview TEXT,
        project_id TEXT,
        status TEXT,
        not_fully_idle INTEGER DEFAULT 0,
        parent_conversation_id TEXT DEFAULT '',
        last_modified_time TEXT
      );
      CREATE VIRTUAL TABLE conversations_fts USING fts5(conversation_id UNINDEXED, title, archived UNINDEXED);
    `);
    const ins = db.prepare(`
      INSERT INTO conversation_summaries
      (conversation_id, title, preview, project_id, status, not_fully_idle, parent_conversation_id, last_modified_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    // dup-old 有较旧对话，dup-new 有最新对话，Zebra 有中间对话，Alpha 无对话
    ins.run('c-dup-1', 'Dup Chat 1', 'p1', 'dup-old', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-01T10:00:00Z');
    ins.run('c-dup-2', 'Dup Chat 2', 'p2', 'dup-new', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-07T08:00:00Z');
    ins.run('c-zebra', 'Zebra Chat', 'p3', 'proj-zebra', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-05T10:00:00Z');
    db.close();

    // 默认 recent_desc：过滤 sidecar，同路径合并，干净名称去编号，最近对话排前面
    const byRecentDesc = await listLocalProjects(root, { summariesDbPath: dbPath, isWindowsPlatform: true });
    const realDesc = byRecentDesc.filter((p) => !p.isVirtualUnassigned);
    assert.equal(realDesc.length, 3);
    assert.equal(realDesc[0].id, 'dup-new');
    assert.equal(realDesc[0].name, 'my_app');
    assert.deepEqual([...realDesc[0].projectIds].sort(), ['dup-new', 'dup-old']);
    assert.deepEqual(realDesc.map((p) => p.name), ['my_app', 'Zebra Tool', 'Alpha Empty']);
    assert.equal(byRecentDesc[byRecentDesc.length - 1].isVirtualUnassigned, true);

    // 对话时间升序：有对话按旧->新，无对话放后面
    const byRecentAsc = sortWorkspaceProjects(byRecentDesc, 'recent_asc');
    assert.deepEqual(
      byRecentAsc.filter((p) => !p.isVirtualUnassigned).map((p) => p.name),
      ['Zebra Tool', 'my_app', 'Alpha Empty']
    );

    // 名称升/降序
    assert.deepEqual(
      sortWorkspaceProjects(byRecentDesc, 'name_asc').filter((p) => !p.isVirtualUnassigned).map((p) => p.name),
      ['Alpha Empty', 'my_app', 'Zebra Tool']
    );
    assert.deepEqual(
      sortWorkspaceProjects(byRecentDesc, 'name_desc').filter((p) => !p.isVirtualUnassigned).map((p) => p.name),
      ['Zebra Tool', 'my_app', 'Alpha Empty']
    );

    // 查询合并后项目能一次拉出 dup-old 与 dup-new 下的全部对话
    const service = new WorkspaceService({
      geminiDir: root,
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [],
    });
    const mergedPage = await service.listConversationsPage({ projectId: 'dup-new' });
    assert.deepEqual(mergedPage.conversations.map((c) => c.id), ['c-dup-2', 'c-dup-1']);

    // 原先无对话的 proj-alpha 在创建新会话后（即使 SQLite 尚未落盘），listProjects('recent_desc') 应立即将其置顶
    const expectedLsExe = resolveBundleLayout(applicationTarget().appPath).languageServerPath;
    const liveService = new WorkspaceService({
      geminiDir: root,
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [
        {
          pid: 23456,
          exePath: expectedLsExe,
          cmdLine: `"${expectedLsExe}"`,
          ports: [54419],
          csrfToken: 'test-csrf',
        },
      ],
      rpcFetchImpl: async (_p, _port, path, _csrf, body) => {
        const req = JSON.parse(body || '{}');
        if (path.endsWith('/CreateConversation')) {
          return {
            conversation: {
              id: 'conv-alpha-fresh',
              metadata: { projectId: req.projectId, createTime: '2026-12-08T01:00:00Z' },
              annotations: {},
              state: { summary: '', runState: 'RUN_STATE_IDLE', updateTime: '2026-12-08T01:00:00Z' },
            },
          };
        }
        return { trajectorySummaries: {} };
      },
    });
    const beforeCreate = (await liveService.listProjects('recent_desc')).filter((p) => !p.isVirtualUnassigned);
    assert.equal(beforeCreate[beforeCreate.length - 1].id, 'proj-alpha');
    await liveService.createConversation({ projectId: 'proj-alpha' });
    const afterCreate = (await liveService.listProjects('recent_desc')).filter((p) => !p.isVirtualUnassigned);
    assert.equal(afterCreate[0].id, 'proj-alpha');

    // 当 SQLite 或 recentCreated 仍为 UUID 占位标题时，自动融合 GetAllCascadeTrajectories 的实时 summary 与 RUNNING 状态
    const renamedService = new WorkspaceService({
      geminiDir: root,
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [
        {
          pid: 23457,
          exePath: expectedLsExe,
          cmdLine: `"${expectedLsExe}"`,
          ports: [54420],
          csrfToken: 'test-csrf-2',
        },
      ],
      rpcFetchImpl: async (_p, _port, path, _csrf, body) => {
        const req = JSON.parse(body || '{}');
        if (path.endsWith('/CreateConversation')) {
          return {
            conversation: {
              id: 'conv-uuid-placeholder',
              metadata: { projectId: req.projectId, createTime: '2026-12-08T02:00:00Z' },
              annotations: {},
              state: { summary: '', runState: 'RUN_STATE_IDLE', updateTime: '2026-12-08T02:00:00Z' },
            },
          };
        }
        if (path.endsWith('/GetAllCascadeTrajectories')) {
          return {
            trajectorySummaries: {
              'conv-uuid-placeholder': {
                status: 'CASCADE_RUN_STATUS_RUNNING',
                summary: 'Auto Generated Session Title',
                lastModifiedTime: '2026-12-08T02:01:00Z',
              },
            },
          };
        }
        return { trajectorySummaries: {} };
      },
    });
    const createdPlaceholder = await renamedService.createConversation({ projectId: 'proj-alpha' });
    assert.equal(createdPlaceholder.title, 'conv-uuid-placeholder');
    const refreshedAlpha = await renamedService.listConversationsPage({ projectId: 'proj-alpha', pageSize: 10 });
    assert.equal(refreshedAlpha.conversations[0].id, 'conv-uuid-placeholder');
    assert.equal(refreshedAlpha.conversations[0].title, 'Auto Generated Session Title');
    assert.equal(refreshedAlpha.conversations[0].isRunning, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('workspace-service: 归档与快速取消归档已落盘的新建会话时绝不退化为 ID 占位标题', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-ws-archive-title-'));
  try {
    const dbDir = join(root, 'antigravity');
    mkdirSync(dbDir, { recursive: true });
    const dbPath = join(dbDir, 'conversation_summaries.db');

    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY,
        title TEXT,
        preview TEXT,
        project_id TEXT,
        status TEXT,
        not_fully_idle INTEGER DEFAULT 0,
        parent_conversation_id TEXT DEFAULT '',
        last_modified_time TEXT
      );
      CREATE VIRTUAL TABLE conversations_fts USING fts5(conversation_id UNINDEXED, title, archived UNINDEXED);
    `);
    db.close();

    const expectedLsExe = resolveBundleLayout(applicationTarget().appPath).languageServerPath;
    let remoteArchived = false;
    const service = new WorkspaceService({
      geminiDir: root,
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [
        {
          pid: 34567,
          exePath: expectedLsExe,
          cmdLine: `"${expectedLsExe}"`,
          ports: [54421],
          csrfToken: 'test-csrf-archive',
        },
      ],
      rpcFetchImpl: async (_p, _port, path, _csrf, body) => {
        const req = JSON.parse(body || '{}');
        if (path.endsWith('/CreateConversation')) {
          return {
            conversation: {
              id: 'conv-arch-1',
              metadata: { projectId: req.projectId, createTime: '2026-12-08T03:00:00Z' },
              annotations: {},
              state: { summary: '', runState: 'RUN_STATE_IDLE', updateTime: '2026-12-08T03:00:00Z' },
            },
          };
        }
        if (path.endsWith('/UpdateConversation')) {
          if (typeof req?.annotations?.archived === 'boolean') {
            remoteArchived = req.annotations.archived;
          }
          return {
            conversation: {
              id: req.conversationId,
              metadata: { projectId: 'proj-arch', createTime: '2026-12-08T03:00:00Z' },
              annotations: { title: 'Archive Regression Chat', archived: remoteArchived },
              state: { summary: 'Archive Regression Chat', runState: 'RUN_STATE_IDLE', updateTime: '2026-12-08T03:05:00Z' },
            },
          };
        }
        return { trajectorySummaries: {} };
      },
    });

    // 1. 新建会话（初始 title 为 ID）
    const created = await service.createConversation({ projectId: 'proj-arch' });
    assert.equal(created.title, 'conv-arch-1');

    // 2. 服务端将其写入 SQLite 并生成真实标题
    const dbWrite = new DatabaseSync(dbPath);
    dbWrite
      .prepare(
        'INSERT INTO conversation_summaries (conversation_id, title, preview, project_id, status, not_fully_idle, parent_conversation_id, last_modified_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run('conv-arch-1', 'Archive Regression Chat', 'Archive Regression Chat', 'proj-arch', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-08T03:05:00Z');
    dbWrite.prepare('INSERT INTO conversations_fts (conversation_id, title, archived) VALUES (?, ?, ?)').run('conv-arch-1', 'Archive Regression Chat', 0);
    dbWrite.close();

    // 3. 点击归档并同步 FTS archived=1：默认列表必须彻底隐藏，绝不能用 recentCreatedByProject 里的 ID 旧快照补回
    await service.updateConversation({ conversationId: 'conv-arch-1', annotations: { archived: true } });
    const dbArch = new DatabaseSync(dbPath);
    dbArch.prepare('DELETE FROM conversations_fts WHERE conversation_id = ?').run('conv-arch-1');
    dbArch.prepare('INSERT INTO conversations_fts (conversation_id, title, archived) VALUES (?, ?, ?)').run('conv-arch-1', 'Archive Regression Chat', 1);
    dbArch.close();

    const defaultAfterArchive = await service.listConversationsPage({ projectId: 'proj-arch', includeArchived: false });
    assert.equal(defaultAfterArchive.conversations.length, 0);

    const archivedView = await service.listConversationsPage({ projectId: 'proj-arch', includeArchived: true, onlyArchived: true });
    assert.equal(archivedView.conversations.length, 1);
    assert.equal(archivedView.conversations[0].title, 'Archive Regression Chat');
    assert.equal(archivedView.conversations[0].archived, true);

    // 4. 在 5 秒 archivedCache 窗口内立即取消归档（即便 FTS 尚未更新回 0），也应立即恢复显示且保留真实标题
    await service.updateConversation({ conversationId: 'conv-arch-1', annotations: { archived: false } });
    const afterUnarchive = await service.listConversationsPage({ projectId: 'proj-arch', includeArchived: false });
    assert.equal(afterUnarchive.conversations.length, 1);
    assert.equal(afterUnarchive.conversations[0].title, 'Archive Regression Chat');
    assert.equal(afterUnarchive.conversations[0].archived, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('account-backup: 从 antigravity-cockpit 目录/索引自动探测并批量导入账号且零凭据泄露', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-cockpit-import-'));
  try {
    const fakeHome = join(root, 'home');
    const stateDir = join(root, 'state');
    const cockpitRoot = join(fakeHome, '.antigravity_cockpit');
    const cockpitAccountsDir = join(cockpitRoot, 'accounts');
    mkdirSync(cockpitAccountsDir, { recursive: true });
    mkdirSync(stateDir, { recursive: true });

    writeFileSync(
      join(cockpitRoot, 'accounts.json'),
      JSON.stringify({
        accounts: [{ id: 'acc-1', email: 'cockpit-demo@example.test', name: 'Cockpit Demo' }],
        current_account_id: 'acc-1',
      })
    );
    writeFileSync(
      join(cockpitAccountsDir, 'acc-1.json'),
      JSON.stringify({
        id: 'acc-1',
        email: 'cockpit-demo@example.test',
        name: 'Cockpit Demo',
        token: {
          access_token: 'TEST_COCKPIT_ACCESS_PLACEHOLDER',
          refresh_token: 'TEST_COCKPIT_REFRESH_PLACEHOLDER',
          expiry_timestamp: 1800000000,
          email: 'cockpit-demo@example.test',
        },
      })
    );

    const emptyHome = join(root, 'empty-home');
    mkdirSync(emptyHome, { recursive: true });
    const manager = new AccountsManager(stateDir);

    const notFound = await manager.importAccountsFromCockpit(emptyHome);
    assert.equal(notFound.found, false);
    assert.equal(notFound.imported, 0);

    // 传入根目录或 accounts.json 也能智能展开到 accounts/ 子目录
    const viaIndexFile = await resolveCockpitAccountsPaths(fakeHome, [join(cockpitRoot, 'accounts.json')], {});
    assert.deepEqual(viaIndexFile.resolvedPaths, [cockpitAccountsDir]);

    const importedRes = await manager.importAccountsFromCockpit(fakeHome);
    assert.equal(importedRes.found, true);
    assert.equal(importedRes.imported, 1);
    assert.equal(importedRes.updated, 0);
    const list = await manager.loadIndex();
    assert.equal(list.accounts.some((a) => a.email === 'cockpit-demo@example.test'), true);
    const rawResp = JSON.stringify(importedRes);
    assert.equal(rawResp.includes('TEST_COCKPIT_REFRESH_PLACEHOLDER'), false);
    assert.equal(rawResp.includes('TEST_COCKPIT_ACCESS_PLACEHOLDER'), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('terminal-typography: 字体规范化、Main World 脚本语法与 React Fiber/xterm resize 联动', async () => {
  assert.equal(isDefaultTerminalTypography({ terminalFontFamily: '', terminalFontSizePx: 13 }), true);
  assert.equal(isDefaultTerminalTypography({ terminalFontFamily: 'Consolas', terminalFontSizePx: 13 }), false);
  assert.equal(resolveXtermFontFamily(''), 'monospace');
  assert.equal(resolveXtermFontFamily('Consolas; color: red'), 'monospace');
  assert.equal(resolveXtermFontFamily('JetBrains Mono'), '"JetBrains Mono", monospace');
  assert.equal(resolveXtermFontFamily('"Fira Code", monospace'), '"Fira Code", monospace');

  const script1 = buildTerminalTypographyScript({
    terminalFontFamily: 'JetBrains Mono',
    terminalFontSizePx: 16,
  });
  assert.doesNotThrow(() => new Script(script1, { filename: 'terminal-typography.js' }));
  assert.equal(script1.includes('?.'), false);
  assert.equal(script1.includes('??'), false);

  const resizeCalls = [];
  const processResizeCalls = [];
  let refreshCount = 0;
  let clearCount = 0;

  const cell = { width: 8, height: 18 };
  const fakeTerm = {
    options: { fontFamily: 'monospace', fontSize: 13, scrollback: 1000, overviewRuler: { width: 14 } },
    cols: 80,
    rows: 20,
    _core: {
      _renderService: {
        dimensions: { css: { cell } },
        clear() {
          clearCount += 1;
        },
      },
      _charSizeService: {
        measure() {
          if (fakeTerm.options.fontSize === 16) {
            cell.width = 10;
            cell.height = 20;
          } else {
            cell.width = 7;
            cell.height = 14;
          }
        },
      },
    },
    resize(c, r) {
      this.cols = c;
      this.rows = r;
      resizeCalls.push([c, r]);
    },
    refresh() {
      refreshCount += 1;
    },
  };

  const fakeProcess = {
    resize(c, r) {
      processResizeCalls.push([c, r]);
    },
  };

  const parentEl = {
    clientWidth: 614,
    clientHeight: 200,
    __reactFiber$mock: {
      memoizedProps: {},
      memoizedState: {
        memoizedState: { current: fakeTerm },
        next: null,
      },
      return: {
        memoizedProps: { process: fakeProcess },
        memoizedState: null,
        return: null,
      },
    },
  };

  const xtermEl = {
    isConnected: true,
    parentElement: parentEl,
  };

  const sandbox = {
    document: {
      documentElement: null,
      body: null,
      querySelectorAll(sel) {
        return sel === '.xterm' ? [xtermEl] : [];
      },
    },
    getComputedStyle() {
      return {
        width: '614px',
        height: '200px',
        paddingTop: '0px',
        paddingBottom: '0px',
        paddingLeft: '0px',
        paddingRight: '0px',
      };
    },
    WeakSet,
    WeakMap,
    Set,
    setTimeout,
    clearTimeout,
  };
  sandbox.globalThis = sandbox;

  // 修改字号使 cell 从 8x18 变大前先同步一次 measure 逻辑
  fakeTerm._core._charSizeService.measure = () => {};
  cell.width = 10;
  cell.height = 20;
  const ok1 = runInNewContext(script1, sandbox);
  assert.equal(ok1, true);
  assert.equal(fakeTerm.options.fontFamily, '"JetBrains Mono", monospace');
  assert.equal(fakeTerm.options.fontSize, 16);
  // (614 - 14) / 10 = 60 cols, 200 / 20 = 10 rows
  assert.deepEqual(resizeCalls, [[60, 10]]);
  assert.deepEqual(processResizeCalls, [[60, 10]]);
  assert.equal(clearCount, 1);
  assert.ok(sandbox[TERMINAL_TYPOGRAPHY_GLOBAL_KEY]);

  // 尺寸不变仅改字体时应触发 refresh 重绘
  const script2 = buildTerminalTypographyScript({
    terminalFontFamily: 'Consolas',
    terminalFontSizePx: 16,
  });
  const ok2 = runInNewContext(script2, sandbox);
  assert.equal(ok2, true);
  assert.equal(fakeTerm.options.fontFamily, 'Consolas, monospace');
  assert.equal(refreshCount, 1);

  const evalCalls = [];
  const applied = await applyTerminalTypographyToTarget(
    {
      async evaluate(expr, contextId) {
        evalCalls.push({ expr, contextId });
        return true;
      },
    },
    { terminalFontFamily: 'Consolas', terminalFontSizePx: 15 }
  );
  assert.equal(applied, true);
  assert.equal(evalCalls.length, 1);
  assert.equal(evalCalls[0].contextId, undefined);

  const missingEval = await applyTerminalTypographyToTarget({}, { terminalFontFamily: '', terminalFontSizePx: 13 });
  assert.equal(missingEval, false);
});

test('winc-launcher & workspace-prefs: 默认关闭、空路径校验、PATH 探测（含 bin 子目录）与命令启动', async () => {
  assert.equal(DEFAULT_WORKSPACE_PREFS.wincOpenEnabled, false);
  assert.equal(DEFAULT_WORKSPACE_PREFS.wincExePath, '');

  assert.equal(sanitizeWincExePath('  "D:\\Tools\\winc\\winc.exe"  '), 'D:\\Tools\\winc\\winc.exe');
  assert.equal(sanitizeWincExePath(" 'D:\\Tools\\winc\\winc.exe' "), 'D:\\Tools\\winc\\winc.exe');
  assert.equal(sanitizeWincExePath('bad\0path.exe'), '');

  // 未指定路径时强制降级关闭
  const forcedOff = normalizeWorkspacePrefs({ wincOpenEnabled: true, wincExePath: '   ' });
  assert.equal(forcedOff.wincOpenEnabled, false);
  assert.equal(forcedOff.wincExePath, '');

  assert.throws(
    () => assertValidWincPrefsPatch({ wincOpenEnabled: true }, DEFAULT_WORKSPACE_PREFS),
    /必须指定 winc\.exe 路径/
  );
  assert.doesNotThrow(() =>
    assertValidWincPrefsPatch({ wincOpenEnabled: true, wincExePath: 'D:\\Tools\\winc\\winc.exe' }, DEFAULT_WORKSPACE_PREFS)
  );

  const root = mkdtempSync(join(tmpdir(), 'gb-winc-test-'));
  try {
    // 场景 1：PATH 中为 ...\winc\bin（含 winc 与 winc.cmd），而 winc.exe 在上层 ...\winc 目录
    const wincDir = join(root, 'winc');
    const wincBinDir = join(wincDir, 'bin');
    const projDir = join(root, 'demo-project');
    mkdirSync(wincBinDir, { recursive: true });
    mkdirSync(projDir, { recursive: true });
    const exePath = join(wincDir, 'winc.exe');
    writeFileSync(exePath, 'MZ');
    writeFileSync(join(wincBinDir, 'winc'), '#!/usr/bin/env sh');
    writeFileSync(join(wincBinDir, 'winc.cmd'), '@"%~dp0..\\winc.exe" --launcher %*');

    const detectedViaBin = detectWincExeFromPath({
      env: { Path: `"${wincBinDir}";C:\\Windows\\System32` },
      isWindowsPlatform: true,
    });
    assert.equal(detectedViaBin.found, true);
    assert.equal(detectedViaBin.path, exePath);

    // 场景 2：PATH 直接指向 winc 根目录
    const detectedDirect = detectWincExeFromPath({
      env: { PATH: wincDir },
      isWindowsPlatform: true,
    });
    assert.equal(detectedDirect.found, true);
    assert.equal(detectedDirect.path, exePath);

    // 场景 3：未找到
    const notFound = detectWincExeFromPath({
      env: { PATH: join(root, 'missing-dir') },
      isWindowsPlatform: true,
    });
    assert.equal(notFound.found, false);
    assert.equal(notFound.path, '');

    // 校验启动参数与 detached + unref 调用
    const spawnCalls = [];
    let unrefCalled = false;
    const launchRes = await launchWincProject(`"${exePath}"`, projDir, {
      spawnImpl(cmd, args, opts) {
        spawnCalls.push({ cmd, args, opts });
        return {
          once(event, listener) {
            if (event === 'spawn') {
              queueMicrotask(() => listener());
            }
            return this;
          },
          unref() {
            unrefCalled = true;
          },
        };
      },
    });
    assert.equal(launchRes.exePath, exePath);
    assert.equal(launchRes.projectPath, projDir);
    assert.equal(unrefCalled, true);
    assert.equal(spawnCalls.length, 1);
    assert.equal(spawnCalls[0].cmd, exePath);
    assert.deepEqual(spawnCalls[0].args, [projDir]);
    assert.equal(spawnCalls[0].opts.detached, true);
    assert.equal(spawnCalls[0].opts.stdio, 'ignore');

    await assert.rejects(() => launchWincProject(join(root, 'no-such.exe'), projDir), /不存在/);
    await assert.rejects(() => launchWincProject(exePath, join(root, 'no-such-proj')), /项目目录不存在/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('WorkspaceService & CdpWorkspaceBridge: OPEN_WITH_WINC 按会话/项目解析路径并调用 Winc', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-winc-bridge-'));
  try {
    const geminiDir = join(root, 'gemini');
    const projectsDir = join(geminiDir, 'config', 'projects');
    const agyDir = join(geminiDir, 'antigravity');
    const targetProjectDir = join(root, 'projects', 'kp_web_wxa');
    mkdirSync(projectsDir, { recursive: true });
    mkdirSync(agyDir, { recursive: true });
    mkdirSync(targetProjectDir, { recursive: true });

    writeFileSync(
      join(projectsDir, 'proj-wxa.json'),
      JSON.stringify({
        id: 'proj-wxa',
        name: 'kp_web_wxa',
        projectResources: {
          resources: [{ gitFolder: { folderUri: `file:///${targetProjectDir.replace(/\\/g, '/')}` } }],
        },
      })
    );

    const dbPath = join(agyDir, 'conversation_summaries.db');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY,
        title TEXT,
        preview TEXT,
        project_id TEXT,
        parent_conversation_id TEXT,
        status TEXT,
        not_fully_idle INTEGER,
        last_modified_time TEXT
      );
      INSERT INTO conversation_summaries (conversation_id, title, preview, project_id, parent_conversation_id, status, not_fully_idle, last_modified_time)
      VALUES ('conv-wxa-1', 'Test Conv', '', 'proj-wxa', '', 'CASCADE_RUN_STATUS_IDLE', 0, '2026-12-08T10:00:00Z');
    `);
    db.close();

    const service = new WorkspaceService({
      geminiDir,
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [],
    });

    const byConv = await service.resolveProjectFolderForSession({ conversationId: 'conv-wxa-1' });
    assert.ok(byConv);
    assert.equal(byConv.projectId, 'proj-wxa');
    assert.equal(byConv.folderPath.toLowerCase(), targetProjectDir.toLowerCase());

    const byUnassigned = await service.resolveProjectFolderForSession({ projectId: UNASSIGNED_PROJECT_ID });
    assert.equal(byUnassigned, null);

    let prefs = { ...DEFAULT_WORKSPACE_PREFS };
    const responses = [];
    const launches = [];
    const fakeCdp = {
      async send() {
        return {};
      },
      async evaluateIsolated(expr) {
        const prefix = 'globalThis.__GRAVITYBOX_WORKSPACE_V1__?.onBridgeResponse?.(';
        if (expr.startsWith(prefix) && expr.endsWith(')')) {
          responses.push(JSON.parse(expr.slice(prefix.length, -1)));
        }
      },
    };
    const bridge = new CdpWorkspaceBridge({
      workspaceService: service,
      getPrefs: () => ({ ...prefs }),
      savePrefs: async (patch) => {
        assertValidWincPrefsPatch(patch, prefs);
        prefs = normalizeWorkspacePrefs({ ...prefs, ...patch });
        return { ...prefs };
      },
      getLocale: () => 'zh-Hans',
      launchWincImpl: async (exePath, projectPath) => {
        launches.push({ exePath, projectPath });
        return { exePath, projectPath };
      },
    });

    await bridge.attachToTarget('t-winc', fakeCdp, () => 99);

    // 未启用时拒绝
    bridge.handleRawBindingPayload(
      't-winc',
      JSON.stringify({ reqId: 'w-1', action: 'OPEN_WITH_WINC', payload: { conversationId: 'conv-wxa-1' } })
    );
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(responses[0].reqId, 'w-1');
    assert.equal(responses[0].ok, false);

    // 尝试不带路径开启时拒绝
    bridge.handleRawBindingPayload(
      't-winc',
      JSON.stringify({ reqId: 'w-2', action: 'SAVE_PREFS', payload: { wincOpenEnabled: true } })
    );
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(responses[1].reqId, 'w-2');
    assert.equal(responses[1].ok, false);

    // 正常启用并调用 OPEN_WITH_WINC
    prefs = normalizeWorkspacePrefs({
      ...prefs,
      wincOpenEnabled: true,
      wincExePath: 'D:\\Program Files\\winc\\winc.exe',
    });
    bridge.handleRawBindingPayload(
      't-winc',
      JSON.stringify({ reqId: 'w-3', action: 'OPEN_WITH_WINC', payload: { conversationId: 'conv-wxa-1' } })
    );
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(responses[2].reqId, 'w-3');
    assert.equal(responses[2].ok, true);
    assert.equal(launches.length, 1);
    assert.equal(launches[0].exePath, 'D:\\Program Files\\winc\\winc.exe');
    assert.equal(launches[0].projectPath.toLowerCase(), targetProjectDir.toLowerCase());
    bridge.dispose();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('runtime workspace-manager: 在「打开 IDE」右侧按开关与路径动态注入使用Winc按钮', async () => {
  const bundleSource = await readFile(new URL('../dist/workspace-runtime.js', import.meta.url), 'utf8');

  class MockElement {
    constructor(tagName) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.attributes = new Map();
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
      this.dataset = {};
      this.className = '';
      this.textContent = '';
      this.title = '';
      this.disabled = false;
      this.type = '';
      this.rect = null;
      this.cssVars = new Map();
      this.style = {
        setProperty: (k, v) => {
          this.cssVars.set(k, String(v));
        },
      };
    }
    getBoundingClientRect() {
      return this.rect || { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get firstElementChild() {
      return this.children[0] || null;
    }
    get nextElementSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx >= 0 ? (this.parentElement.children[idx + 1] || null) : null;
    }
    get nextSibling() {
      return this.nextElementSibling;
    }
    setAttribute(k, v) {
      this.attributes.set(k, String(v));
    }
    getAttribute(k) {
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    removeAttribute(k) {
      this.attributes.delete(k);
    }
    hasAttribute(k) {
      return this.attributes.has(k);
    }
    append(...nodes) {
      for (const n of nodes) this.appendChild(n);
    }
    appendChild(node) {
      if (!node) return node;
      node.parentElement = this;
      this.children.push(node);
      return node;
    }
    insertBefore(newNode, refNode) {
      if (!newNode) return newNode;
      newNode.parentElement = this;
      if (!refNode) {
        this.children.push(newNode);
        return newNode;
      }
      const idx = this.children.indexOf(refNode);
      if (idx === -1) this.children.push(newNode);
      else this.children.splice(idx, 0, newNode);
      return newNode;
    }
    insertAdjacentElement(pos, el) {
      if (pos === 'afterend' && this.parentElement) {
        this.parentElement.insertBefore(el, this.nextElementSibling);
      }
      return el;
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    replaceChildren(...nodes) {
      for (const c of this.children) c.parentElement = null;
      this.children = [];
      this.append(...nodes);
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    click() {
      const list = this.listeners.get('click') || [];
      for (const fn of list) fn({ stopPropagation() {}, preventDefault() {}, target: this });
    }
    matches(selector) {
      const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        const attrMatch = part.match(/^\[([^=\]]+)="([^"]*)"\]$/);
        if (attrMatch && this.getAttribute(attrMatch[1]) === attrMatch[2]) return true;
        const bareAttrMatch = part.match(/^\[([^=\]]+)\]$/);
        if (bareAttrMatch && this.attributes.has(bareAttrMatch[1])) return true;
        if (part.includes(' ')) {
          const tokens = part.split(/\s+/);
          const last = tokens[tokens.length - 1];
          if (last && this.matches(last)) {
            let cur = this.parentElement;
            let matchedAnc = true;
            for (let i = tokens.length - 2; i >= 0; i--) {
              while (cur && !cur.matches(tokens[i])) cur = cur.parentElement;
              if (!cur) { matchedAnc = false; break; }
              cur = cur.parentElement;
            }
            if (matchedAnc) return true;
          }
          continue;
        }
        if (part.startsWith('.') && this.className.split(/\s+/).includes(part.slice(1))) return true;
        if (part.toLowerCase() === this.tagName.toLowerCase()) return true;
      }
      return false;
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  const doc = {
    hidden: false,
    documentElement: new MockElement('html'),
    head: new MockElement('head'),
    body: new MockElement('body'),
    createElement(tag) {
      return new MockElement(tag);
    },
    getElementById(id) {
      return this.documentElement.querySelectorAll('style').find((el) => el.id === id) || null;
    },
    querySelectorAll(sel) {
      return this.documentElement.querySelectorAll(sel);
    },
    querySelector(sel) {
      return this.documentElement.querySelector(sel);
    },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement.append(doc.head, doc.body);

  const paneView = new MockElement('div');
  paneView.setAttribute('data-testid', 'conversation-view');
  paneView.setAttribute('data-cascade-id', 'conv-dom-123');
  const toolbarCluster = new MockElement('div');
  const openIdeBtn = new MockElement('button');
  openIdeBtn.setAttribute('data-testid', 'open-editor-single');
  openIdeBtn.textContent = '打开 IDE';
  const sidePanelBtn = new MockElement('button');
  sidePanelBtn.setAttribute('data-testid', 'side-panel-toggle');
  toolbarCluster.append(openIdeBtn, sidePanelBtn);
  paneView.append(toolbarCluster);
  doc.body.append(paneView);

  const bridgeCalls = [];
  const sandbox = {
    document: doc,
    location: {
      href: 'https://127.0.0.1:50421/c/conv-dom-123?project=proj-dom-1',
      origin: 'https://127.0.0.1:50421',
      pathname: '/c/conv-dom-123',
      search: '?project=proj-dom-1',
    },
    URL,
    Set,
    Map,
    Array,
    Object,
    Date,
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' }),
    window: null,
    __GRAVITYBOX_WORKSPACE_BOOT__: {
      runtimeId: 'test-winc-dom',
      locale: 'zh-Hans',
      prefs: {
        ...DEFAULT_WORKSPACE_PREFS,
        threeColumnEnabled: false,
        wincOpenEnabled: false,
        wincExePath: '',
      },
    },
    __gravityboxWorkspaceBridge(raw) {
      const parsed = JSON.parse(raw);
      bridgeCalls.push(parsed);
      if (parsed.action === 'WORKSPACE_INIT') {
        sandbox.__GRAVITYBOX_WORKSPACE_V1__.onBridgeResponse({
          reqId: parsed.reqId,
          ok: true,
          data: { prefs: sandbox.__GRAVITYBOX_WORKSPACE_BOOT__.prefs, locale: 'zh-Hans', projects: [] },
        });
      } else if (parsed.action === 'OPEN_WITH_WINC') {
        sandbox.__GRAVITYBOX_WORKSPACE_V1__.onBridgeResponse({
          reqId: parsed.reqId,
          ok: true,
          data: { projectPath: 'D:\\kp-projects\\kp_web_wxa' },
        });
      }
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  runInNewContext(bundleSource, sandbox, { filename: 'workspace-runtime-winc-dom.js' });
  const mgr = sandbox.__GRAVITYBOX_WORKSPACE_V1__;
  assert.ok(mgr);

  // 默认关闭时不显示按钮
  assert.equal(toolbarCluster.children.length, 2);
  assert.equal(doc.querySelectorAll('[data-gb-winc-open-btn="true"]').length, 0);

  // 开启且指定路径后，紧跟在「打开 IDE」右侧插入按钮
  mgr.setPrefs({
    ...DEFAULT_WORKSPACE_PREFS,
    threeColumnEnabled: false,
    wincOpenEnabled: true,
    wincExePath: 'D:\\Tools\\winc\\winc.exe',
  });
  assert.equal(toolbarCluster.children.length, 3);
  assert.equal(toolbarCluster.children[0], openIdeBtn);
  const wincBtn = toolbarCluster.children[1];
  assert.equal(wincBtn.getAttribute('data-gb-winc-open-btn'), 'true');
  assert.equal(wincBtn.getAttribute('data-gravitybox-protect'), 'true');
  assert.equal(wincBtn.textContent, '使用Winc打开');
  assert.equal(wincBtn.title, '在Winc编辑器中打开');
  assert.equal(wincBtn.getAttribute('aria-label'), '在Winc编辑器中打开');
  assert.equal(toolbarCluster.children[2], sidePanelBtn);

  // 点击按钮应通过 bridge 传递 conversationId 和 projectId
  wincBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  const openCall = bridgeCalls.find((c) => c.action === 'OPEN_WITH_WINC');
  assert.ok(openCall);
  assert.equal(openCall.payload.conversationId, 'conv-dom-123');
  assert.equal(openCall.payload.projectId, 'proj-dom-1');

  // 关闭后应移除按钮
  mgr.setPrefs({
    ...DEFAULT_WORKSPACE_PREFS,
    wincOpenEnabled: false,
    wincExePath: 'D:\\Tools\\winc\\winc.exe',
  });
  assert.equal(toolbarCluster.children.length, 2);
  assert.equal(doc.querySelectorAll('[data-gb-winc-open-btn="true"]').length, 0);
  mgr.dispose();
});

test('workspace-service: 项目失效检测、同名区分、自建绕过同名限制、重定位、对话无损迁移与3种删除策略', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-ws-proj-mgmt-'));
  try {
    const projDir = join(root, 'config', 'projects');
    const dbDir = join(root, 'antigravity');
    const dirA = join(root, 'repos', 'team-a', 'shared-app');
    const dirB = join(root, 'repos', 'team-b', 'shared-app');
    const dirRelocated = join(root, 'repos', 'team-a', 'shared-app-moved');
    const dirMissing = join(root, 'repos', 'gone', 'missing-app');
    mkdirSync(projDir, { recursive: true });
    mkdirSync(dbDir, { recursive: true });
    mkdirSync(dirA, { recursive: true });
    mkdirSync(dirB, { recursive: true });
    mkdirSync(dirRelocated, { recursive: true });

    const dbPath = join(dbDir, 'conversation_summaries.db');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY,
        title TEXT,
        preview TEXT,
        project_id TEXT,
        workspace_uris TEXT,
        status TEXT,
        not_fully_idle INTEGER DEFAULT 0,
        parent_conversation_id TEXT DEFAULT '',
        last_modified_time TEXT,
        raw_summary BLOB
      );
      CREATE VIRTUAL TABLE conversations_fts USING fts5(conversation_id UNINDEXED, title, archived UNINDEXED);
    `);

    const uriA = pathToFileURL(dirA).toString();
    const rawWsA = Buffer.concat([
      ProtobufWriter.encodeString(1, uriA),
      ProtobufWriter.encodeString(2, uriA),
      ProtobufWriter.encodeString(4, 'main'),
    ]);
    const rawMetaA = Buffer.concat([
      ProtobufWriter.encodeLengthDelimited(1, rawWsA),
      ProtobufWriter.encodeString(7, uriA),
      ProtobufWriter.encodeString(18, 'proj-a'),
    ]);
    const rawSummaryA = Buffer.concat([
      ProtobufWriter.encodeString(1, 'Chat In A'),
      ProtobufWriter.encodeVarintField(2, 12),
      ProtobufWriter.encodeLengthDelimited(9, rawWsA),
      ProtobufWriter.encodeLengthDelimited(17, rawMetaA),
    ]);

    const ins = db.prepare(`
      INSERT INTO conversation_summaries
      (conversation_id, title, preview, project_id, workspace_uris, status, not_fully_idle, parent_conversation_id, last_modified_time, raw_summary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    ins.run('conv-a-1', 'Chat In A', 'p1', 'proj-a', JSON.stringify([uriA]), 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-08T01:00:00Z', rawSummaryA);
    ins.run('conv-a-child', 'Child In A', 'c1', 'proj-a', JSON.stringify([uriA]), 'CASCADE_RUN_STATUS_IDLE', 0, 'conv-a-1', '2026-12-08T01:01:00Z', null);
    ins.run('conv-run-m', 'Running In Missing', 'r1', 'proj-missing', JSON.stringify([pathToFileURL(dirMissing).toString()]), 'CASCADE_RUN_STATUS_RUNNING', 1, '', '2026-12-08T02:00:00Z', null);
    db.close();

    writeFileSync(
      join(projDir, 'proj-a.json'),
      JSON.stringify({
        id: 'proj-a',
        name: 'shared-app',
        projectResources: { resources: [{ folderUri: uriA }] },
      })
    );
    writeFileSync(
      join(projDir, 'proj-missing.json'),
      JSON.stringify({
        id: 'proj-missing',
        name: 'missing-app',
        projectResources: { resources: [{ folderUri: pathToFileURL(dirMissing).toString() }] },
      })
    );

    const expectedLsExe = resolveBundleLayout(applicationTarget().appPath).languageServerPath;
    const rpcCalls = [];
    const service = new WorkspaceService({
      geminiDir: root,
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [
        {
          pid: 34567,
          exePath: expectedLsExe,
          cmdLine: `"${expectedLsExe}"`,
          ports: [54420],
          csrfToken: 'test-csrf',
        },
      ],
      rpcFetchImpl: async (_proto, _port, path, _csrf, body) => {
        const req = JSON.parse(body || '{}');
        rpcCalls.push({ path, req });
        if (path.endsWith('/GetAllCascadeTrajectories')) {
          return { trajectorySummaries: {} };
        }
        if (path.endsWith('/CreateProject')) {
          throw new Error('HTTP 409: {"code":"already_exists","message":"project with name already exists"}');
        }
        if (path.endsWith('/UpdateProject')) {
          return {};
        }
        if (path.endsWith('/DeleteProject')) {
          return {};
        }
        throw new Error(`Unexpected path: ${path}`);
      },
    });

    // 1. 路径存在性与无效路径检测
    const initial = await service.listProjects();
    const projA = initial.find((p) => p.id === 'proj-a');
    const projMissing = initial.find((p) => p.id === 'proj-missing');
    assert.equal(projA.folderExists, true);
    assert.equal(projA.disambiguateLabel, '');
    assert.equal(projMissing.folderExists, false);

    // 2. 自建项目：同路径拦截，同名不同路径自动绕过 409 并生成可区分标签
    await assert.rejects(() => service.createProject({ folderPath: dirA }), /已存在/);
    const createdB = await service.createProject({ folderPath: dirB });
    assert.equal(createdB.project.name, 'shared-app');
    assert.equal(createdB.project.folderExists, true);
    const afterCreateA = createdB.projects.find((p) => p.id === 'proj-a');
    assert.equal(afterCreateA.disambiguateLabel, 'team-a');
    assert.equal(createdB.project.disambiguateLabel, 'team-b');

    // 3. 批量迁移对话到新建的同名项目 B（同时更新 raw_summary 与子会话）
    const migRes = await service.moveConversations({
      conversationIds: ['conv-a-1'],
      targetProjectId: createdB.project.id,
    });
    assert.equal(migRes.movedCount, 2);
    assert.equal(migRes.needsReloadHint, true);

    const dbVerify = new DatabaseSync(dbPath, { readOnly: true });
    const rowAfterMig = dbVerify.prepare('SELECT project_id, workspace_uris, raw_summary FROM conversation_summaries WHERE conversation_id = ?').get('conv-a-1');
    const childAfterMig = dbVerify.prepare('SELECT project_id FROM conversation_summaries WHERE conversation_id = ?').get('conv-a-child');
    dbVerify.close();
    const uriB = pathToFileURL(dirB).toString();
    assert.equal(rowAfterMig.project_id, createdB.project.id);
    assert.equal(childAfterMig.project_id, createdB.project.id);
    assert.equal(rowAfterMig.workspace_uris, JSON.stringify([uriB]));

    // 验证 raw_summary 无损改写：标题 f1=Chat In A 和 f2=12 保留，f17.f18 变为 B 的 id，f17.f7 变为 uriB
    const rawBuf = Buffer.from(rowAfterMig.raw_summary);
    assert.equal(ProtobufReader.findString(rawBuf, 1), 'Chat In A');
    assert.equal(ProtobufReader.findVarint(rawBuf, 2), 12);
    const metaBuf = ProtobufReader.findField(rawBuf, 17);
    assert.equal(ProtobufReader.findString(metaBuf, 18), createdB.project.id);
    assert.equal(ProtobufReader.findString(metaBuf, 7), uriB);

    // 4. 重定位项目 A 的路径并重命名
    const updRes = await service.updateProject({
      projectId: 'proj-a',
      name: 'shared-app-renamed',
      folderPath: dirRelocated,
    });
    assert.equal(updRes.project.name, 'shared-app-renamed');
    assert.equal(updRes.project.primaryFolder.toLowerCase(), dirRelocated.toLowerCase());

    // 5. 删除项目：mode=delete_conversations 遇到运行中对话应拦截
    await assert.rejects(
      () => service.deleteProject({ projectId: 'proj-missing', mode: 'delete_conversations' }),
      /正在运行/
    );

    // mode=move_to_unassigned 删除 proj-missing，对话进入无项目，且绝不调用 DeleteProject RPC
    const rpcCountBeforeDel = rpcCalls.filter((c) => c.path.endsWith('/DeleteProject')).length;
    const delUnassigned = await service.deleteProject({
      projectId: 'proj-missing',
      mode: 'move_to_unassigned',
    });
    assert.equal(delUnassigned.affectedConversations, 1);
    assert.equal(existsSync(join(projDir, 'proj-missing.json')), false);
    assert.equal(rpcCalls.filter((c) => c.path.endsWith('/DeleteProject')).length, rpcCountBeforeDel);

    const unassignedPage = await service.listConversationsPage({ projectId: UNASSIGNED_PROJECT_ID });
    assert.equal(unassignedPage.conversations.some((c) => c.id === 'conv-run-m'), true);

    // mode=move_to_project 删除 createdB 并把对话迁到 proj-a
    const delMove = await service.deleteProject({
      projectId: createdB.project.id,
      mode: 'move_to_project',
      targetProjectId: 'proj-a',
    });
    assert.equal(delMove.affectedConversations, 2);
    assert.equal(delMove.needsReloadHint, true);
    assert.equal(existsSync(join(projDir, `${createdB.project.id}.json`)), false);
    const aPage = await service.listConversationsPage({ projectId: 'proj-a' });
    assert.deepEqual(aPage.conversations.map((c) => c.id), ['conv-a-1']);

    // 将 conv-a-1 标记空闲后测试 mode=delete_conversations 触发 DeleteProject RPC 并清理数据库
    const delPurge = await service.deleteProject({
      projectId: 'proj-a',
      mode: 'delete_conversations',
    });
    assert.equal(delPurge.affectedConversations, 2);
    assert.equal(existsSync(join(projDir, 'proj-a.json')), false);
    assert.equal(rpcCalls.some((c) => c.path.endsWith('/DeleteProject') && c.req.id === 'proj-a'), true);

    // 边界检查：rewriteRawSummaryProject 对空值或损坏数据安全返回
    assert.equal(rewriteRawSummaryProject(null, 'p', ''), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('runtime workspace-manager: 失效警示、重名区分、悬浮菜单、自建弹窗与删除三选一 DOM 交互', async () => {
  const bundleSource = await readFile(new URL('../dist/workspace-runtime.js', import.meta.url), 'utf8');
  class MockElement {
    constructor(tagName) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.attributes = new Map();
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
      this.dataset = {};
      this.className = '';
      this.textContent = '';
      this.title = '';
      this.value = '';
      this.checked = false;
      this.disabled = false;
      this.type = '';
      this.rect = null;
      this.cssVars = new Map();
      this.style = {
        setProperty: (k, v) => {
          this.cssVars.set(k, String(v));
        },
      };
    }
    getBoundingClientRect() {
      return this.rect || { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get firstElementChild() { return this.children[0] || null; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    removeAttribute(k) { this.attributes.delete(k); }
    append(...nodes) { for (const n of nodes) this.appendChild(n); }
    appendChild(node) { if (!node) return node; node.parentElement = this; this.children.push(node); return node; }
    insertBefore(newNode, refNode) {
      if (!newNode) return newNode;
      newNode.parentElement = this;
      const idx = refNode ? this.children.indexOf(refNode) : -1;
      if (idx === -1) this.children.push(newNode);
      else this.children.splice(idx, 0, newNode);
      return newNode;
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    replaceChildren(...nodes) { for (const c of this.children) c.parentElement = null; this.children = []; this.append(...nodes); }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    click() {
      for (const fn of (this.listeners.get('click') || [])) fn({ stopPropagation() {}, preventDefault() {}, target: this });
    }
    matches(selector) {
      const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        const attrMatch = part.match(/^\[([^=\]]+)="([^"]*)"\]$/);
        if (attrMatch && this.getAttribute(attrMatch[1]) === attrMatch[2]) return true;
        const bareAttrMatch = part.match(/^\[([^=\]]+)\]$/);
        if (bareAttrMatch && this.attributes.has(bareAttrMatch[1])) return true;
        if (part.includes(' ')) {
          const tokens = part.split(/\s+/);
          const last = tokens[tokens.length - 1];
          if (last && this.matches(last)) {
            let cur = this.parentElement;
            let matchedAnc = true;
            for (let i = tokens.length - 2; i >= 0; i--) {
              while (cur && !cur.matches(tokens[i])) cur = cur.parentElement;
              if (!cur) { matchedAnc = false; break; }
              cur = cur.parentElement;
            }
            if (matchedAnc) return true;
          }
          continue;
        }
        if (part.startsWith('.') && this.className.split(/\s+/).includes(part.slice(1))) return true;
        if (part.toLowerCase() === this.tagName.toLowerCase()) return true;
      }
      return false;
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  }

  const doc = {
    hidden: false,
    documentElement: new MockElement('html'),
    head: new MockElement('head'),
    body: new MockElement('body'),
    createElement(tag) { return new MockElement(tag); },
    getElementById(id) { return this.documentElement.querySelectorAll('style').find((el) => el.id === id) || null; },
    querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
    querySelector(sel) { return this.documentElement.querySelector(sel); },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement.append(doc.head, doc.body);
  const split = new MockElement('div');
  split.setAttribute('data-testid', 'sidebar-split');
  doc.body.append(split);

  const initialProjects = [
    {
      id: 'p1',
      projectIds: ['p1'],
      name: 'dup-proj',
      folderPaths: ['D:\\old\\dup-proj'],
      primaryFolder: 'D:\\old\\dup-proj',
      folderExists: false,
      disambiguateLabel: 'old',
      conversationCount: 2,
      mtimeMs: 100,
      lastConversationTimeMs: 200,
      isVirtualUnassigned: false,
    },
    {
      id: 'p2',
      projectIds: ['p2'],
      name: 'dup-proj',
      folderPaths: ['E:\\new\\dup-proj'],
      primaryFolder: 'E:\\new\\dup-proj',
      folderExists: true,
      disambiguateLabel: 'new',
      conversationCount: 0,
      mtimeMs: 90,
      lastConversationTimeMs: 0,
      isVirtualUnassigned: false,
    },
    {
      id: UNASSIGNED_PROJECT_ID,
      projectIds: [UNASSIGNED_PROJECT_ID],
      name: UNASSIGNED_PROJECT_ID,
      folderPaths: [],
      primaryFolder: '',
      folderExists: true,
      disambiguateLabel: '',
      conversationCount: 0,
      mtimeMs: 0,
      lastConversationTimeMs: 0,
      isVirtualUnassigned: true,
    },
  ];

  const bridgeCalls = [];
  const sandbox = {
    document: doc,
    location: { href: 'https://127.0.0.1:50421/', origin: 'https://127.0.0.1:50421', pathname: '/', search: '' },
    URL,
    Set,
    Map,
    Array,
    Object,
    Date,
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' }),
    window: null,
    __GRAVITYBOX_WORKSPACE_BOOT__: {
      runtimeId: 'test-proj-ui',
      locale: 'zh-Hans',
      prefs: { ...DEFAULT_WORKSPACE_PREFS, threeColumnEnabled: true },
    },
    __gravityboxWorkspaceBridge(raw) {
      const parsed = JSON.parse(raw);
      bridgeCalls.push(parsed);
      const reply = (data) =>
        sandbox.__GRAVITYBOX_WORKSPACE_V1__.onBridgeResponse({ reqId: parsed.reqId, ok: true, data });
      if (parsed.action === 'WORKSPACE_INIT') {
        reply({ prefs: sandbox.__GRAVITYBOX_WORKSPACE_BOOT__.prefs, locale: 'zh-Hans', projects: initialProjects });
      } else if (parsed.action === 'LIST_CONVERSATIONS') {
        reply({ projectId: parsed.payload.projectId, conversations: [], nextPageToken: '', autoSelectedConversationId: null });
      } else if (parsed.action === 'PICK_FOLDER') {
        reply({ folderPath: 'F:\\work\\fresh-proj' });
      } else if (parsed.action === 'CREATE_PROJECT') {
        const created = {
          id: 'p3',
          projectIds: ['p3'],
          name: parsed.payload.name || 'fresh-proj',
          folderPaths: [parsed.payload.folderPath],
          primaryFolder: parsed.payload.folderPath,
          folderExists: true,
          disambiguateLabel: '',
          conversationCount: 0,
          mtimeMs: 300,
          lastConversationTimeMs: 0,
          isVirtualUnassigned: false,
        };
        reply({ project: created, projects: [created, ...initialProjects] });
      } else if (parsed.action === 'DELETE_PROJECT') {
        reply({
          deletedProjectId: parsed.payload.projectId,
          affectedConversations: 2,
          needsReloadHint: parsed.payload.mode === 'move_to_project',
          projects: initialProjects.filter((p) => p.id !== parsed.payload.projectId),
        });
      }
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  runInNewContext(bundleSource, sandbox, { filename: 'workspace-runtime-proj-mgmt.js' });
  await new Promise((r) => setTimeout(r, 30));

  // 验证失效项目警示徽章与重名区分后缀
  const warnBadges = doc.querySelectorAll('.gb-ws-project-warn');
  assert.equal(warnBadges.length, 1);
  const disambigEls = doc.querySelectorAll('.gb-ws-project-disambig').map((e) => e.textContent);
  assert.deepEqual(disambigEls, ['old', 'new']);

  // 验证新建项目弹窗：浏览目录并提交创建
  const addBtn = doc.querySelector('[data-gb-add-project-btn="true"]');
  addBtn.click();
  const createModal = doc.querySelector('[data-gb-modal="create-project"]');
  assert.ok(createModal);
  const browseBtn = createModal.querySelector('.gb-ws-path-row .gb-ws-secondary-btn');
  browseBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  const folderInput = createModal.querySelector('[data-gb-create-folder-input="true"]');
  assert.equal(folderInput.value, 'F:\\work\\fresh-proj');
  createModal.querySelector('[data-gb-modal-submit="true"]').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(bridgeCalls.some((c) => c.action === 'CREATE_PROJECT' && c.payload.folderPath === 'F:\\work\\fresh-proj'));

  // 验证点击项目 ⋯ 按钮弹出菜单定位紧贴按钮坐标（绝不飞到 8px 左上角），且删除弹窗默认隐藏目标下拉框
  const moreBtns = doc.querySelectorAll('[data-gb-project-more="true"]');
  const targetMore = moreBtns[1] || moreBtns[0];
  targetMore.rect = { left: 190, right: 212, top: 420, bottom: 442, width: 22, height: 22 };
  targetMore.click();
  assert.equal(doc.documentElement.cssVars.get('--gb-ws-menu-left'), '216px');
  assert.equal(doc.documentElement.cssVars.get('--gb-ws-menu-top'), '420px');
  assert.equal(targetMore.isConnected, true);

  const delAction = doc.querySelector('[data-gb-menu-action="delete"]');
  assert.ok(delAction);
  delAction.click();
  const delModal = doc.querySelector('[data-gb-modal="delete-project"]');
  assert.ok(delModal);
  const infoText = delModal.querySelector('.gb-ws-info-box').textContent;
  assert.ok(infoText.includes('待删除项目：'));
  const targetWrap = delModal.querySelector('[data-gb-delete-target-wrap="true"]');
  assert.ok(targetWrap.className.includes('is-hidden'));

  // 切换到“迁移到其他项目”后才显示目标项目下拉框，切回后再次隐藏
  const moveRadio = delModal.querySelectorAll('input').find((el) => el.value === 'move_to_project');
  assert.ok(moveRadio);
  moveRadio.checked = true;
  for (const fn of (moveRadio.listeners.get('change') || [])) fn({ target: moveRadio });
  assert.equal(targetWrap.className.includes('is-hidden'), false);
  const unassignedRadio = delModal.querySelectorAll('input').find((el) => el.value === 'move_to_unassigned');
  unassignedRadio.checked = true;
  for (const fn of (unassignedRadio.listeners.get('change') || [])) fn({ target: unassignedRadio });
  assert.ok(targetWrap.className.includes('is-hidden'));

  delModal.querySelector('[data-gb-modal-submit="true"]').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(bridgeCalls.some((c) => c.action === 'DELETE_PROJECT' && c.payload.mode === 'move_to_unassigned'));

  sandbox.__GRAVITYBOX_WORKSPACE_V1__.dispose();
});
test('runtime workspace-manager: 存在置顶会话时新建会话绝不跑到置顶会话上面', async () => {
  const bundleSource = await readFile(new URL('../dist/workspace-runtime.js', import.meta.url), 'utf8');
  class MockElement {
    constructor(tagName) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.attributes = new Map();
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
      this.dataset = {};
      this.className = '';
      this.textContent = '';
      this.title = '';
      this.value = '';
      this.disabled = false;
      this.type = '';
      this.style = { setProperty() {} };
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get firstElementChild() { return this.children[0] || null; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    removeAttribute(k) { this.attributes.delete(k); }
    append(...nodes) { for (const n of nodes) this.appendChild(n); }
    appendChild(node) { if (!node) return node; node.parentElement = this; this.children.push(node); return node; }
    insertBefore(newNode, refNode) {
      if (!newNode) return newNode;
      newNode.parentElement = this;
      const idx = refNode ? this.children.indexOf(refNode) : -1;
      if (idx === -1) this.children.push(newNode);
      else this.children.splice(idx, 0, newNode);
      return newNode;
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    replaceChildren(...nodes) { for (const c of this.children) c.parentElement = null; this.children = []; this.append(...nodes); }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    click() {
      for (const fn of (this.listeners.get('click') || [])) fn({ stopPropagation() {}, preventDefault() {}, target: this });
    }
    matches(selector) {
      const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        const attrMatch = part.match(/^\[([^=\]]+)="([^"]*)"\]$/);
        if (attrMatch && this.getAttribute(attrMatch[1]) === attrMatch[2]) return true;
        const bareAttrMatch = part.match(/^\[([^=\]]+)\]$/);
        if (bareAttrMatch && this.attributes.has(bareAttrMatch[1])) return true;
        if (part.startsWith('.') && this.className.split(/\s+/).includes(part.slice(1))) return true;
        if (part.toLowerCase() === this.tagName.toLowerCase()) return true;
      }
      return false;
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  }

  const doc = {
    hidden: false,
    documentElement: new MockElement('html'),
    head: new MockElement('head'),
    body: new MockElement('body'),
    createElement(tag) { return new MockElement(tag); },
    getElementById(id) { return this.documentElement.querySelectorAll('style').find((el) => el.id === id) || null; },
    querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
    querySelector(sel) { return this.documentElement.querySelector(sel); },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement.append(doc.head, doc.body);
  const split = new MockElement('div');
  split.setAttribute('data-testid', 'sidebar-split');
  doc.body.append(split);

  const initialConvs = [
    {
      id: 'c-pinned',
      projectId: 'p1',
      title: '置顶会话',
      summary: '',
      runState: 'RUN_STATE_IDLE',
      isRunning: false,
      pinned: true,
      starred: false,
      archived: false,
      createTime: '2026-12-08T01:00:00Z',
      updateTime: '2026-12-08T01:00:00Z',
      updateTimeMs: Date.parse('2026-12-08T01:00:00Z'),
    },
    {
      id: 'c-old',
      projectId: 'p1',
      title: '普通历史',
      summary: '',
      runState: 'RUN_STATE_IDLE',
      isRunning: false,
      pinned: false,
      starred: false,
      archived: false,
      createTime: '2026-12-08T02:00:00Z',
      updateTime: '2026-12-08T02:00:00Z',
      updateTimeMs: Date.parse('2026-12-08T02:00:00Z'),
    },
  ];

  const sandbox = {
    document: doc,
    location: { href: 'https://127.0.0.1:50421/', origin: 'https://127.0.0.1:50421', pathname: '/', search: '' },
    URL,
    Set,
    Map,
    Array,
    Object,
    Date,
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' }),
    window: null,
    __GRAVITYBOX_WORKSPACE_BOOT__: {
      runtimeId: 'test-pin-order',
      locale: 'zh-Hans',
      prefs: { ...DEFAULT_WORKSPACE_PREFS, threeColumnEnabled: true },
    },
    __gravityboxWorkspaceBridge(raw) {
      const parsed = JSON.parse(raw);
      const reply = (data) =>
        sandbox.__GRAVITYBOX_WORKSPACE_V1__.onBridgeResponse({ reqId: parsed.reqId, ok: true, data });
      if (parsed.action === 'WORKSPACE_INIT') {
        reply({
          prefs: sandbox.__GRAVITYBOX_WORKSPACE_BOOT__.prefs,
          locale: 'zh-Hans',
          projects: [
            {
              id: 'p1',
              projectIds: ['p1'],
              name: 'Proj 1',
              folderPaths: ['D:\\p1'],
              primaryFolder: 'D:\\p1',
              folderExists: true,
              disambiguateLabel: '',
              conversationCount: 2,
              mtimeMs: 100,
              lastConversationTimeMs: 200,
              isVirtualUnassigned: false,
            },
          ],
        });
      } else if (parsed.action === 'LIST_CONVERSATIONS') {
        reply({ projectId: 'p1', conversations: initialConvs, nextPageToken: '', autoSelectedConversationId: 'c-pinned' });
      } else if (parsed.action === 'CREATE_CONVERSATION') {
        reply({
          conversation: {
            id: 'c-new-running',
            projectId: 'p1',
            title: '新建进行中会话',
            summary: '',
            runState: 'RUN_STATE_RUNNING',
            isRunning: true,
            pinned: false,
            starred: false,
            archived: false,
            createTime: '2026-12-09T03:00:00Z',
            updateTime: '2026-12-09T03:00:00Z',
            updateTimeMs: Date.parse('2026-12-09T03:00:00Z'),
          },
        });
      }
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  runInNewContext(bundleSource, sandbox, { filename: 'workspace-runtime-pin-order.js' });
  await new Promise((r) => setTimeout(r, 30));

  const newBtn = doc.querySelector('.gb-ws-primary-btn');
  newBtn.click();
  await new Promise((r) => setTimeout(r, 30));

  const renderedTitles = doc.querySelectorAll('.gb-ws-conv-title').map((e) => e.textContent);
  assert.deepEqual(renderedTitles, ['置顶会话', '新建进行中会话', '普通历史']);
  sandbox.__GRAVITYBOX_WORKSPACE_V1__.dispose();
});
test('workspace-service: 重命名会话同步索引及物理删除会话磁盘文件与子智能体清理', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-ws-del-conv-'));
  try {
    const projDir = join(root, 'config', 'projects');
    const agDir = join(root, 'antigravity');
    const convDir = join(agDir, 'conversations');
    const annDir = join(agDir, 'annotations');
    const brainRoot = join(agDir, 'brain');
    const impDir = join(agDir, 'implicit');
    const presDir = join(agDir, 'presence');
    mkdirSync(projDir, { recursive: true });
    mkdirSync(convDir, { recursive: true });
    mkdirSync(annDir, { recursive: true });
    mkdirSync(brainRoot, { recursive: true });
    mkdirSync(impDir, { recursive: true });
    mkdirSync(presDir, { recursive: true });

    const targetId = 'conv-main-1111';
    const childId = 'conv-child-2222';
    const runningId = 'conv-run-3333';
    const otherId = 'conv-keep-4444';

    // 创建对应的物理文件与 brain 目录
    for (const cid of [targetId, childId, runningId, otherId]) {
      writeFileSync(join(convDir, `${cid}.db`), 'sqlite-bytes');
      writeFileSync(join(convDir, `${cid}.db-wal`), 'wal-bytes');
      writeFileSync(join(convDir, `${cid}.db-shm`), 'shm-bytes');
      writeFileSync(join(convDir, `${cid}.pb`), 'pb-bytes');
      writeFileSync(join(annDir, `${cid}.pbtxt`), 'title:"demo"');
      mkdirSync(join(brainRoot, cid), { recursive: true });
      writeFileSync(join(brainRoot, cid, 'task.md'), '# task');
      writeFileSync(join(impDir, `${cid}.pb`), 'imp-bytes');
      writeFileSync(join(presDir, `${cid}.lock`), 'lock');
    }

    const dbPath = join(agDir, 'conversation_summaries.db');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY,
        title TEXT,
        preview TEXT,
        project_id TEXT,
        status TEXT,
        not_fully_idle INTEGER DEFAULT 0,
        parent_conversation_id TEXT DEFAULT '',
        last_modified_time TEXT
      );
      CREATE VIRTUAL TABLE conversations_fts USING fts5(conversation_id UNINDEXED, title, archived UNINDEXED);
      CREATE TABLE conversation_parents (conversation_id TEXT PRIMARY KEY, parent_id TEXT NOT NULL) WITHOUT ROWID;
    `);
    const ins = db.prepare(`
      INSERT INTO conversation_summaries
      (conversation_id, title, preview, project_id, status, not_fully_idle, parent_conversation_id, last_modified_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insFts = db.prepare('INSERT INTO conversations_fts (conversation_id, title, archived) VALUES (?, ?, ?)');
    ins.run(targetId, 'Old Main Title', 'p1', 'proj-1', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-08T01:00:00Z');
    ins.run(childId, 'Subagent Chat', 'p2', 'proj-1', 'CASCADE_RUN_STATUS_IDLE', 0, targetId, '2026-12-08T01:01:00Z');
    ins.run(runningId, 'Running Chat', 'p3', 'proj-1', 'CASCADE_RUN_STATUS_RUNNING', 1, '', '2026-12-08T02:00:00Z');
    ins.run(otherId, 'Keep Chat', 'p4', 'proj-1', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-08T03:00:00Z');
    insFts.run(targetId, 'Old Main Title', 0);
    insFts.run(childId, 'Subagent Chat', 0);
    insFts.run(otherId, 'Keep Chat', 0);
    db.prepare('INSERT INTO conversation_parents (conversation_id, parent_id) VALUES (?, ?)').run(childId, targetId);
    db.close();

    const expectedLsExe = resolveBundleLayout(applicationTarget().appPath).languageServerPath;
    const rpcCalls = [];
    const service = new WorkspaceService({
      geminiDir: root,
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [
        {
          pid: 45678,
          exePath: expectedLsExe,
          cmdLine: `"${expectedLsExe}"`,
          ports: [54421],
          csrfToken: 'test-csrf',
        },
      ],
      rpcFetchImpl: async (_proto, _port, path, _csrf, body) => {
        const req = JSON.parse(body || '{}');
        rpcCalls.push({ path, req });
        if (path.endsWith('/GetAllCascadeTrajectories')) {
          return { trajectorySummaries: {} };
        }
        if (path.endsWith('/UpdateConversation')) {
          return {
            conversation: {
              id: req.conversationId,
              metadata: { projectId: 'proj-1' },
              annotations: req.annotations || {},
              state: { summary: 'p1', runState: 'RUN_STATE_IDLE', updateTime: '2026-12-08T01:05:00Z' },
            },
          };
        }
        if (path.endsWith('/DeleteConversation')) {
          return {};
        }
        throw new Error(`Unexpected path: ${path}`);
      },
    });

    // 1. 重命名校验与同步更新 SQLite 标题
    await assert.rejects(
      () => service.updateConversation({ conversationId: targetId, annotations: { title: '   ' } }),
      /不能为空/
    );
    const renamed = await service.updateConversation({
      conversationId: targetId,
      annotations: { title: 'Renamed Main Chat' },
    });
    assert.equal(renamed.title, 'Renamed Main Chat');
    const dbCheckRename = new DatabaseSync(dbPath, { readOnly: true });
    const renameRow = dbCheckRename.prepare('SELECT title FROM conversation_summaries WHERE conversation_id = ?').get(targetId);
    dbCheckRename.close();
    assert.equal(renameRow.title, 'Renamed Main Chat');

    // 2. 路径穿越与运行中会话删除拦截
    await assert.rejects(() => service.deleteConversation({ conversationId: '../escape' }), /无效的会话 ID/);
    await assert.rejects(() => service.deleteConversation({ conversationId: runningId }), /运行中/);
    assert.equal(existsSync(join(convDir, `${runningId}.db`)), true);

    // 3. 物理删除主会话并连带清理子智能体磁盘文件与所有索引表记录
    const delRes = await service.deleteConversation({ conversationId: targetId });
    assert.equal(delRes.deletedConversationId, targetId);
    assert.deepEqual([...delRes.deletedIds].sort(), [childId, targetId]);
    assert.ok(delRes.removedFilesCount >= 14);

    // RPC 顺序应先删子会话再删主会话
    const delRpcs = rpcCalls.filter((c) => c.path.endsWith('/DeleteConversation')).map((c) => c.req.conversationId);
    assert.deepEqual(delRpcs, [childId, targetId]);

    // 磁盘物理文件与 brain 目录全被移除，无关会话 otherId 保持完好
    for (const cid of [targetId, childId]) {
      assert.equal(existsSync(join(convDir, `${cid}.db`)), false);
      assert.equal(existsSync(join(convDir, `${cid}.db-wal`)), false);
      assert.equal(existsSync(join(convDir, `${cid}.db-shm`)), false);
      assert.equal(existsSync(join(convDir, `${cid}.pb`)), false);
      assert.equal(existsSync(join(annDir, `${cid}.pbtxt`)), false);
      assert.equal(existsSync(join(brainRoot, cid)), false);
      assert.equal(existsSync(join(impDir, `${cid}.pb`)), false);
      assert.equal(existsSync(join(presDir, `${cid}.lock`)), false);
    }
    assert.equal(existsSync(join(convDir, `${otherId}.db`)), true);
    assert.equal(existsSync(join(brainRoot, otherId, 'task.md')), true);

    // SQLite 索引表、FTS 与父子表同步清理完毕
    const dbAfter = new DatabaseSync(dbPath, { readOnly: true });
    const leftMain = dbAfter.prepare('SELECT conversation_id FROM conversation_summaries WHERE conversation_id IN (?, ?)').all(targetId, childId);
    const leftFts = dbAfter.prepare('SELECT conversation_id FROM conversations_fts WHERE conversation_id IN (?, ?)').all(targetId, childId);
    const leftParents = dbAfter.prepare('SELECT conversation_id FROM conversation_parents WHERE conversation_id = ? OR parent_id = ?').all(childId, targetId);
    const keepRow = dbAfter.prepare('SELECT conversation_id FROM conversation_summaries WHERE conversation_id = ?').get(otherId);
    dbAfter.close();
    assert.equal(leftMain.length, 0);
    assert.equal(leftFts.length, 0);
    assert.equal(leftParents.length, 0);
    assert.equal(keepRow.conversation_id, otherId);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('runtime workspace-manager: 会话栏右键菜单支持重命名、迁移与物理删除确认弹窗', async () => {
  const bundleSource = await readFile(new URL('../dist/workspace-runtime.js', import.meta.url), 'utf8');
  class MockElement {
    constructor(tagName) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.attributes = new Map();
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
      this.dataset = {};
      this.className = '';
      this.textContent = '';
      this.title = '';
      this.value = '';
      this.disabled = false;
      this.type = '';
      this.cssVars = new Map();
      this.style = {
        setProperty: (k, v) => {
          this.cssVars.set(k, String(v));
        },
      };
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get firstElementChild() { return this.children[0] || null; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    removeAttribute(k) { this.attributes.delete(k); }
    append(...nodes) { for (const n of nodes) this.appendChild(n); }
    appendChild(node) { if (!node) return node; node.parentElement = this; this.children.push(node); return node; }
    insertBefore(newNode, refNode) {
      if (!newNode) return newNode;
      newNode.parentElement = this;
      const idx = refNode ? this.children.indexOf(refNode) : -1;
      if (idx === -1) this.children.push(newNode);
      else this.children.splice(idx, 0, newNode);
      return newNode;
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    replaceChildren(...nodes) { for (const c of this.children) c.parentElement = null; this.children = []; this.append(...nodes); }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    click() {
      for (const fn of (this.listeners.get('click') || [])) fn({ stopPropagation() {}, preventDefault() {}, target: this });
    }
    dispatchContextMenu(clientX, clientY) {
      for (const fn of (this.listeners.get('contextmenu') || [])) {
        fn({ clientX, clientY, stopPropagation() {}, preventDefault() {}, target: this });
      }
    }
    matches(selector) {
      const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        const attrMatch = part.match(/^\[([^=\]]+)="([^"]*)"\]$/);
        if (attrMatch && this.getAttribute(attrMatch[1]) === attrMatch[2]) return true;
        const bareAttrMatch = part.match(/^\[([^=\]]+)\]$/);
        if (bareAttrMatch && this.attributes.has(bareAttrMatch[1])) return true;
        if (part.startsWith('.') && this.className.split(/\s+/).includes(part.slice(1))) return true;
        if (part.toLowerCase() === this.tagName.toLowerCase()) return true;
      }
      return false;
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  }

  const doc = {
    hidden: false,
    documentElement: new MockElement('html'),
    head: new MockElement('head'),
    body: new MockElement('body'),
    createElement(tag) { return new MockElement(tag); },
    getElementById(id) { return this.documentElement.querySelectorAll('style').find((el) => el.id === id) || null; },
    querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
    querySelector(sel) { return this.documentElement.querySelector(sel); },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement.append(doc.head, doc.body);
  const split = new MockElement('div');
  split.setAttribute('data-testid', 'sidebar-split');
  doc.body.append(split);

  let convList = [
    {
      id: 'c-one',
      projectId: 'p1',
      title: '会话一',
      summary: '',
      runState: 'RUN_STATE_IDLE',
      isRunning: false,
      pinned: false,
      starred: false,
      archived: false,
      createTime: '2026-12-08T02:00:00Z',
      updateTime: '2026-12-08T02:00:00Z',
      updateTimeMs: Date.parse('2026-12-08T02:00:00Z'),
    },
    {
      id: 'c-two',
      projectId: 'p1',
      title: '会话二',
      summary: '',
      runState: 'RUN_STATE_IDLE',
      isRunning: false,
      pinned: false,
      starred: false,
      archived: false,
      createTime: '2026-12-08T01:00:00Z',
      updateTime: '2026-12-08T01:00:00Z',
      updateTimeMs: Date.parse('2026-12-08T01:00:00Z'),
    },
  ];
  const projList = [
    {
      id: 'p1',
      projectIds: ['p1'],
      name: 'Proj 1',
      folderPaths: ['D:\\p1'],
      primaryFolder: 'D:\\p1',
      folderExists: true,
      disambiguateLabel: '',
      conversationCount: 2,
      mtimeMs: 100,
      lastConversationTimeMs: 200,
      isVirtualUnassigned: false,
    },
  ];
  const bridgeCalls = [];

  const sandbox = {
    document: doc,
    location: { href: 'https://127.0.0.1:50421/', origin: 'https://127.0.0.1:50421', pathname: '/', search: '' },
    URL,
    Set,
    Map,
    Array,
    Object,
    Date,
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' }),
    window: null,
    __GRAVITYBOX_WORKSPACE_BOOT__: {
      runtimeId: 'test-conv-menu',
      locale: 'zh-Hans',
      prefs: { ...DEFAULT_WORKSPACE_PREFS, threeColumnEnabled: true },
    },
    __gravityboxWorkspaceBridge(raw) {
      const parsed = JSON.parse(raw);
      bridgeCalls.push(parsed);
      const reply = (data) =>
        sandbox.__GRAVITYBOX_WORKSPACE_V1__.onBridgeResponse({ reqId: parsed.reqId, ok: true, data });
      if (parsed.action === 'WORKSPACE_INIT') {
        reply({ prefs: sandbox.__GRAVITYBOX_WORKSPACE_BOOT__.prefs, locale: 'zh-Hans', projects: projList });
      } else if (parsed.action === 'LIST_CONVERSATIONS') {
        reply({ projectId: 'p1', conversations: convList, nextPageToken: '', autoSelectedConversationId: convList[0]?.id || null });
      } else if (parsed.action === 'UPDATE_CONVERSATION') {
        convList = convList.map((c) =>
          c.id === parsed.payload.conversationId
            ? { ...c, title: parsed.payload.annotations.title || c.title }
            : c
        );
        const updated = convList.find((c) => c.id === parsed.payload.conversationId);
        reply({ conversation: updated });
      } else if (parsed.action === 'DELETE_CONVERSATION') {
        convList = convList.filter((c) => c.id !== parsed.payload.conversationId);
        reply({
          deletedConversationId: parsed.payload.conversationId,
          deletedIds: [parsed.payload.conversationId],
          removedFilesCount: 4,
          projects: projList,
        });
      }
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  runInNewContext(bundleSource, sandbox, { filename: 'workspace-runtime-conv-menu.js' });
  await new Promise((r) => setTimeout(r, 30));

  // 1. 右键会话一弹出菜单，检查定位及菜单项完整
  const card1 = doc.querySelector('[data-gb-conv-id="c-one"]');
  assert.ok(card1);
  card1.dispatchContextMenu(320, 260);
  assert.equal(doc.documentElement.cssVars.get('--gb-ws-menu-left'), '320px');
  assert.equal(doc.documentElement.cssVars.get('--gb-ws-menu-top'), '260px');
  assert.ok(doc.querySelector('[data-gb-conv-menu-action="rename"]'));
  assert.ok(doc.querySelector('[data-gb-conv-menu-action="migrate"]'));
  assert.ok(doc.querySelector('[data-gb-conv-menu-action="delete"]'));

  // 2. 点击「重命名会话…」并保存
  doc.querySelector('[data-gb-conv-menu-action="rename"]').click();
  const renameModal = doc.querySelector('[data-gb-modal="rename-conversation"]');
  assert.ok(renameModal);
  const renameInput = renameModal.querySelector('[data-gb-rename-conv-input="true"]');
  renameInput.value = '会话一已改名';
  renameModal.querySelector('[data-gb-modal-submit="true"]').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(bridgeCalls.some((c) => c.action === 'UPDATE_CONVERSATION' && c.payload.annotations.title === '会话一已改名'));
  assert.equal(doc.querySelectorAll('.gb-ws-conv-title')[0].textContent, '会话一已改名');

  // 3. 再次右键会话一，点击「删除会话…」并确认物理删除
  doc.querySelector('[data-gb-conv-id="c-one"]').dispatchContextMenu(330, 270);
  doc.querySelector('[data-gb-conv-menu-action="delete"]').click();
  const delModal = doc.querySelector('[data-gb-modal="delete-conversation"]');
  assert.ok(delModal);
  delModal.querySelector('[data-gb-modal-submit="true"]').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(bridgeCalls.some((c) => c.action === 'DELETE_CONVERSATION' && c.payload.conversationId === 'c-one'));
  assert.deepEqual(doc.querySelectorAll('.gb-ws-conv-title').map((e) => e.textContent), ['会话二']);

  sandbox.__GRAVITYBOX_WORKSPACE_V1__.dispose();
});
test('runtime workspace-manager: 新建与手选空项目不误点 a[href="/"] 且不被宿主路由回弹覆盖', async () => {
  const bundleSource = await readFile(new URL('../dist/workspace-runtime.js', import.meta.url), 'utf8');
  class MockElement {
    constructor(tagName) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.attributes = new Map();
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
      this.className = '';
      this.textContent = '';
      this.value = '';
      this.title = '';
      this.disabled = false;
      this.scrollTop = 0;
      this.dataset = {};
      this.style = { setProperty() {} };
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get firstElementChild() { return this.children[0] || null; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    removeAttribute(k) { this.attributes.delete(k); }
    hasAttribute(k) { return this.attributes.has(k); }
    append(...nodes) {
      for (const n of nodes) {
        if (!n) continue;
        n.parentElement = this;
        this.children.push(n);
      }
    }
    appendChild(n) { this.append(n); return n; }
    insertBefore(node, refNode) {
      if (!node) return node;
      node.parentElement = this;
      const idx = refNode ? this.children.indexOf(refNode) : -1;
      if (idx >= 0) this.children.splice(idx, 0, node);
      else this.children.push(node);
      return node;
    }
    replaceChildren(...nodes) {
      for (const c of this.children) c.parentElement = null;
      this.children = [];
      this.append(...nodes);
    }
    remove() {
      if (!this.parentElement) return;
      this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
      this.parentElement = null;
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    removeEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      this.listeners.set(type, list.filter((x) => x !== fn));
    }
    click() {
      for (const fn of (this.listeners.get('click') || [])) fn({ stopPropagation() {}, preventDefault() {}, target: this });
    }
    matches(selector) {
      const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        const attrMatch = part.match(/^\[([^=\]]+)="([^"]*)"\]$/);
        if (attrMatch && this.getAttribute(attrMatch[1]) === attrMatch[2]) return true;
        const bareAttrMatch = part.match(/^\[([^=\]]+)\]$/);
        if (bareAttrMatch && this.attributes.has(bareAttrMatch[1])) return true;
        if (part.startsWith('.') && this.className.split(/\s+/).includes(part.slice(1))) return true;
        if (part.toLowerCase() === this.tagName.toLowerCase()) return true;
      }
      return false;
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  }

  const doc = {
    hidden: false,
    documentElement: new MockElement('html'),
    head: new MockElement('head'),
    body: new MockElement('body'),
    createElement(tag) { return new MockElement(tag); },
    getElementById(id) { return this.documentElement.querySelectorAll('style').find((el) => el.id === id) || null; },
    querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
    querySelector(sel) { return this.documentElement.querySelector(sel); },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement.append(doc.head, doc.body);

  const split = new MockElement('div');
  split.setAttribute('data-testid', 'sidebar-split');
  const nativeLeft = new MockElement('div');
  const nativeHomeLink = new MockElement('a');
  nativeHomeLink.setAttribute('href', '/');
  let nativeHomeClicked = 0;
  nativeHomeLink.addEventListener('click', () => {
    nativeHomeClicked += 1;
  });
  nativeLeft.append(nativeHomeLink);
  split.append(nativeLeft);
  doc.body.append(split);

  const initialProjects = [
    {
      id: 'p1',
      projectIds: ['p1'],
      name: 'Alpha Proj',
      folderPaths: ['D:\\alpha'],
      primaryFolder: 'D:\\alpha',
      folderExists: true,
      disambiguateLabel: '',
      conversationCount: 1,
      mtimeMs: 200,
      lastConversationTimeMs: 200,
      isVirtualUnassigned: false,
    },
    {
      id: 'p2',
      projectIds: ['p2'],
      name: 'Beta Proj',
      folderPaths: ['D:\\beta'],
      primaryFolder: 'D:\\beta',
      folderExists: true,
      disambiguateLabel: '',
      conversationCount: 1,
      mtimeMs: 100,
      lastConversationTimeMs: 100,
      isVirtualUnassigned: false,
    },
  ];
  const convByProject = {
    p1: [{ id: 'c-alpha-1', projectId: 'p1', title: 'Alpha Chat', summary: '', runState: 'RUN_STATE_IDLE', isRunning: false, pinned: false, starred: false, archived: false, createTime: '2026-12-08T02:00:00Z', updateTime: '2026-12-08T02:00:00Z', updateTimeMs: 200 }],
    p2: [{ id: 'c-beta-1', projectId: 'p2', title: 'Beta Chat', summary: '', runState: 'RUN_STATE_IDLE', isRunning: false, pinned: false, starred: false, archived: false, createTime: '2026-12-08T01:00:00Z', updateTime: '2026-12-08T01:00:00Z', updateTimeMs: 100 }],
    'p-new': [],
  };

  const windowListeners = new Map();
  const origin = 'https://127.0.0.1:50421';
  const loc = { href: `${origin}/c/c-alpha-1?project=p1`, origin, pathname: '/c/c-alpha-1', search: '?project=p1' };
  const setLocation = (nextFull) => {
    const u = new URL(nextFull, origin);
    loc.href = u.href;
    loc.pathname = u.pathname;
    loc.search = u.search;
  };
  let lastValidHostFull = '/c/c-alpha-1?project=p1';
  let hostRevertCount = 0;

  // 模拟宿主 SPA 路由器：先于 GravityBox 注册 popstate，当不认识新建项目时把 URL 回弹到上一个已知会话
  const addWindowListener = (type, fn) => {
    const list = windowListeners.get(type) || [];
    list.push(fn);
    windowListeners.set(type, list);
  };
  const removeWindowListener = (type, fn) => {
    const list = windowListeners.get(type) || [];
    windowListeners.set(type, list.filter((x) => x !== fn));
  };
  const dispatchWindowEvent = (evt) => {
    const list = [...(windowListeners.get(evt.type) || [])];
    for (const fn of list) fn(evt);
  };

  addWindowListener('popstate', () => {
    if (loc.pathname === '/' && loc.search === '?project=p-new') {
      hostRevertCount += 1;
      setLocation(lastValidHostFull);
    } else if (loc.pathname.startsWith('/c/')) {
      lastValidHostFull = loc.pathname + loc.search;
    }
  });

  const sandbox = {
    document: doc,
    location: loc,
    history: {
      pushState(_state, _title, url) {
        setLocation(url);
      },
    },
    PopStateEvent: class PopStateEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.state = init.state || null;
      }
    },
    addEventListener: addWindowListener,
    removeEventListener: removeWindowListener,
    dispatchEvent: dispatchWindowEvent,
    URL,
    Set,
    Map,
    Array,
    Object,
    Date,
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' }),
    window: null,
    __GRAVITYBOX_WORKSPACE_BOOT__: {
      runtimeId: 'test-create-proj-select',
      locale: 'zh-Hans',
      prefs: { ...DEFAULT_WORKSPACE_PREFS, threeColumnEnabled: true },
    },
    __gravityboxWorkspaceBridge(raw) {
      const parsed = JSON.parse(raw);
      const reply = (data) =>
        sandbox.__GRAVITYBOX_WORKSPACE_V1__.onBridgeResponse({ reqId: parsed.reqId, ok: true, data });
      if (parsed.action === 'WORKSPACE_INIT') {
        reply({ prefs: sandbox.__GRAVITYBOX_WORKSPACE_BOOT__.prefs, locale: 'zh-Hans', projects: initialProjects });
      } else if (parsed.action === 'LIST_CONVERSATIONS') {
        const pid = parsed.payload.projectId;
        const convs = convByProject[pid] || [];
        reply({ projectId: pid, conversations: convs, nextPageToken: '', autoSelectedConversationId: convs[0]?.id || null });
      } else if (parsed.action === 'CREATE_PROJECT') {
        const created = {
          id: 'p-new',
          projectIds: ['p-new'],
          name: parsed.payload.name || 'NewProj',
          folderPaths: [parsed.payload.folderPath],
          primaryFolder: parsed.payload.folderPath,
          folderExists: true,
          disambiguateLabel: '',
          conversationCount: 0,
          mtimeMs: 300,
          lastConversationTimeMs: 0,
          isVirtualUnassigned: false,
        };
        reply({ project: created, projects: [...initialProjects, created] });
      }
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  runInNewContext(bundleSource, sandbox, { filename: 'workspace-runtime-create-proj-select.js' });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(sandbox.__GRAVITYBOX_WORKSPACE_V1__.selectedProjectId, 'p1');

  // 1. 通过弹窗新建项目 p-new -> 应自动保持选中 p-new，不触发原生 a[href="/"]，也不被宿主回弹回 p1
  doc.querySelector('[data-gb-add-project-btn="true"]').click();
  const createModal = doc.querySelector('[data-gb-modal="create-project"]');
  createModal.querySelector('[data-gb-create-folder-input="true"]').value = 'D:\\new-proj';
  createModal.querySelector('[data-gb-create-name-input="true"]').value = 'NewProj';
  createModal.querySelector('[data-gb-modal-submit="true"]').click();
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(nativeHomeClicked, 0);
  assert.equal(hostRevertCount, 1);
  assert.equal(sandbox.__GRAVITYBOX_WORKSPACE_V1__.selectedProjectId, 'p-new');
  assert.equal(doc.querySelector('[data-gb-project-id="p-new"]').className.includes('is-selected'), true);

  // 2. 切到有会话的项目 Beta Proj (p2) -> 正常选中 p2
  doc.querySelector('[data-gb-project-id="p2"]').querySelector('.gb-ws-project-btn').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(sandbox.__GRAVITYBOX_WORKSPACE_V1__.selectedProjectId, 'p2');
  assert.equal(loc.pathname, '/c/c-beta-1');

  // 3. 手动点击新建的项目 NewProj (p-new) -> 即使宿主再次回弹到 p2，也应保持选中 p-new
  doc.querySelector('[data-gb-project-id="p-new"]').querySelector('.gb-ws-project-btn').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(nativeHomeClicked, 0);
  assert.equal(hostRevertCount, 2);
  assert.equal(sandbox.__GRAVITYBOX_WORKSPACE_V1__.selectedProjectId, 'p-new');
  assert.equal(doc.querySelector('[data-gb-project-id="p-new"]').className.includes('is-selected'), true);
  assert.equal(doc.querySelector('[data-gb-project-id="p2"]').className.includes('is-selected'), false);

  sandbox.__GRAVITYBOX_WORKSPACE_V1__.dispose();
});
test('conversation-export: Protobuf/RPC 解析、剥离思考与工具调用、剥离系统包裹标签与轮次合并', () => {
  assert.equal(
    cleanUserPromptText('<USER_REQUEST>\n帮我导出会话记录\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nlocal time: 2026\n</ADDITIONAL_METADATA>'),
    '帮我导出会话记录'
  );
  assert.equal(
    cleanUserPromptText('直接提问内容\n<USER_SETTINGS_CHANGE>model changed</USER_SETTINGS_CHANGE>'),
    '直接提问内容'
  );
  assert.equal(sanitizeExportFileName('项目/规划: A*B? <v1>'), '项目_规划_ A_B_ _v1_.md');
  assert.equal(sanitizeExportFileName('   ', 'abcd1234-ef56'), 'abcd1234-ef56.md');

  const encodeStep14 = (userText, mediaFileName) => {
    const parts = [];
    if (userText) {
      parts.push(ProtobufWriter.encodeString(2, userText));
    }
    if (mediaFileName) {
      const mediaBuf = Buffer.concat([
        ProtobufWriter.encodeString(1, 'image/png'),
        ProtobufWriter.encodeString(4, mediaFileName),
      ]);
      parts.push(ProtobufWriter.encodeLengthDelimited(9, mediaBuf));
    }
    const tsBuf = ProtobufWriter.encodeVarintField(1, 1765420000);
    const metaBuf = ProtobufWriter.encodeLengthDelimited(1, tsBuf);
    return Buffer.concat([
      ProtobufWriter.encodeVarintField(1, 14),
      ProtobufWriter.encodeLengthDelimited(5, metaBuf),
      ProtobufWriter.encodeLengthDelimited(19, Buffer.concat(parts)),
    ]);
  };

  const encodeStep15 = (opts) => {
    const parts = [];
    if (opts.response) parts.push(ProtobufWriter.encodeString(1, opts.response));
    if (opts.thought) parts.push(ProtobufWriter.encodeString(3, opts.thought));
    if (opts.toolCallName) {
      parts.push(ProtobufWriter.encodeLengthDelimited(7, ProtobufWriter.encodeString(2, opts.toolCallName)));
    }
    if (opts.modifiedResponse) parts.push(ProtobufWriter.encodeString(8, opts.modifiedResponse));
    return Buffer.concat([
      ProtobufWriter.encodeVarintField(1, 15),
      ProtobufWriter.encodeLengthDelimited(20, Buffer.concat(parts)),
    ]);
  };

  const rows = [
    {
      idx: 0,
      step_type: 14,
      step_payload: encodeStep14('<USER_REQUEST>\n第一步问题\n</USER_REQUEST>\n<ADDITIONAL_METADATA>ignored</ADDITIONAL_METADATA>', 'ui.png'),
    },
    {
      idx: 1,
      step_type: 15,
      step_payload: encodeStep15({
        thought: 'SECRET_THINKING_SHOULD_NOT_EXPORT',
        toolCallName: 'run_command',
        response: '我先查看一下代码。',
      }),
    },
    {
      idx: 2,
      step_type: 132,
      step_payload: Buffer.from('SECRET_TOOL_OUTPUT_STEP_132', 'utf8'),
    },
    {
      idx: 3,
      step_type: 15,
      step_payload: encodeStep15({
        thought: 'ANOTHER_THINKING',
        toolCallName: 'read_file',
      }),
    },
    {
      idx: 4,
      step_type: 15,
      step_payload: encodeStep15({
        response: '旧文本',
        modifiedResponse: '代码已检查完毕，结论如下。',
      }),
    },
    {
      idx: 5,
      step_type: 14,
      step_payload: encodeStep14('', ''),
    },
    {
      idx: 6,
      step_type: 14,
      step_payload: encodeStep14('第二轮追问', ''),
    },
    {
      idx: 7,
      step_type: 15,
      step_payload: encodeStep15({
        response: '第二轮回复正文',
      }),
    },
  ];

  const events = extractTurnEventsFromSqliteRows(rows, 'zh-Hans');
  const turns = groupConversationTurns(events);
  assert.equal(turns.length, 2);
  assert.equal(turns[0].userText, '第一步问题\n\n[附件: ui.png]');
  assert.equal(turns[0].assistantText, '我先查看一下代码。\n\n代码已检查完毕，结论如下。');
  assert.equal(turns[1].userText, '第二轮追问');
  assert.equal(turns[1].assistantText, '第二轮回复正文');

  const exported = formatConversationAsMarkdown(
    {
      conversationId: 'conv-export-1',
      title: '测试导出/会话',
      projectName: 'gravitybox',
      projectPath: 'D:/projects/gravitybox',
      exportedAtMs: 1765420000000,
      locale: 'zh-Hans',
    },
    turns
  );
  assert.equal(exported.suggestedFileName, '测试导出_会话.md');
  assert.equal(exported.turnCount, 2);
  assert.equal(exported.messageCount, 4);
  assert.ok(exported.markdown.includes('给接续 AI 的上下文说明'));
  assert.ok(exported.markdown.includes('## 第 1 轮'));
  assert.ok(exported.markdown.includes('### 用户'));
  assert.ok(exported.markdown.includes('### AI'));
  assert.ok(!exported.markdown.includes('SECRET_THINKING_SHOULD_NOT_EXPORT'));
  assert.ok(!exported.markdown.includes('ANOTHER_THINKING'));
  assert.ok(!exported.markdown.includes('SECRET_TOOL_OUTPUT_STEP_132'));
  assert.ok(!exported.markdown.includes('run_command'));
  assert.ok(!exported.markdown.includes('ADDITIONAL_METADATA'));

  // RPC 步骤解析验证
  const rpcEvents = extractTurnEventsFromRpcSteps([
    {
      idx: 0,
      type: 'CORTEX_STEP_TYPE_USER_INPUT',
      userInput: { userResponse: '<USER_REQUEST>\nRPC hello\n</USER_REQUEST>' },
    },
    {
      idx: 1,
      type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE',
      plannerResponse: { thought: 'RPC_THOUGHT_HIDDEN', response: 'RPC reply', toolCalls: [{ name: 'view_file' }] },
    },
    {
      idx: 2,
      type: 'CORTEX_STEP_TYPE_RUN_COMMAND',
      runCommand: { commandLine: 'ls' },
    },
  ], 'en');
  const rpcTurns = groupConversationTurns(rpcEvents);
  assert.equal(rpcTurns.length, 1);
  assert.equal(rpcTurns[0].userText, 'RPC hello');
  assert.equal(rpcTurns[0].assistantText, 'RPC reply');
});

test('workspace-service + bridge: EXPORT_CONVERSATION 写盘、取消与打开所在目录', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-ws-export-'));
  try {
    const agDir = join(root, 'antigravity');
    const convDir = join(agDir, 'conversations');
    const outDir = join(root, 'exports');
    mkdirSync(convDir, { recursive: true });
    mkdirSync(outDir, { recursive: true });

    const convId = 'conv-export-bridge-1';
    const emptyConvId = 'conv-export-empty-2';
    const summariesDbPath = join(agDir, 'conversation_summaries.db');
    const sumDb = new DatabaseSync(summariesDbPath);
    sumDb.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY,
        title TEXT,
        preview TEXT,
        project_id TEXT,
        status TEXT,
        not_fully_idle INTEGER DEFAULT 0,
        parent_conversation_id TEXT DEFAULT '',
        last_modified_time TEXT
      );
    `);
    sumDb
      .prepare('INSERT INTO conversation_summaries (conversation_id, title, preview, project_id, status, not_fully_idle, parent_conversation_id, last_modified_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(convId, '导出测试会话', 'preview', 'outside-of-project', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-11T01:00:00Z');
    sumDb
      .prepare('INSERT INTO conversation_summaries (conversation_id, title, preview, project_id, status, not_fully_idle, parent_conversation_id, last_modified_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(emptyConvId, '空会话', '', 'outside-of-project', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-11T01:00:00Z');
    sumDb.close();

    const stepDb = new DatabaseSync(join(convDir, `${convId}.db`));
    stepDb.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER NOT NULL, status INTEGER NOT NULL DEFAULT 3, step_payload BLOB)');
    const userPayload = Buffer.concat([
      ProtobufWriter.encodeVarintField(1, 14),
      ProtobufWriter.encodeLengthDelimited(19, ProtobufWriter.encodeString(2, '请解释一下这个架构')),
    ]);
    const aiPayload = Buffer.concat([
      ProtobufWriter.encodeVarintField(1, 15),
      ProtobufWriter.encodeLengthDelimited(
        20,
        Buffer.concat([
          ProtobufWriter.encodeString(3, 'INTERNAL_THOUGHT_NO_LEAK'),
          ProtobufWriter.encodeString(8, '这是一个分层桥接架构。'),
        ])
      ),
    ]);
    stepDb.prepare('INSERT INTO steps (idx, step_type, step_payload) VALUES (?, ?, ?)').run(0, 14, userPayload);
    stepDb.prepare('INSERT INTO steps (idx, step_type, step_payload) VALUES (?, ?, ?)').run(1, 15, aiPayload);
    stepDb.close();

    const service = new WorkspaceService({
      geminiDir: root,
      summariesDbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [],
    });

    const evalCalls = [];
    const openedCalls = [];
    let nextPickPath = '';
    const bridge = new CdpWorkspaceBridge({
      workspaceService: service,
      getPrefs: () => ({ ...DEFAULT_WORKSPACE_PREFS }),
      savePrefs: async (p) => ({ ...DEFAULT_WORKSPACE_PREFS, ...p }),
      getLocale: () => 'zh-Hans',
      pickSaveFileImpl: async (opts) => {
        assert.equal(opts.defaultFileName, '导出测试会话.md');
        return nextPickPath;
      },
      openFolderImpl: async (folderPath, filePath) => {
        openedCalls.push({ folderPath, filePath });
      },
    });

    await bridge.attachToTarget('t1', {
      send: async () => ({}),
      evaluate: async () => ({}),
      evaluateIsolated: async (expr) => {
        evalCalls.push(expr);
      },
    }, () => 1);

    const parseLastBridgeResp = () => {
      const expr = evalCalls[evalCalls.length - 1];
      const prefix = 'globalThis.__GRAVITYBOX_WORKSPACE_V1__?.onBridgeResponse?.(';
      const jsonStr = expr.slice(prefix.length, -1);
      return JSON.parse(jsonStr);
    };

    // 1. 取消保存对话框
    nextPickPath = '';
    bridge.handleRawBindingPayload('t1', JSON.stringify({
      reqId: 'r-cancel',
      action: 'EXPORT_CONVERSATION',
      payload: { conversationId: convId },
    }));
    await new Promise((r) => setTimeout(r, 40));
    const cancelResp = parseLastBridgeResp();
    assert.equal(cancelResp.ok, true);
    assert.equal(cancelResp.data.canceled, true);

    // 2. 选定路径并成功导出 Markdown
    const targetFile = join(outDir, '我的导出记录.md');
    nextPickPath = targetFile;
    bridge.handleRawBindingPayload('t1', JSON.stringify({
      reqId: 'r-ok',
      action: 'EXPORT_CONVERSATION',
      payload: { conversationId: convId },
    }));
    await new Promise((r) => setTimeout(r, 50));
    const okResp = parseLastBridgeResp();
    assert.equal(okResp.ok, true);
    assert.equal(okResp.data.canceled, false);
    assert.equal(okResp.data.filePath, targetFile);
    assert.equal(okResp.data.turnCount, 1);

    const writtenMd = await readFile(targetFile, 'utf8');
    assert.ok(writtenMd.includes('# 会话记录：导出测试会话'));
    assert.ok(writtenMd.includes('请解释一下这个架构'));
    assert.ok(writtenMd.includes('这是一个分层桥接架构。'));
    assert.ok(!writtenMd.includes('INTERNAL_THOUGHT_NO_LEAK'));

    // 3. 打开所在目录（带 filePath 高亮）
    bridge.handleRawBindingPayload('t1', JSON.stringify({
      reqId: 'r-open',
      action: 'OPEN_PROJECT_FOLDER',
      payload: { folderPath: outDir, filePath: targetFile },
    }));
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(openedCalls.length, 1);
    assert.equal(openedCalls[0].folderPath, outDir);
    assert.equal(openedCalls[0].filePath, targetFile);

    // 4. 空会话返回可读错误
    bridge.handleRawBindingPayload('t1', JSON.stringify({
      reqId: 'r-empty',
      action: 'EXPORT_CONVERSATION',
      payload: { conversationId: emptyConvId },
    }));
    await new Promise((r) => setTimeout(r, 40));
    const errResp = parseLastBridgeResp();
    assert.equal(errResp.ok, false);
    assert.match(errResp.error, /暂无可导出/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('workspace-manager: 会话右键菜单「导出会话…」触发导出、提示反馈与打开目录', async () => {
  const bundleSource = await readFile(new URL('../dist/workspace-runtime.js', import.meta.url), 'utf8');
  class MockElement {
    constructor(tagName) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.attributes = new Map();
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
      this.dataset = {};
      this.className = '';
      this.textContent = '';
      this.title = '';
      this.value = '';
      this.disabled = false;
      this.type = '';
      this.cssVars = new Map();
      this.style = {
        setProperty: (k, v) => {
          this.cssVars.set(k, String(v));
        },
      };
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get firstElementChild() { return this.children[0] || null; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    removeAttribute(k) { this.attributes.delete(k); }
    append(...nodes) { for (const n of nodes) this.appendChild(n); }
    appendChild(node) { if (!node) return node; node.parentElement = this; this.children.push(node); return node; }
    insertBefore(newNode, refNode) {
      if (!newNode) return newNode;
      newNode.parentElement = this;
      const idx = refNode ? this.children.indexOf(refNode) : -1;
      if (idx === -1) this.children.push(newNode);
      else this.children.splice(idx, 0, newNode);
      return newNode;
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    replaceChildren(...nodes) { for (const c of this.children) c.parentElement = null; this.children = []; this.append(...nodes); }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    click() {
      for (const fn of (this.listeners.get('click') || [])) fn({ stopPropagation() {}, preventDefault() {}, target: this });
    }
    dispatchContextMenu(clientX, clientY) {
      for (const fn of (this.listeners.get('contextmenu') || [])) {
        fn({ clientX, clientY, stopPropagation() {}, preventDefault() {}, target: this });
      }
    }
    matches(selector) {
      const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        const attrMatch = part.match(/^\[([^=\]]+)="([^"]*)"\]$/);
        if (attrMatch && this.getAttribute(attrMatch[1]) === attrMatch[2]) return true;
        const bareAttrMatch = part.match(/^\[([^=\]]+)\]$/);
        if (bareAttrMatch && this.attributes.has(bareAttrMatch[1])) return true;
        if (part.startsWith('.') && this.className.split(/\s+/).includes(part.slice(1))) return true;
        if (part.toLowerCase() === this.tagName.toLowerCase()) return true;
      }
      return false;
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  }

  const doc = {
    hidden: false,
    documentElement: new MockElement('html'),
    head: new MockElement('head'),
    body: new MockElement('body'),
    createElement(tag) { return new MockElement(tag); },
    getElementById(id) { return this.documentElement.querySelectorAll('style').find((el) => el.id === id) || null; },
    querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
    querySelector(sel) { return this.documentElement.querySelector(sel); },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement.append(doc.head, doc.body);
  const split = new MockElement('div');
  split.setAttribute('data-testid', 'sidebar-split');
  doc.body.append(split);
  const convList = [
    {
      id: 'c-exp-1',
      projectId: 'p1',
      title: '需要导出的会话',
      summary: 'summary',
      runState: 'RUN_STATE_IDLE',
      isRunning: false,
      pinned: false,
      starred: false,
      archived: false,
      createTime: '',
      updateTime: '2026-12-11T01:00:00Z',
      updateTimeMs: 1765420000000,
    },
  ];
  const projList = [
    {
      id: 'p1',
      projectIds: ['p1'],
      name: 'Alpha Proj',
      folderPaths: ['D:\\proj-alpha'],
      primaryFolder: 'D:\\proj-alpha',
      folderExists: true,
      disambiguateLabel: '',
      conversationCount: 1,
      mtimeMs: 100,
      lastConversationTimeMs: 100,
      isVirtualUnassigned: false,
    },
  ];
  const bridgeCalls = [];

  const sandbox = {
    document: doc,
    location: { href: 'https://127.0.0.1:50421/', origin: 'https://127.0.0.1:50421', pathname: '/', search: '' },
    URL,
    Set,
    Map,
    Array,
    Object,
    Date,
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' }),
    window: null,
    __GRAVITYBOX_WORKSPACE_BOOT__: {
      runtimeId: 'test-conv-export',
      locale: 'zh-Hans',
      prefs: { ...DEFAULT_WORKSPACE_PREFS, threeColumnEnabled: true },
    },
    __gravityboxWorkspaceBridge(raw) {
      const parsed = JSON.parse(raw);
      bridgeCalls.push(parsed);
      const reply = (data) =>
        sandbox.__GRAVITYBOX_WORKSPACE_V1__.onBridgeResponse({ reqId: parsed.reqId, ok: true, data });
      if (parsed.action === 'WORKSPACE_INIT') {
        reply({ prefs: sandbox.__GRAVITYBOX_WORKSPACE_BOOT__.prefs, locale: 'zh-Hans', projects: projList });
      } else if (parsed.action === 'LIST_CONVERSATIONS') {
        reply({ projectId: 'p1', conversations: convList, nextPageToken: '', autoSelectedConversationId: 'c-exp-1' });
      } else if (parsed.action === 'EXPORT_CONVERSATION') {
        reply({
          canceled: false,
          filePath: 'D:\\exports\\需要导出的会话.md',
          folderPath: 'D:\\exports',
          fileName: '需要导出的会话.md',
          turnCount: 3,
          messageCount: 6,
        });
      } else if (parsed.action === 'OPEN_PROJECT_FOLDER') {
        reply({ folderPath: parsed.payload.folderPath, filePath: parsed.payload.filePath });
      }
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  runInNewContext(bundleSource, sandbox, { filename: 'workspace-runtime-conv-export.js' });
  await new Promise((r) => setTimeout(r, 30));

  const card = doc.querySelector('[data-gb-conv-id="c-exp-1"]');
  assert.ok(card);
  card.dispatchContextMenu(300, 240);

  const exportMenuItem = doc.querySelector('[data-gb-conv-menu-action="export"]');
  assert.ok(exportMenuItem);
  exportMenuItem.click();
  await new Promise((r) => setTimeout(r, 30));

  const expCall = bridgeCalls.find((c) => c.action === 'EXPORT_CONVERSATION');
  assert.ok(expCall);
  assert.equal(expCall.payload.conversationId, 'c-exp-1');
  assert.equal(expCall.payload.title, '需要导出的会话');

  const toast = doc.querySelector('[data-gb-export-toast="success"]');
  assert.ok(toast);
  const toastText = toast.querySelector('.gb-ws-export-toast-text');
  assert.ok(toastText);
  assert.ok(toastText.textContent.includes('3'));
  assert.ok(toastText.textContent.includes('D:\\exports\\需要导出的会话.md'));

  const openFolderBtn = doc.querySelector('[data-gb-export-open-folder="true"]');
  assert.ok(openFolderBtn);
  openFolderBtn.click();
  await new Promise((r) => setTimeout(r, 20));

  const openCall = bridgeCalls.find((c) => c.action === 'OPEN_PROJECT_FOLDER');
  assert.ok(openCall);
  assert.equal(openCall.payload.folderPath, 'D:\\exports');
  assert.equal(openCall.payload.filePath, 'D:\\exports\\需要导出的会话.md');

  sandbox.__GRAVITYBOX_WORKSPACE_V1__.dispose();
});

test('workspace-service: 迁移会话同步更新单会话库 trajectory_metadata_blob、agyhub_summaries_proto.pb 与 LS JetboxWriteSummary，切回无项目彻底清空工作区', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-mig-persist-'));
  try {
    const dirA = join(root, 'proj-a');
    const dirB = join(root, 'proj-b');
    mkdirSync(dirA, { recursive: true });
    mkdirSync(dirB, { recursive: true });

    const projDir = join(root, 'config', 'projects');
    const convDir = join(root, 'conversations');
    mkdirSync(projDir, { recursive: true });
    mkdirSync(convDir, { recursive: true });

    const uriA = pathToFileURL(dirA).toString();
    const uriB = pathToFileURL(dirB).toString();

    writeFileSync(
      join(projDir, 'proj-a.json'),
      JSON.stringify({ id: 'proj-a', name: 'app-a', projectResources: { resources: [{ folderUri: uriA }] } })
    );
    writeFileSync(
      join(projDir, 'proj-b.json'),
      JSON.stringify({ id: 'proj-b', name: 'app-b', projectResources: { resources: [{ folderUri: uriB }] } })
    );

    const makeWsProto = (uri) =>
      Buffer.concat([
        ProtobufWriter.encodeString(1, uri),
        ProtobufWriter.encodeString(2, uri),
        ProtobufWriter.encodeString(4, 'main'),
      ]);
    const makeMetaProto = (pid, uri) =>
      Buffer.concat([
        ProtobufWriter.encodeLengthDelimited(1, makeWsProto(uri)),
        ProtobufWriter.encodeString(3, '2026-12-14T00:00:00Z'),
        ProtobufWriter.encodeString(7, uri),
        ProtobufWriter.encodeString(18, pid),
      ]);
    const makeSummaryProto = (title, pid, uri) =>
      Buffer.concat([
        ProtobufWriter.encodeString(1, title),
        ProtobufWriter.encodeVarintField(2, 9),
        ProtobufWriter.encodeLengthDelimited(9, makeWsProto(uri)),
        ProtobufWriter.encodeLengthDelimited(17, makeMetaProto(pid, uri)),
      ]);

    const dbPath = join(root, 'conversation_summaries.db');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY,
        title TEXT,
        preview TEXT,
        project_id TEXT,
        workspace_uris TEXT,
        status TEXT,
        not_fully_idle INTEGER DEFAULT 0,
        parent_conversation_id TEXT DEFAULT '',
        last_modified_time TEXT,
        raw_summary BLOB
      );
    `);
    const ins = db.prepare(`
      INSERT INTO conversation_summaries
      (conversation_id, title, preview, project_id, workspace_uris, status, not_fully_idle, parent_conversation_id, last_modified_time, raw_summary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    ins.run('conv-1', 'Main Chat', 'p1', 'proj-a', JSON.stringify([uriA]), 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-14T01:00:00Z', makeSummaryProto('Main Chat', 'proj-a', uriA));
    ins.run('conv-1-child', 'Child Chat', 'c1', 'proj-a', JSON.stringify([uriA]), 'CASCADE_RUN_STATUS_IDLE', 0, 'conv-1', '2026-12-14T01:01:00Z', makeSummaryProto('Child Chat', 'proj-a', uriA));
    ins.run('conv-keep', 'Untouched Chat', 'k1', 'proj-a', JSON.stringify([uriA]), 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-14T01:02:00Z', makeSummaryProto('Untouched Chat', 'proj-a', uriA));
    db.close();

    // 为 conv-1 和 conv-1-child 建立单会话 DB 的 trajectory_metadata_blob
    for (const [cid, extra] of [['conv-1', 'root-keep'], ['conv-1-child', 'child-keep']]) {
      const cdb = new DatabaseSync(join(convDir, `${cid}.db`));
      cdb.exec('CREATE TABLE trajectory_metadata_blob (id TEXT PRIMARY KEY, data BLOB);');
      const blob = Buffer.concat([
        makeMetaProto('proj-a', uriA),
        ProtobufWriter.encodeString(12, extra),
      ]);
      cdb.prepare('INSERT INTO trajectory_metadata_blob (id, data) VALUES (?, ?)').run('main', blob);
      cdb.close();
    }

    // 建立 agyhub_summaries_proto.pb (包含 f1 条目 + f2 删除墓碑)
    const agyhubPath = join(root, 'agyhub_summaries_proto.pb');
    const agyTombstone = Buffer.concat([
      ProtobufWriter.encodeString(1, 'deleted-conv'),
      ProtobufWriter.encodeVarintField(2, 1797217527),
    ]);
    const makeAgyEntry = (cid, title) =>
      Buffer.concat([
        ProtobufWriter.encodeString(1, cid),
        ProtobufWriter.encodeLengthDelimited(2, makeSummaryProto(title, 'proj-a', uriA)),
      ]);
    writeFileSync(
      agyhubPath,
      Buffer.concat([
        ProtobufWriter.encodeLengthDelimited(1, makeAgyEntry('conv-1', 'Main Chat')),
        ProtobufWriter.encodeLengthDelimited(1, makeAgyEntry('conv-keep', 'Untouched Chat')),
        ProtobufWriter.encodeLengthDelimited(2, agyTombstone),
      ])
    );

    const lsState = new Map([
      [
        'conv-1',
        {
          summary: 'Main Chat',
          stepCount: 9,
          workspaces: [{ workspaceFolderAbsoluteUri: uriA, gitRootAbsoluteUri: uriA, branchName: 'main' }],
          trajectoryMetadata: {
            workspaces: [{ workspaceFolderAbsoluteUri: uriA, gitRootAbsoluteUri: uriA, branchName: 'main' }],
            workspaceUris: [uriA],
            projectId: 'proj-a',
            rootConversationId: 'conv-1',
          },
        },
      ],
    ]);
    const writeSummaryCalls = [];
    const expectedLsExe = resolveBundleLayout(applicationTarget().appPath).languageServerPath;
    const service = new WorkspaceService({
      geminiDir: root,
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [
        {
          pid: 45678,
          exePath: expectedLsExe,
          cmdLine: `"${expectedLsExe}"`,
          ports: [54421],
          csrfToken: 'test-csrf',
        },
      ],
      rpcFetchImpl: async (_proto, _port, path, _csrf, body) => {
        const req = JSON.parse(body || '{}');
        if (path.endsWith('/GetAllCascadeTrajectories')) {
          const out = {};
          for (const [k, v] of lsState.entries()) out[k] = v;
          return { trajectorySummaries: out };
        }
        if (path.endsWith('/JetboxWriteSummary')) {
          writeSummaryCalls.push(req);
          lsState.set(req.cascadeId, req.summary);
          return {};
        }
        throw new Error(`Unexpected path: ${path}`);
      },
    });

    // 1. 从 proj-a 迁移到 proj-b
    const moveToB = await service.moveConversations({
      conversationIds: ['conv-1'],
      targetProjectId: 'proj-b',
    });
    assert.equal(moveToB.movedCount, 2);

    // 验证单会话 DB trajectory_metadata_blob 已同步到 proj-b 且保留其他字段
    for (const [cid, extra] of [['conv-1', 'root-keep'], ['conv-1-child', 'child-keep']]) {
      const cdb = new DatabaseSync(join(convDir, `${cid}.db`), { readOnly: true });
      const row = cdb.prepare("SELECT data FROM trajectory_metadata_blob WHERE id = 'main'").get();
      cdb.close();
      const buf = Buffer.from(row.data);
      assert.equal(ProtobufReader.findString(buf, 18), 'proj-b');
      assert.equal(ProtobufReader.findString(buf, 7), uriB);
      assert.equal(ProtobufReader.findString(buf, 12), extra);
      const ws = ProtobufReader.findField(buf, 1);
      assert.ok(ws);
      assert.equal(ProtobufReader.findString(ws, 1), uriB);
    }

    // 验证 JetboxWriteSummary 被调用并更新 LS 内存状态
    assert.equal(writeSummaryCalls.length, 1);
    assert.equal(writeSummaryCalls[0].cascadeId, 'conv-1');
    assert.equal(writeSummaryCalls[0].summary.trajectoryMetadata.projectId, 'proj-b');
    assert.deepEqual(writeSummaryCalls[0].summary.trajectoryMetadata.workspaceUris, [uriB]);
    assert.equal(writeSummaryCalls[0].summary.workspaces[0].workspaceFolderAbsoluteUri, uriB);
    assert.equal(writeSummaryCalls[0].summary.trajectoryMetadata.rootConversationId, 'conv-1');

    // 验证 agyhub_summaries_proto.pb 只改了 conv-1，未改动 conv-keep 与 tombstone
    const agyAfterB = await readFile(agyhubPath);
    const agyKeepRewrite = rewriteAgyhubSummariesProto(agyAfterB, new Set(['conv-1']), 'proj-b', uriB);
    assert.equal(agyKeepRewrite, null);

    // 2. 再把 conv-1 迁移到 UNASSIGNED_PROJECT_ID (outside-of-project)：应彻底清理所有 workspace 字段
    await service.moveConversations({
      conversationIds: ['conv-1'],
      targetProjectId: UNASSIGNED_PROJECT_ID,
    });

    const dbVerify = new DatabaseSync(dbPath, { readOnly: true });
    const rowUnassigned = dbVerify
      .prepare('SELECT project_id, workspace_uris, raw_summary FROM conversation_summaries WHERE conversation_id = ?')
      .get('conv-1');
    dbVerify.close();
    assert.equal(rowUnassigned.project_id, UNASSIGNED_PROJECT_ID);
    assert.equal(rowUnassigned.workspace_uris, '');
    const rawUnassigned = Buffer.from(rowUnassigned.raw_summary);
    assert.equal(ProtobufReader.findField(rawUnassigned, 9), null);
    const metaUnassigned = ProtobufReader.findField(rawUnassigned, 17);
    assert.equal(ProtobufReader.findString(metaUnassigned, 18), UNASSIGNED_PROJECT_ID);
    assert.equal(ProtobufReader.findField(metaUnassigned, 1), null);
    assert.equal(ProtobufReader.findField(metaUnassigned, 7), null);

    const cdbVerify = new DatabaseSync(join(convDir, 'conv-1.db'), { readOnly: true });
    const blobUnassigned = Buffer.from(cdbVerify.prepare("SELECT data FROM trajectory_metadata_blob WHERE id = 'main'").get().data);
    cdbVerify.close();
    assert.equal(ProtobufReader.findString(blobUnassigned, 18), UNASSIGNED_PROJECT_ID);
    assert.equal(ProtobufReader.findField(blobUnassigned, 1), null);
    assert.equal(ProtobufReader.findField(blobUnassigned, 7), null);
    assert.equal(ProtobufReader.findString(blobUnassigned, 12), 'root-keep');

    assert.equal(writeSummaryCalls.length, 2);
    assert.equal(writeSummaryCalls[1].summary.trajectoryMetadata.projectId, UNASSIGNED_PROJECT_ID);
    assert.equal(writeSummaryCalls[1].summary.workspaces, undefined);
    assert.equal(writeSummaryCalls[1].summary.trajectoryMetadata.workspaces, undefined);
    assert.equal(writeSummaryCalls[1].summary.trajectoryMetadata.workspaceUris, undefined);

    // 3. 反向从无项目迁回 proj-a：应补回工作区字段 (f9 / f17.f1 / f17.f7)
    const backMeta = rewriteTrajectoryMetadataProject(blobUnassigned, 'proj-a', uriA);
    assert.equal(ProtobufReader.findString(Buffer.from(backMeta), 18), 'proj-a');
    assert.equal(ProtobufReader.findString(Buffer.from(backMeta), 7), uriA);
    assert.equal(ProtobufReader.findString(ProtobufReader.findField(Buffer.from(backMeta), 1), 1), uriA);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('workspace-service & bridge: 批量更新注解(置顶/归档)与批量物理删除(含运行中拦截)', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-ws-batch-'));
  try {
    const convDir = join(root, 'conversations');
    const brainDir = join(root, 'brain');
    mkdirSync(convDir, { recursive: true });
    mkdirSync(join(brainDir, 'conv-batch-1'), { recursive: true });
    mkdirSync(join(brainDir, 'conv-batch-2'), { recursive: true });
    mkdirSync(join(brainDir, 'conv-batch-3'), { recursive: true });
    writeFileSync(join(convDir, 'conv-batch-1.db'), 'db1');
    writeFileSync(join(convDir, 'conv-batch-2.db'), 'db2');
    writeFileSync(join(convDir, 'conv-batch-3.db'), 'db3');

    const dbPath = join(root, 'conversation_summaries.db');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY,
        title TEXT,
        preview TEXT,
        project_id TEXT,
        workspace_uris TEXT,
        status TEXT,
        not_fully_idle INTEGER DEFAULT 0,
        parent_conversation_id TEXT DEFAULT '',
        last_modified_time TEXT,
        raw_summary BLOB
      );
    `);
    const ins = db.prepare(`
      INSERT INTO conversation_summaries
      (conversation_id, title, preview, project_id, workspace_uris, status, not_fully_idle, parent_conversation_id, last_modified_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    ins.run('conv-batch-1', 'Batch 1', '', 'proj-1', '[]', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-10T00:00:00Z');
    ins.run('conv-batch-2', 'Batch 2', '', 'proj-1', '[]', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-10T01:00:00Z');
    ins.run('conv-batch-3', 'Batch 3 Running', '', 'proj-1', '[]', 'CASCADE_RUN_STATUS_RUNNING', 1, '', '2026-12-10T02:00:00Z');
    db.close();

    const updateRpcCalls = [];
    const deleteRpcCalls = [];
    const expectedLsExe = resolveBundleLayout(applicationTarget().appPath).languageServerPath;
    const service = new WorkspaceService({
      geminiDir: root,
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [
        {
          pid: 9999,
          exePath: expectedLsExe,
          cmdLine: `"${expectedLsExe}"`,
          ports: [54499],
          csrfToken: 'tok',
        },
      ],
      rpcFetchImpl: async (_proto, _port, path, _csrf, body) => {
        const req = JSON.parse(body || '{}');
        if (path.endsWith('/GetAllCascadeTrajectories')) {
          return { trajectorySummaries: {} };
        }
        if (path.endsWith('/UpdateConversation')) {
          updateRpcCalls.push(req);
          return {
            conversation: {
              id: req.conversationId,
              metadata: { projectId: 'proj-1' },
              annotations: req.annotations || {},
              state: { runState: 'RUN_STATE_IDLE', updateTime: '2026-12-10T03:00:00Z' },
            },
          };
        }
        if (path.endsWith('/DeleteConversation')) {
          deleteRpcCalls.push(req);
          return {};
        }
        return {};
      },
    });

    const bridge = new CdpWorkspaceBridge({
      workspaceService: service,
      getPrefs: () => ({ ...DEFAULT_WORKSPACE_PREFS }),
      savePrefs: async (patch) => normalizeWorkspacePrefs({ ...DEFAULT_WORKSPACE_PREFS, ...patch }),
      getLocale: () => 'zh-Hans',
    });

    const evaluated = [];
    const fakeCdp = {
      async send() { return {}; },
      async evaluateIsolated(expr) { evaluated.push(expr); },
    };
    await bridge.attachToTarget('t-batch', fakeCdp, () => 1, 'GRAVITYBOX-localization-v1');

    const waitForBridgeResp = async (reqId) => {
      const prefix = 'globalThis.__GRAVITYBOX_WORKSPACE_V1__?.onBridgeResponse?.(';
      const deadline = Date.now() + 2500;
      while (Date.now() < deadline) {
        for (let i = evaluated.length - 1; i >= 0; i--) {
          const expr = evaluated[i] || '';
          const idx = expr.indexOf(prefix);
          if (idx === -1) continue;
          const parsed = JSON.parse(expr.slice(idx + prefix.length, -1));
          if (parsed && parsed.reqId === reqId) return parsed;
        }
        await new Promise((r) => setTimeout(r, 15));
      }
      throw new Error(`Timeout waiting bridge response for ${reqId}`);
    };

    // 1. 批量置顶
    bridge.handleRawBindingPayload('t-batch', JSON.stringify({
      reqId: 'req-pin',
      action: 'UPDATE_CONVERSATIONS',
      payload: {
        conversationIds: ['conv-batch-1', 'conv-batch-2'],
        annotations: { pinned: true },
      },
    }));
    const pinResp = await waitForBridgeResp('req-pin');
    assert.equal(pinResp.ok, true);
    assert.deepEqual(pinResp.data.updatedIds, ['conv-batch-1', 'conv-batch-2']);
    assert.equal(updateRpcCalls.length, 2);
    assert.equal(updateRpcCalls[0].annotations.pinned, true);

    // 2. 批量删除包含运行中会话时应在物理删除前整批拦截
    bridge.handleRawBindingPayload('t-batch', JSON.stringify({
      reqId: 'req-del-running',
      action: 'DELETE_CONVERSATIONS',
      payload: {
        conversationIds: ['conv-batch-1', 'conv-batch-3'],
      },
    }));
    const delRunningResp = await waitForBridgeResp('req-del-running');
    assert.equal(delRunningResp.ok, false);
    assert.match(delRunningResp.error, /运行中/);
    assert.equal(deleteRpcCalls.length, 0);
    assert.equal(existsSync(join(convDir, 'conv-batch-1.db')), true);

    // 3. 批量删除空闲会话：清理磁盘文件与 SQLite 记录
    bridge.handleRawBindingPayload('t-batch', JSON.stringify({
      reqId: 'req-del-ok',
      action: 'DELETE_CONVERSATIONS',
      payload: {
        conversationIds: ['conv-batch-1', 'conv-batch-2'],
      },
    }));
    const delOkResp = await waitForBridgeResp('req-del-ok');
    assert.equal(delOkResp.ok, true);
    assert.deepEqual(delOkResp.data.deletedIds.sort(), ['conv-batch-1', 'conv-batch-2']);
    assert.equal(existsSync(join(convDir, 'conv-batch-1.db')), false);
    assert.equal(existsSync(join(convDir, 'conv-batch-2.db')), false);
    assert.equal(existsSync(join(brainDir, 'conv-batch-1')), false);
    assert.equal(existsSync(join(brainDir, 'conv-batch-2')), false);
    assert.equal(existsSync(join(convDir, 'conv-batch-3.db')), true);

    const dbVerify = new DatabaseSync(dbPath, { readOnly: true });
    const remaining = dbVerify.prepare('SELECT conversation_id FROM conversation_summaries').all();
    dbVerify.close();
    assert.deepEqual(remaining.map((r) => r.conversation_id), ['conv-batch-3']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('workspace-manager: 会话列表按住 Ctrl 多选并右键批量置顶、归档与删除会话', async () => {
  const bundleSource = await readFile(new URL('../dist/workspace-runtime.js', import.meta.url), 'utf8');
  class MockElement {
    constructor(tagName) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.attributes = new Map();
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
      this.dataset = {};
      this.className = '';
      this.textContent = '';
      this.title = '';
      this.value = '';
      this.disabled = false;
      this.type = '';
      this.tabIndex = 0;
      this.scrollTop = 0;
      this.cssVars = new Map();
      this.style = {
        setProperty: (k, v) => {
          this.cssVars.set(k, String(v));
        },
      };
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get firstElementChild() { return this.children[0] || null; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    removeAttribute(k) { this.attributes.delete(k); }
    append(...nodes) { for (const n of nodes) this.appendChild(n); }
    appendChild(node) { if (!node) return node; node.parentElement = this; this.children.push(node); return node; }
    insertBefore(newNode, refNode) {
      if (!newNode) return newNode;
      newNode.parentElement = this;
      const idx = refNode ? this.children.indexOf(refNode) : -1;
      if (idx === -1) this.children.push(newNode);
      else this.children.splice(idx, 0, newNode);
      return newNode;
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    replaceChildren(...nodes) { for (const c of this.children) c.parentElement = null; this.children = []; this.append(...nodes); }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    click(extra = {}) {
      for (const fn of (this.listeners.get('click') || [])) {
        fn({ stopPropagation() {}, preventDefault() {}, target: this, ...extra });
      }
    }
    dispatchContextMenu(clientX, clientY) {
      for (const fn of (this.listeners.get('contextmenu') || [])) {
        fn({ clientX, clientY, stopPropagation() {}, preventDefault() {}, target: this });
      }
    }
    matches(selector) {
      const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        const attrMatch = part.match(/^\[([^=\]]+)="([^"]*)"\]$/);
        if (attrMatch && this.getAttribute(attrMatch[1]) === attrMatch[2]) return true;
        const bareAttrMatch = part.match(/^\[([^=\]]+)\]$/);
        if (bareAttrMatch && this.attributes.has(bareAttrMatch[1])) return true;
        if (part.startsWith('.') && this.className.split(/\s+/).includes(part.slice(1))) return true;
        if (part.toLowerCase() === this.tagName.toLowerCase()) return true;
      }
      return false;
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  }

  const docListeners = new Map();
  const doc = {
    hidden: false,
    documentElement: new MockElement('html'),
    head: new MockElement('head'),
    body: new MockElement('body'),
    createElement(tag) { return new MockElement(tag); },
    getElementById(id) { return this.documentElement.querySelectorAll('style').find((el) => el.id === id) || null; },
    querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
    querySelector(sel) { return this.documentElement.querySelector(sel); },
    addEventListener(type, fn) {
      const list = docListeners.get(type) || [];
      list.push(fn);
      docListeners.set(type, list);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type) || [];
      docListeners.set(type, list.filter((f) => f !== fn));
    },
  };
  doc.documentElement.append(doc.head, doc.body);
  const split = new MockElement('div');
  split.setAttribute('data-testid', 'sidebar-split');
  doc.body.append(split);

  let convList = [
    {
      id: 'c-multi-1',
      projectId: 'p1',
      title: '会话一',
      summary: '',
      runState: 'RUN_STATE_IDLE',
      isRunning: false,
      pinned: false,
      starred: false,
      archived: false,
      createTime: '',
      updateTime: '2026-12-11T03:00:00Z',
      updateTimeMs: 1765422000000,
    },
    {
      id: 'c-multi-2',
      projectId: 'p1',
      title: '会话二',
      summary: '',
      runState: 'RUN_STATE_IDLE',
      isRunning: false,
      pinned: false,
      starred: false,
      archived: false,
      createTime: '',
      updateTime: '2026-12-11T02:00:00Z',
      updateTimeMs: 1765421000000,
    },
    {
      id: 'c-multi-3',
      projectId: 'p1',
      title: '会话三',
      summary: '',
      runState: 'RUN_STATE_IDLE',
      isRunning: false,
      pinned: false,
      starred: false,
      archived: false,
      createTime: '',
      updateTime: '2026-12-11T01:00:00Z',
      updateTimeMs: 1765420000000,
    },
  ];
  const projList = [
    {
      id: 'p1',
      projectIds: ['p1'],
      name: 'Alpha Proj',
      folderPaths: ['D:\\proj-alpha'],
      primaryFolder: 'D:\\proj-alpha',
      folderExists: true,
      disambiguateLabel: '',
      conversationCount: 3,
      mtimeMs: 100,
      lastConversationTimeMs: 100,
      isVirtualUnassigned: false,
    },
  ];
  const bridgeCalls = [];

  const sandbox = {
    document: doc,
    location: { href: 'https://127.0.0.1:50421/c/c-multi-1?project=p1', origin: 'https://127.0.0.1:50421', pathname: '/c/c-multi-1', search: '?project=p1' },
    history: {
      pushState(_s, _t, nextUrl) {
        const u = new URL(nextUrl, 'https://127.0.0.1:50421');
        sandbox.location.href = u.href;
        sandbox.location.pathname = u.pathname;
        sandbox.location.search = u.search;
      },
    },
    PopStateEvent: class { constructor(type) { this.type = type; } },
    URL,
    Set,
    Map,
    Array,
    Object,
    Date,
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' }),
    window: null,
    dispatchEvent() {},
    __GRAVITYBOX_WORKSPACE_BOOT__: {
      runtimeId: 'test-conv-multi-select',
      locale: 'zh-Hans',
      prefs: { ...DEFAULT_WORKSPACE_PREFS, threeColumnEnabled: true },
    },
    __gravityboxWorkspaceBridge(raw) {
      const parsed = JSON.parse(raw);
      bridgeCalls.push(parsed);
      const reply = (data) =>
        sandbox.__GRAVITYBOX_WORKSPACE_V1__.onBridgeResponse({ reqId: parsed.reqId, ok: true, data });
      if (parsed.action === 'WORKSPACE_INIT') {
        reply({ prefs: sandbox.__GRAVITYBOX_WORKSPACE_BOOT__.prefs, locale: 'zh-Hans', projects: projList });
      } else if (parsed.action === 'LIST_CONVERSATIONS') {
        const onlyArchived = parsed.payload && parsed.payload.onlyArchived === true;
        const filtered = convList.filter((c) => (onlyArchived ? c.archived : !c.archived));
        reply({
          projectId: 'p1',
          conversations: filtered,
          nextPageToken: '',
          autoSelectedConversationId: filtered[0] ? filtered[0].id : null,
        });
      } else if (parsed.action === 'UPDATE_CONVERSATIONS') {
        const ids = new Set(parsed.payload.conversationIds || []);
        const ann = parsed.payload.annotations || {};
        convList = convList.map((c) => (ids.has(c.id) ? { ...c, ...ann } : c));
        reply({ updatedIds: [...ids], conversations: convList.filter((c) => ids.has(c.id)), failed: [] });
      } else if (parsed.action === 'DELETE_CONVERSATIONS') {
        const ids = new Set(parsed.payload.conversationIds || []);
        convList = convList.filter((c) => !ids.has(c.id));
        reply({ deletedConversationId: [...ids][0], deletedIds: [...ids], removedFilesCount: ids.size, projects: projList });
      }
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  runInNewContext(bundleSource, sandbox, { filename: 'workspace-runtime-multi-select.js' });
  await new Promise((r) => setTimeout(r, 30));

  // 1. 当前已高亮 c-multi-1，按住 Ctrl 点击 c-multi-2 应自动并入 c-multi-1 形成双选，且不切换当前会话路由
  doc.querySelector('[data-gb-conv-id="c-multi-2"]').click({ ctrlKey: true });
  assert.equal(sandbox.location.pathname, '/c/c-multi-1');
  assert.ok(doc.querySelector('[data-gb-conv-id="c-multi-1"]').className.includes('is-multi-selected'));
  assert.ok(doc.querySelector('[data-gb-conv-id="c-multi-2"]').className.includes('is-multi-selected'));

  // 在已多选状态下，按 Ctrl 取消 c-multi-1，再按 Ctrl 加选 c-multi-3 -> 选中 [c-multi-2, c-multi-3]
  doc.querySelector('[data-gb-conv-id="c-multi-1"]').click({ ctrlKey: true });
  doc.querySelector('[data-gb-conv-id="c-multi-3"]').click({ ctrlKey: true });
  assert.equal(doc.querySelector('[data-gb-conv-id="c-multi-1"]').className.includes('is-multi-selected'), false);
  assert.ok(doc.querySelector('[data-gb-conv-id="c-multi-2"]').className.includes('is-multi-selected'));
  assert.ok(doc.querySelector('[data-gb-conv-id="c-multi-3"]').className.includes('is-multi-selected'));

  // 2. 右键多选项仅展示：置顶、归档、删除会话…
  doc.querySelector('[data-gb-conv-id="c-multi-2"]').dispatchContextMenu(200, 220);
  const batchMenu = doc.querySelector('[data-gb-menu-scope="conversation-batch"]');
  assert.ok(batchMenu);
  const actions = batchMenu.querySelectorAll('.gb-ws-menu-item').map((el) => ({
    action: el.getAttribute('data-gb-conv-menu-action'),
    label: el.textContent,
  }));
  assert.deepEqual(actions, [
    { action: 'pin', label: '置顶' },
    { action: 'archive', label: '归档' },
    { action: 'delete', label: '删除会话…' },
  ]);

  // 3. 点击批量置顶
  batchMenu.querySelector('[data-gb-conv-menu-action="pin"]').click();
  await new Promise((r) => setTimeout(r, 30));
  const pinCall = bridgeCalls.find((c) => c.action === 'UPDATE_CONVERSATIONS');
  assert.ok(pinCall);
  assert.deepEqual(pinCall.payload.conversationIds, ['c-multi-2', 'c-multi-3']);
  assert.deepEqual(pinCall.payload.annotations, { pinned: true });

  // 4. 全部已置顶时再多选（先加选 c-multi-2 -> [c-multi-1, c-multi-2]，取消 c-multi-1 并加选 c-multi-3），右键未选中项应清除多选并显示单条菜单
  doc.querySelector('[data-gb-conv-id="c-multi-2"]').click({ ctrlKey: true });
  doc.querySelector('[data-gb-conv-id="c-multi-1"]').click({ ctrlKey: true });
  doc.querySelector('[data-gb-conv-id="c-multi-3"]').click({ ctrlKey: true });
  doc.querySelector('[data-gb-conv-id="c-multi-1"]').dispatchContextMenu(200, 240);
  assert.ok(doc.querySelector('[data-gb-menu-scope="conversation"]'));
  assert.equal(doc.querySelectorAll('.is-multi-selected').length, 0);

  doc.querySelector('[data-gb-conv-id="c-multi-2"]').click({ ctrlKey: true });
  doc.querySelector('[data-gb-conv-id="c-multi-1"]').click({ ctrlKey: true });
  doc.querySelector('[data-gb-conv-id="c-multi-3"]').click({ ctrlKey: true });
  doc.querySelector('[data-gb-conv-id="c-multi-3"]').dispatchContextMenu(200, 240);
  const batchMenu2 = doc.querySelector('[data-gb-menu-scope="conversation-batch"]');
  assert.ok(batchMenu2);
  const pinBtn2 = batchMenu2.querySelector('[data-gb-conv-menu-action="pin"]');
  assert.equal(pinBtn2.textContent, '取消置顶');

  // 点击批量归档
  batchMenu2.querySelector('[data-gb-conv-menu-action="archive"]').click();
  await new Promise((r) => setTimeout(r, 30));
  const archiveCall = bridgeCalls.filter((c) => c.action === 'UPDATE_CONVERSATIONS').pop();
  assert.deepEqual(archiveCall.payload.annotations, { archived: true });
  // 归档后当前列表仅剩 c-multi-1
  assert.equal(doc.querySelectorAll('[data-gb-conv-id]').length, 1);

  // 5. 测试批量删除确认弹窗（恢复两项用于删除）
  convList = convList.map((c) => ({ ...c, archived: false }));
  await sandbox.__GRAVITYBOX_WORKSPACE_V1__.loadProjectConversations('p1', { autoSelect: false });
  doc.querySelector('[data-gb-conv-id="c-multi-2"]').click({ ctrlKey: true });
  // 当前高亮为 c-multi-1，Ctrl+点 c-multi-2 后已选中 [c-multi-1, c-multi-2]
  assert.equal(doc.querySelectorAll('.is-multi-selected').length, 2);
  // 按 Esc 清空多选后再重新 Ctrl 多选
  for (const fn of (docListeners.get('keydown') || [])) {
    fn({ key: 'Escape', stopPropagation() {} });
  }
  assert.equal(doc.querySelectorAll('.is-multi-selected').length, 0);

  doc.querySelector('[data-gb-conv-id="c-multi-2"]').click({ ctrlKey: true });
  doc.querySelector('[data-gb-conv-id="c-multi-1"]').dispatchContextMenu(210, 210);
  const batchMenu3 = doc.querySelector('[data-gb-menu-scope="conversation-batch"]');
  assert.ok(batchMenu3);
  batchMenu3.querySelector('[data-gb-conv-menu-action="delete"]').click();

  const delModal = doc.querySelector('[data-gb-modal="delete-conversations"]');
  assert.ok(delModal);
  assert.equal(delModal.querySelectorAll('.gb-ws-del-row').length, 2);
  delModal.querySelector('[data-gb-modal-submit="true"]').click();
  await new Promise((r) => setTimeout(r, 30));

  const delCall = bridgeCalls.find((c) => c.action === 'DELETE_CONVERSATIONS');
  assert.ok(delCall);
  assert.deepEqual(delCall.payload.conversationIds, ['c-multi-1', 'c-multi-2']);
  assert.deepEqual(
    doc.querySelectorAll('[data-gb-conv-id]').map((el) => el.getAttribute('data-gb-conv-id')),
    ['c-multi-3']
  );

  sandbox.__GRAVITYBOX_WORKSPACE_V1__.dispose();
});

test('workspace-service: 过滤 agyhub 删除墓碑与缺失本地数据文件的幽灵会话并保持分页连续', async () => {
  const root = mkdtempSync(join(tmpdir(), 'gb-ws-ghost-filter-'));
  try {
    const convDir = join(root, 'conversations');
    mkdirSync(convDir, { recursive: true });
    writeFileSync(join(convDir, 'conv-valid-1.db'), 'ok1');
    writeFileSync(join(convDir, 'conv-valid-2.pb'), 'ok2');
    writeFileSync(join(convDir, 'conv-valid-3.db'), 'ok3');
    // 即使磁盘文件仍在，只要命中 agyhub 删除墓碑 field 2 也应过滤
    writeFileSync(join(convDir, 'conv-tombstone.db'), 'tomb');

    const dbPath = join(root, 'conversation_summaries.db');
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY,
        title TEXT,
        preview TEXT,
        project_id TEXT,
        workspace_uris TEXT,
        status TEXT,
        not_fully_idle INTEGER DEFAULT 0,
        parent_conversation_id TEXT DEFAULT '',
        last_modified_time TEXT
      );
    `);
    const ins = db.prepare(`
      INSERT INTO conversation_summaries
      (conversation_id, title, preview, project_id, workspace_uris, status, not_fully_idle, parent_conversation_id, last_modified_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    ins.run('conv-valid-1', 'Valid 1', '', 'default-cli-project', '[]', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-10T06:00:00Z');
    ins.run('conv-tombstone', 'Tombstone Chat', '', 'default-cli-project', '[]', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-10T05:30:00Z');
    ins.run('conv-missing-file', 'Ghost No File', '', 'default-cli-project', '[]', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-10T05:00:00Z');
    ins.run('conv-live-no-file', 'Live Memory Chat', '', 'default-cli-project', '[]', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-10T04:30:00Z');
    ins.run('conv-valid-2', 'Valid 2', '', 'default-cli-project', '[]', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-10T04:00:00Z');
    ins.run('conv-valid-3', 'Valid 3', '', 'default-cli-project', '[]', 'CASCADE_RUN_STATUS_IDLE', 0, '', '2026-12-10T03:00:00Z');
    db.close();

    const makeEntry = (cid, title) =>
      Buffer.concat([
        ProtobufWriter.encodeString(1, cid),
        ProtobufWriter.encodeLengthDelimited(2, ProtobufWriter.encodeString(1, title)),
      ]);
    const tombstoneEntry = Buffer.concat([
      ProtobufWriter.encodeString(1, 'conv-tombstone'),
      ProtobufWriter.encodeVarintField(2, 1797217527),
    ]);
    const agyhubPath = join(root, 'agyhub_summaries_proto.pb');
    writeFileSync(
      agyhubPath,
      Buffer.concat([
        ProtobufWriter.encodeLengthDelimited(1, makeEntry('conv-valid-1', 'Valid 1')),
        ProtobufWriter.encodeLengthDelimited(1, makeEntry('conv-tombstone', 'Tombstone Chat')),
        ProtobufWriter.encodeLengthDelimited(2, tombstoneEntry),
      ])
    );

    const expectedLsExe = resolveBundleLayout(applicationTarget().appPath).languageServerPath;
    const service = new WorkspaceService({
      geminiDir: root,
      summariesDbPath: dbPath,
      isWindowsPlatform: true,
      lsInspectImpl: async () => [
        {
          pid: 56789,
          exePath: expectedLsExe,
          cmdLine: `"${expectedLsExe}"`,
          ports: [54455],
          csrfToken: 'test-csrf',
        },
      ],
      rpcFetchImpl: async (_proto, _port, path) => {
        if (path.endsWith('/GetAllCascadeTrajectories')) {
          return {
            trajectorySummaries: {
              'conv-live-no-file': {
                summary: 'Live Memory Chat',
                status: 'CASCADE_RUN_STATUS_IDLE',
                lastModifiedTime: '2026-12-10T04:30:00Z',
              },
            },
          };
        }
        return {};
      },
    });

    // pageSize = 2：跳过 conv-tombstone 与 conv-missing-file，第 1 页应满额返回 [conv-valid-1, conv-live-no-file]
    const page1 = await service.listConversationsPage({ projectId: UNASSIGNED_PROJECT_ID, pageSize: 2 });
    assert.deepEqual(
      page1.conversations.map((c) => c.id),
      ['conv-valid-1', 'conv-live-no-file']
    );
    assert.ok(page1.nextPageToken);

    // 第 2 页应无缝衔接返回 [conv-valid-2, conv-valid-3]
    const page2 = await service.listConversationsPage({
      projectId: UNASSIGNED_PROJECT_ID,
      pageSize: 2,
      pageToken: page1.nextPageToken,
    });
    assert.deepEqual(
      page2.conversations.map((c) => c.id),
      ['conv-valid-2', 'conv-valid-3']
    );
    assert.equal(page2.nextPageToken, '');

    // 迁移列表同样不应展示墓碑或缺失本地文件的幽灵会话
    const migratable = await service.listMigratableConversations({ projectId: UNASSIGNED_PROJECT_ID });
    assert.deepEqual(
      migratable.map((c) => c.id),
      ['conv-valid-1', 'conv-valid-2', 'conv-valid-3']
    );

    // 删除 conv-valid-1 后应同步从 agyhub_summaries_proto.pb field 1 剔除并保留 field 2 墓碑
    await service.deleteConversations({ conversationIds: ['conv-valid-1'] });
    const agyAfter = await readFile(agyhubPath);
    assert.equal(agyAfter.includes(Buffer.from('conv-valid-1')), false);
    assert.equal(agyAfter.includes(Buffer.from('conv-tombstone')), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
