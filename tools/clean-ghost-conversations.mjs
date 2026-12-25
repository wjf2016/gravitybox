#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');
const isForce = args.has('--force');

/**
 * 解析 Antigravity 数据目录。
 */
function resolveAntigravityDir() {
  const baseGemini =
    (process.env.GRAVITYBOX_GEMINI_DIR && process.env.GRAVITYBOX_GEMINI_DIR.trim()) ||
    (process.env.GEMINI_DIR && process.env.GEMINI_DIR.trim()) ||
    join(homedir(), '.gemini');
  return join(baseGemini, 'antigravity');
}

/**
 * 检查 Antigravity 或 GravityBox 是否仍在运行，避免内存索引在清理后被回写。
 */
function detectRunningTargetProcesses() {
  const targets = ['Antigravity.exe', 'language_server_windows_x64.exe', 'GravityBox.exe'];
  const running = [];
  if (process.platform === 'win32') {
    try {
      const out = execFileSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
      const lines = out.split(/\r?\n/);
      for (const line of lines) {
        const m = line.match(/^"([^"]+)"/);
        if (!m) continue;
        const name = m[1];
        if (targets.some((t) => t.toLowerCase() === name.toLowerCase()) && !running.includes(name)) {
          running.push(name);
        }
      }
    } catch {
      // 无法读取进程列表时不阻塞
    }
  }
  return running;
}

/**
 * 读取 Protobuf varint（最大 53 位无符号整数）。
 */
function readVarint(buf, offset) {
  let result = 0;
  let multiplier = 1;
  let pos = offset;
  while (pos < buf.length) {
    const b = buf[pos++];
    result += (b & 0x7f) * multiplier;
    if ((b & 0x80) === 0) {
      return [result, pos];
    }
    multiplier *= 128;
    if (multiplier > 0x2000000000000) return null;
  }
  return null;
}

/**
 * 解析顶层 Protobuf 字段，保留原始字节切片用于无损重组。
 */
function parseTopProtoFields(buf) {
  const fields = [];
  let pos = 0;
  while (pos < buf.length) {
    const start = pos;
    const tagRes = readVarint(buf, pos);
    if (!tagRes) return null;
    const tag = tagRes[0];
    pos = tagRes[1];
    const fieldNumber = tag >>> 3;
    const wireType = tag & 7;
    let payload = null;
    if (wireType === 0) {
      const valRes = readVarint(buf, pos);
      if (!valRes) return null;
      pos = valRes[1];
    } else if (wireType === 1) {
      if (pos + 8 > buf.length) return null;
      pos += 8;
    } else if (wireType === 2) {
      const lenRes = readVarint(buf, pos);
      if (!lenRes) return null;
      const len = lenRes[0];
      pos = lenRes[1];
      if (len < 0 || pos + len > buf.length) return null;
      payload = buf.subarray(pos, pos + len);
      pos += len;
    } else if (wireType === 5) {
      if (pos + 4 > buf.length) return null;
      pos += 4;
    } else {
      return null;
    }
    fields.push({
      fieldNumber,
      wireType,
      payload,
      rawSlice: buf.subarray(start, pos),
    });
  }
  return fields;
}

/**
 * 从长度为Delimited的 Protobuf 子消息中读取指定 string 字段（如 entry.field1 = conversation_id）。
 */
function readProtoStringField(buf, targetFieldNumber) {
  const fields = parseTopProtoFields(buf);
  if (!fields) return '';
  for (const f of fields) {
    if (f.fieldNumber === targetFieldNumber && f.wireType === 2 && f.payload) {
      return Buffer.from(f.payload).toString('utf8');
    }
  }
  return '';
}

/**
 * 判断会话 ID 在本地磁盘是否存在实体会话数据文件（.db 或 .pb）。
 */
function hasConversationDataFile(convDir, id) {
  if (!id) return false;
  return existsSync(join(convDir, `${id}.db`)) || existsSync(join(convDir, `${id}.pb`));
}

/**
 * 分块删除指定表中的幽灵 conversation_id 记录。
 */
function deleteFromTableByIds(db, tableName, colName, ids) {
  let removed = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const placeholders = chunk.map(() => '?').join(', ');
    const info = db.prepare(`DELETE FROM ${tableName} WHERE ${colName} IN (${placeholders})`).run(...chunk);
    if (info && typeof info.changes === 'number') {
      removed += info.changes;
    }
  }
  return removed;
}

function main() {
  const agyDir = resolveAntigravityDir();
  const dbPath = join(agyDir, 'conversation_summaries.db');
  const convDir = join(agyDir, 'conversations');
  const agyhubPath = join(agyDir, 'agyhub_summaries_proto.pb');

  console.log(`[clean-ghost] 数据目录: ${agyDir}`);
  console.log(`[clean-ghost] 运行模式: ${isDryRun ? '仅扫描预览 (--dry-run)' : '执行清理'}`);

  const runningProcs = detectRunningTargetProcesses();
  if (runningProcs.length > 0) {
    console.log(`[clean-ghost] 检测到仍在运行的进程: ${runningProcs.join(', ')}`);
    if (!isDryRun && !isForce) {
      console.error('[clean-ghost] 为避免正在运行的 Antigravity 把内存摘要重新写回索引，请先彻底关闭 Antigravity 和 GravityBox 后再执行本脚本（或追加 --force 强制执行）。');
      process.exit(1);
    }
  }

  const ghostIds = [];
  const ghostIdSet = new Set();
  const runningIdSet = new Set();
  let hasEmptyRow = false;

  if (existsSync(dbPath)) {
    const dbRead = new DatabaseSync(dbPath, { readOnly: true, timeout: 3000 });
    try {
      const rows = dbRead
        .prepare('SELECT conversation_id, title, project_id, status, not_fully_idle FROM conversation_summaries')
        .all();
      for (const r of rows) {
        const id = typeof r.conversation_id === 'string' ? r.conversation_id.trim() : '';
        const status = typeof r.status === 'string' ? r.status : '';
        const isRunning = status.includes('RUNNING') || Number(r.not_fully_idle) === 1;
        if (id && isRunning) {
          runningIdSet.add(id);
          continue;
        }
        if (!id) {
          hasEmptyRow = true;
          continue;
        }
        if (!hasConversationDataFile(convDir, id)) {
          if (!ghostIdSet.has(id)) {
            ghostIdSet.add(id);
            ghostIds.push({
              id,
              title: typeof r.title === 'string' ? r.title : '',
              projectId: typeof r.project_id === 'string' ? r.project_id : '',
            });
          }
        }
      }
    } finally {
      try { dbRead.close(); } catch {}
    }
  } else {
    console.log('[clean-ghost] 未找到 conversation_summaries.db，跳过 SQLite 检查。');
  }

  let agyhubGhostCount = 0;
  let nextAgyhubBuffer = null;
  if (existsSync(agyhubPath)) {
    const raw = readFileSync(agyhubPath);
    const topFields = parseTopProtoFields(raw);
    if (!topFields) {
      console.error('[clean-ghost] 警告: agyhub_summaries_proto.pb 解析失败，已跳过该文件以免损坏数据。');
    } else {
      const keptSlices = [];
      for (const f of topFields) {
        if (f.fieldNumber === 1 && f.wireType === 2 && f.payload) {
          const cid = readProtoStringField(f.payload, 1).trim();
          const shouldDrop =
            !cid ||
            (ghostIdSet.has(cid)) ||
            (!runningIdSet.has(cid) && !hasConversationDataFile(convDir, cid));
          if (shouldDrop) {
            agyhubGhostCount++;
            if (cid && !ghostIdSet.has(cid)) {
              ghostIdSet.add(cid);
              ghostIds.push({ id: cid, title: '(仅存在于 agyhub_summaries_proto.pb)', projectId: '' });
            }
            continue;
          }
        }
        keptSlices.push(Buffer.from(f.rawSlice));
      }
      if (agyhubGhostCount > 0) {
        nextAgyhubBuffer = Buffer.concat(keptSlices);
      }
    }
  }

  console.log(`[clean-ghost] 发现缺失本地数据文件的幽灵会话: ${ghostIds.length} 条${hasEmptyRow ? '（另含空 ID 异常行）' : ''}`);
  console.log(`[clean-ghost] 其中需从 agyhub_summaries_proto.pb 移除的摘要条目: ${agyhubGhostCount} 条`);
  for (const item of ghostIds) {
    console.log(`  - ${item.id} | ${item.title || '(无标题)'} | ${item.projectId || '-'}`);
  }

  if (ghostIds.length === 0 && !hasEmptyRow && agyhubGhostCount === 0) {
    console.log('[clean-ghost] 本地索引很干净，无需清理。');
    return;
  }

  if (isDryRun) {
    console.log('[clean-ghost] --dry-run 模式未修改任何文件。关闭 Antigravity 与 GravityBox 后去掉 --dry-run 执行即可完成清理。');
    return;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = join(agyDir, `backup-ghost-clean-${stamp}`);
  mkdirSync(backupDir, { recursive: true });
  if (existsSync(dbPath)) {
    copyFileSync(dbPath, join(backupDir, 'conversation_summaries.db'));
  }
  if (existsSync(`${dbPath}-wal`)) {
    copyFileSync(`${dbPath}-wal`, join(backupDir, 'conversation_summaries.db-wal'));
  }
  if (existsSync(agyhubPath)) {
    copyFileSync(agyhubPath, join(backupDir, 'agyhub_summaries_proto.pb'));
  }
  console.log(`[clean-ghost] 已备份原始索引至: ${backupDir}`);

  if (existsSync(dbPath) && (ghostIdSet.size > 0 || hasEmptyRow)) {
    const dbWrite = new DatabaseSync(dbPath, { timeout: 3000 });
    try {
      const tableRows = dbWrite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
      const existingTables = new Set(tableRows.map((t) => String(t.name || '')));
      const targetIds = Array.from(ghostIdSet);
      let removedSummaries = 0;

      dbWrite.exec('BEGIN IMMEDIATE');
      try {
        if (targetIds.length > 0) {
          if (existingTables.has('conversation_summaries')) {
            removedSummaries += deleteFromTableByIds(dbWrite, 'conversation_summaries', 'conversation_id', targetIds);
          }
          if (existingTables.has('conversations_fts')) {
            deleteFromTableByIds(dbWrite, 'conversations_fts', 'conversation_id', targetIds);
          }
          if (existingTables.has('conversation_parents')) {
            deleteFromTableByIds(dbWrite, 'conversation_parents', 'conversation_id', targetIds);
            deleteFromTableByIds(dbWrite, 'conversation_parents', 'parent_id', targetIds);
          }
        }
        if (hasEmptyRow) {
          if (existingTables.has('conversation_summaries')) {
            const r = dbWrite.prepare("DELETE FROM conversation_summaries WHERE conversation_id = '' OR conversation_id IS NULL").run();
            if (r && typeof r.changes === 'number') removedSummaries += r.changes;
          }
          if (existingTables.has('conversations_fts')) {
            dbWrite.prepare("DELETE FROM conversations_fts WHERE conversation_id = '' OR conversation_id IS NULL").run();
          }
          if (existingTables.has('conversation_parents')) {
            dbWrite.prepare("DELETE FROM conversation_parents WHERE conversation_id = '' OR parent_id = ''").run();
          }
        }
        dbWrite.exec('COMMIT');
      } catch (err) {
        try { dbWrite.exec('ROLLBACK'); } catch {}
        throw err;
      }

      try {
        dbWrite.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {}
      console.log(`[clean-ghost] 已从 conversation_summaries.db 清理 ${removedSummaries} 条记录。`);
    } finally {
      try { dbWrite.close(); } catch {}
    }
  }

  if (nextAgyhubBuffer && existsSync(agyhubPath)) {
    const tmpPath = `${agyhubPath}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmpPath, nextAgyhubBuffer);
    renameSync(tmpPath, agyhubPath);
    console.log(`[clean-ghost] 已同步从 agyhub_summaries_proto.pb 剔除 ${agyhubGhostCount} 条幽灵摘要。`);
  }

  console.log('[clean-ghost] 清理完成！现在可以重新启动 Antigravity 与 GravityBox。');
}

main();
