import { decodeVarint64, skipProtobufField } from './protobuf.js';
import { mapCortexStepTypeToNumeric } from './upstream/connect-codec.js';

export interface ExportConversationTurn {
  turnIndex: number;
  userText: string;
  assistantText: string;
  timestampMs: number;
}

export interface ExportConversationMeta {
  conversationId: string;
  title: string;
  projectName?: string;
  projectPath?: string;
  exportedAtMs?: number;
  locale?: string;
}

export interface ExportedConversationResult {
  conversationId: string;
  title: string;
  suggestedFileName: string;
  markdown: string;
  turnCount: number;
  messageCount: number;
}

export interface RawConversationTurnEvent {
  idx: number;
  role: 'user' | 'assistant';
  text: string;
  timestampMs: number;
}

interface ProtobufFieldSlice {
  fieldNum: number;
  wireType: number;
  varintValue?: bigint;
  slice?: Uint8Array;
}

const UTF8_DECODER = new TextDecoder('utf-8');

function readProtobufLengthDelimited(buf: Uint8Array, cursor: { pos: number }): Uint8Array | null {
  const lenVal = decodeVarint64(buf, cursor);
  const len = Number(lenVal);
  if (!Number.isSafeInteger(len) || len < 0 || cursor.pos + len > buf.length) {
    cursor.pos = buf.length;
    return null;
  }
  const slice = buf.subarray(cursor.pos, cursor.pos + len);
  cursor.pos += len;
  return slice;
}

function scanProtobufFields(buf: Uint8Array): ProtobufFieldSlice[] {
  const fields: ProtobufFieldSlice[] = [];
  const cursor = { pos: 0 };
  while (cursor.pos < buf.length) {
    const tag = Number(decodeVarint64(buf, cursor));
    if (!tag) break;
    const fieldNum = tag >>> 3;
    const wireType = tag & 0x07;
    if (wireType === 0) {
      const varintValue = decodeVarint64(buf, cursor);
      fields.push({ fieldNum, wireType, varintValue });
    } else if (wireType === 2) {
      const slice = readProtobufLengthDelimited(buf, cursor);
      if (!slice) break;
      fields.push({ fieldNum, wireType, slice });
    } else {
      if (!skipProtobufField(buf, cursor, wireType)) break;
    }
  }
  return fields;
}

function parseTimestampMsFromProtobuf(tsBuf: Uint8Array): number {
  let seconds = 0;
  for (const field of scanProtobufFields(tsBuf)) {
    if (field.wireType === 0 && field.fieldNum === 1 && field.varintValue !== undefined) {
      seconds = Number(field.varintValue);
    }
  }
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return Math.round(seconds * 1000);
}

function parseStepCreatedAtMsFromPayload(topFields: readonly ProtobufFieldSlice[]): number {
  for (const field of topFields) {
    if (field.fieldNum === 5 && field.wireType === 2 && field.slice) {
      for (const metaField of scanProtobufFields(field.slice)) {
        if (metaField.fieldNum === 1 && metaField.wireType === 2 && metaField.slice) {
          const ms = parseTimestampMsFromProtobuf(metaField.slice);
          if (ms > 0) return ms;
        }
      }
    }
  }
  return 0;
}

function decodeUtf8(slice: Uint8Array | undefined): string {
  if (!slice || slice.length === 0) return '';
  return UTF8_DECODER.decode(slice);
}

function parseUserMediaLabel(mediaSlice: Uint8Array): string {
  let mimeType = '';
  let fileName = '';
  let uri = '';
  for (const field of scanProtobufFields(mediaSlice)) {
    if (field.wireType !== 2 || !field.slice) continue;
    if (field.fieldNum === 1) mimeType = decodeUtf8(field.slice).trim();
    else if (field.fieldNum === 4) fileName = decodeUtf8(field.slice).trim();
    else if (field.fieldNum === 5) uri = decodeUtf8(field.slice).trim();
  }
  if (fileName) return fileName;
  if (uri) {
    const parts = uri.split(/[\\/]/).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1]!;
    return uri;
  }
  return mimeType || 'attachment';
}

function parseUserInputItemText(itemSlice: Uint8Array): string {
  for (const field of scanProtobufFields(itemSlice)) {
    if (field.fieldNum === 1 && field.wireType === 2 && field.slice) {
      const text = decodeUtf8(field.slice);
      if (text.trim()) return text;
    }
  }
  return '';
}

/**
 * 剥离系统注入的请求包装与元数据标签（如 <USER_REQUEST>、<ADDITIONAL_METADATA>），还原纯用户提问。
 */
export function cleanUserPromptText(rawText: string): string {
  if (!rawText || typeof rawText !== 'string') return '';
  let text = rawText.replace(/\r\n/g, '\n');

  const userReqMatch = text.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  if (userReqMatch && typeof userReqMatch[1] === 'string') {
    text = userReqMatch[1];
  } else {
    text = text
      .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
      .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
      .replace(/<EPHEMERAL_MESSAGE>[\s\S]*?<\/EPHEMERAL_MESSAGE>/gi, '');
  }

  return text
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function cleanAssistantResponseText(rawText: string): string {
  if (!rawText || typeof rawText !== 'string') return '';
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractUserInputTextFromProtobuf(userInputSlice: Uint8Array, locale = 'zh-Hans'): string {
  let userResponse = '';
  const itemTexts: string[] = [];
  const mediaLabels: string[] = [];

  for (const field of scanProtobufFields(userInputSlice)) {
    if (field.wireType !== 2 || !field.slice) continue;
    if (field.fieldNum === 2) {
      userResponse = decodeUtf8(field.slice);
    } else if (field.fieldNum === 3) {
      const itemText = parseUserInputItemText(field.slice);
      if (itemText) itemTexts.push(itemText);
    } else if (field.fieldNum === 9) {
      const label = parseUserMediaLabel(field.slice);
      if (label) mediaLabels.push(label);
    }
  }

  const primaryText = cleanUserPromptText(userResponse || itemTexts.join('\n'));
  if (mediaLabels.length === 0) {
    return primaryText;
  }

  const isEn = locale === 'en';
  const uniqueLabels = Array.from(new Set(mediaLabels));
  const mediaSuffix = isEn
    ? `[Attachments: ${uniqueLabels.join(', ')}]`
    : `[附件: ${uniqueLabels.join(', ')}]`;
  return primaryText ? `${primaryText}\n\n${mediaSuffix}` : mediaSuffix;
}

function extractPlannerResponseTextFromProtobuf(plannerSlice: Uint8Array): string {
  let response = '';
  let modifiedResponse = '';

  for (const field of scanProtobufFields(plannerSlice)) {
    if (field.wireType !== 2 || !field.slice) continue;
    // 仅提取面向用户的回复正文（field 1 response / field 8 modifiedResponse），忽略 field 3 thought 与 field 7 toolCalls
    if (field.fieldNum === 1) {
      response = decodeUtf8(field.slice);
    } else if (field.fieldNum === 8) {
      modifiedResponse = decodeUtf8(field.slice);
    }
  }

  return cleanAssistantResponseText(modifiedResponse || response);
}

/**
 * 从本地 SQLite `steps` 表原始行提取用户问题与 AI 回复（跳过思考过程、工具调用与系统步骤）。
 */
export function extractTurnEventsFromSqliteRows(
  rows: ReadonlyArray<{ idx: number; step_type: number; step_payload: Uint8Array | Buffer | null }>,
  locale = 'zh-Hans'
): RawConversationTurnEvent[] {
  const events: RawConversationTurnEvent[] = [];

  for (const row of rows) {
    const stepType = Number(row.step_type);
    if (stepType !== 14 && stepType !== 15) continue;
    if (!row.step_payload || row.step_payload.length === 0) continue;

    const payloadBytes = row.step_payload instanceof Uint8Array
      ? row.step_payload
      : new Uint8Array(row.step_payload);
    const topFields = scanProtobufFields(payloadBytes);
    const timestampMs = parseStepCreatedAtMsFromPayload(topFields);

    if (stepType === 14) {
      const userField = topFields.find((f) => f.fieldNum === 19 && f.wireType === 2 && f.slice);
      if (!userField || !userField.slice) continue;
      const text = extractUserInputTextFromProtobuf(userField.slice, locale);
      if (!text) continue;
      events.push({ idx: Number(row.idx), role: 'user', text, timestampMs });
    } else if (stepType === 15) {
      const plannerField = topFields.find((f) => f.fieldNum === 20 && f.wireType === 2 && f.slice);
      if (!plannerField || !plannerField.slice) continue;
      const text = extractPlannerResponseTextFromProtobuf(plannerField.slice);
      if (!text) continue;
      events.push({ idx: Number(row.idx), role: 'assistant', text, timestampMs });
    }
  }

  return events.sort((a, b) => a.idx - b.idx);
}

function parseRpcTimestampMs(rawTs: unknown): number {
  if (!rawTs) return 0;
  if (typeof rawTs === 'string') {
    const ms = Date.parse(rawTs);
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  }
  if (typeof rawTs === 'object' && rawTs !== null) {
    const sec = Number((rawTs as Record<string, unknown>).seconds);
    if (Number.isFinite(sec) && sec > 0) return Math.round(sec * 1000);
  }
  return 0;
}

/**
 * 从 Language Server RPC `GetCascadeTrajectorySteps` 返回的步骤数组中提取用户问题与 AI 回复。
 */
export function extractTurnEventsFromRpcSteps(
  rawSteps: ReadonlyArray<Record<string, unknown>>,
  locale = 'zh-Hans'
): RawConversationTurnEvent[] {
  const events: RawConversationTurnEvent[] = [];
  const isEn = locale === 'en';

  for (let i = 0; i < rawSteps.length; i++) {
    const step = rawSteps[i];
    if (!step || typeof step !== 'object') continue;
    const stepType = mapCortexStepTypeToNumeric(step.type !== undefined ? step.type : step.stepType);
    if (stepType !== 14 && stepType !== 15) continue;

    const idx = typeof step.idx === 'number' && Number.isSafeInteger(step.idx) ? step.idx : i;
    const meta = step.metadata && typeof step.metadata === 'object'
      ? (step.metadata as Record<string, unknown>)
      : null;
    const timestampMs = meta ? parseRpcTimestampMs(meta.createdAt) : 0;

    if (stepType === 14) {
      const ui = step.userInput && typeof step.userInput === 'object'
        ? (step.userInput as Record<string, unknown>)
        : null;
      if (!ui) continue;
      let rawText = typeof ui.userResponse === 'string' ? ui.userResponse : '';
      if (!rawText.trim() && Array.isArray(ui.items)) {
        const parts: string[] = [];
        for (const item of ui.items) {
          if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).text === 'string') {
            const t = String((item as Record<string, unknown>).text);
            if (t.trim()) parts.push(t);
          }
        }
        rawText = parts.join('\n');
      }
      const cleanedText = cleanUserPromptText(rawText);
      const mediaLabels: string[] = [];
      if (Array.isArray(ui.media)) {
        for (const m of ui.media) {
          if (!m || typeof m !== 'object') continue;
          const rec = m as Record<string, unknown>;
          const fn = typeof rec.fileName === 'string' ? rec.fileName.trim() : '';
          const uri = typeof rec.uri === 'string' ? rec.uri.trim() : '';
          const mime = typeof rec.mimeType === 'string' ? rec.mimeType.trim() : '';
          if (fn) mediaLabels.push(fn);
          else if (uri) {
            const segs = uri.split(/[\\/]/).filter(Boolean);
            mediaLabels.push(segs.length > 0 ? segs[segs.length - 1]! : uri);
          } else if (mime) {
            mediaLabels.push(mime);
          }
        }
      }
      let finalText = cleanedText;
      if (mediaLabels.length > 0) {
        const uniqueLabels = Array.from(new Set(mediaLabels));
        const suffix = isEn
          ? `[Attachments: ${uniqueLabels.join(', ')}]`
          : `[附件: ${uniqueLabels.join(', ')}]`;
        finalText = finalText ? `${finalText}\n\n${suffix}` : suffix;
      }
      if (!finalText) continue;
      events.push({ idx, role: 'user', text: finalText, timestampMs });
    } else if (stepType === 15) {
      const pr = step.plannerResponse && typeof step.plannerResponse === 'object'
        ? (step.plannerResponse as Record<string, unknown>)
        : null;
      if (!pr) continue;
      const modified = typeof pr.modifiedResponse === 'string' ? pr.modifiedResponse : '';
      const response = typeof pr.response === 'string' ? pr.response : '';
      const finalText = cleanAssistantResponseText(modified || response);
      if (!finalText) continue;
      events.push({ idx, role: 'assistant', text: finalText, timestampMs });
    }
  }

  return events.sort((a, b) => a.idx - b.idx);
}

/**
 * 将同轮次内多个 AI 回复步骤合并为一个连续回复块，形成清晰的一问一答轮次结构。
 */
export function groupConversationTurns(events: readonly RawConversationTurnEvent[]): ExportConversationTurn[] {
  const rawTurns: Array<{ userText: string; assistantParts: string[]; timestampMs: number }> = [];

  for (const ev of events) {
    const text = ev.text.trim();
    if (!text) continue;

    if (ev.role === 'user') {
      rawTurns.push({
        userText: text,
        assistantParts: [],
        timestampMs: ev.timestampMs,
      });
    } else {
      if (rawTurns.length === 0) {
        rawTurns.push({
          userText: '',
          assistantParts: [text],
          timestampMs: ev.timestampMs,
        });
      } else {
        const current = rawTurns[rawTurns.length - 1]!;
        const lastPart = current.assistantParts[current.assistantParts.length - 1];
        if (lastPart !== text) {
          current.assistantParts.push(text);
        }
        if (current.timestampMs <= 0 && ev.timestampMs > 0) {
          current.timestampMs = ev.timestampMs;
        }
      }
    }
  }

  const turns: ExportConversationTurn[] = [];
  for (const item of rawTurns) {
    const assistantText = item.assistantParts.join('\n\n').trim();
    if (!item.userText && !assistantText) continue;
    turns.push({
      turnIndex: turns.length + 1,
      userText: item.userText,
      assistantText,
      timestampMs: item.timestampMs,
    });
  }
  return turns;
}

/**
 * 将会话标题清洗为跨平台合法的默认 Markdown 文件名（保留中文、英文、数字与常见安全符号）。
 */
export function sanitizeExportFileName(title: string, fallbackId = 'conversation'): string {
  const cleaned = String(title || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');

  const limited = cleaned.length > 80 ? cleaned.slice(0, 80).trim().replace(/[. ]+$/g, '') : cleaned;
  const base = limited || String(fallbackId || 'conversation').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'conversation';
  return base.toLowerCase().endsWith('.md') ? base : `${base}.md`;
}

function formatExportTimestamp(ms: number): string {
  const d = new Date(ms > 0 ? ms : Date.now());
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * 生成兼顾人类阅读与其他 AI 快速接续上下文的完整 Markdown 对话文档。
 */
export function formatConversationAsMarkdown(
  meta: ExportConversationMeta,
  turns: readonly ExportConversationTurn[]
): ExportedConversationResult {
  const isEn = meta.locale === 'en';
  const title = (meta.title || '').trim() || meta.conversationId;
  const exportTimeStr = formatExportTimestamp(meta.exportedAtMs || Date.now());
  const suggestedFileName = sanitizeExportFileName(title, meta.conversationId);

  const lines: string[] = [];
  if (isEn) {
    lines.push(`# Conversation History: ${title}`);
    lines.push('');
    lines.push('> **Context Handoff Note for Next AI**: This document contains a complete conversation history exported from a previous AI session. Internal model reasoning and tool call logs have been excluded so only user prompts and assistant responses remain. Please review the background, decisions, and current progress below, then continue assisting the user directly from the latest turn without repeating a summary unless requested.');
    lines.push('');
    lines.push(`- **Title**: ${title}`);
    if (meta.projectName || meta.projectPath) {
      const projLabel = meta.projectName && meta.projectPath && meta.projectName !== meta.projectPath
        ? `${meta.projectName} (\`${meta.projectPath}\`)`
        : `\`${meta.projectPath || meta.projectName}\``;
      lines.push(`- **Project**: ${projLabel}`);
    }
    lines.push(`- **Conversation ID**: \`${meta.conversationId}\``);
    lines.push(`- **Exported At**: ${exportTimeStr}`);
    lines.push(`- **Total Turns**: ${turns.length}`);
  } else {
    lines.push(`# 会话记录：${title}`);
    lines.push('');
    lines.push('> **给接续 AI 的上下文说明**：这是一份从历史 AI 会话导出的完整对话记录（已过滤 AI 内部思考过程与工具调用明细，仅保留用户提问与 AI 正式回复）。请先阅读并理解以下对话背景、已做出的决策、结论与当前所处进度，然后直接基于最后一轮对话继续为用户提供协助，无需重复总结前文。');
    lines.push('');
    lines.push(`- **会话标题**：${title}`);
    if (meta.projectName || meta.projectPath) {
      const projLabel = meta.projectName && meta.projectPath && meta.projectName !== meta.projectPath
        ? `${meta.projectName}（\`${meta.projectPath}\`）`
        : `\`${meta.projectPath || meta.projectName}\``;
      lines.push(`- **关联项目**：${projLabel}`);
    }
    lines.push(`- **会话 ID**：\`${meta.conversationId}\``);
    lines.push(`- **导出时间**：${exportTimeStr}`);
    lines.push(`- **对话轮次**：共 ${turns.length} 轮`);
  }

  let messageCount = 0;
  for (const turn of turns) {
    lines.push('');
    lines.push('---');
    lines.push('');
    lines.push(isEn ? `## Turn ${turn.turnIndex}` : `## 第 ${turn.turnIndex} 轮`);

    if (turn.userText) {
      messageCount++;
      lines.push('');
      lines.push(isEn ? '### User' : '### 用户');
      lines.push('');
      lines.push(turn.userText);
    }

    if (turn.assistantText) {
      messageCount++;
      lines.push('');
      lines.push(isEn ? '### AI' : '### AI');
      lines.push('');
      lines.push(turn.assistantText);
    }
  }

  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(isEn
    ? '*End of exported conversation history. Please continue from here.*'
    : '*以上为历史会话结束，请基于上述上下文继续对话。*');
  lines.push('');

  return {
    conversationId: meta.conversationId,
    title,
    suggestedFileName,
    markdown: lines.join('\n'),
    turnCount: turns.length,
    messageCount,
  };
}
