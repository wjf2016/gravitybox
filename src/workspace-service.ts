import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync, type Dirent } from 'node:fs';
import { lstat, mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { ProtobufReader, ProtobufWriter } from './protobuf.js';
import {
  extractTurnEventsFromRpcSteps,
  extractTurnEventsFromSqliteRows,
  formatConversationAsMarkdown,
  groupConversationTurns,
  type ExportedConversationResult,
  type RawConversationTurnEvent,
} from './conversation-export.js';
import type { WorkspaceProjectSortOrder } from './workspace-prefs.js';
import {
  collectLanguageServerCandidates,
  extractCsrfTokenFromCommand,
  extractCsrfTokenFromPsEnv,
  localRpcFetch,
  type ExecFileLike,
} from './account-probe.js';
import {
  applicationTarget,
  matchingTargetForLanguageServerCommand,
  resolveBundleLayout,
  type ApplicationTarget,
} from './application-target.js';
import { inspectBundle, resolveVerifiedLanguageServerPorts } from './discovery.js';
import { isWindows, lsInspect, pathsEqual, type Win32LsProcess } from './platform/index.js';
import {
  ANTIGRAVITY_CSRF_HEADER,
  CONNECT_PROTOCOL_HEADER,
  CONVERSATION_RPC_METHODS,
  LS_RPC_METHODS,
  conversationRpcPath,
  lsRpcPath,
} from './upstream/ls-protocol.js';

const execFileAsync = promisify(execFile);
const defaultExecFile: ExecFileLike = (file, args, options) =>
  execFileAsync(file, args, { encoding: 'utf8', ...options });

export const UNASSIGNED_PROJECT_ID = 'outside-of-project';
export const DEFAULT_CONVERSATION_PAGE_SIZE = 30;
export const MAX_CONVERSATION_PAGE_SIZE = 100;
const MAX_PROJECT_FILE_BYTES = 2 * 1024 * 1024;
const SQLITE_OFFSET_TOKEN_PREFIX = 'sqlite_offset:';

export interface WorkspaceProject {
  id: string;
  projectIds: string[];
  name: string;
  folderPaths: string[];
  primaryFolder: string;
  folderExists: boolean;
  disambiguateLabel: string;
  conversationCount: number;
  mtimeMs: number;
  lastConversationTimeMs: number;
  isVirtualUnassigned: boolean;
}

export type DeleteProjectMode =
  | 'move_to_unassigned'
  | 'move_to_project'
  | 'delete_conversations';

export interface MigratableConversationItem {
  id: string;
  projectId: string;
  title: string;
  isRunning: boolean;
  archived: boolean;
  updateTime: string;
  updateTimeMs: number;
}

export interface WorkspaceConversation {
  id: string;
  projectId: string;
  title: string;
  summary: string;
  runState: string;
  isRunning: boolean;
  pinned: boolean;
  starred: boolean;
  archived: boolean;
  createTime: string;
  updateTime: string;
  updateTimeMs: number;
}

export interface WorkspaceConversationPage {
  projectId: string;
  conversations: WorkspaceConversation[];
  nextPageToken: string;
  autoSelectedConversationId: string | null;
}

export type LocalConversationRpcFetch = (
  protocol: 'http' | 'https',
  port: number,
  path: string,
  csrfToken: string,
  body?: string,
  timeoutMs?: number,
  extraHeaders?: Record<string, string>
) => Promise<any>;

export interface WorkspaceServiceDeps {
  geminiDir?: string;
  target?: ApplicationTarget;
  lsInspectImpl?: () => Promise<Win32LsProcess[]>;
  execFileImpl?: ExecFileLike;
  rpcFetchImpl?: LocalConversationRpcFetch;
  isWindowsPlatform?: boolean;
  summariesDbPath?: string;
}

function parseFolderUriToPath(rawUri: unknown): string {
  if (typeof rawUri !== 'string' || !rawUri.trim()) return '';
  const trimmed = rawUri.trim();
  if (!trimmed.startsWith('file://')) return trimmed;
  try {
    return fileURLToPath(trimmed);
  } catch {
    try {
      return decodeURIComponent(trimmed.replace(/^file:\/\/\//i, '').replace(/^file:\/\//i, ''));
    } catch {
      return trimmed;
    }
  }
}

function extractFolderPathsFromProjectDoc(doc: any): string[] {
  const resources = doc?.projectResources?.resources;
  if (!Array.isArray(resources)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const res of resources) {
    if (!res || typeof res !== 'object') continue;
    const rawUri =
      res?.gitFolder?.folderUri ??
      res?.folder?.folderUri ??
      res?.localFolder?.folderUri ??
      res?.folderUri ??
      '';
    const parsed = parseFolderUriToPath(rawUri);
    if (parsed && !seen.has(parsed)) {
      seen.add(parsed);
      out.push(parsed);
    }
  }
  return out;
}

function normalizeFolderPathKey(folderPath: string, isWinPlatform = isWindows()): string {
  const unified = String(folderPath || '').trim().replaceAll('\\', '/');
  if (!unified) return '';
  // 保留 Windows 盘符根如 "d:/"，其余路径去掉末尾多余斜杠
  const trimmedTrailing = /^[a-zA-Z]:\/$/.test(unified) || unified === '/'
    ? unified
    : unified.replace(/\/+$/, '');
  return isWinPlatform ? trimmedTrailing.toLowerCase() : trimmedTrailing;
}

function isDirectoryExisting(folderPath: string): boolean {
  if (!folderPath) return false;
  try {
    return existsSync(folderPath) && statSync(folderPath).isDirectory();
  } catch {
    return false;
  }
}

function splitFolderSegments(folderPath: string): string[] {
  const cleaned = String(folderPath || '').trim().replaceAll('\\', '/').replace(/\/+$/, '');
  if (!cleaned) return [];
  return cleaned.split('/').filter(Boolean);
}

/**
 * 为名称相同的多个真实项目生成最短可区分的父级目录后缀；无重名时返回空字符串。
 */
export function applyProjectDisambiguation(projects: WorkspaceProject[]): WorkspaceProject[] {
  const groups = new Map<string, WorkspaceProject[]>();
  for (const proj of projects) {
    if (proj.isVirtualUnassigned) {
      proj.disambiguateLabel = '';
      continue;
    }
    const key = proj.name.trim().toLowerCase();
    const list = groups.get(key);
    if (list) list.push(proj);
    else groups.set(key, [proj]);
  }

  for (const list of groups.values()) {
    if (list.length <= 1) {
      for (const item of list) item.disambiguateLabel = '';
      continue;
    }
    const parentSegmentsList = list.map((item) => {
      const segs = splitFolderSegments(item.primaryFolder);
      return segs.length > 1 ? segs.slice(0, -1) : segs;
    });
    const maxDepth = parentSegmentsList.reduce((m, segs) => Math.max(m, segs.length), 0);
    let chosenDepth = Math.min(1, maxDepth);
    for (let depth = 1; depth <= Math.min(3, maxDepth); depth++) {
      const labels = parentSegmentsList.map((segs) => segs.slice(-depth).join('/'));
      if (new Set(labels).size === labels.length) {
        chosenDepth = depth;
        break;
      }
      chosenDepth = depth;
    }
    const rawLabels = parentSegmentsList.map((segs) => (chosenDepth > 0 ? segs.slice(-chosenDepth).join('/') : ''));
    const labelCounts = new Map<string, number>();
    for (const lbl of rawLabels) {
      labelCounts.set(lbl, (labelCounts.get(lbl) || 0) + 1);
    }
    for (let i = 0; i < list.length; i++) {
      const proj = list[i]!;
      const lbl = rawLabels[i] || '';
      if (!lbl) {
        proj.disambiguateLabel = proj.id.slice(0, 8);
      } else if ((labelCounts.get(lbl) || 0) > 1) {
        proj.disambiguateLabel = `${lbl} (${proj.id.slice(0, 6)})`;
      } else {
        proj.disambiguateLabel = lbl;
      }
    }
  }
  return projects;
}

function buildLocalFolderUri(folderPath: string): string {
  return pathToFileURL(resolve(folderPath)).toString();
}

function buildProjectDoc(id: string, name: string, folderUri: string): Record<string, unknown> {
  return {
    id,
    name,
    projectResources: {
      resources: [
        {
          folderUri,
        },
      ],
    },
    permissionGrants: {
      v2Migrated: true,
    },
  };
}

function updateProjectDocResources(doc: any, folderUri: string): Record<string, unknown> {
  const nextDoc: Record<string, unknown> = doc && typeof doc === 'object' ? { ...doc } : {};
  const existingResources =
    doc && doc.projectResources && Array.isArray(doc.projectResources.resources)
      ? doc.projectResources.resources
      : [];
  const firstRes = existingResources[0] && typeof existingResources[0] === 'object' ? { ...existingResources[0] } : null;
  let updatedFirst: Record<string, unknown>;
  if (firstRes && firstRes.gitFolder && typeof firstRes.gitFolder === 'object') {
    updatedFirst = { ...firstRes, gitFolder: { ...firstRes.gitFolder, folderUri } };
  } else if (firstRes && firstRes.folder && typeof firstRes.folder === 'object') {
    updatedFirst = { ...firstRes, folder: { ...firstRes.folder, folderUri } };
  } else if (firstRes && firstRes.localFolder && typeof firstRes.localFolder === 'object') {
    updatedFirst = { ...firstRes, localFolder: { ...firstRes.localFolder, folderUri } };
  } else {
    updatedFirst = { folderUri };
  }
  const restResources = existingResources.slice(1);
  const existingProjectResources =
    doc && doc.projectResources && typeof doc.projectResources === 'object' ? doc.projectResources : {};
  nextDoc.projectResources = {
    ...existingProjectResources,
    resources: [updatedFirst, ...restResources],
  };
  if (!nextDoc.permissionGrants || typeof nextDoc.permissionGrants !== 'object') {
    nextDoc.permissionGrants = { v2Migrated: true };
  }
  return nextDoc;
}

interface ParsedProtoField {
  fieldNumber: number;
  wireType: number;
  payload: Buffer;
  rawSlice: Buffer;
}

function parseProtoFields(buf: Buffer): ParsedProtoField[] | null {
  const fields: ParsedProtoField[] = [];
  let offset = 0;
  while (offset < buf.length) {
    const start = offset;
    const tagInfo = ProtobufReader.readVarint(buf, offset);
    if (!tagInfo || !Number.isSafeInteger(tagInfo[0]) || tagInfo[0] < 8 || tagInfo[0] > 0xffffffff) {
      return null;
    }
    const tag = tagInfo[0];
    const wireType = tag & 0x07;
    const fieldNumber = tag >>> 3;
    offset = tagInfo[1];
    if (wireType === 0) {
      const val = ProtobufReader.readVarint(buf, offset);
      if (!val) return null;
      offset = val[1];
      fields.push({
        fieldNumber,
        wireType,
        payload: buf.subarray(tagInfo[1], offset),
        rawSlice: buf.subarray(start, offset),
      });
    } else if (wireType === 1) {
      if (offset + 8 > buf.length) return null;
      offset += 8;
      fields.push({
        fieldNumber,
        wireType,
        payload: buf.subarray(tagInfo[1], offset),
        rawSlice: buf.subarray(start, offset),
      });
    } else if (wireType === 5) {
      if (offset + 4 > buf.length) return null;
      offset += 4;
      fields.push({
        fieldNumber,
        wireType,
        payload: buf.subarray(tagInfo[1], offset),
        rawSlice: buf.subarray(start, offset),
      });
    } else if (wireType === 2) {
      const lenInfo = ProtobufReader.readVarint(buf, offset);
      if (!lenInfo || !Number.isSafeInteger(lenInfo[0]) || lenInfo[0] < 0) return null;
      const len = lenInfo[0];
      const contentStart = lenInfo[1];
      if (contentStart + len > buf.length) return null;
      offset = contentStart + len;
      fields.push({
        fieldNumber,
        wireType,
        payload: buf.subarray(contentStart, offset),
        rawSlice: buf.subarray(start, offset),
      });
    } else {
      return null;
    }
  }
  return fields;
}

function buildWorkspaceSubMessagePayload(folderUri: string): Buffer {
  return Buffer.concat([
    ProtobufWriter.encodeString(1, folderUri),
    ProtobufWriter.encodeString(2, folderUri),
  ]);
}

function rewriteWorkspaceSubMessage(buf: Buffer, folderUri: string): Buffer {
  const fields = parseProtoFields(buf);
  if (!fields) return buf;
  const out: Buffer[] = [];
  let wroteF1 = false;
  let wroteF2 = false;
  for (const f of fields) {
    if (f.fieldNumber === 1 && f.wireType === 2) {
      out.push(ProtobufWriter.encodeString(1, folderUri));
      wroteF1 = true;
    } else if (f.fieldNumber === 2 && f.wireType === 2) {
      out.push(ProtobufWriter.encodeString(2, folderUri));
      wroteF2 = true;
    } else if (f.fieldNumber === 3 || f.fieldNumber === 4) {
      // 目标目录切换后丢弃旧 Git remote / branch，避免误展示旧仓库信息
      continue;
    } else {
      out.push(f.rawSlice);
    }
  }
  if (!wroteF1) out.push(ProtobufWriter.encodeString(1, folderUri));
  if (!wroteF2) out.push(ProtobufWriter.encodeString(2, folderUri));
  return Buffer.concat(out);
}

function rewriteMetadataSubMessage(buf: Buffer, targetProjectId: string, folderUri: string): Buffer {
  const fields = parseProtoFields(buf);
  if (!fields) return buf;
  const out: Buffer[] = [];
  let keptFirstWorkspace = false;
  let wroteF7 = false;
  let wroteF18 = false;
  for (const f of fields) {
    if (f.fieldNumber === 1 && f.wireType === 2) {
      // 迁往无项目 (folderUri='') 时彻底剔除旧工作区，避免按工作区路径反推回旧项目
      if (folderUri && !keptFirstWorkspace) {
        out.push(ProtobufWriter.encodeLengthDelimited(1, rewriteWorkspaceSubMessage(f.payload, folderUri)));
        keptFirstWorkspace = true;
      }
    } else if (f.fieldNumber === 7 && f.wireType === 2) {
      if (folderUri && !wroteF7) {
        out.push(ProtobufWriter.encodeString(7, folderUri));
        wroteF7 = true;
      }
    } else if (f.fieldNumber === 18 && f.wireType === 2) {
      out.push(ProtobufWriter.encodeString(18, targetProjectId));
      wroteF18 = true;
    } else {
      out.push(f.rawSlice);
    }
  }
  if (folderUri && !keptFirstWorkspace) {
    out.push(ProtobufWriter.encodeLengthDelimited(1, buildWorkspaceSubMessagePayload(folderUri)));
  }
  if (folderUri && !wroteF7) {
    out.push(ProtobufWriter.encodeString(7, folderUri));
  }
  if (!wroteF18) {
    out.push(ProtobufWriter.encodeString(18, targetProjectId));
  }
  return Buffer.concat(out);
}

/**
 * 无损更新单会话数据库 trajectory_metadata_blob (CascadeTrajectoryMetadata) 中的 project_id 与工作区路径。
 */
export function rewriteTrajectoryMetadataProject(
  rawMetadata: unknown,
  targetProjectId: string,
  targetFolderUri: string
): Uint8Array | null {
  if (!(rawMetadata instanceof Uint8Array) || rawMetadata.length === 0) return null;
  const buf = Buffer.from(rawMetadata);
  return rewriteMetadataSubMessage(buf, targetProjectId, targetFolderUri);
}

/**
 * 无损更新 conversation_summaries.raw_summary Protobuf 中的 project_id (f17.f18) 与工作区路径 (f9 / f17.f1 / f17.f7)。
 */
export function rewriteRawSummaryProject(
  rawSummary: unknown,
  targetProjectId: string,
  targetFolderUri: string
): Uint8Array | null {
  if (!(rawSummary instanceof Uint8Array) || rawSummary.length === 0) return null;
  const buf = Buffer.from(rawSummary);
  const fields = parseProtoFields(buf);
  if (!fields) return rawSummary;
  const out: Buffer[] = [];
  let keptFirstWorkspace = false;
  let wroteMetadata = false;
  for (const f of fields) {
    if (f.fieldNumber === 9 && f.wireType === 2) {
      if (targetFolderUri && !keptFirstWorkspace) {
        out.push(ProtobufWriter.encodeLengthDelimited(9, rewriteWorkspaceSubMessage(f.payload, targetFolderUri)));
        keptFirstWorkspace = true;
      }
    } else if (f.fieldNumber === 17 && f.wireType === 2) {
      out.push(
        ProtobufWriter.encodeLengthDelimited(
          17,
          rewriteMetadataSubMessage(f.payload, targetProjectId, targetFolderUri)
        )
      );
      wroteMetadata = true;
    } else {
      out.push(f.rawSlice);
    }
  }
  if (targetFolderUri && !keptFirstWorkspace) {
    out.push(ProtobufWriter.encodeLengthDelimited(9, buildWorkspaceSubMessagePayload(targetFolderUri)));
  }
  if (!wroteMetadata) {
    const metaPayload = targetFolderUri
      ? Buffer.concat([
          ProtobufWriter.encodeLengthDelimited(1, buildWorkspaceSubMessagePayload(targetFolderUri)),
          ProtobufWriter.encodeString(7, targetFolderUri),
          ProtobufWriter.encodeString(18, targetProjectId),
        ])
      : ProtobufWriter.encodeString(18, targetProjectId);
    out.push(ProtobufWriter.encodeLengthDelimited(17, metaPayload));
  }
  return Buffer.concat(out);
}

/**
 * 无损更新 agyhub_summaries_proto.pb 中指定会话条目的项目归属，保留其余会话与删除墓碑字段。
 */
export function rewriteAgyhubSummariesProto(
  rawProto: unknown,
  targetIds: ReadonlySet<string>,
  targetProjectId: string,
  targetFolderUri: string
): Uint8Array | null {
  if (!(rawProto instanceof Uint8Array) || rawProto.length === 0 || targetIds.size === 0) {
    return null;
  }
  const buf = Buffer.from(rawProto);
  const topFields = parseProtoFields(buf);
  if (!topFields) return null;
  const out: Buffer[] = [];
  let changed = false;

  for (const f of topFields) {
    if (f.fieldNumber !== 1 || f.wireType !== 2) {
      out.push(f.rawSlice);
      continue;
    }
    const entryFields = parseProtoFields(f.payload);
    if (!entryFields) {
      out.push(f.rawSlice);
      continue;
    }
    const keyField = entryFields.find((ef) => ef.fieldNumber === 1 && ef.wireType === 2);
    const cid = keyField ? keyField.payload.toString('utf8') : '';
    if (!cid || !targetIds.has(cid)) {
      out.push(f.rawSlice);
      continue;
    }
    let entryChanged = false;
    const nextEntryOut: Buffer[] = [];
    for (const ef of entryFields) {
      if (ef.fieldNumber === 2 && ef.wireType === 2) {
        const rewritten = rewriteRawSummaryProject(ef.payload, targetProjectId, targetFolderUri);
        if (rewritten && !Buffer.from(ef.payload).equals(Buffer.from(rewritten))) {
          nextEntryOut.push(ProtobufWriter.encodeLengthDelimited(2, Buffer.from(rewritten)));
          entryChanged = true;
          continue;
        }
      }
      nextEntryOut.push(ef.rawSlice);
    }
    if (entryChanged) {
      out.push(ProtobufWriter.encodeLengthDelimited(1, Buffer.concat(nextEntryOut)));
      changed = true;
    } else {
      out.push(f.rawSlice);
    }
  }

  return changed ? Buffer.concat(out) : null;
}

/**
 * 读取 agyhub_summaries_proto.pb 中 field 2（官方删除墓碑）标记的会话 ID 集合。
 */
export function parseAgyhubTombstoneIds(rawProto: unknown): Set<string> {
  const ids = new Set<string>();
  if (!(rawProto instanceof Uint8Array) || rawProto.length === 0) {
    return ids;
  }
  const topFields = parseProtoFields(Buffer.from(rawProto));
  if (!topFields) return ids;
  for (const f of topFields) {
    if (f.fieldNumber !== 2 || f.wireType !== 2) continue;
    const cid = ProtobufReader.findString(f.payload, 1);
    if (cid && cid.trim()) {
      ids.add(cid.trim());
    }
  }
  return ids;
}

/**
 * 从 agyhub_summaries_proto.pb 的 field 1 摘要列表中剔除指定会话 ID，完整保留其余条目与 field 2 墓碑。
 */
export function stripAgyhubSummariesByIds(
  rawProto: unknown,
  targetIds: ReadonlySet<string>
): Uint8Array | null {
  if (!(rawProto instanceof Uint8Array) || rawProto.length === 0 || targetIds.size === 0) {
    return null;
  }
  const topFields = parseProtoFields(Buffer.from(rawProto));
  if (!topFields) return null;
  const out: Buffer[] = [];
  let changed = false;
  for (const f of topFields) {
    if (f.fieldNumber === 1 && f.wireType === 2) {
      const entryFields = parseProtoFields(f.payload);
      if (entryFields) {
        const keyField = entryFields.find((ef) => ef.fieldNumber === 1 && ef.wireType === 2);
        const cid = keyField ? keyField.payload.toString('utf8').trim() : '';
        if (cid && targetIds.has(cid)) {
          changed = true;
          continue;
        }
      }
    }
    out.push(f.rawSlice);
  }
  return changed ? Buffer.concat(out) : null;
}

const TRAILING_NUMERIC_SUFFIX_RE = /^(.+?)\s+\d+$/;

function pickCleanProjectName(candidates: Array<{ name: string; primaryFolder: string; id: string }>): string {
  const nonNumbered = candidates.find((c) => !TRAILING_NUMERIC_SUFFIX_RE.test(c.name));
  if (nonNumbered) return nonNumbered.name;
  const first = candidates[0];
  if (!first) return '';
  const folderBase = first.primaryFolder ? basename(first.primaryFolder.replace(/[\\/]+$/, '')) : '';
  const match = TRAILING_NUMERIC_SUFFIX_RE.exec(first.name);
  const prefix = match && typeof match[1] === 'string' ? match[1].trim() : '';
  if (prefix && folderBase && prefix.toLowerCase() === folderBase.toLowerCase()) {
    return folderBase;
  }
  return first.name;
}

async function readProjectConversationStats(
  summariesDbPath: string
): Promise<Map<string, { count: number; lastConversationTimeMs: number }>> {
  const stats = new Map<string, { count: number; lastConversationTimeMs: number }>();
  if (!summariesDbPath || !existsSync(summariesDbPath)) return stats;
  let db: DatabaseSync | undefined;
  try {
    const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
    db = new SqliteDatabaseSync(summariesDbPath, { readOnly: true, timeout: 1000 });
    const rows = db.prepare(`
      SELECT project_id, COUNT(*) AS cnt, MAX(last_modified_time) AS last_ts
      FROM conversation_summaries
      WHERE parent_conversation_id = ''
      GROUP BY project_id
    `).all() as Array<{ project_id?: unknown; cnt?: unknown; last_ts?: unknown }>;
    for (const row of rows) {
      const pid = typeof row.project_id === 'string' ? row.project_id.trim() : '';
      if (!pid) continue;
      const count = Number(row.cnt) || 0;
      const lastConversationTimeMs = parseTimestampMs(row.last_ts);
      stats.set(pid, { count, lastConversationTimeMs });
    }
  } catch {
    // 统计查询异常时安全回退空 Map，不影响项目列表展示
  } finally {
    try {
      db?.close();
    } catch {}
  }
  return stats;
}

export function sortWorkspaceProjects(
  projects: readonly WorkspaceProject[],
  sortOrder: WorkspaceProjectSortOrder = 'recent_desc'
): WorkspaceProject[] {
  const real: WorkspaceProject[] = [];
  const unassigned: WorkspaceProject[] = [];
  for (const p of projects) {
    if (p.isVirtualUnassigned) unassigned.push(p);
    else real.push(p);
  }

  real.sort((a, b) => {
    if (sortOrder === 'name_asc') {
      const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
      return cmp !== 0 ? cmp : b.lastConversationTimeMs - a.lastConversationTimeMs;
    }
    if (sortOrder === 'name_desc') {
      const cmp = b.name.localeCompare(a.name, undefined, { sensitivity: 'base', numeric: true });
      return cmp !== 0 ? cmp : b.lastConversationTimeMs - a.lastConversationTimeMs;
    }
    if (sortOrder === 'recent_asc') {
      const aHas = a.lastConversationTimeMs > 0;
      const bHas = b.lastConversationTimeMs > 0;
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (a.lastConversationTimeMs !== b.lastConversationTimeMs) {
        return a.lastConversationTimeMs - b.lastConversationTimeMs;
      }
      if (a.mtimeMs !== b.mtimeMs) return a.mtimeMs - b.mtimeMs;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
    }
    // 默认 'recent_desc'：最近有对话的排在前面
    if (b.lastConversationTimeMs !== a.lastConversationTimeMs) {
      return b.lastConversationTimeMs - a.lastConversationTimeMs;
    }
    if (b.mtimeMs !== a.mtimeMs) return b.mtimeMs - a.mtimeMs;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  });

  return real.concat(unassigned);
}

/**
 * 读取本地 ~/.gemini/config/projects/*.json 列出全部真实项目：
 * - 自动排除插件 sidecar 虚拟条目
 * - 同物理路径的重复项目记录自动合并为一个展示项（保留全部关联 projectIds 供查询全部历史会话）
 * - 融合本地 conversation_summaries.db 对话时间统计并按指定方式排序，底部固定「无项目」虚拟分组
 */
export async function listLocalProjects(
  geminiDir: string = process.env.GRAVITYBOX_GEMINI_DIR || process.env.GEMINI_DIR || join(homedir(), '.gemini'),
  options: { summariesDbPath?: string; sortOrder?: WorkspaceProjectSortOrder; isWindowsPlatform?: boolean } = {}
): Promise<WorkspaceProject[]> {
  const projectsDir = join(geminiDir, 'config', 'projects');
  const summariesDbPath = options.summariesDbPath ?? join(geminiDir, 'antigravity', 'conversation_summaries.db');
  const sortOrder = options.sortOrder ?? 'recent_desc';
  const isWin = options.isWindowsPlatform ?? isWindows();

  let entries: Dirent[] = [];
  try {
    entries = await readdir(projectsDir, { withFileTypes: true });
  } catch {
    entries = [];
  }

  interface RawProjectEntry {
    id: string;
    name: string;
    folderPaths: string[];
    primaryFolder: string;
    mtimeMs: number;
    chatCount: number;
    lastConversationTimeMs: number;
    groupKey: string;
  }

  const convStats = await readProjectConversationStats(summariesDbPath);
  const grouped = new Map<string, RawProjectEntry[]>();

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const filePath = join(projectsDir, entry.name);
    try {
      const st = await lstat(filePath);
      if (st.isSymbolicLink() || !st.isFile() || st.size > MAX_PROJECT_FILE_BYTES) continue;
      const raw = await readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      // 排除扩展内置 sidecar（如 swarm_board / compose-preview / device-hub）
      if (parsed?.sidecar && typeof parsed.sidecar === 'object') continue;
      const id = typeof parsed?.id === 'string' && parsed.id.trim()
        ? parsed.id.trim()
        : entry.name.replace(/\.json$/i, '');
      if (!id || id === UNASSIGNED_PROJECT_ID) continue;
      const name = typeof parsed?.name === 'string' && parsed.name.trim() ? parsed.name.trim() : id;
      const folderPaths = extractFolderPathsFromProjectDoc(parsed);
      const primaryFolder = folderPaths[0] ?? '';
      const pathKey = primaryFolder ? normalizeFolderPathKey(primaryFolder, isWin) : '';
      const groupKey = pathKey ? `path:${pathKey}` : `id:${id}`;
      const stat = convStats.get(id);
      const item: RawProjectEntry = {
        id,
        name,
        folderPaths,
        primaryFolder,
        mtimeMs: Number.isFinite(st.mtimeMs) ? st.mtimeMs : 0,
        chatCount: stat?.count ?? 0,
        lastConversationTimeMs: stat?.lastConversationTimeMs ?? 0,
        groupKey,
      };
      const bucket = grouped.get(groupKey);
      if (bucket) bucket.push(item);
      else grouped.set(groupKey, [item]);
    } catch {
      // 跳过损坏或无法解析的单条项目配置，避免影响整体项目列表加载
    }
  }

  const projects: WorkspaceProject[] = [];
  for (const bucket of grouped.values()) {
    bucket.sort((a, b) => {
      if (b.lastConversationTimeMs !== a.lastConversationTimeMs) {
        return b.lastConversationTimeMs - a.lastConversationTimeMs;
      }
      if (b.chatCount !== a.chatCount) return b.chatCount - a.chatCount;
      const aNum = TRAILING_NUMERIC_SUFFIX_RE.test(a.name);
      const bNum = TRAILING_NUMERIC_SUFFIX_RE.test(b.name);
      if (aNum !== bNum) return aNum ? 1 : -1;
      if (b.mtimeMs !== a.mtimeMs) return b.mtimeMs - a.mtimeMs;
      return a.id.localeCompare(b.id);
    });
    const primary = bucket[0]!;
    const mergedIds: string[] = [];
    const seenIds = new Set<string>();
    let maxMtime = 0;
    let maxConvTime = 0;
    let totalChats = 0;
    for (const item of bucket) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        mergedIds.push(item.id);
      }
      totalChats += item.chatCount;
      if (item.mtimeMs > maxMtime) maxMtime = item.mtimeMs;
      if (item.lastConversationTimeMs > maxConvTime) maxConvTime = item.lastConversationTimeMs;
    }
    projects.push({
      id: primary.id,
      projectIds: mergedIds,
      name: pickCleanProjectName(bucket),
      folderPaths: primary.folderPaths,
      primaryFolder: primary.primaryFolder,
      folderExists: isDirectoryExisting(primary.primaryFolder),
      disambiguateLabel: '',
      conversationCount: totalChats,
      mtimeMs: maxMtime,
      lastConversationTimeMs: maxConvTime,
      isVirtualUnassigned: false,
    });
  }

  const unassignedStat = convStats.get(UNASSIGNED_PROJECT_ID);
  const emptyStat = convStats.get('');
  const cliStat = convStats.get('default-cli-project');
  const unassignedCount =
    (unassignedStat ? unassignedStat.count : 0) +
    (emptyStat ? emptyStat.count : 0) +
    (cliStat ? cliStat.count : 0);
  const unassignedLastConv = Math.max(
    unassignedStat ? unassignedStat.lastConversationTimeMs : 0,
    emptyStat ? emptyStat.lastConversationTimeMs : 0,
    cliStat ? cliStat.lastConversationTimeMs : 0
  );

  projects.push({
    id: UNASSIGNED_PROJECT_ID,
    projectIds: [UNASSIGNED_PROJECT_ID],
    name: UNASSIGNED_PROJECT_ID,
    folderPaths: [],
    primaryFolder: '',
    folderExists: true,
    disambiguateLabel: '',
    conversationCount: unassignedCount,
    mtimeMs: 0,
    lastConversationTimeMs: unassignedLastConv,
    isVirtualUnassigned: true,
  });

  applyProjectDisambiguation(projects);
  return sortWorkspaceProjects(projects, sortOrder);
}

function parseTimestampMs(raw: unknown): number {
  if (typeof raw !== 'string' || !raw.trim()) return 0;
  // 兼容 SQLite datetime 字符串（如 "2026-12-07 01:58:09.3113374+00:00"）
  const normalized = raw.includes(' ') && !raw.includes('T') ? raw.replace(' ', 'T') : raw;
  const ts = Date.parse(normalized);
  return Number.isFinite(ts) ? ts : 0;
}

export function normalizeConversationRecord(raw: any): WorkspaceConversation | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) return null;
  const meta = raw.metadata && typeof raw.metadata === 'object' ? raw.metadata : {};
  if (typeof meta.parentConversationId === 'string' && meta.parentConversationId.trim()) {
    return null;
  }
  const annotations = raw.annotations && typeof raw.annotations === 'object' ? raw.annotations : {};
  const state = raw.state && typeof raw.state === 'object' ? raw.state : {};
  const summary = typeof state.summary === 'string' ? state.summary.trim() : '';
  const titleRaw = typeof annotations.title === 'string' ? annotations.title.trim() : '';
  const title = titleRaw || summary || id;
  const runState = typeof state.runState === 'string' ? state.runState.trim() : 'RUN_STATE_IDLE';
  const createTime = typeof meta.createTime === 'string' ? meta.createTime : '';
  const updateTime = typeof state.updateTime === 'string' && state.updateTime ? state.updateTime : createTime;
  return {
    id,
    projectId: typeof meta.projectId === 'string' && meta.projectId.trim() ? meta.projectId.trim() : UNASSIGNED_PROJECT_ID,
    title,
    summary,
    runState,
    isRunning: runState === 'RUN_STATE_RUNNING',
    pinned: annotations.pinned === true,
    starred: annotations.starred === true,
    archived: annotations.archived === true,
    createTime,
    updateTime,
    updateTimeMs: parseTimestampMs(updateTime),
  };
}

export function sortWorkspaceConversations(conversations: readonly WorkspaceConversation[]): WorkspaceConversation[] {
  return [...conversations].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.isRunning !== b.isRunning) return a.isRunning ? -1 : 1;
    if (b.updateTimeMs !== a.updateTimeMs) return b.updateTimeMs - a.updateTimeMs;
    return a.id.localeCompare(b.id);
  });
}

/**
 * 切换项目时自动选中规则：
 * 1. 优先选择最近更新的进行中会话（RUN_STATE_RUNNING）
 * 2. 无进行中会话时选择最近更新的非归档历史会话（兜底选第一条）
 */
export function pickAutoSelectedConversation(conversations: readonly WorkspaceConversation[]): string | null {
  if (!conversations.length) return null;
  let bestRunning: WorkspaceConversation | null = null;
  let bestLatest: WorkspaceConversation | null = null;
  for (const conv of conversations) {
    if (conv.isRunning && (!bestRunning || conv.updateTimeMs > bestRunning.updateTimeMs)) {
      bestRunning = conv;
    }
    if (!conv.archived && (!bestLatest || conv.updateTimeMs > bestLatest.updateTimeMs)) {
      bestLatest = conv;
    }
  }
  return bestRunning?.id ?? bestLatest?.id ?? conversations[0]?.id ?? null;
}

function isPidAlive(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

interface VerifiedConversationEndpoint {
  pid: number;
  port: number;
  protocol: 'http' | 'https';
  csrfToken: string;
  verifiedAtMs: number;
}

interface LiveTrajectoryMeta {
  isRunning: boolean;
  summary: string;
  lastModifiedTime: string;
  annotationsTitle: string;
  pinned?: boolean;
  archived?: boolean;
}

const ENDPOINT_CACHE_TTL_MS = 15_000;

/**
 * 提供项目清单读取与高性能分页会话查询/创建/更新：
 * - 分页查询优先读取本地只读 SQLite (`conversation_summaries.db`) 并融合 12ms 实时轨迹状态，避免千级历史下 RPC 全量过滤超时；
 * - 无本地 SQLite（或单测 mock RPC 场景）时自动走官方 `ConversationService/ListConversations`；
 * - 新建会话与更新注解（置顶/归档）严格调用官方 `ConversationService`。
 */
export class WorkspaceService {
  private readonly geminiDir: string;
  private readonly summariesDbPath: string;
  private readonly target: ApplicationTarget;
  private readonly lsInspectImpl?: () => Promise<Win32LsProcess[]>;
  private readonly execFileImpl: ExecFileLike;
  private readonly rpcFetchImpl: LocalConversationRpcFetch;
  private readonly useWindowsInspect: boolean;
  private readonly hasExplicitSummariesDbPath: boolean;
  private cachedEndpoint: VerifiedConversationEndpoint | null = null;
  private readonly annotationOverrides = new Map<string, { pinned?: boolean; archived?: boolean; title?: string }>();
  private readonly recentCreatedByProject = new Map<string, WorkspaceConversation[]>();
  private archivedCache: { ids: Set<string>; expiresAtMs: number } | null = null;
  private tombstoneCache: { ids: Set<string>; path: string; mtimeMs: number; size: number; expiresAtMs: number } | null = null;
  private aliasMapCache: { byId: Map<string, string[]>; expiresAtMs: number } | null = null;
  private readonly recentProjectActivityMs = new Map<string, number>();

  constructor(deps: WorkspaceServiceDeps = {}) {
    this.geminiDir =
      deps.geminiDir || process.env.GRAVITYBOX_GEMINI_DIR || process.env.GEMINI_DIR || join(homedir(), '.gemini');
    this.summariesDbPath = deps.summariesDbPath ?? join(this.geminiDir, 'antigravity', 'conversation_summaries.db');
    this.hasExplicitSummariesDbPath = Boolean(deps.summariesDbPath);
    this.target = deps.target ?? applicationTarget();
    this.lsInspectImpl = deps.lsInspectImpl;
    this.execFileImpl = deps.execFileImpl ?? defaultExecFile;
    this.rpcFetchImpl = deps.rpcFetchImpl ?? localRpcFetch;
    this.useWindowsInspect = deps.isWindowsPlatform ?? isWindows();
  }

  public clearEndpointCache(): void {
    this.cachedEndpoint = null;
  }

  private recordProjectActivity(projectIds: readonly string[], timestampMs: number): void {
    if (!Number.isFinite(timestampMs) || timestampMs <= 0) return;
    for (const rawId of projectIds) {
      const pid = typeof rawId === 'string' ? rawId.trim() : '';
      if (!pid) continue;
      const prev = this.recentProjectActivityMs.get(pid) || 0;
      if (timestampMs > prev) {
        this.recentProjectActivityMs.set(pid, timestampMs);
      }
    }
  }

  public async listProjects(sortOrder: WorkspaceProjectSortOrder = 'recent_desc'): Promise<WorkspaceProject[]> {
    const projects = await listLocalProjects(this.geminiDir, {
      summariesDbPath: this.summariesDbPath,
      sortOrder,
      isWindowsPlatform: this.useWindowsInspect,
    });
    let updatedActivity = false;
    if (this.recentProjectActivityMs.size > 0) {
      for (const proj of projects) {
        let maxTs = proj.lastConversationTimeMs;
        for (const pid of proj.projectIds) {
          const recentTs = this.recentProjectActivityMs.get(pid) || 0;
          if (recentTs > maxTs) {
            maxTs = recentTs;
          }
        }
        if (maxTs > proj.lastConversationTimeMs) {
          proj.lastConversationTimeMs = maxTs;
          updatedActivity = true;
        }
      }
    }
    const sortedProjects = updatedActivity ? sortWorkspaceProjects(projects, sortOrder) : projects;
    const byId = new Map<string, string[]>();
    for (const p of sortedProjects) {
      for (const pid of p.projectIds) {
        byId.set(pid, p.projectIds);
      }
    }
    this.aliasMapCache = { byId, expiresAtMs: Date.now() + 10_000 };
    return sortedProjects;
  }

  private async resolveAliasProjectIds(projectId: string, provided?: readonly string[]): Promise<string[]> {
    const clean = new Set<string>();
    if (projectId) clean.add(projectId);
    if (Array.isArray(provided)) {
      for (const item of provided) {
        if (typeof item === 'string' && item.trim()) clean.add(item.trim());
      }
    }
    if (clean.size > 1 || projectId === UNASSIGNED_PROJECT_ID) {
      return [...clean];
    }
    const now = Date.now();
    if (!this.aliasMapCache || this.aliasMapCache.expiresAtMs <= now) {
      await this.listProjects();
    }
    const mapped = this.aliasMapCache?.byId.get(projectId);
    if (mapped) {
      for (const pid of mapped) clean.add(pid);
    }
    return [...clean];
  }

  private buildHeaders(csrfToken: string): Record<string, string> {
    return {
      [CONNECT_PROTOCOL_HEADER]: '1',
      [ANTIGRAVITY_CSRF_HEADER]: csrfToken,
    };
  }

  private async probeEndpointPort(
    pid: number,
    csrfToken: string,
    ports: readonly number[],
    preferredProtocol?: 'http' | 'https'
  ): Promise<VerifiedConversationEndpoint | null> {
    const protocols: Array<'http' | 'https'> = preferredProtocol
      ? [preferredProtocol, preferredProtocol === 'http' ? 'https' : 'http']
      : ['http', 'https'];
    const probePath = lsRpcPath(LS_RPC_METHODS.GET_ALL_CASCADE_TRAJECTORIES);
    const headers = this.buildHeaders(csrfToken);
    const candidates: Array<{ port: number; protocol: 'http' | 'https' }> = [];
    for (const port of ports) {
      if (!Number.isInteger(port) || port < 1 || port > 65535) continue;
      for (const protocol of protocols) {
        candidates.push({ port, protocol });
      }
    }
    if (candidates.length === 0) return null;

    try {
      return await Promise.any(
        candidates.map(async ({ port, protocol }) => {
          try {
            const data = await this.rpcFetchImpl(protocol, port, probePath, csrfToken, '{}', 1200, headers);
            if (data && typeof data === 'object' && ('trajectorySummaries' in data || Array.isArray(data.conversations))) {
              return { pid, port, protocol, csrfToken, verifiedAtMs: Date.now() };
            }
          } catch {
            // 仅实现 ListConversations 的 mock 或未就绪端口继续尝试 ListConversations 探测
          }
          // 某些测试 mock 只响应 ListConversations，补探一次轻量 pageSize=1
          try {
            const listPath = conversationRpcPath(CONVERSATION_RPC_METHODS.LIST_CONVERSATIONS);
            const listData = await this.rpcFetchImpl(
              protocol,
              port,
              listPath,
              csrfToken,
              JSON.stringify({ pageSize: 1 }),
              1200,
              headers
            );
            if (listData && typeof listData === 'object' && Array.isArray(listData.conversations)) {
              return { pid, port, protocol, csrfToken, verifiedAtMs: Date.now() };
            }
          } catch {
            // 探测失败交给 Promise.any 汇总
          }
          throw new Error('probe_mismatch');
        })
      );
    } catch {
      return null;
    }
  }

  private async resolveConversationEndpoint(): Promise<VerifiedConversationEndpoint | null> {
    const now = Date.now();
    if (
      this.cachedEndpoint &&
      now - this.cachedEndpoint.verifiedAtMs < ENDPOINT_CACHE_TTL_MS &&
      (this.lsInspectImpl !== undefined || isPidAlive(this.cachedEndpoint.pid))
    ) {
      return this.cachedEndpoint;
    }

    const useRealBundleCheck = this.rpcFetchImpl === localRpcFetch;

    if (this.lsInspectImpl || (this.useWindowsInspect && !this.lsInspectImpl)) {
      const inspectFn = this.lsInspectImpl ?? (() => lsInspect());
      const layout = resolveBundleLayout(this.target.appPath);
      const processes = await inspectFn().catch(() => [] as Win32LsProcess[]);
      const verifiedApps = new Set<string>();
      for (const proc of processes) {
        if (!Number.isSafeInteger(proc.pid) || proc.pid <= 0) continue;
        let matchedTarget: ApplicationTarget | null = null;
        if (proc.exePath && pathsEqual(proc.exePath, layout.languageServerPath, 'win32')) {
          const dataDirMatch = proc.cmdLine?.match(/(?:^|\s)--app_data_dir(?:=|\s+)(?:"([^"]+)"|([^\s"]+))/);
          const dataDirectory = dataDirMatch?.[1] ?? dataDirMatch?.[2];
          if (!dataDirectory || dataDirectory === this.target.dataDirectoryName) {
            matchedTarget = this.target;
          }
        }
        if (!matchedTarget && proc.cmdLine) {
          const cmdMatched = matchingTargetForLanguageServerCommand(proc.cmdLine, this.target);
          if (cmdMatched) {
            const matchedLayout = resolveBundleLayout(cmdMatched.appPath);
            if (!proc.exePath || pathsEqual(proc.exePath, matchedLayout.languageServerPath, 'win32')) {
              matchedTarget = cmdMatched;
            }
          }
        }
        if (!matchedTarget) continue;
        if (useRealBundleCheck && !verifiedApps.has(matchedTarget.appPath)) {
          try {
            await inspectBundle(matchedTarget.appPath);
            verifiedApps.add(matchedTarget.appPath);
          } catch {
            continue;
          }
        }
        const csrfToken = proc.csrfToken?.trim() || extractCsrfTokenFromCommand(proc.cmdLine || '');
        if (!csrfToken) continue;
        const ports = Array.from(new Set((proc.ports ?? []).filter((p) => Number.isInteger(p) && p >= 1 && p <= 65535)));
        if (ports.length === 0) continue;
        const resolved = await this.probeEndpointPort(proc.pid, csrfToken, ports);
        if (resolved) {
          this.cachedEndpoint = resolved;
          return resolved;
        }
      }
      this.cachedEndpoint = null;
      return null;
    }

    try {
      const { stdout: psOut } = await this.execFileImpl('/bin/ps', ['-ax', '-ww', '-o', 'pid=,args='], {
        timeout: 3000,
        maxBuffer: 16 * 1024 * 1024,
      });
      const candidates = collectLanguageServerCandidates(psOut, this.target);
      for (const candidate of candidates) {
        let csrfToken = extractCsrfTokenFromCommand(candidate.cmd);
        if (!csrfToken) {
          try {
            const { stdout: envOut } = await this.execFileImpl(
              '/bin/ps',
              ['-E', '-p', String(candidate.pid), '-ww', '-o', 'args='],
              { timeout: 3000, maxBuffer: 16 * 1024 * 1024 }
            );
            csrfToken = extractCsrfTokenFromPsEnv(envOut, candidate.cmd);
          } catch {
            csrfToken = null;
          }
        }
        if (!csrfToken) continue;
        const ports = (await resolveVerifiedLanguageServerPorts(candidate.pid, candidate.appPath)) ?? [];
        if (ports.length === 0) continue;
        const resolved = await this.probeEndpointPort(candidate.pid, csrfToken, ports);
        if (resolved) {
          this.cachedEndpoint = resolved;
          return resolved;
        }
      }
    } catch {
      // 忽略探查异常
    }
    this.cachedEndpoint = null;
    return null;
  }

  private async callRpc(path: string, payload: object): Promise<any> {
    const endpoint = await this.resolveConversationEndpoint();
    if (!endpoint) {
      throw new Error('Antigravity language server is not reachable');
    }
    const body = JSON.stringify(payload);
    try {
      return await this.rpcFetchImpl(
        endpoint.protocol,
        endpoint.port,
        path,
        endpoint.csrfToken,
        body,
        4000,
        this.buildHeaders(endpoint.csrfToken)
      );
    } catch (err) {
      this.cachedEndpoint = null;
      const retried = await this.resolveConversationEndpoint();
      if (!retried) throw err;
      return this.rpcFetchImpl(
        retried.protocol,
        retried.port,
        path,
        retried.csrfToken,
        body,
        4000,
        this.buildHeaders(retried.csrfToken)
      );
    }
  }

  private async fetchLiveTrajectoryMeta(): Promise<Map<string, LiveTrajectoryMeta>> {
    const metaMap = new Map<string, LiveTrajectoryMeta>();
    try {
      const res = await this.callRpc(lsRpcPath(LS_RPC_METHODS.GET_ALL_CASCADE_TRAJECTORIES), {});
      const summaries = res && res.trajectorySummaries;
      if (summaries && typeof summaries === 'object') {
        for (const [id, info] of Object.entries<any>(summaries)) {
          const st = String((info && info.status) || '');
          const ann = info && info.annotations && typeof info.annotations === 'object' ? info.annotations : null;
          const annotationsTitle = ann && typeof ann.title === 'string' ? ann.title.trim() : '';
          const rawSummary =
            info && typeof info.summary === 'string' && info.summary.trim()
              ? info.summary.trim()
              : info && typeof info.title === 'string' && info.title.trim()
                ? info.title.trim()
                : '';
          const lastModifiedTime =
            info && typeof info.lastModifiedTime === 'string' ? info.lastModifiedTime : '';
          metaMap.set(id, {
            isRunning: st.includes('RUNNING'),
            summary: rawSummary,
            lastModifiedTime,
            annotationsTitle,
            pinned: ann && typeof ann.pinned === 'boolean' ? ann.pinned : undefined,
            archived: ann && typeof ann.archived === 'boolean' ? ann.archived : undefined,
          });
        }
      }
    } catch {
      // 运行态增强失败时回退使用数据库记录状态
    }
    return metaMap;
  }

  private applyOverrides(
    conv: WorkspaceConversation,
    liveMetaMap: ReadonlyMap<string, LiveTrajectoryMeta>
  ): WorkspaceConversation {
    const ov = this.annotationOverrides.get(conv.id);
    const live = liveMetaMap.get(conv.id);
    const isRunning = live ? live.isRunning : conv.isRunning;
    const isPlaceholderTitle = !conv.title || conv.title === conv.id;
    const resolvedTitle =
      ov && ov.title !== undefined
        ? ov.title
        : live && live.annotationsTitle
          ? live.annotationsTitle
          : isPlaceholderTitle && live && live.summary
            ? live.summary
            : conv.title;
    const resolvedSummary = !conv.summary && live && live.summary ? live.summary : conv.summary;
    const liveUpdateMs = live && live.lastModifiedTime ? parseTimestampMs(live.lastModifiedTime) : 0;
    const useLiveUpdate = liveUpdateMs > conv.updateTimeMs;
    const resolvedPinned =
      ov && ov.pinned !== undefined
        ? ov.pinned
        : live && live.pinned !== undefined
          ? live.pinned
          : conv.pinned;
    const resolvedArchived =
      ov && ov.archived !== undefined
        ? ov.archived
        : live && live.archived !== undefined
          ? live.archived
          : conv.archived;
    return {
      ...conv,
      title: resolvedTitle,
      summary: resolvedSummary,
      isRunning,
      pinned: resolvedPinned,
      archived: resolvedArchived,
      runState: isRunning ? 'RUN_STATE_RUNNING' : live ? 'RUN_STATE_IDLE' : conv.runState,
      ...(useLiveUpdate && live ? { updateTime: live.lastModifiedTime, updateTimeMs: liveUpdateMs } : {}),
    };
  }

  private getArchivedConversationIds(db: DatabaseSync): Set<string> {
    const now = Date.now();
    if (this.archivedCache && this.archivedCache.expiresAtMs > now) {
      return this.archivedCache.ids;
    }
    const ids = new Set<string>();
    try {
      const rows = db.prepare('SELECT DISTINCT conversation_id FROM conversations_fts WHERE archived != 0').all() as Array<{ conversation_id?: unknown }>;
      for (const r of rows) {
        if (typeof r?.conversation_id === 'string' && r.conversation_id) {
          ids.add(r.conversation_id);
        }
      }
    } catch {}
    this.archivedCache = { ids, expiresAtMs: now + 5000 };
    return ids;
  }

  private getTombstoneConversationIds(): Set<string> {
    const agyhubPath = join(this.getAgentDataDir(), 'agyhub_summaries_proto.pb');
    if (!existsSync(agyhubPath)) {
      this.tombstoneCache = null;
      return new Set<string>();
    }
    const now = Date.now();
    try {
      const st = statSync(agyhubPath);
      if (
        this.tombstoneCache &&
        this.tombstoneCache.path === agyhubPath &&
        this.tombstoneCache.mtimeMs === st.mtimeMs &&
        this.tombstoneCache.size === st.size &&
        this.tombstoneCache.expiresAtMs > now
      ) {
        return this.tombstoneCache.ids;
      }
      const raw = readFileSync(agyhubPath);
      const ids = parseAgyhubTombstoneIds(raw);
      this.tombstoneCache = {
        ids,
        path: agyhubPath,
        mtimeMs: st.mtimeMs,
        size: st.size,
        expiresAtMs: now + 5000,
      };
      return ids;
    } catch {
      return this.tombstoneCache && this.tombstoneCache.path === agyhubPath
        ? this.tombstoneCache.ids
        : new Set<string>();
    }
  }

  private isGhostConversation(
    id: string,
    isRunning: boolean,
    tombstoneIds: ReadonlySet<string>,
    liveMetaMap: ReadonlyMap<string, LiveTrajectoryMeta>,
    convDir: string,
    checkConvFiles: boolean
  ): boolean {
    if (!id) return true;
    if (isRunning || liveMetaMap.has(id)) return false;
    if (tombstoneIds.has(id)) return true;
    if (
      checkConvFiles &&
      !existsSync(join(convDir, `${id}.db`)) &&
      !existsSync(join(convDir, `${id}.pb`))
    ) {
      return true;
    }
    return false;
  }

  private async listConversationsFromSqlite(options: {
    projectId: string;
    projectIds: string[];
    pageSize: number;
    offset: number;
    includeArchived: boolean;
    onlyArchived?: boolean;
  }): Promise<{ conversations: WorkspaceConversation[]; hasMore: boolean; nextOffset: number } | null> {
    if (!existsSync(this.summariesDbPath)) return null;
    let db: DatabaseSync | undefined;
    try {
      const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
      db = new SqliteDatabaseSync(this.summariesDbPath, { readOnly: true, timeout: 1000 });
      const onlyArchived = options.onlyArchived === true;
      const includeArchived = onlyArchived || options.includeArchived === true;
      const archivedIds = this.getArchivedConversationIds(db);
      const tombstoneIds = this.getTombstoneConversationIds();
      const liveMetaMap = await this.fetchLiveTrajectoryMeta();
      const convDir = join(this.getAgentDataDir(), 'conversations');
      const checkConvFiles = existsSync(convDir);
      const effectiveArchivedIds = new Set<string>(archivedIds);
      for (const [id, live] of liveMetaMap) {
        if (live.archived === true) effectiveArchivedIds.add(id);
        else if (live.archived === false) effectiveArchivedIds.delete(id);
      }
      for (const [id, ov] of this.annotationOverrides) {
        if (ov.archived === true) effectiveArchivedIds.add(id);
        else if (ov.archived === false) effectiveArchivedIds.delete(id);
      }

      if (onlyArchived && effectiveArchivedIds.size === 0) {
        let hasPendingArchivedRecent = false;
        const recentCheckIds = options.projectIds.length > 0 ? options.projectIds : [options.projectId];
        for (const pid of recentCheckIds) {
          const recent = this.recentCreatedByProject.get(pid);
          if (!recent) continue;
          for (const item of recent) {
            if (this.applyOverrides(item, liveMetaMap).archived) {
              hasPendingArchivedRecent = true;
              break;
            }
          }
          if (hasPendingArchivedRecent) break;
        }
        if (!hasPendingArchivedRecent) {
          return { conversations: [], hasMore: false, nextOffset: options.offset };
        }
      }

      const isUnassigned = options.projectId === UNASSIGNED_PROJECT_ID;
      const targetIds = options.projectIds.length > 0 ? options.projectIds.slice(0, 200) : [options.projectId];
      const whereClause = isUnassigned
        ? `parent_conversation_id = '' AND (project_id = ? OR project_id = '' OR project_id = 'default-cli-project')`
        : targetIds.length === 1
          ? `parent_conversation_id = '' AND project_id = ?`
          : `parent_conversation_id = '' AND project_id IN (${targetIds.map(() => '?').join(', ')})`;

      const includeOnlyIdsRaw = onlyArchived
        ? [...effectiveArchivedIds].filter((id) => !tombstoneIds.has(id) || liveMetaMap.has(id))
        : [];
      const includeOnlyIds = includeOnlyIdsRaw.length > 0 && includeOnlyIdsRaw.length <= 400
        ? includeOnlyIdsRaw
        : [];
      const excludeIdSet = new Set<string>();
      if (!includeArchived) {
        for (const id of effectiveArchivedIds) excludeIdSet.add(id);
      }
      for (const tid of tombstoneIds) {
        if (!liveMetaMap.has(tid)) excludeIdSet.add(tid);
      }
      const excludeMergedIds = !onlyArchived && excludeIdSet.size > 0 && excludeIdSet.size <= 400
        ? [...excludeIdSet]
        : [];
      const archivedFilterClause = includeOnlyIds.length > 0
        ? ` AND conversation_id IN (${includeOnlyIds.map(() => '?').join(', ')})`
        : excludeMergedIds.length > 0
          ? ` AND conversation_id NOT IN (${excludeMergedIds.map(() => '?').join(', ')})`
          : '';
      const filterIds = includeOnlyIds.length > 0 ? includeOnlyIds : excludeMergedIds;

      const pinnedSet = new Set<string>();
      const runningSet = new Set<string>();
      for (const [id, live] of liveMetaMap) {
        if (live.pinned === true) pinnedSet.add(id);
        if (live.isRunning) runningSet.add(id);
      }
      for (const [id, ov] of this.annotationOverrides) {
        if (ov.pinned === true) pinnedSet.add(id);
        else if (ov.pinned === false) pinnedSet.delete(id);
      }
      const pinnedOrderIds = pinnedSet.size > 0 && pinnedSet.size <= 200 ? [...pinnedSet] : [];
      const runningOrderIds = runningSet.size > 0 && runningSet.size <= 200 ? [...runningSet] : [];

      const pinnedOrderClause = pinnedOrderIds.length > 0
        ? `CASE WHEN conversation_id IN (${pinnedOrderIds.map(() => '?').join(', ')}) THEN 0 ELSE 1 END ASC,\n          `
        : '';
      const runningOrderClause = runningOrderIds.length > 0
        ? `CASE WHEN status = 'CASCADE_RUN_STATUS_RUNNING' OR not_fully_idle = 1 OR conversation_id IN (${runningOrderIds.map(() => '?').join(', ')}) THEN 0 ELSE 1 END ASC,`
        : `CASE WHEN status = 'CASCADE_RUN_STATUS_RUNNING' OR not_fully_idle = 1 THEN 0 ELSE 1 END ASC,`;

      const sql = `
        SELECT
          conversation_id,
          title,
          preview,
          project_id,
          status,
          not_fully_idle,
          last_modified_time
        FROM conversation_summaries
        WHERE ${whereClause}${archivedFilterClause}
        ORDER BY
          ${pinnedOrderClause}${runningOrderClause}
          last_modified_time DESC
        LIMIT ? OFFSET ?
      `;
      const persistedIds = new Set<string>();
      const conversations: WorkspaceConversation[] = [];
      let scanOffset = options.offset;
      let hasMore = false;
      const baseParams: Array<string | number> = isUnassigned
        ? [options.projectId, ...filterIds, ...pinnedOrderIds, ...runningOrderIds]
        : [...targetIds, ...filterIds, ...pinnedOrderIds, ...runningOrderIds];
      const stmt = db.prepare(sql);

      for (let round = 0; round < 10; round++) {
        const needed = options.pageSize - conversations.length;
        if (needed <= 0) break;
        const batchLimit = Math.max(needed + 1, options.pageSize);
        const rows = stmt.all(...baseParams, batchLimit + 1, scanOffset) as Array<Record<string, any>>;
        if (rows.length === 0) {
          hasMore = false;
          break;
        }
        const batchHasExtra = rows.length > batchLimit;
        const iterableRows = batchHasExtra ? rows.slice(0, batchLimit) : rows;
        let stoppedEarly = false;

        for (let i = 0; i < iterableRows.length; i++) {
          const row = iterableRows[i]!;
          scanOffset++;
          const id = String(row.conversation_id || '').trim();
          if (!id) continue;
          persistedIds.add(id);
          const rawStatus = String(row.status || '');
          const isRunning = rawStatus.includes('RUNNING') || Number(row.not_fully_idle) === 1;
          const summary = String(row.preview || '').trim();
          const title = String(row.title || '').trim() || summary || id;
          const updateTime = String(row.last_modified_time || '');
          const base: WorkspaceConversation = {
            id,
            projectId: String(row.project_id || '').trim() || UNASSIGNED_PROJECT_ID,
            title,
            summary,
            runState: isRunning ? 'RUN_STATE_RUNNING' : 'RUN_STATE_IDLE',
            isRunning,
            pinned: false,
            starred: false,
            archived: effectiveArchivedIds.has(id),
            createTime: updateTime,
            updateTime,
            updateTimeMs: parseTimestampMs(updateTime),
          };
          const merged = this.applyOverrides(base, liveMetaMap);
          if (onlyArchived && !merged.archived) continue;
          if (!includeArchived && merged.archived) continue;
          if (this.isGhostConversation(merged.id, merged.isRunning, tombstoneIds, liveMetaMap, convDir, checkConvFiles)) {
            continue;
          }
          conversations.push(merged);
          if (conversations.length >= options.pageSize) {
            hasMore = i < iterableRows.length - 1 || batchHasExtra;
            stoppedEarly = true;
            break;
          }
        }

        if (stoppedEarly || !batchHasExtra) {
          if (!stoppedEarly) hasMore = false;
          break;
        }
      }

      // 首页合入刚创建尚未落盘进 SQLite 的会话；已落盘到 SQLite 的会话（含被归档过滤者）及时从内存队列清理，避免回退为建会话时的 ID 占位快照
      if (options.offset === 0) {
        const idsToCheck = targetIds.length > 0 ? targetIds : [options.projectId];
        const unconfirmedIds = new Set<string>();
        for (const pid of idsToCheck) {
          const recent = this.recentCreatedByProject.get(pid);
          if (!recent || recent.length === 0) continue;
          for (const item of recent) {
            if (!persistedIds.has(item.id)) {
              unconfirmedIds.add(item.id);
            }
          }
        }
        if (unconfirmedIds.size > 0) {
          const probeIds = [...unconfirmedIds].slice(0, 200);
          try {
            const foundRows = db
              .prepare(`SELECT conversation_id FROM conversation_summaries WHERE conversation_id IN (${probeIds.map(() => '?').join(', ')})`)
              .all(...probeIds) as Array<{ conversation_id?: unknown }>;
            for (const fr of foundRows) {
              if (typeof fr.conversation_id === 'string' && fr.conversation_id) {
                persistedIds.add(fr.conversation_id);
              }
            }
          } catch {}
        }

        const existingIds = new Set(conversations.map((c) => c.id));
        for (const pid of idsToCheck) {
          const recent = this.recentCreatedByProject.get(pid);
          if (!recent || recent.length === 0) continue;
          const remaining: WorkspaceConversation[] = [];
          for (const item of recent) {
            if (persistedIds.has(item.id)) {
              continue;
            }
            remaining.push(item);
            if (existingIds.has(item.id)) continue;
            const mergedRecent = this.applyOverrides(item, liveMetaMap);
            if (onlyArchived && !mergedRecent.archived) continue;
            if (!includeArchived && mergedRecent.archived) continue;
            existingIds.add(item.id);
            conversations.unshift(mergedRecent);
          }
          if (remaining.length > 0) {
            this.recentCreatedByProject.set(pid, remaining);
          } else {
            this.recentCreatedByProject.delete(pid);
          }
        }
      }

      return {
        conversations: sortWorkspaceConversations(conversations),
        hasMore,
        nextOffset: scanOffset,
      };
    } catch {
      return null;
    } finally {
      try {
        db?.close();
      } catch {}
    }
  }

  public async listConversationsPage(options: {
    projectId: string;
    projectIds?: string[];
    pageSize?: number;
    pageToken?: string;
    includeArchived?: boolean;
    onlyArchived?: boolean;
  }): Promise<WorkspaceConversationPage> {
    const projectId = typeof options.projectId === 'string' && options.projectId.trim()
      ? options.projectId.trim()
      : UNASSIGNED_PROJECT_ID;
    const rawPageSize = Number(options.pageSize ?? DEFAULT_CONVERSATION_PAGE_SIZE);
    const pageSize = Number.isFinite(rawPageSize)
      ? Math.max(1, Math.min(MAX_CONVERSATION_PAGE_SIZE, Math.round(rawPageSize)))
      : DEFAULT_CONVERSATION_PAGE_SIZE;
    const pageToken = typeof options.pageToken === 'string' ? options.pageToken.trim() : '';
    const onlyArchived = options.onlyArchived === true;
    const includeArchived = onlyArchived || options.includeArchived === true;

    // 1. 若本地存在 conversation_summaries.db（未被外部 RPC mock 接管，或调用方显式指定了 summariesDbPath），优先走毫秒级 SQLite 参数化分页
    if ((this.rpcFetchImpl === localRpcFetch || this.hasExplicitSummariesDbPath) && existsSync(this.summariesDbPath)) {
      let offset = 0;
      if (pageToken.startsWith(SQLITE_OFFSET_TOKEN_PREFIX)) {
        const parsedOffset = Number.parseInt(pageToken.slice(SQLITE_OFFSET_TOKEN_PREFIX.length), 10);
        if (Number.isSafeInteger(parsedOffset) && parsedOffset >= 0) offset = parsedOffset;
      }
      const projectIds = await this.resolveAliasProjectIds(projectId, options.projectIds);
      const sqliteRes = await this.listConversationsFromSqlite({
        projectId,
        projectIds,
        pageSize,
        offset,
        includeArchived,
        onlyArchived,
      });
      if (sqliteRes) {
        const nextPageToken = sqliteRes.hasMore ? `${SQLITE_OFFSET_TOKEN_PREFIX}${sqliteRes.nextOffset}` : '';
        const autoSelectedConversationId = offset === 0 ? pickAutoSelectedConversation(sqliteRes.conversations) : null;
        return {
          projectId,
          conversations: sqliteRes.conversations,
          nextPageToken,
          autoSelectedConversationId,
        };
      }
    }

    // 2. 回退至官方 ConversationService/ListConversations RPC 分页
    const emptyLiveMeta = new Map<string, LiveTrajectoryMeta>();
    const normalized: WorkspaceConversation[] = [];
    let currentToken = pageToken && !pageToken.startsWith(SQLITE_OFFSET_TOKEN_PREFIX) ? pageToken : '';
    let nextPageToken = '';
    const maxRpcPages = onlyArchived ? 5 : 1;

    for (let attempt = 0; attempt < maxRpcPages; attempt++) {
      const reqBody: Record<string, unknown> = {
        projectId,
        pageSize,
        includeArchived,
      };
      if (currentToken) {
        reqBody.pageToken = currentToken;
      }

      const res = await this.callRpc(conversationRpcPath(CONVERSATION_RPC_METHODS.LIST_CONVERSATIONS), reqBody);
      const rawList = Array.isArray(res?.conversations) ? res.conversations : [];
      for (const item of rawList) {
        const conv = normalizeConversationRecord(item);
        if (!conv) continue;
        const merged = this.applyOverrides(conv, emptyLiveMeta);
        if (onlyArchived && !merged.archived) continue;
        if (!includeArchived && merged.archived) continue;
        normalized.push(merged);
      }
      nextPageToken = typeof res?.nextPageToken === 'string' ? res.nextPageToken : '';
      if (!onlyArchived || normalized.length >= pageSize || !nextPageToken) {
        break;
      }
      currentToken = nextPageToken;
    }

    const sorted = sortWorkspaceConversations(normalized);
    if (!pageToken && sorted.length > 0) {
      let maxTs = 0;
      for (const conv of sorted) {
        if (conv.updateTimeMs > maxTs) maxTs = conv.updateTimeMs;
      }
      if (maxTs > 0) {
        const idsToRecord = Array.isArray(options.projectIds) && options.projectIds.length > 0
          ? [projectId, ...options.projectIds]
          : [projectId];
        this.recordProjectActivity(idsToRecord, maxTs);
      }
    }
    const autoSelectedConversationId = !pageToken ? pickAutoSelectedConversation(sorted) : null;

    return {
      projectId,
      conversations: sorted,
      nextPageToken,
      autoSelectedConversationId,
    };
  }

  public async createConversation(options: {
    projectId: string;
    title?: string;
    model?: string;
  }): Promise<WorkspaceConversation> {
    const projectId = typeof options.projectId === 'string' && options.projectId.trim()
      ? options.projectId.trim()
      : UNASSIGNED_PROJECT_ID;
    const reqBody: Record<string, unknown> = {
      projectId,
    };
    if (typeof options.title === 'string' && options.title.trim()) {
      reqBody.title = options.title.trim();
    }
    if (typeof options.model === 'string' && options.model.trim()) {
      reqBody.model = options.model.trim();
    }
    const res = await this.callRpc(conversationRpcPath(CONVERSATION_RPC_METHODS.CREATE_CONVERSATION), reqBody);
    const created = normalizeConversationRecord(res?.conversation ?? res);
    if (!created) {
      throw new Error('Failed to create conversation');
    }
    const list = this.recentCreatedByProject.get(projectId) ?? [];
    list.unshift(created);
    this.recentCreatedByProject.set(projectId, list.slice(0, 10));
    const activityMs = created.updateTimeMs > 0 ? created.updateTimeMs : Date.now();
    this.recordProjectActivity([projectId, created.projectId], activityMs);
    return created;
  }

  public async updateConversation(options: {
    conversationId: string;
    annotations: {
      title?: string;
      pinned?: boolean;
      archived?: boolean;
      starred?: boolean;
    };
  }): Promise<WorkspaceConversation> {
    const conversationId = typeof options.conversationId === 'string' ? options.conversationId.trim() : '';
    if (!conversationId) {
      throw new Error('conversationId is required');
    }
    const cleanAnnotations: {
      title?: string;
      pinned?: boolean;
      archived?: boolean;
      starred?: boolean;
    } = { ...options.annotations };
    if (cleanAnnotations.title !== undefined) {
      const trimmedTitle = typeof cleanAnnotations.title === 'string' ? cleanAnnotations.title.trim() : '';
      if (!trimmedTitle) {
        throw new Error('会话名称不能为空');
      }
      cleanAnnotations.title = trimmedTitle;
    }
    const res = await this.callRpc(conversationRpcPath(CONVERSATION_RPC_METHODS.UPDATE_CONVERSATION), {
      conversationId,
      annotations: cleanAnnotations,
    });
    const updated = normalizeConversationRecord(res && res.conversation ? res.conversation : res);
    if (!updated) {
      throw new Error('Failed to update conversation');
    }
    this.archivedCache = null;
    const prevOv = this.annotationOverrides.get(conversationId) || {};
    this.annotationOverrides.set(conversationId, {
      ...prevOv,
      ...(typeof cleanAnnotations.title === 'string' ? { title: cleanAnnotations.title } : {}),
      ...(typeof cleanAnnotations.pinned === 'boolean' ? { pinned: cleanAnnotations.pinned } : {}),
      ...(typeof cleanAnnotations.archived === 'boolean' ? { archived: cleanAnnotations.archived } : {}),
    });
    if (typeof cleanAnnotations.title === 'string' && existsSync(this.summariesDbPath)) {
      try {
        const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
        const dbWrite = new SqliteDatabaseSync(this.summariesDbPath, { timeout: 2000 });
        try {
          dbWrite
            .prepare('UPDATE conversation_summaries SET title = ? WHERE conversation_id = ?')
            .run(cleanAnnotations.title, conversationId);
        } finally {
          try {
            dbWrite.close();
          } catch {}
        }
      } catch {
        // 同步索引标题失败不影响已成功的 RPC 更新
      }
    }
    for (const [pid, list] of this.recentCreatedByProject) {
      const idx = list.findIndex((c) => c.id === conversationId);
      if (idx !== -1) {
        const nextList = [...list];
        const prevItem = nextList[idx]!;
        nextList[idx] = {
          ...prevItem,
          ...(updated.title && updated.title !== updated.id ? { title: updated.title } : {}),
          ...(typeof cleanAnnotations.title === 'string' ? { title: cleanAnnotations.title } : {}),
          pinned: updated.pinned,
          archived: updated.archived,
        };
        this.recentCreatedByProject.set(pid, nextList);
      }
    }
    return updated;
  }

  public async updateConversationsBatch(options: {
    conversationIds: string[];
    annotations: {
      pinned?: boolean;
      archived?: boolean;
    };
  }): Promise<{
    updatedIds: string[];
    conversations: WorkspaceConversation[];
    failed: Array<{ conversationId: string; error: string }>;
  }> {
    const rawIds = Array.isArray(options.conversationIds) ? options.conversationIds : [];
    const uniqueIds: string[] = [];
    const seen = new Set<string>();
    for (const raw of rawIds) {
      const id = typeof raw === 'string' ? raw.trim() : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      uniqueIds.push(id);
    }
    if (uniqueIds.length === 0) {
      throw new Error('请选择要操作的会话');
    }
    const cleanAnnotations: { pinned?: boolean; archived?: boolean } = {};
    if (options.annotations && typeof options.annotations.pinned === 'boolean') {
      cleanAnnotations.pinned = options.annotations.pinned;
    }
    if (options.annotations && typeof options.annotations.archived === 'boolean') {
      cleanAnnotations.archived = options.annotations.archived;
    }
    if (cleanAnnotations.pinned === undefined && cleanAnnotations.archived === undefined) {
      throw new Error('缺少需要更新的会话属性');
    }

    const updatedIds: string[] = [];
    const conversations: WorkspaceConversation[] = [];
    const failed: Array<{ conversationId: string; error: string }> = [];
    const concurrency = 4;
    for (let i = 0; i < uniqueIds.length; i += concurrency) {
      const batch = uniqueIds.slice(i, i + concurrency);
      const settled = await Promise.allSettled(
        batch.map((conversationId) =>
          this.updateConversation({ conversationId, annotations: cleanAnnotations })
        )
      );
      for (let j = 0; j < settled.length; j++) {
        const res = settled[j]!;
        const cid = batch[j]!;
        if (res.status === 'fulfilled') {
          updatedIds.push(cid);
          conversations.push(res.value);
        } else {
          failed.push({
            conversationId: cid,
            error: res.reason instanceof Error ? res.reason.message : String(res.reason),
          });
        }
      }
    }

    if (updatedIds.length === 0 && failed.length > 0) {
      throw new Error(failed[0]!.error);
    }
    return { updatedIds, conversations, failed };
  }

  private resolveConversationProjectIdFromRecent(conversationId: string): string {
    for (const [pid, list] of this.recentCreatedByProject) {
      if (list.some((item) => item.id === conversationId)) {
        if (pid && pid !== UNASSIGNED_PROJECT_ID) return pid;
      }
    }
    return '';
  }

  private async resolveConversationProjectIdFromSqlite(conversationId: string): Promise<string> {
    if (!existsSync(this.summariesDbPath)) return '';
    let db: DatabaseSync | undefined;
    try {
      const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
      db = new SqliteDatabaseSync(this.summariesDbPath, { readOnly: true, timeout: 1000 });
      let currentId = conversationId;
      for (let depth = 0; depth < 3 && currentId; depth++) {
        const row = db
          .prepare('SELECT project_id, parent_conversation_id FROM conversation_summaries WHERE conversation_id = ? LIMIT 1')
          .get(currentId) as { project_id?: unknown; parent_conversation_id?: unknown } | undefined;
        if (!row) break;
        const pid = typeof row.project_id === 'string' ? row.project_id.trim() : '';
        if (pid && pid !== UNASSIGNED_PROJECT_ID && pid !== 'default-cli-project') {
          return pid;
        }
        const parentId = typeof row.parent_conversation_id === 'string' ? row.parent_conversation_id.trim() : '';
        if (!parentId || parentId === currentId) break;
        currentId = parentId;
      }
      return '';
    } catch {
      return '';
    } finally {
      try {
        db?.close();
      } catch {}
    }
  }

  /**
   * 根据当前会话 ID 和/或项目 ID 解析关联的本地项目主目录路径。
   */
  public async resolveProjectFolderForSession(options: {
    projectId?: string;
    conversationId?: string;
  }): Promise<{ projectId: string; folderPath: string; folderPaths: string[] } | null> {
    const rawConvId = typeof options.conversationId === 'string' ? options.conversationId.trim() : '';
    const rawProjectId = typeof options.projectId === 'string' ? options.projectId.trim() : '';

    const candidateProjectIds: string[] = [];
    if (rawConvId) {
      const fromRecent = this.resolveConversationProjectIdFromRecent(rawConvId);
      if (fromRecent) candidateProjectIds.push(fromRecent);
      const fromSqlite = await this.resolveConversationProjectIdFromSqlite(rawConvId);
      if (fromSqlite && !candidateProjectIds.includes(fromSqlite)) {
        candidateProjectIds.push(fromSqlite);
      }
    }
    if (
      rawProjectId &&
      rawProjectId !== UNASSIGNED_PROJECT_ID &&
      rawProjectId !== 'default-cli-project' &&
      !candidateProjectIds.includes(rawProjectId)
    ) {
      candidateProjectIds.push(rawProjectId);
    }

    if (candidateProjectIds.length === 0) {
      return null;
    }

    const projects = await this.listProjects();
    for (const pid of candidateProjectIds) {
      const matched = projects.find(
        (proj) =>
          !proj.isVirtualUnassigned &&
          (proj.id === pid || (Array.isArray(proj.projectIds) && proj.projectIds.includes(pid)))
      );
      if (matched && matched.primaryFolder) {
        return {
          projectId: matched.id,
          folderPath: matched.primaryFolder,
          folderPaths: matched.folderPaths,
        };
      }
    }

    return null;
  }

  private getProjectsDir(): string {
    return join(this.geminiDir, 'config', 'projects');
  }

  private normalizeUserFolderPath(rawPath: string): string {
    let trimmed = typeof rawPath === 'string' ? rawPath.trim() : '';
    if (
      trimmed.length >= 2 &&
      ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'")))
    ) {
      trimmed = trimmed.slice(1, -1).trim();
    }
    return trimmed ? resolve(trimmed) : '';
  }

  private async assertExistingDirectory(folderPath: string): Promise<string> {
    const resolvedPath = this.normalizeUserFolderPath(folderPath);
    if (!resolvedPath) {
      throw new Error('请选择或输入有效的本地项目目录');
    }
    let st;
    try {
      st = await stat(resolvedPath);
    } catch {
      throw new Error(`目标目录不存在: ${resolvedPath}`);
    }
    if (!st.isDirectory()) {
      throw new Error(`目标路径不是文件夹: ${resolvedPath}`);
    }
    return resolvedPath;
  }

  private async findProjectFilesByIds(targetIds: ReadonlySet<string>): Promise<Array<{ id: string; filePath: string; doc: any }>> {
    const projectsDir = this.getProjectsDir();
    let entries: Dirent[] = [];
    try {
      entries = await readdir(projectsDir, { withFileTypes: true });
    } catch {
      return [];
    }
    const results: Array<{ id: string; filePath: string; doc: any }> = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const filePath = join(projectsDir, entry.name);
      try {
        const st = await lstat(filePath);
        if (st.isSymbolicLink() || !st.isFile() || st.size > MAX_PROJECT_FILE_BYTES) continue;
        const parsed = JSON.parse(await readFile(filePath, 'utf8'));
        if (parsed && parsed.sidecar && typeof parsed.sidecar === 'object') continue;
        const docId =
          typeof (parsed && parsed.id) === 'string' && parsed.id.trim()
            ? parsed.id.trim()
            : entry.name.replace(/\.json$/i, '');
        if (targetIds.has(docId)) {
          results.push({ id: docId, filePath, doc: parsed });
        }
      } catch {
        // 跳过损坏文件
      }
    }
    return results;
  }

  private async getSummaryTableColumns(db: DatabaseSync): Promise<Set<string>> {
    const cols = new Set<string>();
    const rows = db.prepare('PRAGMA table_info(conversation_summaries)').all() as Array<{ name?: unknown }>;
    for (const row of rows) {
      if (typeof row.name === 'string' && row.name) {
        cols.add(row.name);
      }
    }
    return cols;
  }

  private updateSqliteConversationsProject(
    db: DatabaseSync,
    cols: ReadonlySet<string>,
    whereSql: string,
    whereParams: ReadonlyArray<string>,
    targetProjectId: string,
    targetFolderUri: string
  ): string[] {
    const hasWorkspaceUris = cols.has('workspace_uris');
    const hasRawSummary = cols.has('raw_summary');
    const selectCols = ['conversation_id'];
    if (hasRawSummary) selectCols.push('raw_summary');
    const targetRows = db
      .prepare(`SELECT ${selectCols.join(', ')} FROM conversation_summaries WHERE ${whereSql}`)
      .all(...whereParams) as Array<{ conversation_id?: unknown; raw_summary?: unknown }>;

    if (targetRows.length === 0) return [];

    const nextWorkspaceUrisJson = targetFolderUri ? JSON.stringify([targetFolderUri]) : '';
    const updateSimpleStmt = hasWorkspaceUris
      ? db.prepare('UPDATE conversation_summaries SET project_id = ?, workspace_uris = ? WHERE conversation_id = ?')
      : db.prepare('UPDATE conversation_summaries SET project_id = ? WHERE conversation_id = ?');
    const updateWithRawStmt = hasRawSummary
      ? hasWorkspaceUris
        ? db.prepare('UPDATE conversation_summaries SET project_id = ?, workspace_uris = ?, raw_summary = ? WHERE conversation_id = ?')
        : db.prepare('UPDATE conversation_summaries SET project_id = ?, raw_summary = ? WHERE conversation_id = ?')
      : null;

    const updatedIds: string[] = [];
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const row of targetRows) {
        const cid = typeof row.conversation_id === 'string' ? row.conversation_id : '';
        if (!cid) continue;
        const rewrittenRaw =
          hasRawSummary && row.raw_summary instanceof Uint8Array
            ? rewriteRawSummaryProject(row.raw_summary, targetProjectId, targetFolderUri)
            : null;
        if (updateWithRawStmt && rewrittenRaw) {
          if (hasWorkspaceUris) {
            updateWithRawStmt.run(targetProjectId, nextWorkspaceUrisJson, rewrittenRaw, cid);
          } else {
            updateWithRawStmt.run(targetProjectId, rewrittenRaw, cid);
          }
        } else if (hasWorkspaceUris) {
          updateSimpleStmt.run(targetProjectId, nextWorkspaceUrisJson, cid);
        } else {
          updateSimpleStmt.run(targetProjectId, cid);
        }
        updatedIds.push(cid);
      }
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw err;
    }
    return updatedIds;
  }

  /**
   * 同步更新单会话数据库 conversations/<cid>.db 的 trajectory_metadata_blob，
   * 防止 Antigravity 后台重算/对账或打开会话时从单会话库把旧项目写回汇总库。
   */
  private async updateConversationMetaBlobs(
    cids: ReadonlyArray<string>,
    targetProjectId: string,
    targetFolderUri: string
  ): Promise<void> {
    if (cids.length === 0) return;
    const convDir = join(this.getAgentDataDir(), 'conversations');
    if (!existsSync(convDir)) return;
    const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
    for (const cid of cids) {
      if (!cid || cid.includes('/') || cid.includes('\\') || cid.includes('..')) continue;
      const convDbPath = join(convDir, `${cid}.db`);
      if (!existsSync(convDbPath)) continue;
      let cdb: DatabaseSync | null = null;
      try {
        cdb = new SqliteDatabaseSync(convDbPath, { timeout: 3000 });
        const hasBlobTable = cdb
          .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'trajectory_metadata_blob' LIMIT 1")
          .get();
        if (!hasBlobTable) continue;
        const rows = cdb.prepare('SELECT id, data FROM trajectory_metadata_blob').all() as Array<{
          id?: unknown;
          data?: unknown;
        }>;
        const updates: Array<{ id: string; nextData: Uint8Array }> = [];
        for (const row of rows) {
          if (typeof row.id !== 'string' || !(row.data instanceof Uint8Array)) continue;
          const rewritten = rewriteTrajectoryMetadataProject(row.data, targetProjectId, targetFolderUri);
          if (rewritten && !Buffer.from(row.data).equals(Buffer.from(rewritten))) {
            updates.push({ id: row.id, nextData: rewritten });
          }
        }
        if (updates.length > 0) {
          const updateStmt = cdb.prepare('UPDATE trajectory_metadata_blob SET data = ? WHERE id = ?');
          cdb.exec('BEGIN IMMEDIATE');
          try {
            for (const item of updates) {
              updateStmt.run(item.nextData, item.id);
            }
            cdb.exec('COMMIT');
          } catch (err) {
            try {
              cdb.exec('ROLLBACK');
            } catch {}
            throw err;
          }
        }
      } catch {
        // 单个会话库缺失表、损坏或被临时占用时降级跳过，避免阻断整批迁移
      } finally {
        if (cdb) {
          try {
            cdb.close();
          } catch {}
        }
      }
    }
  }

  private async updateAgyhubSummariesProtoFile(
    targetIds: ReadonlySet<string>,
    targetProjectId: string,
    targetFolderUri: string
  ): Promise<void> {
    if (targetIds.size === 0) return;
    const agyhubPath = join(this.getAgentDataDir(), 'agyhub_summaries_proto.pb');
    if (!existsSync(agyhubPath)) return;
    try {
      const raw = await readFile(agyhubPath);
      const rewritten = rewriteAgyhubSummariesProto(raw, targetIds, targetProjectId, targetFolderUri);
      if (!rewritten) return;
      const tmpPath = `${agyhubPath}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(tmpPath, rewritten);
      await rename(tmpPath, agyhubPath);
    } catch {
      // agyhub_summaries_proto.pb 写入或占用失败时静默降级
    }
  }

  /**
   * 通过 JetboxWriteSummary 刷新运行中的 Antigravity language_server 内存缓存，
   * 避免切项目/查看会话时把内存中的旧 projectId 写回磁盘。
   */
  private async syncMovedConversationsToLanguageServer(
    targetIds: ReadonlySet<string>,
    targetProjectId: string,
    targetFolderUri: string
  ): Promise<void> {
    if (targetIds.size === 0) return;
    let res: any = null;
    try {
      res = await this.callRpc(lsRpcPath(LS_RPC_METHODS.GET_ALL_CASCADE_TRAJECTORIES), {});
    } catch {
      return;
    }
    const summaries =
      res && res.trajectorySummaries && typeof res.trajectorySummaries === 'object'
        ? (res.trajectorySummaries as Record<string, unknown>)
        : null;
    if (!summaries) return;

    for (const cid of targetIds) {
      if (!Object.prototype.hasOwnProperty.call(summaries, cid)) continue;
      const existing = summaries[cid];
      if (!existing || typeof existing !== 'object') continue;
      let nextSummary: Record<string, any>;
      try {
        nextSummary = JSON.parse(JSON.stringify(existing)) as Record<string, any>;
      } catch {
        continue;
      }
      const nextMeta: Record<string, any> =
        nextSummary.trajectoryMetadata && typeof nextSummary.trajectoryMetadata === 'object'
          ? { ...(nextSummary.trajectoryMetadata as Record<string, any>) }
          : {};
      nextMeta.projectId = targetProjectId;
      if (targetFolderUri) {
        nextSummary.workspaces = [
          { workspaceFolderAbsoluteUri: targetFolderUri, gitRootAbsoluteUri: targetFolderUri },
        ];
        nextMeta.workspaces = [
          { workspaceFolderAbsoluteUri: targetFolderUri, gitRootAbsoluteUri: targetFolderUri },
        ];
        nextMeta.workspaceUris = [targetFolderUri];
      } else {
        delete nextSummary.workspaces;
        delete nextMeta.workspaces;
        delete nextMeta.workspaceUris;
      }
      nextSummary.trajectoryMetadata = nextMeta;
      try {
        await this.callRpc(lsRpcPath(LS_RPC_METHODS.JETBOX_WRITE_SUMMARY), {
          cascadeId: cid,
          summary: nextSummary,
        });
      } catch {
        // 单条通知失败不影响本地已完成迁移
      }
    }
  }

  private async syncMovedConversationsPersistence(
    movedIds: ReadonlyArray<string>,
    targetProjectId: string,
    targetFolderUri: string
  ): Promise<void> {
    const idSet = new Set(movedIds.filter((id) => typeof id === 'string' && id.trim().length > 0));
    if (idSet.size === 0) return;
    const uniqueIds = Array.from(idSet);
    await this.updateConversationMetaBlobs(uniqueIds, targetProjectId, targetFolderUri);
    await this.updateAgyhubSummariesProtoFile(idSet, targetProjectId, targetFolderUri);
    await this.syncMovedConversationsToLanguageServer(idSet, targetProjectId, targetFolderUri);
  }

  /**
   * 新建项目：允许不同物理路径但目录名相同的项目存在，仅拦截完全相同路径的重复添加。
   */
  public async createProject(options: {
    folderPath: string;
    name?: string;
    sortOrder?: WorkspaceProjectSortOrder;
  }): Promise<{ project: WorkspaceProject; projects: WorkspaceProject[] }> {
    const resolvedPath = await this.assertExistingDirectory(options.folderPath);
    const targetPathKey = normalizeFolderPathKey(resolvedPath, this.useWindowsInspect);
    const existing = await this.listProjects(options.sortOrder || 'recent_desc');
    const samePathProj = existing.find(
      (p) => !p.isVirtualUnassigned && normalizeFolderPathKey(p.primaryFolder, this.useWindowsInspect) === targetPathKey
    );
    if (samePathProj) {
      throw new Error(`该目录对应的项目已存在（${samePathProj.name}）`);
    }

    const rawName = typeof options.name === 'string' ? options.name.trim() : '';
    const fallbackName = basename(resolvedPath.replace(/[\\/]+$/, '')) || resolvedPath;
    const projectName = rawName || fallbackName;
    const projectId = randomUUID();
    const folderUri = buildLocalFolderUri(resolvedPath);

    let createdViaRpc = false;
    try {
      await this.callRpc(lsRpcPath(LS_RPC_METHODS.CREATE_PROJECT), {
        projectId,
        project: {
          id: projectId,
          name: projectName,
          projectResources: {
            resources: [{ folderUri }],
          },
        },
      });
      createdViaRpc = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAlreadyExistsOrOffline =
        msg.includes('already_exists') ||
        msg.includes('not reachable') ||
        msg.includes('409');
      if (!isAlreadyExistsOrOffline) {
        throw err;
      }
    }

    const projectsDir = this.getProjectsDir();
    const targetFile = join(projectsDir, `${projectId}.json`);
    if (!createdViaRpc || !existsSync(targetFile)) {
      await mkdir(projectsDir, { recursive: true });
      const doc = buildProjectDoc(projectId, projectName, folderUri);
      await writeFile(targetFile, JSON.stringify(doc, null, 2), 'utf8');
    }

    this.aliasMapCache = null;
    const projects = await this.listProjects(options.sortOrder || 'recent_desc');
    const createdProj = projects.find(
      (p) => !p.isVirtualUnassigned && (p.id === projectId || p.projectIds.includes(projectId))
    );
    if (!createdProj) {
      throw new Error('项目创建后未能读取配置');
    }
    return { project: createdProj, projects };
  }

  /**
   * 重命名或重定位本地项目绑定目录。
   */
  public async updateProject(options: {
    projectId: string;
    projectIds?: string[];
    name?: string;
    folderPath?: string;
    sortOrder?: WorkspaceProjectSortOrder;
  }): Promise<{ project: WorkspaceProject; projects: WorkspaceProject[]; needsReloadHint: boolean }> {
    const rawId = typeof options.projectId === 'string' ? options.projectId.trim() : '';
    if (!rawId || rawId === UNASSIGNED_PROJECT_ID) {
      throw new Error('无效的项目 ID');
    }
    const projectsBefore = await this.listProjects(options.sortOrder || 'recent_desc');
    const currentProj = projectsBefore.find(
      (p) => !p.isVirtualUnassigned && (p.id === rawId || p.projectIds.includes(rawId))
    );
    if (!currentProj) {
      throw new Error('未找到目标项目');
    }

    const nextName =
      typeof options.name === 'string' && options.name.trim()
        ? options.name.trim()
        : currentProj.name;

    let nextFolderPath = currentProj.primaryFolder;
    let folderChanged = false;
    if (typeof options.folderPath === 'string' && options.folderPath.trim()) {
      const resolvedPath = await this.assertExistingDirectory(options.folderPath);
      const nextKey = normalizeFolderPathKey(resolvedPath, this.useWindowsInspect);
      const oldKey = normalizeFolderPathKey(currentProj.primaryFolder, this.useWindowsInspect);
      if (nextKey !== oldKey) {
        const conflict = projectsBefore.find(
          (p) =>
            !p.isVirtualUnassigned &&
            p.id !== currentProj.id &&
            normalizeFolderPathKey(p.primaryFolder, this.useWindowsInspect) === nextKey
        );
        if (conflict) {
          throw new Error(`目标目录已绑定项目“${conflict.name}”，请使用迁移对话功能`);
        }
        nextFolderPath = resolvedPath;
        folderChanged = true;
      }
    }

    const idsToUpdate = Array.from(
      new Set([
        ...currentProj.projectIds,
        ...(Array.isArray(options.projectIds) ? options.projectIds.filter((x) => typeof x === 'string' && x.trim()) : []),
      ])
    );
    const nextFolderUri = nextFolderPath ? buildLocalFolderUri(nextFolderPath) : '';

    // 主 ID 优先走官方 UpdateProject RPC 实时同步内存与磁盘
    const updateMasks: string[] = [];
    if (nextName !== currentProj.name) updateMasks.push('name');
    if (folderChanged && nextFolderUri) updateMasks.push('projectResources');

    let rpcSucceeded = false;
    if (updateMasks.length > 0) {
      try {
        await this.callRpc(lsRpcPath(LS_RPC_METHODS.UPDATE_PROJECT), {
          project: {
            id: currentProj.id,
            name: nextName,
            ...(nextFolderUri
              ? { projectResources: { resources: [{ folderUri: nextFolderUri }] } }
              : {}),
          },
          updateMask: updateMasks.join(','),
        });
        rpcSucceeded = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const allowFallback =
          msg.includes('already_exists') ||
          msg.includes('not reachable') ||
          msg.includes('409');
        if (!allowFallback) {
          throw err;
        }
      }
    }

    const fileEntries = await this.findProjectFilesByIds(new Set(idsToUpdate));
    for (const entry of fileEntries) {
      const existingName = typeof (entry.doc && entry.doc.name) === 'string' ? entry.doc.name : '';
      const existingFolders = extractFolderPathsFromProjectDoc(entry.doc);
      const existingUri = existingFolders[0] ? buildLocalFolderUri(existingFolders[0]) : '';
      if (
        rpcSucceeded &&
        entry.id === currentProj.id &&
        existingName === nextName &&
        (!folderChanged || existingUri === nextFolderUri)
      ) {
        continue;
      }
      let updatedDoc: Record<string, unknown> =
        entry.doc && typeof entry.doc === 'object' ? { ...entry.doc } : { id: entry.id };
      updatedDoc.id = entry.id;
      updatedDoc.name = nextName;
      if (folderChanged && nextFolderUri) {
        updatedDoc = updateProjectDocResources(updatedDoc, nextFolderUri);
      }
      await writeFile(entry.filePath, JSON.stringify(updatedDoc, null, 2), 'utf8');
    }

    this.aliasMapCache = null;
    const projects = await this.listProjects(options.sortOrder || 'recent_desc');
    const updatedProj = projects.find(
      (p) => !p.isVirtualUnassigned && (p.id === currentProj.id || p.projectIds.includes(currentProj.id))
    );
    return {
      project: updatedProj || { ...currentProj, name: nextName, primaryFolder: nextFolderPath },
      projects,
      needsReloadHint: folderChanged && currentProj.conversationCount > 0,
    };
  }

  /**
   * 读取指定项目下可供批量迁移的对话列表（排除子智能体会话）。
   */
  public async listMigratableConversations(options: {
    projectId: string;
    projectIds?: string[];
  }): Promise<MigratableConversationItem[]> {
    const projectId =
      typeof options.projectId === 'string' && options.projectId.trim()
        ? options.projectId.trim()
        : UNASSIGNED_PROJECT_ID;
    const aliasIds = await this.resolveAliasProjectIds(projectId, options.projectIds);
    const items: MigratableConversationItem[] = [];
    const seen = new Set<string>();

    if (existsSync(this.summariesDbPath)) {
      let db: DatabaseSync | undefined;
      try {
        const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
        db = new SqliteDatabaseSync(this.summariesDbPath, { readOnly: true, timeout: 1000 });
        const archivedIds = this.getArchivedConversationIds(db);
        const tombstoneIds = this.getTombstoneConversationIds();
        const convDir = join(this.getAgentDataDir(), 'conversations');
        const checkConvFiles = existsSync(convDir);
        const emptyLiveMap = new Map<string, LiveTrajectoryMeta>();
        const isUnassigned = projectId === UNASSIGNED_PROJECT_ID;
        const targetIds = aliasIds.length > 0 ? aliasIds.slice(0, 200) : [projectId];
        const whereClause = isUnassigned
          ? `parent_conversation_id = '' AND (project_id = ? OR project_id = '' OR project_id = 'default-cli-project')`
          : targetIds.length === 1
            ? `parent_conversation_id = '' AND project_id = ?`
            : `parent_conversation_id = '' AND project_id IN (${targetIds.map(() => '?').join(', ')})`;
        const params = isUnassigned ? [projectId] : targetIds;
        const rows = db
          .prepare(
            `SELECT conversation_id, title, preview, project_id, status, not_fully_idle, last_modified_time
             FROM conversation_summaries
             WHERE ${whereClause}
             ORDER BY last_modified_time DESC
             LIMIT 500`
          )
          .all(...params) as Array<Record<string, any>>;

        for (const row of rows) {
          const cid = String(row.conversation_id || '').trim();
          if (!cid || seen.has(cid)) continue;
          seen.add(cid);
          const rawStatus = String(row.status || '');
          const isRunning = rawStatus.includes('RUNNING') || Number(row.not_fully_idle) === 1;
          if (this.isGhostConversation(cid, isRunning, tombstoneIds, emptyLiveMap, convDir, checkConvFiles)) {
            continue;
          }
          const summary = String(row.preview || '').trim();
          const title = String(row.title || '').trim() || summary || cid;
          const updateTime = String(row.last_modified_time || '');
          items.push({
            id: cid,
            projectId: String(row.project_id || '').trim() || UNASSIGNED_PROJECT_ID,
            title,
            isRunning,
            archived: archivedIds.has(cid),
            updateTime,
            updateTimeMs: parseTimestampMs(updateTime),
          });
        }
      } finally {
        try {
          if (db) db.close();
        } catch {}
      }
    }

    const recentCheckIds = aliasIds.length > 0 ? aliasIds : [projectId];
    for (const pid of recentCheckIds) {
      const recent = this.recentCreatedByProject.get(pid);
      if (!recent) continue;
      for (const conv of recent) {
        if (seen.has(conv.id)) continue;
        seen.add(conv.id);
        items.unshift({
          id: conv.id,
          projectId: conv.projectId,
          title: conv.title || conv.summary || conv.id,
          isRunning: conv.isRunning,
          archived: conv.archived,
          updateTime: conv.updateTime,
          updateTimeMs: conv.updateTimeMs,
        });
      }
    }

    return items;
  }

  /**
   * 批量迁移指定对话到目标项目（同时更新 SQLite project_id、workspace_uris 及 raw_summary）。
   */
  public async moveConversations(options: {
    conversationIds: string[];
    targetProjectId: string;
    sortOrder?: WorkspaceProjectSortOrder;
  }): Promise<{ movedCount: number; needsReloadHint: boolean; projects: WorkspaceProject[] }> {
    const cleanIds = Array.from(
      new Set(
        (Array.isArray(options.conversationIds) ? options.conversationIds : [])
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x) => x.trim())
      )
    );
    if (cleanIds.length === 0) {
      throw new Error('请至少选择一条需要迁移的对话');
    }

    const rawTargetId = typeof options.targetProjectId === 'string' ? options.targetProjectId.trim() : '';
    if (!rawTargetId) {
      throw new Error('请选择目标项目');
    }

    const projectsBefore = await this.listProjects(options.sortOrder || 'recent_desc');
    let canonicalTargetId = UNASSIGNED_PROJECT_ID;
    let targetFolderUri = '';
    if (rawTargetId !== UNASSIGNED_PROJECT_ID) {
      const matched = projectsBefore.find(
        (p) => !p.isVirtualUnassigned && (p.id === rawTargetId || p.projectIds.includes(rawTargetId))
      );
      if (!matched) {
        throw new Error('目标项目不存在');
      }
      canonicalTargetId = matched.id;
      if (matched.primaryFolder) {
        targetFolderUri = buildLocalFolderUri(matched.primaryFolder);
      }
    }

    const movedSqliteIds: string[] = [];
    if (existsSync(this.summariesDbPath)) {
      const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
      const db = new SqliteDatabaseSync(this.summariesDbPath, { timeout: 3000 });
      try {
        const cols = await this.getSummaryTableColumns(db);
        const hasParent = cols.has('parent_conversation_id');
        // 分批更新避免 SQLite 变量上限，并一并带走子智能体会话
        for (let i = 0; i < cleanIds.length; i += 200) {
          const chunk = cleanIds.slice(i, i + 200);
          const placeholders = chunk.map(() => '?').join(', ');
          const whereSql = hasParent
            ? `conversation_id IN (${placeholders}) OR parent_conversation_id IN (${placeholders})`
            : `conversation_id IN (${placeholders})`;
          const whereParams = hasParent ? [...chunk, ...chunk] : chunk;
          const updatedChunk = this.updateSqliteConversationsProject(
            db,
            cols,
            whereSql,
            whereParams,
            canonicalTargetId,
            targetFolderUri
          );
          for (const id of updatedChunk) {
            movedSqliteIds.push(id);
          }
        }
      } finally {
        try {
          db.close();
        } catch {}
      }
    }

    let movedCount = movedSqliteIds.length;
    // 同步内存 recentCreatedByProject 缓存
    const idSet = new Set(cleanIds);
    const movedMemItems: WorkspaceConversation[] = [];
    for (const [pid, list] of this.recentCreatedByProject) {
      const kept: WorkspaceConversation[] = [];
      for (const item of list) {
        if (idSet.has(item.id)) {
          movedMemItems.push({ ...item, projectId: canonicalTargetId });
        } else {
          kept.push(item);
        }
      }
      if (kept.length > 0) this.recentCreatedByProject.set(pid, kept);
      else this.recentCreatedByProject.delete(pid);
    }
    if (movedMemItems.length > 0) {
      const destList = this.recentCreatedByProject.get(canonicalTargetId) || [];
      this.recentCreatedByProject.set(canonicalTargetId, [...movedMemItems, ...destList].slice(0, 20));
      if (movedCount === 0) movedCount = movedMemItems.length;
    }

    const allMovedIds = movedSqliteIds.length > 0 ? movedSqliteIds : movedMemItems.map((item) => item.id);
    await this.syncMovedConversationsPersistence(allMovedIds, canonicalTargetId, targetFolderUri);

    this.recordProjectActivity([canonicalTargetId], Date.now());
    this.aliasMapCache = null;
    const projects = await this.listProjects(options.sortOrder || 'recent_desc');
    return {
      movedCount,
      needsReloadHint: movedCount > 0 && canonicalTargetId !== UNASSIGNED_PROJECT_ID,
      projects,
    };
  }

  /**
   * 删除本地项目记录，按用户选择的模式处理其历史对话：
   * - move_to_unassigned: 移入「无项目」后仅删除 .json（不触发 DeleteProject 级联删对话）
   * - move_to_project: 迁移到目标项目后仅删除 .json
   * - delete_conversations: 确认无运行中会话后，连带清理历史对话
   */
  public async deleteProject(options: {
    projectId: string;
    projectIds?: string[];
    mode: DeleteProjectMode;
    targetProjectId?: string;
    sortOrder?: WorkspaceProjectSortOrder;
  }): Promise<{ deletedProjectId: string; affectedConversations: number; needsReloadHint: boolean; projects: WorkspaceProject[] }> {
    const rawId = typeof options.projectId === 'string' ? options.projectId.trim() : '';
    if (!rawId || rawId === UNASSIGNED_PROJECT_ID) {
      throw new Error('「无项目」虚拟分组不可删除');
    }
    const mode = options.mode;
    if (mode !== 'move_to_unassigned' && mode !== 'move_to_project' && mode !== 'delete_conversations') {
      throw new Error('无效的删除模式');
    }

    const projectsBefore = await this.listProjects(options.sortOrder || 'recent_desc');
    const currentProj = projectsBefore.find(
      (p) => !p.isVirtualUnassigned && (p.id === rawId || p.projectIds.includes(rawId))
    );
    if (!currentProj) {
      throw new Error('未找到要删除的项目');
    }

    const aliasIds = Array.from(
      new Set([
        ...currentProj.projectIds,
        ...(Array.isArray(options.projectIds) ? options.projectIds.filter((x) => typeof x === 'string' && x.trim()) : []),
      ])
    );

    let destProjectId = UNASSIGNED_PROJECT_ID;
    let destFolderUri = '';
    if (mode === 'move_to_project') {
      const targetId = typeof options.targetProjectId === 'string' ? options.targetProjectId.trim() : '';
      if (!targetId || targetId === UNASSIGNED_PROJECT_ID || aliasIds.includes(targetId)) {
        throw new Error('请选择有效的迁移目标项目');
      }
      const targetProj = projectsBefore.find(
        (p) => !p.isVirtualUnassigned && (p.id === targetId || p.projectIds.includes(targetId))
      );
      if (!targetProj) {
        throw new Error('迁移目标项目不存在');
      }
      destProjectId = targetProj.id;
      if (targetProj.primaryFolder) {
        destFolderUri = buildLocalFolderUri(targetProj.primaryFolder);
      }
    }

    let affectedConversations = 0;

    if (mode === 'delete_conversations') {
      if (existsSync(this.summariesDbPath)) {
        const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
        const dbCheck = new SqliteDatabaseSync(this.summariesDbPath, { readOnly: true, timeout: 2000 });
        try {
          const placeholders = aliasIds.map(() => '?').join(', ');
          const runningRow = dbCheck
            .prepare(
              `SELECT COUNT(*) AS cnt FROM conversation_summaries
               WHERE project_id IN (${placeholders}) AND (status LIKE '%RUNNING%' OR not_fully_idle = 1)`
            )
            .get(...aliasIds) as { cnt?: unknown } | undefined;
          if (Number(runningRow && runningRow.cnt) > 0) {
            throw new Error('该项目下仍有正在运行中的对话，请先停止后再删除');
          }
        } finally {
          try {
            dbCheck.close();
          } catch {}
        }
      }

      for (const pid of aliasIds) {
        try {
          await this.callRpc(lsRpcPath(LS_RPC_METHODS.DELETE_PROJECT), { id: pid });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!msg.includes('not_found') && !msg.includes('not reachable')) {
            throw err;
          }
        }
      }

      if (existsSync(this.summariesDbPath)) {
        const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
        const dbWrite = new SqliteDatabaseSync(this.summariesDbPath, { timeout: 3000 });
        try {
          const placeholders = aliasIds.map(() => '?').join(', ');
          const countRow = dbWrite
            .prepare(`SELECT COUNT(*) AS cnt FROM conversation_summaries WHERE project_id IN (${placeholders})`)
            .get(...aliasIds) as { cnt?: unknown } | undefined;
          affectedConversations = Number(countRow && countRow.cnt) || 0;
          if (affectedConversations > 0) {
            dbWrite.prepare(`DELETE FROM conversation_summaries WHERE project_id IN (${placeholders})`).run(...aliasIds);
          }
        } finally {
          try {
            dbWrite.close();
          } catch {}
        }
      }
    } else if (existsSync(this.summariesDbPath)) {
      const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
      let movedIds: string[] = [];
      const dbWrite = new SqliteDatabaseSync(this.summariesDbPath, { timeout: 3000 });
      try {
        const cols = await this.getSummaryTableColumns(dbWrite);
        const placeholders = aliasIds.map(() => '?').join(', ');
        movedIds = this.updateSqliteConversationsProject(
          dbWrite,
          cols,
          `project_id IN (${placeholders})`,
          aliasIds,
          destProjectId,
          destFolderUri
        );
        affectedConversations = movedIds.length;
      } finally {
        try {
          dbWrite.close();
        } catch {}
      }
      await this.syncMovedConversationsPersistence(movedIds, destProjectId, destFolderUri);
    }

    // 同步内存缓存并确保清理残留的项目 JSON 配置文件
    for (const pid of aliasIds) {
      const recent = this.recentCreatedByProject.get(pid);
      if (recent && mode !== 'delete_conversations') {
        const destList = this.recentCreatedByProject.get(destProjectId) || [];
        const moved = recent.map((c) => ({ ...c, projectId: destProjectId }));
        this.recentCreatedByProject.set(destProjectId, [...moved, ...destList].slice(0, 20));
      }
      this.recentCreatedByProject.delete(pid);
    }

    const fileEntries = await this.findProjectFilesByIds(new Set(aliasIds));
    for (const entry of fileEntries) {
      try {
        await unlink(entry.filePath);
      } catch {}
    }

    this.aliasMapCache = null;
    const projects = await this.listProjects(options.sortOrder || 'recent_desc');
    return {
      deletedProjectId: currentProj.id,
      affectedConversations,
      needsReloadHint: mode === 'move_to_project' && affectedConversations > 0,
      projects,
    };
  }

  private getAgentDataDir(): string {
    return this.hasExplicitSummariesDbPath
      ? dirname(this.summariesDbPath)
      : join(this.geminiDir, 'antigravity');
  }

  private assertSafeConversationId(rawId: string): string {
    const cid = typeof rawId === 'string' ? rawId.trim() : '';
    if (!cid || !/^[A-Za-z0-9_-]{3,128}$/.test(cid)) {
      throw new Error('无效的会话 ID');
    }
    return cid;
  }

  private async safeRemovePathIfExists(targetPath: string, allowDirectory: boolean): Promise<boolean> {
    let st;
    try {
      st = await lstat(targetPath);
    } catch {
      return false;
    }
    if (st.isSymbolicLink()) return false;
    if (st.isDirectory()) {
      if (!allowDirectory) return false;
      await rm(targetPath, { recursive: true, force: true });
      return true;
    }
    if (st.isFile()) {
      await unlink(targetPath);
      return true;
    }
    return false;
  }

  /**
   * 物理删除单条会话及其关联的本地存储文件（conversations/*.db*、annotations/*.pbtxt、brain/<id>、implicit/*.pb、presence/*.lock）与 SQLite 索引记录。
   */
  public async deleteConversation(options: {
    conversationId: string;
    sortOrder?: WorkspaceProjectSortOrder;
  }): Promise<{
    deletedConversationId: string;
    deletedIds: string[];
    removedFilesCount: number;
    projects: WorkspaceProject[];
  }> {
    return this.deleteConversations({
      conversationIds: [options.conversationId],
      sortOrder: options.sortOrder,
    });
  }

  /**
   * 批量物理删除多条会话及其关联子智能体会话、本地存储文件与 SQLite 索引记录。
   */
  public async deleteConversations(options: {
    conversationIds: string[];
    sortOrder?: WorkspaceProjectSortOrder;
  }): Promise<{
    deletedConversationId: string;
    deletedIds: string[];
    removedFilesCount: number;
    projects: WorkspaceProject[];
  }> {
    const rawIds = Array.isArray(options.conversationIds) ? options.conversationIds : [];
    const uniqueRootIds: string[] = [];
    const seenIds = new Set<string>();
    for (const raw of rawIds) {
      const safeId = this.assertSafeConversationId(raw);
      if (!seenIds.has(safeId)) {
        seenIds.add(safeId);
        uniqueRootIds.push(safeId);
      }
    }
    if (uniqueRootIds.length === 0) {
      throw new Error('请选择要删除的会话');
    }

    const collectedIds: string[] = [...uniqueRootIds];
    const maxCollect = Math.min(2000, Math.max(200, uniqueRootIds.length * 20));
    const chunkArray = <T>(arr: readonly T[], size: number): T[][] => {
      const chunks: T[][] = [];
      for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
      }
      return chunks;
    };

    if (existsSync(this.summariesDbPath)) {
      const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
      const dbRead = new SqliteDatabaseSync(this.summariesDbPath, { readOnly: true, timeout: 2000 });
      try {
        const cols = await this.getSummaryTableColumns(dbRead);
        if (cols.has('parent_conversation_id')) {
          let frontier: string[] = [...uniqueRootIds];
          for (let depth = 0; depth < 4 && frontier.length > 0 && collectedIds.length < maxCollect; depth++) {
            const nextFrontier: string[] = [];
            for (const part of chunkArray(frontier, 200)) {
              const placeholders = part.map(() => '?').join(', ');
              const childRows = dbRead
                .prepare(
                  `SELECT conversation_id FROM conversation_summaries WHERE parent_conversation_id IN (${placeholders})`
                )
                .all(...part) as Array<{ conversation_id?: unknown }>;
              for (const row of childRows) {
                const childId = typeof row.conversation_id === 'string' ? row.conversation_id.trim() : '';
                if (!childId || seenIds.has(childId) || !/^[A-Za-z0-9_-]{3,128}$/.test(childId)) continue;
                seenIds.add(childId);
                collectedIds.push(childId);
                nextFrontier.push(childId);
                if (collectedIds.length >= maxCollect) break;
              }
              if (collectedIds.length >= maxCollect) break;
            }
            frontier = nextFrontier;
          }
        }

        for (const part of chunkArray(collectedIds, 200)) {
          const checkPlaceholders = part.map(() => '?').join(', ');
          const runningRow = dbRead
            .prepare(
              `SELECT COUNT(*) AS cnt FROM conversation_summaries
               WHERE conversation_id IN (${checkPlaceholders}) AND (status LIKE '%RUNNING%' OR not_fully_idle = 1)`
            )
            .get(...part) as { cnt?: unknown } | undefined;
          if (Number(runningRow && runningRow.cnt) > 0) {
            throw new Error('该会话或子智能体正在运行中，请先停止后再删除');
          }
        }
      } finally {
        try {
          dbRead.close();
        } catch {}
      }
    }

    for (const list of this.recentCreatedByProject.values()) {
      for (const item of list) {
        if (seenIds.has(item.id) && item.isRunning) {
          throw new Error('该会话正在运行中，请先停止后再删除');
        }
      }
    }

    const liveMeta = await this.fetchLiveTrajectoryMeta();
    for (const id of collectedIds) {
      const live = liveMeta.get(id);
      if (live && live.isRunning) {
        throw new Error('该会话或子智能体正在运行中，请先停止后再删除');
      }
    }

    // 先通过官方 RPC 释放进程内部引用与文件句柄（子会话优先，主会话最后）
    const deleteOrder = [...collectedIds].reverse();
    for (const cid of deleteOrder) {
      try {
        await this.callRpc(conversationRpcPath(CONVERSATION_RPC_METHODS.DELETE_CONVERSATION), {
          conversationId: cid,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.includes('not_found') && !msg.includes('not reachable')) {
          throw err;
        }
      }
    }

    // 物理清理本地磁盘对应会话文件与目录
    const agentDir = this.getAgentDataDir();
    let removedFilesCount = 0;
    for (const cid of deleteOrder) {
      const fileTargets = [
        join(agentDir, 'conversations', `${cid}.db`),
        join(agentDir, 'conversations', `${cid}.db-wal`),
        join(agentDir, 'conversations', `${cid}.db-shm`),
        join(agentDir, 'conversations', `${cid}.pb`),
        join(agentDir, 'annotations', `${cid}.pbtxt`),
        join(agentDir, 'implicit', `${cid}.pb`),
        join(agentDir, 'presence', `${cid}.lock`),
      ];
      for (const fp of fileTargets) {
        if (await this.safeRemovePathIfExists(fp, false)) {
          removedFilesCount++;
        }
      }
      if (await this.safeRemovePathIfExists(join(agentDir, 'brain', cid), true)) {
        removedFilesCount++;
      }
    }

    // 同步清理 conversation_summaries.db 索引表及全文/父子表
    if (existsSync(this.summariesDbPath)) {
      const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
      const dbWrite = new SqliteDatabaseSync(this.summariesDbPath, { timeout: 3000 });
      try {
        const tableRows = dbWrite
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
          .all() as Array<{ name?: unknown }>;
        const existingTables = new Set<string>();
        for (const r of tableRows) {
          if (typeof r.name === 'string' && r.name) existingTables.add(r.name);
        }
        dbWrite.exec('BEGIN IMMEDIATE');
        try {
          for (const part of chunkArray(collectedIds, 200)) {
            const placeholders = part.map(() => '?').join(', ');
            if (existingTables.has('conversation_summaries')) {
              dbWrite
                .prepare(`DELETE FROM conversation_summaries WHERE conversation_id IN (${placeholders})`)
                .run(...part);
            }
            if (existingTables.has('conversations_fts')) {
              dbWrite
                .prepare(`DELETE FROM conversations_fts WHERE conversation_id IN (${placeholders})`)
                .run(...part);
            }
            if (existingTables.has('conversation_parents')) {
              dbWrite
                .prepare(
                  `DELETE FROM conversation_parents WHERE conversation_id IN (${placeholders}) OR parent_id IN (${placeholders})`
                )
                .run(...part, ...part);
            }
          }
          dbWrite.exec('COMMIT');
        } catch (err) {
          try {
            dbWrite.exec('ROLLBACK');
          } catch {}
          throw err;
        }
      } finally {
        try {
          dbWrite.close();
        } catch {}
      }
    }

    // 同步从 agyhub_summaries_proto.pb 移除被删会话的摘要条目（保留墓碑与其他条目）
    const agyhubPath = join(agentDir, 'agyhub_summaries_proto.pb');
    if (existsSync(agyhubPath)) {
      try {
        const raw = await readFile(agyhubPath);
        const stripped = stripAgyhubSummariesByIds(raw, seenIds);
        if (stripped) {
          const tmpPath = `${agyhubPath}.${process.pid}.${Date.now()}.tmp`;
          await writeFile(tmpPath, stripped);
          await rename(tmpPath, agyhubPath);
        }
      } catch {
        // agyhub_summaries_proto.pb 写入或占用失败时静默降级
      }
    }

    // 清理内存缓存
    this.archivedCache = null;
    this.tombstoneCache = null;
    this.aliasMapCache = null;
    for (const cid of collectedIds) {
      this.annotationOverrides.delete(cid);
    }
    for (const [pid, list] of this.recentCreatedByProject) {
      const kept = list.filter((item) => !seenIds.has(item.id));
      if (kept.length > 0) this.recentCreatedByProject.set(pid, kept);
      else this.recentCreatedByProject.delete(pid);
    }

    const projects = await this.listProjects(options.sortOrder || 'recent_desc');
    return {
      deletedConversationId: uniqueRootIds[0]!,
      deletedIds: collectedIds,
      removedFilesCount,
      projects,
    };
  }

  private async loadConversationEventsFromDb(
    conversationId: string,
    locale: string
  ): Promise<RawConversationTurnEvent[]> {
    const convDbPath = join(this.getAgentDataDir(), 'conversations', `${conversationId}.db`);
    if (!existsSync(convDbPath)) {
      return [];
    }
    const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
    let db: DatabaseSync | undefined;
    try {
      db = new SqliteDatabaseSync(convDbPath, { readOnly: true, timeout: 1500 });
      const rows = db
        .prepare('SELECT idx, step_type, step_payload FROM steps WHERE step_type IN (14, 15) ORDER BY idx ASC')
        .all() as Array<{ idx: number; step_type: number; step_payload: Uint8Array | Buffer | null }>;
      return extractTurnEventsFromSqliteRows(rows, locale);
    } finally {
      if (db) {
        try {
          db.close();
        } catch {}
      }
    }
  }

  private async loadConversationEventsFromRpc(
    conversationId: string,
    locale: string
  ): Promise<RawConversationTurnEvent[]> {
    const collected: Array<Record<string, unknown>> = [];
    const seenIdx = new Set<number>();
    let stepOffset = 0;

    for (let page = 0; page < 50; page++) {
      const res = await this.callRpc(lsRpcPath(LS_RPC_METHODS.GET_TRAJECTORY_STEPS), {
        cascadeId: conversationId,
        stepOffset,
        disableRehydration: true,
      });
      const list = res && Array.isArray(res.steps) ? (res.steps as Array<Record<string, unknown>>) : [];
      if (list.length === 0) break;

      let added = 0;
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (!item || typeof item !== 'object') continue;
        const idx = typeof item.idx === 'number' && Number.isSafeInteger(item.idx) ? item.idx : stepOffset + i;
        if (seenIdx.has(idx)) continue;
        seenIdx.add(idx);
        collected.push({ ...item, idx });
        added++;
      }
      if (added === 0) break;
      stepOffset += list.length;
    }

    return extractTurnEventsFromRpcSteps(collected, locale);
  }

  /**
   * 导出单条会话的用户提问与 AI 正式回复为结构化 Markdown（过滤思考过程与工具调用）。
   */
  public async exportConversationMarkdown(options: {
    conversationId: string;
    title?: string;
    projectId?: string;
    locale?: string;
  }): Promise<ExportedConversationResult> {
    const conversationId = this.assertSafeConversationId(options.conversationId);
    const locale = options.locale === 'en' ? 'en' : 'zh-Hans';

    let dbTitle = '';
    let dbProjectId = '';
    let dbIsRunning = false;

    if (existsSync(this.summariesDbPath)) {
      const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
      let db: DatabaseSync | undefined;
      try {
        db = new SqliteDatabaseSync(this.summariesDbPath, { readOnly: true, timeout: 1000 });
        const row = db
          .prepare('SELECT title, preview, project_id, status, not_fully_idle FROM conversation_summaries WHERE conversation_id = ? LIMIT 1')
          .get(conversationId) as
          | { title?: unknown; preview?: unknown; project_id?: unknown; status?: unknown; not_fully_idle?: unknown }
          | undefined;
        if (row) {
          const rawTitle = typeof row.title === 'string' ? row.title.trim() : '';
          const rawPreview = typeof row.preview === 'string' ? row.preview.trim() : '';
          dbTitle = rawTitle || rawPreview;
          dbProjectId = typeof row.project_id === 'string' ? row.project_id.trim() : '';
          const statusStr = typeof row.status === 'string' ? row.status : '';
          dbIsRunning = statusStr.includes('RUNNING') || Number(row.not_fully_idle) === 1;
        }
      } catch {
        // 摘要库读取异常时忽略，继续尝试回退数据源
      } finally {
        if (db) {
          try {
            db.close();
          } catch {}
        }
      }
    }

    const liveMetaMap = await this.fetchLiveTrajectoryMeta();
    const liveMeta = liveMetaMap.get(conversationId);
    const override = this.annotationOverrides.get(conversationId);
    const isRunning = liveMeta ? liveMeta.isRunning : dbIsRunning;

    const liveTitle = liveMeta
      ? liveMeta.annotationsTitle || liveMeta.summary
      : '';
    const optionTitle = typeof options.title === 'string' ? options.title.trim() : '';
    const resolvedTitle =
      (override && typeof override.title === 'string' && override.title.trim() ? override.title.trim() : '') ||
      (liveTitle && liveTitle !== conversationId ? liveTitle : '') ||
      (dbTitle && dbTitle !== conversationId ? dbTitle : '') ||
      (optionTitle && optionTitle !== conversationId ? optionTitle : '') ||
      conversationId;

    let projectName = '';
    let projectPath = '';
    try {
      const resolvedFolder = await this.resolveProjectFolderForSession({
        conversationId,
        projectId: typeof options.projectId === 'string' && options.projectId.trim() ? options.projectId.trim() : dbProjectId,
      });
      if (resolvedFolder && resolvedFolder.folderPath) {
        projectPath = resolvedFolder.folderPath;
        const projects = await this.listProjects();
        const matched = projects.find((p) => p.id === resolvedFolder.projectId);
        if (matched && matched.name) {
          projectName = matched.name;
        }
      }
    } catch {
      // 项目信息解析失败不影响会话导出
    }

    let events: RawConversationTurnEvent[] = [];
    if (isRunning) {
      try {
        events = await this.loadConversationEventsFromRpc(conversationId, locale);
      } catch {
        events = [];
      }
      if (events.length === 0) {
        events = await this.loadConversationEventsFromDb(conversationId, locale);
      }
    } else {
      events = await this.loadConversationEventsFromDb(conversationId, locale);
      if (events.length === 0) {
        try {
          events = await this.loadConversationEventsFromRpc(conversationId, locale);
        } catch {
          events = [];
        }
      }
    }

    const turns = groupConversationTurns(events);
    if (turns.length === 0) {
      throw new Error(
        locale === 'en'
          ? 'No exportable messages in this conversation'
          : '当前会话暂无可导出的对话内容'
      );
    }

    return formatConversationAsMarkdown(
      {
        conversationId,
        title: resolvedTitle,
        projectName,
        projectPath,
        exportedAtMs: Date.now(),
        locale,
      },
      turns
    );
  }
}
