/**
 * GravityBox 三栏工作台与会话排版控制面板样式定义。
 * 遵循 Antigravity 2.0 浅色/深色主题视觉规范，并彻底隔离原生对话 DOM。
 */

export const WORKSPACE_ROOT_STYLE_ID = 'gb-workspace-layout-style';
export const WORKSPACE_FONT_STYLE_ID = 'gb-workspace-font-style';

export const WORKSPACE_LAYOUT_CSS = `
:root {
  --gb-ws-bg: #f8f9fb;
  --gb-ws-panel-bg: #ffffff;
  --gb-ws-hover-bg: rgba(10, 10, 12, 0.045);
  --gb-ws-active-bg: rgba(49, 134, 255, 0.11);
  --gb-ws-active-fg: #1d64d8;
  --gb-ws-selected-bg: rgba(10, 10, 12, 0.065);
  --gb-ws-text: #111827;
  --gb-ws-text-muted: #6b7280;
  --gb-ws-border: rgba(10, 10, 12, 0.09);
  --gb-ws-accent: #3186ff;
  --gb-ws-danger: #dc2626;
  --gb-ws-danger-bg: rgba(220, 38, 38, 0.08);
  --gb-ws-warn: #d97706;
  --gb-ws-warn-bg: rgba(217, 119, 6, 0.10);
  --gb-ws-running: #2563eb;
  --gb-ws-running-glow: rgba(37, 99, 235, 0.25);
  --gb-ws-shadow: 0 10px 28px rgba(15, 23, 42, 0.14), 0 2px 8px rgba(15, 23, 42, 0.06);
  --gb-ws-col1-width: 220px;
  --gb-ws-col2-width: 320px;
}

html.dark,
html[data-theme="dark"],
body.theme-dark,
:root[data-gb-theme="dark"] {
  --gb-ws-bg: #141519;
  --gb-ws-panel-bg: #1a1c22;
  --gb-ws-hover-bg: rgba(255, 255, 255, 0.06);
  --gb-ws-active-bg: rgba(88, 155, 255, 0.16);
  --gb-ws-active-fg: #7ab0ff;
  --gb-ws-selected-bg: rgba(255, 255, 255, 0.10);
  --gb-ws-text: #f3f4f6;
  --gb-ws-text-muted: #9ca3af;
  --gb-ws-border: rgba(255, 255, 255, 0.09);
  --gb-ws-accent: #589bff;
  --gb-ws-danger: #f87171;
  --gb-ws-danger-bg: rgba(248, 113, 113, 0.12);
  --gb-ws-warn: #fbbf24;
  --gb-ws-warn-bg: rgba(251, 191, 36, 0.14);
  --gb-ws-running: #60a5fa;
  --gb-ws-running-glow: rgba(96, 165, 250, 0.30);
  --gb-ws-shadow: 0 16px 36px rgba(0, 0, 0, 0.50), 0 4px 12px rgba(0, 0, 0, 0.32);
}

/* 纯三栏模式开启时，隐藏原生左侧边栏与紧邻分割线，保留其 React 实例避免状态异常 */
html[data-gb-three-column="1"] [data-testid="sidebar-split"] > [data-gb-workspace-root="true"] + *,
html[data-gb-three-column="1"] [data-testid="sidebar-split"] > [data-gb-workspace-root="true"] + * + *:has([data-testid="sidebar-sash"]) {
  display: none !important;
}

/* 点击底部「新建项目」时临时恢复原生左栏零占位定位上下文，让原生 trigger 与底部按钮重合，使菜单就近弹出而不飞到左上角 */
html[data-gb-three-column="1"][data-gb-anchor-active="add-project"] [data-testid="sidebar-split"] > [data-gb-workspace-root="true"] + * {
  display: block !important;
  position: fixed !important;
  left: 0 !important;
  top: 0 !important;
  width: 0 !important;
  height: 0 !important;
  overflow: visible !important;
  visibility: hidden !important;
  pointer-events: none !important;
  z-index: -1 !important;
}
html[data-gb-three-column="1"][data-gb-anchor-active="add-project"] [data-testid="sidebar-add-project-button"] {
  position: fixed !important;
  top: var(--gb-ws-anchor-top, 0px) !important;
  left: var(--gb-ws-anchor-left, 0px) !important;
  width: var(--gb-ws-anchor-w, 32px) !important;
  height: var(--gb-ws-anchor-h, 28px) !important;
  visibility: hidden !important;
  pointer-events: none !important;
  margin: 0 !important;
}

/* 避开顶部浮动原生快捷栏（如有），使界面整洁不遮挡 */
html[data-gb-three-column="1"] [data-testid="sidebar-toggle"],
html[data-gb-three-column="1"] [data-testid="sidebar-search-button"] {
  opacity: 0.72;
}

[data-gb-workspace-root="true"] {
  display: flex;
  flex-direction: row;
  flex-shrink: 0;
  height: 100%;
  min-height: 0;
  background: var(--gb-ws-bg);
  color: var(--gb-ws-text);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 13px;
  border-right: 1px solid var(--gb-ws-border);
  box-sizing: border-box;
  user-select: none;
  z-index: 20;
}

html:not([data-gb-three-column="1"]) [data-gb-workspace-root="true"] {
  display: none !important;
}

.gb-ws-col {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  min-width: 150px;
  box-sizing: border-box;
  background: var(--gb-ws-bg);
}

.gb-ws-col-projects {
  width: var(--gb-ws-col1-width);
  min-width: 220px;
  border-right: 1px solid var(--gb-ws-border);
  padding-top: 38px;
}

.gb-ws-col-conversations {
  width: var(--gb-ws-col2-width);
  background: var(--gb-ws-panel-bg);
}

.gb-ws-resizer {
  width: 4px;
  cursor: col-resize;
  flex-shrink: 0;
  background: transparent;
  transition: background 120ms ease;
}
.gb-ws-resizer:hover,
.gb-ws-resizer.is-dragging {
  background: var(--gb-ws-accent);
}

.gb-ws-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px 6px;
  flex-shrink: 0;
}

.gb-ws-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--gb-ws-text-muted);
  letter-spacing: 0.01em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gb-ws-search-wrap {
  padding: 0 8px 6px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.gb-ws-sort-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
}

.gb-ws-proj-refresh-btn {
  width: 24px;
  height: 24px;
  padding: 0;
  flex-shrink: 0;
  border-color: var(--gb-ws-border);
  background: var(--gb-ws-panel-bg);
}
.gb-ws-proj-refresh-btn.is-refreshing {
  animation: gbWsSpin 750ms linear infinite;
  pointer-events: none;
  opacity: 0.72;
}

@keyframes gbWsSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.gb-ws-sort-label {
  font-size: 11px;
  color: var(--gb-ws-text-muted);
  white-space: nowrap;
  flex-shrink: 0;
}

.gb-ws-sort-select {
  flex: 1 1 auto;
  min-width: 0;
  height: 24px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-panel-bg);
  color: var(--gb-ws-text);
  font-size: 11.5px;
  outline: none;
  cursor: pointer;
}
.gb-ws-sort-select:focus {
  border-color: var(--gb-ws-accent);
}

.gb-ws-search {
  width: 100%;
  box-sizing: border-box;
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-panel-bg);
  color: var(--gb-ws-text);
  font-size: 12.5px;
  outline: none;
}
.gb-ws-search:focus {
  border-color: var(--gb-ws-accent);
}

.gb-ws-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 6px 8px;
}
.gb-ws-list::-webkit-scrollbar {
  width: 5px;
}
.gb-ws-list::-webkit-scrollbar-thumb {
  background: var(--gb-ws-border);
  border-radius: 99px;
}

.gb-ws-project-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  margin-bottom: 2px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--gb-ws-text);
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
  transition: background 110ms ease;
}
.gb-ws-project-item:hover {
  background: var(--gb-ws-hover-bg);
}
.gb-ws-project-item.is-selected {
  background: var(--gb-ws-selected-bg);
  font-weight: 600;
}
.gb-ws-project-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gb-ws-project-icon {
  flex-shrink: 0;
  opacity: 0.72;
  font-size: 13px;
  line-height: 1;
}

.gb-ws-project-row {
  display: flex;
  align-items: center;
  gap: 2px;
  width: 100%;
  margin-bottom: 2px;
  border-radius: 8px;
  box-sizing: border-box;
  transition: background 110ms ease;
}
.gb-ws-project-row:hover,
.gb-ws-project-row.is-menu-open {
  background: var(--gb-ws-hover-bg);
}
.gb-ws-project-row.is-selected {
  background: var(--gb-ws-selected-bg);
}
.gb-ws-project-row.is-selected .gb-ws-project-name {
  font-weight: 600;
}
.gb-ws-project-row.is-missing-folder .gb-ws-project-name {
  color: var(--gb-ws-text-muted);
}

.gb-ws-project-btn,
.gb-ws-project-row > .gb-ws-project-btn {
  flex: 1 1 auto;
  width: auto;
  min-width: 0;
  margin-bottom: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 6px 6px 9px;
  border: none;
  background: transparent;
  color: var(--gb-ws-text);
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}
.gb-ws-project-row > .gb-ws-project-btn:hover,
.gb-ws-project-row > .gb-ws-project-btn.is-selected {
  background: transparent;
}

.gb-ws-project-text-wrap {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.gb-ws-project-disambig {
  font-size: 10.5px;
  line-height: 1.2;
  color: var(--gb-ws-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gb-ws-project-warn {
  flex-shrink: 0;
  font-size: 11px;
  line-height: 1;
  color: var(--gb-ws-warn);
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--gb-ws-warn-bg);
}

.gb-ws-project-more-btn {
  flex-shrink: 0;
  display: none;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-right: 4px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--gb-ws-text-muted);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}
.gb-ws-project-row:hover .gb-ws-project-more-btn,
.gb-ws-project-row.is-menu-open .gb-ws-project-more-btn,
.gb-ws-project-row.is-missing-folder .gb-ws-project-more-btn {
  display: inline-flex;
}
.gb-ws-project-more-btn:hover {
  background: var(--gb-ws-selected-bg);
  color: var(--gb-ws-text);
}

.gb-ws-conv-toolbar-right {
  display: flex;
  gap: 4px;
}

.gb-ws-context-menu {
  position: fixed;
  top: var(--gb-ws-menu-top, 0px);
  left: var(--gb-ws-menu-left, 0px);
  z-index: 100010;
  min-width: 178px;
  padding: 5px;
  border-radius: 9px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-panel-bg);
  color: var(--gb-ws-text);
  box-shadow: var(--gb-ws-shadow);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  box-sizing: border-box;
}

.gb-ws-menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 9px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--gb-ws-text);
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}
.gb-ws-menu-item:hover:not(:disabled) {
  background: var(--gb-ws-hover-bg);
}
.gb-ws-menu-item.is-danger {
  color: var(--gb-ws-danger);
}
.gb-ws-menu-item.is-danger:hover:not(:disabled) {
  background: var(--gb-ws-danger-bg);
}
.gb-ws-menu-item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.gb-ws-menu-divider {
  height: 1px;
  margin: 3px 4px;
  background: var(--gb-ws-border);
}

.gb-ws-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100020;
  background: rgba(15, 23, 42, 0.46);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.gb-ws-modal {
  width: 100%;
  max-width: 460px;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-panel-bg);
  color: var(--gb-ws-text);
  box-shadow: var(--gb-ws-shadow);
  overflow: hidden;
  box-sizing: border-box;
}

.gb-ws-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 14px 16px 10px;
  border-bottom: 1px solid var(--gb-ws-border);
}

.gb-ws-modal-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--gb-ws-text);
}

.gb-ws-modal-close {
  border: none;
  background: transparent;
  color: var(--gb-ws-text-muted);
  font-size: 16px;
  line-height: 1;
  padding: 3px 6px;
  border-radius: 6px;
  cursor: pointer;
}
.gb-ws-modal-close:hover {
  background: var(--gb-ws-hover-bg);
  color: var(--gb-ws-text);
}

.gb-ws-modal-body {
  padding: 14px 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 12.5px;
}

.gb-ws-modal-desc {
  margin: 0;
  color: var(--gb-ws-text-muted);
  line-height: 1.5;
  word-break: break-word;
}

.gb-ws-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gb-ws-field-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--gb-ws-text);
}

.gb-ws-path-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.gb-ws-input,
.gb-ws-modal-select {
  flex: 1 1 auto;
  min-width: 0;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-bg);
  color: var(--gb-ws-text);
  font-size: 12.5px;
  outline: none;
  box-sizing: border-box;
}
.gb-ws-input:focus,
.gb-ws-modal-select:focus {
  border-color: var(--gb-ws-accent);
}

.gb-ws-secondary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-bg);
  color: var(--gb-ws-text);
  font-size: 12.5px;
  cursor: pointer;
  flex-shrink: 0;
}
.gb-ws-secondary-btn:hover:not(:disabled) {
  background: var(--gb-ws-hover-bg);
}
.gb-ws-secondary-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.gb-ws-confirm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 14px;
  border-radius: 7px;
  border: none;
  background: var(--gb-ws-accent);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}
.gb-ws-confirm-btn:hover:not(:disabled) {
  filter: brightness(1.06);
}
.gb-ws-confirm-btn.is-danger {
  background: var(--gb-ws-danger);
}
.gb-ws-confirm-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.gb-ws-link-btn {
  border: none;
  background: transparent;
  color: var(--gb-ws-accent);
  font-size: 12px;
  padding: 2px 4px;
  cursor: pointer;
  text-decoration: underline;
}
.gb-ws-link-btn:hover {
  opacity: 0.82;
}

.gb-ws-error-box {
  padding: 8px 10px;
  border-radius: 7px;
  background: var(--gb-ws-danger-bg);
  color: var(--gb-ws-danger);
  font-size: 12px;
  line-height: 1.4;
  word-break: break-word;
}

.gb-ws-info-box {
  padding: 8px 10px;
  border-radius: 7px;
  background: var(--gb-ws-warn-bg);
  color: var(--gb-ws-text);
  font-size: 12px;
  line-height: 1.45;
  word-break: break-word;
}

.gb-ws-radio-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gb-ws-radio-card {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-bg);
  cursor: pointer;
}
.gb-ws-radio-card.is-active {
  border-color: var(--gb-ws-accent);
  background: var(--gb-ws-active-bg);
}

.gb-ws-radio-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 auto;
}
.gb-ws-radio-title {
  font-weight: 500;
  color: var(--gb-ws-text);
}
.gb-ws-radio-sub {
  font-size: 11.5px;
  color: var(--gb-ws-text-muted);
}

.gb-ws-sub-field {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.gb-ws-sub-field.is-hidden {
  display: none;
}

.gb-ws-mig-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--gb-ws-text-muted);
}

.gb-ws-mig-list {
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid var(--gb-ws-border);
  border-radius: 8px;
  background: var(--gb-ws-bg);
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gb-ws-mig-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  cursor: pointer;
}
.gb-ws-mig-row:hover {
  background: var(--gb-ws-hover-bg);
}

.gb-ws-mig-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
}

.gb-ws-mig-meta {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--gb-ws-text-muted);
}

.gb-ws-modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--gb-ws-border);
}

.gb-ws-modal-footer-right {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.gb-ws-reload-toast {
  position: fixed;
  top: 44px;
  right: 16px;
  z-index: 100005;
  max-width: 400px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-panel-bg);
  color: var(--gb-ws-text);
  box-shadow: var(--gb-ws-shadow);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12px;
  line-height: 1.45;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.gb-ws-reload-toast-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.gb-ws-projects-footer {
  flex-shrink: 0;
  border-top: 1px solid var(--gb-ws-border);
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gb-ws-nav-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding-top: 6px;
  margin-top: 4px;
  border-top: 1px solid var(--gb-ws-border);
}

.gb-ws-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 7px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--gb-ws-text-muted);
  font-size: 11.5px;
  cursor: pointer;
}
.gb-ws-icon-btn:hover {
  background: var(--gb-ws-hover-bg);
  color: var(--gb-ws-text);
}
.gb-ws-icon-btn.is-active {
  background: var(--gb-ws-active-bg);
  color: var(--gb-ws-active-fg);
}

.gb-ws-primary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-panel-bg);
  color: var(--gb-ws-text);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.gb-ws-primary-btn:hover {
  border-color: var(--gb-ws-accent);
  color: var(--gb-ws-active-fg);
}
.gb-ws-primary-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.gb-ws-conv-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--gb-ws-border);
  flex-shrink: 0;
}

.gb-ws-conv-item {
  position: relative;
  width: 100%;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  margin-bottom: 1px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--gb-ws-text);
  text-align: left;
  cursor: pointer;
  box-sizing: border-box;
  transition: background 110ms ease, border-color 110ms ease;
}
.gb-ws-conv-item:hover {
  background: var(--gb-ws-hover-bg);
}
.gb-ws-conv-item.is-selected {
  background: var(--gb-ws-active-bg);
  border-color: rgba(49, 134, 255, 0.28);
}
.gb-ws-list.is-multi-selecting .gb-ws-conv-item.is-selected:not(.is-multi-selected) {
  background: var(--gb-ws-hover-bg);
  border-color: transparent;
}
.gb-ws-list.is-multi-selecting .gb-ws-conv-item.is-selected:not(.is-multi-selected) .gb-ws-conv-title {
  color: var(--gb-ws-text);
  font-weight: 500;
}
.gb-ws-conv-item.is-multi-selected {
  background: var(--gb-ws-active-bg);
  border-color: var(--gb-ws-accent);
  box-shadow: inset 3px 0 0 var(--gb-ws-accent);
}
.gb-ws-conv-item.is-multi-selected .gb-ws-conv-title {
  color: var(--gb-ws-active-fg);
  font-weight: 600;
}

.gb-ws-list.is-multi-selecting .gb-ws-conv-item:hover .gb-ws-conv-actions {
  display: none;
}
.gb-ws-list.is-multi-selecting .gb-ws-conv-item:hover .gb-ws-conv-time {
  display: inline;
}

.gb-ws-del-row {
  cursor: default;
}
.gb-ws-del-row.is-running .gb-ws-mig-title {
  color: var(--gb-ws-danger);
}

.gb-ws-conv-title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.gb-ws-conv-item.is-selected .gb-ws-conv-title {
  color: var(--gb-ws-active-fg);
  font-weight: 600;
}

.gb-ws-conv-pin {
  flex-shrink: 0;
  font-size: 11px;
  line-height: 1;
  opacity: 0.78;
}

.gb-ws-conv-right {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  margin-left: 2px;
}

.gb-ws-conv-time {
  font-size: 11px;
  color: var(--gb-ws-text-muted);
  white-space: nowrap;
  line-height: 1;
}

.gb-ws-dot-running {
  width: 7px;
  height: 7px;
  border-radius: 99px;
  background: var(--gb-ws-running);
  box-shadow: 0 0 0 2px var(--gb-ws-running-glow);
  animation: gbWsPulse 1.6s ease-in-out infinite;
  flex-shrink: 0;
}

@keyframes gbWsPulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.55; transform: scale(0.86); }
}

.gb-ws-conv-actions {
  display: none;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
.gb-ws-conv-item:hover .gb-ws-conv-actions {
  display: inline-flex;
}
.gb-ws-conv-item:hover .gb-ws-conv-time {
  display: none;
}

.gb-ws-mini-act {
  border: none;
  background: transparent;
  color: var(--gb-ws-text-muted);
  font-size: 11px;
  padding: 1px 4px;
  border-radius: 4px;
  cursor: pointer;
  line-height: 1.2;
}
.gb-ws-mini-act:hover {
  background: var(--gb-ws-selected-bg);
  color: var(--gb-ws-text);
}

.gb-ws-empty,
.gb-ws-sentinel {
  padding: 12px 10px;
  text-align: center;
  font-size: 12px;
  color: var(--gb-ws-text-muted);
}

.gb-ws-winc-open-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: 28px;
  width: auto;
  min-width: max-content;
  max-width: none;
  padding: 0 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--gb-ws-text-muted);
  font-family: inherit;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.4;
  white-space: nowrap;
  overflow: visible;
  cursor: pointer;
  flex-shrink: 0;
  -webkit-app-region: no-drag;
  transition: background-color 120ms ease, color 120ms ease, opacity 120ms ease;
}
.gb-ws-winc-open-btn:hover:not(:disabled) {
  background: var(--gb-ws-hover-bg);
  color: var(--gb-ws-text);
}
.gb-ws-winc-open-btn:active:not(:disabled) {
  background: var(--gb-ws-selected-bg);
}
.gb-ws-winc-open-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.gb-ws-winc-toast {
  position: fixed;
  top: 44px;
  right: 16px;
  z-index: 99999;
  max-width: 340px;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-panel-bg);
  color: var(--gb-ws-text);
  box-shadow: var(--gb-ws-shadow);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12px;
  line-height: 1.4;
  pointer-events: none;
}

.gb-ws-export-toast {
  position: fixed;
  top: 44px;
  right: 16px;
  z-index: 100005;
  max-width: 460px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--gb-ws-border);
  background: var(--gb-ws-panel-bg);
  color: var(--gb-ws-text);
  box-shadow: var(--gb-ws-shadow);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12px;
  line-height: 1.45;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.gb-ws-export-toast.is-error {
  border-color: var(--gb-ws-danger);
}
.gb-ws-export-toast-text {
  word-break: break-all;
}
.gb-ws-export-toast-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}
`;
