import { isChatUpload } from "./chatAttachments";
import { ChatAssetNames, ChatUploads } from "./components/ChatAttachments";
import { ChatMermaid } from "./components/ChatMermaid";
import { useChatPagination } from "./useChatPagination";
import { useTelegram, type TelegramUpdate } from "./useTelegram";
import {
  addTelegramEntry,
  changeTelegramPhase,
  markTelegramWarningShown,
  readTelegramJournal,
  telegramJournalKey,
  updateTelegramJournal,
} from "./telegramJournal";
import { formatTelegramMessage } from "./telegramFormat";
import {
  Children,
  cloneElement,
  Fragment,
  Suspense,
  isValidElement,
  lazy,
  memo,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type ComponentProps,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { useTaskFieldDraft } from "./useTaskFieldDraft";
import { TaskFilter } from "./components/TaskFilter";
import { matchesTaskFilter, parseTaskFilter, taskFilterFields } from "./taskFilter";
import { withOccurrenceKeys } from "./lib/listKeys";
import { readTaskDrawing } from "./taskDrawing";
import { applyTaskSandboxUpdate, sandboxRevision } from "./taskSandbox";
import { useVoiceMessage } from "./components/VoiceMessage";
import { insertComposerTranscript } from "./composerTranscript";
import { VoiceSettings, voiceAutoSendKey } from "./components/VoiceSettings";
import {
  completionCriteriaKey,
  completionThresholdKey,
  defaultCompletionThreshold,
  loadCompletionDefault,
  parseCompletionThreshold,
  taskCompletionContext,
  taskCompletionOutcome,
  type CompletionDecision,
} from "./taskCompletion";
import { MeetingNotesSettings } from "./components/MeetingNotesSettings";
import {
  playSpeech,
  readCompletedResponse,
  stopAutomaticSpeech,
  stopChatSpeech,
  stopSpeech,
  useSpeechPlayback,
} from "./speech";
import { WebsiteCredentialsSettings } from "./components/WebsiteCredentialsSettings";
import { recordUsage, usageReport, type UsageItem } from "./usage";
import { PipelineDesigner } from "./components/PipelineDesigner";
import { getPipeline, pipelineMetadata, pipelineToolKeys } from "./pipelineControl";
import {
  loadPipelineRuns,
  newPipelineRun,
  observePipelineRun,
  removePipelineRuns,
  savePipelineRun,
  updatePipelineMessage,
} from "./pipelineRuns";
import {
  handoffDispatchError,
  handoffQueueItem,
  loadPipelines,
  pipelineChatConfig,
  pipelineError,
  pipelineQueue,
  pipelinesStorageKey,
  pipelineTurn,
  taskHistoryWithPrompt,
  type Pipeline,
} from "./pipelines";
import { SettingsLayout, type SettingsPage } from "./components/SettingsLayout";
import { PerformanceDiagnostics } from "./components/PerformanceDiagnostics";
import { measureCodexResponse, measureUiFrame } from "./performance";
import { TaskBrowser } from "./components/TaskBrowser";
import { hideTaskBrowsers } from "./taskBrowserPresentation";
import { TaskDrawingPanel, TaskSandboxPanel } from "./components/TaskVisualPanel";
import { Channel, convertFileSrc, invoke } from "@tauri-apps/api/core";
import { emit, listen, type EventCallback } from "@tauri-apps/api/event";
import { ask, open } from "@tauri-apps/plugin-dialog";
import {
  isPermissionGranted,
  onAction,
  registerActionTypes,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { openUrl } from "@tauri-apps/plugin-opener";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  DragDropProvider,
  useDroppable,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
} from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { Feedback } from "@dnd-kit/dom";
import { pointerIntersection } from "@dnd-kit/collision";
import { Combobox } from "@base-ui/react/combobox";
import { Tabs } from "@base-ui/react/tabs";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal as XtermTerminal } from "@xterm/xterm";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { taskDescriptionImages, taskDescriptionUrl } from "./taskDescriptionImages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { DiffNavigation } from "./components/CodeMirrorEditors";
import { NewTaskButton } from "@/components/NewTaskButton";
import { ChatGoalSettings } from "./components/ChatGoalSettings";
import { defaultChatGoal, normalizeChatGoal } from "./chatGoal";
import { SpotlightSearch, SearchHighlight } from "./components/SpotlightSearch";
import "./components/SpotlightSearch.css";
import {
  revealSearchSource,
  taskSearchDocuments,
  workspaceSearchContext,
  workspaceSearchDocuments,
  type SearchDocument,
} from "./spotlight";
import { MemoryWorkspace } from "@/components/MemoryWorkspace";
import { TaskGantt, TaskScheduleFields } from "@/components/TaskGantt";
import { TaskNumber } from "@/components/TaskNumber";
import { TaskAssetThumbnail } from "@/components/TaskAssetThumbnail";
import { TaskGitToolbar } from "@/components/TaskGitToolbar";
import { WindowRepositoryTitle } from "@/components/WindowRepositoryTitle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ArrowUp,
  ArrowDown,
  Blocks,
  Route,
  Pause,
  Bot,
  Check,
  CircleAlert,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CornerDownRight,
  Download,
  Ellipsis,
  ExternalLink as ExternalLinkIcon,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  FolderGit2,
  GitBranch,
  GitCompareArrows,
  GripVertical,
  Info,
  LoaderCircle,
  ListTodo,
  LayoutGrid,
  ChartGantt,
  Maximize2,
  Palette,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Save,
  Settings,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Archive,
  Volume2,
  X,
} from "lucide-react";
import "@xterm/xterm/css/xterm.css";
import "./App.css";
import { fileStore } from "./fileStore";
import { loadArchivedTasks } from "./tasks";
import {
  agentChatConfig,
  agentsStorageKey,
  defaultAgentStorageKey,
  newAgent,
  normalizeAgents,
  switchChatAgent,
  type ChatAgent,
} from "./agents";
import { ModelPicker } from "./components/ModelPicker";
import { AgentAttentionStack, type AgentAttentionRequest } from "./components/AgentAttentionStack";
import { useGitHubInbox } from "./useGitHubInbox";
import { previewGitHubImage, type GitHubLink } from "./github";
import { GitHubInbox, GitHubSettings, GitHubTaskLink } from "./components/GitHubInbox";
import { PromptScheduler } from "./components/PromptScheduler";
import { AudioRecordings } from "./components/AudioRecordings";
import { usePromptScheduler } from "./usePromptScheduler";
import { useTaskControl } from "./useTaskControl";
import {
  agentMetadata,
  argumentsFor,
  getTask,
  getTaskByReference,
  metadataKeys,
  playbookMetadata,
  requiredText,
  searchTasks,
  taskMetadata,
  taskExecutionConfig,
  taskObservation,
  taskStartPoint,
  taskStatusSettingsChange,
  taskSummary,
} from "./taskControl";
import {
  loadTaskStatuses,
  reconcileTaskStatuses,
  resolveTaskStatus,
  saveTaskStatuses,
  taskStatusFields,
  taskStatusStorageKey,
  type TaskStatusSettings as StatusSettings,
  type TaskStatus,
} from "./taskStatuses";
import { TaskStatusSettings } from "./components/TaskStatusSettings";
import { finishSchedule, type PromptSchedule } from "./promptSchedules";
import {
  chatQueueStorageKey,
  loadChatQueues,
  moveQueuedMessage,
  pauseRestoredChatQueues,
  saveChatQueues,
  type ChatQueues,
  type QueuedChatMessage,
} from "./chatQueue";
import {
  chatEfforts,
  chatConfigurationError,
  chatModelLabel,
  modelEfforts,
  normalizeChatDefaults,
  normalizeChatModelFavorites,
  validChatModel,
  type ChatModel,
  type ChatDefaults,
  type ChatEffort,
} from "./chatDefaults";
import {
  loadTaskCommentSortDefault,
  saveTaskCommentSortDefault,
  sortTaskComments,
  taskCommentSortStorageKey,
  type TaskCommentSort,
} from "./tasks";
import {
  applyChatEvent,
  AssistantSteerBoundary,
  carryReviewChat,
  finalizePlanOutput,
  mergeChatEntries,
  persistedChatEntries,
  type ChatTimelineEvent,
} from "./chatTimeline";
import {
  diffChangeBlocks,
  isVeryLargeChangedFile,
  isVeryLargeDiff,
  parseAppliedDiff,
} from "./diff";
import {
  defaultTaskColumnRatios,
  resizeTaskColumn,
  taskColumnPixels,
  type TaskColumnRatios,
  type TaskDivider,
} from "./taskColumns";
import { parseFileReference, type FileReference } from "./fileReference";
import {
  newPlaybook,
  normalizePlaybooks,
  playbookContent,
  preparePlaybookPrompt,
  renderPlaybookPrompt,
  type Playbook,
} from "./playbooks";
import type {
  AiChatAccepted,
  AiChatEvent,
  AiChatMode,
  AiChatPlan,
  AgentApproval,
  AgentTurnEvent,
  AgentUserInput,
  AppliedDiff,
  ChatMessage,
  ChangedFile,
  CodeSelection,
  CommentSide,
  Comparison,
  DiffCell,
  FileDiff,
  RepositoryInfo,
  OpenRepositoryResult,
  RepositoryTask,
  TaskAsset,
  TaskComment,
  TaskChanges,
  TaskColor,
  TaskCustomField,
  AiSettings,
  McpServerSettings,
  BranchRefs,
  ChatContext,
  ChatAttachment,
  ChatRequestContext,
  ChatGoalSettings as GoalSettings,
  ReviewSession,
  ReviewComment,
} from "./types";
import {
  moveWorkspaceTab,
  parseWorkspaceNavigation,
  workspaceLabels,
  workspaceModes,
  workspaceNavigationStorageKey,
  type WorkspaceMode,
  type WorkspaceNavigation,
} from "./workspaceNavigation";
import {
  branchPrefixStorageKey,
  defaultBranchStartStorageKey,
  loadDefaultBranchStart,
  saveDefaultBranchStart,
  loadBranchPrefix,
  saveBranchPrefix,
  taskNewBranchName,
  taskColors,
  taskStorageKey,
  customFieldsStorageKey,
  filterVisibleTasks,
  hasTaskCustomFieldLineBreaks,
  loadCloseKanbanModalOnOutsideClick,
  loadCollapsedTaskIds,
  loadOpenNewTaskInDrawer,
  loadTaskCustomFields,
  loadTaskLocationDefault,
  loadTaskView,
  loadTasks,
  mergeMcpTaskUpdates,
  moveTask,
  moveTaskCustomField,
  moveTaskProjected,
  moveTaskToBoardIndex,
  moveTaskWithinStatus,
  normalizeTask,
  removeTaskCustomFieldValues,
  saveCloseKanbanModalOnOutsideClick,
  saveCollapsedTaskIds,
  saveOpenNewTaskInDrawer,
  saveTaskCustomFields,
  saveTaskLocationDefault,
  saveTaskView,
  saveTasks,
  timestampTaskUpdates,
  taskAssetAttachments,
  taskBoardStatus,
  taskCustomFieldUrl,
  taskListMetadata,
  taskMcpContext,
  taskLocationFields,
  taskStartEditable,
  taskStartSelected,
  taskSubtreeIds,
  toggleTaskCommentCheckbox,
  type TaskBoardStatus,
  type TaskLocation,
  type TaskView,
} from "./tasks";

const TelegramSettings = lazy(() =>
  import("./components/TelegramSettings").then((module) => ({ default: module.TelegramSettings })),
);
const ApprovalsSettings = lazy(() =>
  import("./components/ApprovalsSettings").then((module) => ({
    default: module.ApprovalsSettings,
  })),
);
const TaskArchive = lazy(() => import("./components/TaskArchive"));
const AgentsSettings = lazy(() =>
  import("./components/AgentsSettings").then((module) => ({ default: module.AgentsSettings })),
);
const UsageSettings = lazy(() =>
  import("./components/UsageSettings").then((module) => ({ default: module.UsageSettings })),
);
const PlaybooksSettings = lazy(() =>
  import("./components/PlaybooksSettings").then((module) => ({
    default: module.PlaybooksSettings,
  })),
);
const OpenRouterCredentials = lazy(() =>
  import("./components/OpenRouterCredentials").then((module) => ({
    default: module.OpenRouterCredentials,
  })),
);
const JevSettings = lazy(() =>
  import("./components/JevSettings").then((module) => ({ default: module.JevSettings })),
);
const CodeMirrorReviewWorkspace = lazy(() =>
  import("./components/CodeMirrorEditors").then((module) => ({
    default: module.CodeMirrorReviewWorkspace,
  })),
);
const CodeMirrorFileEditor = lazy(() =>
  import("./components/CodeMirrorEditors").then((module) => ({
    default: module.CodeMirrorFileEditor,
  })),
);
const ChatCodeBlock = lazy(() =>
  import("./components/CodeMirrorEditors").then((module) => ({ default: module.ChatCodeBlock })),
);
const CodeMirrorFilePreview = lazy(() =>
  import("./components/CodeMirrorEditors").then((module) => ({
    default: module.CodeMirrorFilePreview,
  })),
);
const CodeMirrorTaskDiff = lazy(() =>
  import("./components/CodeMirrorEditors").then((module) => ({
    default: module.CodeMirrorTaskDiff,
  })),
);
const MarkdownEditor = lazy(() =>
  import("./components/MarkdownEditor").then((module) => ({ default: module.MarkdownEditor })),
);
const message = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

class ChatNotStartedError extends Error {}

function nativeDropHits(elementId: string, position: { x: number; y: number }) {
  const element = document.getElementById(elementId);
  if (!element || element.closest("[inert]") || getComputedStyle(element).visibility !== "visible")
    return false;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const scale = window.devicePixelRatio || 1;
  return [
    [position.x / scale, position.y / scale],
    [position.x, position.y],
  ].some(
    ([x, y]) =>
      x >= rect.left &&
      x <= rect.right &&
      [y, y - 52, y + 52].some((candidate) => candidate >= rect.top && candidate <= rect.bottom),
  );
}

function taskCustomFieldLabel(task: RepositoryTask, field: TaskCustomField): string {
  const value = task.customFields[field.id];
  if (!value?.trim()) return "";
  return field.type === "select"
    ? (field.options.find((option) => option.id === value)?.label ?? "")
    : value;
}
const sidebarStorageKey = "chaoticreview.sidebar-widths";
const simulatorStorageKey = "chaoticreview.simulator-space";
const taskColumnStorageKey = "chaoticreview.task-column-widths";
const autoOpenEditedFileStorageKey = "chaoticreview.auto-open-edited-file";
const showFullFileDiffStorageKey = "chaoticreview.show-full-file-diff";
const systemNotificationsStorageKey = "chaoticreview.system-notifications";
const defaultFileViewModeStorageKey = "chaoticreview.default-file-view-mode";
const playbookStorageKey = "chaoticreview.review-playbooks";
const runCommandStorageKey = "chaoticreview.repository-run-commands";
const userRulesStorageKey = "chaoticreview.user-rules";
const chatDefaultsStorageKey = "chaoticreview.chat-defaults";
const chatModelFavoritesStorageKey = "chaoticreview.chat-model-favorites";
const commitMessageModelStorageKey = "chaoticreview.commit-message-model";
const autoClearChatAfterCommitStorageKey = "chaoticreview.auto-clear-chat-after-commit";
const autoFetchPullOnBranchSwitchStorageKey = "chaoticreview.auto-fetch-pull-on-branch-switch";
const boardTabStorageKey = "chaoticreview.task-board-tabs";
type BoardTab = "detail" | "changes" | "draw" | "sandbox" | "browser";
type TaskDetailsTab = "details" | "changes" | "draw" | "sandbox" | "browser";
type NotificationTarget = { windowLabel: string; repositoryRoot: string; taskId: string | null };

function storedBoardTab(
  rootPath: string,
  task: RepositoryTask,
  sandboxSupported: boolean,
  browserSupported: boolean,
): BoardTab {
  try {
    const tabs = JSON.parse(fileStore.getItem(boardTabStorageKey) ?? "{}");
    const tab = tabs?.[rootPath]?.[task.id];
    return tab === "changes" ||
      tab === "draw" ||
      (sandboxSupported && task.sandboxHtml && tab === "sandbox") ||
      (browserSupported && tab === "browser")
      ? tab
      : "detail";
  } catch {
    return "detail";
  }
}

function saveBoardTab(rootPath: string, taskId: string, tab: BoardTab) {
  try {
    const tabs = JSON.parse(fileStore.getItem(boardTabStorageKey) ?? "{}");
    fileStore.setItem(
      boardTabStorageKey,
      JSON.stringify({ ...tabs, [rootPath]: { ...tabs?.[rootPath], [taskId]: tab } }),
    );
  } catch {
    /* A storage failure must not prevent switching tabs. */
  }
}
const onboardingPreference = "chaoticreview.auth-onboarding-v1";
const maxUserRulesLength = 10_000;
const implementPlanPrompt =
  "Implement the plan you just proposed. Follow it step by step and verify the result.";
type ProviderSettingsEntry = AiSettings["providers"][number] & { secret?: string };
type ProviderSettings = {
  activeProvider: string;
  providers: ProviderSettingsEntry[];
  repositoryProviders: Record<string, string>;
};
type ProviderSettingsDraft = Omit<ProviderSettings, "providers"> & {
  providers: (ProviderSettingsEntry & { rowId: string })[];
};
const providerDraft = ({
  activeProvider,
  providers,
  repositoryProviders,
}: AiSettings): ProviderSettingsDraft => ({
  activeProvider,
  providers: providers.map((provider) => ({ ...provider, rowId: `saved:${provider.id}` })),
  repositoryProviders,
});
type McpServerDraft = Omit<McpServerSettings, "args" | "env" | "oauthScopes"> & {
  rowId: string;
  argsText: string;
  envText: string;
  oauthScopesText: string;
};
const mcpDraft = ({ args, env, oauthScopes, ...server }: McpServerSettings): McpServerDraft => ({
  ...server,
  rowId: server.name ? `saved:${server.name}` : crypto.randomUUID(),
  originalName: server.name || undefined,
  argsText: args.join("\n"),
  envText: Object.entries(env)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n"),
  oauthScopesText: (oauthScopes ?? []).join(" "),
});
const isSlackMcp = (url: string) => {
  try {
    return new URL(url.trim()).hostname === "mcp.slack.com";
  } catch {
    return false;
  }
};
const openRouterProvider: ProviderSettingsEntry = {
  id: "openrouter",
  name: "OpenRouter",
  baseUrl: "https://openrouter.ai/api/v1",
  envKey: "OPENROUTER_API_KEY",
};
type ChatCompletion = {
  objective: string;
  description: string;
  rounds: number;
  lastReport?: string;
  stopped?: boolean;
  cancelCheck?: () => void;
  resume: (
    threadId: string,
    beforeStart: () => boolean,
    onEvent: (event: AgentTurnEvent) => void,
  ) => Promise<AiChatAccepted>;
};
type WorkspaceCompletion = ChatCompletion & { unfinishedSteps: number; branch: string | null };
type TaskRun = {
  completion?: ChatCompletion;
  pipeline?: QueuedChatMessage["pipeline"];
  savedResultIds?: string[];
  messageId: string;
  coordinationPath?: string[];
  schedule?: Pick<PromptSchedule, "id" | "latestRun">;
  accepted: AiChatAccepted;
  mode: AiChatMode;
  status: string;
  timeline: ChatMessage[];
  plan: AiChatPlan | null;
  input: AgentUserInput | null;
  approval: AgentApproval | null;
};

const jevContinuationPrompt =
  "Continue the original request in this conversation. Finish any remaining work within the original scope and existing permissions. Do not bypass approvals. Report what is complete, the checks you ran, and any remaining blockers.";
const jevNote = (body: string): ChatMessage => ({
  id: crypto.randomUUID(),
  role: "assistant",
  body,
  createdAt: new Date().toISOString(),
  selection: null,
  snapshotId: null,
  suggestions: [],
  contexts: [],
});

async function evaluateCompletion(
  completion: ChatCompletion,
  timeline: ChatMessage[],
  unfinishedSteps: number,
  source: "task" | "workspace",
  { threadId, requestId }: AiChatAccepted,
) {
  const report =
    timeline
      .filter((entry) => entry.role === "assistant" && !entry.tool && entry.body.trim())
      .at(-1)
      ?.body.trim() ?? "";
  const changedFiles = new Set(
    timeline.flatMap((entry) => entry.appliedDiffs?.map((change) => change.path) ?? []),
  ).size;
  const threshold =
    parseCompletionThreshold(fileStore.getItem(completionThresholdKey)) ??
    defaultCompletionThreshold;
  const criteria = fileStore.getItem(completionCriteriaKey) ?? "";
  const decision = report
    ? await invoke<CompletionDecision>("check_task_completion", {
        state: taskCompletionContext(
          completion.objective,
          completion.description,
          report,
          changedFiles,
          unfinishedSteps,
          criteria,
        ),
        context: { source, threadId, requestId, threshold, round: completion.rounds },
      })
    : null;
  return {
    report,
    outcome: taskCompletionOutcome(
      decision,
      threshold,
      completion.rounds,
      report,
      changedFiles ? undefined : completion.lastReport,
    ),
  };
}

const workspaceJevEnabled = (review: ReviewSession) =>
  !review.chatGoal?.enabled && (review.verifyCompletion ?? loadCompletionDefault());

function taskAttention(task: RepositoryTask, run?: TaskRun): string | null {
  if (run?.input) return "Needs your answer";
  if (run?.approval) return "Approval needed";
  return task.unreadAgentResult ? "New agent result" : null;
}

function storedOnboardingComplete() {
  try {
    return fileStore.getItem(onboardingPreference) !== null;
  } catch {
    return false;
  }
}

type RunStatus = "idle" | "running" | "stopping" | "success" | "failed";

function storedRunCommands(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(fileStore.getItem(runCommandStorageKey) ?? "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === "string" && entry[1].trim().length > 0,
      ),
    );
  } catch {
    return {};
  }
}

function storedUserRules(): string {
  try {
    return fileStore.getItem(userRulesStorageKey)?.slice(0, maxUserRulesLength) ?? "";
  } catch {
    return "";
  }
}

function storedChatDefaults(): ChatDefaults {
  try {
    return normalizeChatDefaults(JSON.parse(fileStore.getItem(chatDefaultsStorageKey) ?? "null"));
  } catch {
    return normalizeChatDefaults(null);
  }
}

function storedChatModelFavorites(): string[] {
  try {
    return normalizeChatModelFavorites(
      JSON.parse(fileStore.getItem(chatModelFavoritesStorageKey) ?? "null"),
    );
  } catch {
    return [];
  }
}

function storedCommitMessageModel(): string {
  try {
    const model = fileStore.getItem(commitMessageModelStorageKey);
    return validChatModel(model) ? model : storedChatDefaults().default.model;
  } catch {
    return storedChatDefaults().default.model;
  }
}

function storedAgents(): ChatAgent[] {
  try {
    return normalizeAgents(JSON.parse(fileStore.getItem(agentsStorageKey) ?? "null"));
  } catch {
    return [];
  }
}

function storedPlaybooks(): Playbook[] {
  try {
    return normalizePlaybooks(JSON.parse(fileStore.getItem(playbookStorageKey) ?? "null"));
  } catch {
    return [];
  }
}

type SidebarWidths = { left: number; right: number };
type FileTree = { folders: Map<string, FileTree>; files: ChangedFile[] };
type BranchTree = { folders: Map<string, BranchTree>; branches: string[] };
type FileViewMode = "split" | "unified" | "edit";
type DiffViewMode = Exclude<FileViewMode, "edit">;
type FileEditDraft = { path: string; original: string; content: string };
type WorkspaceCache = {
  comparison: Comparison;
  review: ReviewSession | null;
  selectedFile: ChangedFile | null;
  viewMode: FileViewMode;
  expandedFolders: Set<string>;
};

function storedDefaultFileViewMode(): DiffViewMode {
  return fileStore.getItem(defaultFileViewModeStorageKey) === "unified" ? "unified" : "split";
}

function storedSidebarWidths(): SidebarWidths {
  try {
    const value = fileStore.getItem(sidebarStorageKey);
    if (!value) return { left: 260, right: 330 };
    const parsed = JSON.parse(value) as Partial<SidebarWidths>;
    return {
      left: typeof parsed.left === "number" ? Math.min(Math.max(parsed.left, 200), 420) : 260,
      right:
        typeof parsed.right === "number" && Number.isFinite(parsed.right)
          ? Math.max(parsed.right, 260)
          : 330,
    };
  } catch {
    return { left: 260, right: 330 };
  }
}

function storedSimulatorSpace(): { enabled: boolean; width: number } {
  try {
    const value = JSON.parse(fileStore.getItem(simulatorStorageKey) ?? "null");
    return {
      enabled: value?.enabled === true,
      width:
        typeof value?.width === "number" && Number.isFinite(value.width)
          ? Math.min(960, Math.max(200, value.width))
          : 360,
    };
  } catch {
    return { enabled: false, width: 360 };
  }
}

function storedTaskColumnRatios(): TaskColumnRatios {
  try {
    const value = JSON.parse(
      fileStore.getItem(taskColumnStorageKey) ?? "null",
    ) as Partial<TaskColumnRatios> | null;
    if (
      value &&
      Number.isFinite(value.tasks) &&
      Number.isFinite(value.changes) &&
      value.tasks! > 0 &&
      value.changes! > 0 &&
      value.tasks! + value.changes! < 1
    ) {
      return { tasks: value.tasks!, changes: value.changes! };
    }
  } catch {
    /* use equal columns */
  }
  return defaultTaskColumnRatios;
}

function buildFileTree(files: ChangedFile[]): FileTree {
  const root: FileTree = { folders: new Map(), files: [] };
  for (const file of files) {
    const parts = file.path.split("/").filter(Boolean);
    if (!parts.pop()) continue;
    let node = root;
    for (const folder of parts) {
      let child = node.folders.get(folder);
      if (!child) {
        child = { folders: new Map(), files: [] };
        node.folders.set(folder, child);
      }
      node = child;
    }
    node.files.push(file);
  }
  return root;
}

function buildBranchTree(branches: string[], prefix = ""): BranchTree {
  const root: BranchTree = { folders: new Map(), branches: [] };
  for (const branch of branches) {
    const parts = branch.slice(prefix.length).split("/").filter(Boolean);
    const name = parts.pop();
    if (!name) continue;
    let node = root;
    for (const folder of parts) {
      let child = node.folders.get(folder);
      if (!child) {
        child = { folders: new Map(), branches: [] };
        node.folders.set(folder, child);
      }
      node = child;
    }
    node.branches.push(branch);
  }
  return root;
}

function branchTreeContains(tree: BranchTree, branch: string | null | undefined): boolean {
  return (
    !!branch &&
    (tree.branches.includes(branch) ||
      [...tree.folders.values()].some((child) => branchTreeContains(child, branch)))
  );
}

function expandedFolderPaths(files: ChangedFile[]) {
  const folders = new Set<string>();
  for (const file of files) {
    const parts = file.path.split("/");
    for (let index = 1; index < parts.length; index += 1) {
      folders.add(parts.slice(0, index).join("/"));
    }
  }
  return folders;
}

function FileTreeView({
  tree,
  parentPath,
  depth,
  expandedFolders,
  approvedFiles,
  onToggle,
  selectedPath,
  onSelect,
}: {
  tree: FileTree;
  parentPath: string;
  depth: number;
  expandedFolders: Set<string>;
  approvedFiles: Set<string>;
  onToggle: (path: string) => void;
  selectedPath: string | undefined;
  onSelect: (file: ChangedFile) => void;
}) {
  return (
    <>
      {[...tree.folders.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, child]) => {
          const path = parentPath ? `${parentPath}/${name}` : name;
          const expanded = expandedFolders.has(path);
          return (
            <Fragment key={path}>
              <button
                type="button"
                onClick={() => onToggle(path)}
                aria-expanded={expanded}
                className="ios-tree-folder group mb-px flex w-full items-center gap-1.5 text-left text-[13px]"
                style={{ paddingLeft: 8 + depth * 16 }}
              >
                <span className="ios-tree-disclosure-slot">
                  {expanded ? (
                    <ChevronDown size={12} className="ios-tree-disclosure" />
                  ) : (
                    <ChevronRight size={12} className="ios-tree-disclosure" />
                  )}
                </span>
                {expanded ? (
                  <FolderOpen size={15} className="ios-tree-folder-icon" />
                ) : (
                  <Folder size={15} className="ios-tree-folder-icon" />
                )}
                <span className="ios-tree-label truncate">{name}</span>
              </button>
              {expanded && (
                <FileTreeView
                  tree={child}
                  parentPath={path}
                  depth={depth + 1}
                  expandedFolders={expandedFolders}
                  approvedFiles={approvedFiles}
                  onToggle={onToggle}
                  selectedPath={selectedPath}
                  onSelect={onSelect}
                />
              )}
            </Fragment>
          );
        })}
      {[...tree.files]
        .sort((a, b) => a.path.localeCompare(b.path))
        .map((file) => {
          const selected = selectedPath === file.path;
          const approved = approvedFiles.has(file.path);
          const parts = file.path.split("/");
          const name = parts[parts.length - 1] ?? file.path;
          return (
            <button
              type="button"
              key={`${file.oldPath ?? ""}-${file.path}`}
              onClick={() => onSelect(file)}
              title={file.path}
              aria-current={selected ? "page" : undefined}
              className={`ios-tree-file mb-px flex w-full items-center gap-1.5 pr-2 text-left text-[13px] ${selected ? "ios-tree-file-selected" : ""} ${approved ? "ios-tree-file-approved" : ""}`}
              style={{ paddingLeft: 8 + depth * 16 }}
            >
              <span aria-hidden className="ios-tree-disclosure-slot" />
              <FileCode2
                size={14}
                className={`ios-tree-file-icon shrink-0 ${approved ? "text-[#39FF88]" : selected ? "text-[#A3FF12]" : ""}`}
              />
              <span className="ios-tree-label min-w-0 flex-1 truncate">{name}</span>
              <span className="flex shrink-0 items-center gap-0.5">
                {approved ? (
                  <span
                    className="ios-tree-approved flex shrink-0 items-center"
                    aria-label="Approved"
                  >
                    <Check size={14} /> <span className="sr-only">Approved</span>
                  </span>
                ) : (
                  !file.binary &&
                  (!!file.additions || !!file.deletions) && (
                    <span
                      className="ios-tree-stat flex shrink-0 items-center gap-1"
                      aria-label={`${file.additions ?? 0} additions, ${file.deletions ?? 0} deletions`}
                    >
                      {!!file.additions && (
                        <span className="ios-tree-additions">+{file.additions}</span>
                      )}
                      {!!file.deletions && (
                        <span className="ios-tree-deletions">−{file.deletions}</span>
                      )}
                    </span>
                  )
                )}
              </span>
            </button>
          );
        })}
    </>
  );
}

function BranchTreeView({
  tree,
  parentPath,
  depth,
  expandedFolders,
  forceExpanded,
  currentBranch,
  disabled,
  onToggle,
  onSelect,
}: {
  tree: BranchTree;
  parentPath: string;
  depth: number;
  expandedFolders: Set<string>;
  forceExpanded: boolean;
  currentBranch: string | null | undefined;
  disabled: boolean;
  onToggle: (path: string) => void;
  onSelect: (branch: string) => void;
}) {
  return (
    <>
      {[...tree.folders.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, child]) => {
          const path = `${parentPath}/${name}`;
          const expanded =
            forceExpanded || expandedFolders.has(path) || branchTreeContains(child, currentBranch);
          return (
            <Fragment key={path}>
              <button
                type="button"
                onClick={() => onToggle(path)}
                aria-expanded={expanded}
                className="ios-tree-folder mb-px flex w-full items-center gap-1.5 text-left text-[13px]"
                style={{ paddingLeft: 8 + depth * 16 }}
              >
                <span className="ios-tree-disclosure-slot">
                  {expanded ? (
                    <ChevronDown size={12} className="ios-tree-disclosure" />
                  ) : (
                    <ChevronRight size={12} className="ios-tree-disclosure" />
                  )}
                </span>
                {expanded ? (
                  <FolderOpen size={15} className="ios-tree-folder-icon" />
                ) : (
                  <Folder size={15} className="ios-tree-folder-icon" />
                )}
                <span className="ios-tree-label min-w-0 break-all">{name}</span>
              </button>
              {expanded && (
                <BranchTreeView
                  tree={child}
                  parentPath={path}
                  depth={depth + 1}
                  expandedFolders={expandedFolders}
                  forceExpanded={forceExpanded}
                  currentBranch={currentBranch}
                  disabled={disabled}
                  onToggle={onToggle}
                  onSelect={onSelect}
                />
              )}
            </Fragment>
          );
        })}
      {[...tree.branches]
        .sort((a, b) => a.localeCompare(b))
        .map((branch) => {
          const name = branch.slice(branch.lastIndexOf("/") + 1);
          const current = branch === currentBranch;
          return (
            <button
              type="button"
              key={branch}
              className={`ios-tree-file mb-px flex w-full items-center gap-1 pr-2 text-left text-[13px] ${current ? "ios-tree-file-selected" : ""}`}
              style={{ paddingLeft: 8 + depth * 16 }}
              disabled={disabled || current}
              onClick={() => onSelect(branch)}
              title={branch}
            >
              <span aria-hidden className="ios-tree-disclosure-slot" />
              <GitBranch size={14} className="shrink-0 ios-tree-file-icon" />
              <span className="ios-tree-label min-w-0 break-all whitespace-normal">{name}</span>
              {current && <Check size={14} className="ml-auto shrink-0 text-[#39FF88]" />}
            </button>
          );
        })}
    </>
  );
}

function ExternalLink({ href, children }: { href?: string; children?: ReactNode }) {
  return (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (href) void openUrl(href);
      }}
    >
      {children}
    </a>
  );
}

const taskLinkId = (href?: string) => /^#task=([a-zA-Z0-9-]+)$/.exec(href ?? "")?.[1];

type FeedEntry = {
  id: string;
  taskId: string;
  taskTitle: string;
  taskNumber: number | null;
  agentName: string | null;
  createdAt: number;
  markdown: string;
};

function FeedWorkspace({
  repositoryRoot,
  tasks,
  onOpenTask,
}: {
  repositoryRoot: string;
  tasks: RepositoryTask[];
  onOpenTask: (id: string) => void;
}) {
  const [entries, setEntries] = useState<FeedEntry[]>([]);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<FeedEntry | null>(null);
  useEffect(() => {
    let active = true;
    let revision = 0;
    const refresh = () => {
      const current = ++revision;
      void invoke<FeedEntry[]>("list_feed_entries")
        .then((value) => {
          if (active && current === revision) {
            setEntries(value);
            setError("");
          }
        })
        .catch((reason: unknown) => {
          if (active && current === revision) setError(message(reason));
        });
    };
    const subscription = listen<string>("feed-changed", (event) => {
      if (event.payload === repositoryRoot) refresh();
    });
    void subscription
      .then(() => {
        if (active) refresh();
      })
      .catch((reason: unknown) => {
        if (active) setError(message(reason));
      });
    return () => {
      active = false;
      void subscription.then((unlisten) => unlisten()).catch(() => {});
    };
  }, [repositoryRoot]);
  return (
    <section className="min-h-0 flex-1 overflow-auto p-6" aria-label="Feed">
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-5 text-xl font-semibold">Feed</h1>
        {error && (
          <p role="alert" className="mb-4 text-sm text-[#FB7185]">
            {error}
          </p>
        )}
        {!error && entries.length === 0 && (
          <p className="text-sm text-[#7C9B88]">No feed entries yet.</p>
        )}
        <ol className="space-y-3">
          {entries.map((entry) => {
            const task = tasks.find((item) => item.id === entry.taskId);
            const label = `${entry.taskNumber == null ? "" : `#${entry.taskNumber} `}${entry.taskTitle}`;
            return (
              <li key={entry.id} className="rounded-xl border border-[#294536] bg-[#111A15] p-4">
                <div className="mb-3 flex items-start justify-between gap-3 text-sm">
                  <div>
                    <span className="font-semibold">{entry.agentName || "Task"}</span>
                    {" · "}
                    {task ? (
                      <button
                        type="button"
                        className="underline"
                        onClick={() => onOpenTask(task.id)}
                      >
                        {label}
                      </button>
                    ) : (
                      <span>{label}</span>
                    )}
                    <time
                      className="ml-2 text-[#7C9B88]"
                      dateTime={new Date(entry.createdAt).toISOString()}
                    >
                      {new Date(entry.createdAt).toLocaleString()}
                    </time>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleting(entry)}
                    aria-label="Delete feed entry"
                    className="text-[#7C9B88] hover:text-[#FB7185]"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="chat-markdown text-sm">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      img: () => null,
                      a: ({ href, children }) =>
                        href?.startsWith("#task=") ? (
                          <a
                            href={href}
                            onClick={(event) => {
                              event.preventDefault();
                              onOpenTask(taskLinkId(href) ?? "");
                            }}
                          >
                            {children}
                          </a>
                        ) : (
                          <ExternalLink href={href}>{children}</ExternalLink>
                        ),
                    }}
                  >
                    {entry.markdown}
                  </ReactMarkdown>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete feed entry?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting)
                  void invoke("delete_feed_entry", { id: deleting.id }).catch((reason: unknown) =>
                    setError(message(reason)),
                  );
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function subscribeToWindowEvent<Payload>(name: string, handler: EventCallback<Payload>) {
  let active = true;
  const registration = getCurrentWindow()
    .listen<Payload>(name, (event) => {
      if (active) handler(event);
    })
    .catch((reason: unknown) => {
      console.error(reason);
    });
  return () => {
    active = false;
    void registration.then((unlisten) => unlisten?.()).catch(console.error);
  };
}

function TaskCustomFieldValue({ task, field }: { task: RepositoryTask; field: TaskCustomField }) {
  const value = taskCustomFieldLabel(task, field);
  const url = field.hyperlink ? taskCustomFieldUrl(value) : null;
  return url ? (
    <span className="underline underline-offset-2 hover:text-[#A3FF12]">
      <ExternalLink href={url}>{value}</ExternalLink>
    </span>
  ) : (
    value
  );
}

function ChatTable({ children }: { children?: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <div className="chat-table">
        <button
          type="button"
          className="chat-table-expand"
          onClick={() => setExpanded(true)}
          aria-label="Expand table"
          title="Expand table"
        >
          <Maximize2 size={13} />
        </button>
        <table>{children}</table>
      </div>
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent className="grid h-[85vh] w-[90vw] !max-w-none grid-rows-[48px_minmax(0,1fr)] gap-0 overflow-hidden border border-[#294536] bg-[#0B110E] p-0">
          <header className="flex items-center border-b border-[#294536] px-4 pr-12">
            <DialogTitle>Table</DialogTitle>
          </header>
          <DialogDescription className="sr-only">Expanded chat table</DialogDescription>
          <div className="chat-markdown chat-table-expanded min-h-0 overflow-auto p-4">
            <table>{children}</table>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

const ChatMarkdown = memo(function ChatMarkdown({
  text,
  onFileReference,
  onOpenTask,
}: {
  text: string;
  onFileReference: (reference: FileReference) => void;
  onOpenTask: (id: string) => void;
}) {
  const onFileReferenceRef = useRef(onFileReference);
  const onOpenTaskRef = useRef(onOpenTask);
  useLayoutEffect(() => {
    onFileReferenceRef.current = onFileReference;
    onOpenTaskRef.current = onOpenTask;
  }, [onFileReference, onOpenTask]);
  return useMemo(
    () => (
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ChatTable,
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }) => {
            const language = /^language-(.+)$/.exec(className ?? "")?.[1];
            const value = String(children);
            if (!language && !value.endsWith("\n"))
              return <code className={className}>{children}</code>;
            const code = value.replace(/\n$/, "");
            const block = (
              <Suspense
                fallback={
                  <pre className="chat-code-block overflow-x-auto">
                    <code>{code}</code>
                  </pre>
                }
              >
                <ChatCodeBlock code={code} language={language} />
              </Suspense>
            );
            return language?.toLowerCase() === "mermaid" ? (
              <ChatMermaid code={code} fallback={block} />
            ) : (
              block
            );
          },
          a: ({ href, children }) => {
            const taskId = taskLinkId(href);
            if (taskId)
              return (
                <a
                  href={href}
                  onClick={(event) => {
                    event.preventDefault();
                    onOpenTaskRef.current(taskId);
                  }}
                >
                  {children}
                </a>
              );
            const label = String(children ?? "");
            const reference = parseFileReference(href ?? "") ?? parseFileReference(label);
            return reference ? (
              <button
                type="button"
                className="chat-file-reference"
                onClick={() => onFileReferenceRef.current(reference)}
              >
                {children}
              </button>
            ) : (
              <ExternalLink href={href}>{children}</ExternalLink>
            );
          },
        }}
      >
        {text}
      </ReactMarkdown>
    ),
    [text],
  );
});

function TaskCommentMarkdown({
  body,
  onChange,
}: {
  body: string;
  onChange: (body: string) => void;
}) {
  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  return useMemo(
    () => (
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => <ExternalLink href={href}>{children}</ExternalLink>,
          li: ({ node, children, ...props }) => {
            const items = Children.toArray(children);
            const checkbox = items[0];
            const offset = node?.position?.start.offset;
            if (
              typeof offset !== "number" ||
              !isValidElement<{ checked?: boolean }>(checkbox) ||
              checkbox.type !== "input"
            )
              return <li {...props}>{children}</li>;
            return (
              <li {...props}>
                <input
                  type="checkbox"
                  checked={Boolean(checkbox.props.checked)}
                  onChange={() => onChangeRef.current(toggleTaskCommentCheckbox(body, offset))}
                  aria-label="Toggle checklist item"
                />
                {items.slice(1)}
              </li>
            );
          },
        }}
      >
        {body}
      </ReactMarkdown>
    ),
    [body],
  );
}

const taskImagePaths = (task: RepositoryTask) =>
  [
    ...task.attachments,
    ...task.chatMessages.flatMap((message) => message.attachments ?? []),
  ].flatMap((attachment) => (isChatUpload(attachment) ? [attachment.path] : []));
const taskQueueKey = (root: string, taskId: string) => JSON.stringify([root, "task", taskId]);
const reviewQueueKey = (review: ReviewSession) =>
  JSON.stringify([
    review.repoPath,
    review.mode,
    review.baseRef,
    review.compareRef,
    ...(review.mode === "workingCopy" ? [review.baseOid] : []),
  ]);
const comparisonMatchesReview = (comparison: Comparison | null, review: ReviewSession) =>
  !!comparison &&
  comparison.mode === review.mode &&
  comparison.baseRef === review.baseRef &&
  comparison.compareRef === review.compareRef &&
  comparison.baseOid === review.baseOid;

function AppliedDiffs({ changes }: { changes: AppliedDiff[] }) {
  if (!changes.length) return null;
  return (
    <div className="mt-3 space-y-2">
      {withOccurrenceKeys(changes, (change) => JSON.stringify([change.path, change.kind])).map(
        ({ item: change, key }) => (
          <section key={key} className="overflow-hidden rounded-md border border-[#294536]">
            <div className="flex items-center gap-2 bg-[#111A15] px-2.5 py-2 text-xs">
              <FileCode2 size={13} className="shrink-0 text-[#39FF88]" />
              <strong className="min-w-0 flex-1 truncate text-left font-mono text-[#E8FFF0] [direction:rtl]">
                <bdi dir="ltr">{change.path}</bdi>
              </strong>
              <span className="shrink-0 text-[#7C9B88]">{change.kind}</span>
            </div>
            {change.patch ? (
              <AppliedPatch path={change.path} kind={change.kind} patch={change.patch} />
            ) : (
              <p className="px-2.5 py-2 text-xs text-[#7C9B88]">Applied</p>
            )}
          </section>
        ),
      )}
    </div>
  );
}

function FileReferenceDialog({
  reference,
  compareRef,
  onClose,
}: {
  reference: FileReference | null;
  compareRef: string | null;
  onClose: () => void;
}) {
  const [preview, setPreview] = useState<{ path: string; content: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!reference) return;
    let current = true;
    setPreview(null);
    setError("");
    void invoke<{ path: string; content: string }>("load_repository_file", {
      path: reference.path,
      compareRef,
    })
      .then((result) => {
        if (current) setPreview(result);
      })
      .catch((reason) => {
        if (current) setError(message(reason));
      });
    return () => {
      current = false;
    };
  }, [compareRef, reference]);
  return (
    <Dialog
      open={!!reference}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="h-[85vh] w-[65vw] max-w-none sm:max-w-none grid-rows-[52px_minmax(0,1fr)] gap-0 overflow-hidden p-0">
        <header className="flex min-w-0 items-center gap-2 border-b border-[#294536] px-4 pr-12">
          <FileCode2 size={15} className="shrink-0 text-[#A3FF12]" />
          <DialogTitle className="truncate font-mono text-sm">
            {preview?.path ?? reference?.path}
          </DialogTitle>
          {reference && (
            <span className="shrink-0 text-xs text-[#7C9B88]">Line {reference.line}</span>
          )}
        </header>
        <DialogDescription className="sr-only">
          Repository file preview at the referenced line.
        </DialogDescription>
        <div className="min-h-0 overflow-hidden bg-[#111A15]">
          {preview && reference ? (
            <Suspense
              fallback={
                <div
                  role="status"
                  className="grid h-full place-items-center text-sm text-[#7C9B88]"
                >
                  Loading file…
                </div>
              }
            >
              <CodeMirrorFilePreview
                path={preview.path}
                content={preview.content}
                line={reference.line}
              />
            </Suspense>
          ) : error ? (
            <div className="grid h-full place-items-center p-8 text-center text-sm text-[#FB7185]">
              {error}
            </div>
          ) : (
            <div className="grid h-full place-items-center">
              <LoaderCircle size={20} className="animate-spin text-[#7C9B88]" />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const AppliedPatch = memo(function AppliedPatch({
  path,
  kind,
  patch,
}: {
  path: string;
  kind: string;
  patch: string;
}) {
  const diff = useMemo(
    () => ({ path, oldPath: null, hunks: parseAppliedDiff(patch, kind) }),
    [path, kind, patch],
  );
  return diff.hunks.length ? (
    <Suspense
      fallback={
        <div role="status" className="p-3 text-[#7C9B88]">
          Loading diff…
        </div>
      }
    >
      <CodeMirrorTaskDiff diff={diff} applied />
    </Suspense>
  ) : (
    <pre className="overflow-x-auto whitespace-pre p-2 font-mono text-xs">{patch}</pre>
  );
});

function TaskQuestion({
  input,
  onSubmit,
  onCancel,
}: {
  input: AgentUserInput;
  onSubmit?: (answers: Record<string, string>) => void;
  onCancel?: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [step, setStep] = useState(0);
  const question = input.questions[step];
  const ready = !!(answers[question.id] ?? "").trim();
  const last = step === input.questions.length - 1;
  return (
    <form
      className="rounded-xl border border-[#294536] bg-[#111A15] p-3"
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          event.currentTarget.requestSubmit();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        if (last) onSubmit?.(answers);
        else setStep((current) => current + 1);
      }}
    >
      <p className="mb-3 text-sm font-semibold text-[#E8FFF0]">Agent question</p>
      <fieldset>
        <legend className="text-sm font-semibold text-[#E8FFF0]">{question.header}</legend>
        <p className="mt-1 text-xs text-[#7C9B88]">{question.question}</p>
        {question.options ? (
          <div className="mt-2 space-y-1">
            {question.options.map((option) => (
              <label
                key={option.label}
                className="flex cursor-pointer items-center gap-2 text-sm text-[#E8FFF0]"
              >
                <input
                  type="radio"
                  name={question.id}
                  checked={answers[question.id] === option.label}
                  onChange={() =>
                    setAnswers((current) => ({ ...current, [question.id]: option.label }))
                  }
                />
                <span>
                  {option.label}
                  {option.description && (
                    <span className="block text-xs text-[#7C9B88]">{option.description}</span>
                  )}
                </span>
              </label>
            ))}
            {question.isOther && (
              <Input
                type={question.isSecret ? "password" : "text"}
                maxLength={20_000}
                value={answers[question.id] ?? ""}
                placeholder="Other"
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setAnswers((current) => ({ ...current, [question.id]: value }));
                }}
              />
            )}
          </div>
        ) : (
          <Input
            required
            maxLength={20_000}
            value={answers[question.id] ?? ""}
            type={question.isSecret ? "password" : "text"}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setAnswers((current) => ({ ...current, [question.id]: value }));
            }}
            className="mt-2"
          />
        )}
      </fieldset>
      <div className="mt-3 flex items-center justify-end gap-2">
        <span className="mr-auto text-xs text-[#7C9B88]">
          {step + 1} / {input.questions.length}
        </span>
        <button type="button" className="quiet-button" onClick={onCancel}>
          Stop
        </button>
        <button type="submit" disabled={!ready} className="accent-button">
          {last ? "Continue" : "Next"}
        </button>
      </div>
    </form>
  );
}

function PlaybookQuestion({
  playbook,
  onSubmit,
  onCancel,
}: {
  playbook: Playbook;
  onSubmit: (answers: Record<string, string>) => Promise<void>;
  onCancel: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const variable = playbook.variables[step];
  const ready = !!answers[variable.name]?.trim();
  const last = step === playbook.variables.length - 1;
  return (
    <form
      className="rounded-xl border border-[#294536] bg-[#111A15] p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || submitting) return;
        if (last) {
          setSubmitting(true);
          void onSubmit(answers).finally(() => setSubmitting(false));
        } else setStep(step + 1);
      }}
    >
      <p className="mb-3 text-sm font-semibold text-[#E8FFF0]">Playbook · {playbook.title}</p>
      <label className="block text-sm font-semibold text-[#E8FFF0]">
        {variable.label}
        {variable.type === "singleLine" ? (
          <Input
            required
            value={answers[variable.name] ?? ""}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setAnswers((current) => ({ ...current, [variable.name]: value }));
            }}
            className="mt-2"
          />
        ) : (
          <Textarea
            required
            value={answers[variable.name] ?? ""}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setAnswers((current) => ({ ...current, [variable.name]: value }));
            }}
            rows={5}
            className="mt-2 resize-y"
          />
        )}
      </label>
      <div className="mt-3 flex items-center justify-end gap-2">
        <span className="mr-auto text-xs text-[#7C9B88]">
          {step + 1} / {playbook.variables.length}
        </span>
        <button type="button" className="quiet-button" disabled={submitting} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" disabled={!ready || submitting} className="accent-button">
          {last ? "Send" : "Next"}
        </button>
      </div>
    </form>
  );
}

function TaskApproval({
  approval,
  responding = false,
  onRespond,
}: {
  approval: AgentApproval;
  responding?: boolean;
  onRespond?: (approved: boolean) => void;
}) {
  return (
    <section className="rounded-xl border border-[#294536] bg-[#111A15] p-3">
      <p className="text-sm font-semibold text-[#E8FFF0]">{approval.title}</p>
      {approval.source === "mcp" && approval.serverName && (
        <p className="mt-1 text-xs text-[#A9C8B5]">Server: {approval.serverName}</p>
      )}
      <p className="mt-1 whitespace-pre-wrap text-xs text-[#7C9B88]">{approval.description}</p>
      {approval.command && (
        <pre className="mt-3 max-h-40 w-full min-w-0 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] rounded-md border border-[#294536] bg-[#050807] p-3 font-mono text-xs leading-5 text-[#E8FFF0]">
          <span className="select-none text-[#7C9B88]">$ </span>
          {approval.command}
        </pre>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          className="quiet-button"
          disabled={responding}
          onClick={() => onRespond?.(false)}
        >
          Deny
        </button>
        <button
          type="button"
          className="accent-button"
          disabled={responding}
          onClick={() => onRespond?.(true)}
        >
          Allow
        </button>
      </div>
    </section>
  );
}

function TaskTitle({
  value,
  completed,
  placeholder,
  onChange,
  onFocus,
  onSubmit,
}: {
  value: string;
  completed: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
  onFocus: () => void;
  onSubmit?: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const resize = useCallback(() => {
    const field = ref.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  }, []);
  useLayoutEffect(() => {
    resize();
  }, [resize, value]);
  useEffect(() => {
    const field = ref.current;
    if (!field) return;
    let width = field.clientWidth;
    const observer = new ResizeObserver(() => {
      if (field.clientWidth === width) return;
      width = field.clientWidth;
      resize();
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [resize]);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.currentTarget.value)}
      onFocus={onFocus}
      onKeyDown={(event) => {
        if (onSubmit && event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          onSubmit();
        }
      }}
      className={`task-title min-h-8 min-w-0 flex-1 resize-none overflow-hidden border-0 bg-transparent px-0 py-1.5 text-sm leading-5 text-[#E8FFF0] ${completed ? "line-through opacity-60" : ""}`}
      aria-label={placeholder ?? "Task title"}
    />
  );
}

function TaskCreateRow({
  depth,
  value,
  parent,
  onChange,
  onSubmit,
}: {
  depth: number;
  value: string;
  parent: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      style={{ paddingLeft: `${12 + depth * 16}px` }}
      className="task-create-row grid gap-2 py-2 pr-3"
    >
      <span className="task-drag-handle">
        <Plus size={14} />
      </span>
      <span className="size-6 shrink-0 rounded-full border border-dashed border-[#294536]" />
      <TaskTitle
        value={value}
        completed={false}
        placeholder={parent ? "Add subtask…" : "Add task…"}
        onChange={onChange}
        onFocus={() => {}}
        onSubmit={onSubmit}
      />
    </form>
  );
}

function SortableTask({
  id,
  index,
  children,
}: {
  id: string;
  index: number;
  children: (bindings: {
    ref: (element: Element | null) => void;
    handleRef: (element: Element | null) => void;
    isDragging: boolean;
  }) => ReactNode;
}) {
  const { ref, handleRef, isDragging } = useSortable({
    id,
    index,
    group: "repository-tasks",
    type: "repository-task",
    transition: { duration: 180, easing: "cubic-bezier(.2,.8,.2,1)", idle: true },
  });
  return children({ ref, handleRef, isDragging });
}

function SortableBoardTask({
  id,
  index,
  group,
  children,
}: {
  id: string;
  index: number;
  group: string;
  children: (bindings: {
    ref: (element: Element | null) => void;
    isDragging: boolean;
  }) => ReactNode;
}) {
  const { ref, isDragging } = useSortable({
    id,
    index,
    group,
    type: "repository-task",
    collisionDetector: pointerIntersection,
    plugins: (defaults) => [...defaults, Feedback.configure({ feedback: "clone" })],
    transition: { duration: 180, easing: "cubic-bezier(.2,.8,.2,1)", idle: true },
  });
  return children({ ref, isDragging });
}

function BoardColumnTarget({
  id,
  board = false,
  children,
}: {
  id: string;
  board?: boolean;
  children: (bindings: {
    ref: (element: Element | null) => void;
    isDropTarget: boolean;
  }) => ReactNode;
}) {
  const { ref, isDropTarget } = useDroppable({
    id,
    type: "board-column",
    accept: "repository-task",
    collisionPriority: 1,
    collisionDetector: board ? pointerIntersection : undefined,
  });
  return children({ ref, isDropTarget });
}

function TaskSurface({
  board,
  target,
  children,
}: {
  board: boolean;
  target: HTMLElement | null;
  children: ReactNode;
}) {
  return board ? (target ? createPortal(children, target) : null) : children;
}

function ChatToolActivity({ tool }: { tool: NonNullable<ChatMessage["tool"]> }) {
  const state = {
    running: "Running…",
    completed: "Completed",
    failed: "Failed",
    finished: "Finished",
    interrupted: "Interrupted",
  }[tool.status];
  return (
    <div className={`ios-chat-tool ios-chat-tool-${tool.status}`}>
      <span className="ios-chat-tool-mark" aria-hidden="true">
        {tool.status === "running" ? (
          <LoaderCircle size={13} className="animate-spin" />
        ) : tool.status === "completed" ? (
          "✓"
        ) : tool.status === "failed" ? (
          "×"
        ) : (
          "–"
        )}
      </span>
      <strong>{tool.name}</strong>
      <span className="ios-chat-tool-state">
        {tool.status === "failed" && Number.isSafeInteger(tool.exitCode)
          ? `Exit ${tool.exitCode}`
          : state}
        {tool.durationMs !== undefined ? ` · ${(tool.durationMs / 1000).toFixed(1)} s` : ""}
      </span>
    </div>
  );
}

const emptyAssetIds: string[] = [];

function AiChatPanel({
  messages,
  draft,
  running,
  status,
  streamingEntries,
  comparison,
  model,
  models,
  favoriteModels,
  modelsStatus,
  modelsLoaded,
  serverModel,
  effort,
  mode,
  goalSettings,
  onGoalSettingsChange,
  verifyCompletion,
  onVerifyCompletionChange,
  plan,
  centered,
  zenMode,
  hideHeader = false,
  headerControls,
  belowHeader,
  error,
  images,
  taskAssets = [],
  selectedAssetIds = emptyAssetIds,
  onToggleTaskAsset,
  onDraftChange,
  onModelChange,
  onEffortChange,
  onModeChange,
  onResetConfig,
  onDismissError,
  onZenModeChange,
  onSend,
  queuedMessages = [],
  queuePaused = false,
  canSteerQueued = false,
  onSteerQueued,
  onDeleteQueued,
  onEditQueued,
  onMoveQueued,
  onResumeQueue,
  onPauseQueue,
  onStopPipeline,
  pipelines,
  canRunPipeline,
  onRunPipeline,
  onManagePipelines,
  onImplementPlan,
  onCancel,
  onClear,
  onAddFiles,
  onPasteImage,
  onRemoveImage,
  onOpenTask,
  taskMode = false,
  taskLocation,
  taskLocationLocked = false,
  taskWorktreeStart,
  agentInput = null,
  agentApproval = null,
  approvalResponding = false,
  onAnswerInput,
  onCancelInput,
  onRespondApproval,
  playbooks,
  canRunPlaybooks,
  variablePrompt,
  onRunPlaybook,
  onManagePlaybooks,
  agents,
  chatAgent,
  onAgentChange,
  onManageAgents,
  onSubmitPlaybookValues,
  onCancelPlaybook,
  onAutoSendVoice,
  onOpenVoiceSettings,
  voiceSuspended,
  taskSelected = true,
  active = true,
  searchMessage,
  voiceContext = "",
}: {
  voiceContext?: string;
  voiceSuspended: boolean;
  onOpenVoiceSettings: () => void;
  onAutoSendVoice: (draft: string) => Promise<boolean>;
  messages: ChatMessage[];
  draft: string;
  running: boolean;
  status: string;
  streamingEntries: ChatMessage[];
  comparison: Comparison | null;
  model: string;
  models: ChatModel[];
  favoriteModels: string[];
  modelsStatus: string;
  modelsLoaded: boolean;
  serverModel: string | null;
  effort: ChatEffort;
  mode: AiChatMode;
  goalSettings: GoalSettings;
  onGoalSettingsChange: (value: GoalSettings) => void;
  verifyCompletion?: boolean;
  onVerifyCompletionChange?: (enabled: boolean) => void;
  plan: AiChatPlan | null;
  centered: boolean;
  zenMode: boolean;
  hideHeader?: boolean;
  headerControls?: ReactNode;
  belowHeader?: ReactNode;
  error: string;
  images: ChatAttachment[];
  taskAssets?: TaskAsset[];
  selectedAssetIds?: string[];
  onToggleTaskAsset?: (id: string) => void;
  onDraftChange: (value: string) => void;
  onModelChange: (value: string) => void;
  onEffortChange: (value: ChatEffort) => void;
  onModeChange: (value: AiChatMode) => void;
  onResetConfig: () => void;
  onDismissError: () => void;
  onZenModeChange: (enabled: boolean) => void;
  onSend: (draft: string) => Promise<boolean>;
  queuedMessages?: QueuedChatMessage[];
  queuePaused?: boolean;
  canSteerQueued?: boolean;
  onSteerQueued: (id: string) => void;
  onDeleteQueued: (id: string) => void;
  onEditQueued: (id: string, body: string) => void;
  onMoveQueued: (id: string, offset: -1 | 1) => void;
  onResumeQueue: () => void;
  onPauseQueue: () => void;
  onStopPipeline: () => void;
  pipelines: Pipeline[];
  canRunPipeline: boolean;
  onRunPipeline: (pipeline: Pipeline) => void;
  onManagePipelines: () => void;
  onImplementPlan: () => void;
  onCancel: () => void;
  onClear: () => void;
  onAddFiles: (paths: string[]) => void;
  onPasteImage: (image: File) => void;
  onRemoveImage: (path: string) => void;
  onOpenTask: (id: string) => void;
  taskMode?: boolean;
  taskLocation?: RepositoryTask["location"];
  taskLocationLocked?: boolean;
  taskWorktreeStart?: RepositoryTask["worktreeStart"];
  agentInput?: AgentUserInput | null;
  agentApproval?: AgentApproval | null;
  approvalResponding?: boolean;
  onAnswerInput?: (answers: Record<string, string>) => void;
  onCancelInput?: () => void;
  onRespondApproval?: (approved: boolean) => void;
  playbooks: Playbook[];
  canRunPlaybooks: boolean;
  variablePrompt?: Playbook | null;
  onRunPlaybook: (playbook: Playbook) => void;
  onManagePlaybooks: () => void;
  agents: ChatAgent[];
  chatAgent: ChatAgent | null;
  onAgentChange: (agent: ChatAgent | null) => void;
  onManageAgents: () => void;
  onSubmitPlaybookValues: (answers: Record<string, string>) => Promise<void>;
  onCancelPlaybook: () => void;
  taskSelected?: boolean;
  active?: boolean;
  searchMessage?: { id: string; query: string; request: number };
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const followChatRef = useRef(true);
  const { startIndex, loadEarlierMessages } = useChatPagination(
    messages,
    searchMessage?.id,
    scrollRef,
    followChatRef,
  );
  useEffect(() => {
    if (!active || !searchMessage) return;
    followChatRef.current = false;
    return revealSearchSource(
      () =>
        scrollRef.current?.querySelector<HTMLElement>(
          `[data-search-message="${CSS.escape(searchMessage.id)}"]`,
        ) ?? null,
      searchMessage.query,
    );
  }, [active, searchMessage]);
  const wasRunningRef = useRef(running);
  const [fileReference, setFileReference] = useState<FileReference | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [agentMenuOpen, setAgentMenuOpen] = useState(false);
  const [addMenuPage, setAddMenuPage] = useState<"main" | "playbooks" | "assets" | "pipelines">(
    "main",
  );
  const [showDebug, setShowDebug] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [composerDraft, setComposerDraft] = useState(draft);
  const composerDraftRef = useRef(composerDraft);
  useLayoutEffect(() => {
    composerDraftRef.current = composerDraft;
  }, [composerDraft]);
  const sendPendingRef = useRef(false);
  const [sendPending, setSendPending] = useState(false);
  const draftField = useRef<HTMLTextAreaElement>(null);
  const focusTranscript = useRef<number | null>(null);
  const transcriptSelection = useRef<{ start: number; end: number } | null>(null);
  const [autoSendError, setAutoSendError] = useState("");
  const speechPlayback = useSpeechPlayback();
  const currentVoiceContext = useRef(voiceContext);
  useLayoutEffect(() => {
    currentVoiceContext.current = active ? voiceContext : "";
  }, [active, voiceContext]);
  const voice = useVoiceMessage({
    context: active ? voiceContext : "",
    suspended: voiceSuspended,
    disabled: !comparison || sendPending || !taskSelected || !!variablePrompt,
    onOpenSettings: onOpenVoiceSettings,
    onStart: () => {
      const field = draftField.current;
      transcriptSelection.current = field
        ? { start: field.selectionStart, end: field.selectionEnd }
        : null;
    },
    onTranscript: (text, autoSendRequested) => {
      setAutoSendError("");
      const draft = composerDraftRef.current;
      const selection = transcriptSelection.current ?? { start: draft.length, end: draft.length };
      const insertion = insertComposerTranscript(draft, text, selection.start, selection.end);
      const next = insertion.text;
      composerDraftRef.current = next;
      focusTranscript.current = insertion.cursor;
      setComposerDraft(next);
      onDraftChange(next);
      if (!autoSendRequested || fileStore.getItem(voiceAutoSendKey) !== "true") return;
      if (
        !queuePaused &&
        !draft.trim() &&
        !images.length &&
        !selectedAssetIds.length &&
        comparison &&
        !sendPendingRef.current &&
        !variablePrompt &&
        (!taskMode || taskSelected)
      ) {
        const submittedContext = voiceContext;
        sendPendingRef.current = true;
        setSendPending(true);
        void onAutoSendVoice(next)
          .then((sent) => {
            if (currentVoiceContext.current === submittedContext) {
              if (sent) {
                if (composerDraftRef.current === next) {
                  onDraftChange("");
                  setComposerDraft((current) => (current === next ? "" : current));
                }
              } else
                setAutoSendError(
                  "Could not send automatically. Your transcript is still in the composer.",
                );
            }
          })
          .catch(() => {
            if (currentVoiceContext.current === submittedContext)
              setAutoSendError(
                "Automatic sending could not be confirmed. Check the chat before retrying; your transcript is still in the composer.",
              );
          })
          .finally(() => {
            sendPendingRef.current = false;
            setSendPending(false);
          });
      } else if (queuePaused) {
        setAutoSendError("Automatic sending was skipped because the queue is paused.");
      } else if (draft.trim() || images.length || selectedAssetIds.length) {
        setAutoSendError(
          "Automatic sending was skipped because the composer already contains a draft or attachments.",
        );
      }
    },
  });
  useLayoutEffect(() => {
    setAutoSendError("");
  }, [voiceContext]);
  useLayoutEffect(() => {
    if (voice.busy || focusTranscript.current === null) return;
    const cursor = focusTranscript.current;
    focusTranscript.current = null;
    const field = draftField.current;
    field?.focus();
    if (field) field.setSelectionRange(cursor, cursor);
  }, [voice.busy]);
  const [editingQueued, setEditingQueued] = useState<QueuedChatMessage | null>(null);
  const [queuedEditDraft, setQueuedEditDraft] = useState("");
  const addFilesRef = useRef(onAddFiles);
  const dropEnabledRef = useRef(!!comparison && active);
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (running && !wasRunningRef.current) {
      followChatRef.current = true;
      if (scroll) scroll.scrollTop = scroll.scrollHeight;
    }
    wasRunningRef.current = running;
  }, [running]);
  useEffect(() => {
    const scroll = scrollRef.current;
    const content = scroll?.firstElementChild;
    if (!scroll || !content) return;
    const observer = new ResizeObserver(() => {
      if (followChatRef.current) scroll.scrollTop = scroll.scrollHeight;
    });
    observer.observe(content);
    observer.observe(scroll);
    return () => observer.disconnect();
  }, []);
  const canSend =
    !!comparison &&
    !sendPending &&
    !voice.busy &&
    (!!composerDraft.trim() || images.some(isChatUpload) || selectedAssetIds.length > 0) &&
    !variablePrompt &&
    (!taskMode || taskSelected);
  const configurationError = chatConfigurationError(model, effort, models, modelsLoaded);
  const send = async () => {
    if (!canSend || sendPendingRef.current || voice.isBusy()) return;
    sendPendingRef.current = true;
    setSendPending(true);
    const submitted = composerDraft;
    try {
      if (await onSend(submitted)) {
        onDraftChange("");
        setComposerDraft((current) => (current === submitted ? "" : current));
      }
    } finally {
      sendPendingRef.current = false;
      setSendPending(false);
    }
  };
  useEffect(() => {
    setComposerDraft(draft);
  }, [draft]);
  useEffect(() => {
    addFilesRef.current = onAddFiles;
  }, [onAddFiles]);
  useEffect(() => {
    dropEnabledRef.current = !!comparison && active;
  }, [comparison, active]);
  useEffect(() => {
    if (active && followChatRef.current)
      requestAnimationFrame(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      });
  }, [active]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void getCurrentWindow()
      .onDragDropEvent((event) => {
        if (event.payload.type === "leave") {
          setDragging(false);
          return;
        }
        if (nativeDropHits("task-assets-dropzone", event.payload.position)) {
          setDragging(false);
          return;
        }
        const enabled = dropEnabledRef.current && !sendPendingRef.current;
        setDragging(enabled);
        // Native drop coordinates are window-relative and vary with title-bar mode;
        // accept drops while Agent Chat is visible instead of rejecting valid drops.
        if (event.payload.type === "drop" && enabled) addFilesRef.current(event.payload.paths);
      })
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const pipeline = queuedMessages.find((item) => item.pipeline)?.pipeline;
  const manualMessages = queuedMessages.filter((item) => !item.pipeline);
  const emptyCenteredChat =
    centered &&
    !messages.length &&
    !running &&
    !queuedMessages.length &&
    !variablePrompt &&
    !agentInput &&
    !agentApproval;
  const availableFavoriteModels = favoriteModels.filter((id) =>
    models.some((entry) => entry.model === id),
  );
  const selectedAssetIdSet = useMemo(() => new Set(selectedAssetIds), [selectedAssetIds]);

  return (
    <aside
      className={`ios-chat-panel relative flex min-h-0 flex-1 flex-col bg-[#050807] ${zenMode ? "border-0" : "border-l border-[#294536]"}`}
    >
      {!hideHeader && (
        <div
          role="group"
          aria-label="Chat controls"
          data-tauri-drag-region
          onMouseDown={(event) => {
            const target = event.target;
            if (
              event.button !== 0 ||
              !(target instanceof Element) ||
              !event.currentTarget.contains(target) ||
              target.closest("button, input, select, textarea")
            )
              return;
            void getCurrentWindow()
              .startDragging()
              .catch(() => {});
          }}
          className={`ios-chat-header flex shrink-0 items-center justify-between border-b border-[#294536] ${zenMode ? "h-[52px] pl-[88px] pr-4" : "h-12 px-4"}`}
        >
          {taskMode && !zenMode && (
            <span className="text-sm font-semibold text-[#E8FFF0]">Chat</span>
          )}
          {headerControls}
          {taskMode && !zenMode ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                className="task-modal-icon ml-auto"
                aria-label="Chat actions"
                title="Chat actions"
              >
                <Ellipsis size={18} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => onZenModeChange(true)}>
                  <Maximize2 size={14} /> Enter Zen Mode
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={running || (!messages.length && !queuedMessages.length)}
                  onClick={onClear}
                  aria-label="Clear Agent Chat conversation"
                >
                  <RotateCcw size={14} /> Clear conversation
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="ml-auto flex shrink-0 items-center">
              {(!!messages.length || !!queuedMessages.length) && (
                <button
                  type="button"
                  onClick={onClear}
                  disabled={running}
                  className="quiet-button h-7 px-2 disabled:opacity-40"
                  aria-label="Clear Agent Chat conversation"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => onZenModeChange(!zenMode)}
                aria-label={zenMode ? "Exit Zen Mode" : "Enter Zen Mode"}
                aria-pressed={zenMode}
                title={zenMode ? "Exit Zen Mode" : "Enter Zen Mode"}
                className="ios-chat-plan-toggle ml-1"
              >
                Zen <span>{zenMode ? "On" : "Off"}</span>
              </button>
            </div>
          )}
        </div>
      )}
      {belowHeader}
      {centered && !taskMode && error && (
        <div
          role="alert"
          className="ios-error-banner flex min-h-12 shrink-0 items-center gap-3 border-b border-[#482631] bg-[#25151b] px-4 py-2 text-sm font-medium text-[#FB7185]"
        >
          <CircleAlert size={16} className="shrink-0" />
          <span className="min-w-0 flex-1 break-words">{error}</span>
          <button type="button" onClick={onDismissError} className="shrink-0 text-[#fb7185]">
            Dismiss
          </button>
        </div>
      )}
      <div
        ref={scrollRef}
        onScroll={(event) => {
          const scroll = event.currentTarget;
          followChatRef.current = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 2;
          if (scroll.scrollTop < 40 && startIndex > 0) loadEarlierMessages();
        }}
        className={`ios-chat-scroll min-h-[96px] flex-1 overflow-y-auto ${emptyCenteredChat ? "invisible" : ""}`}
      >
        <div className="ios-chat-thread mx-auto w-full max-w-[960px]">
          {startIndex > 0 && (
            <button
              type="button"
              className="quiet-button mx-auto my-2 block text-xs"
              onClick={loadEarlierMessages}
            >
              Load earlier messages
            </button>
          )}
          {!messages.length && !running && !variablePrompt && (
            <div className="ios-chat-intro">
              <Sparkles size={16} className="shrink-0 text-[#A3FF12]" />
              <p className="whitespace-pre-wrap text-sm leading-5 text-[#7C9B88]">
                {taskMode
                  ? taskSelected
                    ? "Send a message to start working on this task."
                    : "Select a task to continue planning."
                  : "I can inspect the repository, investigate selected lines, and make precise changes."}
              </p>
            </div>
          )}
          {messages.slice(startIndex).map((entry) =>
            entry.role === "user" ? (
              <div key={entry.id} data-search-message={entry.id} className="ios-chat-user-turn">
                <article className="ios-chat-user">
                  <ChatUploads images={entry.attachments ?? []} />
                  <ChatAssetNames attachments={entry.attachments ?? []} />
                  {entry.body && (
                    <div className="chat-markdown text-[#E8FFF0]">
                      <ChatMarkdown
                        text={entry.body}
                        onFileReference={setFileReference}
                        onOpenTask={onOpenTask}
                      />
                    </div>
                  )}
                </article>
                <div className="ios-chat-user-meta">
                  <time dateTime={entry.createdAt}>
                    {new Date(entry.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
              </div>
            ) : entry.tool ? (
              <ChatToolActivity
                key={entry.id}
                tool={streamingEntries.find((live) => live.id === entry.id)?.tool ?? entry.tool}
              />
            ) : (
              <article
                key={entry.id}
                data-search-message={entry.id}
                className={`ios-chat-assistant ${entry.plan ? "ios-chat-plan" : ""}`}
              >
                {entry.plan && (
                  <div className="ios-chat-plan-header">
                    <span>Plan ready</span>
                    {entry.canImplementPlan && (
                      <button
                        type="button"
                        onClick={onImplementPlan}
                        disabled={running}
                        className="accent-button h-8 px-3 text-xs disabled:opacity-50"
                      >
                        Implement now <ArrowUp size={12} />
                      </button>
                    )}
                  </div>
                )}
                <div
                  className={`chat-markdown ${entry.body.startsWith("Jev: ") ? "ios-chat-jev-note" : "text-[#E8FFF0]"}`}
                >
                  <ChatMarkdown
                    text={entry.body}
                    onFileReference={setFileReference}
                    onOpenTask={onOpenTask}
                  />
                </div>
                <AppliedDiffs changes={entry.appliedDiffs ?? []} />
                <div className="ios-chat-message-actions">
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(entry.body)}
                    className="ios-chat-copy-button"
                    aria-label="Copy response"
                  >
                    <Copy size={13} />
                  </button>
                  {entry.body.trim() && (
                    <button
                      type="button"
                      className="ios-chat-copy-button"
                      aria-label={
                        speechPlayback.id === entry.id
                          ? "Stop reading response"
                          : "Read response aloud"
                      }
                      title={
                        speechPlayback.id === entry.id
                          ? "Stop reading response"
                          : "Read response aloud"
                      }
                      onClick={() =>
                        speechPlayback.id === entry.id
                          ? stopSpeech()
                          : void playSpeech(entry.id, entry.body)
                      }
                    >
                      {speechPlayback.id === entry.id ? (
                        <Square size={13} />
                      ) : (
                        <Volume2 size={13} />
                      )}
                    </button>
                  )}
                </div>
                {speechPlayback.errorId === entry.id && (
                  <p role="alert" className="text-xs text-[#FB7185]">
                    {speechPlayback.error}
                  </p>
                )}
              </article>
            ),
          )}
          {running && (
            <div className="ios-chat-thinking text-sm text-[#7C9B88]">
              {plan && (
                <div className="mb-3 rounded-md border border-[#294536] bg-[#0B110E] p-3 text-left">
                  <p className="mb-2 text-[#E8FFF0]">{plan.explanation}</p>
                  {plan.plan.map((step) => (
                    <div key={step.step} className="flex gap-2 py-0.5">
                      <span
                        className={
                          step.status === "completed"
                            ? "text-[#39FF88]"
                            : step.status === "inProgress"
                              ? "text-[#A3FF12]"
                              : "text-[#7C9B88]"
                        }
                      >
                        {step.status === "completed"
                          ? "✓"
                          : step.status === "inProgress"
                            ? "•"
                            : "○"}
                      </span>
                      <span>{step.step}</span>
                    </div>
                  ))}
                </div>
              )}
              {streamingEntries
                .filter((entry) => !messages.some((saved) => saved.id === entry.id))
                .map((entry) =>
                  entry.tool ? (
                    <ChatToolActivity key={entry.id} tool={entry.tool} />
                  ) : (
                    <article key={entry.id} className="ios-chat-assistant">
                      <div className="ios-chat-streaming-text text-[#E8FFF0]">{entry.body}</div>
                      <AppliedDiffs changes={entry.appliedDiffs ?? []} />
                    </article>
                  ),
                )}
              <span className="inline-flex items-center gap-2">
                <LoaderCircle size={14} className="animate-spin" /> {status || "Thinking…"}
              </span>
            </div>
          )}
        </div>
      </div>
      {(agentInput || agentApproval || variablePrompt) && (
        <div className="min-h-16 max-h-[45%] shrink overflow-y-auto px-3 pb-2">
          <div className="mx-auto w-full max-w-[960px] space-y-2 rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.18)]">
            {agentInput && (
              <TaskQuestion
                key={agentInput.requestId}
                input={agentInput}
                onSubmit={onAnswerInput}
                onCancel={onCancelInput}
              />
            )}
            {agentApproval && (
              <TaskApproval
                approval={agentApproval}
                responding={approvalResponding}
                onRespond={onRespondApproval}
              />
            )}
            {variablePrompt && (
              <PlaybookQuestion
                key={variablePrompt.id}
                playbook={variablePrompt}
                onSubmit={onSubmitPlaybookValues}
                onCancel={onCancelPlaybook}
              />
            )}
          </div>
        </div>
      )}
      <div
        className={`ios-chat-composer-wrap z-10 flex shrink flex-col overflow-y-auto ${manualMessages.length ? "min-h-[216px]" : "min-h-24"} ${emptyCenteredChat ? "absolute inset-x-0 top-1/2 -translate-y-1/2" : "relative"}`}
      >
        {emptyCenteredChat && (
          <>
            <h1 className="mb-1 text-center text-[28px] font-bold tracking-tight text-[#E8FFF0]">
              What's next?
            </h1>
            <p className="mb-4 text-center text-sm text-[#7C9B88]">
              Tip: Use Plan mode first for better results, or start iterating on your idea right
              away.
            </p>
          </>
        )}
        {taskMode && error && (
          <div
            role="alert"
            className="ios-error-callout mx-auto mb-3 flex w-full max-w-[960px] items-start gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium"
          >
            <CircleAlert size={17} className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1 break-words">{error}</span>
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Dismiss error"
              className="grid size-6 shrink-0 place-items-center rounded hover:bg-black/5"
            >
              <X size={15} />
            </button>
          </div>
        )}
        {taskMode &&
          taskSelected &&
          taskLocation === "worktree" &&
          !taskLocationLocked &&
          !taskStartSelected(taskWorktreeStart) && (
            <p className="mx-auto mb-2 w-full max-w-[960px] px-3 text-xs text-[#7C9B88]">
              Choose a start branch or the current workspace in Details before sending.
            </p>
          )}
        {pipeline && (
          <div
            className="pipeline-run-card mx-auto mb-2 w-full max-w-[960px]"
            aria-label="Running pipeline"
          >
            <Route size={17} />
            <div className="min-w-0 flex-1">
              <strong>{pipeline.title}</strong>
              <p>
                Step {pipeline.stepIndex + 1} of {pipeline.stepCount} · {pipeline.stepTitle}
              </p>
              <p>
                {queuePaused
                  ? running
                    ? "Pausing after this response"
                    : "Paused · resume to retry or continue"
                  : running
                    ? "Running"
                    : "Starting…"}{" "}
                · Message {pipeline.position + 1} of {pipeline.total}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={onStopPipeline}>
              <Square size={13} /> Stop
            </Button>
            <Button variant="ghost" size="sm" onClick={queuePaused ? onResumeQueue : onPauseQueue}>
              {queuePaused ? <Play size={13} /> : <Pause size={13} />}
              {queuePaused ? "Resume" : "Pause"}
            </Button>
          </div>
        )}
        {queuePaused && !pipeline && !manualMessages.length && (
          <div className="ios-chat-stack mx-auto mb-1 w-full max-w-[960px] px-4" role="status">
            <div className="ios-chat-stack-item flex items-center gap-2 rounded-[18px] border px-4 py-3 text-sm">
              <span className="min-w-0 flex-1">Queue paused</span>
              <button type="button" onClick={onResumeQueue} className="ios-chat-stack-action">
                Resume
              </button>
            </div>
          </div>
        )}
        {!!manualMessages.length && (
          <div
            className="ios-chat-stack mx-auto mb-1 min-h-10 max-h-[35vh] w-full max-w-[960px] shrink space-y-1 overflow-y-auto px-4 pb-1"
            aria-label="Queued messages"
          >
            {manualMessages.map((item, index) => (
              <div
                key={item.id}
                className="ios-chat-stack-item flex items-center gap-2 rounded-[18px] border px-4 py-3 text-sm"
              >
                <ListTodo size={15} className="shrink-0 opacity-60" />
                <span className="min-w-0 flex-1 truncate" title={item.body}>
                  {item.body ||
                    `${item.context.attachments.length} attachment${item.context.attachments.length === 1 ? "" : "s"}`}
                </span>
                {item.context.attachments.length > 0 && (
                  <span className="shrink-0 text-xs opacity-60">
                    +{item.context.attachments.length}
                  </span>
                )}
                {running
                  ? canSteerQueued && (
                      <button
                        type="button"
                        onClick={() => onSteerQueued(item.id)}
                        className="ios-chat-stack-action"
                        title="Send into the current response"
                      >
                        <CornerDownRight size={15} /> Steer
                      </button>
                    )
                  : index === 0 &&
                    !pipeline && (
                      <button
                        type="button"
                        onClick={onResumeQueue}
                        className="ios-chat-stack-action"
                      >
                        {queuePaused ? "Resume" : "Send now"}
                      </button>
                    )}
                <button
                  type="button"
                  onClick={() => onDeleteQueued(item.id)}
                  className="ios-chat-stack-icon"
                  aria-label="Delete queued message"
                  title="Delete queued message"
                >
                  <Trash2 size={15} />
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className="ios-chat-stack-icon"
                    aria-label="More queued message actions"
                  >
                    <Ellipsis size={16} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() => {
                        setEditingQueued(item);
                        setQueuedEditDraft(item.body);
                      }}
                    >
                      <Pencil size={14} /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={index === 0 || !!pipeline}
                      onClick={() => onMoveQueued(item.id, -1)}
                    >
                      <ArrowUp size={14} /> Move up
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={index === manualMessages.length - 1}
                      onClick={() => onMoveQueued(item.id, 1)}
                    >
                      <ArrowDown size={14} /> Move down
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </div>
        )}
        {!voice.busy && autoSendError && (
          <p role="status" className="ios-chat-voice-notice mx-auto w-full max-w-[960px]">
            {autoSendError}
          </p>
        )}
        <div
          className={`ios-chat-composer mx-auto w-full max-w-[960px] shrink-0 ${voice.busy ? "ios-chat-composer-recording" : ""} ${dragging ? "ios-chat-composer-dropping" : ""}`}
        >
          {voice.error}
          {voice.bar}
          <div hidden={voice.busy}>
            <ChatUploads images={images} removable onRemove={onRemoveImage} />
            <ChatAssetNames
              attachments={taskAssets
                .filter((asset) => selectedAssetIdSet.has(asset.id))
                .map((asset) => ({
                  kind: "taskAsset",
                  id: asset.id,
                  name: asset.name,
                  image: asset.image,
                }))}
            />
            <Textarea
              ref={draftField}
              value={composerDraft}
              onChange={(event) => setComposerDraft(event.currentTarget.value)}
              onBlur={() => onDraftChange(composerDraft)}
              onPaste={(event) => {
                const image = Array.from(event.clipboardData.files).find((file) =>
                  file.type.startsWith("image/"),
                );
                if (!image) return;
                event.preventDefault();
                onPasteImage(image);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  if (canSend) void send();
                }
              }}
              disabled={sendPending || !!variablePrompt || (taskMode && !taskSelected)}
              placeholder={
                comparison?.files.length
                  ? "Ask about the current context…"
                  : "Describe the change you want to make…"
              }
              aria-label="Review Agent message"
              className="ios-chat-textarea w-full resize-none border-0 bg-transparent text-sm leading-5 text-[#E8FFF0] shadow-none placeholder:text-[#7C9B88] disabled:opacity-50"
            />
            <div className="flex min-w-0 items-center gap-2">
              <Popover
                open={addMenuOpen}
                onOpenChange={(open) => {
                  setAddMenuOpen(open);
                  setAddMenuPage("main");
                }}
              >
                <PopoverTrigger
                  disabled={sendPending}
                  className="ios-chat-add-image"
                  aria-label="Add to chat"
                  title="Add to chat"
                >
                  <Plus size={14} />
                </PopoverTrigger>
                <PopoverContent
                  side="top"
                  align="start"
                  className="w-72 overflow-hidden border border-[#294536] bg-[#111A15] p-1.5 shadow-2xl shadow-black/60"
                >
                  <PopoverTitle className="sr-only">Add to chat</PopoverTitle>
                  {addMenuPage === "main" ? (
                    <>
                      <button
                        type="button"
                        disabled={!comparison || sendPending || (taskMode && !taskSelected)}
                        onClick={() => {
                          setAddMenuOpen(false);
                          void open({ multiple: true })
                            .then((paths) => {
                              if (Array.isArray(paths)) onAddFiles(paths);
                              else if (paths) onAddFiles([paths]);
                            })
                            .catch(console.error);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#183522] disabled:opacity-40"
                      >
                        <FileText size={15} className="text-[#7C9B88]" />
                        <span className="flex-1">File</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddMenuPage("playbooks")}
                        className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#183522]"
                      >
                        <Blocks size={15} className="text-[#7C9B88]" />
                        <span className="flex-1">Playbook</span>
                        <ChevronRight size={14} className="text-[#7C9B88]" />
                      </button>
                      {taskMode && (
                        <button
                          type="button"
                          onClick={() => setAddMenuPage("pipelines")}
                          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#183522]"
                        >
                          <Route size={15} className="text-[#7C9B88]" />
                          <span className="flex-1">Pipeline</span>
                          <ChevronRight size={14} className="text-[#7C9B88]" />
                        </button>
                      )}
                      {taskMode && (
                        <button
                          type="button"
                          disabled={!taskSelected || !taskAssets.length}
                          onClick={() => setAddMenuPage("assets")}
                          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#183522] disabled:opacity-40"
                        >
                          <Folder size={15} className="text-[#7C9B88]" />
                          <span className="flex-1">Assets</span>
                          {selectedAssetIds.length > 0 && (
                            <span className="text-xs text-[#7C9B88]">
                              {selectedAssetIds.length}
                            </span>
                          )}
                          <ChevronRight size={14} className="text-[#7C9B88]" />
                        </button>
                      )}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={mode === "plan"}
                        disabled={running || (taskMode && !taskSelected)}
                        onClick={() => {
                          onModeChange(mode === "plan" ? "default" : "plan");
                          setAddMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#183522] disabled:opacity-40"
                      >
                        <ListTodo size={15} className="text-[#7C9B88]" />
                        <span className="flex-1">Plan</span>
                        <span className="text-xs text-[#7C9B88]">
                          {mode === "plan" ? "On" : "Off"}
                        </span>
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={goalSettings.enabled}
                        disabled={running || (taskMode && !taskSelected)}
                        onClick={() => {
                          onGoalSettingsChange({ ...goalSettings, enabled: !goalSettings.enabled });
                          setAddMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#183522] disabled:opacity-40"
                      >
                        <span>Goal</span>
                        <span className="text-xs text-[#7C9B88]">
                          {goalSettings.enabled ? "On" : "Off"}
                        </span>
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Work until complete"
                        aria-checked={!!verifyCompletion}
                        disabled={
                          running || (taskMode ? !taskSelected : !comparison) || mode === "plan"
                        }
                        onClick={() => {
                          onVerifyCompletionChange?.(!verifyCompletion);
                          setAddMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#183522] disabled:opacity-40"
                      >
                        <span>
                          Work until complete
                          <span className="block text-xs text-[#7C9B88]">
                            Shares request and result excerpts with OpenRouter and Jev.
                          </span>
                        </span>
                        <span className="text-xs text-[#7C9B88]">
                          {verifyCompletion ? "On" : "Off"}
                        </span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setAddMenuPage("main")}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-xs text-[#7C9B88] hover:bg-[#183522]"
                      >
                        <ChevronLeft size={14} />{" "}
                        {addMenuPage === "playbooks"
                          ? "Playbooks"
                          : addMenuPage === "pipelines"
                            ? "Pipelines"
                            : "Assets"}
                      </button>
                      {addMenuPage === "pipelines" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setAddMenuOpen(false);
                              onManagePipelines();
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium hover:bg-[#183522]"
                          >
                            <Settings size={13} /> Manage pipelines
                          </button>
                          <div className="max-h-72 overflow-y-auto">
                            {pipelines.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                aria-label={`Start pipeline ${p.title || "Untitled pipeline"}`}
                                title={pipelineError(p, agents) ?? `Start ${p.title}`}
                                disabled={!canRunPipeline || !!pipelineError(p, agents)}
                                onClick={() => {
                                  setAddMenuOpen(false);
                                  onRunPipeline(p);
                                }}
                                className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-[#183522] disabled:opacity-40"
                              >
                                <Route size={14} className="mt-0.5 shrink-0" />
                                <span className="min-w-0">
                                  <span className="block truncate text-xs font-medium">
                                    {p.title || "Untitled pipeline"}
                                  </span>
                                  <span className="mt-0.5 block text-[10px] text-[#7C9B88]">
                                    {pipelineError(p, agents)
                                      ? "Draft · finish in Settings"
                                      : `${p.steps.length} steps · ${p.description || "Run in this task"}`}
                                  </span>
                                </span>
                              </button>
                            ))}
                            {!pipelines.length && (
                              <p className="px-3 py-5 text-center text-xs text-[#7C9B88]">
                                Create your first pipeline in Settings.
                              </p>
                            )}
                          </div>
                          {!canRunPipeline && (
                            <p className="px-3 py-2 text-[10px] text-[#7C9B88]">
                              Choose an idle task with an empty queue to start a pipeline.
                            </p>
                          )}
                        </>
                      ) : addMenuPage === "playbooks" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setAddMenuOpen(false);
                              onManagePlaybooks();
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-bold hover:bg-[#183522]"
                          >
                            <Settings size={13} className="text-[#7C9B88]" /> Manage playbooks
                          </button>
                          <div className="max-h-72 overflow-y-auto">
                            {playbooks.map((playbook) => (
                              <button
                                key={playbook.id}
                                type="button"
                                disabled={
                                  !canRunPlaybooks ||
                                  !!variablePrompt ||
                                  (taskMode && !taskSelected)
                                }
                                onClick={() => {
                                  setAddMenuOpen(false);
                                  onRunPlaybook(playbook);
                                }}
                                className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-[#183522] disabled:opacity-40"
                              >
                                <Blocks size={14} className="mt-0.5 shrink-0 text-[#A3FF12]" />
                                <span className="min-w-0">
                                  <span className="block truncate text-xs font-bold text-[#E8FFF0]">
                                    {playbook.title}
                                  </span>
                                  <span className="mt-0.5 block truncate text-[10px] text-[#7C9B88]">
                                    {playbook.description || "Custom Agent Chat prompt"}
                                  </span>
                                </span>
                              </button>
                            ))}
                            {!playbooks.length && (
                              <p className="px-3 py-5 text-center text-xs text-[#7C9B88]">
                                No saved playbooks
                              </p>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="max-h-64 overflow-y-auto">
                          {taskAssets.map((asset) => (
                            <button
                              key={asset.id}
                              type="button"
                              role="checkbox"
                              aria-checked={selectedAssetIdSet.has(asset.id)}
                              onClick={() => onToggleTaskAsset?.(asset.id)}
                              className="model-picker-item flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm"
                            >
                              <span className="grid size-4 shrink-0 place-items-center">
                                {selectedAssetIdSet.has(asset.id) && <Check size={14} />}
                              </span>
                              <span className="truncate">{asset.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </PopoverContent>
              </Popover>
              <div className="ios-chat-controls">
                <Popover open={configOpen} onOpenChange={setConfigOpen}>
                  <PopoverTrigger
                    className="ios-chat-config-trigger"
                    aria-label="Model and effort"
                    title={modelsLoaded ? (configurationError ?? undefined) : undefined}
                  >
                    <strong className="truncate font-medium">
                      {chatModelLabel(model, models)}
                    </strong>{" "}
                    <span className="truncate">{effort[0].toUpperCase() + effort.slice(1)}</span>
                    <ChevronDown size={14} />
                    {modelsLoaded && configurationError && (
                      <span className="text-[#FB7185]">!</span>
                    )}
                  </PopoverTrigger>
                  <PopoverContent side="top" align="start" className="ios-chat-config-popover">
                    <PopoverTitle className="sr-only">Model and effort</PopoverTitle>
                    <div className="ios-chat-config-row">
                      <span className="inline-flex items-center gap-2">
                        Model
                        {modelsStatus === "Loading models…" && (
                          <LoaderCircle
                            size={13}
                            className="animate-spin text-[#7C9B88]"
                            aria-label="Loading models"
                          />
                        )}
                        {!taskMode && (
                          <button
                            type="button"
                            onClick={() => setShowDebug((visible) => !visible)}
                            className="text-[#7C9B88] hover:text-[#2B2B2B]"
                            aria-label="Toggle App Server model debug"
                            title="Show App Server model"
                          >
                            <Info size={13} />
                          </button>
                        )}
                      </span>
                      <ModelPicker
                        value={model}
                        models={models}
                        onChange={onModelChange}
                        className="ios-chat-config-select"
                        ariaLabel="Model"
                      />
                    </div>
                    {availableFavoriteModels.length > 0 && (
                      <div className="ios-chat-config-favorites" aria-label="Favorite models">
                        <p>Favorites</p>
                        <div>
                          {availableFavoriteModels.map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => {
                                onModelChange(id);
                                setConfigOpen(false);
                              }}
                              aria-current={model === id ? "true" : undefined}
                              title={chatModelLabel(id, models)}
                            >
                              <span>{chatModelLabel(id, models)}</span>
                              {model === id && <Check size={14} />}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {modelsStatus && modelsStatus !== "Loading models…" && (
                      <p role="status" className="text-xs text-[#7C9B88]">
                        {modelsStatus}
                      </p>
                    )}
                    {!taskMode && showDebug && (
                      <p className="px-1 text-xs text-[#7C9B88]">
                        App Server:{" "}
                        {serverModel ? chatModelLabel(serverModel, models) : "No turn started"}
                      </p>
                    )}
                    <div className="ios-chat-config-row">
                      Effort
                      <Select
                        value={effort}
                        onValueChange={(value) => {
                          if (value) onEffortChange(value as ChatEffort);
                        }}
                      >
                        <SelectTrigger className="ios-chat-config-select" aria-label="Effort">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent side="right" className="ios-select-content">
                          {modelEfforts(model, models).map((value) => (
                            <SelectItem key={value} value={value}>
                              {value[0].toUpperCase() + value.slice(1)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {configurationError && (
                      <p role="status" className="text-xs text-[#FB7185]">
                        {configurationError}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onResetConfig();
                        setConfigOpen(false);
                      }}
                      className="ios-chat-config-reset"
                    >
                      <span>Reset to default</span>
                      <RotateCcw size={15} />
                    </button>
                  </PopoverContent>
                </Popover>
                <Popover open={agentMenuOpen} onOpenChange={setAgentMenuOpen}>
                  <PopoverTrigger
                    className="ios-chat-config-trigger max-w-[200px]"
                    aria-label="Agent role"
                    disabled={
                      !!pipeline ||
                      running ||
                      sendPending ||
                      !comparison ||
                      (taskMode && !taskSelected)
                    }
                  >
                    <span className="truncate">{chatAgent?.title ?? "None"}</span>
                    <ChevronDown size={14} className="shrink-0" />
                  </PopoverTrigger>
                  <PopoverContent
                    side="top"
                    align="start"
                    className="w-72 overflow-hidden border border-[#294536] bg-[#111A15] p-1.5 shadow-2xl shadow-black/60"
                  >
                    <PopoverTitle className="px-2 py-2 text-xs font-bold text-[#7C9B88]">
                      Agents
                    </PopoverTitle>
                    <button
                      type="button"
                      onClick={() => {
                        setAgentMenuOpen(false);
                        onManageAgents();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-bold hover:bg-[#183522]"
                    >
                      <Settings size={13} className="text-[#7C9B88]" /> Manage agents
                    </button>
                    <div className="max-h-72 overflow-y-auto">
                      <button
                        type="button"
                        aria-pressed={!chatAgent}
                        onClick={() => {
                          setAgentMenuOpen(false);
                          onAgentChange(null);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-bold text-[#E8FFF0] hover:bg-[#183522]"
                      >
                        <X size={14} className="shrink-0 text-[#7C9B88]" />
                        <span className="flex-1">None</span>
                        {!chatAgent && <Check size={14} className="shrink-0" />}
                      </button>
                      {agents.map((agent) => (
                        <button
                          key={agent.id}
                          type="button"
                          aria-pressed={JSON.stringify(chatAgent) === JSON.stringify(agent)}
                          onClick={() => {
                            setAgentMenuOpen(false);
                            onAgentChange(agent);
                          }}
                          className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-[#183522]"
                        >
                          <Bot size={14} className="mt-0.5 shrink-0 text-[#A3FF12]" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-bold text-[#E8FFF0]">
                              {agent.title}
                            </span>
                            <span className="mt-0.5 block truncate text-[10px] text-[#7C9B88]">
                              {agent.prompt}
                            </span>
                          </span>
                          {JSON.stringify(chatAgent) === JSON.stringify(agent) && (
                            <Check size={14} className="mt-0.5 shrink-0" />
                          )}
                        </button>
                      ))}
                    </div>
                    <p className="px-2.5 pb-1 text-[10px] text-[#7C9B88]">
                      Switching starts a new chat.
                    </p>
                  </PopoverContent>
                </Popover>
                {mode === "plan" && (
                  <button
                    type="button"
                    className="ios-chat-plan-toggle"
                    aria-label="Disable Plan mode"
                    aria-pressed="true"
                    title="Disable Plan mode"
                    disabled={running || (taskMode && !taskSelected)}
                    onClick={() => onModeChange("default")}
                  >
                    Plan <span>On</span>
                  </button>
                )}
                {goalSettings.enabled && (
                  <ChatGoalSettings
                    value={goalSettings}
                    disabled={running || (taskMode && !taskSelected)}
                    onChange={onGoalSettingsChange}
                  />
                )}
                {verifyCompletion && mode !== "plan" && (
                  <span
                    className="text-xs text-[#7C9B88]"
                    title="Jev checks the request and result via OpenRouter and its model provider. Charges may apply."
                  >
                    Jev · Auto-continue
                  </span>
                )}
              </div>
              {voice.recordButton}
              {running ? (
                <>
                  <button
                    type="button"
                    disabled={!canSend}
                    onClick={send}
                    className="accent-button ml-auto !size-[30px] shrink-0 !p-0 disabled:opacity-40"
                    aria-label="Queue Review Agent message"
                    title="Queue message"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={onCancel}
                    disabled={status === "Stopping…" || status === "Starting…"}
                    className="grid size-[30px] shrink-0 place-items-center rounded-lg border border-[#a74458] bg-[#5a1e2a] text-[#FFB5BF] hover:bg-[#702536] disabled:opacity-50"
                    aria-label="Stop Review Agent response"
                    title="Stop Review Agent response"
                  >
                    <Square size={14} />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={send}
                  className="accent-button ml-auto !size-[30px] shrink-0 !p-0 disabled:opacity-40"
                  aria-label="Send Review Agent message"
                >
                  <ArrowUp size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <Dialog
        open={!!editingQueued}
        onOpenChange={(open) => {
          if (!open) setEditingQueued(null);
        }}
      >
        <DialogContent className="ios-sheet w-[min(480px,94vw)] border border-[#294536] bg-[#111A15] p-5">
          <DialogTitle>Edit queued message</DialogTitle>
          <DialogDescription>Changes apply before this message is sent.</DialogDescription>
          <Textarea
            value={queuedEditDraft}
            onChange={(event) => setQueuedEditDraft(event.currentTarget.value)}
            maxLength={taskMode ? undefined : 20_000}
            rows={5}
            className="mt-4"
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditingQueued(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={
                !queuedEditDraft.trim() &&
                !editingQueued?.context.attachments.some(
                  (attachment) => isChatUpload(attachment) || attachment.kind === "taskAsset",
                )
              }
              onClick={() => {
                if (editingQueued) onEditQueued(editingQueued.id, queuedEditDraft);
                setEditingQueued(null);
              }}
            >
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <FileReferenceDialog
        reference={fileReference}
        compareRef={comparison?.mode === "branch" ? comparison.compareRef : null}
        onClose={() => setFileReference(null)}
      />
    </aside>
  );
}

type TerminalOutput = { sessionId: string; data: number[] };
type TerminalExit = { sessionId: string; exitCode: number; signal: string | null };

function TerminalPanel({
  rootPath,
  taskId,
  visible,
  onClose,
}: {
  rootPath: string;
  taskId?: string;
  visible: boolean;
  onClose: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<XtermTerminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const sessionRef = useRef<string | null>(null);
  const activeRef = useRef(false);
  const readyRef = useRef(false);
  const visibleRef = useRef(visible);
  const startRef = useRef<() => void>(() => {});

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let unlistenOutput: (() => void) | undefined;
    let unlistenExit: (() => void) | undefined;
    const theme = () => {
      const styles = getComputedStyle(document.documentElement);
      return {
        background: styles.getPropertyValue("--ios-grouped-background").trim(),
        foreground: styles.getPropertyValue("--ios-label").trim(),
        cursor: styles.getPropertyValue("--ios-label").trim(),
        selectionBackground: styles.getPropertyValue("--ios-fill-strong").trim(),
      };
    };
    const terminal = new XtermTerminal({
      cursorBlink: true,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 12,
      minimumContrastRatio: 7,
      scrollback: 10_000,
      theme: theme(),
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(host);
    terminalRef.current = terminal;
    fitRef.current = fit;

    let inputQueue = Promise.resolve();
    const sendInput = (data: Uint8Array) => {
      const sessionId = sessionRef.current;
      if (!sessionId || !activeRef.current) return;
      inputQueue = inputQueue
        .then(() => invoke("write_terminal", { sessionId, data: [...data] }))
        .then(() => undefined)
        .catch(() => undefined);
    };
    const input = terminal.onData((data) => sendInput(new TextEncoder().encode(data)));
    const binary = terminal.onBinary((data) =>
      sendInput(Uint8Array.from([...data], (value) => value.charCodeAt(0))),
    );
    const resize = terminal.onResize(({ rows, cols }) => {
      const sessionId = sessionRef.current;
      if (sessionId && activeRef.current)
        void invoke("resize_terminal", { sessionId, rows, cols }).catch(() => {});
    });
    const appearance = window.matchMedia("(prefers-color-scheme: dark)");
    const updateTheme = () => {
      terminal.options.theme = theme();
    };
    appearance.addEventListener("change", updateTheme);
    const start = () => {
      if (disposed || !readyRef.current || activeRef.current) return;
      terminal.reset();
      fit.fit();
      const sessionId = crypto.randomUUID();
      sessionRef.current = sessionId;
      activeRef.current = true;
      void invoke("start_terminal", { sessionId, rows: terminal.rows, cols: terminal.cols, taskId })
        .then(() => {
          if (disposed) void invoke("stop_terminal", { sessionId }).catch(() => {});
        })
        .catch((reason) => {
          if (sessionRef.current !== sessionId) return;
          activeRef.current = false;
          sessionRef.current = null;
          terminal.writeln(`\r\n[Cannot start terminal: ${message(reason)}]`);
        });
    };
    startRef.current = start;

    void Promise.all([
      listen<TerminalOutput>("terminal-output", (event) => {
        if (event.payload.sessionId === sessionRef.current)
          terminal.write(new Uint8Array(event.payload.data));
      }),
      listen<TerminalExit>("terminal-exit", (event) => {
        if (event.payload.sessionId !== sessionRef.current) return;
        activeRef.current = false;
        sessionRef.current = null;
        terminal.writeln(
          `\r\n[Terminal exited${event.payload.signal ? `: ${event.payload.signal}` : ` with code ${event.payload.exitCode}`}]`,
        );
      }),
    ]).then(([stopOutput, stopExit]) => {
      if (disposed) {
        stopOutput();
        stopExit();
        return;
      }
      unlistenOutput = stopOutput;
      unlistenExit = stopExit;
      readyRef.current = true;
      if (visibleRef.current) start();
    });

    const observer = new ResizeObserver(() => {
      if (visibleRef.current) fit.fit();
    });
    observer.observe(host);
    return () => {
      disposed = true;
      readyRef.current = false;
      observer.disconnect();
      appearance.removeEventListener("change", updateTheme);
      input.dispose();
      binary.dispose();
      resize.dispose();
      unlistenOutput?.();
      unlistenExit?.();
      const sessionId = sessionRef.current;
      sessionRef.current = null;
      activeRef.current = false;
      if (sessionId) void invoke("stop_terminal", { sessionId }).catch(() => {});
      terminal.dispose();
      terminalRef.current = null;
      fitRef.current = null;
    };
  }, [rootPath, taskId]);

  useEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => {
      fitRef.current?.fit();
      startRef.current();
      terminalRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  return (
    <section
      className={`ios-terminal-panel flex h-[clamp(180px,32vh,300px)] shrink-0 flex-col border-t border-[#294536] bg-[#0B110E] p-2 ${visible ? "" : "hidden"}`}
      aria-label={taskId ? "Task worktree terminal" : "Repository terminal"}
    >
      <div className="flex shrink-0 items-center justify-between pb-1 text-xs text-[#7C9B88]">
        <span>Terminal</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close terminal session"
          title="End this terminal session and its running commands"
          className="quiet-button grid size-6 place-items-center"
        >
          <X size={14} />
        </button>
      </div>
      <div ref={hostRef} className="min-h-0 flex-1" />
    </section>
  );
}

function TaskDescriptionImage({
  src,
  alt,
  width,
  height,
  preview,
}: Pick<ComponentProps<"img">, "src" | "alt" | "width" | "height"> & {
  preview?: (source: string) => Promise<string>;
}) {
  const [resolved, setResolved] = useState(src);
  useEffect(() => {
    let active = true;
    void (src && preview ? preview(src) : Promise.resolve(src)).then((result) => {
      if (active) setResolved(result);
    });
    return () => {
      active = false;
    };
  }, [src, preview]);
  return <img src={resolved || undefined} alt={alt ?? ""} width={width} height={height} />;
}

function TaskDescriptionEditor({
  value,
  onChange,
  github,
}: {
  value: string;
  onChange: (value: string) => void;
  github?: GitHubLink;
}) {
  const [imageError, setImageError] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const [overlayContainer, setOverlayContainer] = useState<HTMLDivElement | null>(null);
  const attachContainer = useCallback((element: HTMLDivElement | null) => {
    containerRef.current = element;
    setOverlayContainer(element);
  }, []);
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const draftRef = useRef(value);
  const dirtyRef = useRef(false);
  const editingRef = useRef(false);
  const latestRef = useRef({ value, onChange });
  useLayoutEffect(() => {
    latestRef.current = { value, onChange };
  });
  const change = useCallback((next: string) => {
    draftRef.current = next;
    dirtyRef.current = next !== latestRef.current.value;
    setDraft(next);
  }, []);
  const flush = useCallback(() => {
    if (!dirtyRef.current) return;
    // The local draft wins over external edits received during this editing session.
    latestRef.current.onChange(draftRef.current);
    dirtyRef.current = false;
  }, []);
  const acceptExternal = useCallback(() => {
    if (editingRef.current || dirtyRef.current || draftRef.current === latestRef.current.value)
      return;
    const form = containerRef.current?.closest<HTMLElement>(".task-details-form");
    const top = form?.scrollTop;
    draftRef.current = latestRef.current.value;
    setDraft(draftRef.current);
    // Importing an external description scrolls the Markdown editor back to its selection.
    const frame = requestAnimationFrame(() => {
      if (form && top !== undefined) form.scrollTop = top;
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useLayoutEffect(() => acceptExternal(), [value, acceptExternal]);
  useEffect(() => {
    const save = () => flushSync(flush);
    window.addEventListener("beforeunload", save);
    window.addEventListener("flush-task-fields", save);
    return () => {
      window.removeEventListener("beforeunload", save);
      window.removeEventListener("flush-task-fields", save);
      flush();
    };
  }, [flush]);
  const imagePreviewHandler = useMemo(() => {
    if (!github) return undefined;
    const previews = new Map<string, Promise<string>>();
    return (source: string) => {
      if (!previews.has(source))
        previews.set(
          source,
          previewGitHubImage(source, github).catch((error) => {
            setImageError(message(error));
            return source;
          }),
        );
      return previews.get(source)!;
    };
  }, [github]);
  const descriptionComponents = useMemo<Components>(
    () => ({
      a: ({ href, children }) => <ExternalLink href={href}>{children}</ExternalLink>,
      img: ({ src, alt, width, height }) => (
        <TaskDescriptionImage
          src={src}
          alt={alt}
          width={width}
          height={height}
          preview={imagePreviewHandler}
        />
      ),
      li: ({ node, children, ...props }) => {
        const items = Children.toArray(children);
        const firstIndex = items.findIndex(
          (item) => typeof item !== "string" || item.trim() !== "",
        );
        const first = items[firstIndex];
        const paragraph =
          isValidElement<{ children: ReactNode }>(first) && first.type === "p" ? first : null;
        const paragraphItems = paragraph ? Children.toArray(paragraph.props.children) : [];
        const checkbox = paragraph ? paragraphItems[0] : first;
        const offset = node?.position?.start.offset;
        if (
          typeof offset !== "number" ||
          !isValidElement<{ checked?: boolean }>(checkbox) ||
          checkbox.type !== "input"
        )
          return <li {...props}>{children}</li>;
        const onToggle = () => {
          const next = toggleTaskCommentCheckbox(draftRef.current, offset);
          draftRef.current = next;
          setDraft(next);
          latestRef.current.onChange(next);
        };
        const toggle = (
          <input
            key={checkbox.key}
            type="checkbox"
            checked={Boolean(checkbox.props.checked)}
            aria-label="Toggle description checklist item"
            onChange={onToggle}
          />
        );
        if (paragraph) {
          paragraphItems[0] = toggle;
          items[firstIndex] = cloneElement(paragraph, undefined, paragraphItems);
        } else {
          items[firstIndex] = toggle;
        }
        return <li {...props}>{items}</li>;
      },
    }),
    [imagePreviewHandler],
  );
  const startEditing = () => {
    editingRef.current = true;
    setEditing(true);
    requestAnimationFrame(() =>
      containerRef.current
        ?.querySelector<HTMLElement>('[contenteditable="true"], textarea')
        ?.focus(),
    );
  };
  const finishEditing = () => {
    editingRef.current = false;
    if (dirtyRef.current) flush();
    else acceptExternal();
    setEditing(false);
  };
  return (
    <div
      ref={attachContainer}
      className="task-details-control task-description-editor min-w-0"
      role="group"
      aria-label="Issue description"
      onBlurCapture={(event) => {
        if (editing && !event.currentTarget.contains(event.relatedTarget)) finishEditing();
      }}
    >
      {editing ? (
        <>
          <Suspense
            fallback={
              <div role="status" className="text-sm text-[#7C9B88]">
                Loading editor…
              </div>
            }
          >
            <MarkdownEditor
              value={draft}
              onChange={change}
              imagePreviewHandler={imagePreviewHandler}
              overlayContainer={overlayContainer}
              placeholder="What needs to be done?"
              contentClassName="chat-markdown task-description-content"
              maxLength={20_000}
            />
          </Suspense>
          <div className="flex justify-end">
            <button
              type="button"
              aria-label="Save description"
              onClick={finishEditing}
              className="quiet-button px-3 py-1 text-xs"
            >
              Save
            </button>
          </div>
        </>
      ) : (
        <div
          className="chat-markdown task-description-content"
          role="group"
          aria-label="Description"
          title="Double-click to edit"
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest("a, button, input")) startEditing();
          }}
        >
          <button
            type="button"
            className="quiet-button sr-only focus:not-sr-only"
            onClick={startEditing}
          >
            Edit description
          </button>
          {draft ? (
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[taskDescriptionImages]}
              urlTransform={taskDescriptionUrl}
              components={descriptionComponents}
            >
              {draft}
            </ReactMarkdown>
          ) : (
            <span className="text-[#7C9B88]">What needs to be done?</span>
          )}
        </div>
      )}
      {imageError && (
        <p role="alert" className="mt-2 text-xs text-[#FB7185]">
          Could not load a GitHub image: {imageError}
        </p>
      )}
    </div>
  );
}

function TaskTextField({
  value,
  onChange,
  multiline,
  type,
  linkLabel,
  ...props
}: Pick<
  ComponentProps<typeof Input>,
  "id" | "aria-label" | "className" | "maxLength" | "disabled" | "type"
> & { value: string; onChange: (value: string) => void; multiline?: boolean; linkLabel?: string }) {
  const [draft, change, flush] = useTaskFieldDraft(value, onChange);
  const [linkError, setLinkError] = useState("");
  const input = multiline ? (
    <Textarea
      {...props}
      value={draft}
      onChange={(event) => change(event.currentTarget.value)}
      onBlur={flush}
      rows={3}
    />
  ) : (
    <Input
      {...props}
      type={type}
      value={draft}
      onChange={(event) => change(event.currentTarget.value)}
      onBlur={flush}
    />
  );
  if (!linkLabel) return input;
  const url = taskCustomFieldUrl(draft);
  return (
    <div>
      <div className="flex gap-2">
        {input}
        <button
          type="button"
          disabled={!url}
          title={url ? `Open ${linkLabel} in browser` : "Enter a full http:// or https:// URL"}
          aria-label={`Open ${linkLabel} in browser`}
          onClick={() => {
            if (!url) return;
            setLinkError("");
            void openUrl(url).catch((reason) =>
              setLinkError(`Could not open ${linkLabel}: ${message(reason)}`),
            );
          }}
          className="grid size-10 shrink-0 place-items-center bg-transparent text-[var(--ios-label)] hover:text-[var(--ios-tint)] focus-visible:outline-2 focus-visible:outline-[var(--ios-tint)] disabled:opacity-40"
        >
          <ExternalLinkIcon size={16} />
        </button>
      </div>
      {linkError && (
        <p role="alert" className="mt-2 text-xs text-[#FB7185]">
          {linkError}
        </p>
      )}
    </div>
  );
}

function TaskDetailsTitleInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [edit, setEdit] = useState<{ source: string; draft: string } | null>(null);
  if (edit && edit.source !== value) setEdit(null);
  const draft = edit?.source === value ? edit.draft : value;
  return (
    <Input
      value={draft}
      onChange={(event) => setEdit({ source: value, draft: event.currentTarget.value })}
      onBlur={() => {
        const title = draft.trim();
        if (title && title !== value) onChange(title);
        else setEdit(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      maxLength={500}
      className="task-details-title-input"
    />
  );
}

function TaskCommentForm({
  taskId,
  drafts,
  onAdd,
}: {
  taskId: string;
  drafts: Map<string, string>;
  onAdd: (body: string) => void;
}) {
  const [draft, setDraft] = useState(() => drafts.get(taskId) ?? "");
  const changeDraft = (value: string) => {
    drafts.set(taskId, value);
    setDraft(value);
  };
  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    onAdd(body);
    drafts.delete(taskId);
    setDraft("");
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="space-y-2"
    >
      <Textarea
        value={draft}
        onChange={(event) => changeDraft(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (
            (event.metaKey || event.ctrlKey) &&
            event.key === "Enter" &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            submit();
          }
        }}
        maxLength={5_000}
        rows={3}
        placeholder="Write a comment…"
        aria-label="Write a task comment"
        className="task-details-control min-h-20 w-full resize-y px-3 py-2 text-sm"
      />
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={!draft.trim()}
          className="quiet-button text-xs disabled:opacity-40"
        >
          Add comment
        </button>
      </div>
    </form>
  );
}

type TaskAssetPreview =
  | { kind: "image" | "pdf" | "video"; path: string }
  | { kind: "text"; content: string; truncated: boolean }
  | { kind: "unsupported" };

function TaskDetailsPanel({
  task,
  commentDrafts,
  commentSortDefault,
  active,
  branchPrefix,
  onBranchNameChange,
  customFields,
  statusOptions,
  branches,
  remoteBranches,
  workspaceBranch,
  startLocked,
  assetBusy,
  onTitleChange,
  onDescriptionChange,
  onScheduleChange,
  onCustomFieldChange,
  onStatusChange,
  onColorChange,
  onLocationChange,
  onStartChange,
  onStartOpen,
  onAddAssets,
  onRemoveAsset,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
}: {
  task: RepositoryTask | null;
  commentDrafts: Map<string, string>;
  commentSortDefault: TaskCommentSort;
  active: boolean;
  branchPrefix: string;
  onBranchNameChange: (name: string) => void;
  customFields: TaskCustomField[];
  branches: string[];
  remoteBranches: string[];
  workspaceBranch: string | null;
  startLocked: boolean;
  assetBusy: boolean;
  onTitleChange: (title: string) => void;
  onDescriptionChange: (description: string) => void;
  onScheduleChange: (schedule: Pick<RepositoryTask, "startDate" | "deadline">) => void;
  onCustomFieldChange: (id: string, value: string | null) => void;
  onStatusChange: (status: TaskBoardStatus) => void;
  statusOptions: TaskStatus[];
  onColorChange: (color: TaskColor) => void;
  onLocationChange: (location: TaskLocation) => void;
  onStartChange: (start: NonNullable<RepositoryTask["worktreeStart"]>) => void;
  onStartOpen: () => void;
  onAddAssets: (paths: string[]) => void;
  onRemoveAsset: (id: string) => void;
  onAddComment: (body: string) => void;
  onUpdateComment: (id: string, body: string) => void;
  onDeleteComment: (id: string) => void;
}) {
  const [commentSort, setCommentSort] = useState(commentSortDefault);
  useEffect(() => {
    setCommentSort(commentSortDefault);
  }, [task?.id, commentSortDefault, active]);
  const taskId = task?.id;
  const [feedback, setFeedback] = useState({ taskId, copyError: "", assetDownloadError: "" });
  const { copyError, assetDownloadError } = feedback;
  const setFeedbackError = (field: "copyError" | "assetDownloadError", error: string) => {
    setFeedback((current) =>
      current.taskId === taskId ? { ...current, [field]: error } : current,
    );
  };
  const [draggingAssets, setDraggingAssets] = useState(false);
  const [downloadingAssetId, setDownloadingAssetId] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<{
    taskId: string;
    assetId: string;
    preview?: TaskAssetPreview;
    error?: string;
  } | null>(null);
  const addAssetsRef = useRef(onAddAssets);
  const dropEnabledRef = useRef(!!task && !assetBusy);
  const branchFilter = Combobox.useFilter();
  if (feedback.taskId !== taskId) setFeedback({ taskId, copyError: "", assetDownloadError: "" });
  if (draggingAssets && (feedback.taskId !== taskId || assetBusy || !taskId))
    setDraggingAssets(false);
  useLayoutEffect(() => {
    addAssetsRef.current = onAddAssets;
    dropEnabledRef.current = !!taskId && !assetBusy;
  }, [onAddAssets, assetBusy, taskId]);
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void getCurrentWindow()
      .onDragDropEvent((event) => {
        if (event.payload.type === "leave") {
          setDraggingAssets(false);
          return;
        }
        const inside =
          dropEnabledRef.current && nativeDropHits("task-assets-dropzone", event.payload.position);
        setDraggingAssets(inside);
        if (inside && event.payload.type === "drop") addAssetsRef.current(event.payload.paths);
      })
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);
  const pickAssets = () => {
    void open({ multiple: true }).then((paths) => {
      if (Array.isArray(paths)) onAddAssets(paths);
      else if (paths) onAddAssets([paths]);
    });
  };
  const status = task ? taskBoardStatus(task) : "clear";
  const color = taskColors.find((item) => item.value === task?.color);
  const openAssetPreview = (asset: TaskAsset) => {
    if (!task) return;
    const taskId = task.id;
    setPreviewAsset({ taskId, assetId: asset.id });
    void invoke<TaskAssetPreview>("task_asset_preview", { taskId, assetId: asset.id })
      .then((preview) => {
        setPreviewAsset((current) =>
          current?.taskId === taskId && current.assetId === asset.id
            ? { ...current, preview }
            : current,
        );
      })
      .catch((reason) => {
        setPreviewAsset((current) =>
          current?.taskId === taskId && current.assetId === asset.id
            ? { ...current, error: message(reason) }
            : current,
        );
      });
  };
  const expandedAsset =
    task && previewAsset && task.id === previewAsset.taskId
      ? task.assets.find((asset) => asset.id === previewAsset.assetId)
      : null;
  const downloadAsset = async (asset: TaskAsset) => {
    if (!task) return;
    setFeedbackError("assetDownloadError", "");
    setDownloadingAssetId(asset.id);
    try {
      await invoke("download_task_asset", { taskId: task.id, assetId: asset.id, name: asset.name });
    } catch (reason) {
      setFeedbackError("assetDownloadError", message(reason));
    } finally {
      setDownloadingAssetId(null);
    }
  };
  const start = task?.worktreeStart;
  const startValue =
    start?.kind === "workspace"
      ? "workspace"
      : start?.branch
        ? `${start.kind === "existing" && start.remote ? "existing-remote" : start.kind}:${start.branch}`
        : null;
  const startOptionLabel = (value: string) => {
    if (value === "workspace") return `Current workspace (${workspaceBranch ?? "HEAD"})`;
    const branch = value.slice(value.indexOf(":") + 1);
    if (
      (value.startsWith("branch:") || value.startsWith("existing:")) &&
      remoteBranches.includes(branch)
    )
      return `${branch} (local)`;
    if (
      (value.startsWith("remote:") || value.startsWith("existing-remote:")) &&
      branches.includes(branch)
    )
      return `${branch} (remote)`;
    return branch;
  };
  const commentForm = task && (
    <TaskCommentForm
      key={`comment-form-${task.id}`}
      taskId={task.id}
      drafts={commentDrafts}
      onAdd={onAddComment}
    />
  );
  const commentList = task && (
    <Fragment key="comment-list">
      {task.comments.length === 0 ? (
        <p className="text-xs text-[#7C9B88]">No comments yet.</p>
      ) : (
        <ol className="space-y-2">
          {sortTaskComments(task.comments, commentSort).map((comment) => (
            <li
              key={comment.id}
              data-search-comment={comment.id}
              className="task-details-control px-3 py-2.5"
            >
              <div className="mb-2 flex items-center justify-between gap-2 text-xs text-[#7C9B88]">
                <span className="font-semibold">
                  {comment.author === "agent" ? "Agent" : "You"}
                </span>
                <div className="flex items-center gap-2">
                  <time dateTime={new Date(comment.createdAt).toISOString()}>
                    {new Date(comment.createdAt).toLocaleString()}
                  </time>
                  <button
                    type="button"
                    onClick={() => onDeleteComment(comment.id)}
                    aria-label={`Delete ${comment.author} comment`}
                    title="Delete comment"
                    className="grid size-6 place-items-center rounded-md text-[#7C9B88] hover:bg-[#294536] hover:text-[#FB7185]"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <div className="chat-markdown task-comment-markdown text-sm text-[#E8FFF0]">
                <TaskCommentMarkdown
                  body={comment.body}
                  onChange={(body) => onUpdateComment(comment.id, body)}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Fragment>
  );
  return (
    <section
      className="relative flex h-full min-h-0 min-w-0 flex-col border-l border-[#294536] bg-[var(--ios-grouped-background)]"
      aria-label="Task details"
    >
      {!task ? (
        <p className="p-5 text-sm text-[#7C9B88]">Select a task to see its details.</p>
      ) : (
        <div
          data-search-task={task.id}
          className="task-details-form min-h-0 flex-1 overflow-y-auto"
        >
          <label className="task-details-title">
            <span className="sr-only">Task title</span>
            <TaskDetailsTitleInput key={task.id} value={task.title} onChange={onTitleChange} />
          </label>
          <GitHubTaskLink key={`github-${task.id}`} task={task} />
          <div className="task-details-description space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#7C9B88]">Description</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!task.description}
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(task.description)
                      .then(() => setFeedbackError("copyError", ""))
                      .catch((reason) => setFeedbackError("copyError", message(reason)));
                  }}
                  className="task-details-copy quiet-button h-7 px-2 text-xs disabled:opacity-40"
                  aria-label="Copy issue description"
                  title="Copy description"
                >
                  <Copy size={13} />
                </button>
              </div>
            </div>
            <TaskDescriptionEditor
              key={task.id}
              github={task.github}
              value={task.description}
              onChange={onDescriptionChange}
            />
            {copyError && (
              <p role="alert" className="text-xs text-[#FB7185]">
                Could not copy description: {copyError}
              </p>
            )}
          </div>
          <section aria-label="Task properties">
            <h3 className="task-details-heading">Properties</h3>
            <div className="task-details-properties">
              <div className="task-details-row">
                <span className="text-xs font-semibold text-[#7C9B88]">Status</span>
                <Select
                  value={status}
                  onValueChange={(value) => value && onStatusChange(value as TaskBoardStatus)}
                >
                  <SelectTrigger
                    className="task-details-control h-10 w-full px-3"
                    aria-label="Task status"
                  >
                    <SelectValue>
                      {(value) => statusOptions.find((status) => status.id === value)?.label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="ios-select-content">
                    {statusOptions.map((status) => (
                      <SelectItem key={status.id} value={status.id}>
                        {status.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="task-details-row">
                <span className="text-xs font-semibold text-[#7C9B88]">Color</span>
                <Select
                  value={task.color}
                  onValueChange={(value) => value && onColorChange(value as TaskColor)}
                >
                  <SelectTrigger
                    className="task-details-control h-10 w-full px-3"
                    aria-label="Task color"
                  >
                    <SelectValue>
                      {() => (
                        <>
                          <span
                            aria-hidden="true"
                            className={`task-color-dot ${task.color === "clear" ? "task-color-dot-clear" : ""}`}
                            style={{ backgroundColor: color?.color }}
                          />
                          {color?.label}
                        </>
                      )}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="ios-select-content">
                    {taskColors.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        <span
                          aria-hidden="true"
                          className={`task-color-dot ${item.value === "clear" ? "task-color-dot-clear" : ""}`}
                          style={{ backgroundColor: item.color }}
                        />
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="task-details-row">
                <span className="text-xs font-semibold text-[#7C9B88]">Location</span>
                <Select
                  value={
                    task.location === "workspace"
                      ? "workspace"
                      : task.worktreeStart?.kind === "existing"
                        ? "existing"
                        : "worktree"
                  }
                  onValueChange={(value) => value && onLocationChange(value as TaskLocation)}
                  disabled={startLocked}
                >
                  <SelectTrigger
                    className="task-details-control h-10 w-full px-3"
                    aria-label="Where the agent works"
                  >
                    <SelectValue>
                      {(value) =>
                        value === "workspace"
                          ? "Workspace"
                          : value === "existing"
                            ? "Work on existing"
                            : "New Branch"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="ios-select-content">
                    <SelectItem value="workspace">Workspace</SelectItem>
                    <SelectItem value="worktree">New Branch</SelectItem>
                    <SelectItem value="existing">Work on existing</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {task.location === "worktree" && task.worktreeStart?.kind !== "existing" && (
                <div className="task-details-row">
                  <label
                    htmlFor={`task-branch-name-${task.id}`}
                    className="text-xs font-semibold text-[#7C9B88]"
                  >
                    Branch name
                  </label>
                  <TaskTextField
                    key={task.id}
                    id={`task-branch-name-${task.id}`}
                    aria-label="Branch name"
                    value={task.worktree?.branch ?? taskNewBranchName(task, branchPrefix)}
                    onChange={onBranchNameChange}
                    disabled={startLocked}
                    className="task-details-control h-10 w-full px-3 font-mono"
                  />
                </div>
              )}
              {task.location === "worktree" && (
                <div className="task-details-row">
                  <span className="text-xs font-semibold text-[#7C9B88]">
                    {task.worktreeStart?.kind === "existing" ? "Branch" : "Start from"}
                  </span>
                  {startLocked ? (
                    <p className="task-details-control truncate px-3 py-2 text-sm">
                      {startValue && startValue !== "workspace"
                        ? startOptionLabel(startValue)
                        : `Current workspace (${task.worktree?.baseBranch ?? workspaceBranch ?? "HEAD"})`}
                    </p>
                  ) : (
                    <Combobox.Root
                      items={
                        task.worktreeStart?.kind === "existing"
                          ? [
                              ...branches.map((branch) => `existing:${branch}`),
                              ...remoteBranches.map((branch) => `existing-remote:${branch}`),
                            ]
                          : [
                              "workspace",
                              ...branches.map((branch) => `branch:${branch}`),
                              ...remoteBranches.map((branch) => `remote:${branch}`),
                            ]
                      }
                      value={startValue}
                      onOpenChange={(open) => {
                        if (open) onStartOpen();
                      }}
                      onValueChange={(value) => {
                        if (value === "workspace") onStartChange({ kind: "workspace" });
                        else if (value?.startsWith("branch:"))
                          onStartChange({ kind: "branch", branch: value.slice(7) });
                        else if (value?.startsWith("remote:"))
                          onStartChange({ kind: "remote", branch: value.slice(7) });
                        else if (value?.startsWith("existing-remote:"))
                          onStartChange({
                            kind: "existing",
                            branch: value.slice(16),
                            remote: true,
                          });
                        else if (value?.startsWith("existing:"))
                          onStartChange({ kind: "existing", branch: value.slice(9) });
                      }}
                      filter={(value, query) =>
                        branchFilter.contains(
                          value === "workspace"
                            ? `Current workspace ${workspaceBranch ?? "HEAD"}`
                            : value.slice(value.indexOf(":") + 1),
                          query,
                        )
                      }
                    >
                      <Combobox.Label className="sr-only">
                        {task.worktreeStart?.kind === "existing" ? "Branch" : "Start from"}
                      </Combobox.Label>
                      <Combobox.Trigger className="task-details-control model-picker-trigger flex h-10 w-full min-w-0 justify-between px-3 text-sm">
                        <span className="truncate">
                          <Combobox.Value placeholder="Choose a branch">
                            {(value) =>
                              typeof value === "string"
                                ? startOptionLabel(value)
                                : "Choose a branch"
                            }
                          </Combobox.Value>
                        </span>
                        <ChevronDown size={14} />
                      </Combobox.Trigger>
                      <Combobox.Portal>
                        <Combobox.Positioner
                          align="start"
                          side="bottom"
                          sideOffset={4}
                          className="isolate z-[110]"
                        >
                          <Combobox.Popup
                            className="ios-select-content model-picker-popup outline-none"
                            aria-label="Start from"
                          >
                            <Combobox.Input
                              autoFocus
                              placeholder="Search branches"
                              aria-label="Search branches"
                              className="model-picker-input"
                            />
                            <Combobox.Empty className="model-picker-empty">
                              No matching branches.
                            </Combobox.Empty>
                            <Combobox.List className="model-picker-list outline-none">
                              {(value: string) => (
                                <Combobox.Item
                                  key={value}
                                  value={value}
                                  className="model-picker-item grid w-full grid-cols-[14px_1fr] items-center gap-2 rounded px-2 py-1.5 text-left text-sm"
                                >
                                  <Combobox.ItemIndicator className="col-start-1">
                                    <Check size={14} />
                                  </Combobox.ItemIndicator>
                                  <span className="col-start-2 truncate">
                                    {startOptionLabel(value)}
                                  </span>
                                </Combobox.Item>
                              )}
                            </Combobox.List>
                          </Combobox.Popup>
                        </Combobox.Positioner>
                      </Combobox.Portal>
                    </Combobox.Root>
                  )}
                </div>
              )}
            </div>
            <TaskScheduleFields key={task.id} task={task} onChange={onScheduleChange} />
          </section>
          {customFields.length > 0 && (
            <details key={task.id} className="task-details-custom group">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[#E8FFF0] [&::-webkit-details-marker]:hidden">
                <ChevronRight size={14} className="transition-transform group-open:rotate-90" />
                Custom fields
              </summary>
              <div className="mt-4 space-y-4">
                {customFields.map((field) => (
                  <div key={field.id} className="space-y-2">
                    <label
                      htmlFor={`task-custom-${field.id}`}
                      className="text-xs font-semibold text-[#7C9B88]"
                    >
                      {field.name}
                    </label>
                    {field.type === "text" ? (
                      <TaskTextField
                        key={task.id}
                        multiline={field.multiline}
                        id={`task-custom-${field.id}`}
                        type={field.hyperlink ? "url" : "text"}
                        linkLabel={field.hyperlink ? field.name : undefined}
                        value={task.customFields[field.id] ?? ""}
                        onChange={(value) => onCustomFieldChange(field.id, value || null)}
                        maxLength={5_000}
                        className={
                          field.multiline
                            ? "task-details-control w-full resize-y px-3 py-2 text-sm"
                            : "task-details-control h-10 min-w-0 w-full px-3 text-sm"
                        }
                      />
                    ) : (
                      <Select
                        value={task.customFields[field.id] ?? "none"}
                        onValueChange={(value) =>
                          onCustomFieldChange(field.id, value === "none" ? null : value)
                        }
                      >
                        <SelectTrigger
                          id={`task-custom-${field.id}`}
                          className="task-details-control h-10 w-full px-3"
                          aria-label={field.name}
                        >
                          <SelectValue>
                            {(value) =>
                              field.options.find((option) => option.id === value)?.label ??
                              "No value"
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent className="ios-select-content">
                          <SelectItem value="none">No value</SelectItem>
                          {field.options.map((option) => (
                            <SelectItem key={option.id} value={option.id}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                ))}
              </div>
            </details>
          )}
          <div className="space-y-2">
            <h3 className="task-details-heading">Attachments</h3>
            <button
              id="task-assets-dropzone"
              type="button"
              disabled={assetBusy}
              data-dragging={draggingAssets}
              onClick={pickAssets}
              className="task-assets-dropzone flex w-full items-center gap-3 px-4 py-3 text-left text-xs disabled:opacity-40"
            >
              <Plus size={17} className="shrink-0" />
              <span className="min-w-0">
                <strong className="block text-[13px] font-medium text-[#E8FFF0]">
                  Add files or screenshots
                </strong>
                <span className="mt-0.5 block">Drop here or browse</span>
              </span>
            </button>

            {task.assets.length > 0 && (
              <ul className="task-asset-grid">
                {task.assets.map((asset) => (
                  <li key={asset.id} className="task-asset-card">
                    <button
                      type="button"
                      className="task-asset-thumbnail"
                      onClick={() => openAssetPreview(asset)}
                      aria-label={`Preview ${asset.name}`}
                    >
                      {asset.image ? (
                        <TaskAssetThumbnail taskId={task.id} assetId={asset.id} />
                      ) : (
                        <FileText size={28} />
                      )}
                    </button>
                    <span className="task-asset-name" title={asset.name}>
                      {asset.name}
                    </span>
                    <button
                      type="button"
                      disabled={assetBusy || downloadingAssetId !== null}
                      onClick={() => {
                        void downloadAsset(asset);
                      }}
                      aria-label={`Download ${asset.name}`}
                      title="Download file"
                      className="task-asset-download"
                    >
                      {downloadingAssetId === asset.id ? (
                        <LoaderCircle size={13} className="animate-spin" />
                      ) : (
                        <Download size={13} />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={assetBusy}
                      onClick={() => onRemoveAsset(asset.id)}
                      aria-label={`Remove ${asset.name}`}
                      className="task-asset-remove"
                    >
                      <X size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {assetDownloadError && (
              <p role="alert" className="text-xs text-[#FB7185]">
                Could not download file: {assetDownloadError}
              </p>
            )}
          </div>
          <section className="space-y-3" aria-label="Task comments">
            <div className="flex items-center justify-between gap-2">
              <h3 className="task-details-heading">Comments</h3>
              <Select
                value={commentSort}
                onValueChange={(value) => {
                  if (value === "oldest" || value === "newest") setCommentSort(value);
                }}
              >
                <SelectTrigger className="h-9 w-40" aria-label="Sort task comments">
                  <SelectValue>
                    {(value) => (value === "newest" ? "Newest first" : "Oldest first")}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest first</SelectItem>
                  <SelectItem value="oldest">Oldest first</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {commentSort === "newest" ? [commentForm, commentList] : [commentList, commentForm]}
          </section>
        </div>
      )}
      <Dialog
        open={!!expandedAsset}
        onOpenChange={(open) => {
          if (!open) setPreviewAsset(null);
        }}
      >
        <DialogContent className="grid h-[85vh] w-[min(900px,90vw)] !max-w-none grid-rows-[48px_minmax(0,1fr)] gap-0 overflow-hidden border border-[#294536] bg-[#0B110E] p-0">
          <header className="flex min-w-0 items-center gap-2 border-b border-[#294536] px-4 pr-12">
            <DialogTitle className="truncate text-sm">{expandedAsset?.name}</DialogTitle>
            {expandedAsset && previewAsset?.preview?.kind === "pdf" && (
              <button
                type="button"
                className="quiet-button ml-auto shrink-0"
                disabled={downloadingAssetId !== null}
                onClick={() => void downloadAsset(expandedAsset)}
              >
                Download PDF
              </button>
            )}
          </header>
          <DialogDescription className="sr-only">Task asset preview</DialogDescription>
          <div className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden p-4">
            {previewAsset?.error ? (
              <p role="alert" className="text-[#FB7185]">
                {previewAsset.error}
              </p>
            ) : !previewAsset?.preview ? (
              <LoaderCircle size={20} className="animate-spin text-[#7C9B88]" />
            ) : previewAsset.preview.kind === "image" ? (
              <img
                src={convertFileSrc(previewAsset.preview.path)}
                alt={expandedAsset?.name ?? ""}
                className="max-h-full max-w-full object-contain"
              />
            ) : previewAsset.preview.kind === "pdf" ? (
              <div className="flex h-full w-full flex-col gap-2">
                <iframe
                  sandbox=""
                  src={convertFileSrc(previewAsset.preview.path)}
                  title={expandedAsset?.name ?? "PDF preview"}
                  className="min-h-0 w-full flex-1 rounded bg-white"
                />
                {assetDownloadError && (
                  <p role="alert" className="text-xs text-[#FB7185]">
                    Could not download file: {assetDownloadError}
                  </p>
                )}
              </div>
            ) : previewAsset.preview.kind === "video" ? (
              <video
                src={convertFileSrc(previewAsset.preview.path)}
                controls
                playsInline
                preload="metadata"
                className="h-full w-full min-h-0 min-w-0 rounded bg-black object-contain"
                aria-label={expandedAsset?.name ?? "Video preview"}
              />
            ) : previewAsset.preview.kind === "text" ? (
              <div className="h-full w-full overflow-auto">
                {/\.(md|markdown)$/i.test(expandedAsset?.name ?? "") ? (
                  <div className="chat-markdown text-[#E8FFF0]">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        a: ({ href, children }) => (
                          <ExternalLink href={href}>{children}</ExternalLink>
                        ),
                      }}
                    >
                      {previewAsset.preview.content || "This file is empty."}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <pre className="whitespace-pre-wrap break-words font-mono text-xs text-[#E8FFF0]">
                    {previewAsset.preview.content || "This file is empty."}
                  </pre>
                )}
                {previewAsset.preview.truncated && (
                  <p className="mt-4 text-xs text-[#7C9B88]">Showing the first 1 MB.</p>
                )}
              </div>
            ) : (
              <p className="text-[#7C9B88]">Preview unavailable for this file type.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

const taskChangesCache = new Map<string, TaskChanges>();
type TaskChangeKind = "staged" | "unstaged" | "commit";
type TaskDiffResult = { snapshot: string } & ({ diff: FileDiff } | { error: string });

function createTaskChangesView(scope: string) {
  return {
    scope,
    identity: {},
    diffs: {} as Record<string, TaskDiffResult>,
    expandedFiles: new Set<string>(),
    commitMessage: "",
    error: "",
    comparisonBranches: null as BranchRefs | null,
  };
}

function TaskChangesPanel({
  task,
  repository,
  model,
  revision,
  active,
  taskRunning,
  runningBranches,
  onMerged,
  onWorkspaceCommit,
  onPendingChange,
}: {
  task: RepositoryTask | null;
  repository: RepositoryInfo;
  model: string;
  revision: number;
  active: boolean;
  taskRunning: boolean;
  runningBranches: ReadonlySet<string>;
  onMerged: () => void;
  onWorkspaceCommit: (repo: RepositoryInfo) => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const [loaded, setLoaded] = useState<{ scope: string; changes: TaskChanges } | null>(null);
  const reportPendingChange = useEffectEvent(onPendingChange);
  const diffRequests = useRef(new Map<string, { snapshot: string }>());
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [localRevision, setLocalRevision] = useState(0);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeMessage, setMergeMessage] = useState("");
  const [targets, setTargets] = useState<[string, string][]>([]);
  const [target, setTarget] = useState("");
  const [merging, setMerging] = useState(false);
  const [mergedOid, setMergedOid] = useState<string | null>(null);
  const [pushing, setPushing] = useState(false);
  const comparisonBranchKey = `chaoticreview.task-comparison-base:${repository.rootPath}:${task?.id ?? ""}`;
  const [selectedBase, setSelectedBase] = useState<{ key: string; branch: string } | null>(null);
  const comparisonBranch =
    selectedBase?.key === comparisonBranchKey
      ? selectedBase.branch
      : fileStore.getItem(comparisonBranchKey);
  const taskId = task?.id;
  const location = task?.location;
  const baseOid = task?.worktree?.baseOid;
  const scope = JSON.stringify([
    repository.rootPath,
    taskId,
    location,
    task?.worktree?.branch,
    baseOid,
    comparisonBranch,
    location === "workspace" ? repository.currentBranch : null,
  ]);
  const [view, setView] = useState(() => createTaskChangesView(scope));
  if (view.scope !== scope) setView(createTaskChangesView(scope));
  const { identity, diffs, expandedFiles, commitMessage, error, comparisonBranches } = view;
  const updateView = (update: (current: typeof view) => Partial<typeof view>) => {
    setView((current) =>
      current.identity === identity ? { ...current, ...update(current) } : current,
    );
  };
  const setCommitMessage = (commitMessage: string) => updateView(() => ({ commitMessage }));
  const setError = (error: string) => updateView(() => ({ error }));
  const setComparisonBranches = (comparisonBranches: BranchRefs) =>
    updateView(() => ({ comparisonBranches }));
  const changes = loaded?.scope === scope ? loaded.changes : (taskChangesCache.get(scope) ?? null);
  const conflictedPaths = changes?.conflictedPaths ?? [];

  useLayoutEffect(() => {
    diffRequests.current.clear();
  }, [identity]);

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let loading = false;
    const load = async () => {
      if (!taskId || (location === "worktree" && !baseOid)) {
        reportPendingChange(false);
        return;
      }
      if (loading || document.hidden) return;
      loading = true;
      try {
        const next =
          location === "worktree"
            ? await invoke<TaskChanges>("load_task_changes", {
                taskId,
                baseOid,
                baseRef: comparisonBranch,
              })
            : await invoke<TaskChanges>("load_workspace_task_changes");
        if (!disposed) {
          reportPendingChange(next.pendingFiles);
          taskChangesCache.delete(scope);
          taskChangesCache.set(scope, next);
          if (taskChangesCache.size > 16)
            taskChangesCache.delete(taskChangesCache.keys().next().value!);
          setLoaded({ scope, changes: next });
        }
      } catch (reason) {
        if (!disposed)
          setView((current) =>
            current.identity === identity ? { ...current, error: message(reason) } : current,
          );
      } finally {
        loading = false;
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 2500);
    document.addEventListener("visibilitychange", load);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [
    active,
    taskId,
    location,
    baseOid,
    scope,
    revision,
    localRevision,
    comparisonBranch,
    identity,
  ]);

  const diffSnapshot = (file: ChangedFile) => JSON.stringify([file.oldPath, file.snapshotId]);
  const loadFile = useEffectEvent(
    async (file: ChangedFile, key: string, kind: TaskChangeKind, commitOid?: string) => {
      const snapshot = diffSnapshot(file);
      const pending = diffRequests.current.get(key);
      if (pending && pending.snapshot !== snapshot) diffRequests.current.delete(key);
      if (
        !task ||
        file.binary ||
        diffs[key]?.snapshot === snapshot ||
        pending?.snapshot === snapshot
      )
        return;
      const request = { snapshot };
      diffRequests.current.set(key, request);
      const saveResult = (result: TaskDiffResult) => {
        if (diffRequests.current.get(key) === request)
          updateView((current) => ({ diffs: { ...current.diffs, [key]: result } }));
      };
      try {
        const diff = await invoke<FileDiff>("load_task_section_diff", {
          input: {
            taskId: task.id,
            baseOid,
            baseRef: comparisonBranch,
            kind,
            commitOid,
            snapshotId: file.snapshotId,
            path: file.path,
            oldPath: file.oldPath,
          },
        });
        saveResult({ snapshot, diff });
      } catch (reason) {
        saveResult({ snapshot, error: message(reason) });
      } finally {
        if (diffRequests.current.get(key) === request) diffRequests.current.delete(key);
      }
    },
  );

  useEffect(() => {
    if (!active || !changes || !expandedFiles.size) return;
    const read = (file: ChangedFile, kind: TaskChangeKind, commitOid?: string) => {
      const key = `${kind}:${commitOid ? `${commitOid}:` : ""}${file.path}`;
      if (expandedFiles.has(key)) void loadFile(file, key, kind, commitOid);
    };
    changes.stagedFiles.forEach((file) => read(file, "staged"));
    changes.unstagedFiles.forEach((file) => read(file, "unstaged"));
    changes.commits.forEach((commit) =>
      commit.files.forEach((file) => read(file, "commit", commit.oid)),
    );
  }, [active, changes, expandedFiles, scope]);

  const toggleFile = (file: ChangedFile, key: string) => {
    if (!active) return;
    updateView((current) => {
      const expandedFiles = new Set(current.expandedFiles);
      if (expandedFiles.delete(key)) return { expandedFiles };
      expandedFiles.add(key);
      const result = current.diffs[key];
      if (result?.snapshot !== diffSnapshot(file) || !("error" in result)) return { expandedFiles };
      const diffs = { ...current.diffs };
      delete diffs[key];
      return { expandedFiles, diffs };
    });
  };

  const commit = async () => {
    if (!task || !changes || conflictedPaths.length || !commitMessage.trim() || busy || taskRunning)
      return;
    setBusy(true);
    setError("");
    try {
      if (task.location === "worktree")
        await invoke("commit_task_changes", {
          taskId: task.id,
          message: commitMessage,
          snapshotId: changes.pendingSnapshotId,
        });
      else
        onWorkspaceCommit(
          await invoke<RepositoryInfo>("commit_working_copy", {
            message: commitMessage,
            snapshotId: changes.pendingSnapshotId,
          }),
        );
      setCommitMessage("");
      setLocalRevision((value) => value + 1);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  };

  const generate = async () => {
    if (!task || !changes || generating) return;
    setGenerating(true);
    setError("");
    try {
      setCommitMessage(
        await invoke<string>("generate_commit_message", {
          snapshotId: changes.pendingSnapshotId,
          model,
          taskId: task.location === "worktree" ? task.id : undefined,
        }),
      );
    } catch (reason) {
      setError(message(reason));
    } finally {
      setGenerating(false);
    }
  };

  const openMerge = async () => {
    if (!task?.worktree || !changes?.committedChanges) return;
    try {
      const options = (await invoke<[string, string][]>("list_merge_targets")).filter(
        ([branch]) => branch !== task.worktree?.branch,
      );
      setTargets(options);
      const preferredTarget = (
        comparisonBranch ??
        task.worktree.baseBranch ??
        changes.comparison.baseRef
      )?.replace(/^origin\//, "");
      setTarget(
        options.some(([branch]) => branch === preferredTarget)
          ? preferredTarget!
          : (options[0]?.[0] ?? ""),
      );
      setMergeMessage(changes.squashMessage);
      setMergedOid(null);
      setMergeOpen(true);
      setError("");
    } catch (reason) {
      setError(message(reason));
    }
  };

  const merge = async () => {
    if (
      !task?.worktree ||
      !changes?.committedChanges ||
      !target ||
      !mergeMessage.trim() ||
      merging ||
      taskRunning ||
      runningBranches.has(target)
    )
      return;
    const targetOid = targets.find(([branch]) => branch === target)?.[1];
    if (!targetOid) return;
    setMerging(true);
    setError("");
    try {
      const oid = await invoke<string>("merge_task_worktree", {
        input: {
          taskId: task.id,
          targetBranch: target,
          sourceOid: changes.headOid,
          targetOid,
          message: mergeMessage,
        },
      });
      if (repository.hasOrigin) setMergedOid(oid);
      else setMergeOpen(false);
      onMerged();
      setLocalRevision((value) => value + 1);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setMerging(false);
    }
  };

  const pushMerged = async () => {
    if (!mergedOid || pushing) return;
    setPushing(true);
    setError("");
    try {
      await invoke("push_merged_task_branch", { targetBranch: target, mergedOid });
      setMergeOpen(false);
      setMergedOid(null);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setPushing(false);
    }
  };

  const hasPending = changes?.pendingFiles ?? false;
  const sourceBranch = task?.worktree?.branch ?? repository.currentBranch ?? "Detached HEAD";
  const selectedComparisonBase = comparisonBranch ?? task?.worktree?.baseBranch;
  const comparisonBase = changes
    ? (changes.comparison.baseRef ?? changes.comparison.baseOid.slice(0, 7))
    : (comparisonBranch ?? task?.worktree?.baseBranch ?? task?.worktree?.baseOid.slice(0, 7));
  const comparisonBaseHint =
    changes?.comparison.baseRef &&
    selectedComparisonBase &&
    changes.comparison.baseRef !== selectedComparisonBase
      ? `${selectedComparisonBase} is behind; comparing with ${changes.comparison.baseRef}.`
      : `Compare with ${comparisonBase}`;
  const renderChangeFile = (
    file: ChangedFile,
    key: string,
    kind: TaskChangeKind,
    commitBase?: string,
  ) => {
    const cached = diffs[key];
    const result = cached?.snapshot === diffSnapshot(file) ? cached : undefined;
    return (
      <div key={key} className="task-changes-file">
        <button
          type="button"
          aria-expanded={expandedFiles.has(key)}
          onClick={() => toggleFile(file, key)}
          className="task-changes-file-toggle"
        >
          <ChevronRight
            size={14}
            className={`shrink-0 transition-transform ${expandedFiles.has(key) ? "rotate-90" : ""}`}
          />
          <FileCode2 size={14} className="shrink-0 text-[#7C9B88]" />
          <span
            className="min-w-0 flex-1 truncate font-medium"
            title={file.oldPath ? `${file.oldPath} → ${file.path}` : file.path}
          >
            {file.path}
          </span>
          <span className="task-changes-status">
            {kind === "staged"
              ? "Staged"
              : kind === "unstaged"
                ? "Unstaged"
                : { added: "Added", modified: "Modified", deleted: "Deleted", renamed: "Renamed" }[
                    file.status
                  ]}
          </span>
          <span className="shrink-0 font-mono">
            {file.binary ? (
              <span className="text-[#7C9B88]">Binary</span>
            ) : (
              <>
                <span className="ios-tree-additions">+{file.additions ?? 0}</span>{" "}
                <span className="ios-tree-deletions">−{file.deletions ?? 0}</span>
              </>
            )}
          </span>
        </button>
        {expandedFiles.has(key) && (
          <div className="diff-content border-t border-[#294536] bg-[#0B110E]">
            <p className="task-changes-diff-basis">
              {kind === "staged"
                ? "HEAD → Index"
                : kind === "unstaged"
                  ? "Index → Working tree"
                  : commitBase}
            </p>
            {file.binary ? (
              <p className="p-3 text-[#7C9B88]">Binary change</p>
            ) : !result ? (
              <p className="p-3 text-[#7C9B88]">Loading diff…</p>
            ) : "error" in result ? (
              <p role="alert" className="p-3 text-[#FB7185]">
                {result.error}
              </p>
            ) : (
              <Suspense
                fallback={
                  <div role="status" className="p-3 text-[#7C9B88]">
                    Loading diff…
                  </div>
                }
              >
                <CodeMirrorTaskDiff diff={result.diff} />
              </Suspense>
            )}
          </div>
        )}
      </div>
    );
  };
  return (
    <aside
      className="task-changes-panel flex h-full min-h-0 min-w-0 flex-col overflow-hidden border-l border-[#294536] bg-[#0B110E]"
      aria-label="Task changes"
    >
      {task && (
        <header className="task-changes-header">
          <div className="task-changes-toolbar">
            <div className="task-changes-branches" aria-label="Change comparison">
              <GitCompareArrows size={14} className="shrink-0" aria-hidden="true" />
              {task.worktree && comparisonBase ? (
                <>
                  <Select
                    value={changes?.comparison.baseRef ?? selectedComparisonBase}
                    onOpenChange={(open) => {
                      if (open)
                        void invoke<BranchRefs>("list_branch_refs")
                          .then(setComparisonBranches)
                          .catch((reason) => setError(message(reason)));
                    }}
                    onValueChange={(value) => {
                      if (!value) return;
                      fileStore.setItem(comparisonBranchKey, value);
                      setSelectedBase({ key: comparisonBranchKey, branch: value });
                    }}
                  >
                    <SelectTrigger
                      className="task-changes-branch"
                      aria-label="Comparison base branch"
                      title={comparisonBaseHint}
                    >
                      <SelectValue>{() => comparisonBase}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {!comparisonBranches && (
                        <SelectItem value={comparisonBase} disabled>
                          {comparisonBase}
                        </SelectItem>
                      )}
                      <SelectGroup>
                        <SelectLabel>Local branches</SelectLabel>
                        {comparisonBranches?.refs
                          .filter((branch) => branch !== sourceBranch)
                          .map((branch) => (
                            <SelectItem key={branch} value={branch}>
                              {branch}
                            </SelectItem>
                          ))}
                      </SelectGroup>
                      <SelectGroup>
                        <SelectLabel>Remote branches</SelectLabel>
                        {comparisonBranches?.remoteRefs
                          .filter((branch) => branch !== `origin/${sourceBranch}`)
                          .map((branch) => (
                            <SelectItem key={branch} value={branch}>
                              {branch}
                            </SelectItem>
                          ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <span aria-label="Changes from">←</span>
                </>
              ) : (
                <span>
                  {task.location === "worktree" ? "Worktree not started" : "Uncommitted changes in"}
                </span>
              )}
              <button
                type="button"
                className="task-changes-source"
                aria-label="Copy source branch name"
                title={`Copy branch name: ${sourceBranch}`}
                onClick={() => {
                  void navigator.clipboard
                    .writeText(sourceBranch)
                    .catch((reason) => setError(`Could not copy branch name: ${message(reason)}`));
                }}
              >
                <span>{sourceBranch.startsWith("lotse/task/") ? "Task branch" : sourceBranch}</span>
                <Copy size={12} />
              </button>
            </div>
            {task.worktree && changes?.committedChanges && (
              <button
                type="button"
                className="task-changes-merge"
                disabled={busy || merging || taskRunning}
                onClick={() => void openMerge()}
              >
                Merge…
              </button>
            )}
          </div>
          {task.worktree && changes && !changes.comparison.baseRef && (
            <p className="task-changes-hint">Choose a base branch to compare.</p>
          )}
        </header>
      )}
      {error && (
        <p role="alert" className="border-b border-[#482631] px-3 py-2 text-xs text-[#FB7185]">
          {error}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!task ? (
          <p className="p-4 text-sm text-[#7C9B88]">Select a task to review its changes.</p>
        ) : !changes ? (
          <p className="p-4 text-sm text-[#7C9B88]">
            {task.location === "worktree" && !task.worktree
              ? "Send a message to start this task’s worktree."
              : error
                ? "Changes unavailable; retrying…"
                : "Loading changes…"}
          </p>
        ) : (
          <div className="task-change-groups">
            {task.location === "worktree" && (
              <p className="task-change-comparison">
                Commits since the common ancestor with {comparisonBase}, plus uncommitted changes.{" "}
                {changes.upstream
                  ? `Push status uses the last fetched ${changes.upstream} state.`
                  : "Push status unknown: no available remote tracking branch."}
              </p>
            )}
            {(changes.stagedFiles.length > 0 || changes.unstagedFiles.length > 0) && (
              <section className="task-change-group">
                <header className="task-change-group-header">
                  <strong>Uncommitted</strong>
                  <span>Staged and unstaged changes are shown separately.</span>
                </header>
                {changes.unstagedFiles.map((file) =>
                  renderChangeFile(file, `unstaged:${file.path}`, "unstaged"),
                )}
                {changes.stagedFiles.map((file) =>
                  renderChangeFile(file, `staged:${file.path}`, "staged"),
                )}
              </section>
            )}
            {conflictedPaths.length > 0 && (
              <section className="task-change-group">
                <header className="task-change-group-header">
                  <strong>Unresolved conflicts</strong>
                  <span>Resolve and stage these files in Git before committing.</span>
                </header>
                <ul className="space-y-1 px-3 py-2 text-sm">
                  {conflictedPaths.map((path) => (
                    <li key={path} className="truncate" title={path}>
                      {path}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {changes.commits.map((commit) => (
              <section key={commit.oid} className="task-change-group">
                <header className="task-change-group-header">
                  <div>
                    <strong>{commit.subject}</strong>{" "}
                    <span className="font-mono">{commit.oid.slice(0, 7)}</span>
                    <span className="task-change-push">
                      {commit.pushStatus === null
                        ? "Push status unknown"
                        : commit.pushStatus
                          ? "On upstream"
                          : "Not on upstream"}
                    </span>
                  </div>
                  {commit.mergeDiffUnavailable && (
                    <span>Could not reconstruct the automatic merge.</span>
                  )}
                  {commit.remergeDiff && !commit.files.length && (
                    <span>No changes beyond the automatic merge.</span>
                  )}
                </header>
                {commit.files.map((file) =>
                  renderChangeFile(
                    file,
                    `commit:${commit.oid}:${file.path}`,
                    "commit",
                    `${commit.remergeDiff ? "Automatic merge" : "Parent"} → ${commit.oid.slice(0, 7)}`,
                  ),
                )}
              </section>
            ))}
            {!conflictedPaths.length &&
              !changes.stagedFiles.length &&
              !changes.unstagedFiles.length &&
              !changes.commits.length && (
                <p className="p-4 text-sm text-[#7C9B88]">
                  {task.location === "worktree"
                    ? "No changes in this task yet."
                    : "Your workspace has no uncommitted changes."}
                </p>
              )}
          </div>
        )}
      </div>
      {task && changes && hasPending && (
        <section className="ios-commit-section" aria-label="Commit task changes">
          <div className="ios-chat-composer">
            <textarea
              className="ios-chat-textarea ios-commit-message"
              rows={2}
              maxLength={4000}
              value={commitMessage}
              onChange={(event) => setCommitMessage(event.currentTarget.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                  event.preventDefault();
                  void commit();
                }
              }}
              placeholder={
                task.location === "worktree"
                  ? "Describe this task’s changes…"
                  : "Describe your workspace changes…"
              }
              aria-label="Task commit message"
            />
            <div className="ios-commit-actions">
              <button
                type="button"
                className="ios-commit-generate"
                disabled={busy || generating || taskRunning}
                onClick={() => void generate()}
              >
                <Sparkles size={13} /> {generating ? "Writing…" : "Suggest message"}
              </button>
              <button
                type="button"
                className="accent-button ios-commit-button"
                disabled={
                  conflictedPaths.length > 0 ||
                  !commitMessage.trim() ||
                  busy ||
                  generating ||
                  taskRunning
                }
                onClick={() => void commit()}
              >
                {busy
                  ? "Committing…"
                  : task.location === "worktree"
                    ? "Commit"
                    : repository.hasOrigin
                      ? "Commit & Push"
                      : "Commit"}
              </button>
            </div>
          </div>
        </section>
      )}
      {mergeOpen && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !merging && !pushing) {
              setMergeOpen(false);
              setMergedOid(null);
            }
          }}
        >
          <DialogContent className="ios-sheet grid-cols-[minmax(0,1fr)] w-[min(440px,94vw)] border border-[#294536] bg-[#111A15] p-5">
            <DialogTitle>{mergedOid ? "Push merged branch?" : "Squash and merge task"}</DialogTitle>
            <DialogDescription>
              {mergedOid ? (
                <>
                  The task is merged into <strong>{target}</strong>. Push this branch to origin?
                </>
              ) : (
                "Combine the task's committed changes into one commit on a local branch. The task worktree stays available."
              )}
            </DialogDescription>
            {!mergedOid && (
              <>
                <Select
                  value={target}
                  disabled={merging || pushing}
                  onValueChange={(value) => value && setTarget(value)}
                >
                  <SelectTrigger
                    className="mt-4 w-full min-w-0 border-[#294536] bg-[#050807] [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:truncate"
                    aria-label="Target branch"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {targets.map(([branch]) => (
                      <SelectItem key={branch} value={branch}>
                        {branch}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <label className="mt-4 block min-w-0 space-y-2">
                  <span className="text-xs font-semibold text-[#7C9B88]">Commit message</span>
                  <Textarea
                    value={mergeMessage}
                    onChange={(event) => setMergeMessage(event.currentTarget.value)}
                    disabled={merging}
                    maxLength={4000}
                    rows={3}
                    className="w-full resize-y border-[#294536] bg-[#050807] px-3 py-2 text-sm"
                  />
                </label>
                {runningBranches.has(target) && (
                  <p className="mt-2 text-xs text-[#FB7185]">
                    An agent is working in this target branch.
                  </p>
                )}
              </>
            )}
            {error && (
              <p role="alert" className="mt-2 text-xs text-[#FB7185]">
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="quiet-button"
                disabled={merging || pushing}
                onClick={() => {
                  setMergeOpen(false);
                  setMergedOid(null);
                }}
              >
                {mergedOid ? "Not now" : "Cancel"}
              </button>
              <button
                type="button"
                className="accent-button"
                disabled={
                  mergedOid
                    ? pushing
                    : !target ||
                      !mergeMessage.trim() ||
                      merging ||
                      taskRunning ||
                      runningBranches.has(target)
                }
                onClick={() => void (mergedOid ? pushMerged() : merge())}
              >
                {mergedOid
                  ? pushing
                    ? "Pushing…"
                    : "Push"
                  : merging
                    ? "Merging…"
                    : "Squash & merge"}
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </aside>
  );
}

function App() {
  const [completedOnboarding] = useState(storedOnboardingComplete);
  useEffect(() => {
    try {
      fileStore.removeItem("chaoticreview.repository-detective-catalogs");
      fileStore.removeItem("chaoticreview.repository-interrogation-configs");
    } catch {
      /* Storage may be unavailable. */
    }
  }, []);
  const [repository, setRepository] = useState<RepositoryInfo | null>(null);
  const repositoryRoot = repository?.rootPath ?? null;
  const telegram = useTelegram(
    repositoryRoot,
    (root, connectionId, update) => receiveTelegram(root, connectionId, update),
    (root, connectionId) => recoverTelegram(root, connectionId),
  );
  const telegramRef = useRef(telegram);
  useLayoutEffect(() => {
    telegramRef.current = telegram;
  }, [telegram]);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [branchComparisonError, setBranchComparisonError] = useState("");
  const comparisonRef = useRef(comparison);
  useLayoutEffect(() => {
    comparisonRef.current = comparison;
  }, [comparison]);
  const [comparisonMode, setComparisonMode] = useState<"workingCopy" | "branch">("workingCopy");
  const [branchRefs, setBranchRefs] = useState<BranchRefs | null>(null);
  const [branchFilter, setBranchFilter] = useState("");
  const [branchPickerOpen, setBranchPickerOpen] = useState(false);
  const [expandedBranchFolders, setExpandedBranchFolders] = useState<Set<string>>(() => new Set());
  const [branchSwitching, setBranchSwitching] = useState(false);
  const [branchesFetching, setBranchesFetching] = useState(false);
  const [branchPulling, setBranchPulling] = useState(false);
  const [branchPushing, setBranchPushing] = useState(false);
  const [autoFetchPullOnBranchSwitch, setAutoFetchPullOnBranchSwitch] = useState(
    () => fileStore.getItem(autoFetchPullOnBranchSwitchStorageKey) === "true",
  );
  const [baseRef, setBaseRef] = useState("");
  const [compareRef, setCompareRef] = useState("");
  const [selectedFile, setSelectedFile] = useState<ChangedFile | null>(null);
  const [diff, setDiff] = useState<FileDiff | null>(null);
  const largeDiff =
    !!selectedFile && (isVeryLargeChangedFile(selectedFile) || (!!diff && isVeryLargeDiff(diff)));
  const changeBlocks = useMemo(
    () => (diff?.path === selectedFile?.path && diff && !largeDiff ? diffChangeBlocks(diff) : []),
    [diff, largeDiff, selectedFile?.path],
  );
  const [changeNavigation, setChangeNavigation] = useState<DiffNavigation | null>(null);
  const activeChangeNavigation =
    changeNavigation?.diff === diff && diff?.path === selectedFile?.path ? changeNavigation : null;
  const [review, setReview] = useState<ReviewSession | null>(null);
  const [filter, setFilter] = useState("");
  const [selection, setSelection] = useState<CodeSelection | null>(null);
  const [loading, setLoading] = useState(false);
  const [diffLoading, setDiffLoading] = useState(false);
  const [defaultFileViewMode, setDefaultFileViewMode] = useState(storedDefaultFileViewMode);
  const [fileViewMode, setFileViewMode] = useState<FileViewMode>(storedDefaultFileViewMode);
  const [fileEditDraft, setFileEditDraft] = useState<FileEditDraft | null>(null);
  const [fileEditLoading, setFileEditLoading] = useState(false);
  const [fileEditSaving, setFileEditSaving] = useState(false);
  const [fileEditRevision, setFileEditRevision] = useState(0);
  const [commitMessage, setCommitMessage] = useState("");
  const [commitRunning, setCommitRunning] = useState(false);
  const [revertRunning, setRevertRunning] = useState(false);
  const [commitGenerating, setCommitGenerating] = useState(false);
  const [error, setError] = useState("");
  const [notificationError, setNotificationError] = useState("");
  const [sidebarWidths, setSidebarWidths] = useState(storedSidebarWidths);
  const [simulatorSpace, setSimulatorSpace] = useState(storedSimulatorSpace);
  const [taskColumnRatios, setTaskColumnRatios] = useState(storedTaskColumnRatios);
  const [taskDetailsTab, setTaskDetailsTab] = useState<TaskDetailsTab>("details");
  const [sandboxSupported, setSandboxSupported] = useState<boolean | null>(null);
  const [browserSupported, setBrowserSupported] = useState(false);
  useEffect(() => {
    void invoke<boolean>("task_browser_supported")
      .then((supported) => setBrowserSupported(supported === true))
      .catch(() => setBrowserSupported(false));
  }, []);
  useEffect(() => {
    void invoke<boolean>("task_sandbox_supported")
      .then(setSandboxSupported)
      .catch(() => setSandboxSupported(false));
  }, []);
  const [taskView, setTaskView] = useState<TaskView>("list");
  const [taskFilter, setTaskFilter] = useState("");
  const [boardDrawerOpen, setBoardDrawerOpen] = useState(false);
  const [boardFolderError, setBoardFolderError] = useState("");
  const [boardTab, setBoardTab] = useState<BoardTab>("detail");
  const [boardAddingSubtaskId, setBoardAddingSubtaskId] = useState<string | null>(null);
  const [boardDrawHost, setBoardDrawHost] = useState<HTMLDivElement | null>(null);
  const [boardSandboxHost, setBoardSandboxHost] = useState<HTMLDivElement | null>(null);
  const [boardBrowserHost, setBoardBrowserHost] = useState<HTMLDivElement | null>(null);
  const [boardDetailHost, setBoardDetailHost] = useState<HTMLDivElement | null>(null);
  const [boardChangesHost, setBoardChangesHost] = useState<HTMLDivElement | null>(null);
  const [boardChatHost, setBoardChatHost] = useState<HTMLDivElement | null>(null);
  const [taskPendingChanges, setTaskPendingChanges] = useState<{
    taskId: string;
    location: RepositoryTask["location"];
    pending: boolean;
  } | null>(null);
  const [taskAssetSelections, setTaskAssetSelections] = useState<Record<string, string[]>>({});
  const [taskGridWidth, setTaskGridWidth] = useState(window.innerWidth);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => new Set());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsPage, setSettingsPage] = useState<SettingsPage>("general");
  const [terminalMounted, setTerminalMounted] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [taskTerminals, setTaskTerminals] = useState<
    { key: string; rootPath: string; taskId?: string }[]
  >([]);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    description: string;
    details?: string;
    actionLabel: string;
    action: () => void;
    cancel?: () => void;
  } | null>(null);
  const [agentApproval, setAgentApproval] = useState<AgentApproval | null>(null);
  const [mcpApprovals, setMcpApprovals] = useState<(AgentApproval & { taskId: string | null })[]>(
    [],
  );
  const [mcpRespondingRequestId, setMcpRespondingRequestId] = useState<number | null>(null);
  const [aiSettings, setAiSettings] = useState<AiSettings | null>(null);
  const [providerSettingsDraft, setProviderSettingsDraft] = useState<ProviderSettingsDraft>({
    activeProvider: "",
    providers: [],
    repositoryProviders: {},
  });
  const [onboardingProviderDraft, setOnboardingProviderDraft] =
    useState<ProviderSettingsEntry>(openRouterProvider);
  const [providerSettingsSaving, setProviderSettingsSaving] = useState(false);
  const [mcpServers, setMcpServers] = useState<McpServerDraft[]>([]);
  const [expandedMcpServer, setExpandedMcpServer] = useState<number | null>(null);
  const [mcpServersLoaded, setMcpServersLoaded] = useState(false);
  const [mcpServersSaving, setMcpServersSaving] = useState(false);
  const [mcpServersError, setMcpServersError] = useState("");
  const [mcpServersSaved, setMcpServersSaved] = useState(false);
  const [mcpServersDirty, setMcpServersDirty] = useState(false);
  const [mcpAuthStatuses, setMcpAuthStatuses] = useState<Record<string, string>>({});
  const mcpStatusRevision = useRef(0);
  const [mcpLoginPending, setMcpLoginPending] = useState<string | null>(null);
  const [mcpLoginStarted, setMcpLoginStarted] = useState<string | null>(null);
  const mcpLoginRef = useRef<string | null>(null);
  const [mcpLoginCancelling, setMcpLoginCancelling] = useState(false);
  const [chatModels, setChatModels] = useState<ChatModel[]>([]);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [modelsStatus, setModelsStatus] = useState("Loading models…");
  const [modelsRevision, setModelsRevision] = useState(0);
  const [aiSettingsError, setAiSettingsError] = useState("");
  const [authOnboardingOpen, setAuthOnboardingOpen] = useState(!completedOnboarding);
  const [authOnboardingLoading, setAuthOnboardingLoading] = useState(!completedOnboarding);
  const [providerTestLoading, setProviderTestLoading] = useState(false);
  const [providerTestResult, setProviderTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [runCommands, setRunCommands] = useState<Record<string, string>>(storedRunCommands);
  const [runCommandDraft, setRunCommandDraft] = useState("");
  const [runCommandPromptOpen, setRunCommandPromptOpen] = useState(false);
  const [settingsRunCommandDraft, setSettingsRunCommandDraft] = useState("");
  const [worktreeCleanupBusy, setWorktreeCleanupBusy] = useState(false);
  const [worktreeCleanupStatus, setWorktreeCleanupStatus] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const [userRules, setUserRules] = useState(storedUserRules);
  const [userRulesDraft, setUserRulesDraft] = useState(userRules);
  const [runStatus, setRunStatus] = useState<RunStatus>("idle");
  const [runOutputOpen, setRunOutputOpen] = useState(false);
  const [runOutput, setRunOutput] = useState("");
  const [runError, setRunError] = useState("");
  const [runExitCode, setRunExitCode] = useState<number | null>(null);
  const [chatDefaults, setChatDefaults] = useState(storedChatDefaults);
  const [agents, setAgents] = useState<ChatAgent[]>(storedAgents);
  const [agentDraft, setAgentDraft] = useState<ChatAgent>(() => ({ ...(agents[0] ?? newAgent()) }));
  const [agentDraftSources, setAgentDraftSources] = useState(agents);
  if (agentDraftSources !== agents) {
    const previous = agentDraftSources.find((agent) => agent.id === agentDraft.id);
    // Refresh only untouched saved roles; keep new roles and local edits intact.
    if (previous && JSON.stringify(agentDraft) === JSON.stringify(previous)) {
      const current = agents.find((agent) => agent.id === agentDraft.id) ?? agents[0] ?? newAgent();
      setAgentDraft({ ...current });
    }
    setAgentDraftSources(agents);
  }
  const [pipelines, setPipelines] = useState<Pipeline[]>(loadPipelines);
  const [defaultAgentId, setDefaultAgentId] = useState(
    () => fileStore.getItem(defaultAgentStorageKey) ?? "",
  );
  const defaultAgent = agents.find((agent) => agent.id === defaultAgentId) ?? null;
  const [favoriteModels, setFavoriteModels] = useState(storedChatModelFavorites);
  const favoriteModelIds = useMemo(() => new Set(favoriteModels), [favoriteModels]);
  const [commitMessageModel, setCommitMessageModel] = useState(storedCommitMessageModel);
  const [autoClearChatAfterCommit, setAutoClearChatAfterCommit] = useState(
    () => fileStore.getItem(autoClearChatAfterCommitStorageKey) === "true",
  );
  const [autoOpenEditedFile, setAutoOpenEditedFile] = useState(
    () => fileStore.getItem(autoOpenEditedFileStorageKey) === "true",
  );
  const [showFullFileDiff, setShowFullFileDiff] = useState(
    () => fileStore.getItem(showFullFileDiffStorageKey) === "true",
  );
  const [systemNotifications, setSystemNotifications] = useState(
    () => fileStore.getItem(systemNotificationsStorageKey) !== "false",
  );
  const [aiChatRunning, setAiChatRunning] = useState(false);
  const [aiChatStatus, setAiChatStatus] = useState("");
  const [aiChatDraft, setAiChatDraft] = useState("");
  const [chatQueues, setChatQueues] = useState<ChatQueues>(loadChatQueues);
  const chatQueuesRef = useRef(chatQueues);
  const startingPipelineRef = useRef(new Map<string, string>());
  const [pausedQueueKeys, setPausedQueueKeys] = useState<Set<string>>(() =>
    pauseRestoredChatQueues(new Set(), chatQueues, null, {}),
  );
  const pausedQueueKeysRef = useRef(pausedQueueKeys);
  const [initiallyPausedQueueKeys] = useState(() => new Set(pausedQueueKeys));
  const queueDispatchRef = useRef<(key: string) => void>(() => {});
  const queueBusyRef = useRef(new Set<string>());
  const aiChatRunningRef = useRef(false);
  const reviewRunQueueKeyRef = useRef<string | null>(null);
  const reviewRunSessionRef = useRef<ReviewSession | null>(null);
  const workspaceCompletionRef = useRef<WorkspaceCompletion | null>(null);
  const [aiChatUploads, setAiChatUploads] = useState<ChatAttachment[]>([]);
  const [aiChatModel, setAiChatModel] = useState(chatDefaults.default.model);
  const [aiChatServerModel, setAiChatServerModel] = useState<string | null>(null);
  const [aiChatEffort, setAiChatEffort] = useState<ChatEffort>(chatDefaults.default.effort);
  const [aiChatMode, setAiChatMode] = useState<AiChatMode>("default");
  const [aiChatPlan, setAiChatPlan] = useState<AiChatPlan | null>(null);
  const [agentUserInput, setAgentUserInput] = useState<AgentUserInput | null>(null);
  const [zenMode, setZenMode] = useState(false);
  const [workspaceNavigation, setWorkspaceNavigation] = useState(() =>
    parseWorkspaceNavigation(fileStore.getItem(workspaceNavigationStorageKey)),
  );
  const [selectedWorkspaceMode, setWorkspaceMode] = useState(workspaceNavigation.start);
  const [feedEnabled, setFeedEnabled] = useState(false);
  const workspaceMode =
    selectedWorkspaceMode === "feed" && !feedEnabled ? "workspace" : selectedWorkspaceMode;
  const saveWorkspaceNavigation = (navigation: WorkspaceNavigation) => {
    setWorkspaceNavigation(navigation);
    fileStore.setItem(workspaceNavigationStorageKey, JSON.stringify(navigation));
  };
  useEffect(() => {
    let active = true;
    let revision = 0;
    let wasEnabled = false;
    const update = (enabled: boolean) => {
      if (!active) return;
      const fallback = wasEnabled ? "tasks" : "workspace";
      wasEnabled = enabled;
      setFeedEnabled(enabled);
      if (!enabled) setWorkspaceMode((current) => (current === "feed" ? fallback : current));
    };
    const subscription = listen<boolean>("feed-settings-changed", (event) => {
      revision++;
      update(event.payload);
    });
    void subscription
      .then(() => {
        const current = revision;
        return invoke<boolean>("get_feed_enabled").then((value) => {
          if (current === revision) update(value);
        });
      })
      .catch(() => update(false));
    return () => {
      active = false;
      void subscription.then((unlisten) => unlisten()).catch(() => {});
    };
  }, []);
  const tasksTabActive = workspaceMode === "tasks";
  const taskMode =
    tasksTabActive ||
    ((workspaceMode === "workspace" || workspaceMode === "feed") && boardDrawerOpen);
  const inlineTaskMode = tasksTabActive && taskView === "list" && !zenMode;
  const boardMode = taskMode && !zenMode;
  const memoryMode = workspaceMode === "memory";
  const memoryFlushRef = useRef<(() => Promise<boolean>) | null>(null);
  const commentDrafts = useRef(new Map<string, string>());
  useEffect(() => {
    commentDrafts.current.clear();
  }, [repositoryRoot]);
  const memoryOpenRef = useRef<
    | ((
        path: string,
        query: string,
        signal: AbortSignal,
        expectedContent: string,
      ) => Promise<boolean>)
    | null
  >(null);
  const [searchSource, setSearchSource] = useState<{
    document: SearchDocument;
    query: string;
    request: number;
  } | null>(null);
  const [searchArchive, setSearchArchive] = useState<{
    session: ReviewSession;
    messageId: string;
    query: string;
  } | null>(null);
  useEffect(() => {
    setSearchSource(null);
    setSearchArchive(null);
  }, [repositoryRoot]);
  useEffect(() => {
    if (
      !searchSource ||
      searchSource.document.target.type !== "task" ||
      searchSource.document.target.messageId
    )
      return;
    const target = searchSource.document.target;
    return revealSearchSource(() => {
      const form = document.querySelector<HTMLElement>(
        `[data-search-task="${CSS.escape(target.taskId)}"]`,
      );
      return target.commentId
        ? (form?.querySelector<HTMLElement>(
            `[data-search-comment="${CSS.escape(target.commentId)}"]`,
          ) ?? null)
        : (form?.querySelector<HTMLElement>(
            searchSource.document.titleMatched || !searchSource.document.body
              ? ".task-details-title-input"
              : ".task-description-editor",
          ) ?? null);
    }, searchSource.query);
  }, [searchSource]);
  useEffect(() => {
    if (!searchArchive) return;
    return revealSearchSource(
      () =>
        document.querySelector<HTMLElement>(
          `[data-archive-message="${CSS.escape(searchArchive.messageId)}"]`,
        ),
      searchArchive.query,
    );
  }, [searchArchive]);
  const modeSwitchRef = useRef<(mode: WorkspaceMode) => void>(() => {});
  const [branchPrefix, setBranchPrefix] = useState(() =>
    repository ? loadBranchPrefix(repository.rootPath) : "feature/",
  );
  useEffect(() => {
    setBranchPrefix(repositoryRoot ? loadBranchPrefix(repositoryRoot) : "feature/");
  }, [repositoryRoot]);
  const [defaultBranchStart, setDefaultBranchStart] = useState(() =>
    repository ? loadDefaultBranchStart(repository.rootPath) : null,
  );
  const [defaultBranchRefs, setDefaultBranchRefs] = useState<BranchRefs | null>(null);
  useEffect(() => {
    setDefaultBranchStart(repositoryRoot ? loadDefaultBranchStart(repositoryRoot) : null);
    setDefaultBranchRefs(null);
  }, [repositoryRoot]);
  const [taskLocationDefault, setTaskLocationDefault] = useState(loadTaskLocationDefault);
  const [taskCommentSortDefault, setTaskCommentSortDefault] = useState(loadTaskCommentSortDefault);
  const [openNewTaskInDrawer, setOpenNewTaskInDrawer] = useState(loadOpenNewTaskInDrawer);
  const [closeKanbanModalOnOutsideClick, setCloseKanbanModalOnOutsideClick] = useState(
    loadCloseKanbanModalOnOutsideClick,
  );
  const [taskChangesRevision, setTaskChangesRevision] = useState(0);
  const [taskGitAction, setTaskGitAction] = useState<"fetch" | "pull" | "push" | null>(null);
  const [tasks, replaceTasks] = useState<RepositoryTask[]>([]);
  const tasksRef = useRef(tasks);
  const repositoryRef = useRef(repository);
  useLayoutEffect(() => {
    repositoryRef.current = repository;
  }, [repository]);
  const [taskStorageRoot, setTaskStorageRoot] = useState<string | null>(null);
  const [taskStatuses, setTaskStatusSettings] = useState(() => loadTaskStatuses(repositoryRoot));
  const boardStatusColumns = taskStatuses.statuses;
  const setTasks = useCallback(
    (update: RepositoryTask[] | ((current: RepositoryTask[]) => RepositoryTask[])) => {
      if (
        !repositoryRoot ||
        taskStorageRoot !== repositoryRoot ||
        repositoryRef.current?.rootPath !== repositoryRoot
      )
        return;
      const current = tasksRef.current;
      const next = typeof update === "function" ? update(current) : update;
      const updated = timestampTaskUpdates(
        current,
        reconcileTaskStatuses(next, loadTaskStatuses(repositoryRoot)),
      );
      tasksRef.current = updated;
      replaceTasks(updated);
      saveTasks(repositoryRoot, updated);
    },
    [repositoryRoot, taskStorageRoot],
  );
  const [boardDropTarget, setBoardDropTarget] = useState<{
    status: TaskBoardStatus;
    taskId: string | null;
    position: "before" | "after";
  } | null>(null);
  const [customFields, setCustomFields] = useState(loadTaskCustomFields);
  const [customFieldError, setCustomFieldError] = useState("");
  const syncMcpContextRef = useRef<() => Promise<void>>(async () => {});
  const mcpContextRootRef = useRef<string | null | undefined>(undefined);
  const taskDeletionBusyRef = useRef(false);
  const [taskArchiveOpen, setTaskArchiveOpen] = useState(false);
  const [taskArchiveBusy, setTaskArchiveBusy] = useState(false);
  const [taskArchiveReport, setTaskArchiveReport] = useState<{
    root: string;
    summary: string;
    skipped: { taskId: string; reason: string }[];
  } | null>(null);
  const githubInbox = useGitHubInbox({
    rootPath: repository?.rootPath,
    ready: !!repository && taskStorageRoot === repository.rootPath,
    tasks,
    setTasks,
    makeTask: (item) =>
      normalizeTask(
        {
          id: crypto.randomUUID(),
          title: item.title,
          ...taskLocationFields(
            taskLocationDefault,
            repository ? loadDefaultBranchStart(repository.rootPath) : null,
          ),
          chatMode: "default",
          chatAgent: defaultAgent,
          ...agentChatConfig(defaultAgent),
          verifyCompletion: loadCompletionDefault(),
        },
        chatDefaults,
      )!,
  });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const [collapsedTaskIds, setCollapsedTaskIds] = useState<Set<string>>(() => new Set());
  const [taskDrafts, setTaskDrafts] = useState<Record<string, string>>({});
  const [taskRuns, setTaskRuns] = useState<Record<string, TaskRun>>({});
  const [taskStartingIds, setTaskStartingIds] = useState<Set<string>>(() => new Set());
  const [newTaskDrafts, setNewTaskDrafts] = useState<Record<string, string>>({});
  const [playbooks, setPlaybooks] = useState<Playbook[]>(storedPlaybooks);
  const [playbookDraft, setPlaybookDraft] = useState<Playbook>(() => ({
    ...(playbooks[0] ?? newPlaybook()),
  }));
  const [selectedPlaybookId, setSelectedPlaybookId] = useState(playbookDraft.id);
  const [playbookError, setPlaybookError] = useState("");
  const [playbookSaveNotice, setPlaybookSaveNotice] = useState("");
  const [variablePrompt, setVariablePrompt] = useState<{
    playbook: Playbook;
    taskId: string | null;
  } | null>(null);
  useEffect(() => {
    setVariablePrompt(null);
  }, [
    workspaceMode,
    taskMode,
    selectedTaskId,
    repository?.rootPath,
    review?.baseOid,
    review?.mode,
    review?.baseRef,
    review?.compareRef,
  ]);
  const workspaceCacheRef = useRef<Partial<Record<Comparison["mode"], WorkspaceCache>>>({});
  const taskGridRef = useRef<HTMLDivElement>(null);
  const comparisonLoadRef = useRef(0);
  const fileLoadRef = useRef(0);
  const fileEditLoadRef = useRef(0);
  const aiChatCancelRequested = useRef(false);
  const agentApprovalRef = useRef<AgentApproval | null>(null);
  const agentInputRef = useRef<AgentUserInput | null>(null);
  const aiChatTurnRef = useRef<AiChatAccepted | null>(null);
  const workspaceChatFinishingRef = useRef(false);
  const aiChatTurnModeRef = useRef<AiChatMode>("default");
  const aiChatTimelineRef = useRef<ChatMessage[]>([]);
  const aiChatDeltaBufferRef = useRef("");
  const aiChatDeltaFrameRef = useRef<number | null>(null);
  const aiChatImageImportingRef = useRef(false);
  const taskRunsRef = useRef<Record<string, TaskRun>>({});
  const taskDeltaBufferRef = useRef(new Map<string, string>());
  const pendingSteerEventsRef = useRef(new Map<string, AgentTurnEvent[]>());
  const assistantSteerBoundariesRef = useRef(new WeakMap<AiChatAccepted, AssistantSteerBoundary>());
  const taskDeltaFrameRef = useRef<number | null>(null);
  const taskControlConfirmationRef = useRef<(() => void) | null>(null);
  const systemNotificationsRef = useRef(systemNotifications);
  useLayoutEffect(() => {
    systemNotificationsRef.current = systemNotifications;
  }, [systemNotifications]);
  const notificationListenerReadyRef = useRef<Promise<void> | null>(null);
  const notificationPermissionRef = useRef<Promise<boolean> | null>(null);
  const notificationPermissionRequestedRef = useRef(false);
  const openNotificationRef = useRef<(target: NotificationTarget) => void>(() => {});
  const taskStartingRef = useRef(new Set<string>());
  const [aiChatTimeline, setAiChatTimeline] = useState<ChatMessage[]>([]);
  const runTaskRef = useRef<string | null>(null);
  const runStopRequestedRef = useRef(false);
  const runOutputBufferRef = useRef("");
  const runOutputFrameRef = useRef<number | null>(null);
  const runSuccessTimerRef = useRef<number | null>(null);
  const runOutputBottomRef = useRef<HTMLDivElement>(null);
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const reviewRef = useRef<ReviewSession | null>(null);
  const telegramRunsRef = useRef(
    new Map<
      string,
      {
        connectionId: string;
        journalId: string;
        root: string;
        updateId: number;
        result: string;
        notices: Promise<void>;
      }
    >(),
  );
  const telegramAttentionRef = useRef(
    new Map<
      string,
      {
        root: string;
        connectionId: string;
        taskId: string | null;
        requestId: number;
        kind: "question" | "approval";
      }
    >(),
  );
  const telegramReplyTokensRef = useRef(new Map<number, string>());
  const telegramSendingKeysRef = useRef(new Set<string>());
  const changedPathsRef = useRef<string[]>([]);

  const activeChatContext = useMemo<ChatContext>(() => ({ scope: "diff", items: [] }), []);

  useEffect(() => {
    let disposed = false;
    let unregister: (() => void) | null = null;
    const ready = onAction((event) => {
      if (event.actionId !== "tap" && event.actionId !== "open-agent") return;
      const extra = event.notification?.extra;
      if (typeof extra?.windowLabel !== "string" || typeof extra.repositoryRoot !== "string")
        return;
      if (extra.taskId !== null && typeof extra.taskId !== "string") return;
      const target = extra as NotificationTarget;
      void invoke<string>("notification_target_window", {
        repositoryRoot: target.repositoryRoot,
        originalWindow: target.windowLabel,
      })
        .then((label) => {
          if (!disposed && label === getCurrentWindow().label) openNotificationRef.current(target);
        })
        .catch((reason) => {
          if (!disposed) setNotificationError(message(reason));
        });
    }).then(async (listener) => {
      if (disposed) return listener.unregister();
      unregister = () => {
        void listener.unregister();
      };
      await registerActionTypes([{ id: "agent", actions: [{ id: "open-agent", title: "Open" }] }]);
    });
    notificationListenerReadyRef.current = ready;
    void ready.catch((reason) => setError(message(reason)));
    return () => {
      disposed = true;
      unregister?.();
      notificationListenerReadyRef.current = null;
    };
  }, []);

  const notificationAllowed = async () => {
    await notificationListenerReadyRef.current;
    if (!notificationPermissionRef.current) {
      notificationPermissionRef.current = (async () => {
        if (await isPermissionGranted()) return true;
        if (notificationPermissionRequestedRef.current) return false;
        notificationPermissionRequestedRef.current = true;
        return (await requestPermission()) === "granted";
      })().finally(() => {
        notificationPermissionRef.current = null;
      });
    }
    return await notificationPermissionRef.current;
  };

  const notifyAgent = (taskId: string | null, body: string) => {
    const currentRepository = repositoryRef.current;
    if (!systemNotificationsRef.current || !currentRepository) return;
    const target: NotificationTarget = {
      windowLabel: getCurrentWindow().label,
      repositoryRoot: currentRepository.rootPath,
      taskId,
    };
    const taskTitle = taskId
      ? (tasksRef.current.find((task) => task.id === taskId)?.title ?? "Task")
      : "Workspace";
    void (async () => {
      if (!(await notificationAllowed())) return;
      if (
        !systemNotificationsRef.current ||
        repositoryRef.current?.rootPath !== target.repositoryRoot
      )
        return;
      sendNotification({
        title: `${currentRepository.name} · ${taskTitle}`,
        body,
        extra: target,
        actionTypeId: "agent",
      });
    })().catch((reason) => setError(message(reason)));
  };

  const loadOnboardingAuth = async () => {
    setAuthOnboardingLoading(true);
    setAiSettingsError("");
    setProviderTestResult(null);
    try {
      const settings = await invoke<AiSettings>("load_ai_settings");
      setAiSettings(settings);
      setProviderSettingsDraft(providerDraft(settings));
      setOnboardingProviderDraft(
        settings.providers.find(
          (provider) =>
            provider.id ===
            (settings.repositoryProviders[repository?.rootPath ?? ""] ?? settings.activeProvider),
        ) ?? openRouterProvider,
      );
      if (!settings.providers.length) setAuthOnboardingOpen(true);
    } catch (reason) {
      setAiSettingsError(message(reason));
    } finally {
      setAuthOnboardingLoading(false);
    }
  };

  const chatRequestContext = useMemo<ChatRequestContext>(() => {
    let attachments: ChatAttachment[] = [];
    if (selection) attachments = [{ kind: "selectedLines", selection }];
    else if (selectedFile && !selectedFile.binary)
      attachments = [{ kind: "file", path: selectedFile.path }];
    return { mode: "auto", attachments: [...attachments, ...aiChatUploads] };
  }, [selectedFile, selection, aiChatUploads]);
  const activeQueueKey = taskMode
    ? selectedTaskId && repository
      ? taskQueueKey(repository.rootPath, selectedTaskId)
      : null
    : review
      ? reviewQueueKey(review)
      : null;
  const visibleSpeechChat =
    repository &&
    !settingsOpen &&
    !memoryMode &&
    (!taskMode ||
      (selectedTaskId && (!boardMode || ((inlineTaskMode || boardDrawerOpen) && boardChatHost))))
      ? activeQueueKey
      : null;
  const visibleSpeechChatRef = useRef(visibleSpeechChat);
  useLayoutEffect(() => {
    visibleSpeechChatRef.current = visibleSpeechChat;
    return () => {
      visibleSpeechChatRef.current = null;
      stopChatSpeech();
    };
  }, [visibleSpeechChat]);
  useEffect(() => {
    const stopWhenHidden = () => {
      if (document.visibilityState !== "visible" || !document.hasFocus()) stopAutomaticSpeech();
    };
    window.addEventListener("blur", stopAutomaticSpeech);
    document.addEventListener("visibilitychange", stopWhenHidden);
    return () => {
      window.removeEventListener("blur", stopAutomaticSpeech);
      document.removeEventListener("visibilitychange", stopWhenHidden);
    };
  }, []);
  const changeQueue = (
    key: string,
    change: (items: QueuedChatMessage[]) => QueuedChatMessage[],
  ) => {
    const next = { ...chatQueuesRef.current, [key]: change(chatQueuesRef.current[key] ?? []) };
    if (!next[key].length) delete next[key];
    chatQueuesRef.current = next;
    setChatQueues(next);
    saveChatQueues(next);
  };
  const updatePausedQueues = (next: Set<string>) => {
    if (next === pausedQueueKeysRef.current) return;
    pausedQueueKeysRef.current = next;
    setPausedQueueKeys(next);
  };
  const setQueuePaused = (key: string, paused: boolean) => {
    const next = new Set(pausedQueueKeysRef.current);
    if (paused) next.add(key);
    else next.delete(key);
    updatePausedQueues(next);
  };
  const removeQueued = (key: string, id: string, deleteImages = false) => {
    const item = chatQueuesRef.current[key]?.find((entry) => entry.id === id);
    if (!item) return;
    changeQueue(key, (items) => items.filter((entry) => entry.id !== id));
    if (deleteImages)
      for (const attachment of item.context.attachments)
        if (isChatUpload(attachment))
          void invoke("remove_chat_image", { path: attachment.path }).catch((reason) =>
            setError(message(reason)),
          );
  };

  const runCommand = repository ? (runCommands[repository.rootPath] ?? "") : "";

  const resetRunOutput = () => {
    runOutputBufferRef.current = "";
    if (runOutputFrameRef.current !== null) cancelAnimationFrame(runOutputFrameRef.current);
    runOutputFrameRef.current = null;
    setRunOutput("");
    setRunError("");
    setRunExitCode(null);
  };

  const appendRunOutput = (data: string) => {
    runOutputBufferRef.current = `${runOutputBufferRef.current}${data}`.slice(-200_000);
    if (runOutputFrameRef.current !== null) return;
    runOutputFrameRef.current = requestAnimationFrame(() => {
      runOutputFrameRef.current = null;
      setRunOutput(runOutputBufferRef.current);
    });
  };

  const flushRunOutput = () => {
    if (runOutputFrameRef.current !== null) cancelAnimationFrame(runOutputFrameRef.current);
    runOutputFrameRef.current = null;
    setRunOutput(runOutputBufferRef.current);
  };

  const clearRunSuccessTimer = () => {
    if (runSuccessTimerRef.current !== null) window.clearTimeout(runSuccessTimerRef.current);
    runSuccessTimerRef.current = null;
  };

  const saveRunCommand = (command: string) => {
    if (!repository) return;
    const value = command.trim();
    setRunCommands((current) => {
      const next = { ...current, ...storedRunCommands() };
      if (value) next[repository.rootPath] = value;
      else delete next[repository.rootPath];
      return next;
    });
    clearRunSuccessTimer();
    setRunStatus("idle");
    resetRunOutput();
  };

  const startRepositoryRun = async (command = runCommand) => {
    if (!repository || runStatus === "running") return;
    const value = command.trim();
    if (!value) {
      setRunCommandDraft("");
      setRunCommandPromptOpen(true);
      return;
    }
    clearRunSuccessTimer();
    resetRunOutput();
    const taskId = crypto.randomUUID();
    runTaskRef.current = taskId;
    runStopRequestedRef.current = false;
    setRunStatus("running");
    try {
      await invoke("run_repository_command", { taskId, command: value });
    } catch (reason) {
      if (runTaskRef.current !== taskId) return;
      runTaskRef.current = null;
      setRunStatus("failed");
      setRunError(message(reason));
    }
  };

  const stopRepositoryRun = async () => {
    if (runStatus !== "running") return;
    runStopRequestedRef.current = true;
    setRunStatus("stopping");
    try {
      await invoke("cancel_repository_run");
    } catch (reason) {
      runStopRequestedRef.current = false;
      setRunStatus("running");
      setRunError(message(reason));
    }
  };

  const saveAndRunCommand = () => {
    const value = runCommandDraft.trim();
    if (!value) return;
    saveRunCommand(value);
    setRunCommandPromptOpen(false);
    void startRepositoryRun(value);
  };

  const appendAiChatTimeline = (entry: ChatMessage) => {
    aiChatTimelineRef.current = [...aiChatTimelineRef.current, entry];
    setAiChatTimeline(aiChatTimelineRef.current);
  };

  const flushAiChatDeltas = () => {
    if (aiChatDeltaFrameRef.current !== null) cancelAnimationFrame(aiChatDeltaFrameRef.current);
    aiChatDeltaFrameRef.current = null;
    const delta = aiChatDeltaBufferRef.current;
    aiChatDeltaBufferRef.current = "";
    if (!delta) return;
    const timeline = [...aiChatTimelineRef.current];
    const current = timeline[timeline.length - 1];
    if (!current || current.role !== "assistant" || current.appliedDiffs?.length || current.tool)
      appendAiChatTimeline({
        id: crypto.randomUUID(),
        role: "assistant",
        body: delta,
        createdAt: new Date().toISOString(),
        selection: null,
        snapshotId: null,
        suggestions: [],
        contexts: [],
      });
    else {
      timeline[timeline.length - 1] = { ...current, body: `${current.body}${delta}` };
      aiChatTimelineRef.current = timeline;
      setAiChatTimeline(timeline);
    }
  };

  const appendAiChatDelta = (delta: string) => {
    aiChatDeltaBufferRef.current += delta;
    if (aiChatDeltaFrameRef.current !== null) return;
    aiChatDeltaFrameRef.current = requestAnimationFrame(flushAiChatDeltas);
  };

  const resetAiChatTimeline = () => {
    aiChatDeltaBufferRef.current = "";
    if (aiChatDeltaFrameRef.current !== null) cancelAnimationFrame(aiChatDeltaFrameRef.current);
    aiChatDeltaFrameRef.current = null;
    aiChatTimelineRef.current = [];
    setAiChatTimeline([]);
  };

  const visibleReviewRunSession = () => {
    const current = reviewRef.current;
    return current && reviewQueueKey(current) === reviewRunQueueKeyRef.current ? current : null;
  };

  const persistAiChatTimeline = async (savedPlan?: ChatMessage, refresh = true) => {
    const entries = persistedChatEntries(aiChatTimelineRef.current);
    const current = visibleReviewRunSession() ?? reviewRunSessionRef.current;
    let saved = true;
    if ((entries.length || savedPlan) && current) {
      const previous = savedPlan
        ? current.chatMessages.map((entry) => (entry.id === savedPlan.id ? savedPlan : entry))
        : current.chatMessages;
      const next = { ...current, chatMessages: mergeChatEntries(previous, entries).slice(-100) };
      reviewRunSessionRef.current = next;
      if (reviewRef.current && reviewQueueKey(reviewRef.current) === reviewQueueKey(next)) {
        reviewRef.current = next;
        setReview(next);
      }
      try {
        await invoke("save_review", { session: next });
      } catch (reason) {
        setError(message(reason));
        saved = false;
      }
    }
    if (refresh)
      await refreshRef.current().catch((reason) => {
        setError(message(reason));
        saved = false;
      });
    return saved;
  };

  useEffect(() => {
    fileStore.setItem(sidebarStorageKey, JSON.stringify(sidebarWidths));
  }, [sidebarWidths]);

  useEffect(() => {
    fileStore.setItem(simulatorStorageKey, JSON.stringify(simulatorSpace));
  }, [simulatorSpace]);

  useEffect(() => {
    fileStore.setItem(taskColumnStorageKey, JSON.stringify(taskColumnRatios));
  }, [taskColumnRatios]);

  useLayoutEffect(() => {
    const grid = taskGridRef.current;
    if (!grid) return;
    const observer = new ResizeObserver(() => {
      if (grid.clientWidth) setTaskGridWidth(grid.clientWidth);
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    fileStore.setItem(autoOpenEditedFileStorageKey, String(autoOpenEditedFile));
  }, [autoOpenEditedFile]);

  useEffect(() => {
    fileStore.setItem(showFullFileDiffStorageKey, String(showFullFileDiff));
  }, [showFullFileDiff]);

  useEffect(() => {
    fileStore.setItem(systemNotificationsStorageKey, String(systemNotifications));
  }, [systemNotifications]);

  useEffect(() => {
    fileStore.setItem(defaultFileViewModeStorageKey, defaultFileViewMode);
  }, [defaultFileViewMode]);

  useEffect(() => {
    fileStore.setItem(agentsStorageKey, JSON.stringify(agents));
  }, [agents]);

  useEffect(() => {
    fileStore.setItem(defaultAgentStorageKey, defaultAgentId);
  }, [defaultAgentId]);

  useEffect(() => {
    fileStore.setItem(playbookStorageKey, JSON.stringify(playbooks));
  }, [playbooks]);

  useEffect(() => {
    fileStore.setItem(runCommandStorageKey, JSON.stringify(runCommands));
  }, [runCommands]);

  useEffect(() => {
    fileStore.setItem(chatDefaultsStorageKey, JSON.stringify(chatDefaults));
  }, [chatDefaults]);

  useEffect(() => {
    fileStore.setItem(chatModelFavoritesStorageKey, JSON.stringify(favoriteModels));
  }, [favoriteModels]);

  useEffect(() => {
    fileStore.setItem(commitMessageModelStorageKey, commitMessageModel);
  }, [commitMessageModel]);

  useEffect(() => {
    fileStore.setItem(autoClearChatAfterCommitStorageKey, String(autoClearChatAfterCommit));
  }, [autoClearChatAfterCommit]);
  useEffect(() => {
    fileStore.setItem(autoFetchPullOnBranchSwitchStorageKey, String(autoFetchPullOnBranchSwitch));
  }, [autoFetchPullOnBranchSwitch]);

  useEffect(() => {
    saveTaskLocationDefault(taskLocationDefault);
  }, [taskLocationDefault]);
  useEffect(() => {
    saveTaskCommentSortDefault(taskCommentSortDefault);
  }, [taskCommentSortDefault]);
  useEffect(() => {
    saveOpenNewTaskInDrawer(openNewTaskInDrawer);
  }, [openNewTaskInDrawer]);
  useEffect(() => {
    saveCloseKanbanModalOnOutsideClick(closeKanbanModalOnOutsideClick);
  }, [closeKanbanModalOnOutsideClick]);

  const resetRepositoryTasks = useEffectEvent((root: string | null) => {
    telegramAttentionRef.current.clear();
    telegramReplyTokensRef.current.clear();
    setTaskStorageRoot(null);
    setTaskStatusSettings(loadTaskStatuses(root));
    setTaskView(root ? loadTaskView(root) : "list");
    setTaskFilter("");
    setTaskArchiveOpen(false);
    setTaskArchiveReport(null);
    setBoardDrawerOpen(false);
    setBoardAddingSubtaskId(null);
    tasksRef.current = root ? loadTasks(root, chatDefaults) : [];
    replaceTasks(tasksRef.current);
    setTaskStorageRoot(root);
    setSelectedTaskId(null);
    setTaskAssetSelections({});
    setCollapsedTaskIds(root ? loadCollapsedTaskIds(root) : new Set());
    setTaskRuns({});
    taskRunsRef.current = {};
    taskDeltaBufferRef.current.clear();
    if (taskDeltaFrameRef.current !== null) cancelAnimationFrame(taskDeltaFrameRef.current);
    taskDeltaFrameRef.current = null;
    taskStartingRef.current.clear();
    setTaskStartingIds(new Set());
  });
  useEffect(() => {
    resetRepositoryTasks(repositoryRoot);
  }, [repositoryRoot]);

  useEffect(() => {
    if (repositoryRoot && taskStorageRoot === repositoryRoot)
      saveTaskView(repositoryRoot, taskView);
  }, [repositoryRoot, taskStorageRoot, taskView]);

  useEffect(() => {
    if (repositoryRoot && taskStorageRoot === repositoryRoot)
      saveCollapsedTaskIds(repositoryRoot, collapsedTaskIds);
  }, [repositoryRoot, taskStorageRoot, collapsedTaskIds]);

  useEffect(() => {
    taskRunsRef.current = taskRuns;
  }, [taskRuns]);

  useEffect(() => {
    if (!review?.agentThreadId) return;
    if (!tasks.some((task) => task.agentThreadId === review.agentThreadId)) return;
    const detached = { ...review, agentThreadId: null };
    reviewRef.current = detached;
    setReview(detached);
    void invoke("save_review", { session: detached }).catch((reason) => setError(message(reason)));
  }, [review, tasks]);

  const syncTaskView = useEffectEvent((root: string) => {
    const view = loadTaskView(root);
    if (view === taskView) return;
    setTaskView(view);
    if (view === "list") setBoardDrawerOpen(false);
  });

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === workspaceNavigationStorageKey)
        setWorkspaceNavigation(
          parseWorkspaceNavigation(fileStore.getItem(workspaceNavigationStorageKey)),
        );
      if (event.key === pipelinesStorageKey) setPipelines(loadPipelines());
      if (event.key === agentsStorageKey) setAgents(storedAgents());
      if (event.key === defaultAgentStorageKey)
        setDefaultAgentId(fileStore.getItem(defaultAgentStorageKey) ?? "");
      if (event.key === playbookStorageKey) setPlaybooks(storedPlaybooks());
      if (event.key === runCommandStorageKey) setRunCommands(storedRunCommands());
      if (event.key === chatDefaultsStorageKey) setChatDefaults(storedChatDefaults());
      if (event.key === chatQueueStorageKey) {
        const queues = loadChatQueues();
        updatePausedQueues(
          pauseRestoredChatQueues(
            pausedQueueKeysRef.current,
            queues,
            repositoryRef.current?.rootPath ?? null,
            chatQueuesRef.current,
          ),
        );
        chatQueuesRef.current = queues;
        setChatQueues(queues);
      }
      if (event.key === chatModelFavoritesStorageKey) setFavoriteModels(storedChatModelFavorites());
      if (event.key === commitMessageModelStorageKey)
        setCommitMessageModel(storedCommitMessageModel());
      if (event.key === autoClearChatAfterCommitStorageKey)
        setAutoClearChatAfterCommit(event.newValue === "true");
      if (event.key === autoFetchPullOnBranchSwitchStorageKey)
        setAutoFetchPullOnBranchSwitch(event.newValue === "true");
      if (event.key === defaultFileViewModeStorageKey)
        setDefaultFileViewMode(storedDefaultFileViewMode());
      if (event.key === systemNotificationsStorageKey) {
        const enabled = event.newValue !== "false";
        systemNotificationsRef.current = enabled;
        setSystemNotifications(enabled);
      }
      if (repositoryRoot && event.key === branchPrefixStorageKey(repositoryRoot))
        setBranchPrefix(loadBranchPrefix(repositoryRoot));
      if (repositoryRoot && event.key === defaultBranchStartStorageKey(repositoryRoot))
        setDefaultBranchStart(loadDefaultBranchStart(repositoryRoot));
      if (event.key === "chaoticreview.task-location-default")
        setTaskLocationDefault(loadTaskLocationDefault());
      if (event.key === taskCommentSortStorageKey)
        setTaskCommentSortDefault(loadTaskCommentSortDefault());
      if (event.key === "chaoticreview.open-new-task-in-drawer")
        setOpenNewTaskInDrawer(loadOpenNewTaskInDrawer());
      if (event.key === "chaoticreview.close-kanban-modal-on-outside-click")
        setCloseKanbanModalOnOutsideClick(loadCloseKanbanModalOnOutsideClick());
      if (event.key === customFieldsStorageKey) setCustomFields(loadTaskCustomFields());
      if (event.key === onboardingPreference && event.newValue !== null)
        setAuthOnboardingOpen(false);
      if (repositoryRoot && event.key === taskStorageKey(repositoryRoot)) {
        tasksRef.current = loadTasks(repositoryRoot, chatDefaults);
        replaceTasks(tasksRef.current);
      }
      if (repositoryRoot && event.key === taskStatusStorageKey(repositoryRoot)) {
        setTaskStatusSettings(loadTaskStatuses(repositoryRoot));
        tasksRef.current = loadTasks(repositoryRoot, chatDefaults);
        replaceTasks(tasksRef.current);
      }
      if (repositoryRoot && event.key === "chaoticreview.task-view") syncTaskView(repositoryRoot);
      if (repositoryRoot && event.key === "chaoticreview.collapsed-tasks")
        setCollapsedTaskIds(loadCollapsedTaskIds(repositoryRoot));
    };
    const storageError = (event: Event) => setError((event as CustomEvent<string>).detail);
    window.addEventListener("storage", sync);
    window.addEventListener("frontend-storage-error", storageError);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("frontend-storage-error", storageError);
    };
  }, [repositoryRoot, chatDefaults]);

  useEffect(
    () => () => {
      if (runOutputFrameRef.current !== null) cancelAnimationFrame(runOutputFrameRef.current);
      if (aiChatDeltaFrameRef.current !== null) cancelAnimationFrame(aiChatDeltaFrameRef.current);
      if (taskDeltaFrameRef.current !== null) cancelAnimationFrame(taskDeltaFrameRef.current);
      taskDeltaBufferRef.current.clear();
      clearRunSuccessTimer();
    },
    [],
  );

  useEffect(() => {
    reviewRef.current = review;
  }, [review]);

  const initializeAuth = useEffectEvent(() => {
    void loadOnboardingAuth();
  });
  useEffect(() => {
    initializeAuth();
  }, []);

  useEffect(() => {
    const root = repository?.rootPath ?? null;
    if (root && taskStorageRoot !== root) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let published: Promise<void> | undefined;
    const publish = () => {
      clearTimeout(timer);
      return (published ??= invoke<void>("set_mcp_context", {
        input: {
          repositoryRoot: root,
          context: activeChatContext,
          baseOid: review?.baseOid ?? null,
          mode: comparison?.mode ?? null,
          baseRef: comparison?.baseRef ?? null,
          compareRef: comparison?.compareRef ?? null,
          comments: review?.comments ?? [],
          customFields,
          tasks: tasks.map(taskMcpContext),
          githubNotifications: githubInbox.notificationsContext,
        },
        taskCreationDefaults: {
          chatAgent: defaultAgent,
          ...taskLocationFields(taskLocationDefault, defaultBranchStart),
        },
      }).catch((reason) => {
        published = undefined;
        throw reason;
      }));
    };
    syncMcpContextRef.current = publish;
    if (mcpContextRootRef.current !== root) {
      mcpContextRootRef.current = root;
      void publish().catch((reason) => setError(message(reason)));
    } else
      timer = setTimeout(() => {
        void publish().catch((reason) => setError(message(reason)));
      }, 150);
    return () => clearTimeout(timer);
  }, [
    repository?.rootPath,
    taskStorageRoot,
    activeChatContext,
    review?.baseOid,
    review?.comments,
    comparison?.mode,
    comparison?.baseRef,
    comparison?.compareRef,
    tasks,
    customFields,
    githubInbox.notificationsContext,
    defaultAgent,
    taskLocationDefault,
    defaultBranchStart,
  ]);

  useEffect(() => {
    const clear = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setSelection(null);
    };
    window.addEventListener("keydown", clear);
    return () => window.removeEventListener("keydown", clear);
  }, []);

  useEffect(() => {
    const switchWorkspace = (event: KeyboardEvent) => {
      if (!repository || settingsOpen || !(event.metaKey || event.ctrlKey)) return;
      const mode = /^[1-3]$/.test(event.key) ? workspaceModes[Number(event.key) - 1] : undefined;
      if (!mode) return;
      event.preventDefault();
      modeSwitchRef.current(mode);
    };
    window.addEventListener("keydown", switchWorkspace);
    return () => window.removeEventListener("keydown", switchWorkspace);
  }, [repository, settingsOpen]);

  const flushTaskDeltas = (taskId?: string) => {
    let next = taskRunsRef.current;
    for (const [id, delta] of taskDeltaBufferRef.current) {
      if (taskId !== undefined && taskId !== id) continue;
      taskDeltaBufferRef.current.delete(id);
      const run = next[id];
      if (run)
        next = {
          ...next,
          [id]: {
            ...run,
            timeline: applyChatEvent(run.timeline, {
              ...run.accepted,
              kind: "assistantDelta",
              delta,
            }),
          },
        };
    }
    if (!taskDeltaBufferRef.current.size && taskDeltaFrameRef.current !== null) {
      cancelAnimationFrame(taskDeltaFrameRef.current);
      taskDeltaFrameRef.current = null;
    }
    if (next !== taskRunsRef.current) {
      taskRunsRef.current = next;
      setTaskRuns(next);
    }
  };

  const handleTaskEvent = (
    taskId: string,
    update: ChatTimelineEvent,
    afterVerification = false,
  ) => {
    if (update.kind === "fileChanged" || update.kind === "completed")
      setTaskChangesRevision((value) => value + 1);
    const run = taskRunsRef.current[taskId];
    if (!run || (run.completion?.cancelCheck && !afterVerification)) return;
    if (update.kind === "completed" && run.completion?.stopped && !afterVerification)
      update = { ...update, kind: "cancelled" };
    if (update.kind === "assistantDelta") {
      if (!update.delta) return;
      taskDeltaBufferRef.current.set(
        taskId,
        (taskDeltaBufferRef.current.get(taskId) ?? "") + update.delta,
      );
      if (taskDeltaFrameRef.current === null)
        taskDeltaFrameRef.current = requestAnimationFrame(() => {
          taskDeltaFrameRef.current = null;
          flushTaskDeltas();
        });
      return;
    }
    const replaceRun = (next: TaskRun) => {
      taskRunsRef.current = { ...taskRunsRef.current, [taskId]: next };
      setTaskRuns(taskRunsRef.current);
    };
    if (update.kind === "planUpdated") {
      replaceRun({ ...run, plan: { explanation: update.explanation, plan: update.plan ?? [] } });
      return;
    }
    let timeline = applyChatEvent(run.timeline, update);
    if (
      update.kind === "assistantMessageCompleted" &&
      update.message === "commentary" &&
      !update.discardAssistantDraft
    ) {
      const key = repositoryRef.current
        ? taskQueueKey(repositoryRef.current.rootPath, taskId)
        : null;
      readCompletedResponse(visibleSpeechChatRef.current, key, timeline);
    }
    if (update.kind === "fileChanged") {
      replaceRun({ ...run, timeline });
      return;
    }
    if (update.kind === "toolStarted") {
      replaceRun({ ...run, status: update.label ?? "Using repository tools…", timeline });
      return;
    }
    if (update.kind === "toolFinished") {
      replaceRun({ ...run, status: "Continuing…", timeline });
      return;
    }
    if (update.kind === "completed" || update.kind === "cancelled" || update.kind === "failed") {
      if (
        update.kind === "completed" &&
        run.completion &&
        !afterVerification &&
        !tasksRef.current.find((task) => task.id === taskId)?.completed
      ) {
        checkTaskCompletion(taskId, run, timeline, update, replaceRun);
        return;
      }
      const runStatus = update.kind;
      const steerBoundary = assistantSteerBoundariesRef.current.get(run.accepted);
      const plan =
        run.mode === "plan" && update.kind === "completed"
          ? finalizePlanOutput(timeline, steerBoundary?.steeredPlan)
          : null;
      timeline = plan?.timeline ?? timeline;
      const messages = persistedChatEntries(
        update.kind === "failed" && !afterVerification
          ? timeline.filter((entry) => entry.tool)
          : timeline,
      );
      setTasks((current) =>
        current.map((task) => {
          if (task.id !== taskId) return task;
          const history = mergeChatEntries(
            task.chatMessages.map((entry) =>
              entry.id === run.messageId
                ? {
                    ...entry,
                    runStatus,
                    runError: update.kind === "failed" ? update.message : undefined,
                  }
                : entry.id === plan?.savedPlan?.id
                  ? plan.savedPlan
                  : entry,
            ),
            messages,
          );
          return {
            ...task,
            chatMessages: history,
            planReady: plan?.isPlan ?? false,
            unreadAgentResult: update.kind !== "cancelled",
          };
        }),
      );
      if (run.schedule)
        void finishSchedule(
          run.schedule,
          update.kind,
          update.kind === "failed" ? (update.message ?? "Agent failed") : null,
        ).catch((reason) => setError(message(reason)));
      const nextRuns = { ...taskRunsRef.current };
      delete nextRuns[taskId];
      taskRunsRef.current = nextRuns;
      setTaskRuns(nextRuns);
      const key = repositoryRef.current
        ? taskQueueKey(repositoryRef.current.rootPath, taskId)
        : null;
      const agentMessages = afterVerification ? messages.slice(0, -1) : messages;
      if (update.kind === "completed")
        readCompletedResponse(visibleSpeechChatRef.current, key, agentMessages);
      if (key && run.pipeline) {
        updatePipelineMessage(
          key,
          run.pipeline.runId,
          run.messageId,
          update.kind,
          update.kind === "failed" ? (update.message ?? "Agent failed") : null,
          [...(run.savedResultIds ?? []), ...messages.map((entry) => entry.id)],
        );
        if (update.kind === "completed") removeQueued(key, run.messageId);
      }
      if (key && update.kind === "completed")
        window.setTimeout(() => queueDispatchRef.current(key), 0);
      else if (key) setQueuePaused(key, true);
      if (run.mode === "default") void refreshRef.current();
      if (update.kind === "failed" && update.message && !afterVerification)
        setError(update.message);
      const telegramRoot = repositoryRef.current?.rootPath;
      const telegramConnection = telegramRef.current.status;
      if (
        telegramRoot &&
        telegramConnection?.enabled &&
        telegramConnection.remoteControlEnabled &&
        telegramConnection.connectionId
      ) {
        const title = tasksRef.current.find((task) => task.id === taskId)?.title ?? "Task";
        const steeredResponse =
          update.kind !== "failed" ? steerBoundary?.getSteeredResponse(run.mode) : undefined;
        const detail =
          update.kind === "failed"
            ? update.message
            : steeredResponse ||
              agentMessages.filter((entry) => entry.role === "assistant").at(-1)?.body;
        void sendTelegramRemoteText(
          { root: telegramRoot, connectionId: telegramConnection.connectionId },
          `${title}: Agent ${update.kind}.${detail ? `\n\n${detail}` : ""}`,
        ).catch((reason) => setError(message(reason)));
      }
      if (
        update.kind !== "cancelled" &&
        (update.kind === "failed" || !key || !chatQueuesRef.current[key]?.length)
      )
        notifyAgent(
          taskId,
          update.kind === "failed"
            ? "Agent failed. Open the task to check the error."
            : "Agent finished. Open the task to view the result.",
        );
      return;
    }
    replaceRun({ ...run, timeline });
  };

  function checkTaskCompletion(
    taskId: string,
    run: TaskRun,
    timeline: ChatMessage[],
    event: ChatTimelineEvent,
    replaceRun: (next: TaskRun) => void,
  ) {
    const root = repositoryRef.current?.rootPath;
    const completion = run.completion;
    if (!root || !completion) return;
    const isCurrent = () =>
      repositoryRef.current?.rootPath === root &&
      taskRunsRef.current[taskId]?.completion?.cancelCheck === cancel;
    const taskIsOpen = () =>
      tasksRef.current.some((task) => task.id === taskId && !task.completed && !task.archivedAt);
    const finish = (kind: "completed" | "cancelled" | "failed", text: string) => {
      if (!isCurrent()) return;
      replaceRun({ ...run, timeline: [...timeline, jevNote(text)] });
      handleTaskEvent(
        taskId,
        { ...event, kind, message: kind === "failed" ? text : undefined },
        true,
      );
    };
    const cancel = () => finish("cancelled", "Jev: Automatic continuation stopped.");
    replaceRun({
      ...run,
      timeline,
      approval: null,
      input: null,
      status: "Jev is checking completion…",
      completion: { ...completion, cancelCheck: cancel },
    });

    void (async () => {
      if (!taskIsOpen()) {
        cancel();
        return;
      }
      const { report, outcome } = await evaluateCompletion(
        completion,
        timeline,
        run.plan?.plan.filter((step) => step.status !== "completed").length ?? 0,
        "task",
        run.accepted,
      );
      if (!isCurrent()) return;
      if (!taskIsOpen()) {
        cancel();
        return;
      }
      if (outcome.kind !== "continue") {
        finish(outcome.kind, outcome.text);
        return;
      }

      const active = taskRunsRef.current[taskId];
      replaceRun({ ...active, status: "Jev found work remaining. Resuming the agent…" });
      const earlyEvents: AgentTurnEvent[] = [];
      let acceptedRequestId: string | null = null;
      const receive = (next: AgentTurnEvent) => {
        if (!acceptedRequestId) earlyEvents.push(next);
        else if (
          repositoryRef.current?.rootPath === root &&
          taskRunsRef.current[taskId]?.accepted.requestId === acceptedRequestId
        )
          handleTurnEvent(next, taskId);
      };
      const accepted = await completion.resume(
        run.accepted.threadId,
        () => isCurrent() && taskIsOpen(),
        receive,
      );
      if (!isCurrent() || !taskIsOpen()) {
        await invoke("ai_chat_cancel", { requestId: accepted.requestId }).catch((reason) =>
          setError(`Could not stop the resumed agent: ${message(reason)}`),
        );
        cancel();
        return;
      }
      const saved = [...persistedChatEntries(timeline), jevNote(outcome.text)];
      updateTaskAtRoot(root, taskId, (task) => ({
        ...task,
        chatMessages: mergeChatEntries(task.chatMessages, saved),
      }));
      replaceRun({
        ...run,
        accepted,
        status: "Continuing…",
        timeline: [],
        plan: null,
        approval: null,
        input: null,
        savedResultIds: [...(run.savedResultIds ?? []), ...saved.map((entry) => entry.id)],
        completion: { ...completion, rounds: completion.rounds + 1, lastReport: report },
      });
      assistantSteerBoundariesRef.current.set(accepted, new AssistantSteerBoundary());
      acceptedRequestId = accepted.requestId;
      earlyEvents.forEach(receive);
    })().catch((reason) => {
      if (isCurrent()) finish("failed", `Jev: Completion not verified. ${message(reason)}`);
    });
  }

  async function stopTaskRun(taskId: string) {
    const run = taskRunsRef.current[taskId];
    if (!run) return;
    if (run.completion?.cancelCheck) {
      run.completion.cancelCheck();
      return;
    }
    if (run.completion) run.completion.stopped = true;
    await invoke("ai_chat_cancel", { requestId: run.accepted.requestId });
  }

  async function markTelegramUncertain(
    run: { root: string; journalId: string; updateId: number },
    explanation: string,
  ): Promise<void> {
    const journalKey = telegramJournalKey(run.root, run.journalId);
    await updateTelegramJournal(journalKey, (journal) =>
      markTelegramWarningShown(
        changeTelegramPhase(journal, run.updateId, "uncertain"),
        run.updateId,
      ),
    );
    setError(explanation);
  }

  async function finishTelegramRun(
    run: { root: string; connectionId: string; journalId: string; updateId: number },
    result: string,
  ): Promise<void> {
    const journalKey = telegramJournalKey(run.root, run.journalId);
    await updateTelegramJournal(journalKey, (journal) =>
      changeTelegramPhase(journal, run.updateId, "sending"),
    );
    try {
      if (
        repositoryRef.current?.rootPath !== run.root ||
        telegramRef.current.status?.connectionId !== run.connectionId ||
        !telegramRef.current.status?.enabled
      )
        throw new Error("Telegram connection changed before the reply could be sent.");
      await sendTelegramText(run, result);
      await updateTelegramJournal(journalKey, (journal) =>
        changeTelegramPhase(journal, run.updateId, "done"),
      );
    } catch (reason) {
      await markTelegramUncertain(
        run,
        "The Telegram reply may not have been delivered. Check the Telegram and Workspace chats before retrying.",
      );
      throw reason;
    }
  }

  async function sendTelegramText(
    run: { root: string; connectionId: string },
    text: string,
  ): Promise<void> {
    for (const chunk of formatTelegramMessage(text)) {
      if (
        repositoryRef.current?.rootPath !== run.root ||
        telegramRef.current.status?.connectionId !== run.connectionId ||
        !telegramRef.current.status?.enabled
      )
        throw new Error("Telegram connection changed before the reply could be sent.");
      if (chunk.text.trim())
        await invoke("telegram_send", { connectionId: run.connectionId, ...chunk });
    }
  }

  async function sendTelegramRemoteText(
    run: { root: string; connectionId: string },
    text: string,
    token?: string,
  ): Promise<void> {
    const characters = Array.from(text);
    for (let offset = 0; offset < characters.length; offset += 2000) {
      if (
        repositoryRef.current?.rootPath !== run.root ||
        !telegramRef.current.status?.enabled ||
        !telegramRef.current.status.remoteControlEnabled ||
        telegramRef.current.status.connectionId !== run.connectionId
      )
        throw new Error("Telegram remote control was disabled or the connection changed.");
      const chunk = characters.slice(offset, offset + 2000).join("");
      if (chunk.trim()) {
        const messageId = await invoke<number | null>("telegram_send", {
          connectionId: run.connectionId,
          text: token ? `[Lotse request] ${chunk}` : chunk,
          entities: [],
          remoteControl: true,
        });
        if (
          token &&
          Number.isSafeInteger(messageId) &&
          typeof messageId === "number" &&
          messageId > 0
        ) {
          telegramReplyTokensRef.current.set(messageId, token);
          if (telegramReplyTokensRef.current.size > 1000)
            telegramReplyTokensRef.current.delete(
              telegramReplyTokensRef.current.keys().next().value!,
            );
        }
      }
    }
  }

  function flushTelegramProgress(run: {
    root: string;
    connectionId: string;
    result: string;
    notices: Promise<void>;
  }): void {
    if (!run.result) return;
    const text = run.result;
    run.result = "";
    run.notices = run.notices
      .then(() => sendTelegramText(run, text))
      .catch(() =>
        setError(
          "A Telegram progress message may not have been delivered. Check the Workspace chat.",
        ),
      );
  }

  function notifyTelegramAttention(text: string): void {
    const requestId = aiChatTurnRef.current?.requestId;
    const run = requestId ? telegramRunsRef.current.get(requestId) : undefined;
    if (
      !run ||
      repositoryRef.current?.rootPath !== run.root ||
      telegramRef.current.status?.connectionId !== run.connectionId
    )
      return;
    flushTelegramProgress(run);
    run.notices = run.notices
      .then(() => invoke<void>("telegram_send", { connectionId: run.connectionId, text }))
      .catch(() =>
        setError("Could not notify Telegram about the agent's request. Open the Workspace chat."),
      );
  }

  function publishTelegramAttention(
    taskId: string | null,
    value: AgentUserInput | AgentApproval,
    kind: "question" | "approval",
  ): void {
    const root = repositoryRef.current?.rootPath;
    const status = telegramRef.current.status;
    if (!root || !status?.enabled || !status.remoteControlEnabled || !status.connectionId) return;
    const connectionId = status.connectionId;
    const title = taskId
      ? (tasksRef.current.find((task) => task.id === taskId)?.title ?? "Task")
      : "Workspace";
    if (
      [...telegramAttentionRef.current.values()].some(
        (attention) =>
          attention.root === root &&
          attention.connectionId === connectionId &&
          attention.taskId === taskId &&
          attention.requestId === value.requestId &&
          attention.kind === kind,
      )
    )
      return;
    if (
      kind === "question" &&
      (value as AgentUserInput).questions.some((question) => question.isSecret)
    ) {
      void sendTelegramRemoteText(
        { root, connectionId },
        `${title}: A sensitive question is waiting in Lotse.`,
      ).catch((reason) => setError(message(reason)));
      return;
    }
    if (kind === "approval") {
      const approval = value as AgentApproval;
      if (
        /(?:authorization\s*:|bearer\s+\S+|(?:api[-_]?key|access[-_]?token|password|secret|private[-_]?key)\s*[:=]|--(?:password|token|secret)\s+\S+|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i.test(
          `${approval.title}\n${approval.description}\n${approval.command ?? ""}`,
        )
      ) {
        void sendTelegramRemoteText(
          { root, connectionId },
          `${title}: A potentially sensitive approval is waiting in Lotse.`,
        ).catch((reason) => setError(message(reason)));
        return;
      }
    }
    const token = crypto.randomUUID();
    telegramAttentionRef.current.set(token, {
      root,
      connectionId,
      taskId,
      requestId: value.requestId,
      kind,
    });
    let text: string;
    if (kind === "question") {
      const input = value as AgentUserInput;
      text = `${title}: Agent question\n\n${input.questions.map((question, index) => `${index + 1}. ${question.question}${question.options?.length ? `\n${question.options.map((option, optionIndex) => `  ${optionIndex + 1}) ${option.label}${option.description ? ` — ${option.description}` : ""}`).join("\n")}` : ""}`).join("\n\n")}\n\nReply to this message with one answer per line, in question order. Alternatively send /answer ${token} followed by the answers.`;
    } else {
      const approval = value as AgentApproval;
      text = `${title}: Approval required\n\n${approval.title}\n${approval.description}${approval.command ? `\n\n${approval.command}` : ""}\n\nReply ALLOW or DENY to this message. Alternatively send /allow ${token} or /deny ${token}.`;
    }
    const deliver = async () => {
      if (telegramAttentionRef.current.has(token))
        await sendTelegramRemoteText({ root, connectionId }, text, token);
    };
    const failed = (reason: unknown) => {
      telegramAttentionRef.current.delete(token);
      setError(message(reason));
    };
    const requestId = taskId ? undefined : aiChatTurnRef.current?.requestId;
    const run = requestId ? telegramRunsRef.current.get(requestId) : undefined;
    if (run && run.root === root && run.connectionId === connectionId) {
      flushTelegramProgress(run);
      run.notices = run.notices.then(deliver).catch(failed);
    } else void deliver().catch(failed);
  }

  function clearTelegramAttention(taskId: string | null, requestId?: number): void {
    for (const [token, attention] of telegramAttentionRef.current) {
      if (
        attention.taskId === taskId &&
        (requestId === undefined || attention.requestId === requestId)
      )
        telegramAttentionRef.current.delete(token);
    }
  }

  const syncTelegramAttention = useEffectEvent(() => {
    telegramAttentionRef.current.clear();
    telegramReplyTokensRef.current.clear();
    if (!telegramRef.current.status?.enabled || !telegramRef.current.status.remoteControlEnabled)
      return;
    if (agentInputRef.current) publishTelegramAttention(null, agentInputRef.current, "question");
    if (agentApprovalRef.current)
      publishTelegramAttention(null, agentApprovalRef.current, "approval");
    for (const [taskId, run] of Object.entries(taskRunsRef.current)) {
      if (run.input) publishTelegramAttention(taskId, run.input, "question");
      if (run.approval) publishTelegramAttention(taskId, run.approval, "approval");
    }
    for (const approval of mcpApprovals)
      publishTelegramAttention(approval.taskId, approval, "approval");
  });

  useEffect(() => {
    syncTelegramAttention();
  }, [
    telegram.status?.enabled,
    telegram.status?.remoteControlEnabled,
    telegram.status?.connectionId,
  ]);

  const checkWorkspaceCompletion = (
    update: AiChatEvent,
    accepted: AiChatAccepted,
    completion: WorkspaceCompletion,
  ) => {
    const session = reviewRunSessionRef.current;
    const key = reviewRunQueueKeyRef.current;
    const timeline = aiChatTimelineRef.current;
    const isCurrent = () =>
      aiChatTurnRef.current === accepted && workspaceCompletionRef.current === checking;
    const canResume = () => {
      const visible = visibleReviewRunSession();
      return (
        isCurrent() &&
        !!session &&
        !!visible &&
        reviewRunQueueKeyRef.current === key &&
        visible.baseOid === session.baseOid &&
        visible.agentThreadId === accepted.threadId &&
        repositoryRef.current?.rootPath === session.repoPath &&
        repositoryRef.current?.currentBranch === completion.branch &&
        comparisonMatchesReview(comparisonRef.current, visible)
      );
    };
    const finish = (kind: "completed" | "failed" | "cancelled", text: string) => {
      if (!isCurrent()) return;
      workspaceCompletionRef.current = null;
      aiChatTimelineRef.current = [...timeline, jevNote(text)];
      const terminal = { ...update, kind };
      handleMainChatEvent(terminal, terminal, true);
    };
    const cancel = () => finish("cancelled", "Jev: Automatic continuation stopped.");
    const checking = { ...completion, cancelCheck: cancel };
    workspaceCompletionRef.current = checking;
    setAiChatStatus("Jev is checking completion…");
    void (async () => {
      if (!canResume()) {
        cancel();
        return;
      }
      const { report, outcome } = await evaluateCompletion(
        completion,
        timeline,
        completion.unfinishedSteps,
        "workspace",
        accepted,
      );
      if (!canResume()) {
        cancel();
        return;
      }
      if (outcome.kind !== "continue") {
        finish(outcome.kind, outcome.text);
        return;
      }

      setAiChatStatus("Jev found work remaining. Resuming the agent…");
      if (!(await persistAiChatTimeline(undefined, false)))
        throw new Error("Could not save the agent report before continuing.");
      if (!canResume()) {
        cancel();
        return;
      }
      const earlyEvents: AgentTurnEvent[] = [];
      let nextTurn: AiChatAccepted | null = null;
      const receive = (event: AgentTurnEvent) => {
        if (!nextTurn) earlyEvents.push(event);
        else if (aiChatTurnRef.current === nextTurn) handleTurnEvent(event);
      };
      const resumed = await completion.resume(accepted.threadId, canResume, receive);
      if (canResume()) {
        aiChatTimelineRef.current = [jevNote(outcome.text)];
        await persistAiChatTimeline(undefined, false);
      }
      if (!canResume()) {
        await invoke("ai_chat_cancel", { requestId: resumed.requestId }).catch((reason) =>
          setError(`Could not stop the resumed agent: ${message(reason)}`),
        );
        cancel();
        return;
      }
      resetAiChatTimeline();
      setAiChatPlan(null);
      setAiChatStatus("Continuing…");
      workspaceCompletionRef.current = {
        ...completion,
        rounds: completion.rounds + 1,
        lastReport: report,
        unfinishedSteps: 0,
      };
      aiChatTurnRef.current = resumed;
      assistantSteerBoundariesRef.current.set(resumed, new AssistantSteerBoundary());
      nextTurn = resumed;
      earlyEvents.forEach(receive);
    })().catch((reason) => finish("failed", `Jev: Completion not verified. ${message(reason)}`));
  };

  const handleMainChatEvent = (
    update: AiChatEvent,
    timelineUpdate: ChatTimelineEvent,
    afterVerification = false,
  ) => {
    const telegramRun = telegramRunsRef.current.get(update.requestId);
    if (telegramRun && update.kind === "assistantMessageCompleted" && update.finalText?.trim()) {
      flushTelegramProgress(telegramRun);
      telegramRun.result = update.finalText.trim();
      if (update.message === "commentary") flushTelegramProgress(telegramRun);
    }
    if (telegramRun && (update.kind === "toolStarted" || update.kind === "assistantMessageStarted"))
      flushTelegramProgress(telegramRun);
    if (update.kind !== "assistantDelta") flushAiChatDeltas();
    if (update.kind === "modelRerouted") {
      if (update.label) setAiChatServerModel(update.label);
      return;
    }
    if (update.kind === "status") {
      if (update.label) setAiChatStatus(update.label);
      return;
    }
    if (update.kind === "planUpdated") {
      if (workspaceCompletionRef.current)
        workspaceCompletionRef.current.unfinishedSteps =
          update.plan?.filter((step) => step.status !== "completed").length ?? 0;
      setAiChatPlan({ explanation: update.explanation, plan: update.plan ?? [] });
      return;
    }
    if (
      update.kind === "assistantMessageStarted" ||
      update.kind === "fileChanged" ||
      update.kind === "assistantMessageCompleted" ||
      update.kind === "toolStarted" ||
      update.kind === "toolFinished"
    ) {
      const timeline = applyChatEvent(aiChatTimelineRef.current, timelineUpdate);
      aiChatTimelineRef.current = timeline;
      setAiChatTimeline(timeline);
      if (
        update.kind === "assistantMessageCompleted" &&
        update.message === "commentary" &&
        !timelineUpdate.discardAssistantDraft
      ) {
        readCompletedResponse(visibleSpeechChatRef.current, reviewRunQueueKeyRef.current, timeline);
      }
      if (update.kind === "toolStarted") setAiChatStatus(update.label ?? "Using repository tools…");
      if (update.kind === "toolFinished") setAiChatStatus("Continuing…");
      return;
    }
    if (update.kind === "assistantDelta") {
      const delta = update.delta ?? "";
      if (delta) appendAiChatDelta(delta);
      return;
    }
    if (update.kind === "completed" || update.kind === "cancelled" || update.kind === "failed") {
      aiChatTimelineRef.current = applyChatEvent(aiChatTimelineRef.current, timelineUpdate);
    }
    if (update.kind === "completed") {
      const accepted = aiChatTurnRef.current;
      const completion = workspaceCompletionRef.current;
      if (accepted && completion && !aiChatCancelRequested.current) {
        checkWorkspaceCompletion(update, accepted, completion);
        return;
      }
      workspaceCompletionRef.current = null;
      const plan =
        aiChatTurnModeRef.current === "plan"
          ? finalizePlanOutput(
              aiChatTimelineRef.current,
              accepted ? assistantSteerBoundariesRef.current.get(accepted)?.steeredPlan : undefined,
            )
          : null;
      if (plan) {
        aiChatTimelineRef.current = plan.timeline;
        setAiChatTimeline(plan.timeline);
      }
      workspaceChatFinishingRef.current = true;
      const entries = persistedChatEntries(aiChatTimelineRef.current);
      const saved = persistAiChatTimeline(plan?.savedPlan);
      aiChatTimelineRef.current = [];
      setAiChatTimeline([]);
      aiChatRunningRef.current = false;
      setAiChatRunning(false);
      setAiChatStatus("");
      setAiChatPlan(null);
      setAgentUserInput(null);
      aiChatTurnRef.current = null;
      const key = reviewRunQueueKeyRef.current;
      readCompletedResponse(visibleSpeechChatRef.current, key, entries);
      if (telegramRun && key) telegramSendingKeysRef.current.add(key);
      void saved
        .then(async (ok) => {
          reviewRunSessionRef.current = null;
          if (telegramRun) {
            telegramRunsRef.current.delete(update.requestId);
            await telegramRun.notices;
            if (ok)
              await finishTelegramRun(
                telegramRun,
                telegramRun.result || "The agent finished. Open Lotse to see the result.",
              );
            else
              await markTelegramUncertain(
                telegramRun,
                "The agent finished, but its response could not be saved. Check the Workspace chat.",
              );
          }
          const nextKey = reviewRunQueueKeyRef.current ?? key;
          if (key && telegramRun) telegramSendingKeysRef.current.delete(key);
          if (nextKey) {
            if (ok) window.setTimeout(() => queueDispatchRef.current(nextKey), 0);
            else setQueuePaused(nextKey, true);
          }
        })
        .catch((reason) => {
          if (key) {
            if (telegramRun) telegramSendingKeysRef.current.delete(key);
            setQueuePaused(key, true);
          }
          if (reviewRunQueueKeyRef.current) setQueuePaused(reviewRunQueueKeyRef.current, true);
          setError(message(reason));
        })
        .finally(() => {
          workspaceChatFinishingRef.current = false;
        });
      if (!key || !chatQueuesRef.current[key]?.length)
        notifyAgent(null, "Agent finished. Open the workspace to view the result.");
      return saved;
    }
    if (update.kind === "failed") {
      workspaceCompletionRef.current = null;
      if (telegramRun) {
        notifyTelegramAttention("The agent failed. Open Lotse to check the Workspace chat.");
        telegramRunsRef.current.delete(update.requestId);
        void markTelegramUncertain(
          telegramRun,
          "The agent failed. Open Lotse to check the Workspace chat.",
        ).catch((reason) => setError(message(reason)));
      }
      if (!afterVerification)
        aiChatTimelineRef.current = aiChatTimelineRef.current.filter((entry) => entry.tool);
      const saved = persistAiChatTimeline();
      aiChatTimelineRef.current = [];
      setAiChatTimeline([]);
      aiChatTurnRef.current = null;
      aiChatRunningRef.current = false;
      setAiChatRunning(false);
      setAiChatStatus("");
      setAiChatPlan(null);
      setAgentUserInput(null);
      if (reviewRunQueueKeyRef.current) setQueuePaused(reviewRunQueueKeyRef.current, true);
      reviewRunSessionRef.current = null;
      if (update.message && !afterVerification) setError(update.message);
      notifyAgent(
        null,
        afterVerification
          ? "Jev could not verify completion. Open the Workspace chat to see why."
          : "Agent failed. Open the workspace to check the error.",
      );
      return saved;
    }
    if (update.kind === "cancelled") {
      workspaceCompletionRef.current = null;
      if (telegramRun) {
        notifyTelegramAttention("The agent was stopped. Open Lotse to check the Workspace chat.");
        telegramRunsRef.current.delete(update.requestId);
        void markTelegramUncertain(
          telegramRun,
          "The agent was stopped. Open Lotse to check the Workspace chat.",
        ).catch((reason) => setError(message(reason)));
      }
      const saved = persistAiChatTimeline();
      aiChatTimelineRef.current = [];
      setAiChatTimeline([]);
      aiChatTurnRef.current = null;
      aiChatRunningRef.current = false;
      setAiChatRunning(false);
      setAiChatStatus("");
      setAiChatPlan(null);
      setAgentUserInput(null);
      if (reviewRunQueueKeyRef.current) setQueuePaused(reviewRunQueueKeyRef.current, true);
      reviewRunSessionRef.current = null;
      return saved;
    }
  };

  const handleTurnEvent = (event: AgentTurnEvent, taskId?: string) => {
    if (
      taskId
        ? taskRunsRef.current[taskId]?.completion?.cancelCheck
        : workspaceCompletionRef.current?.cancelCheck
    )
      return;
    const accepted = taskId ? taskRunsRef.current[taskId]?.accepted : aiChatTurnRef.current;
    const pendingSteer = accepted && pendingSteerEventsRef.current.get(accepted.requestId);
    if (pendingSteer) {
      pendingSteer.push(event);
      return;
    }
    if (!(event.type === "chat" && event.payload.kind === "assistantDelta")) {
      if (taskId) flushTaskDeltas(taskId);
      else flushAiChatDeltas();
    }
    if (event.type === "chat") {
      const boundary = accepted && assistantSteerBoundariesRef.current.get(accepted);
      const timelineUpdate = boundary?.update(event.payload) ?? event.payload;
      if (
        event.payload.kind === "completed" ||
        event.payload.kind === "cancelled" ||
        event.payload.kind === "failed"
      ) {
        clearTelegramAttention(taskId ?? null);
        setMcpApprovals((current) =>
          current.filter((approval) => approval.taskId !== (taskId ?? null)),
        );
        if (!taskId) {
          agentApprovalRef.current = null;
          agentInputRef.current = null;
          setAgentApproval(null);
          setAgentUserInput(null);
        }
      }
      if (taskId) {
        if (event.payload.kind === "status") {
          const run = taskRunsRef.current[taskId];
          if (run && event.payload.label) {
            const next = { ...run, status: event.payload.label };
            taskRunsRef.current = { ...taskRunsRef.current, [taskId]: next };
            setTaskRuns(taskRunsRef.current);
          }
        } else handleTaskEvent(taskId, timelineUpdate);
      } else handleMainChatEvent(event.payload, timelineUpdate);
      return;
    }
    if (event.type === "approvalRequested") {
      if (!taskId && !telegramRef.current.status?.remoteControlEnabled)
        notifyTelegramAttention("The agent needs approval in Lotse.");
      if (event.payload.source === "mcp") {
        setMcpApprovals((current) =>
          current.some((approval) => approval.requestId === event.payload.requestId)
            ? current
            : [...current, { ...event.payload, taskId: taskId ?? null }],
        );
      }
      if (taskId) {
        const run = taskRunsRef.current[taskId];
        if (run) {
          const next = { ...run, approval: event.payload, status: "Waiting for your approval…" };
          taskRunsRef.current = { ...taskRunsRef.current, [taskId]: next };
          setTaskRuns(taskRunsRef.current);
        }
      } else {
        agentApprovalRef.current = event.payload;
        setAgentApproval(event.payload);
        setAiChatStatus("Waiting for your approval…");
      }
      publishTelegramAttention(taskId ?? null, event.payload, "approval");
      notifyAgent(taskId ?? null, "Agent needs your approval.");
      return;
    }
    if (event.type === "approvalResolved") {
      clearTelegramAttention(taskId ?? null, event.payload.requestId);
      if (agentApprovalRef.current?.requestId === event.payload.requestId)
        agentApprovalRef.current = null;
      setMcpApprovals((current) =>
        current.filter((approval) => approval.requestId !== event.payload.requestId),
      );
      setMcpRespondingRequestId((current) =>
        current === event.payload.requestId ? null : current,
      );
      if (taskId) {
        const run = taskRunsRef.current[taskId];
        if (run?.approval?.requestId === event.payload.requestId) {
          const next = { ...run, approval: null, status: "Continuing…" };
          taskRunsRef.current = { ...taskRunsRef.current, [taskId]: next };
          setTaskRuns(taskRunsRef.current);
        }
      } else {
        setAgentApproval((current) =>
          current?.requestId === event.payload.requestId ? null : current,
        );
        setAiChatStatus("Continuing…");
      }
      return;
    }
    if (event.type === "userInputRequested") {
      if (!taskId && !telegramRef.current.status?.remoteControlEnabled)
        notifyTelegramAttention("The agent has a question. Open Lotse to answer it.");
      if (taskId) {
        const run = taskRunsRef.current[taskId];
        if (run) {
          const next = { ...run, input: event.payload, status: "Waiting for your answer…" };
          taskRunsRef.current = { ...taskRunsRef.current, [taskId]: next };
          setTaskRuns(taskRunsRef.current);
        }
      } else {
        agentInputRef.current = event.payload;
        setAgentUserInput(event.payload);
        setAiChatStatus("Waiting for your answer…");
      }
      publishTelegramAttention(taskId ?? null, event.payload, "question");
      notifyAgent(taskId ?? null, "Agent has a question for you.");
      return;
    }
    clearTelegramAttention(taskId ?? null, event.payload.requestId);
    if (taskId) {
      const run = taskRunsRef.current[taskId];
      if (run?.input?.requestId === event.payload.requestId) {
        const next = { ...run, input: null, status: "Continuing…" };
        taskRunsRef.current = { ...taskRunsRef.current, [taskId]: next };
        setTaskRuns(taskRunsRef.current);
      }
    } else if (agentInputRef.current?.requestId === event.payload.requestId) {
      agentInputRef.current = null;
      setAgentUserInput(null);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setChatModels([]);
    setModelsLoaded(false);
    setModelsStatus("Loading models…");
    void invoke<ChatModel[]>("agent_models")
      .then((models) => {
        if (cancelled) return;
        setChatModels(models);
        setModelsLoaded(true);
        setModelsStatus(models.length ? "" : "No models available.");
      })
      .catch((reason) => {
        if (!cancelled) setModelsStatus(`Could not load models: ${message(reason)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [modelsRevision, repository?.rootPath]);

  useEffect(() => {
    const completed = listen<{
      name: string;
      success: boolean;
      cancelled?: boolean;
      error?: string;
    }>("mcp-oauth-completed", (event) => {
      if (mcpLoginRef.current !== event.payload.name) return;
      mcpStatusRevision.current += 1;
      mcpLoginRef.current = null;
      setMcpLoginStarted(null);
      setMcpLoginPending(null);
      setMcpLoginCancelling(false);
      if (event.payload.success) {
        setMcpAuthStatuses((current) => ({ ...current, [event.payload.name]: "oauth" }));
        setMcpServersError("");
      } else if (!event.payload.cancelled) {
        setMcpServersError(
          `${event.payload.name}: ${event.payload.error || "MCP sign-in failed."}`,
        );
      }
    });
    return () => void completed.then((unlisten) => unlisten());
  }, []);

  useEffect(() => {
    const output = listen<{ taskId: string; data: string }>("repository-run-output", (event) => {
      if (event.payload.taskId === runTaskRef.current) appendRunOutput(event.payload.data);
    });
    const finished = listen<{ taskId: string; success: boolean; exitCode: number | null }>(
      "repository-run-finished",
      (event) => {
        if (event.payload.taskId !== runTaskRef.current) return;
        flushRunOutput();
        runTaskRef.current = null;
        setRunExitCode(event.payload.exitCode);
        if (runStopRequestedRef.current) {
          runStopRequestedRef.current = false;
          setRunStatus("idle");
          return;
        }
        if (!event.payload.success) {
          setRunStatus("failed");
          setRunError(
            event.payload.exitCode === null
              ? "Run command did not finish."
              : `Exited with code ${event.payload.exitCode}.`,
          );
          return;
        }
        setRunStatus("success");
        clearRunSuccessTimer();
        runSuccessTimerRef.current = window.setTimeout(() => {
          setRunStatus("idle");
          runSuccessTimerRef.current = null;
        }, 3_000);
      },
    );
    return () => {
      void output.then((unlisten) => unlisten());
      void finished.then((unlisten) => unlisten());
    };
  }, []);

  useEffect(() => {
    runOutputBottomRef.current?.scrollIntoView({ block: "end" });
  }, [runOutput]);

  useEffect(() => {
    const added = listen<ReviewComment>("mcp-comment-added", (event) => {
      setReview((current) => {
        if (!current || current.comments.some((comment) => comment.id === event.payload.id))
          return current;
        return { ...current, comments: [...current.comments, event.payload] };
      });
    });
    const updated = listen<ReviewComment>("mcp-comment-updated", (event) => {
      setReview(
        (current) =>
          current && {
            ...current,
            comments: current.comments.map((comment) =>
              comment.id === event.payload.id ? event.payload : comment,
            ),
          },
      );
    });
    return () => {
      void added.then((unlisten) => unlisten());
      void updated.then((unlisten) => unlisten());
    };
  }, []);

  useEffect(() => {
    return subscribeToWindowEvent<{
      repositoryRoot: string;
      taskId: string;
      requestId: string;
      update: unknown;
    }>("mcp-task-drawing-update", (event) => {
      const { repositoryRoot, taskId, requestId, update } = event.payload;
      void (async () => {
        try {
          const { applyTaskDrawingUpdate } = await import("./editTaskDrawing");
          if (repositoryRef.current?.rootPath !== repositoryRoot)
            throw new Error("Repository changed. Read the task again.");
          flushSync(() => window.dispatchEvent(new Event("flush-task-drawing")));
          const task = tasksRef.current.find((task) => task.id === taskId);
          if (!task) throw new Error("The task no longer exists.");
          const drawing = applyTaskDrawingUpdate(task.drawing, update);
          const next = timestampTaskUpdates(
            tasksRef.current,
            tasksRef.current.map((current) =>
              current.id === taskId ? { ...current, drawing } : current,
            ),
          );
          flushSync(() => setTasks(next));
          await fileStore.flush();
          await emit(`task-drawing-result-${requestId}`, { drawing });
        } catch (reason) {
          await emit(`task-drawing-result-${requestId}`, { error: message(reason) });
        }
      })();
    });
  }, [setTasks]);

  useEffect(() => {
    let queue = Promise.resolve();
    return subscribeToWindowEvent<{
      repositoryRoot: string;
      taskId: string;
      requestId: string;
      update: unknown;
    }>("mcp-task-sandbox-update", (event) => {
      const { repositoryRoot, taskId, requestId, update } = event.payload;
      queue = queue
        .then(async () => {
          try {
            if (repositoryRef.current?.rootPath !== repositoryRoot)
              throw new Error("Repository changed. Read the task again.");
            const task = tasksRef.current.find((task) => task.id === taskId);
            if (!task) throw new Error("The task no longer exists.");
            await applyTaskSandboxUpdate(task.sandboxHtml, update);
            await fileStore.flush();
            const saved = await invoke<{ value: string; revision: number; updatedAt: number }>(
              "save_task_sandbox",
              { repositoryRoot, taskId, update },
            );
            fileStore.acceptRepositoryTasks(taskStorageKey(repositoryRoot), saved);
            const { updatedAt } = saved;
            await emit(`task-sandbox-result-${requestId}`, { saved: true, updatedAt });
          } catch (reason) {
            setError(message(reason));
            await emit(`task-sandbox-result-${requestId}`, { error: message(reason) });
          }
        })
        .catch((reason) => setError(message(reason)));
    });
  }, []);

  useEffect(() => {
    const updated = listen<{
      repositoryRoot: string;
      tasks: Pick<
        RepositoryTask,
        | "id"
        | "createdAt"
        | "updatedAt"
        | "title"
        | "parentId"
        | "color"
        | "manualStatus"
        | "completed"
        | "planReady"
      >[];
      fieldChanges?: { taskId: string; values: Record<string, string | null> };
      descriptionChange?: { taskId: string; description: string };
    }>("mcp-tasks-updated", (event) => {
      if (event.payload.repositoryRoot !== repository?.rootPath) return;
      setTasks((current) =>
        mergeMcpTaskUpdates(
          current,
          event.payload.tasks,
          event.payload.fieldChanges,
          event.payload.descriptionChange,
        ),
      );
    });
    const assetsAdded = listen<{
      repositoryRoot: string;
      taskId: string;
      assets: TaskAsset[];
      updatedAt: number;
    }>("mcp-task-assets-added", (event) => {
      if (event.payload.repositoryRoot !== repository?.rootPath) return;
      setTasks((current) =>
        current.map((task) =>
          task.id === event.payload.taskId
            ? {
                ...task,
                updatedAt: event.payload.updatedAt,
                assets: [
                  ...task.assets,
                  ...event.payload.assets.filter(
                    (asset) => !task.assets.some((existing) => existing.id === asset.id),
                  ),
                ],
              }
            : task,
        ),
      );
    });
    const commentAdded = listen<{
      repositoryRoot: string;
      taskId: string;
      comment: TaskComment;
      updatedAt: number;
    }>("mcp-task-comment-added", (event) => {
      if (event.payload.repositoryRoot !== repository?.rootPath) return;
      setTasks((current) =>
        current.map((task) =>
          task.id === event.payload.taskId &&
          !task.comments.some((comment) => comment.id === event.payload.comment.id)
            ? {
                ...task,
                updatedAt: event.payload.updatedAt,
                comments: [...task.comments, event.payload.comment],
              }
            : task,
        ),
      );
    });
    const commentUpdated = listen<{
      repositoryRoot: string;
      taskId: string;
      comment: TaskComment;
      updatedAt: number;
    }>("mcp-task-comment-updated", (event) => {
      if (event.payload.repositoryRoot !== repository?.rootPath) return;
      setTasks((current) =>
        current.map((task) =>
          task.id === event.payload.taskId
            ? {
                ...task,
                updatedAt: event.payload.updatedAt,
                comments: task.comments.map((comment) =>
                  comment.id === event.payload.comment.id && comment.author === "agent"
                    ? event.payload.comment
                    : comment,
                ),
              }
            : task,
        ),
      );
    });
    return () => {
      void updated.then((unlisten) => unlisten());
      void assetsAdded.then((unlisten) => unlisten());
      void commentAdded.then((unlisten) => unlisten());
      void commentUpdated.then((unlisten) => unlisten());
    };
  }, [repository?.rootPath, setTasks]);

  const visibleFiles = useMemo(() => {
    const query = filter.trim().toLowerCase();
    return comparison?.files.filter((file) => file.path.toLowerCase().includes(query)) ?? [];
  }, [comparison, filter]);
  const fileTree = useMemo(() => buildFileTree(visibleFiles), [visibleFiles]);
  const approvedFiles = useMemo(() => {
    if (!comparison || !review?.approvedFiles.length) return new Set<string>();
    const approvedPaths = new Set(review.approvedFiles);
    return new Set(
      comparison.files
        .filter(
          (file) =>
            approvedPaths.has(file.path) &&
            (review.approvedFileSnapshots?.[file.path] === file.snapshotId ||
              review.approvedSnapshotId === comparison.snapshotId),
        )
        .map((file) => file.path),
    );
  }, [comparison, review]);
  const fileEditDirty = !!fileEditDraft && fileEditDraft.content !== fileEditDraft.original;

  const discardFileEdit = (action: () => void) => {
    void (async () => {
      if (memoryMode && memoryFlushRef.current && !(await memoryFlushRef.current())) return;
      if (!fileEditDirty) {
        setFileEditDraft(null);
        action();
        return;
      }
      setConfirmation({
        title: "Discard unsaved file edits?",
        description: "Your changes have not been saved to disk.",
        actionLabel: "Discard edits",
        action: () => {
          setFileEditDraft(null);
          action();
        },
      });
    })();
  };
  const selectWorkspaceMode = (mode: WorkspaceMode) => {
    if (mode === selectedWorkspaceMode) return;
    discardFileEdit(() => {
      setZenMode(false);
      setBoardDrawerOpen(false);
      setWorkspaceMode(mode);
    });
  };
  useLayoutEffect(() => {
    modeSwitchRef.current = selectWorkspaceMode;
  });

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (fileEditDirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    let unlisten: (() => void) | undefined;
    let disposed = false;
    window.addEventListener("beforeunload", warn);
    void getCurrentWindow()
      .onCloseRequested((event) => {
        event.preventDefault();
        window.dispatchEvent(new Event("flush-task-fields"));
        window.dispatchEvent(new Event("flush-task-drawing"));
        if (!fileEditDirty) {
          void fileStore
            .flush()
            .then(() => getCurrentWindow().destroy())
            .catch((reason) => setError(message(reason)));
          return;
        }
        setConfirmation({
          title: "Discard unsaved file edits?",
          description: "Your changes have not been saved to disk.",
          actionLabel: "Discard edits",
          action: () => void getCurrentWindow().destroy(),
        });
      })
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      });
    return () => {
      disposed = true;
      unlisten?.();
      window.removeEventListener("beforeunload", warn);
    };
  }, [fileEditDirty, memoryMode]);

  useEffect(() => {
    if (
      fileViewMode !== "edit" ||
      !selectedFile ||
      comparison?.mode !== "workingCopy" ||
      selectedFile.binary ||
      selectedFile.status === "deleted" ||
      fileEditDraft?.path === selectedFile.path
    )
      return;
    const requestId = ++fileEditLoadRef.current;
    setFileEditLoading(true);
    void invoke<{ path: string; content: string }>("load_repository_file", {
      path: selectedFile.path,
      compareRef: null,
    })
      .then((result) => {
        if (requestId === fileEditLoadRef.current) {
          setFileEditDraft({
            path: result.path,
            original: result.content,
            content: result.content,
          });
          setFileEditRevision((current) => current + 1);
        }
      })
      .catch((reason) => {
        if (requestId === fileEditLoadRef.current) {
          setFileEditDraft(null);
          setError(message(reason));
        }
      })
      .finally(() => {
        if (requestId === fileEditLoadRef.current) setFileEditLoading(false);
      });
  }, [comparison?.mode, fileEditDraft?.path, fileViewMode, selectedFile]);

  const toggleFolder = (path: string) => {
    setExpandedFolders((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const cacheWorkspace = () => {
    if (!comparison) return;
    workspaceCacheRef.current[comparison.mode] = {
      comparison,
      review,
      selectedFile,
      viewMode: fileViewMode,
      expandedFolders: new Set(expandedFolders),
    };
  };

  const loadFile = async (
    file: ChangedFile,
    current = comparison,
    preserveDraft = false,
    silent = false,
    fullFile = showFullFileDiff,
  ) => {
    const requestId = ++fileLoadRef.current;
    const sameFile = selectedFile?.path === file.path;
    setSelectedFile(file);
    if (!sameFile) {
      setSelection(null);
    }
    if (!current || file.binary || isVeryLargeChangedFile(file)) {
      setSelection(null);
      setDiff(null);
      setChangeNavigation(null);
      setDiffLoading(false);
      return null;
    }
    if (!silent) setDiffLoading(true);
    try {
      const nextDiff = await invoke<FileDiff>(
        current.mode === "branch" ? "load_branch_file_diff" : "load_working_file_diff",
        current.mode === "branch"
          ? {
              baseRef: current.baseRef,
              compareRef: current.compareRef,
              oldPath: file.oldPath,
              path: file.path,
              fullFile,
            }
          : { baseOid: current.baseOid, oldPath: file.oldPath, path: file.path, fullFile },
      );
      if (requestId !== fileLoadRef.current) return null;
      if (!preserveDraft || !sameFile || JSON.stringify(diff) !== JSON.stringify(nextDiff)) {
        setSelection(null);
      }
      const blockCount = isVeryLargeDiff(nextDiff) ? 0 : diffChangeBlocks(nextDiff).length;
      setChangeNavigation((previous) =>
        blockCount
          ? {
              diff: nextDiff,
              index:
                sameFile &&
                comparison?.mode === current.mode &&
                comparison.snapshotId === current.snapshotId &&
                selectedFile?.snapshotId === file.snapshotId &&
                previous?.diff === diff
                  ? Math.min(previous.index, blockCount - 1)
                  : 0,
            }
          : null,
      );
      setDiff(nextDiff);
      return nextDiff;
    } catch (reason) {
      if (requestId !== fileLoadRef.current) return null;
      setDiff(null);
      setChangeNavigation(null);
      setError(message(reason));
      return null;
    } finally {
      if (!silent && requestId === fileLoadRef.current) setDiffLoading(false);
    }
  };

  const changeFullFileDiff = (fullFile: boolean) => {
    setShowFullFileDiff(fullFile);
    if (selectedFile && comparison && fileViewMode !== "edit" && !selectedFile.binary) {
      void loadFile(selectedFile, comparison, false, false, fullFile);
    }
  };

  const navigateChange = (direction: -1 | 1) => {
    if (!diff || !changeBlocks.length) return;
    setChangeNavigation((current) => ({
      diff,
      index:
        current?.diff === diff
          ? (current.index + direction + changeBlocks.length) % changeBlocks.length
          : direction === 1
            ? 0
            : changeBlocks.length - 1,
    }));
  };

  const selectFileViewMode = (mode: FileViewMode) => {
    if (!selectedFile || !comparison || diffLoading || mode === fileViewMode) return;
    const change = () => {
      setSelection(null);
      setFileViewMode(mode);
      if (mode !== "edit") {
        ++fileEditLoadRef.current;
        setFileEditDraft(null);
        void loadFile(selectedFile, comparison, true);
      }
    };
    if (fileViewMode === "edit") discardFileEdit(change);
    else change();
  };

  const selectChangedFile = (file: ChangedFile) => {
    if (file.path === selectedFile?.path) return;
    discardFileEdit(() => {
      const canEdit =
        comparison?.mode === "workingCopy" && !file.binary && file.status !== "deleted";
      if (fileViewMode === "edit" && !canEdit) setFileViewMode(defaultFileViewMode);
      void loadFile(file, comparison);
    });
  };

  const discardCurrentFileEdit = () => {
    if (!fileEditDraft) return;
    setFileEditDraft(null);
  };

  const saveCurrentFileEdit = async () => {
    if (
      !fileEditDraft ||
      fileEditDraft.path !== selectedFile?.path ||
      !fileEditDirty ||
      fileEditSaving
    )
      return;
    setFileEditSaving(true);
    setError("");
    try {
      await invoke("save_repository_file", {
        path: fileEditDraft.path,
        content: fileEditDraft.content,
        expectedContent: fileEditDraft.original,
      });
      setFileEditDraft((current) => (current ? { ...current, original: current.content } : null));
      await refreshRef.current();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setFileEditSaving(false);
    }
  };

  const openSelectedFileInEditor = async () => {
    if (!selectedFile || comparison?.mode !== "workingCopy") return;
    try {
      await invoke("open_repository_file", { path: selectedFile.path });
    } catch (reason) {
      setError(message(reason));
    }
  };

  const loadComparison = async (
    repo: RepositoryInfo,
    refresh = false,
    mode = comparisonMode,
    branchBaseRef = baseRef,
    branchCompareRef = compareRef,
  ) => {
    const requestId = ++comparisonLoadRef.current;
    const blocksBranchComparison = mode === "branch" && (!refresh || !comparison);
    ++fileLoadRef.current;
    if (!refresh) {
      setLoading(true);
      setError("");
      setBranchComparisonError("");
      setFileViewMode(defaultFileViewMode);
      setComparison(null);
      setReview(null);
      setDiff(null);
      setSelectedFile(null);
      setSelection(null);
    }
    try {
      const result = await invoke<Comparison>(
        mode === "branch" ? "compare_branches" : "compare_working_copy",
        mode === "branch" ? { baseRef: branchBaseRef, compareRef: branchCompareRef } : {},
      );
      if (requestId !== comparisonLoadRef.current) return;
      setComparison(result);
      setExpandedFolders(expandedFolderPaths(result.files));
      const sameReview =
        result.mode === "workingCopy" &&
        review?.mode === "workingCopy" &&
        review.baseOid === result.baseOid;
      const stored = sameReview
        ? review
        : await invoke<ReviewSession | null>("load_review", {
            baseOid: result.baseOid,
            mode: result.mode,
            baseRef: result.baseRef,
            compareRef: result.compareRef,
          });
      if (requestId !== comparisonLoadRef.current) return;
      let nextReview = stored
        ? { ...stored }
        : {
            repoPath: repo.rootPath,
            baseOid: result.baseOid,
            mode: result.mode,
            baseRef: result.baseRef,
            compareRef: result.compareRef,
            compareCommitOid: result.mode === "branch" ? result.compareCommitOid : null,
            comments: [],
            chatMessages: [],
            agentThreadId: null,
            chatAgent: defaultAgent,
            approvedFiles: [],
            approvedFileSnapshots: {},
            approvedSnapshotId: result.snapshotId,
          };
      const previousReview = reviewRef.current;
      let carriedChat = false;
      if (!stored && refresh && !autoClearChatAfterCommit) {
        const carried = carryReviewChat(previousReview, nextReview);
        carriedChat = carried !== nextReview;
        nextReview = carried;
      }
      if (!sameReview) {
        const config =
          nextReview.chatConfig ?? nextReview.chatAgent?.modelConfig ?? chatDefaults.default;
        nextReview.chatConfig = config;
        setAiChatModel(config.model);
        setAiChatEffort(config.effort);
      }
      const resetApprovals = nextReview.approvedSnapshotId === result.snapshotId;
      if (nextReview.approvedSnapshotId === result.snapshotId) {
        const approvedPaths = new Set(nextReview.approvedFiles);
        nextReview.approvedFileSnapshots = Object.fromEntries(
          result.files
            .filter((file) => approvedPaths.has(file.path))
            .map((file) => [file.path, file.snapshotId]),
        );
        nextReview.approvedSnapshotId = null;
      }
      if (resetApprovals || carriedChat) {
        await invoke("save_review", { session: nextReview });
        if (requestId !== comparisonLoadRef.current) return;
      }
      if (carriedChat) {
        const oldKey = reviewQueueKey(previousReview!);
        const newKey = reviewQueueKey(nextReview);
        const queued = chatQueuesRef.current[oldKey] ?? [];
        const journalIds = new Set(
          queued.flatMap((item) => (item.telegram ? [item.telegram.journalId] : [])),
        );
        const activeJournalId = telegramRef.current.status?.journalId;
        if (activeJournalId) journalIds.add(activeJournalId);
        if (queued.length || journalIds.size) {
          const wasPaused =
            pausedQueueKeysRef.current.has(oldKey) ||
            (!!chatQueuesRef.current[newKey]?.length && pausedQueueKeysRef.current.has(newKey));
          setQueuePaused(oldKey, true);
          setQueuePaused(newKey, true);
          // A carried conversation keeps its pending messages, including their durable
          // Telegram identity. Persist the binding before allowing the new queue to run.
          for (const journalId of journalIds) {
            await updateTelegramJournal(
              telegramJournalKey(repo.rootPath, journalId),
              (journal) => ({
                ...journal,
                entries: journal.entries.map((entry) =>
                  entry.workspaceKey === oldKey &&
                  (entry.phase === "transcribing" ||
                    entry.phase === "prepared" ||
                    entry.phase === "queued")
                    ? { ...entry, workspaceKey: newKey }
                    : entry,
                ),
              }),
            );
          }
          const nextQueues = { ...chatQueuesRef.current };
          nextQueues[newKey] = [...(nextQueues[oldKey] ?? []), ...(nextQueues[newKey] ?? [])];
          delete nextQueues[oldKey];
          chatQueuesRef.current = nextQueues;
          setChatQueues(nextQueues);
          saveChatQueues(nextQueues);
          await fileStore.flush();
          if (requestId !== comparisonLoadRef.current) return;
          setQueuePaused(
            newKey,
            wasPaused || (queued.length > 0 && !queued.some((item) => item.telegram)),
          );
        }
        if (reviewRunQueueKeyRef.current === oldKey) reviewRunQueueKeyRef.current = newKey;
      }
      setReview(nextReview);
      const editedPath =
        refresh && autoOpenEditedFile && !fileEditDirty
          ? [...changedPathsRef.current]
              .reverse()
              .find((path) => result.files.some((file) => file.path === path))
          : undefined;
      if (refresh) changedPathsRef.current = [];
      const nextFile =
        result.files.find((file) => file.path === editedPath) ??
        result.files.find((file) => file.path === selectedFile?.path) ??
        result.files[0] ??
        null;
      if (nextFile) {
        if (
          fileViewMode === "edit" &&
          (result.mode !== "workingCopy" || nextFile.binary || nextFile.status === "deleted")
        ) {
          setFileViewMode(defaultFileViewMode);
          setFileEditDraft(null);
        }
        await loadFile(nextFile, result, refresh, refresh);
        if (requestId !== comparisonLoadRef.current) return;
      } else {
        setSelectedFile(null);
        setDiff(null);
        setSelection(null);
        setFileEditDraft(null);
        setFileViewMode(defaultFileViewMode);
      }
      if (mode === "branch") setBranchComparisonError("");
    } catch (reason) {
      if (requestId !== comparisonLoadRef.current) return;
      if (!refresh || blocksBranchComparison) {
        setComparison(null);
        setReview(null);
        delete workspaceCacheRef.current[mode];
      }
      if (blocksBranchComparison) setBranchComparisonError(message(reason));
      else setError(message(reason));
    } finally {
      if (requestId === comparisonLoadRef.current) setLoading(false);
    }
  };

  const activateRepository = async (repo: RepositoryInfo) => {
    if (repositoryRef.current?.rootPath !== repo.rootPath) {
      updatePausedQueues(
        pauseRestoredChatQueues(pausedQueueKeysRef.current, chatQueuesRef.current, null, {}),
      );
    }
    setRepository(repo);
    const refs = await invoke<BranchRefs>("list_branch_refs");
    setBranchRefs(refs);
    setCompareRef(repo.currentBranch ?? "");
    setBaseRef(refs.defaultBase ?? "");
    setFilter("");
    await loadComparison(repo, false, "workingCopy");
  };

  const initializeRepository = useEffectEvent(activateRepository);
  useEffect(() => {
    void invoke<RepositoryInfo | null>("current_repository")
      .then((repo) => {
        if (repo) return initializeRepository(repo);
      })
      .catch((reason) => setError(message(reason)));
  }, []);

  const switchComparisonMode = (next: Comparison["mode"]) => {
    if (next === comparisonMode) return;
    discardFileEdit(() => {
      cacheWorkspace();
      ++comparisonLoadRef.current;
      ++fileLoadRef.current;
      setComparisonMode(next);
      setLoading(false);
      setDiffLoading(false);
      setError("");
      setBranchComparisonError("");
      setSelection(null);
      const cached = workspaceCacheRef.current[next];
      if (cached) {
        setComparison(cached.comparison);
        setReview(cached.review);
        const config =
          cached.review?.chatConfig ??
          cached.review?.chatAgent?.modelConfig ??
          chatDefaults.default;
        setAiChatModel(config.model);
        setAiChatEffort(config.effort);
        setSelectedFile(cached.selectedFile);
        setDiff(null);
        setFileViewMode(cached.viewMode);
        setExpandedFolders(new Set(cached.expandedFolders));
        if (cached.selectedFile && cached.viewMode !== "edit")
          void loadFile(cached.selectedFile, cached.comparison);
        return;
      }
      setComparison(null);
      setReview(null);
      setSelectedFile(null);
      setDiff(null);
      setFileViewMode(defaultFileViewMode);
      setExpandedFolders(new Set());
    });
  };

  const selectBranchComparison = (nextBaseRef: string) => {
    if (
      !repository ||
      !repository.currentBranch ||
      !nextBaseRef ||
      nextBaseRef === repository.currentBranch
    )
      return;
    const nextCompareRef = repository.currentBranch;
    const cached = workspaceCacheRef.current.branch;
    if (
      cached?.comparison.baseRef === nextBaseRef &&
      cached.comparison.compareRef === nextCompareRef
    ) {
      setBaseRef(nextBaseRef);
      setCompareRef(nextCompareRef);
      switchComparisonMode("branch");
      return;
    }
    discardFileEdit(() => {
      setBaseRef(nextBaseRef);
      setCompareRef(nextCompareRef);
      cacheWorkspace();
      delete workspaceCacheRef.current.branch;
      ++comparisonLoadRef.current;
      ++fileLoadRef.current;
      setComparisonMode("branch");
      setLoading(false);
      setDiffLoading(false);
      setError("");
      setSelection(null);
      void loadComparison(repository, false, "branch", nextBaseRef, nextCompareRef);
    });
  };

  const workspaceOperationBusy =
    !!taskGitAction ||
    commitRunning ||
    commitGenerating ||
    runStatus === "running" ||
    runStatus === "stopping" ||
    branchSwitching ||
    branchesFetching ||
    branchPulling ||
    branchPushing;
  const branchActionBusy =
    workspaceOperationBusy ||
    aiChatRunning ||
    Object.values(taskRuns).some((run) => run.mode === "default");
  const branchFilterTerm = branchFilter.trim().toLowerCase();
  const localBranchNames = useMemo(() => new Set(branchRefs?.refs), [branchRefs?.refs]);
  const localBranches = (branchRefs?.refs ?? []).filter((branch) =>
    branch.toLowerCase().includes(branchFilterTerm),
  );
  const remoteBranches = (branchRefs?.remoteRefs ?? []).filter(
    (branch) =>
      !localBranchNames.has(branch.slice("origin/".length)) &&
      branch.toLowerCase().includes(branchFilterTerm),
  );
  const localBranchTree = buildBranchTree(localBranches);
  const remoteBranchTree = buildBranchTree(remoteBranches, "origin/");

  const toggleBranchFolder = (path: string) => {
    setExpandedBranchFolders((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const fetchBranches = async () => {
    if (branchActionBusy) return;
    setBranchesFetching(true);
    setError("");
    try {
      setBranchRefs(await invoke<BranchRefs>("fetch_branches"));
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBranchesFetching(false);
    }
  };

  const pullBranch = async () => {
    if (!repository || branchActionBusy) return;
    setBranchPulling(true);
    setError("");
    workspaceCacheRef.current = {};
    ++comparisonLoadRef.current;
    ++fileLoadRef.current;
    setComparisonMode("workingCopy");
    try {
      const repo = await invoke<RepositoryInfo>("pull_current_branch");
      await activateRepository(repo);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBranchPulling(false);
    }
  };

  const pushBranch = async () => {
    if (!repository || branchActionBusy) return;
    setBranchPushing(true);
    setError("");
    try {
      setBranchRefs(await invoke<BranchRefs>("push_current_branch"));
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBranchPushing(false);
    }
  };

  const switchBranch = async (branch: string) => {
    if (!repository || branch === repository.currentBranch || branchActionBusy) return;
    setBranchPickerOpen(false);
    setBranchSwitching(true);
    setError("");
    workspaceCacheRef.current = {};
    ++comparisonLoadRef.current;
    ++fileLoadRef.current;
    setComparisonMode("workingCopy");
    try {
      const repo = await invoke<RepositoryInfo>("switch_branch", { branch });
      await activateRepository(repo);
      if (autoFetchPullOnBranchSwitch && repo.hasOrigin) {
        const refs = await invoke<BranchRefs>("fetch_branches");
        setBranchRefs(refs);
        if (refs.pullCount && refs.pullCount > 0) {
          await activateRepository(await invoke<RepositoryInfo>("pull_current_branch"));
        }
      }
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBranchSwitching(false);
    }
  };

  const commitChanges = async () => {
    if (
      !repository ||
      !comparison ||
      comparison.mode !== "workingCopy" ||
      !commitMessage.trim() ||
      commitRunning ||
      aiChatRunning ||
      fileEditDirty
    )
      return;
    setCommitRunning(true);
    setError("");
    try {
      const repo = await invoke<RepositoryInfo>("commit_working_copy", {
        message: commitMessage,
        snapshotId: comparison.snapshotId,
      });
      workspaceCacheRef.current = {};
      setRepository(repo);
      setCommitMessage("");
      await loadComparison(repo, true, "workingCopy");
    } catch (reason) {
      setError(message(reason));
    } finally {
      setCommitRunning(false);
    }
  };

  const generateCommitMessage = async () => {
    if (
      !comparison ||
      comparison.mode !== "workingCopy" ||
      commitGenerating ||
      commitRunning ||
      fileEditDirty
    )
      return;
    setCommitGenerating(true);
    setError("");
    try {
      setCommitMessage(
        await invoke<string>("generate_commit_message", {
          snapshotId: comparison.snapshotId,
          model: commitMessageModel,
        }),
      );
    } catch (reason) {
      setError(message(reason));
    } finally {
      setCommitGenerating(false);
    }
  };

  const chooseRepository = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Open Git repository",
    });
    if (typeof selected !== "string") return;
    workspaceCacheRef.current = {};
    ++comparisonLoadRef.current;
    ++fileLoadRef.current;
    setComparisonMode("workingCopy");
    setLoading(true);
    setError("");
    try {
      let result = await invoke<OpenRepositoryResult>("open_repository", {
        path: selected,
        initialize: false,
      });
      if (result.status === "setupNeeded") {
        const setup = await ask(
          result.reason === "notRepository"
            ? "Dieser Ordner ist noch kein Git-Repository. Soll Lotse ihn auf main mit einem leeren Initial commit einrichten?"
            : "Dieses Git-Repository hat noch keinen Commit. Soll Lotse main mit einem leeren Initial commit einrichten?",
          {
            title: "Repository einrichten?",
            kind: "info",
            okLabel: "Einrichten",
            cancelLabel: "Abbrechen",
          },
        );
        if (!setup) return;
        result = await invoke<OpenRepositoryResult>("open_repository", {
          path: selected,
          initialize: true,
        });
      }
      if (result.status !== "opened") return;
      if (result.focusedExisting) {
        if (!repositoryRef.current) await getCurrentWindow().close();
        return;
      }
      await activateRepository(result.repository);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setLoading(false);
    }
  };

  const openRequestedRepository = useEffectEvent(() => {
    discardFileEdit(() => void chooseRepository());
  });
  useEffect(() => {
    const requested = listen("open-repository-requested", () => openRequestedRepository());
    return () => void requested.then((unlisten) => unlisten());
  }, []);

  useLayoutEffect(() => {
    refreshRef.current = refreshCurrentRepository;
  });
  async function refreshCurrentRepository() {
    if (!repository) return;
    const repo = await invoke<RepositoryInfo>("refresh_repository");
    setRepository(repo);
    const branchChanged = repo.currentBranch !== repository.currentBranch;
    const refs =
      branchChanged || comparisonMode === "branch"
        ? await invoke<BranchRefs>("list_branch_refs")
        : null;
    if (refs) setBranchRefs(refs);
    if (branchChanged) {
      workspaceCacheRef.current = {};
      setCompareRef(repo.currentBranch ?? "");
    }
    if (comparisonMode === "branch") {
      const nextCompareRef = repo.currentBranch ?? "";
      setCompareRef(nextCompareRef);
      if (
        !baseRef ||
        !nextCompareRef ||
        baseRef === nextCompareRef ||
        !refs?.refs.includes(baseRef)
      ) {
        ++comparisonLoadRef.current;
        ++fileLoadRef.current;
        workspaceCacheRef.current = {};
        setComparisonMode("workingCopy");
        setError("");
        await loadComparison(repo, false, "workingCopy");
        return;
      }
      await loadComparison(repo, true, "branch", baseRef, nextCompareRef);
      return;
    }
    await loadComparison(repo, true, comparisonMode);
  }

  useEffect(() => {
    const root = repository?.rootPath;
    if (!root) return;
    let active = true;
    let timer: number | undefined;
    let running = false;
    let pending = false;
    const refresh = async () => {
      if (running) {
        pending = true;
        return;
      }
      running = true;
      do {
        pending = false;
        try {
          await refreshRef.current();
        } catch (reason) {
          setError(message(reason));
        }
      } while (active && pending);
      running = false;
    };
    const schedule = () => {
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        void refresh();
      }, 250);
    };
    const changed = listen<{ rootPath: string; paths: string[] }>("repository-changed", (event) => {
      if (active && event.payload.rootPath === root) {
        if (
          comparisonMode === "branch" &&
          event.payload.paths.length &&
          !event.payload.paths.includes(".git/HEAD")
        )
          return;
        changedPathsRef.current.push(...event.payload.paths);
        schedule();
      }
    });
    const failed = listen<string>("repository-watch-error", (event) => {
      if (active) setError(`Repository watcher: ${event.payload}`);
    });
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
      void changed.then((unlisten) => unlisten());
      void failed.then((unlisten) => unlisten());
    };
  }, [repository?.rootPath, comparisonMode]);

  const persistReview = async (next: ReviewSession) => {
    reviewRef.current = next;
    setReview(next);
    try {
      await invoke("save_review", { session: next });
      return true;
    } catch (reason) {
      setError(message(reason));
      return false;
    }
  };

  const toggleFileApproval = () => {
    if (!review || !comparison || !selectedFile) return;
    const current = [...approvedFiles];
    const next = current.includes(selectedFile.path)
      ? current.filter((path) => path !== selectedFile.path)
      : [...current, selectedFile.path];
    const approvedFileSnapshots = Object.fromEntries(
      next
        .map((path) => [path, comparison.files.find((file) => file.path === path)?.snapshotId])
        .filter((entry): entry is [string, string] => !!entry[1]),
    );
    void persistReview({
      ...review,
      approvedFiles: next,
      approvedFileSnapshots,
      approvedSnapshotId: null,
    });
  };

  const revertFile = async () => {
    if (!comparison || !selectedFile || comparison.mode !== "workingCopy" || revertRunning) return;
    setRevertRunning(true);
    setError("");
    try {
      await invoke("revert_working_file", {
        path: selectedFile.path,
        snapshotId: comparison.snapshotId,
      });
      await refreshRef.current();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setRevertRunning(false);
    }
  };

  const selectLine = (side: CommentSide, cell: DiffCell, extend: boolean) => {
    if (!diff) return;
    const cells = diff.hunks.flatMap((hunk) =>
      hunk.rows.flatMap((row) => {
        const candidate = side === "base" ? row.old : row.new;
        return candidate ? [candidate] : [];
      }),
    );
    if (!extend || selection?.filePath !== diff.path || selection.side !== side) {
      setSelection({ filePath: diff.path, side, lines: [cell] });
      return;
    }
    const anchor = selection.lines[0];
    const from = cells.findIndex(
      (item) => item.lineNumber === anchor.lineNumber && item.text === anchor.text,
    );
    const to = cells.findIndex(
      (item) => item.lineNumber === cell.lineNumber && item.text === cell.text,
    );
    if (from >= 0 && to >= 0)
      setSelection({
        filePath: diff.path,
        side,
        lines: cells.slice(Math.min(from, to), Math.max(from, to) + 1),
      });
  };

  const discardPlaybookDraft = (action: () => void) => {
    const saved = playbooks.find((playbook) => playbook.id === playbookDraft.id);
    if (
      playbookContent(playbookDraft) ===
      playbookContent(saved ?? { ...newPlaybook(), id: playbookDraft.id })
    )
      return action();
    setConfirmation({
      title: "Discard unsaved changes?",
      description: "Your changes to this playbook have not been saved.",
      actionLabel: "Discard",
      action,
    });
  };

  const selectPlaybook = (playbook: Playbook) =>
    discardPlaybookDraft(() => {
      setSelectedPlaybookId(playbook.id);
      setPlaybookDraft({ ...playbook });
      setPlaybookError("");
      setPlaybookSaveNotice("");
    });

  const savePlaybook = () => {
    const title = playbookDraft.title.trim();
    const prompt = playbookDraft.prompt.trim();
    if (!title || title.length > 200) {
      setPlaybookError("Add a title of at most 200 characters.");
      return null;
    }
    if (!prompt || prompt.length > 20_000) {
      setPlaybookError("Add a prompt of at most 20,000 characters.");
      return null;
    }
    const variableNames = playbookDraft.variables.map((variable) => variable.name.trim());
    if (
      variableNames.some((name) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) ||
      new Set(variableNames).size !== variableNames.length
    ) {
      setPlaybookError("Variable names must be unique and use letters, numbers, and underscores.");
      return null;
    }
    if (playbookDraft.variables.some((variable) => !variable.label.trim())) {
      setPlaybookError("Add a label for every variable.");
      return null;
    }
    const saved = {
      ...playbookDraft,
      title,
      prompt,
      description: playbookDraft.description.trim(),
      variables: playbookDraft.variables.map((variable) => ({
        ...variable,
        name: variable.name.trim(),
        label: variable.label.trim(),
      })),
    };
    setPlaybooks((current) =>
      current.some((item) => item.id === saved.id)
        ? current.map((item) => (item.id === saved.id ? saved : item))
        : [...current, saved],
    );
    setSelectedPlaybookId(saved.id);
    setPlaybookDraft(saved);
    setPlaybookError("");
    setPlaybookSaveNotice("Saved");
    window.setTimeout(() => setPlaybookSaveNotice(""), 2_000);
    return saved;
  };

  const createPlaybook = () =>
    discardPlaybookDraft(() => {
      const next = newPlaybook();
      setSelectedPlaybookId(next.id);
      setPlaybookDraft(next);
      setPlaybookError("");
      setPlaybookSaveNotice("");
    });

  const deletePlaybook = () => {
    const existing = playbooks.find((playbook) => playbook.id === playbookDraft.id);
    if (!existing) {
      createPlaybook();
      return;
    }
    setConfirmation({
      title: `Delete “${existing.title}”?`,
      description: "This removes the saved playbook. This action cannot be undone.",
      actionLabel: "Delete",
      action: () => {
        const next = playbooks.filter((playbook) => playbook.id !== existing.id);
        const selected = next[0] ?? newPlaybook();
        setPlaybooks(next);
        setSelectedPlaybookId(selected.id);
        setPlaybookDraft({ ...selected });
        setPlaybookError("");
        setPlaybookSaveNotice("");
      },
    });
  };

  const addChatFiles = async (paths: string[], taskId?: string) => {
    if (!comparison || aiChatImageImportingRef.current) return;
    aiChatImageImportingRef.current = true;
    const task = taskId ? tasks.find((task) => task.id === taskId) : undefined;
    const currentAttachments = task
      ? [...task.attachments, ...taskAssetAttachments(task, taskAssetSelections[task.id] ?? [])]
      : chatRequestContext.attachments;
    const remaining = 12 - currentAttachments.length;
    if (paths.length > remaining) {
      setError("Attach up to 12 items per message.");
      aiChatImageImportingRef.current = false;
      return;
    }
    try {
      const imported = await invoke<ChatAttachment[]>("import_chat_files", { paths });
      if (taskId) {
        await invoke("retain_task_images", {
          paths: imported.flatMap((attachment) =>
            isChatUpload(attachment) ? [attachment.path] : [],
          ),
        });
        updateTask(taskId, (task) => ({
          ...task,
          attachments: [...task.attachments, ...imported],
        }));
      } else setAiChatUploads((current) => [...current, ...imported]);
    } catch (reason) {
      setError(message(reason));
    } finally {
      aiChatImageImportingRef.current = false;
    }
  };

  const pasteChatImage = async (image: File, taskId?: string) => {
    if (!comparison || aiChatImageImportingRef.current) return;
    const task = taskId ? tasks.find((task) => task.id === taskId) : undefined;
    const currentAttachments = task
      ? [...task.attachments, ...taskAssetAttachments(task, taskAssetSelections[task.id] ?? [])]
      : chatRequestContext.attachments;
    if (currentAttachments.length >= 12) {
      setError("Attach up to 12 items per message.");
      return;
    }
    aiChatImageImportingRef.current = true;
    try {
      const imported = await invoke<ChatAttachment>("import_pasted_chat_image", {
        bytes: Array.from(new Uint8Array(await image.arrayBuffer())),
        name: image.name,
      });
      if (taskId && imported.kind === "image") {
        await invoke("retain_task_images", { paths: [imported.path] });
        updateTask(taskId, (task) => ({ ...task, attachments: [...task.attachments, imported] }));
      } else setAiChatUploads((current) => [...current, imported]);
    } catch (reason) {
      setError(message(reason));
    } finally {
      aiChatImageImportingRef.current = false;
    }
  };

  const removeChatImage = (path: string, taskId?: string) => {
    if (taskId)
      updateTask(taskId, (task) => ({
        ...task,
        attachments: task.attachments.filter(
          (attachment) => !isChatUpload(attachment) || attachment.path !== path,
        ),
      }));
    else
      setAiChatUploads((current) =>
        current.filter((attachment) => !isChatUpload(attachment) || attachment.path !== path),
      );
    void invoke("remove_chat_image", { path }).catch((reason) => setError(message(reason)));
  };

  const removeTaskImages = async (tasksToRemove: RepositoryTask | RepositoryTask[]) => {
    const items = Array.isArray(tasksToRemove) ? tasksToRemove : [tasksToRemove];
    for (const path of new Set(items.flatMap(taskImagePaths)))
      await invoke("remove_chat_image", { path }).catch(() => {});
  };

  const addTaskAssets = async (taskId: string, paths: string[]) => {
    if (taskRunsRef.current[taskId] || taskStartingRef.current.has(taskId)) return;
    try {
      const assets = await invoke<TaskAsset[]>("import_task_assets", { taskId, paths });
      updateTask(taskId, (task) => ({ ...task, assets: [...task.assets, ...assets] }));
    } catch (reason) {
      setError(message(reason));
    }
  };

  const removeTaskAsset = async (task: RepositoryTask, assetId: string) => {
    if (taskRunsRef.current[task.id] || taskStartingRef.current.has(task.id)) return;
    const queued = repository
      ? (chatQueuesRef.current[taskQueueKey(repository.rootPath, task.id)] ?? [])
      : [];
    const usedInChat =
      task.chatMessages.some((entry) =>
        entry.attachments?.some(
          (attachment) => attachment.kind === "taskAsset" && attachment.id === assetId,
        ),
      ) ||
      queued.some((entry) =>
        entry.context.attachments.some(
          (attachment) => attachment.kind === "taskAsset" && attachment.id === assetId,
        ),
      );
    try {
      if (!usedInChat) await invoke("remove_task_asset", { taskId: task.id, assetId });
      updateTask(task.id, (current) => ({
        ...current,
        assets: current.assets.filter((asset) => asset.id !== assetId),
      }));
      setTaskAssetSelections((current) => ({
        ...current,
        [task.id]: (current[task.id] ?? []).filter((id) => id !== assetId),
      }));
    } catch (reason) {
      setError(message(reason));
    }
  };

  const startChatTurn = async (
    request: {
      threadId: string | null;
      requireExistingThread?: boolean;
      currentComparison?: Comparison;
      chatAgent?: ChatAgent | null;
      model: string;
      effort: ChatEffort;
      mode: AiChatMode;
      goalSettings?: GoalSettings;
      prompt: string;
      context: ChatRequestContext;
      allowLongPrompt?: boolean;
      taskId?: string;
      taskLocation?: RepositoryTask["location"];
      taskTitle?: string;
      taskDescription?: string;
      prepareStart?: () => Promise<void>;
      beforeStart?: () => boolean;
      telegramConnectionId?: string;
      playbook?: UsageItem;
    },
    onEvent: (event: AgentTurnEvent) => void,
  ) => {
    await syncMcpContextRef.current();
    if (request.prepareStart) await request.prepareStart();
    if (request.beforeStart && !request.beforeStart())
      throw new Error("The request was not started because the conversation or workspace changed.");
    const responseTiming = measureCodexResponse(onEvent);
    const turnComparison = request.currentComparison ?? comparison!;
    const accepted = await invoke<AiChatAccepted>("ai_chat_send", {
      input: {
        baseOid: turnComparison.baseOid,
        mode: turnComparison.mode,
        baseRef: turnComparison.baseRef,
        compareRef: turnComparison.compareRef,
        snapshotId: turnComparison.snapshotId,
        agentThreadId: request.threadId,
        ...(request.requireExistingThread ? { requireExistingThread: true } : {}),
        model: request.model,
        effort: request.effort,
        collaborationMode: request.mode,
        goal:
          request.mode === "default" ? (request.goalSettings ?? defaultChatGoal) : defaultChatGoal,
        prompt: request.prompt,
        userRules,
        agentPrompt: request.chatAgent?.prompt ?? "",
        chatAgent: request.taskId ? request.chatAgent : null,
        chatContext: request.context,
        comments: review!.comments,
        allowLongPrompt: request.allowLongPrompt,
        taskId: request.taskId,
        taskLocation: request.taskLocation,
        taskTitle: request.taskTitle,
        taskDescription: request.taskDescription,
        telegramConnectionId: request.telegramConnectionId,
      },
      events: new Channel<AgentTurnEvent>(responseTiming.onEvent),
    }).catch((reason: unknown) => {
      responseTiming.startFailed();
      if (
        typeof reason === "object" &&
        reason !== null &&
        "message" in reason &&
        typeof reason.message === "string" &&
        "kind" in reason
      ) {
        if (reason.kind === "notStarted") throw new ChatNotStartedError(reason.message);
        if (reason.kind === "startUncertain") throw new Error(reason.message);
      }
      throw reason;
    });
    void recordUsage({
      id: accepted.requestId,
      kind: "run",
      at: Date.now(),
      agent: request.chatAgent
        ? { id: request.chatAgent.id, title: request.chatAgent.title }
        : { id: "unassigned", title: "No agent" },
      model: request.model,
      playbook: request.playbook,
    }).catch((reason) => setError(`Usage could not be saved: ${message(reason)}`));
    return accepted;
  };

  const sendAiChat = async (
    promptOverride?: string,
    requestContext = chatRequestContext,
    modeOverride?: AiChatMode,
    configurationOverride?: ChatDefaults[AiChatMode],
    queuedItem?: QueuedChatMessage,
    onAccepted?: (accepted: AiChatAccepted) => void,
    beforeStart?: () => boolean,
    playbook?: UsageItem,
  ): Promise<boolean> => {
    const turnMode = modeOverride ?? aiChatMode;
    const prompt = (promptOverride ?? aiChatDraft).trim();
    const currentReview = reviewRef.current;
    if (
      !comparison ||
      !currentReview ||
      aiChatRunningRef.current ||
      workspaceChatFinishingRef.current ||
      (!prompt && !requestContext.attachments.some(isChatUpload))
    )
      return false;
    const configError = chatConfigurationError(
      configurationOverride?.model ?? aiChatModel,
      configurationOverride?.effort ?? aiChatEffort,
      chatModels,
      modelsLoaded,
    );
    if (configError) {
      setError(configError);
      return false;
    }
    const currentSelection = queuedItem ? queuedItem.selection : selection;
    const previous = currentReview.chatMessages ?? [];
    const userMessage: ChatMessage = {
      id: queuedItem?.id ?? crypto.randomUUID(),
      role: "user",
      body: prompt,
      createdAt: new Date().toISOString(),
      selection: currentSelection,
      snapshotId: comparison.snapshotId,
      suggestions: [],
      contexts: [],
      attachments: requestContext.attachments,
    };
    const pendingReview = {
      ...currentReview,
      chatMessages: [
        ...previous.filter((entry) => entry.id !== userMessage.id).slice(-98),
        userMessage,
      ],
    };
    aiChatCancelRequested.current = false;
    aiChatTurnModeRef.current = turnMode;
    resetAiChatTimeline();
    setAiChatPlan(null);
    if (!queuedItem) {
      setAiChatDraft("");
      setAiChatUploads([]);
    }
    aiChatRunningRef.current = true;
    reviewRunQueueKeyRef.current = reviewQueueKey(currentReview);
    reviewRunSessionRef.current = pendingReview;
    workspaceCompletionRef.current = null;
    setAiChatRunning(true);
    setAiChatStatus("Preparing the current review context…");
    setError("");
    try {
      if (!(await persistReview(pendingReview)))
        throw new Error("Could not save the message before sending.");
      if (aiChatCancelRequested.current) {
        aiChatRunningRef.current = false;
        setAiChatRunning(false);
        setAiChatStatus("");
        reviewRunSessionRef.current = null;
        if (
          reviewRef.current &&
          reviewQueueKey(reviewRef.current) === reviewQueueKey(currentReview)
        )
          void persistReview(currentReview);
        if (!queuedItem) {
          setAiChatDraft(promptOverride ?? aiChatDraft);
          setAiChatUploads(requestContext.attachments.filter(isChatUpload));
        }
        return false;
      }
      const requestedModel = configurationOverride?.model ?? aiChatModel;
      const requestedEffort = configurationOverride?.effort ?? aiChatEffort;
      const verify =
        turnMode === "default" && !queuedItem?.telegram && workspaceJevEnabled(currentReview);
      if (verify)
        workspaceCompletionRef.current = {
          objective: prompt || "Complete the request for the attached files.",
          description: "",
          rounds: 0,
          unfinishedSteps: 0,
          branch: repository?.currentBranch ?? null,
          resume: async (threadId, beforeStart, onEvent) => {
            const currentComparison =
              currentReview.mode === "workingCopy"
                ? await invoke<Comparison>("compare_working_copy")
                : await invoke<Comparison>("compare_branches", {
                    baseRef: currentReview.baseRef,
                    compareRef: currentReview.compareRef,
                  });
            if (
              !comparisonMatchesReview(currentComparison, currentReview) ||
              (currentReview.mode === "branch" &&
                currentComparison.compareCommitOid !== comparison.compareCommitOid)
            ) {
              throw new Error("The comparison changed before the agent could continue.");
            }
            return startChatTurn(
              {
                threadId,
                requireExistingThread: true,
                currentComparison,
                chatAgent: currentReview.chatAgent,
                model: requestedModel,
                effort: requestedEffort,
                mode: turnMode,
                prompt: jevContinuationPrompt,
                context: { mode: "auto", attachments: [] },
                beforeStart,
              },
              onEvent,
            );
          },
        };
      setAiChatServerModel(requestedModel);
      const earlyEvents: AgentTurnEvent[] = [];
      let runReady = false;
      let acceptedRequestId: string | undefined;
      const dispatchEvent = (event: AgentTurnEvent) => {
        if (!acceptedRequestId || aiChatTurnRef.current?.requestId !== acceptedRequestId) return;
        if (event.type === "chat" && event.payload.requestId !== acceptedRequestId) return;
        handleTurnEvent(event);
      };
      const result = await startChatTurn(
        {
          threadId: currentReview.agentThreadId,
          goalSettings: normalizeChatGoal(currentReview.chatGoal),
          chatAgent: currentReview.chatAgent,
          model: requestedModel,
          effort: requestedEffort,
          mode: turnMode,
          prompt,
          context: requestContext,
          allowLongPrompt: !!queuedItem?.telegram,
          telegramConnectionId: queuedItem?.telegram?.connectionId,
          beforeStart,
          playbook: queuedItem?.playbook ?? playbook,
        },
        (event) => {
          if (runReady) dispatchEvent(event);
          else earlyEvents.push(event);
        },
      );
      acceptedRequestId = result.requestId;
      aiChatTurnRef.current = result;
      assistantSteerBoundariesRef.current.set(result, new AssistantSteerBoundary());
      onAccepted?.(result);
      reviewRunSessionRef.current = {
        ...(visibleReviewRunSession() ?? reviewRunSessionRef.current ?? pendingReview),
        agentThreadId: result.threadId,
      };
      if (reviewRef.current && reviewQueueKey(reviewRef.current) === reviewRunQueueKeyRef.current)
        await persistReview(reviewRunSessionRef.current);
      else
        try {
          await invoke("save_review", { session: reviewRunSessionRef.current });
        } catch (reason) {
          setError(message(reason));
        }
      runReady = true;
      earlyEvents.forEach(dispatchEvent);
      return true;
    } catch (reason) {
      const error = message(reason);
      setError(error);
      setAiChatRunning(false);
      aiChatRunningRef.current = false;
      setAiChatStatus("");
      aiChatTurnRef.current = null;
      workspaceCompletionRef.current = null;
      reviewRunSessionRef.current = null;
      if (!queuedItem) {
        setAiChatDraft(promptOverride ?? aiChatDraft);
        setAiChatUploads(requestContext.attachments.filter(isChatUpload));
      }
      const visibleReview =
        reviewRef.current && reviewQueueKey(reviewRef.current) === reviewQueueKey(currentReview)
          ? reviewRef.current
          : null;
      if (visibleReview)
        void persistReview({
          ...visibleReview,
          chatMessages: visibleReview.chatMessages.filter((entry) => entry.id !== userMessage.id),
        });
      else
        void invoke("save_review", { session: currentReview }).catch((reason) =>
          setError(message(reason)),
        );
      return false;
    } finally {
      // Completion arrives through the turn channel so text can stream into the panel.
    }
  };

  const updateTask = (id: string, update: (task: RepositoryTask) => RepositoryTask) =>
    setTasks((current) => current.map((task) => (task.id === id ? update(task) : task)));
  const updateTaskAtRoot = (
    rootPath: string,
    id: string,
    change: (task: RepositoryTask) => RepositoryTask,
  ) => {
    const update = (task: RepositoryTask) => (task.id === id ? change(task) : task);
    const active = repositoryRef.current?.rootPath === rootPath;
    // Persist before a repository switch can replace React's task state.
    const previous = active ? tasksRef.current : loadTasks(rootPath, chatDefaults);
    const next = timestampTaskUpdates(previous, previous.map(update));
    if (active) setTasks(next);
    else saveTasks(rootPath, next);
    void fileStore.flush().catch((reason) => setError(message(reason)));
  };

  const updateCustomFields = (fields: TaskCustomField[]) => {
    setCustomFields(fields);
    saveTaskCustomFields(fields);
    setCustomFieldError("");
  };
  const clearCustomFieldValues = (fieldId: string, optionId?: string): boolean => {
    try {
      removeTaskCustomFieldValues(fieldId, optionId);
    } catch (reason) {
      setCustomFieldError(`Could not remove task values: ${message(reason)}`);
      return false;
    }
    setTasks((current) =>
      current.map((task) => {
        if (
          !Object.prototype.hasOwnProperty.call(task.customFields, fieldId) ||
          (optionId !== undefined && task.customFields[fieldId] !== optionId)
        )
          return task;
        const customFields = { ...task.customFields };
        delete customFields[fieldId];
        return { ...task, customFields };
      }),
    );
    return true;
  };
  const changeTaskCustomField = (
    rootPath: string,
    taskId: string,
    fieldId: string,
    value: string | null,
  ) =>
    updateTaskAtRoot(rootPath, taskId, (task) => {
      const customFields = { ...task.customFields };
      if (value === null) delete customFields[fieldId];
      else customFields[fieldId] = value;
      return { ...task, customFields };
    });

  const deleteTasks = async (ids: Set<string>) => {
    if (taskDeletionBusyRef.current) return false;
    const deletionRoot = repository?.rootPath;
    const removed = tasksRef.current.filter((task) => ids.has(task.id));
    if (!removed.length) return true;
    taskDeletionBusyRef.current = true;
    try {
      for (const task of removed) {
        if (repositoryRef.current?.rootPath !== deletionRoot)
          throw new Error(
            "Repository changed during deletion. Inspect the original tasks before retrying.",
          );
        if (taskRunsRef.current[task.id] || taskStartingRef.current.has(task.id))
          throw new Error("Task is running.");
        await invoke("delete_task_worktree", { taskId: task.id });
      }
      if (repositoryRef.current?.rootPath !== deletionRoot)
        throw new Error(
          "Repository changed during deletion. Inspect the original tasks before retrying.",
        );
    } catch (reason) {
      setError(
        `Could not delete the task worktree: ${message(reason)}. Tasks were kept; try deleting them again.`,
      );
      taskDeletionBusyRef.current = false;
      return false;
    }
    void removeTaskImages(removed);
    if (repository)
      for (const task of removed) {
        const key = taskQueueKey(repository.rootPath, task.id);
        for (const item of chatQueuesRef.current[key] ?? []) removeQueued(key, item.id, true);
        removePipelineRuns(key);
      }
    removed.forEach((task) => {
      void invoke("delete_task_assets", { taskId: task.id }).catch((reason) =>
        setError(message(reason)),
      );
    });
    setTaskTerminals((current) =>
      current.filter((terminal) => !terminal.taskId || !ids.has(terminal.taskId)),
    );
    const remaining = tasksRef.current.filter((task) => !ids.has(task.id));
    setTasks(remaining);
    setTaskDrafts((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => !ids.has(id))),
    );
    setTaskAssetSelections((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => !ids.has(id))),
    );
    setNewTaskDrafts((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => id === "root" || !ids.has(id))),
    );
    setCollapsedTaskIds((current) => new Set([...current].filter((id) => !ids.has(id))));
    if (selectedTaskId && ids.has(selectedTaskId)) setSelectedTaskId(null);
    if (selectedTaskId && ids.has(selectedTaskId)) setBoardDrawerOpen(false);
    taskDeletionBusyRef.current = false;
    try {
      await fileStore.flush();
      return true;
    } catch (reason) {
      setError(message(reason));
      return false;
    }
  };

  const taskWithChatMode = (task: RepositoryTask, mode: AiChatMode): RepositoryTask =>
    task.chatMode === mode
      ? task
      : {
          ...task,
          chatMode: mode,
        };

  const selectTaskChatMode = (taskId: string, mode: AiChatMode) =>
    updateTask(taskId, (task) => ({
      ...taskWithChatMode(task, mode),
      ...(mode === "plan"
        ? { chatGoal: { ...normalizeChatGoal(task.chatGoal), enabled: false } }
        : {}),
    }));

  const changeChatGoal = (value: GoalSettings) => {
    if (taskMode && selectedTask)
      updateTask(selectedTask.id, (task) => ({
        ...taskWithChatMode(task, value.enabled ? "default" : task.chatMode),
        chatGoal: value,
        ...(value.enabled && task.verifyCompletion ? { verifyCompletion: false } : {}),
      }));
    else if (reviewRef.current) {
      if (value.enabled && aiChatMode === "plan") selectAiChatMode("default");
      void persistReview({
        ...reviewRef.current,
        chatGoal: value,
        ...(value.enabled && workspaceJevEnabled(reviewRef.current)
          ? { verifyCompletion: false }
          : {}),
      });
    }
  };

  const changeVerifyCompletion = (enabled: boolean) => {
    if (taskMode && selectedTask)
      updateTask(selectedTask.id, (task) => ({
        ...task,
        verifyCompletion: enabled,
        ...(enabled && task.chatGoal?.enabled
          ? { chatGoal: { ...task.chatGoal, enabled: false } }
          : {}),
      }));
    else if (!taskMode && reviewRef.current) {
      const current = reviewRef.current;
      void persistReview({
        ...current,
        verifyCompletion: enabled,
        ...(enabled && current.chatGoal?.enabled
          ? { chatGoal: { ...current.chatGoal, enabled: false } }
          : {}),
      });
    }
  };

  const setTaskStatus = (id: string, status: TaskBoardStatus) =>
    updateTask(id, (task) => ({
      ...task,
      ...taskStatusFields(resolveTaskStatus(taskStatuses, status)),
      planReady: false,
    }));

  const newRepositoryTask = (
    parentId: string | null,
    boardStatus: TaskBoardStatus,
    draft: Pick<RepositoryTask, "title" | "description">,
  ): RepositoryTask => {
    const title = draft.title.trim();
    const chatMode = "default";
    const now = Date.now();
    const task: RepositoryTask = {
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
      title,
      description: draft?.description ?? "",
      customFields: {},
      startDate: null,
      deadline: null,
      parentId,
      color: "clear",
      ...taskStatusFields(resolveTaskStatus(taskStatuses, boardStatus)),
      attachments: [],
      assets: [],
      comments: [],
      chatMessages: [],
      agentThreadId: null,
      chatAgent: defaultAgent,
      planReady: false,
      unreadAgentResult: false,
      chatMode,
      chatModel: chatDefaults[chatMode].model,
      chatEffort: chatDefaults[chatMode].effort,
      ...agentChatConfig(defaultAgent),
      ...taskLocationFields(
        taskLocationDefault,
        repositoryRoot ? loadDefaultBranchStart(repositoryRoot) : null,
      ),
      worktree: null,
      started: false,
    };
    return loadCompletionDefault() ? { ...task, verifyCompletion: true } : task;
  };

  const createTask = (
    parentId: string | null,
    boardStatus: TaskBoardStatus,
    draft?: Pick<RepositoryTask, "title" | "description">,
  ) => {
    const key = parentId ?? `status:${boardStatus}`;
    const title = (draft?.title ?? newTaskDrafts[key] ?? "").trim();
    if (!title) return;
    const task = newRepositoryTask(parentId, boardStatus, {
      title,
      description: draft?.description ?? "",
    });
    setTasks((current) =>
      parentId ? moveTask([...current, task], task.id, parentId, "inside") : [...current, task],
    );
    setSelectedTaskId(task.id);
    {
      setBoardFolderError("");
      if (openNewTaskInDrawer || inlineTaskMode) setBoardTab("detail");
      setBoardDrawerOpen(openNewTaskInDrawer);
    }
    if (!draft) setNewTaskDrafts((current) => ({ ...current, [key]: "" }));
    setBoardAddingSubtaskId(null);
  };

  const selectTask = (task: RepositoryTask, markRead = true) => {
    if (selectedTaskId !== task.id) {
      measureUiFrame("taskSwitch");
      if (inlineTaskMode || boardDrawerOpen || zenMode) measureUiFrame("chatOpen");
    }
    setSelectedTaskId(task.id);
    if (inlineTaskMode && repository)
      setBoardTab(
        storedBoardTab(repository.rootPath, task, sandboxSupported === true, browserSupported),
      );
    if (markRead && task.unreadAgentResult)
      updateTask(task.id, (current) => ({ ...current, unreadAgentResult: false }));
  };
  const openBoardTask = (
    task: RepositoryTask,
    tab: BoardTab = repository
      ? storedBoardTab(repository.rootPath, task, sandboxSupported === true, browserSupported)
      : "detail",
  ) => {
    if (!inlineTaskMode && !boardDrawerOpen && !zenMode) measureUiFrame("chatOpen");
    selectTask(task);
    setBoardTab(tab);
    setBoardFolderError("");
    setBoardDrawerOpen(true);
  };

  const openSearchDocument = async (
    doc: SearchDocument,
    query: string,
    signal: AbortSignal,
  ): Promise<boolean> => {
    const root = repositoryRef.current?.rootPath;
    if (!root || signal.aborted) return false;
    window.dispatchEvent(new Event("flush-task-fields"));
    if (memoryFlushRef.current && !(await memoryFlushRef.current())) return false;
    if (signal.aborted || repositoryRef.current?.rootPath !== root) return false;
    const target = doc.target;
    if (target.type === "task") {
      const current = tasksRef.current.find((task) => task.id === target.taskId);
      const fresh = current && taskSearchDocuments([current]).find((entry) => entry.id === doc.id);
      if (
        !current ||
        !fresh ||
        fresh.title !== doc.title ||
        fresh.body !== doc.body ||
        fresh.searchContext !== doc.searchContext
      )
        throw new Error("This result has changed or was deleted. Search again.");
      setSettingsOpen(false);
      setZenMode(false);
      setTerminalOpen(false);
      setWorkspaceMode("tasks");
      const parents = new Map(tasksRef.current.map((task) => [task.id, task.parentId]));
      setCollapsedTaskIds((collapsed) => {
        const next = new Set(collapsed);
        let parent = current.parentId;
        const seen = new Set<string>();
        while (parent && !seen.has(parent)) {
          seen.add(parent);
          next.delete(parent);
          parent = parents.get(parent) ?? null;
        }
        return next;
      });
      openBoardTask(current, "detail");
    } else if (target.type === "memory") {
      if (
        !memoryOpenRef.current ||
        !(await memoryOpenRef.current(target.path, query, signal, doc.body))
      )
        return false;
      if (signal.aborted || repositoryRef.current?.rootPath !== root) return false;
      setSettingsOpen(false);
      setZenMode(false);
      setBoardDrawerOpen(false);
      setWorkspaceMode("memory");
    } else {
      const current = reviewRef.current;
      if (current && target.context === workspaceSearchContext(current)) {
        const fresh = workspaceSearchDocuments(current).find(
          (entry) =>
            entry.target.type === "workspace" && entry.target.messageId === target.messageId,
        );
        if (!fresh || fresh.body !== doc.body)
          throw new Error("This message has changed or was deleted. Search again.");
        setSettingsOpen(false);
        setZenMode(false);
        setTerminalOpen(false);
        setBoardDrawerOpen(false);
        setWorkspaceMode("workspace");
      } else {
        if (!target.archiveId)
          throw new Error("This workspace chat is no longer available. Search again.");
        const session = await invoke<ReviewSession>("read_spotlight_chat", {
          repositoryRoot: root,
          archiveId: target.archiveId,
        });
        if (signal.aborted || repositoryRef.current?.rootPath !== root) return false;
        const fresh = workspaceSearchDocuments(session).find(
          (entry) =>
            entry.target.type === "workspace" && entry.target.messageId === target.messageId,
        );
        if (!fresh || fresh.body !== doc.body)
          throw new Error("This message has changed or was deleted. Search again.");
        setSearchArchive({ session, messageId: target.messageId, query });
      }
    }
    setSearchSource({ document: doc, query, request: Date.now() });
    return true;
  };

  useLayoutEffect(() => {
    openNotificationRef.current = openNotificationTarget;
  });
  function openNotificationTarget(target: NotificationTarget) {
    const window = getCurrentWindow();
    void window
      .show()
      .then(() => window.unminimize())
      .then(() => window.setFocus())
      .catch((reason) => setNotificationError(message(reason)));
    if (repositoryRef.current?.rootPath !== target.repositoryRoot) {
      setNotificationError(
        "The repository for this notification is no longer open in this window.",
      );
      return;
    }
    if (target.taskId !== null && !tasksRef.current.some((task) => task.id === target.taskId)) {
      setNotificationError("The task for this notification is no longer available.");
      return;
    }
    discardFileEdit(() => {
      if (repositoryRef.current?.rootPath !== target.repositoryRoot) {
        setNotificationError(
          "The repository for this notification is no longer open in this window.",
        );
        return;
      }
      const task =
        target.taskId === null
          ? null
          : tasksRef.current.find((current) => current.id === target.taskId);
      if (target.taskId !== null && !task) {
        setNotificationError("The task for this notification is no longer available.");
        return;
      }
      setNotificationError("");
      setSettingsOpen(false);
      setZenMode(false);
      setTerminalOpen(false);
      if (target.taskId === null) {
        setWorkspaceMode("workspace");
        setBoardDrawerOpen(false);
        return;
      }
      setWorkspaceMode("tasks");
      if (task) openBoardTask(task);
    });
  }

  const clearTaskChat = (task: RepositoryTask) => {
    void removeTaskImages(task);
    if (repository) {
      const key = taskQueueKey(repository.rootPath, task.id);
      for (const item of chatQueuesRef.current[key] ?? []) removeQueued(key, item.id, true);
    }
    updateTask(task.id, (current) => ({
      ...current,
      attachments: [],
      chatMessages: [],
      planReady: false,
      agentThreadId: null,
    }));
  };

  const confirmClearTaskComments = (task: RepositoryTask) => {
    const root = repository?.rootPath;
    if (!root || !task.comments.length) return;
    const commentIds = new Set(task.comments.map((comment) => comment.id));
    setConfirmation({
      title: "Clear task comments?",
      description: `This permanently removes ${commentIds.size} ${commentIds.size === 1 ? "comment" : "comments"} from this task. The conversation is kept.`,
      actionLabel: "Clear comments",
      action: () => {
        if (repositoryRef.current?.rootPath !== root) return;
        updateTask(task.id, (current) => ({
          ...current,
          comments: current.comments.filter((comment) => !commentIds.has(comment.id)),
        }));
      },
    });
  };

  const confirmClearTaskSandbox = (task: RepositoryTask) => {
    const root = repository?.rootPath;
    const html = task.sandboxHtml;
    if (!root || !html) return;
    setConfirmation({
      title: "Clear task sandbox?",
      description:
        "This permanently removes the sandbox from this task. The conversation, comments, and drawing are kept.",
      actionLabel: "Clear sandbox",
      action: () => {
        void (async () => {
          const expectedRevision = await sandboxRevision(html);
          await fileStore.flush();
          if (repositoryRef.current?.rootPath !== root) return;
          const saved = await invoke<{ value: string; revision: number }>("clear_task_sandbox", {
            repositoryRoot: root,
            taskId: task.id,
            expectedRevision,
          });
          fileStore.acceptRepositoryTasks(taskStorageKey(root), saved);
        })().catch((reason) => setError(`Could not clear the sandbox: ${message(reason)}`));
      },
    });
  };

  const sendTaskMessage = async (
    task: RepositoryTask,
    mode = task.chatMode,
    promptOverride?: string,
    queuedItem?: QueuedChatMessage,
    schedule?: PromptSchedule,
    playbook?: UsageItem,
  ): Promise<boolean> => {
    if (taskDeletionBusyRef.current || !tasksRef.current.some((current) => current.id === task.id))
      return false;
    if (taskGitAction) {
      setError("Wait for the task Git operation to finish before starting an agent.");
      return false;
    }
    const prompt = (promptOverride ?? taskDrafts[task.id] ?? "").trim();
    const selectedAssets = taskAssetAttachments(task, taskAssetSelections[task.id] ?? []);
    const attachments = queuedItem?.context.attachments ?? [...task.attachments, ...selectedAssets];
    if (
      !comparison ||
      !review ||
      (!prompt && !attachments.length) ||
      taskRunsRef.current[task.id] ||
      taskStartingRef.current.has(task.id)
    )
      return false;
    const configError = chatConfigurationError(
      queuedItem?.model ?? task.chatModel,
      queuedItem?.effort ?? task.chatEffort,
      chatModels,
      modelsLoaded,
    );
    if (configError) {
      if (schedule) throw new Error(configError);
      setError(configError);
      return false;
    }
    if (attachments.length > 12) {
      setError("Attach up to 12 items per message.");
      return false;
    }
    if (task.location === "worktree" && !task.worktree && !taskStartSelected(task.worktreeStart)) {
      selectTask(task);
      setError("Choose the Worktree start point before starting this task.");
      return false;
    }
    const root = repositoryRef.current?.rootPath;
    if (!root) return false;
    const prefix = loadBranchPrefix(root);
    const newBranchName = taskNewBranchName(task, prefix, !!schedule);
    if (
      task.location === "worktree" &&
      !task.worktree &&
      task.worktreeStart?.kind !== "existing" &&
      (!newBranchName.trim() || newBranchName === prefix || newBranchName.endsWith("/"))
    ) {
      selectTask(task);
      setError("Enter a complete Branch name before starting this task.");
      return false;
    }
    taskStartingRef.current.add(task.id);
    if (queuedItem?.pipeline) {
      startingPipelineRef.current.set(task.id, queuedItem.pipeline.runId);
      // Persist the start attempt before IPC; a reload must not confirm an unknown cancellation.
      if (!queuedItem.pipeline.handoffFrom)
        updatePipelineMessage(
          taskQueueKey(root, task.id),
          queuedItem.pipeline.runId,
          queuedItem.id,
          "running",
        );
    }
    setTaskStartingIds((current) => new Set(current).add(task.id));
    const configuredTask = taskWithChatMode(task, mode);
    const pipelineRequest = queuedItem?.pipeline ? pipelineTurn(task, queuedItem) : null;
    const userMessage: ChatMessage = {
      id: queuedItem?.id ?? crypto.randomUUID(),
      role: "user",
      runStatus: "running",
      body: prompt,
      createdAt: new Date().toISOString(),
      selection: queuedItem ? queuedItem.selection : selection,
      snapshotId: comparison.snapshotId,
      suggestions: [],
      contexts: [],
      attachments,
    };
    setError("");
    const earlyEvents: AgentTurnEvent[] = [];
    let runReady = false;
    let acceptedRequestId: string | null = null;
    let createdWorktree = false;
    let startRequested = false;
    const runRepositoryRoot = repositoryRef.current?.rootPath;
    const onTaskEvent = (event: AgentTurnEvent) => {
      if (!runReady) earlyEvents.push(event);
      else if (
        repositoryRef.current?.rootPath === runRepositoryRoot &&
        taskRunsRef.current[task.id]?.accepted.requestId === acceptedRequestId
      )
        handleTurnEvent(event, task.id);
    };
    try {
      if (!schedule) await fileStore.flush();
      if (
        repositoryRef.current?.rootPath !== runRepositoryRoot ||
        !tasksRef.current.some((current) => current.id === task.id)
      )
        throw new Error("Task or repository changed before the prompt could start.");
      let worktree = task.worktree;
      if (task.location === "worktree" && !worktree) {
        const prepared = await invoke<
          NonNullable<RepositoryTask["worktree"]> & { created: boolean }
        >("prepare_task_worktree", {
          taskId: task.id,
          startPoint: task.worktreeStart,
          newBranchName: task.worktreeStart?.kind === "existing" ? null : newBranchName,
          autoSync: autoFetchPullOnBranchSwitch,
        });
        createdWorktree = prepared.created;
        worktree = {
          branch: prepared.branch,
          baseOid: prepared.baseOid,
          baseBranch: prepared.baseBranch,
        };
        if (
          prepared.created &&
          autoFetchPullOnBranchSwitch &&
          task.worktreeStart?.kind !== "workspace"
        ) {
          void invoke<BranchRefs>("list_branch_refs")
            .then(setBranchRefs)
            .catch((reason) => setError(message(reason)));
        }
      }
      if (
        repositoryRef.current?.rootPath !== runRepositoryRoot ||
        !tasksRef.current.some(
          (current) => current.id === task.id && (!schedule || !current.completed),
        )
      ) {
        throw new Error("Task or repository changed before the prompt could start.");
      }
      const pipelineQueued = () =>
        !queuedItem?.pipeline ||
        !!chatQueuesRef.current[taskQueueKey(root, task.id)]?.some(
          (item) => item.id === queuedItem.id,
        );
      if (!pipelineQueued()) throw new Error("Pipeline stopped before the agent started.");
      const accepted = await startChatTurn(
        {
          threadId: pipelineRequest ? pipelineRequest.threadId : task.agentThreadId,
          goalSettings:
            !schedule && !queuedItem?.pipeline ? normalizeChatGoal(task.chatGoal) : defaultChatGoal,
          chatAgent: pipelineRequest ? pipelineRequest.agent : task.chatAgent,
          model: queuedItem?.model ?? configuredTask.chatModel,
          effort: queuedItem?.effort ?? configuredTask.chatEffort,
          mode,
          prompt: pipelineRequest?.prompt ?? prompt,
          context: { mode: "auto", attachments },
          allowLongPrompt: true,
          taskId: task.id,
          taskLocation: task.location,
          taskTitle: task.title,
          taskDescription: task.description,
          playbook: queuedItem?.playbook ?? playbook,
          prepareStart: queuedItem?.pipeline?.handoffFrom
            ? async () => {
                updatePipelineMessage(
                  taskQueueKey(root, task.id),
                  queuedItem.pipeline!.runId,
                  queuedItem.id,
                  "running",
                );
                await fileStore.flush();
              }
            : undefined,
          beforeStart: queuedItem?.pipeline?.handoffFrom
            ? () => {
                startRequested = repositoryRef.current?.rootPath === root && pipelineQueued();
                return startRequested;
              }
            : undefined,
        },
        onTaskEvent,
      );
      createdWorktree = false;
      if (repositoryRef.current?.rootPath !== runRepositoryRoot) {
        await invoke("ai_chat_cancel", { requestId: accepted.requestId });
        throw new Error("Repository changed before the agent started.");
      }
      const stoppedBeforeAccepted =
        !!queuedItem?.pipeline &&
        !chatQueuesRef.current[taskQueueKey(root, task.id)]?.some(
          (item) => item.id === queuedItem.id,
        );
      acceptedRequestId = accepted.requestId;
      updateTaskAtRoot(root, task.id, (current) => ({
        ...taskWithChatMode(current, mode),
        location: task.location,
        worktreeStart: task.worktreeStart,
        ...(worktree && task.worktreeStart?.kind !== "existing"
          ? { newBranchName: worktree.branch }
          : {}),
        agentThreadId: accepted.threadId,
        ...(pipelineRequest && queuedItem
          ? { chatAgent: pipelineRequest.agent, ...pipelineChatConfig(task, current, queuedItem) }
          : {}),
        started: true,
        worktree,
        unreadAgentResult: false,
        attachments: queuedItem ? current.attachments : [],
        chatMessages: taskHistoryWithPrompt(current.chatMessages, userMessage, queuedItem),
        planReady: false,
      }));
      if (!queuedItem) {
        setTaskDrafts((current) => ({ ...current, [task.id]: "" }));
        setTaskAssetSelections((current) => ({ ...current, [task.id]: [] }));
      }
      setTaskChangesRevision((value) => value + 1);
      const pipelineRun =
        queuedItem?.pipeline &&
        loadPipelineRuns(taskQueueKey(root, task.id)).find(
          (candidate) => candidate.runId === queuedItem.pipeline?.runId,
        );
      const verify =
        task.verifyCompletion === true &&
        !task.completed &&
        mode === "default" &&
        (!queuedItem?.pipeline || pipelineRun?.messages.at(-1)?.messageId === userMessage.id);
      const completion: TaskRun["completion"] = verify
        ? {
            objective: prompt || "Complete the request for the attached task assets.",
            description: task.description,
            rounds: 0,
            stopped: stoppedBeforeAccepted,
            resume: (threadId, beforeStart, onEvent) =>
              startChatTurn(
                {
                  threadId,
                  requireExistingThread: true,
                  chatAgent: pipelineRequest ? pipelineRequest.agent : task.chatAgent,
                  model: queuedItem?.model ?? configuredTask.chatModel,
                  effort: queuedItem?.effort ?? configuredTask.chatEffort,
                  mode,
                  prompt: jevContinuationPrompt,
                  context: { mode: "auto", attachments: [] },
                  taskId: task.id,
                  taskLocation: task.location,
                  taskTitle: task.title,
                  taskDescription: task.description,
                  beforeStart,
                },
                onEvent,
              ),
          }
        : undefined;
      const run: TaskRun = {
        completion,
        pipeline: queuedItem?.pipeline,
        messageId: userMessage.id,
        coordinationPath: queuedItem?.coordinationPath ?? [task.id],
        schedule,
        accepted,
        mode,
        status: mode === "plan" ? "Planning…" : "Implementing…",
        timeline: [],
        plan: null,
        input: null,
        approval: null,
      };
      taskRunsRef.current = { ...taskRunsRef.current, [task.id]: run };
      assistantSteerBoundariesRef.current.set(accepted, new AssistantSteerBoundary());
      setTaskRuns(taskRunsRef.current);
      if (queuedItem?.pipeline)
        updatePipelineMessage(
          taskQueueKey(root, task.id),
          queuedItem.pipeline.runId,
          queuedItem.id,
          "running",
        );
      runReady = true;
      earlyEvents.forEach(onTaskEvent);
      // Retain the accepted run until its terminal event, even if cancellation fails.
      if (
        stoppedBeforeAccepted &&
        taskRunsRef.current[task.id]?.accepted.requestId === accepted.requestId
      ) {
        try {
          await stopTaskRun(task.id);
        } catch (reason) {
          if (taskRunsRef.current[task.id]?.accepted.requestId === accepted.requestId)
            updatePipelineMessage(
              taskQueueKey(root, task.id),
              queuedItem!.pipeline!.runId,
              queuedItem!.id,
              "running",
              `Cancellation failed: ${message(reason)}`,
            );
          setError(`Cancellation failed: ${message(reason)}`);
        }
      }
      return true;
    } catch (reason) {
      let errorMessage = message(reason);
      if (createdWorktree && repositoryRef.current?.rootPath === runRepositoryRoot) {
        try {
          await invoke("cleanup_unstarted_task_worktree", { taskId: task.id });
        } catch (cleanupError) {
          errorMessage += ` The prepared worktree was kept: ${message(cleanupError)}`;
        }
      }
      setError(errorMessage);
      if (queuedItem?.pipeline) {
        const uncertain =
          !!queuedItem.pipeline.handoffFrom &&
          startRequested &&
          !(reason instanceof ChatNotStartedError);
        updatePipelineMessage(
          taskQueueKey(root, task.id),
          queuedItem.pipeline.runId,
          queuedItem.id,
          uncertain ? "running" : "failed",
          uncertain ? `The handoff start was not confirmed: ${errorMessage}` : errorMessage,
        );
      }
      if (schedule)
        await finishSchedule(schedule, "failed", errorMessage).catch((reason) =>
          setError(message(reason)),
        );
      return false;
    } finally {
      startingPipelineRef.current.delete(task.id);
      taskStartingRef.current.delete(task.id);
      setTaskStartingIds((current) => {
        const next = new Set(current);
        next.delete(task.id);
        return next;
      });
    }
  };

  const sendComposerMessage = async (
    draft: string,
    playbook?: UsageItem,
    source: "manual" | "voice-auto" = "manual",
  ): Promise<boolean> => {
    const task = taskMode ? tasksRef.current.find((item) => item.id === selectedTaskId) : null;
    const key = activeQueueKey;
    if (!comparison || !review || !key || (taskMode && !task)) return false;
    const attachments = task
      ? [...task.attachments, ...taskAssetAttachments(task, taskAssetSelections[task.id] ?? [])]
      : chatRequestContext.attachments;
    if (
      source === "voice-auto" &&
      (pausedQueueKeysRef.current.has(key) ||
        aiChatImageImportingRef.current ||
        (task ? attachments.length > 0 : attachments.some(isChatUpload)))
    )
      return false;
    const prompt = draft.trim();
    if (
      !prompt &&
      !attachments.some((attachment) => isChatUpload(attachment) || attachment.kind === "taskAsset")
    )
      return false;
    if (!task && prompt.length > 20_000) {
      setError("Messages can be up to 20,000 characters.");
      return false;
    }
    if (task && attachments.length > 12) {
      setError("Attach up to 12 items per message.");
      return false;
    }
    if (task?.location === "worktree" && !task.worktree && !taskStartSelected(task.worktreeStart)) {
      setError("Choose the Worktree start point before starting this task.");
      return false;
    }
    const running = task
      ? !!taskRunsRef.current[task.id] || taskStartingRef.current.has(task.id)
      : aiChatRunningRef.current;
    if (!running && !chatQueuesRef.current[key]?.length)
      return task
        ? sendTaskMessage(task, task.chatMode, draft, undefined, undefined, playbook)
        : sendAiChat(
            draft,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            playbook,
          );
    const item: QueuedChatMessage = {
      id: crypto.randomUUID(),
      body: prompt,
      context: { mode: "auto", attachments },
      selection,
      mode: task?.chatMode ?? aiChatMode,
      model: task?.chatModel ?? aiChatModel,
      effort: task?.chatEffort ?? aiChatEffort,
      playbook,
    };
    const imagePaths = attachments.flatMap((attachment) =>
      isChatUpload(attachment) ? [attachment.path] : [],
    );
    if (!task && imagePaths.length) {
      try {
        await invoke("retain_task_images", { paths: imagePaths });
      } catch (reason) {
        setError(message(reason));
        return false;
      }
    }
    changeQueue(key, (items) => [...items, item]);
    if (
      source === "manual" &&
      running &&
      !chatQueuesRef.current[key]?.some((entry) => entry.pipeline)
    )
      setQueuePaused(key, false);
    if (task) {
      updateTask(task.id, (current) => ({ ...current, attachments: [] }));
      setTaskAssetSelections((current) => ({ ...current, [task.id]: [] }));
    } else setAiChatUploads([]);
    return true;
  };

  async function receiveTelegram(
    root: string,
    connectionId: string,
    update: TelegramUpdate,
  ): Promise<void> {
    const current = reviewRef.current;
    const currentStatus = telegramRef.current.status;
    if (
      repositoryRef.current?.rootPath !== root ||
      !current ||
      current.repoPath !== root ||
      !comparisonMatchesReview(comparisonRef.current, current) ||
      !currentStatus?.enabled ||
      currentStatus.connectionId !== connectionId ||
      !currentStatus.journalId
    )
      throw new Error("Open the repository's Workspace chat to receive Telegram messages.");
    if (
      !Number.isSafeInteger(update.updateId) ||
      update.updateId < 0 ||
      !update.message ||
      typeof update.message !== "object"
    )
      throw new Error("Telegram returned an invalid message.");
    const journalId = currentStatus.journalId;
    const key = telegramJournalKey(root, journalId);
    let entry = readTelegramJournal(key).entries.find(
      (value) => value.updateId === update.updateId,
    );
    if (entry && entry.item.telegram?.connectionId !== connectionId) {
      setQueuePaused(entry.workspaceKey, true);
      setError(
        "A Telegram message belongs to a previous connection. Check the Workspace chat before retrying.",
      );
      return;
    }
    if (entry && entry.phase !== "prepared" && entry.phase !== "queued") {
      if (entry.phase !== "done") {
        setQueuePaused(entry.workspaceKey, true);
        if (!entry.warningShown) {
          await updateTelegramJournal(key, (journal) =>
            markTelegramWarningShown(journal, update.updateId),
          );
          setError(
            "A previous Telegram operation has an uncertain result. Check the Workspace chat before retrying.",
          );
        }
      }
      return;
    }
    if (!entry) {
      const incoming = update.message;
      let text = (
        typeof incoming.text === "string"
          ? incoming.text
          : typeof incoming.caption === "string"
            ? incoming.caption
            : ""
      ).trim();
      const replied =
        incoming.reply_to_message && typeof incoming.reply_to_message === "object"
          ? (incoming.reply_to_message as Record<string, unknown>)
          : null;
      const replyId = replied && typeof replied.message_id === "number" ? replied.message_id : null;
      const replyToken = replyId === null ? undefined : telegramReplyTokensRef.current.get(replyId);
      if (
        replyToken ||
        (typeof replied?.text === "string" && replied.text.startsWith("[Lotse request] "))
      ) {
        const token = replyToken ?? "0";
        const attention = telegramAttentionRef.current.get(token);
        if (attention?.kind === "question") text = `/answer ${token} ${text}`;
        else if (attention?.kind === "approval" && /^(allow|deny)$/i.test(text))
          text = `/${text.toLowerCase()} ${token}`;
        else text = `/answer ${token}`;
      }
      if (
        text === "/start" &&
        !incoming.photo &&
        !incoming.document &&
        !incoming.video &&
        !incoming.video_note &&
        !incoming.animation &&
        !incoming.voice
      )
        return;
      if (/^\/(?:answer|allow|deny)(?:\s|$)/i.test(text)) {
        const workspaceKey = reviewQueueKey(current);
        const item: QueuedChatMessage = {
          id: `telegram-${connectionId}-${update.updateId}`,
          telegram: { connectionId, journalId, updateId: update.updateId, repositoryRoot: root },
          body: "",
          context: { mode: "auto", attachments: [] },
          selection: null,
          mode: aiChatMode,
          model: aiChatModel,
          effort: aiChatEffort,
        };
        await updateTelegramJournal(key, (value) =>
          addTelegramEntry(value, {
            updateId: update.updateId,
            workspaceKey,
            item,
            phase: "uncertain",
          }),
        );
        const command = text.match(/^\/(answer|allow|deny)\s+([a-f0-9-]+)(?:\s+([\s\S]*))?$/i);
        let result =
          "Invalid or expired request. Check Lotse for the current question or approval.";
        const attention = command ? telegramAttentionRef.current.get(command[2]) : undefined;
        if (
          command &&
          attention &&
          attention.root === root &&
          attention.connectionId === connectionId
        ) {
          const run = attention.taskId ? taskRunsRef.current[attention.taskId] : null;
          const action = command[1].toLowerCase();
          try {
            if (
              repositoryRef.current?.rootPath !== root ||
              !telegramRef.current.status?.enabled ||
              !telegramRef.current.status.remoteControlEnabled ||
              telegramRef.current.status.connectionId !== connectionId
            )
              throw new Error(
                "Telegram remote control is disabled or the connection changed. Check Lotse before trying again.",
              );
            if (attention.kind === "question" && action === "answer") {
              const input = attention.taskId ? run?.input : agentInputRef.current;
              if (
                !input ||
                input.requestId !== attention.requestId ||
                input.questions.some((question) => question.isSecret)
              )
                throw new Error("This question is no longer available in Telegram.");
              const lines = (command[3] ?? "").split(/\r?\n/).map((line) => line.trim());
              if (lines.length !== input.questions.length || lines.some((line) => !line))
                throw new Error("Send one answer per line, in question order.");
              const answers = Object.fromEntries(
                input.questions.map((question, index) => {
                  const line = lines[index];
                  const number = /^\d+$/.test(line) ? Number(line) : 0;
                  const selected = number > 0 ? question.options?.[number - 1] : undefined;
                  const answer = selected?.label ?? line;
                  if (
                    question.options?.length &&
                    !question.isOther &&
                    !question.options.some((option) => option.label === answer)
                  )
                    throw new Error(`Choose an offered option for question ${index + 1}.`);
                  return [question.id, [answer]];
                }),
              );
              await invoke("telegram_agent_user_input_respond", {
                connectionId,
                requestId: input.requestId,
                answers,
              });
              clearTelegramAttention(attention.taskId, attention.requestId);
              result = "Answer delivered. The agent can continue.";
            } else if (
              attention.kind === "approval" &&
              (action === "allow" || action === "deny") &&
              !command[3]
            ) {
              const accepted = await invoke<boolean>("telegram_agent_approve", {
                connectionId,
                requestId: attention.requestId,
                approved: action === "allow",
              });
              clearTelegramAttention(attention.taskId, attention.requestId);
              if (!accepted) throw new Error("This approval is no longer active.");
              result = action === "allow" ? "Approval delivered." : "Request denied.";
            }
          } catch (reason) {
            result = message(reason);
          }
        }
        await updateTelegramJournal(key, (value) =>
          changeTelegramPhase(value, update.updateId, "done"),
        );
        await sendTelegramText({ root, connectionId }, result);
        return;
      }
      if (incoming.voice !== undefined) {
        const voice =
          incoming.voice && typeof incoming.voice === "object"
            ? (incoming.voice as Record<string, unknown>)
            : null;
        if (
          !voice ||
          typeof voice.file_id !== "string" ||
          (typeof voice.file_size === "number" && voice.file_size > 20 * 1024 * 1024)
        ) {
          await invoke("telegram_send", {
            connectionId,
            text: "This voice message cannot be processed. Send a supported voice message under 20 MB.",
          });
          return;
        }
        const workspaceKey = reviewQueueKey(current);
        const item: QueuedChatMessage = {
          id: `telegram-${connectionId}-${update.updateId}`,
          telegram: { connectionId, journalId, updateId: update.updateId, repositoryRoot: root },
          body: text,
          context: { mode: "auto", attachments: [] },
          selection: null,
          mode: aiChatMode,
          model: aiChatModel,
          effort: aiChatEffort,
        };
        const saved = await updateTelegramJournal(key, (value) =>
          addTelegramEntry(value, {
            updateId: update.updateId,
            workspaceKey,
            item,
            phase: "transcribing",
          }),
        );
        entry = saved.entries.find((value) => value.updateId === update.updateId);
        if (!entry || entry.phase !== "transcribing")
          throw new Error("Could not save the Telegram voice message.");
        let transcript: string;
        try {
          transcript = await invoke<string>("telegram_transcribe_voice", {
            connectionId,
            fileId: voice.file_id,
          });
        } catch (reason) {
          if (
            repositoryRef.current?.rootPath !== root ||
            telegramRef.current.status?.connectionId !== connectionId ||
            !telegramRef.current.status?.enabled
          )
            throw reason;
          await updateTelegramJournal(key, (value) =>
            changeTelegramPhase(value, update.updateId, "done"),
          );
          const detail = String(reason);
          const hint = /exceeds 20 MB/.test(detail)
            ? "Send a voice message under 20 MB."
            : /Unsupported Telegram voice format/.test(detail)
              ? "The audio format is not supported."
              : /OpenRouter.*API key|Configure OpenRouter/.test(detail)
                ? "Configure the shared OpenRouter API key in Settings → Providers and Credentials."
                : "Check the audio model, format, key and OpenRouter credits. A charge may have occurred.";
          await invoke("telegram_send", {
            connectionId,
            text: `Voice transcription failed. ${hint} Send the voice message again after correcting the problem.`,
          });
          return;
        }
        const body = text ? `Voice transcript:\n${transcript}\n\nCaption:\n${text}` : transcript;
        const journal = await updateTelegramJournal(key, (value) => ({
          ...value,
          entries: value.entries.map((existing) =>
            existing.updateId === update.updateId && existing.phase === "transcribing"
              ? { ...existing, item: { ...existing.item, body }, phase: "prepared" as const }
              : existing,
          ),
        }));
        entry = journal.entries.find((value) => value.updateId === update.updateId);
        if (!entry || entry.phase !== "prepared")
          throw new Error("Could not save the Telegram transcription.");
      }
      if (!entry) {
        const photos = Array.isArray(incoming.photo) ? incoming.photo : [];
        const photo = photos.length ? photos[photos.length - 1] : null;
        const document =
          incoming.document && typeof incoming.document === "object"
            ? (incoming.document as Record<string, unknown>)
            : null;
        const videoMedia = incoming.video ?? incoming.video_note ?? incoming.animation;
        const video =
          videoMedia && typeof videoMedia === "object"
            ? (videoMedia as Record<string, unknown>)
            : document &&
                typeof document.mime_type === "string" &&
                document.mime_type.startsWith("video/")
              ? document
              : null;
        const image = video
          ? null
          : photo && typeof photo === "object"
            ? (photo as Record<string, unknown>)
            : document &&
                typeof document.mime_type === "string" &&
                document.mime_type.startsWith("image/")
              ? document
              : null;
        const unsupported =
          ["audio", "sticker", "contact", "location", "venue", "poll"].some(
            (name) => incoming[name] !== undefined,
          ) ||
          (!!document && !image && !video);
        if (unsupported || (!text && !image && !video)) {
          await invoke("telegram_send", {
            connectionId,
            text: "This message type is not supported. Send text, an image, a video, or a voice message.",
          });
          return;
        }
        const attachments: ChatAttachment[] = [];
        if (image) {
          if (typeof image.file_size === "number" && image.file_size > 20 * 1024 * 1024) {
            await invoke("telegram_send", {
              connectionId,
              text: "This image cannot be processed. Send a supported, non-animated image under 20 MB.",
            });
            return;
          }
          if (typeof image.file_id !== "string") throw new Error("Telegram sent an invalid image.");
          let attachment: ChatAttachment;
          try {
            attachment = await invoke<ChatAttachment>("telegram_download_image", {
              connectionId,
              fileId: image.file_id,
            });
          } catch (reason) {
            if (
              /Telegram image exceeds 20 MB|Telegram did not return a supported image|Animated GIFs are not supported|Invalid Telegram image ID/.test(
                String(reason),
              )
            ) {
              await invoke("telegram_send", {
                connectionId,
                text: "This image cannot be processed. Send a supported, non-animated image under 20 MB.",
              });
              return;
            }
            throw reason;
          }
          if (!isChatUpload(attachment)) throw new Error("Telegram sent an invalid image.");
          await invoke("retain_task_images", { paths: [attachment.path] });
          attachments.push(attachment);
        }
        if (video) {
          if (typeof video.file_size === "number" && video.file_size > 20 * 1024 * 1024) {
            await invoke("telegram_send", {
              connectionId,
              text: "This video cannot be processed. Send a video under 20 MB.",
            });
            return;
          }
          if (typeof video.file_id !== "string") throw new Error("Telegram sent an invalid video.");
          let attachment: ChatAttachment;
          try {
            attachment = await invoke<ChatAttachment>("telegram_download_video", {
              connectionId,
              fileId: video.file_id,
            });
          } catch (reason) {
            if (/Telegram video exceeds 20 MB|Invalid Telegram video ID/.test(String(reason))) {
              await invoke("telegram_send", {
                connectionId,
                text: "This video cannot be processed. Send a video under 20 MB.",
              });
              return;
            }
            throw reason;
          }
          if (attachment.kind !== "localFile" || !isChatUpload(attachment))
            throw new Error("Telegram sent an invalid video.");
          await invoke("retain_task_images", { paths: [attachment.path] });
          attachments.push(attachment);
        }
        if (
          repositoryRef.current?.rootPath !== root ||
          telegramRef.current.status?.connectionId !== connectionId ||
          !telegramRef.current.status?.enabled
        )
          throw new Error("Telegram connection changed before the message was queued.");
        const latest = reviewRef.current;
        if (
          !latest ||
          latest.repoPath !== root ||
          !comparisonMatchesReview(comparisonRef.current, latest)
        )
          throw new Error("Open the repository's Workspace chat to receive Telegram messages.");
        const workspaceKey = reviewQueueKey(latest);
        const item: QueuedChatMessage = {
          id: `telegram-${connectionId}-${update.updateId}`,
          telegram: { connectionId, journalId, updateId: update.updateId, repositoryRoot: root },
          body: text,
          context: { mode: "auto", attachments },
          selection: null,
          mode: aiChatMode,
          model: aiChatModel,
          effort: aiChatEffort,
        };
        const journal = await updateTelegramJournal(key, (value) =>
          addTelegramEntry(value, {
            updateId: update.updateId,
            workspaceKey,
            item,
            phase: "prepared",
          }),
        );
        entry = journal.entries.find((value) => value.updateId === update.updateId);
        if (!entry) throw new Error("Could not save the Telegram message.");
      }
    }
    if (
      repositoryRef.current?.rootPath !== root ||
      telegramRef.current.status?.connectionId !== connectionId ||
      !telegramRef.current.status?.enabled
    )
      throw new Error("Telegram connection changed before the message was queued.");
    const existing = entry;
    const wasPaused = pausedQueueKeysRef.current.has(existing.workspaceKey);
    setQueuePaused(existing.workspaceKey, true);
    try {
      if (
        !chatQueuesRef.current[existing.workspaceKey]?.some((item) => item.id === existing.item.id)
      ) {
        if (existing.phase === "queued")
          throw new Error(
            "A queued Telegram message is missing. Check the Workspace chat before retrying.",
          );
        changeQueue(existing.workspaceKey, (items) => [...items, existing.item]);
        await fileStore.flush();
      }
      await updateTelegramJournal(key, (value) =>
        changeTelegramPhase(value, update.updateId, "queued"),
      );
      if (!wasPaused) {
        setQueuePaused(existing.workspaceKey, false);
        queueDispatchRef.current(existing.workspaceKey);
      }
    } catch (reason) {
      setQueuePaused(existing.workspaceKey, true);
      throw reason;
    }
  }

  async function recoverTelegram(root: string, connectionId: string): Promise<void> {
    const current = reviewRef.current;
    if (
      repositoryRef.current?.rootPath !== root ||
      !current ||
      current.repoPath !== root ||
      !comparisonMatchesReview(comparisonRef.current, current) ||
      !telegramRef.current.status?.enabled ||
      telegramRef.current.status.connectionId !== connectionId ||
      !telegramRef.current.status.journalId
    )
      throw new Error("Waiting for the repository's Workspace chat.");
    const journal = readTelegramJournal(
      telegramJournalKey(root, telegramRef.current.status.journalId),
    );
    for (const entry of journal.entries) {
      if (entry.phase !== "transcribing" || entry.item.telegram?.connectionId !== connectionId)
        continue;
      await updateTelegramJournal(
        telegramJournalKey(root, telegramRef.current.status.journalId),
        (value) => changeTelegramPhase(value, entry.updateId, "done"),
      );
      await invoke("telegram_send", {
        connectionId,
        text: "Voice transcription was interrupted and may have incurred charges. The message was not sent to the agent; please send it again.",
      });
    }
    for (const entry of journal.entries) {
      if (
        !(entry.phase === "transcribing" && entry.item.telegram?.connectionId === connectionId) &&
        entry.phase !== "prepared" &&
        entry.phase !== "queued" &&
        entry.phase !== "done" &&
        ![...telegramRunsRef.current.values()].some(
          (run) =>
            run.root === root &&
            run.connectionId === connectionId &&
            run.updateId === entry.updateId,
        )
      ) {
        setQueuePaused(entry.workspaceKey, true);
        initiallyPausedQueueKeys.delete(entry.workspaceKey);
        if (!entry.warningShown) {
          await updateTelegramJournal(
            telegramJournalKey(root, telegramRef.current.status.journalId),
            (value) => markTelegramWarningShown(value, entry.updateId),
          );
          setError(
            "A previous Telegram operation has an uncertain result. Check the Workspace and Telegram chats before retrying.",
          );
        }
      }
    }
    for (const entry of journal.entries) {
      if (entry.phase === "prepared" || entry.phase === "queued")
        await receiveTelegram(root, connectionId, { updateId: entry.updateId, message: {} });
    }
    for (const key of initiallyPausedQueueKeys) {
      const queue = chatQueuesRef.current[key];
      if (
        !queue?.length ||
        !queue.every(
          (item) =>
            item.telegram?.repositoryRoot === root &&
            item.telegram.connectionId === connectionId &&
            journal.entries.some(
              (entry) =>
                entry.updateId === item.telegram?.updateId &&
                entry.workspaceKey === key &&
                (entry.phase === "prepared" || entry.phase === "queued"),
            ),
        )
      )
        continue;
      initiallyPausedQueueKeys.delete(key);
      setQueuePaused(key, false);
      queueDispatchRef.current(key);
    }
  }

  useLayoutEffect(() => {
    queueDispatchRef.current = dispatchQueuedChat;
  });
  function dispatchQueuedChat(key: string) {
    if (
      pausedQueueKeysRef.current.has(key) ||
      queueBusyRef.current.has(key) ||
      telegramSendingKeysRef.current.has(key)
    )
      return;
    if (!modelsLoaded) return;
    const item = chatQueuesRef.current[key]?.[0];
    if (!item || !repositoryRef.current) return;
    const pipelineRun =
      item.pipeline && loadPipelineRuns(key).find((run) => run.runId === item.pipeline!.runId);
    if (pipelineRun?.stopRequested) {
      // A failed queue write can leave stopped messages on disk. Never replay them.
      changeQueue(key, (items) =>
        items.filter((entry) => entry.pipeline?.runId !== item.pipeline!.runId),
      );
      queueMicrotask(() => queueDispatchRef.current(key));
      return;
    }
    const task = tasksRef.current.find(
      (entry) => taskQueueKey(repositoryRef.current!.rootPath, entry.id) === key,
    );
    if (
      task
        ? !!taskRunsRef.current[task.id] || taskStartingRef.current.has(task.id)
        : aiChatRunningRef.current ||
          workspaceChatFinishingRef.current ||
          telegramSendingKeysRef.current.size > 0 ||
          !reviewRef.current ||
          reviewQueueKey(reviewRef.current) !== key
    )
      return;
    const handoffError = handoffDispatchError(task, item, pipelineRun);
    if (handoffError) {
      setQueuePaused(key, true);
      setError(handoffError);
      return;
    }
    if (
      item.telegram &&
      (task ||
        repositoryRef.current.rootPath !== item.telegram.repositoryRoot ||
        !telegramRef.current.status?.enabled ||
        telegramRef.current.status.connectionId !== item.telegram.connectionId)
    )
      return;
    queueBusyRef.current.add(key);
    void (async () => {
      if (item.telegram) {
        const origin = item.telegram;
        const journalKey = telegramJournalKey(origin.repositoryRoot, origin.journalId);
        const journalEntry = readTelegramJournal(journalKey).entries.find(
          (entry) => entry.updateId === origin.updateId,
        );
        if (
          !journalEntry ||
          journalEntry.phase !== "queued" ||
          journalEntry.workspaceKey !== key ||
          journalEntry.item.id !== item.id
        )
          throw new Error(
            "A Telegram message has an uncertain status. Check the Workspace chat before retrying.",
          );
        await updateTelegramJournal(journalKey, (journal) =>
          changeTelegramPhase(journal, origin.updateId, "starting"),
        );
        const accepted = await sendAiChat(
          item.body,
          item.context,
          item.mode,
          { model: item.model, effort: item.effort },
          item,
          (run) => {
            telegramRunsRef.current.set(run.requestId, {
              root: origin.repositoryRoot,
              connectionId: origin.connectionId,
              journalId: origin.journalId,
              updateId: origin.updateId,
              result: "",
              notices: Promise.resolve(),
            });
            void updateTelegramJournal(journalKey, (journal) =>
              changeTelegramPhase(journal, origin.updateId, "running"),
            ).catch((reason) => setError(message(reason)));
          },
          () =>
            repositoryRef.current?.rootPath === origin.repositoryRoot &&
            telegramRef.current.status?.enabled === true &&
            telegramRef.current.status.connectionId === origin.connectionId &&
            !!reviewRef.current &&
            reviewQueueKey(reviewRef.current) === key,
        );
        if (!accepted) {
          await markTelegramUncertain(
            { root: origin.repositoryRoot, journalId: origin.journalId, updateId: origin.updateId },
            "The Telegram message may not have started. Check the Workspace chat before retrying.",
          );
          setQueuePaused(key, true);
          return;
        }
        removeQueued(key, item.id);
        await fileStore.flush();
        for (const attachment of item.context.attachments)
          if (isChatUpload(attachment))
            void invoke("release_chat_image_reference", { path: attachment.path }).catch((reason) =>
              setError(message(reason)),
            );
        return;
      }
      const accepted = task
        ? await sendTaskMessage(task, item.mode, item.body, item)
        : await sendAiChat(
            item.body,
            item.context,
            item.mode,
            { model: item.model, effort: item.effort },
            item,
          );
      if (accepted) {
        if (!item.pipeline) removeQueued(key, item.id);
        if (!task)
          for (const attachment of item.context.attachments)
            if (isChatUpload(attachment))
              void invoke("release_chat_image_reference", { path: attachment.path }).catch(
                (reason) => setError(message(reason)),
              );
      } else {
        if (item.pipeline) {
          const recorded = loadPipelineRuns(key)
            .find((run) => run.runId === item.pipeline!.runId)
            ?.messages.find((m) => m.messageId === item.id);
          if (
            recorded?.status !== "failed" &&
            !(item.pipeline.handoffFrom && recorded?.status === "running")
          )
            updatePipelineMessage(
              key,
              item.pipeline.runId,
              item.id,
              "failed",
              "The agent could not start. Check the task configuration and retry.",
            );
        }
        setQueuePaused(key, true);
      }
    })()
      .catch((reason) => {
        if (item.pipeline)
          updatePipelineMessage(key, item.pipeline.runId, item.id, "failed", message(reason));
        setError(message(reason));
        setQueuePaused(key, true);
      })
      .finally(() => {
        queueBusyRef.current.delete(key);
        if (chatQueuesRef.current[key]?.length && !pausedQueueKeysRef.current.has(key))
          queueMicrotask(() => queueDispatchRef.current(key));
      });
  }

  useEffect(() => {
    if (modelsLoaded)
      for (const key of Object.keys(chatQueuesRef.current)) queueDispatchRef.current(key);
  }, [modelsStatus, modelsLoaded]);

  useEffect(() => {
    if (review && telegram.status?.enabled) queueDispatchRef.current(reviewQueueKey(review));
  }, [review, telegram.status?.enabled, telegram.status?.connectionId]);

  const pipelineRunSnapshot = (root: string, taskId: string, runId: string) => {
    const key = taskQueueKey(root, taskId);
    const run = loadPipelineRuns(key).find((entry) => entry.runId === runId);
    if (!run)
      throw new Error("Pipeline run not found. Only the latest 20 runs per task are retained.");
    const active = taskRunsRef.current[taskId];
    return observePipelineRun(run, {
      activeMessageId: active?.messageId,
      starting: startingPipelineRef.current.get(taskId) === runId,
      paused: pausedQueueKeysRef.current.has(key),
      queueIds: (chatQueuesRef.current[key] ?? []).map((m) => m.id),
      input: active?.input,
      approval: active?.approval,
    });
  };
  const enqueuePipeline = (
    root: string,
    taskId: string,
    pipeline: Pipeline,
    coordinationPath: string[] = [],
  ) => {
    const task = getTask(tasksRef.current, taskId);
    if (
      repositoryRef.current?.rootPath !== root ||
      !comparison ||
      !review ||
      taskDeletionBusyRef.current ||
      taskGitAction
    )
      throw new Error("Wait for the repository operation to finish.");
    if (coordinationPath.includes(task.id))
      throw new Error("Cannot start a pipeline: it would create a task coordination cycle.");
    const key = taskQueueKey(root, task.id);
    if (
      taskRunsRef.current[task.id] ||
      taskStartingRef.current.has(task.id) ||
      queueBusyRef.current.has(key) ||
      chatQueuesRef.current[key]?.length
    )
      throw new Error("Finish the current task run and queue before starting a pipeline.");
    if (task.location === "worktree" && !task.worktree && !taskStartSelected(task.worktreeStart))
      throw new Error("Choose the Worktree start point before starting this task.");
    if (task.location === "worktree" && !task.worktree && task.worktreeStart?.kind !== "existing") {
      const name = taskNewBranchName(task, loadBranchPrefix(root), false);
      if (!name.trim() || name === loadBranchPrefix(root) || name.endsWith("/"))
        throw new Error("Enter a complete branch name before starting this task.");
    }
    const items = pipelineQueue(pipeline, storedAgents(), task).map((item) => ({
      ...item,
      coordinationPath: [...coordinationPath, task.id],
    }));
    for (const item of items) {
      const error = chatConfigurationError(item.model, item.effort, chatModels, modelsLoaded);
      if (error) throw new Error(error);
    }
    const run = newPipelineRun(task.id, pipeline.id, items);
    // Persist a paused queue before dispatch; failed writes must never start work.
    setQueuePaused(key, true);
    savePipelineRun(key, run);
    changeQueue(key, () => items);
    return run;
  };
  const startPipeline = (pipeline: Pipeline) => {
    const root = repositoryRef.current?.rootPath;
    if (!root || !selectedTaskId) return;
    try {
      const run = enqueuePipeline(root, selectedTaskId, pipeline);
      void fileStore
        .flush()
        .then(() => {
          void recordUsage({
            id: run.runId,
            kind: "pipeline",
            at: Date.now(),
            pipeline: { id: pipeline.id, title: pipeline.title },
          }).catch((reason) => setError(`Usage could not be saved: ${message(reason)}`));
          if (repositoryRef.current?.rootPath !== root) return;
          const key = taskQueueKey(root, run.taskId);
          if (!chatQueuesRef.current[key]?.some((m) => m.pipeline?.runId === run.runId)) return;
          setQueuePaused(key, false);
          queueDispatchRef.current(key);
        })
        .catch((reason) => setError(`Operation outcome uncertain: ${message(reason)}`));
    } catch (reason) {
      setError(message(reason));
    }
  };
  const stopPipelineRun = async (root: string, taskId: string, runId: string) => {
    const key = taskQueueKey(root, taskId);
    const run = loadPipelineRuns(key).find((entry) => entry.runId === runId);
    if (!run) throw new Error("Pipeline run not found.");
    const active = taskRunsRef.current[taskId];
    const matching = active?.pipeline?.runId === runId;
    const queued = chatQueuesRef.current[key]?.some((item) => item.pipeline?.runId === runId);
    if (!matching && !queued) return pipelineRunSnapshot(root, taskId, runId);
    savePipelineRun(key, { ...run, stopRequested: true, updatedAt: Date.now() });
    // Remove only this run. Preserve unrelated messages and the queue's pause state.
    changeQueue(key, (items) => items.filter((item) => item.pipeline?.runId !== runId));
    try {
      if (matching) await stopTaskRun(taskId);
    } catch (reason) {
      const current = loadPipelineRuns(key).find((entry) => entry.runId === runId);
      if (current)
        savePipelineRun(key, {
          ...current,
          error: `Cancellation failed: ${message(reason)}`,
          updatedAt: Date.now(),
        });
      await fileStore.flush();
      throw new Error(
        `Cancellation failed; the pipeline turn may still be running: ${message(reason)}`,
      );
    }
    await fileStore.flush();
    return pipelineRunSnapshot(root, taskId, runId);
  };
  const stopPipeline = async () => {
    const root = repositoryRef.current?.rootPath;
    if (!root || !selectedTaskId) return;
    const key = taskQueueKey(root, selectedTaskId);
    const runId =
      taskRunsRef.current[selectedTaskId]?.pipeline?.runId ??
      chatQueuesRef.current[key]?.find((item) => item.pipeline)?.pipeline?.runId;
    if (!runId) return;
    // Pre-existing UI queues have no saved run record yet.
    if (!loadPipelineRuns(key).some((run) => run.runId === runId)) {
      const items = (chatQueuesRef.current[key] ?? []).filter((m) => m.pipeline?.runId === runId);
      if (items.length) savePipelineRun(key, newPipelineRun(selectedTaskId, "", items));
    }
    try {
      await stopPipelineRun(root, selectedTaskId, runId);
    } catch (reason) {
      setError(message(reason));
    }
  };

  const taskWorkingDirectory = (task: RepositoryTask) => {
    const branch =
      task.worktree?.branch ??
      (task.worktreeStart?.kind === "existing"
        ? task.worktreeStart.remote
          ? task.worktreeStart.branch.replace(/^origin\//, "")
          : task.worktreeStart.branch
        : null);
    return task.location === "workspace" || branch === repository?.currentBranch
      ? "workspace"
      : branch
        ? `branch:${branch}`
        : `task:${task.id}`;
  };

  const changeTaskStatusSettings = (next: StatusSettings) => {
    if (!repository || taskStorageRoot !== repository.rootPath)
      throw new Error("Wait for the repository to finish loading.");
    saveTaskStatuses(repository.rootPath, next);
    const updated = timestampTaskUpdates(
      tasksRef.current,
      reconcileTaskStatuses(tasksRef.current, next),
    );
    tasksRef.current = updated;
    replaceTasks(updated);
    saveTasks(repository.rootPath, updated);
    setTaskStatusSettings(next);
  };

  const promptScheduler = usePromptScheduler({
    rootPath: repository?.rootPath,
    ready: !!repository && taskStorageRoot === repository.rootPath,
    tasks,
    activity: JSON.stringify([
      Object.keys(taskRuns),
      [...taskStartingIds],
      Object.entries(chatQueues).map(([key, items]) => [key, items.length]),
      workspaceOperationBusy,
      !!comparison,
      !!review,
      taskDeletionBusyRef.current,
      modelsStatus,
      modelsLoaded,
    ]),
    busy: (task) =>
      !comparison ||
      !review ||
      !modelsLoaded ||
      taskDeletionBusyRef.current ||
      !!taskGitAction ||
      !!taskRunsRef.current[task.id] ||
      taskStartingRef.current.has(task.id) ||
      (taskWorkingDirectory(task) === "workspace" && workspaceOperationBusy),
    queued: (task) =>
      !!repository && !!chatQueuesRef.current[taskQueueKey(repository.rootPath, task.id)]?.length,
    send: (task, item, schedule) => sendTaskMessage(task, item.mode, item.body, item, schedule),
  });

  const steerQueued = async (key: string, id: string) => {
    const item = chatQueuesRef.current[key]?.find((entry) => entry.id === id);
    if (item?.telegram) {
      setError("Telegram messages must stay in the queue and cannot steer a running agent.");
      return;
    }
    const task = taskMode ? tasksRef.current.find((entry) => entry.id === selectedTaskId) : null;
    const root = repositoryRef.current?.rootPath;
    const taskRun = task && taskRunsRef.current[task.id];
    if (task ? taskRun?.completion?.cancelCheck : workspaceCompletionRef.current?.cancelCheck)
      return;
    const accepted = task ? taskRun?.accepted : aiChatTurnRef.current;
    if (
      !item ||
      !accepted ||
      (task
        ? !root || taskQueueKey(root, task.id) !== key
        : reviewRunQueueKeyRef.current !== key) ||
      queueBusyRef.current.has(key)
    )
      return;
    queueBusyRef.current.add(key);
    if (task) flushTaskDeltas(task.id);
    else flushAiChatDeltas();
    const pendingEvents: AgentTurnEvent[] = [];
    pendingSteerEventsRef.current.set(accepted.requestId, pendingEvents);
    const isCurrentTurn = () =>
      accepted === (task ? taskRunsRef.current[task.id]?.accepted : aiChatTurnRef.current);
    try {
      await invoke("ai_chat_steer", {
        input: {
          requestId: accepted.requestId,
          prompt: item.body,
          chatContext: item.context,
          taskId: task?.id ?? null,
          allowLongPrompt: !!task || !!item.telegram,
          comments: review?.comments ?? [],
        },
      });
      if (!isCurrentTurn()) {
        removeQueued(key, id);
        return;
      }
      const userMessage: ChatMessage = {
        id: item.id,
        role: "user",
        body: item.body,
        createdAt: new Date().toISOString(),
        selection: item.selection,
        snapshotId: comparison?.snapshotId ?? null,
        suggestions: [],
        contexts: [],
        attachments: item.context.attachments,
      };
      if (task && root) {
        const run = taskRunsRef.current[task.id];
        if (run) {
          const entries = persistedChatEntries(run.timeline);
          updateTaskAtRoot(root, task.id, (current) => ({
            ...current,
            chatMessages: [...mergeChatEntries(current.chatMessages, entries), userMessage],
          }));
          assistantSteerBoundariesRef.current.get(accepted)?.markSteered(entries);
          const savedResultIds = run.pipeline
            ? [...(run.savedResultIds ?? []), ...entries.map((entry) => entry.id)]
            : undefined;
          taskRunsRef.current = {
            ...taskRunsRef.current,
            [task.id]: {
              ...run,
              savedResultIds,
              timeline: entries.filter((entry) => entry.tool?.status === "running"),
            },
          };
          setTaskRuns(taskRunsRef.current);
        }
      } else {
        workspaceCompletionRef.current = null;
        const visibleReview = visibleReviewRunSession();
        const source = visibleReview ?? reviewRunSessionRef.current;
        if (!source) throw new Error("The review conversation is unavailable.");
        const entries = persistedChatEntries(aiChatTimelineRef.current);
        const next = {
          ...source,
          chatMessages: [...mergeChatEntries(source.chatMessages, entries), userMessage],
        };
        reviewRunSessionRef.current = next;
        assistantSteerBoundariesRef.current.get(accepted)?.markSteered(entries);
        aiChatTimelineRef.current = entries.filter((entry) => entry.tool?.status === "running");
        setAiChatTimeline(aiChatTimelineRef.current);
        const saved = visibleReview
          ? await persistReview(next)
          : await invoke("save_review", { session: next })
              .then(() => true)
              .catch((reason) => {
                setError(message(reason));
                return false;
              });
        if (saved)
          for (const attachment of item.context.attachments)
            if (isChatUpload(attachment))
              void invoke("release_chat_image_reference", { path: attachment.path }).catch(
                (reason) => setError(message(reason)),
              );
      }
      removeQueued(key, id);
    } catch (reason) {
      setError(message(reason));
    } finally {
      pendingSteerEventsRef.current.delete(accepted.requestId);
      for (const event of pendingEvents) {
        if (!isCurrentTurn()) break;
        handleTurnEvent(event, task?.id);
      }
      queueBusyRef.current.delete(key);
    }
  };

  const deleteQueued = async (key: string, id: string) => {
    const item = chatQueuesRef.current[key]?.find((entry) => entry.id === id);
    if (!item || queueBusyRef.current.has(key)) return;
    if (!item.telegram) {
      removeQueued(key, id, true);
      return;
    }
    const wasPaused = pausedQueueKeysRef.current.has(key);
    queueBusyRef.current.add(key);
    setQueuePaused(key, true);
    try {
      const origin = item.telegram;
      await updateTelegramJournal(
        telegramJournalKey(origin.repositoryRoot, origin.journalId),
        (journal) => changeTelegramPhase(journal, origin.updateId, "done"),
      );
      removeQueued(key, id, true);
      await fileStore.flush();
      if (!wasPaused) {
        setQueuePaused(key, false);
        queueDispatchRef.current(key);
      }
    } catch (reason) {
      setError(message(reason));
    } finally {
      queueBusyRef.current.delete(key);
      if (!pausedQueueKeysRef.current.has(key)) queueDispatchRef.current(key);
    }
  };

  const answerTaskQuestion = async (taskId: string, answers: Record<string, string>) => {
    const input = taskRunsRef.current[taskId]?.input;
    if (!input || input.questions.some((question) => !(answers[question.id] ?? "").trim())) return;
    try {
      await invoke("agent_user_input_respond", {
        requestId: input.requestId,
        answers: Object.fromEntries(
          input.questions.map((question) => [question.id, [answers[question.id].trim()]]),
        ),
      });
      const run = taskRunsRef.current[taskId];
      if (run) {
        const next = { ...run, input: null, status: "Continuing…" };
        taskRunsRef.current = { ...taskRunsRef.current, [taskId]: next };
        setTaskRuns(taskRunsRef.current);
      }
    } catch (reason) {
      setError(message(reason));
    }
  };

  const cancelTaskPlan = async (taskId: string) => {
    try {
      await stopTaskRun(taskId);
    } catch (reason) {
      setError(message(reason));
    }
  };

  const implementTask = async (task: RepositoryTask) => {
    if (!task.planReady || !task.agentThreadId) return;
    void sendTaskMessage(task, "default", implementPlanPrompt);
  };

  const answerReviewQuestion = async (answers: Record<string, string>) => {
    if (
      !agentUserInput ||
      agentUserInput.questions.some((question) => !(answers[question.id] ?? "").trim())
    )
      return;
    try {
      await invoke("agent_user_input_respond", {
        requestId: agentUserInput.requestId,
        answers: Object.fromEntries(
          agentUserInput.questions.map((question) => [question.id, [answers[question.id].trim()]]),
        ),
      });
      setAgentUserInput(null);
      setAiChatStatus("Continuing…");
    } catch (reason) {
      setError(message(reason));
    }
  };

  const cancelAgentQuestion = async () => {
    if (!agentUserInput) return;
    try {
      await invoke("agent_turn_cancel", {
        threadId: agentUserInput.threadId,
        turnId: agentUserInput.turnId,
      });
      setAgentUserInput(null);
      setAiChatStatus("");
    } catch (reason) {
      setError(message(reason));
    }
  };

  const respondToApproval = (approval: AgentApproval | null, approved: boolean) => {
    if (!approval) return;
    if (approval.source === "mcp") setMcpRespondingRequestId(approval.requestId);
    void invoke<boolean>("agent_approve", { requestId: approval.requestId, approved })
      .then((accepted) => {
        if (!accepted) {
          setMcpApprovals((current) =>
            current.filter((item) => item.requestId !== approval.requestId),
          );
          setMcpRespondingRequestId((current) => (current === approval.requestId ? null : current));
        }
      })
      .catch((reason) => {
        setError(message(reason));
        setMcpRespondingRequestId((current) => (current === approval.requestId ? null : current));
      });
  };

  const sendPlaybookPrompt = async (
    playbook: Playbook,
    values: Record<string, string>,
    taskId: string | null,
  ): Promise<boolean> => {
    const prompt = renderPlaybookPrompt(playbook, values).trim();
    if (!prompt || prompt.length > 20_000) {
      setError("This playbook prompt must be between 1 and 20,000 characters.");
      return false;
    }
    if (taskId && !tasksRef.current.some((task) => task.id === taskId)) return false;
    return sendComposerMessage(prompt, { id: playbook.id, title: playbook.title });
  };

  const runPlaybook = (playbook: Playbook, task: RepositoryTask | null) => {
    if (!comparison || !review || variablePrompt) return;
    if (task?.location === "worktree" && !task.worktree && !taskStartSelected(task.worktreeStart)) {
      setError("Choose the Worktree start point before starting this task.");
      return;
    }
    if (!playbook.variables.length) {
      void sendPlaybookPrompt(playbook, {}, task?.id ?? null);
      return;
    }
    setVariablePrompt({ playbook, taskId: task?.id ?? null });
  };

  const confirmVariablePrompt = async (answers: Record<string, string>) => {
    if (
      !variablePrompt ||
      variablePrompt.playbook.variables.some((variable) => !answers[variable.name]?.trim())
    )
      return;
    if (await sendPlaybookPrompt(variablePrompt.playbook, answers, variablePrompt.taskId))
      setVariablePrompt(null);
  };

  const cancelAiChat = async (expectedRequestId?: string) => {
    if (!aiChatRunning || aiChatCancelRequested.current) return;
    if (
      expectedRequestId &&
      (aiChatTurnRef.current?.requestId !== expectedRequestId ||
        reviewRunQueueKeyRef.current !== activeQueueKey)
    )
      return;
    aiChatCancelRequested.current = true;
    if (workspaceCompletionRef.current?.cancelCheck) {
      workspaceCompletionRef.current.cancelCheck();
      return;
    }
    setAiChatStatus("Stopping…");
    try {
      await invoke("ai_chat_cancel", { requestId: aiChatTurnRef.current?.requestId ?? null });
    } catch (reason) {
      setError(message(reason));
    }
  };

  const clearAiChat = () => {
    if (
      !review ||
      (!review.chatMessages.length && !chatQueuesRef.current[reviewQueueKey(review)]?.length)
    )
      return;
    setConfirmation({
      title: "Clear this Review Agent conversation?",
      description: "The conversation for this comparison will be removed.",
      actionLabel: "Clear",
      action: () => {
        const current = reviewRef.current;
        if (current) void persistReview({ ...current, chatMessages: [], agentThreadId: null });
        const key = reviewQueueKey(review);
        for (const item of chatQueuesRef.current[key] ?? []) removeQueued(key, item.id, true);
      },
    });
  };

  const selectChatAgent = (agent: ChatAgent | null) => {
    const task = taskMode ? selectedTask : null;
    const current = task ?? reviewRef.current;
    if (
      !repository ||
      !current ||
      (taskMode && !task) ||
      JSON.stringify(current.chatAgent ?? null) === JSON.stringify(agent)
    )
      return;
    if (
      task
        ? !!taskRunsRef.current[task.id] || taskStartingRef.current.has(task.id)
        : aiChatRunningRef.current || workspaceChatFinishingRef.current
    )
      return;
    const key = task
      ? taskQueueKey(repository.rootPath, task.id)
      : reviewQueueKey(reviewRef.current!);
    if (queueBusyRef.current.has(key) || chatQueuesRef.current[key]?.some((item) => item.pipeline))
      return;
    if (agent)
      void recordUsage({
        id: crypto.randomUUID(),
        kind: "role",
        at: Date.now(),
        agent: { id: agent.id, title: agent.title },
      }).catch((reason) => setError(`Usage could not be saved: ${message(reason)}`));
    for (const item of chatQueuesRef.current[key] ?? []) removeQueued(key, item.id, true);
    setVariablePrompt(null);
    setError("");
    const model = agent?.modelConfig?.model ?? task?.chatModel ?? aiChatModel;
    const effort = agent?.modelConfig?.effort ?? task?.chatEffort ?? aiChatEffort;
    const queueSwitchMessage = () => {
      if (!agent?.switchMessage) return;
      const item: QueuedChatMessage = {
        id: crypto.randomUUID(),
        body: agent.switchMessage,
        context: { mode: "auto", attachments: [] },
        selection: null,
        mode: task?.chatMode ?? aiChatMode,
        model,
        effort,
      };
      changeQueue(key, (items) => [...items, item]);
      setQueuePaused(key, false);
      queueDispatchRef.current(key);
    };
    if (task) {
      void removeTaskImages(task);
      updateTask(task.id, (current) => ({
        ...switchChatAgent(current, agent),
        attachments: [],
        planReady: false,
        unreadAgentResult: false,
      }));
      setTaskDrafts((current) => ({ ...current, [task.id]: "" }));
      setTaskAssetSelections((current) => ({ ...current, [task.id]: [] }));
      if (tasksRef.current.find((entry) => entry.id === task.id)?.chatAgent === agent)
        queueSwitchMessage();
    } else {
      const next = { ...switchChatAgent(reviewRef.current!, agent), chatConfig: { model, effort } };
      void persistReview(next).then((saved) => {
        if (saved && reviewRef.current === next) queueSwitchMessage();
      });
      if (agent?.modelConfig) {
        setAiChatModel(agent.modelConfig.model);
        setAiChatEffort(agent.modelConfig.effort);
      }
      setAiChatDraft("");
      setAiChatPlan(null);
      setAiChatServerModel(null);
      resetAiChatTimeline();
      for (const image of aiChatUploads)
        if (isChatUpload(image))
          void invoke("remove_chat_image", { path: image.path }).catch(() => {});
      setAiChatUploads([]);
    }
  };

  const selectAiChatMode = (mode: AiChatMode) => {
    setAiChatMode(mode);
  };

  const updateChatDefault = (mode: AiChatMode, value: Partial<ChatDefaults[AiChatMode]>) => {
    setChatDefaults((current) => ({ ...current, [mode]: { ...current[mode], ...value } }));
  };

  const updateReviewChatConfig = (config: ChatDefaults[AiChatMode]) => {
    setAiChatModel(config.model);
    setAiChatEffort(config.effort);
    if (
      reviewRunSessionRef.current &&
      reviewRef.current &&
      reviewQueueKey(reviewRunSessionRef.current) === reviewQueueKey(reviewRef.current)
    ) {
      reviewRunSessionRef.current = { ...reviewRunSessionRef.current, chatConfig: config };
    }
    if (reviewRef.current) void persistReview({ ...reviewRef.current, chatConfig: config });
  };

  const refreshMcpAuthStatuses = async () => {
    const revision = ++mcpStatusRevision.current;
    try {
      const statuses = await invoke<Record<string, string>>("mcp_auth_statuses");
      if (revision === mcpStatusRevision.current) setMcpAuthStatuses(statuses);
    } catch (reason) {
      if (revision === mcpStatusRevision.current) setMcpServersError(message(reason));
    }
  };

  const closeSettings = () => {
    const savedAgent = agents.find((agent) => agent.id === agentDraft.id);
    const savedPlaybook = playbooks.find((playbook) => playbook.id === playbookDraft.id);
    const agentDirty =
      JSON.stringify(agentDraft) !==
      JSON.stringify(savedAgent ?? { id: agentDraft.id, title: "Untitled agent", prompt: "" });
    const playbookDirty =
      playbookContent(playbookDraft) !==
      playbookContent(savedPlaybook ?? { ...newPlaybook(), id: playbookDraft.id });
    if (!agentDirty && !playbookDirty) {
      setSettingsOpen(false);
      return;
    }
    setConfirmation({
      title: "Discard unsaved changes?",
      description: "Your changes to agents or playbooks have not been saved.",
      actionLabel: "Discard",
      action: () => {
        const nextAgent = savedAgent ?? agents[0] ?? newAgent();
        const nextPlaybook = savedPlaybook ?? playbooks[0] ?? newPlaybook();
        setAgentDraft({ ...nextAgent });
        setPlaybookDraft({ ...nextPlaybook });
        setSelectedPlaybookId(nextPlaybook.id);
        setPlaybookError("");
        setPlaybookSaveNotice("");
        setSettingsOpen(false);
      },
    });
  };

  const openSettings = async (page: SettingsPage = "general", preserveTask = false) => {
    if (mcpServersSaving) return;
    setSettingsPage(page);
    setSettingsOpen(true);
    setExpandedMcpServer(null);
    if (!preserveTask) setBoardDrawerOpen(false);
    setAiSettingsError("");
    setMcpServersError("");
    setMcpServersSaved(false);
    setMcpServersDirty(false);
    setMcpAuthStatuses({});
    setMcpServersLoaded(false);
    setWorktreeCleanupStatus(null);
    setSettingsRunCommandDraft(runCommand);
    setUserRulesDraft(userRules);
    void invoke<McpServerSettings[]>("load_mcp_servers")
      .then((servers) => {
        setMcpServers(servers.map(mcpDraft));
        setMcpServersLoaded(true);
        if (servers.length) void refreshMcpAuthStatuses();
      })
      .catch((reason) => setMcpServersError(message(reason)));
    try {
      const settings = await invoke<AiSettings>("load_ai_settings");
      setAiSettings(settings);
      setProviderSettingsDraft(providerDraft(settings));
    } catch (reason) {
      setAiSettingsError(message(reason));
    }
  };

  const saveMcpServers = async () => {
    if (mcpServersSaving || mcpLoginRef.current) return;
    setMcpServersSaving(true);
    setMcpServersError("");
    setMcpServersSaved(false);
    try {
      const servers = mcpServers.map(
        ({ rowId: _rowId, argsText, envText, oauthScopesText, ...server }) => {
          const env: Record<string, string> = {};
          for (const line of envText
            .split("\n")
            .map((item) => item.replace(/\r$/, ""))
            .filter((item) => item.trim())) {
            const equals = line.indexOf("=");
            if (equals < 1)
              throw new Error(
                `Invalid environment variable for ${server.name || "MCP server"}. Use KEY=value.`,
              );
            env[line.slice(0, equals).trim()] = line.slice(equals + 1);
          }
          return {
            ...server,
            args: argsText.split("\n").filter((item) => item.length > 0),
            env,
            oauthScopes: oauthScopesText.split(/[\s,]+/).filter(Boolean),
          };
        },
      );
      const saved = await invoke<McpServerSettings[]>("save_mcp_servers", { servers });
      setMcpServers(saved.map(mcpDraft));
      setMcpServersSaved(true);
      setMcpServersDirty(false);
      setMcpAuthStatuses({});
      if (saved.length) void refreshMcpAuthStatuses();
    } catch (reason) {
      setMcpServersError(message(reason));
    } finally {
      setMcpServersSaving(false);
    }
  };

  const updateMcpServer = (index: number, change: Partial<McpServerDraft>) => {
    if (!mcpServersLoaded || mcpServersSaving || mcpLoginRef.current) return;
    setMcpServers((current) =>
      current.map((server, itemIndex) => (itemIndex === index ? { ...server, ...change } : server)),
    );
    setMcpServersSaved(false);
    setMcpServersDirty(true);
  };

  const loginMcp = async (name: string) => {
    if (mcpLoginRef.current || mcpServersSaving) return;
    mcpLoginRef.current = name;
    mcpStatusRevision.current += 1;
    setMcpLoginPending(name);
    setMcpLoginStarted(null);
    setMcpServersError("");
    try {
      await invoke("agent_login_mcp", { name });
      if (mcpLoginRef.current === name) setMcpLoginStarted(name);
    } catch (reason) {
      mcpLoginRef.current = null;
      setMcpLoginStarted(null);
      setMcpLoginPending(null);
      setMcpServersError(message(reason));
    }
  };

  const cancelMcpLogin = async () => {
    setMcpLoginCancelling(true);
    try {
      await invoke("agent_cancel_mcp_login");
      mcpLoginRef.current = null;
      setMcpLoginStarted(null);
      setMcpLoginPending(null);
      setMcpServersError("");
    } catch (reason) {
      setMcpServersError(message(reason));
    } finally {
      setMcpLoginCancelling(false);
    }
  };

  const cleanUpOrphanedWorktrees = async () => {
    if (!repository || worktreeCleanupBusy || taskStorageRoot !== repository.rootPath) return;
    const rootPath = repository.rootPath;
    const currentTaskIds = () =>
      new Set([
        ...tasksRef.current.map((task) => task.id),
        ...loadTasks(rootPath, chatDefaults).map((task) => task.id),
      ]);
    setWorktreeCleanupBusy(true);
    setWorktreeCleanupStatus(null);
    try {
      const ids = await invoke<string[]>("list_orphaned_task_worktrees", {
        taskIds: [...currentTaskIds()],
      });
      if (!ids.length) {
        setWorktreeCleanupStatus({ message: "No orphaned Lotse worktrees found.", error: false });
        return;
      }
      setConfirmation({
        title: `Remove ${ids.length} orphaned worktree${ids.length === 1 ? "" : "s"}?`,
        description:
          "These Lotse worktrees no longer belong to a task. Their uncommitted changes will be deleted. Git branches will remain.",
        actionLabel: "Remove worktrees",
        action: () => {
          void (async () => {
            setWorktreeCleanupBusy(true);
            let removed = 0;
            const removedIds = new Set<string>();
            try {
              for (const id of ids) {
                if (repositoryRef.current?.rootPath !== rootPath)
                  throw new Error("The open repository changed. Run cleanup again.");
                if (currentTaskIds().has(id)) continue;
                await invoke("delete_task_worktree", { taskId: id });
                removed++;
                removedIds.add(id);
              }
              setWorktreeCleanupStatus({
                message: `Removed ${removed} orphaned worktree${removed === 1 ? "" : "s"}.`,
                error: false,
              });
            } catch (reason) {
              setWorktreeCleanupStatus({
                message: `Removed ${removed} worktree${removed === 1 ? "" : "s"}. Cleanup stopped: ${message(reason)}`,
                error: true,
              });
            } finally {
              setTaskTerminals((current) =>
                current.filter((terminal) => !terminal.taskId || !removedIds.has(terminal.taskId)),
              );
              setWorktreeCleanupBusy(false);
            }
          })();
        },
      });
    } catch (reason) {
      setWorktreeCleanupStatus({
        message: `Could not check worktrees: ${message(reason)}`,
        error: true,
      });
    } finally {
      setWorktreeCleanupBusy(false);
    }
  };

  const saveUserRules = () => {
    const rules = userRulesDraft.trim();
    fileStore.setItem(userRulesStorageKey, rules);
    setUserRules(rules);
    setUserRulesDraft(rules);
  };

  const clearUserRules = () => {
    fileStore.removeItem(userRulesStorageKey);
    setUserRules("");
    setUserRulesDraft("");
  };

  const saveProviderSettings = async (draft: ProviderSettings = providerSettingsDraft) => {
    setProviderSettingsSaving(true);
    setAiSettingsError("");
    try {
      const settings = await invoke<AiSettings>("save_ai_provider_settings", {
        ...draft,
        providers: draft.providers.map((provider: ProviderSettingsEntry & { rowId?: string }) => {
          const { rowId: _rowId, ...entry } = provider;
          return entry;
        }),
      });
      setAiSettings(settings);
      setProviderSettingsDraft(providerDraft(settings));
      if (settings.providers.length) fileStore.setItem(onboardingPreference, "complete");
      setModelsRevision((value) => value + 1);
      return settings;
    } catch (reason) {
      setAiSettingsError(message(reason));
    } finally {
      setProviderSettingsSaving(false);
    }
  };

  const selectProvider = async (activeProvider: string) => {
    if (activeProvider === providerSettingsDraft.activeProvider) return;
    const draft = { ...providerSettingsDraft, activeProvider };
    setProviderSettingsDraft(draft);
    if (!(await saveProviderSettings(draft))) {
      setProviderSettingsDraft((current) => ({
        ...current,
        activeProvider: aiSettings?.activeProvider ?? "",
      }));
    }
  };

  const selectRepositoryProvider = async (provider: string) => {
    const root = repository?.rootPath;
    if (!root) return;
    if (provider === (providerSettingsDraft.repositoryProviders[root] ?? "*")) return;
    const repositoryProviders = { ...providerSettingsDraft.repositoryProviders };
    if (provider === "*") delete repositoryProviders[root];
    else repositoryProviders[root] = provider;
    const draft = { ...providerSettingsDraft, repositoryProviders };
    setProviderSettingsDraft(draft);
    if (!(await saveProviderSettings(draft))) {
      setProviderSettingsDraft((current) => ({
        ...current,
        repositoryProviders: aiSettings?.repositoryProviders ?? {},
      }));
    }
  };

  const effectiveProvider =
    aiSettings?.repositoryProviders[repository?.rootPath ?? ""] ?? aiSettings?.activeProvider ?? "";
  const providerAvailable = !!aiSettings?.providers.some(
    (provider) => provider.id === effectiveProvider,
  );
  const updateOnboardingProvider = (value: Partial<ProviderSettingsEntry>) => {
    setOnboardingProviderDraft((current) => ({ ...current, ...value }));
    setProviderTestResult(null);
  };
  const testOnboardingProvider = async () => {
    setProviderTestLoading(true);
    setProviderTestResult(null);
    try {
      const result = await invoke<string>("test_ai_provider", {
        provider: onboardingProviderDraft,
      });
      setProviderTestResult({ ok: true, message: result });
    } catch (reason) {
      setProviderTestResult({ ok: false, message: message(reason) });
    } finally {
      setProviderTestLoading(false);
    }
  };
  const saveOnboardingProvider = async () => {
    if (!aiSettings) return;
    setProviderTestResult(null);
    const settings = await saveProviderSettings({
      activeProvider:
        repository && aiSettings.activeProvider
          ? aiSettings.activeProvider
          : onboardingProviderDraft.id,
      providers: [
        ...aiSettings.providers.filter((provider) => provider.id !== onboardingProviderDraft.id),
        onboardingProviderDraft,
      ],
      repositoryProviders: repository
        ? { ...aiSettings.repositoryProviders, [repository.rootPath]: onboardingProviderDraft.id }
        : aiSettings.repositoryProviders,
    });
    if (settings) setOnboardingProviderDraft((current) => ({ ...current, secret: undefined }));
  };
  const completeAuthOnboarding = () => {
    if (!providerAvailable) return;
    try {
      fileStore.setItem(onboardingPreference, "complete");
      setAuthOnboardingOpen(false);
    } catch (reason) {
      setAiSettingsError(message(reason));
    }
  };

  const resizeSidebar = (side: keyof SidebarWidths, width: number) => {
    const other = side === "left" ? sidebarWidths.right : sidebarWidths.left;
    const limit = Math.max(200, window.innerWidth - other - 360);
    const minimum = side === "left" ? 200 : 260;
    const maximum = side === "left" ? Math.min(420, limit) : window.innerWidth - sidebarWidths.left;
    setSidebarWidths((current) => ({
      ...current,
      [side]: Math.min(Math.max(width, minimum), Math.max(minimum, maximum)),
    }));
  };

  const startResizing = (
    side: keyof SidebarWidths,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth =
      side === "right"
        ? Math.min(sidebarWidths.right, window.innerWidth - sidebarWidths.left)
        : sidebarWidths.left;
    const direction = side === "left" ? 1 : -1;
    const onMove = (move: PointerEvent) =>
      resizeSidebar(side, startWidth + (move.clientX - startX) * direction);
    const onUp = () => {
      document.body.style.removeProperty("cursor");
      document.body.style.removeProperty("user-select");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  };

  const resizeSimulator = (width: number) =>
    setSimulatorSpace((current) => ({
      ...current,
      width: Math.min(Math.max(200, width), Math.max(200, Math.min(960, window.innerWidth - 320))),
    }));
  const startSimulatorResizing = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = simulatorSpace.width;
    const pointerId = event.pointerId;
    const onMove = (move: PointerEvent) => {
      if (move.pointerId === pointerId) resizeSimulator(startWidth - (move.clientX - startX));
    };
    const stop = () => {
      document.body.style.removeProperty("cursor");
      document.body.style.removeProperty("user-select");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
  };

  const taskColumns = taskColumnPixels(taskGridWidth, taskColumnRatios);
  const adjustTaskDivider = (divider: TaskDivider, direction: number) => {
    const width = taskGridRef.current?.clientWidth || taskGridWidth;
    setTaskColumnRatios((current) => {
      const pixels = taskColumnPixels(width, current)[divider];
      return resizeTaskColumn(
        width,
        current,
        divider,
        pixels + (divider === "tasks" ? direction : -direction),
      );
    });
  };
  const startTaskResizing = (divider: TaskDivider, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const width = taskGridRef.current?.clientWidth || taskGridWidth;
    const startWidth = taskColumnPixels(width, taskColumnRatios)[divider];
    const startX = event.clientX;
    const pointerId = event.pointerId;
    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      const delta = move.clientX - startX;
      setTaskColumnRatios(
        resizeTaskColumn(
          width,
          taskColumnRatios,
          divider,
          startWidth + (divider === "tasks" ? delta : -delta),
        ),
      );
    };
    const stop = () => {
      document.body.style.removeProperty("cursor");
      document.body.style.removeProperty("user-select");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
  };

  const attachNavigationDrag = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const startDragging = (event: MouseEvent) => {
      if (
        event.button !== 0 ||
        !(event.target instanceof Element) ||
        event.target.closest("button, input, select, textarea")
      )
        return;
      void getCurrentWindow()
        .startDragging()
        .catch((reason) => setError(message(reason)));
    };
    element.addEventListener("mousedown", startDragging);
    return () => element.removeEventListener("mousedown", startDragging);
  }, []);

  const emptyWorkspaceComparison =
    workspaceMode === "workspace" && !!repository && !!comparison && comparison.files.length === 0;
  const agentChatExpanded = !zenMode && emptyWorkspaceComparison && !terminalOpen;
  const selectedTask = tasks.find((task) => task.id === selectedTaskId) ?? null;
  const showSandboxTab = sandboxSupported === true && !!selectedTask?.sandboxHtml;
  if (!showSandboxTab && taskDetailsTab === "sandbox") setTaskDetailsTab("details");
  if (!showSandboxTab && boardTab === "sandbox") setBoardTab("detail");
  const searchChatMessage = useMemo(() => {
    if (!searchSource) return undefined;
    const target = searchSource.document.target;
    const id =
      target.type === "task" && taskMode && target.taskId === selectedTaskId
        ? target.messageId
        : target.type === "workspace" && !target.archiveId && !taskMode
          ? target.messageId
          : undefined;
    return id ? { id, query: searchSource.query, request: searchSource.request } : undefined;
  }, [searchSource, taskMode, selectedTaskId]);
  const taskVisualSessionOpen =
    !!selectedTask &&
    taskMode &&
    !settingsOpen &&
    !zenMode &&
    (!boardMode || inlineTaskMode || boardDrawerOpen);
  const selectedTaskHasPendingChanges =
    !!selectedTask &&
    taskPendingChanges?.taskId === selectedTask.id &&
    taskPendingChanges.location === selectedTask.location &&
    taskPendingChanges.pending;
  const activeTaskTerminalKey =
    terminalMounted &&
    terminalOpen &&
    taskMode &&
    !settingsOpen &&
    !zenMode &&
    repository &&
    selectedTask &&
    (selectedTask.location === "workspace" || selectedTask.worktree)
      ? `${repository.rootPath}:${selectedTask.location === "workspace" ? "workspace" : selectedTask.id}`
      : null;
  useEffect(() => {
    if (!activeTaskTerminalKey || !repository || !selectedTask) return;
    if (taskTerminals.some((terminal) => terminal.key === activeTaskTerminalKey)) return;
    if (taskTerminals.length >= 5) {
      setError(
        "Five task terminals are already open. Return to a task with an open terminal and close its session before opening another.",
      );
      setTerminalOpen(false);
      return;
    }
    setTaskTerminals((current) => [
      ...current,
      {
        key: activeTaskTerminalKey,
        rootPath: repository.rootPath,
        taskId: selectedTask.location === "worktree" ? selectedTask.id : undefined,
      },
    ]);
  }, [activeTaskTerminalKey, repository, selectedTask, taskTerminals]);
  const boardGroups = useMemo(
    () =>
      boardStatusColumns.map(({ id, label }) => ({
        key: `board-status:${id}`,
        label,
        status: id,
        tasks: tasks.filter((task) => taskBoardStatus(task) === id),
      })),
    [tasks, boardStatusColumns],
  );
  const statusDeletionIds = useMemo(
    () =>
      new Map(
        boardGroups.map((group) => [
          group.status,
          taskSubtreeIds(
            tasks,
            group.tasks.map((task) => task.id),
          ),
        ]),
      ),
    [tasks, boardGroups],
  );
  const taskFilterOptions = useMemo(
    () =>
      taskFilterFields(
        boardStatusColumns,
        [
          ...agents.map((agent) => agent.title),
          ...tasks.flatMap((task) => (task.chatAgent ? [task.chatAgent.title] : [])),
        ],
        customFields,
      ),
    [boardStatusColumns, agents, tasks, customFields],
  );
  const parsedTaskFilter = useMemo(
    () => parseTaskFilter(taskFilter, taskFilterOptions),
    [taskFilter, taskFilterOptions],
  );
  const isTaskFilterActive = !!taskFilter.trim();
  const filteredTasks = useMemo(
    () =>
      parsedTaskFilter.error
        ? []
        : tasks.filter((task) =>
            matchesTaskFilter(task, parsedTaskFilter.conditions, boardStatusColumns),
          ),
    [tasks, parsedTaskFilter, boardStatusColumns],
  );
  const filteredTaskIds = useMemo(
    () => (isTaskFilterActive ? new Set(filteredTasks.map((task) => task.id)) : undefined),
    [filteredTasks, isTaskFilterActive],
  );
  const filteredBoardGroups = useMemo(() => {
    const includedTasks = new Set(filteredTasks);
    return boardGroups.map((group) => ({
      ...group,
      tasks: group.tasks.filter((task) => includedTasks.has(task)),
    }));
  }, [boardGroups, filteredTasks]);
  const renderStatusOptions = (status: TaskBoardStatus, label: string) => {
    const ids = statusDeletionIds.get(status)!;
    const columnTasks = boardGroups.find((group) => group.status === status)?.tasks ?? [];
    const deletionLocked =
      !!taskFilter.trim() || !ids.size || [...ids].some((id) => protectedTaskIds.has(id));
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Options for ${label} column`}
          className="flex h-7 items-center gap-1 px-1 text-[#7C9B88]"
        >
          <Ellipsis size={15} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44 whitespace-nowrap">
          <DropdownMenuItem
            disabled={taskArchiveBusy || !!taskFilter.trim() || !columnTasks.length}
            onClick={() => {
              void confirmArchiveTasks(columnTasks, { status, label });
            }}
          >
            <Archive size={14} /> Archive all tasks
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            disabled={deletionLocked}
            onClick={() => confirmDeleteTasks(ids)}
          >
            <Trash2 size={14} /> Delete all cards
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };
  const taskGroups = useMemo(
    () =>
      filteredBoardGroups.map((group) => ({
        ...group,
        tasks: isTaskFilterActive ? group.tasks : filterVisibleTasks(group.tasks, collapsedTaskIds),
      })),
    [filteredBoardGroups, collapsedTaskIds, isTaskFilterActive],
  );
  const visibleTasks = useMemo(
    () =>
      taskGroups.flatMap((group) =>
        !isTaskFilterActive && collapsedTaskIds.has(group.key) ? [] : group.tasks,
      ),
    [taskGroups, collapsedTaskIds, isTaskFilterActive],
  );
  const taskLayout = useMemo(
    () => taskListMetadata(tasks, taskGroups, collapsedTaskIds),
    [tasks, taskGroups, collapsedTaskIds],
  );
  const visibleTaskIndexes = useMemo(
    () => new Map(visibleTasks.map((task, index) => [task.id, index])),
    [visibleTasks],
  );
  const selectedTaskRun = selectedTask ? taskRuns[selectedTask.id] : null;
  const visibleAgentApproval = taskMode ? (selectedTaskRun?.approval ?? null) : agentApproval;
  const inlineMcpApproval = mcpApprovals.find((approval) =>
    taskMode ? approval.taskId === selectedTask?.id : approval.taskId === null,
  );
  const inlineAgentApproval =
    inlineMcpApproval ?? (visibleAgentApproval?.source === "mcp" ? null : visibleAgentApproval);
  const attentionRequests: AgentAttentionRequest[] = [];
  const addAttention = (
    taskId: string | null,
    input: AgentUserInput | null,
    approval: AgentApproval | null,
  ) => {
    const taskTitle = tasks.find((task) => task.id === taskId)?.title || "Workspace";
    if (input)
      attentionRequests.push({
        id: `question:${input.requestId}`,
        requestId: input.requestId,
        taskId,
        taskTitle,
        kind: "question",
        title: input.questions[0].question,
      });
    if (approval)
      attentionRequests.push({
        id: `approval:${approval.requestId}`,
        requestId: approval.requestId,
        taskId,
        taskTitle,
        kind: "approval",
        title: approval.title,
      });
  };
  addAttention(null, agentUserInput, agentApproval?.source === "mcp" ? null : agentApproval);
  for (const task of tasks) {
    const run = taskRuns[task.id];
    if (run) addAttention(task.id, run.input, run.approval?.source === "mcp" ? null : run.approval);
  }
  for (const approval of mcpApprovals) addAttention(approval.taskId, null, approval);
  attentionRequests.sort((a, b) => a.requestId - b.requestId);
  const taskChatVisible =
    !!repository &&
    !!selectedTask &&
    taskMode &&
    !settingsOpen &&
    !memoryMode &&
    (zenMode || inlineTaskMode || boardDrawerOpen);
  const visibleAttentionRequests = taskChatVisible
    ? attentionRequests.filter((request) => {
        if (request.taskId !== selectedTask.id) return true;
        if (request.kind === "question")
          return request.requestId !== selectedTaskRun?.input?.requestId;
        return request.requestId !== inlineAgentApproval?.requestId;
      })
    : attentionRequests;
  const selectedTaskRootBusy =
    !!taskGitAction ||
    !!selectedTaskRun ||
    !!(selectedTask && taskStartingIds.has(selectedTask.id)) ||
    (selectedTask?.location === "workspace" &&
      (aiChatRunning ||
        tasks.some(
          (task) =>
            task.location === "workspace" && (!!taskRuns[task.id] || taskStartingIds.has(task.id)),
        )));
  const taskGitToolbar =
    selectedTask && repository ? (
      <TaskGitToolbar
        key={`${repository.rootPath}:${selectedTask.id}:${selectedTask.location}:${selectedTask.worktree?.branch ?? ""}`}
        task={selectedTask}
        running={
          selectedTaskRootBusy || (selectedTask.location === "workspace" && branchActionBusy)
        }
        revision={taskChangesRevision}
        busy={taskGitAction}
        compact={!zenMode}
        onDirtyChange={(pending) =>
          setTaskPendingChanges({
            taskId: selectedTask.id,
            location: selectedTask.location,
            pending,
          })
        }
        onBusyChange={setTaskGitAction}
        onPull={(pull) => {
          if (selectedTask.location === "workspace") discardFileEdit(pull);
          else pull();
        }}
        onSynced={() => {
          setTaskChangesRevision((value) => value + 1);
          void invoke<BranchRefs>("list_branch_refs")
            .then(setBranchRefs)
            .catch((reason) => setError(message(reason)));
          if (selectedTask.location === "workspace")
            void refreshRef.current().catch((reason) => setError(message(reason)));
        }}
      />
    ) : null;
  const protectedTaskIds = useMemo(() => {
    const byId = new Map(tasks.map((task) => [task.id, task]));
    const ids = new Set([...Object.keys(taskRuns), ...taskStartingIds]);
    for (const id of ids) {
      let parentId = byId.get(id)?.parentId;
      while (parentId && !ids.has(parentId)) {
        ids.add(parentId);
        parentId = byId.get(parentId)?.parentId;
      }
    }
    return ids;
  }, [tasks, taskRuns, taskStartingIds]);
  useTaskControl({
    root: repository?.rootPath,
    ready: !!repository && taskStorageRoot === repository.rootPath,
    callerRunId: (id) =>
      id
        ? taskRunsRef.current[id]?.accepted.requestId
        : aiChatRunningRef.current
          ? aiChatTurnRef.current?.requestId
          : undefined,
    onError: setError,
    cancelConfirmation: () => {
      if (taskControlConfirmationRef.current) {
        taskControlConfirmationRef.current();
        taskControlConfirmationRef.current = null;
        setConfirmation(null);
      }
    },
    execute: async (request, active) => {
      const toolKeys: Record<string, string[]> = {
        create_task_status: ["label"],
        update_task_status: ["statusId", "label"],
        delete_task_status: ["statusId", "replacementStatusId"],
        ...pipelineToolKeys,
        get_usage: ["category", "period", "id"],
        get_agents: ["query"],
        get_agent: ["agentId"],
        create_agent: ["title", "prompt", "modelConfig"],
        update_agent: ["agentId", "title", "prompt", "modelConfig"],
        delete_agent: ["agentId"],
        create_playbook: ["title", "description", "prompt", "variables"],
        update_playbook: ["playbookId", "title", "description", "prompt", "variables"],
        delete_playbook: ["playbookId"],
        get_playbooks: ["query"],
        get_playbook: ["playbookId"],
        run_task_playbook: ["taskId", "playbookId", "values"],
        get_tasks: ["query", "status"],
        add_task: metadataKeys,
        update_task_comment: ["taskId", "commentId", "body"],
        get_github_notifications: [],
        get_task: ["taskId"],
        get_task_execution: ["taskId"],
        create_task: metadataKeys,
        update_task: ["taskId", ...metadataKeys],
        add_task_comment: ["taskId", "body"],
        delete_task: ["taskId"],
        handoff_task_agent: ["agentId", "prompt"],
        start_task_run: ["taskId", "prompt", "startPoint", "mode"],
        stop_task_run: ["taskId"],
        update_task_queue: ["taskId", "paused", "removeMessageIds"],
        get_task_start_context: [],
      };
      if (!Object.prototype.hasOwnProperty.call(toolKeys, request.name))
        throw new Error("Unknown task control tool.");
      const args = argumentsFor(request.arguments, toolKeys[request.name]);
      if (request.name === "get_usage") return usageReport(args);
      const ensureActive = async () => {
        if (!(await active())) throw new Error("Task control stopped or repository changed.");
      };
      const commit = async (update: (current: RepositoryTask[]) => RepositoryTask[]) => {
        await ensureActive();
        const next = timestampTaskUpdates(tasksRef.current, update(tasksRef.current));
        setTasks(next);
        try {
          await fileStore.flush();
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
        return loadTasks(request.repositoryRoot, chatDefaults);
      };
      const snapshot = (task: RepositoryTask) =>
        taskObservation(task, {
          starting: taskStartingRef.current.has(task.id),
          running: !!taskRunsRef.current[task.id],
          approvalId: taskRunsRef.current[task.id]?.approval?.requestId,
          inputId: taskRunsRef.current[task.id]?.input?.requestId,
          queuePaused: pausedQueueKeysRef.current.has(
            taskQueueKey(request.repositoryRoot, task.id),
          ),
          queueIds: (
            chatQueuesRef.current[taskQueueKey(request.repositoryRoot, task.id)] ?? []
          ).map((item) => item.id),
        });
      if (request.name === "get_pipelines") {
        if (args.query !== undefined && typeof args.query !== "string")
          throw new Error("Query must be text.");
        const query = String(args.query ?? "").toLowerCase();
        return loadPipelines()
          .filter((p) => `${p.title}\n${p.description}`.toLowerCase().includes(query))
          .map((p) => {
            const validationError = pipelineError(p, storedAgents());
            return {
              id: p.id,
              title: p.title,
              description: p.description,
              stepCount: p.steps.length,
              messageCount: p.steps.reduce((n, step) => n + step.messages.length, 0),
              startable: !validationError,
              validationError,
            };
          });
      }
      if (request.name === "get_pipeline") return getPipeline(loadPipelines(), args.pipelineId);
      if (["create_pipeline", "update_pipeline", "delete_pipeline"].includes(request.name)) {
        await ensureActive();
        const current = loadPipelines();
        const original =
          request.name === "create_pipeline" ? null : getPipeline(current, args.pipelineId);
        const saved =
          request.name === "delete_pipeline"
            ? null
            : pipelineMetadata(original, args, storedAgents());
        const next = saved
          ? original
            ? current.map((p) => (p.id === saved.id ? saved : p))
            : [...current, saved]
          : current.filter((p) => p.id !== original!.id);
        fileStore.setJSON(pipelinesStorageKey, next);
        setPipelines(next);
        try {
          await fileStore.flush();
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
        return saved ?? { pipelineId: original!.id, deleted: true };
      }
      if (request.name === "start_task_pipeline") {
        await ensureActive();
        const task = getTask(tasksRef.current, requiredText(args.taskId, "Task ID"));
        const path = request.callerTaskId
          ? (taskRunsRef.current[request.callerTaskId]?.coordinationPath ?? [request.callerTaskId])
          : [];
        const pipeline = getPipeline(loadPipelines(), args.pipelineId);
        const run = enqueuePipeline(request.repositoryRoot, task.id, pipeline, path);
        try {
          await fileStore.flush();
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
        void recordUsage({
          id: run.runId,
          kind: "pipeline",
          at: Date.now(),
          pipeline: { id: pipeline.id, title: pipeline.title },
        }).catch((reason) => setError(`Usage could not be saved: ${message(reason)}`));
        await ensureActive();
        const key = taskQueueKey(request.repositoryRoot, task.id);
        if (!chatQueuesRef.current[key]?.some((m) => m.pipeline?.runId === run.runId))
          throw new Error("Pipeline stopped before dispatch.");
        setQueuePaused(key, false);
        queueDispatchRef.current(key);
        return {
          ...pipelineRunSnapshot(request.repositoryRoot, task.id, run.runId),
          messageIds: run.messages.map((m) => m.messageId),
        };
      }
      if (request.name === "get_task_pipeline_run" || request.name === "stop_task_pipeline") {
        const task = getTask(tasksRef.current, requiredText(args.taskId, "Task ID"));
        const runId = requiredText(args.runId, "Run ID");
        if (request.name === "get_task_pipeline_run")
          return pipelineRunSnapshot(request.repositoryRoot, task.id, runId);
        const path = request.callerTaskId
          ? (taskRunsRef.current[request.callerTaskId]?.coordinationPath ?? [request.callerTaskId])
          : [];
        if (path.includes(task.id))
          throw new Error("Cannot stop a task in the caller's coordination path.");
        await ensureActive();
        try {
          return await stopPipelineRun(request.repositoryRoot, task.id, runId);
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
      }
      if (request.name === "get_playbooks") {
        if (args.query !== undefined && typeof args.query !== "string")
          throw new Error("Query must be text.");
        const query = String(args.query ?? "").toLowerCase();
        return storedPlaybooks()
          .filter((playbook) =>
            `${playbook.title}\n${playbook.description}`.toLowerCase().includes(query),
          )
          .map(({ id, title, description, variables }) => ({ id, title, description, variables }));
      }
      if (request.name === "get_playbook") {
        const matches = storedPlaybooks().filter((playbook) => playbook.id === args.playbookId);
        if (matches.length !== 1)
          throw new Error("Playbook not found or ID is ambiguous. Read playbooks again.");
        const playbook = matches[0];
        return playbook;
      }
      if (request.name === "get_agents") {
        if (args.query !== undefined && typeof args.query !== "string")
          throw new Error("Query must be text.");
        const query = String(args.query ?? "").toLowerCase();
        return storedAgents()
          .filter((agent) => agent.title.toLowerCase().includes(query))
          .map(({ id, title }) => ({ id, title }));
      }
      if (request.name === "get_agent") {
        const agent = storedAgents().find((agent) => agent.id === args.agentId);
        if (!agent) throw new Error("Agent not found. Read agents again.");
        return agent;
      }
      if (request.name === "delete_agent" || request.name === "delete_playbook") {
        await ensureActive();
        if (request.name === "delete_agent") {
          const id = requiredText(args.agentId, "Agent ID");
          const current = storedAgents();
          if (!current.some((agent) => agent.id === id))
            throw new Error("Agent not found. Read agents again.");
          const next = current.filter((agent) => agent.id !== id);
          fileStore.setItem(agentsStorageKey, JSON.stringify(next));
          setAgents(next);
          try {
            await fileStore.flush();
          } catch (error) {
            throw new Error(`Operation outcome uncertain: ${message(error)}`);
          }
          return { agentId: id, deleted: true };
        }
        const id = requiredText(args.playbookId, "Playbook ID");
        const current = storedPlaybooks();
        if (!current.some((playbook) => playbook.id === id))
          throw new Error("Playbook not found. Read playbooks again.");
        const next = current.filter((playbook) => playbook.id !== id);
        fileStore.setItem(playbookStorageKey, JSON.stringify(next));
        setPlaybooks(next);
        if (
          selectedPlaybookId === id &&
          playbookContent(playbookDraft) ===
            playbookContent(current.find((playbook) => playbook.id === id)!)
        ) {
          const selected = next[0] ?? newPlaybook();
          setSelectedPlaybookId(selected.id);
          setPlaybookDraft({ ...selected });
          setPlaybookError("");
          setPlaybookSaveNotice("");
        }
        try {
          await fileStore.flush();
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
        return { playbookId: id, deleted: true };
      }
      if (request.name === "create_agent" || request.name === "update_agent") {
        await ensureActive();
        const current = storedAgents();
        const original =
          request.name === "create_agent"
            ? newAgent()
            : current.find((agent) => agent.id === args.agentId);
        if (!original) throw new Error("Agent not found. Read agents again.");
        if (request.name === "update_agent" && Object.keys(args).length < 2)
          throw new Error("Provide at least one agent change.");
        const saved = agentMetadata(original, args);
        if ("modelConfig" in args && saved.modelConfig) {
          const configError = chatConfigurationError(
            saved.modelConfig.model,
            saved.modelConfig.effort,
            chatModels,
            modelsLoaded,
          );
          if (configError) throw new Error(configError);
        }
        const next =
          request.name === "create_agent"
            ? [...current, saved]
            : current.map((agent) => (agent.id === saved.id ? saved : agent));
        fileStore.setItem(agentsStorageKey, JSON.stringify(next));
        setAgents(next);
        try {
          await fileStore.flush();
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
        return saved;
      }
      if (request.name === "create_playbook" || request.name === "update_playbook") {
        await ensureActive();
        const current = storedPlaybooks();
        const matches = current.filter((playbook) => playbook.id === args.playbookId);
        const original =
          request.name === "create_playbook"
            ? newPlaybook()
            : matches.length === 1
              ? matches[0]
              : undefined;
        if (!original)
          throw new Error("Playbook not found or ID is ambiguous. Read playbooks again.");
        if (request.name === "update_playbook" && Object.keys(args).length < 2)
          throw new Error("Provide at least one playbook change.");
        const saved = playbookMetadata(original, args);
        const next =
          request.name === "create_playbook"
            ? [...current, saved]
            : current.map((playbook) => (playbook.id === saved.id ? saved : playbook));
        fileStore.setItem(playbookStorageKey, JSON.stringify(next));
        setPlaybooks(next);
        try {
          await fileStore.flush();
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
        return saved;
      }
      if (request.name === "get_github_notifications") return githubInbox.notificationsContext;
      const currentStatuses = () => loadTaskStatuses(request.repositoryRoot);
      if (
        request.name === "create_task_status" ||
        request.name === "update_task_status" ||
        request.name === "delete_task_status"
      ) {
        await ensureActive();
        const { settings, ...change } = taskStatusSettingsChange(
          currentStatuses(),
          request.name,
          args,
        );
        changeTaskStatusSettings(settings);
        try {
          await fileStore.flush();
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
        return { ...change, statuses: settings.statuses, defaultStatus: settings.defaultStatus };
      }
      if (request.name === "get_tasks") {
        const { statuses, defaultStatus } = currentStatuses();
        if (args.query !== undefined && typeof args.query !== "string")
          throw new Error("Query must be text.");
        if (args.status !== undefined && !statuses.some((status) => status.id === args.status))
          throw new Error("Invalid task status.");
        return {
          repositoryRoot: request.repositoryRoot,
          customFields,
          statuses,
          defaultStatus,
          tasks: searchTasks(tasksRef.current, String(args.query ?? ""), args.status).map(
            taskSummary,
          ),
        };
      }
      if (request.name === "get_task_execution") {
        const task = getTask(tasksRef.current, args.taskId);
        return { id: task.id, execution: snapshot(task) };
      }
      if (request.name === "get_task") {
        const task = getTaskByReference(tasksRef.current, args.taskId);
        return {
          ...taskSummary(task),
          agent: task.chatAgent ?? null,
          drawing: readTaskDrawing(task.drawing),
          comments: task.comments,
          assets: task.assets,
          chatMessages: task.chatMessages,
          model: task.chatModel,
          effort: task.chatEffort,
          mode: task.chatMode,
          worktree: task.worktree,
          queue: (chatQueuesRef.current[taskQueueKey(request.repositoryRoot, task.id)] ?? []).map(
            ({ id, body, mode, model, effort, pipeline }) => ({
              id,
              body,
              mode,
              model,
              effort,
              pipeline: pipeline ?? null,
            }),
          ),
          execution: {
            ...snapshot(task),
            progress: taskRunsRef.current[task.id]?.status ?? null,
            liveMessages: taskRunsRef.current[task.id]?.timeline ?? [],
            question: taskRunsRef.current[task.id]?.input ?? null,
            approval: taskRunsRef.current[task.id]?.approval ?? null,
          },
        };
      }
      if (request.name === "get_task_start_context") {
        const branches = await invoke<BranchRefs>("list_branch_refs");
        const { statuses, defaultStatus } = currentStatuses();
        return {
          branches: branches.refs,
          remoteBranches: branches.remoteRefs,
          customFields,
          statuses,
          defaultStatus,
          defaultLocation: taskLocationDefault,
          defaultBranchStart: loadDefaultBranchStart(request.repositoryRoot),
          newBranchPrefix: loadBranchPrefix(repositoryRef.current!.rootPath),
          defaultPlanMode: false,
          locations: ["workspace", "worktree", "existing"],
          startKinds: ["workspace", "branch", "remote", "existing"],
        };
      }
      if (request.name === "create_task" || request.name === "add_task") {
        const title = requiredText(args.title, "Title", 500);
        if ("newBranchName" in args)
          await invoke("validate_new_task_branch", {
            name: requiredText(args.newBranchName, "New branch name", 500),
          });
        const configRequested = ["location", "startPoint", "newBranchName"].some(
          (key) => key in args,
        );
        const branches = configRequested ? await invoke<BranchRefs>("list_branch_refs") : null;
        const initial = newRepositoryTask(null, taskStatuses.defaultStatus, {
          title,
          description: "",
        });
        const next = await commit((current) => {
          const settings = currentStatuses();
          const configured =
            "agentId" in args
              ? {
                  ...initial,
                  chatAgent: null,
                  chatModel: chatDefaults[initial.chatMode].model,
                  chatEffort: chatDefaults[initial.chatMode].effort,
                }
              : initial;
          const task = taskExecutionConfig(
            { ...configured, ...taskStatusFields(settings.defaultStatus) },
            args,
            branches?.refs ?? [],
            branches?.remoteRefs ?? [],
            loadDefaultBranchStart(request.repositoryRoot),
          );
          return taskMetadata(
            [...current, task],
            task,
            args,
            customFields,
            storedAgents(),
            settings,
          );
        });
        return taskSummary(getTask(next, initial.id));
      }
      if (request.name === "update_task") {
        const task = getTask(tasksRef.current, args.taskId);
        if (Object.keys(args).length < 2) throw new Error("Provide at least one task change.");
        if ("newBranchName" in args)
          await invoke("validate_new_task_branch", {
            name: requiredText(args.newBranchName, "New branch name", 500),
          });
        const configRequested = ["location", "startPoint", "newBranchName"].some(
          (key) => key in args,
        );
        const branches = configRequested ? await invoke<BranchRefs>("list_branch_refs") : null;
        const next = await commit((current) => {
          const original = getTask(current, task.id);
          if (
            configRequested &&
            !taskStartEditable(original, taskStartingRef.current.has(original.id))
          )
            throw new Error("The task start cannot be changed.");
          const configured = taskExecutionConfig(
            original,
            args,
            branches?.refs ?? [],
            branches?.remoteRefs ?? [],
            loadDefaultBranchStart(request.repositoryRoot),
          );
          const updated = taskMetadata(
            current.map((entry) => (entry.id === original.id ? configured : entry)),
            configured,
            args,
            customFields,
            storedAgents(),
            currentStatuses(),
          );
          if (
            JSON.stringify(original.chatAgent ?? null) !==
            JSON.stringify(getTask(updated, task.id).chatAgent ?? null)
          ) {
            const key = taskQueueKey(request.repositoryRoot, task.id);
            if (
              taskRunsRef.current[task.id] ||
              taskStartingRef.current.has(task.id) ||
              queueBusyRef.current.has(key) ||
              chatQueuesRef.current[key]?.length
            )
              throw new Error(
                "Task is running or has queued prompts. Finish or stop its work and clear its queue before changing the agent role.",
              );
          }
          return updated;
        });
        return taskSummary(getTask(next, task.id));
      }
      if (request.name === "update_task_comment") {
        const task = getTask(tasksRef.current, args.taskId);
        const comment = task.comments.find((entry) => entry.id === args.commentId);
        if (!comment || comment.author !== "agent")
          throw new Error("Only existing agent comments can be updated.");
        const updated = { ...comment, body: requiredText(args.body, "Comment", 5000) };
        await commit((current) =>
          current.map((entry) =>
            entry.id === task.id
              ? {
                  ...entry,
                  comments: entry.comments.map((item) => (item.id === comment.id ? updated : item)),
                }
              : entry,
          ),
        );
        return updated;
      }
      if (request.name === "add_task_comment") {
        const task = getTask(tasksRef.current, args.taskId);
        const comment: TaskComment = {
          id: crypto.randomUUID(),
          author: "agent",
          body: requiredText(args.body, "Comment", 5000),
          createdAt: Date.now(),
        };
        await commit((current) =>
          current.map((entry) =>
            entry.id === task.id ? { ...entry, comments: [...entry.comments, comment] } : entry,
          ),
        );
        return comment;
      }
      if (request.name === "delete_task") {
        const task = getTask(tasksRef.current, args.taskId);
        const ids = taskSubtreeIds(tasksRef.current, [task.id]);
        if ([...ids].some((id) => taskRunsRef.current[id] || taskStartingRef.current.has(id)))
          throw new Error("A task or subtask is running. Stop it before deleting.");
        if (confirmation) throw new Error("Finish the open confirmation first.");
        return new Promise<unknown>((resolve, reject) => {
          taskControlConfirmationRef.current = () =>
            resolve({ deleted: false, reason: "Deletion cancelled" });
          setConfirmation({
            title: `Delete ${ids.size} task${ids.size === 1 ? "" : "s"}?`,
            description:
              "The saved plans, images, task chats, and any associated Git worktrees will be deleted, including uncommitted worktree changes. Git branches will remain. This cannot be undone.",
            actionLabel: "Delete",
            cancel: () => {
              taskControlConfirmationRef.current = null;
              resolve({ deleted: false, reason: "Deletion declined" });
            },
            action: () => {
              void (async () => {
                try {
                  await ensureActive();
                  if (
                    [...ids].some(
                      (id) => taskRunsRef.current[id] || taskStartingRef.current.has(id),
                    )
                  )
                    throw new Error("Task is now running.");
                  const deleted = await deleteTasks(ids);
                  if (!deleted)
                    throw new Error(
                      "Operation outcome uncertain: deletion failed; inspect the task and worktree before retrying.",
                    );
                  resolve({ deleted, taskIds: [...ids] });
                } catch (error) {
                  reject(error);
                } finally {
                  taskControlConfirmationRef.current = null;
                }
              })();
            },
          });
        });
      }
      if (request.name === "handoff_task_agent") {
        await ensureActive();
        if (!request.callerTaskId) throw new Error("Handoff requires a running task agent.");
        const task = getTask(tasksRef.current, request.callerTaskId);
        const activeRun = taskRunsRef.current[task.id];
        const key = taskQueueKey(request.repositoryRoot, task.id);
        if (!comparison || !review || taskDeletionBusyRef.current || taskGitAction)
          throw new Error("Wait for the repository operation to finish.");
        if (
          !activeRun ||
          activeRun.input ||
          activeRun.approval ||
          taskStartingRef.current.has(task.id)
        )
          throw new Error("The calling task must have an active turn without pending human input.");
        if (
          pausedQueueKeysRef.current.has(key) ||
          queueBusyRef.current.has(key) ||
          chatQueuesRef.current[key]?.length
        )
          throw new Error("Finish or clear the existing queue before requesting a handoff.");
        if (task.location === "worktree" && !task.worktree)
          throw new Error("The calling task worktree is not ready.");
        const agentId = requiredText(args.agentId, "Agent ID");
        const agent = storedAgents().find((entry) => entry.id === agentId);
        if (!agent || agent.id === task.chatAgent?.id)
          throw new Error("Choose a different existing agent role.");
        const prompt = requiredText(args.prompt, "Prompt");
        const item = handoffQueueItem(task, agent, prompt, request.operationId, activeRun);
        const configError = chatConfigurationError(
          item.model,
          item.effort,
          chatModels,
          modelsLoaded,
        );
        if (configError) throw new Error(configError);
        setQueuePaused(key, true);
        savePipelineRun(key, newPipelineRun(task.id, request.operationId, [item]));
        changeQueue(key, (items) => [...items, item]);
        try {
          await fileStore.flush();
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
        await ensureActive();
        if (taskRunsRef.current[task.id]?.messageId !== activeRun.messageId)
          throw new Error(
            "The originating turn ended while saving; inspect the paused handoff before continuing.",
          );
        setQueuePaused(key, false);
        return {
          taskId: task.id,
          runId: request.operationId,
          messageId: item.id,
          status: "queued",
        };
      }
      if (request.name === "start_task_run" || request.name === "run_task_playbook") {
        let task = getTask(tasksRef.current, args.taskId);
        const coordinationPath = request.callerTaskId
          ? (taskRunsRef.current[request.callerTaskId]?.coordinationPath ?? [request.callerTaskId])
          : [];
        if (coordinationPath.includes(task.id))
          throw new Error(
            "Cannot dispatch work to this task: it would create a task coordination cycle.",
          );
        const playbook =
          request.name === "run_task_playbook"
            ? storedPlaybooks().find((entry) => entry.id === args.playbookId)
            : undefined;
        if (request.name === "run_task_playbook" && !playbook)
          throw new Error("Playbook not found. Read playbooks again.");
        const prompt = requiredText(
          playbook ? preparePlaybookPrompt(playbook, args.values).prompt : args.prompt,
          "Prompt",
        );
        if (args.mode !== undefined && args.mode !== "default" && args.mode !== "plan")
          throw new Error("Invalid task chat mode.");
        if (args.startPoint !== undefined) {
          if (
            task.location !== "worktree" ||
            !taskStartEditable(task, taskStartingRef.current.has(task.id))
          )
            throw new Error("The existing task start cannot be changed.");
          const branches = await invoke<BranchRefs>("list_branch_refs");
          const worktreeStart = taskStartPoint(args.startPoint, branches.refs, branches.remoteRefs);
          await commit((current) => {
            const fresh = getTask(current, task.id);
            if (!taskStartEditable(fresh, taskStartingRef.current.has(fresh.id)))
              throw new Error("Task has already started.");
            return current.map((entry) =>
              entry.id === task.id ? { ...entry, worktreeStart } : entry,
            );
          });
          task = getTask(tasksRef.current, task.id);
        }
        if (
          task.location === "worktree" &&
          !task.worktree &&
          !taskStartSelected(task.worktreeStart)
        )
          throw new Error("Choose a worktree start point explicitly before starting this task.");
        await ensureActive();
        task = getTask(tasksRef.current, task.id);
        if (
          task.location === "worktree" &&
          !task.worktree &&
          task.worktreeStart?.kind !== "existing"
        ) {
          const newBranchName = taskNewBranchName(
            task,
            loadBranchPrefix(request.repositoryRoot),
            true,
          );
          if (task.newBranchName !== newBranchName)
            await commit((current) =>
              current.map((entry) => (entry.id === task.id ? { ...entry, newBranchName } : entry)),
            );
          task = getTask(tasksRef.current, task.id);
        }
        const key = taskQueueKey(request.repositoryRoot, task.id);
        const item: QueuedChatMessage = {
          id: request.operationId,
          body: prompt,
          coordinationPath: [...coordinationPath, task.id],
          context: { mode: "auto", attachments: [] },
          selection: null,
          mode: (args.mode as AiChatMode) ?? task.chatMode,
          model: task.chatModel,
          effort: task.chatEffort,
          playbook: playbook ? { id: playbook.id, title: playbook.title } : undefined,
        };
        const wasPaused = pausedQueueKeysRef.current.has(key);
        // Keep uncertain or cancelled submissions from dispatching when another turn completes.
        setQueuePaused(key, true);
        if (
          !task.chatMessages.some((message) => message.id === item.id) &&
          !(chatQueuesRef.current[key] ?? []).some((message) => message.id === item.id)
        )
          changeQueue(key, (items) => [...items, item]);
        try {
          await fileStore.flush();
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
        await ensureActive();
        if (!wasPaused) {
          setQueuePaused(key, false);
          queueDispatchRef.current(key);
        }
        return {
          taskId: task.id,
          messageId: item.id,
          status: "queued",
          paused: pausedQueueKeysRef.current.has(key),
          ...(playbook ? { playbook: { id: playbook.id, title: playbook.title } } : {}),
        };
      }
      if (request.name === "update_task_queue") {
        const task = getTask(tasksRef.current, args.taskId);
        if (args.paused !== undefined && typeof args.paused !== "boolean")
          throw new Error("Paused must be a boolean.");
        if (
          args.removeMessageIds !== undefined &&
          (!Array.isArray(args.removeMessageIds) ||
            args.removeMessageIds.length > 100 ||
            args.removeMessageIds.some((id) => typeof id !== "string" || !id))
        )
          throw new Error("Provide up to 100 queued message IDs.");
        if (args.paused === undefined && args.removeMessageIds === undefined)
          throw new Error("Provide a queue change.");
        const key = taskQueueKey(request.repositoryRoot, task.id);
        const removed = (args.removeMessageIds ?? []) as string[];
        if (
          removed.some((id) => !(chatQueuesRef.current[key] ?? []).some((item) => item.id === id))
        )
          throw new Error("Queued message not found. Read the task again.");
        await ensureActive();
        const wasPaused = pausedQueueKeysRef.current.has(key);
        setQueuePaused(key, true);
        for (const id of removed) removeQueued(key, id, true);
        try {
          await fileStore.flush();
        } catch (error) {
          throw new Error(`Operation outcome uncertain: ${message(error)}`);
        }
        await ensureActive();
        const paused = (args.paused as boolean | undefined) ?? wasPaused;
        setQueuePaused(key, paused);
        if (!paused) queueDispatchRef.current(key);
        return {
          taskId: task.id,
          queuePaused: paused,
          queuedMessageIds: (chatQueuesRef.current[key] ?? []).map((item) => item.id),
        };
      }
      if (request.name === "stop_task_run") {
        const task = getTask(tasksRef.current, args.taskId);
        const run = taskRunsRef.current[task.id];
        if (!run && taskStartingRef.current.has(task.id))
          throw new Error("Task is still starting. Retry stop once its run is accepted.");
        await ensureActive();
        setQueuePaused(taskQueueKey(request.repositoryRoot, task.id), true);
        const stillRunning = !!run && taskRunsRef.current[task.id]?.messageId === run.messageId;
        if (stillRunning) await stopTaskRun(task.id);
        await fileStore.flush();
        return { taskId: task.id, cancellationRequested: stillRunning, queuePaused: true };
      }
      throw new Error("Unknown task control tool.");
    },
  });
  const confirmDeleteTasks = (ids: Set<string>) => {
    if (!ids.size) return;
    setConfirmation({
      title: `Delete ${ids.size} task${ids.size === 1 ? "" : "s"}?`,
      description:
        "The saved plans, images, task chats, and any associated Git worktrees will be deleted, including uncommitted worktree changes. Git branches will remain. This cannot be undone.",
      actionLabel: "Delete",
      action: () => {
        void deleteTasks(ids);
      },
    });
  };
  const openTaskFolder = (terminal: boolean) => {
    if (!selectedTask) return;
    setBoardFolderError("");
    void invoke("open_task_folder", {
      taskId: selectedTask.worktree ? selectedTask.id : null,
      terminal,
    }).catch((reason) => setBoardFolderError(message(reason)));
  };
  const confirmArchiveTasks = async (
    candidates: RepositoryTask[],
    column?: { status: TaskBoardStatus; label: string },
  ) => {
    const root = repositoryRef.current?.rootPath;
    if (!root || !candidates.length || taskArchiveBusy || taskDeletionBusyRef.current) return;
    type ArchiveResult = {
      eligible: string[];
      skipped: Record<string, string>;
      saved: { value: string; revision: number } | null;
    };
    const report = (summary: string, skipped: Record<string, string>) => {
      if (repositoryRef.current?.rootPath !== root) return;
      setTaskArchiveReport({
        root,
        summary,
        skipped: candidates.flatMap((task) =>
          skipped[task.id]
            ? [{ taskId: task.id, reason: `${task.title}: ${skipped[task.id]}` }]
            : [],
        ),
      });
    };
    const run = async (ids: string[], preview: boolean) => {
      const skipped: Record<string, string> = {};
      const taskIds = ids.filter((id) => {
        if (taskRunsRef.current[id] || taskStartingRef.current.has(id))
          skipped[id] = "Task is running.";
        else if (chatQueuesRef.current[taskQueueKey(root, id)]?.length)
          skipped[id] = "Task has queued messages.";
        return !skipped[id];
      });
      if (!taskIds.length) return { eligible: [], skipped, saved: null };
      await fileStore.flush();
      const result = await invoke<ArchiveResult>("archive_tasks", {
        repositoryRoot: root,
        taskIds,
        columnStatus: column?.status,
        preview,
      });
      return { ...result, skipped: { ...skipped, ...result.skipped } };
    };
    const apply = async (eligible: string[], skipped: Record<string, string>) => {
      if (repositoryRef.current?.rootPath !== root || taskDeletionBusyRef.current) return;
      taskDeletionBusyRef.current = true;
      setTaskArchiveBusy(true);
      try {
        const result = await run(eligible, false);
        if (result.saved) fileStore.acceptRepositoryTasks(taskStorageKey(root), result.saved);
        if (
          repositoryRef.current?.rootPath === root &&
          selectedTaskId &&
          result.eligible.includes(selectedTaskId)
        ) {
          setSelectedTaskId(null);
          setBoardDrawerOpen(false);
        }
        report(`Archived ${result.eligible.length} of ${candidates.length} tasks.`, {
          ...skipped,
          ...result.skipped,
        });
      } catch (reason) {
        report(`Could not finish archiving: ${message(reason)}`, skipped);
      } finally {
        taskDeletionBusyRef.current = false;
        setTaskArchiveBusy(false);
      }
    };
    setTaskArchiveBusy(true);
    try {
      const { eligible, skipped } = await run(
        candidates.map((task) => task.id),
        true,
      );
      if (repositoryRef.current?.rootPath !== root) return;
      if (!eligible.length) {
        report("No tasks can be archived.", skipped);
        return;
      }
      const scope = column ? ` in ${column.label}` : "";
      const skippedCount = candidates.length - eligible.length;
      setConfirmation({
        title: `Archive ${eligible.length === 1 ? "1 task" : `${eligible.length} tasks`}${scope}?`,
        description: `Task history and attachments stay in the read-only archive. Local task worktrees and ignored files inside them are removed; Git branches stay. Archived tasks cannot be reopened.${skippedCount ? `\n\n${skippedCount} unavailable ${skippedCount === 1 ? "task will" : "tasks will"} be skipped.` : ""}`,
        actionLabel: eligible.length === 1 ? "Archive task" : "Archive tasks",
        action: () => {
          void apply(eligible, skipped);
        },
      });
    } catch (reason) {
      report(`Could not check tasks: ${message(reason)}`, {});
    } finally {
      setTaskArchiveBusy(false);
    }
  };
  const renderArchiveTaskOption = (task: RepositoryTask) => (
    <DropdownMenuItem
      disabled={taskArchiveBusy}
      onClick={() => {
        void confirmArchiveTasks([task]);
      }}
    >
      <Archive size={14} /> Archive task
    </DropdownMenuItem>
  );
  const renderTaskOptions = (task: RepositoryTask) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Options for ${task.title}`}
        title="Task options"
        className="grid size-6 shrink-0 place-items-center rounded text-[#7C9B88] hover:bg-[#294536]"
      >
        <Ellipsis size={14} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem onClick={() => openBoardTask(task, "detail")}>
          <Pencil size={14} /> Edit task
        </DropdownMenuItem>
        {taskView === "kanban" && (
          <DropdownMenuItem
            onClick={() => {
              setBoardAddingSubtaskId(task.id);
              setNewTaskDrafts((current) => ({ ...current, [task.id]: "" }));
            }}
          >
            <Plus size={14} /> Add subtask
          </DropdownMenuItem>
        )}
        <DropdownMenuGroup>
          <DropdownMenuLabel>Status</DropdownMenuLabel>
          {boardStatusColumns.map(({ id, label }) => (
            <DropdownMenuItem key={id} onClick={() => setTaskStatus(task.id, id)}>
              {label}
              {taskBoardStatus(task) === id && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuGroup>
          <DropdownMenuLabel>Color</DropdownMenuLabel>
          {taskColors.map((item) => (
            <DropdownMenuItem
              key={item.value}
              onClick={() => updateTask(task.id, (current) => ({ ...current, color: item.value }))}
            >
              <span
                className={`task-color-dot ${item.value === "clear" ? "task-color-dot-clear" : ""}`}
                style={{ backgroundColor: item.color }}
              />
              {item.label}
              {task.color === item.value && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {renderArchiveTaskOption(task)}
        <DropdownMenuItem
          variant="destructive"
          disabled={protectedTaskIds.has(task.id)}
          onClick={() => confirmDeleteTasks(taskSubtreeIds(tasks, [task.id]))}
        >
          <Trash2 size={14} /> Delete task
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const endTaskDrag = (event: DragEndEvent) => {
    const { source, target, position } = event.operation;
    if (event.canceled || !source || !target) return;
    const task = tasks.find((item) => item.id === String(source.id));
    const overId = isSortable(source) ? visibleTasks[source.index]?.id : null;
    const targetTask = tasks.find(
      (item) => item.id === (source.id === target.id ? overId : String(target.id)),
    );
    const status = String(target.id).startsWith("board-status:")
      ? String(target.id).slice("board-status:".length)
      : targetTask
        ? taskBoardStatus(targetTask)
        : null;
    if (!task || !boardStatusColumns.some((column) => column.id === status)) return;
    if (taskBoardStatus(task) !== status) {
      setTaskStatus(task.id, status as TaskBoardStatus);
      if (targetTask)
        setTasks((current) => moveTaskWithinStatus(current, task.id, targetTask.id, "before"));
      return;
    }
    if (!targetTask) return;
    const horizontalOffset = position.current.x - position.initial.x;
    if (Math.abs(horizontalOffset) >= 14) {
      setTasks((current) =>
        moveTaskProjected(
          current,
          task.id,
          current.findIndex((item) => item.id === targetTask.id),
          horizontalOffset,
        ),
      );
    } else {
      const dropPosition =
        visibleTasks.findIndex((item) => item.id === task.id) <
        visibleTasks.findIndex((item) => item.id === targetTask.id)
          ? "after"
          : "before";
      setTasks((current) => moveTaskWithinStatus(current, task.id, targetTask.id, dropPosition));
    }
  };
  const boardDragTarget = ({ source, target, position }: DragEndEvent["operation"]) => {
    if (!source || !target) return null;
    const sourceTask = tasks.find((task) => task.id === String(source.id));
    if (!sourceTask) return null;
    if (source.id === target.id)
      return { status: taskBoardStatus(sourceTask), taskId: null, position: "after" as const };
    let targetTask = tasks.find((task) => task.id === String(target.id));
    const group = filteredBoardGroups.find((group) => group.key === target.id);
    const status = group?.status ?? (targetTask ? taskBoardStatus(targetTask) : null);
    if (!status) return null;
    let dropPosition: "before" | "after" = "before";
    if (group) {
      const siblings = group.tasks.filter(
        (task) => task.id !== sourceTask.id && task.parentId === sourceTask.parentId,
      );
      const next = siblings.find((task) => {
        const rect = source.manager?.registry.droppables
          .get(task.id)
          ?.element?.getBoundingClientRect();
        return rect && position.current.y < rect.top + rect.height / 2;
      });
      targetTask = next ?? siblings[siblings.length - 1];
      dropPosition = next ? "before" : "after";
    } else {
      const rect = target.element?.getBoundingClientRect();
      if (rect && position.current.y > rect.top + rect.height / 2) dropPosition = "after";
    }
    return {
      status,
      taskId: targetTask?.parentId === sourceTask.parentId ? targetTask.id : null,
      position: dropPosition,
    };
  };
  const previewBoardDrag = (event: DragMoveEvent | DragOverEvent) => {
    const next = boardDragTarget(event.operation);
    setBoardDropTarget((current) =>
      current?.status === next?.status &&
      current?.taskId === next?.taskId &&
      current?.position === next?.position
        ? current
        : next,
    );
  };
  const overBoardDrag = (event: DragOverEvent) => {
    const { source, target } = event.operation;
    // React owns card parents; let dnd-kit preview sorting only within the same column.
    if (isSortable(source) && isSortable(target) && source.group !== target.group)
      event.preventDefault();
    previewBoardDrag(event);
  };
  // Commit only on drop; hover updates remount cards and persist intermediate statuses.
  const endBoardDrag = (event: DragEndEvent) => {
    const { source, target } = event.operation;
    setBoardDropTarget(null);
    if (event.canceled || !source || !target) return;
    if (source.id === target.id) {
      if (
        !isSortable(source) ||
        (source.index === source.initialIndex && source.group === source.initialGroup)
      )
        return;
      const group = boardGroups.find((item) => item.key === source.group);
      if (!group) return;
      const status = group.status;
      if (tasks.find((task) => task.id === String(source.id) && taskBoardStatus(task) !== status))
        setTaskStatus(String(source.id), status);
      setTasks((current) =>
        moveTaskToBoardIndex(current, String(source.id), { status }, source.index, filteredTaskIds),
      );
      return;
    }
    const destination = boardDragTarget(event.operation);
    const sourceTask = tasks.find((task) => task.id === String(source.id));
    if (!sourceTask || !destination) return;
    if (taskBoardStatus(sourceTask) !== destination.status)
      setTaskStatus(sourceTask.id, destination.status);
    const { taskId, position } = destination;
    if (taskId)
      setTasks((current) => moveTaskWithinStatus(current, sourceTask.id, taskId, position));
  };

  const TaskHeading = inlineTaskMode ? "h2" : DialogTitle;
  const taskDetailContent = (
    <Tabs.Root
      value={boardTab}
      onValueChange={(value) => {
        const tab = value as BoardTab;
        setBoardTab(tab);
        if (repository && selectedTask) saveBoardTab(repository.rootPath, selectedTask.id, tab);
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <header className={`task-modal-toolbar ${inlineTaskMode ? "task-inline-toolbar" : ""}`}>
        <div className="task-modal-heading">
          <TaskHeading className="task-modal-title" title={selectedTask?.title}>
            <span className="task-modal-title-text">
              {selectedTask?.title ?? (inlineTaskMode ? "Select a task" : "Task")}
            </span>
            <TaskNumber number={selectedTask?.number} />
          </TaskHeading>
          <Tabs.List className="task-modal-tabs" aria-label="Task panels">
            <Tabs.Tab value="detail" className="task-board-modal-tab">
              Detail
            </Tabs.Tab>
            <Tabs.Tab value="draw" className="task-board-modal-tab">
              Draw
            </Tabs.Tab>
            {showSandboxTab && (
              <Tabs.Tab value="sandbox" className="task-board-modal-tab">
                Sandbox
              </Tabs.Tab>
            )}
            {browserSupported && (
              <Tabs.Tab value="browser" className="task-board-modal-tab">
                Browser
              </Tabs.Tab>
            )}
            <Tabs.Tab value="changes" className="task-board-modal-tab">
              Changes
              {selectedTaskHasPendingChanges && (
                <span
                  className="ml-1 inline-block size-1.5 rounded-full bg-[#FFD28A]"
                  aria-label="Uncommitted changes"
                />
              )}
            </Tabs.Tab>
          </Tabs.List>
        </div>
        <div className="task-modal-actions">
          {boardMode && (inlineTaskMode || boardDrawerOpen) && taskGitToolbar}
          <span className="task-modal-toolbar-divider" aria-hidden="true" />
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!selectedTask}
              aria-label={selectedTask?.worktree ? "Open task folder" : "Open repository folder"}
              title="Open folder"
              className="task-modal-icon"
            >
              <FolderOpen size={17} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => openTaskFolder(false)}>
                <FolderOpen size={14} /> Open in Finder
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openTaskFolder(true)}>
                <Terminal size={14} /> Open in Terminal
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!selectedTask}
              className="task-modal-icon"
              aria-label="Task actions"
              title="Task actions"
            >
              <Ellipsis size={18} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => setZenMode(true)}>
                <Maximize2 size={14} /> Enter Zen Mode
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={
                  (!selectedTask?.chatMessages.length &&
                    !(activeQueueKey && chatQueues[activeQueueKey]?.length)) ||
                  !!selectedTaskRun
                }
                onClick={() => {
                  if (selectedTask) clearTaskChat(selectedTask);
                }}
              >
                <RotateCcw size={14} /> Clear conversation
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={!selectedTask?.comments.length}
                onClick={() => {
                  if (selectedTask) confirmClearTaskComments(selectedTask);
                }}
              >
                <Trash2 size={14} /> Clear comments
              </DropdownMenuItem>
              {sandboxSupported && (
                <DropdownMenuItem
                  variant="destructive"
                  disabled={!selectedTask?.sandboxHtml}
                  onClick={() => {
                    if (selectedTask) confirmClearTaskSandbox(selectedTask);
                  }}
                >
                  <Trash2 size={14} /> Clear sandbox
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              {selectedTask && renderArchiveTaskOption(selectedTask)}
              <DropdownMenuItem
                variant="destructive"
                disabled={!selectedTask || protectedTaskIds.has(selectedTask.id)}
                onClick={() => {
                  if (selectedTask) confirmDeleteTasks(taskSubtreeIds(tasks, [selectedTask.id]));
                }}
              >
                <Trash2 size={14} /> Delete task
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {!inlineTaskMode && (
            <DialogClose aria-label="Close task modal" title="Close" className="task-modal-icon">
              <X size={17} />
            </DialogClose>
          )}
        </div>
      </header>
      {boardFolderError && (
        <p role="alert" className="border-b border-[#482631] px-4 py-2 text-xs text-[#FB7185]">
          {boardFolderError}
        </p>
      )}
      <div
        className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]"
        style={
          inlineTaskMode
            ? { gridTemplateColumns: `minmax(0, 1fr) ${taskColumns.changes}px` }
            : undefined
        }
      >
        <div className="relative flex min-h-0 min-w-0 flex-col" aria-label="Task panels">
          {/* Preserve iframe viewport sizes; inactive panels remain inert and visually hidden. */}
          <Tabs.Panel value="detail" keepMounted hidden={false} className="task-board-modal-panel">
            <div
              ref={setBoardDetailHost}
              className="task-board-detail-host flex h-full min-h-0 flex-col"
            />
          </Tabs.Panel>
          <Tabs.Panel value="draw" keepMounted hidden={false} className="task-board-modal-panel">
            <div ref={setBoardDrawHost} className="flex h-full min-h-0 flex-col" />
          </Tabs.Panel>
          {showSandboxTab && (
            <Tabs.Panel
              value="sandbox"
              keepMounted
              hidden={false}
              className="task-board-modal-panel"
            >
              <div ref={setBoardSandboxHost} className="flex h-full min-h-0 flex-col" />
            </Tabs.Panel>
          )}
          {browserSupported && (
            <Tabs.Panel
              value="browser"
              keepMounted
              hidden={false}
              className="task-board-modal-panel"
            >
              <div ref={setBoardBrowserHost} className="flex h-full min-h-0 flex-col" />
            </Tabs.Panel>
          )}
          <Tabs.Panel value="changes" keepMounted hidden={false} className="task-board-modal-panel">
            <div ref={setBoardChangesHost} className="flex h-full min-h-0 flex-col" />
          </Tabs.Panel>
          {inlineTaskMode && (
            <button
              type="button"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize Details and Agent columns"
              aria-valuenow={Math.round((taskColumns.changes / taskGridWidth) * 100)}
              aria-valuetext={`${Math.round(taskColumns.changes)} pixels`}
              onPointerDown={(event) => startTaskResizing("changes", event)}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                  event.preventDefault();
                  adjustTaskDivider("changes", event.key === "ArrowRight" ? 16 : -16);
                }
              }}
              className="sidebar-resize-handle right-[-4px]"
            />
          )}
        </div>
        <div
          ref={setBoardChatHost}
          className="flex min-h-0 min-w-0 flex-col"
          aria-label="Task chat"
        />
      </div>
    </Tabs.Root>
  );

  const workspaceErrorBanner = error && (
    <div
      role="alert"
      className="ios-error-banner flex min-h-12 shrink-0 items-center gap-3 border-b border-[#482631] bg-[#25151b] px-4 py-2 text-sm font-medium text-[#FB7185]"
    >
      <CircleAlert size={16} className="shrink-0" />
      <span className="min-w-0 flex-1 break-words">{error}</span>
      <button type="button" onClick={() => setError("")} className="ml-4 text-[#fb7185]">
        Dismiss
      </button>
    </div>
  );
  const boardTaskDialogOpen =
    boardMode && !inlineTaskMode && boardDrawerOpen && !settingsOpen && !!selectedTask;
  const notificationErrorBanner = notificationError && (
    <div
      role="alert"
      className="ios-error-banner flex min-h-12 shrink-0 items-center gap-3 border-t border-[#482631] bg-[#25151b] px-4 py-2 text-sm font-medium text-[#FB7185]"
    >
      <CircleAlert size={16} className="shrink-0" />
      <span className="min-w-0 flex-1 break-words">{notificationError}</span>
      <button
        type="button"
        onClick={() => setNotificationError("")}
        className="ml-4 text-[#fb7185]"
      >
        Dismiss
      </button>
    </div>
  );

  return (
    <TooltipProvider>
      <main className="ios-app flex h-screen min-h-0 flex-col overflow-hidden bg-[#050807] text-[#E8FFF0]">
        <header
          ref={attachNavigationDrag}
          style={
            zenMode && repository && !settingsOpen && !memoryMode ? { display: "none" } : undefined
          }
          data-tauri-drag-region
          className="ios-navigation-bar relative flex shrink-0 items-center justify-end border-b border-[#294536] px-3"
        >
          <WindowRepositoryTitle repository={repository} />
          {!settingsOpen && repository && (
            <div className="workspace-mode-switch" role="group" aria-label="Workspace mode">
              {workspaceNavigation.order
                .filter((mode) => mode !== "feed" || feedEnabled)
                .map((mode) => {
                  const shortcut = mode === "feed" ? undefined : workspaceModes.indexOf(mode) + 1;
                  const Icon =
                    mode === "workspace"
                      ? GitCompareArrows
                      : mode === "memory"
                        ? FileText
                        : ListTodo;
                  const running =
                    mode === "workspace"
                      ? aiChatRunning
                      : mode === "tasks" && Object.keys(taskRuns).length > 0;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => selectWorkspaceMode(mode)}
                      aria-pressed={workspaceMode === mode}
                      aria-keyshortcuts={
                        shortcut ? `Meta+${shortcut} Control+${shortcut}` : undefined
                      }
                      className="workspace-mode-button"
                      title={
                        shortcut
                          ? `${workspaceLabels[mode]} (⌘${shortcut} / Ctrl+${shortcut})`
                          : undefined
                      }
                    >
                      {running ? (
                        <LoaderCircle size={14} className="animate-spin" />
                      ) : (
                        <Icon size={14} />
                      )}{" "}
                      {workspaceLabels[mode]}
                    </button>
                  );
                })}
            </div>
          )}
          <div className="ios-nav-actions relative flex shrink-0 items-center justify-end gap-1">
            {repository && taskStorageRoot === repository.rootPath && (
              <>
                <SpotlightSearch
                  key={repository.rootPath}
                  repositoryRoot={repository.rootPath}
                  repositoryName={repository.name}
                  tasks={tasks}
                  review={review}
                  onOpening={() => {
                    window.dispatchEvent(new Event("flush-task-fields"));
                  }}
                  onNavigate={openSearchDocument}
                />
                <span aria-hidden className="ios-nav-divider" />
              </>
            )}
            <AudioRecordings
              repositoryRoot={repository?.rootPath}
              onOpenSettings={() => {
                void openSettings("meeting-notes", true);
              }}
            />
            {!settingsOpen && (
              <>
                <span aria-hidden className="ios-nav-divider" />
                <GitHubInbox
                  github={githubInbox}
                  onSettings={() => {
                    void openSettings("github");
                  }}
                />
                <span aria-hidden className="ios-nav-divider" />
                <PromptScheduler
                  key={repository?.rootPath ?? "no-repository"}
                  scheduler={promptScheduler}
                  tasks={tasks}
                  onOpenTask={(task) => {
                    selectWorkspaceMode("tasks");
                    if (taskView !== "list") openBoardTask(task);
                    else selectTask(task);
                  }}
                />
              </>
            )}
            {!settingsOpen && (
              <>
                <span aria-hidden className="ios-nav-divider" />
                {!runCommand ? (
                  <Popover
                    open={runCommandPromptOpen}
                    onOpenChange={(open) => {
                      setRunCommandPromptOpen(open);
                      if (open) setRunCommandDraft(runCommand);
                    }}
                  >
                    <PopoverTrigger
                      disabled={!repository}
                      className="top-button"
                      aria-label="Configure Run command"
                      title={
                        repository ? "Configure Run command" : "Open a repository to configure Run"
                      }
                    >
                      <Play size={14} fill="currentColor" /> Run
                    </PopoverTrigger>
                    <PopoverContent
                      align="end"
                      className="w-80 border border-[#294536] bg-[#111A15] p-3"
                    >
                      <PopoverTitle className="font-semibold text-[#E8FFF0]">
                        Run command
                      </PopoverTitle>
                      <p className="mt-1 text-xs text-[#7C9B88]">Runs from the repository root.</p>
                      <form
                        className="mt-3"
                        onSubmit={(event) => {
                          event.preventDefault();
                          saveAndRunCommand();
                        }}
                      >
                        <Input
                          autoFocus
                          value={runCommandDraft}
                          onChange={(event) => setRunCommandDraft(event.currentTarget.value)}
                          placeholder="npm test"
                          className="h-8 w-full rounded border border-[#294536] bg-[#050807] px-2 text-[#E8FFF0] outline-none placeholder:text-[#7C9B88] focus:border-[#A3FF12]"
                        />
                        <div className="mt-3 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setRunCommandPromptOpen(false)}
                            className="quiet-button"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={!runCommandDraft.trim()}
                            className="accent-button"
                          >
                            <Play size={13} fill="currentColor" /> Save & Run
                          </button>
                        </div>
                      </form>
                    </PopoverContent>
                  </Popover>
                ) : (
                  <Button
                    type="button"
                    onClick={() => {
                      if (runStatus === "idle") void startRepositoryRun();
                      else setRunOutputOpen(true);
                    }}
                    className="top-button"
                    aria-label={runStatus === "idle" ? "Run" : "Open Run output"}
                    title={runStatus === "idle" ? "Run" : "Open Run output"}
                  >
                    {runStatus === "running" || runStatus === "stopping" ? (
                      <>
                        <LoaderCircle size={15} className="animate-spin" />{" "}
                        {runStatus === "stopping" ? "Stopping…" : "In progress…"}
                      </>
                    ) : runStatus === "success" ? (
                      <Check size={16} />
                    ) : runStatus === "failed" ? (
                      <>
                        <X size={16} /> Run failed
                      </>
                    ) : (
                      <>
                        <Play size={14} fill="currentColor" /> Run
                      </>
                    )}
                  </Button>
                )}
                {(runStatus === "running" || runStatus === "stopping") && (
                  <Button
                    type="button"
                    onClick={() => void stopRepositoryRun()}
                    disabled={runStatus === "stopping"}
                    variant="ghost"
                    className="top-button ios-nav-icon text-[#7C9B88] hover:text-[#E8FFF0]"
                    aria-label="Stop Run command"
                    title="Stop Run command"
                  >
                    <Square size={12} />
                  </Button>
                )}
                <span aria-hidden className="ios-nav-divider" />
                <Button
                  type="button"
                  disabled={!repository}
                  onClick={() => {
                    if (!repository) return;
                    setTerminalMounted(true);
                    setTerminalOpen((open) => (settingsOpen ? true : !open));
                    setSettingsOpen(false);
                  }}
                  aria-label="Toggle terminal"
                  aria-pressed={terminalOpen && !settingsOpen}
                  title={repository ? "Toggle Terminal" : "Open a repository to use Terminal"}
                  className={`top-button ios-nav-icon ${terminalOpen && !settingsOpen ? "bg-[#183522] text-[#A3FF12]" : ""}`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-4"
                  >
                    <rect x="3" y="4" width="18" height="16" rx="3" />
                    <path d="M9 16h6" />
                  </svg>
                </Button>
              </>
            )}
            <Button
              type="button"
              onClick={() => (settingsOpen ? closeSettings() : void openSettings())}
              aria-label="Settings"
              aria-pressed={settingsOpen}
              title="Settings"
              className={`top-button ios-nav-icon ${settingsOpen ? "bg-[#183522] text-[#A3FF12]" : ""}`}
            >
              <Settings size={14} />
            </Button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {(settingsOpen ||
              (tasksTabActive && boardMode && !inlineTaskMode && !boardDrawerOpen)) &&
              workspaceErrorBanner}
            {settingsOpen && (
              <SettingsLayout
                page={settingsPage}
                onPageChange={setSettingsPage}
                onClose={closeSettings}
                browserSupported={browserSupported}
              >
                <div hidden={settingsPage !== "approvals"} data-settings-page="approvals">
                  {settingsPage === "approvals" && (
                    <Suspense fallback={null}>
                      <ApprovalsSettings />
                    </Suspense>
                  )}
                </div>
                <div hidden={settingsPage !== "general"} data-settings-page="general">
                  <section className="mt-10">
                    <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">Main Tabs</h2>
                    <div className="overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 py-5">
                        <div>
                          <p className="font-semibold">Show on Start</p>
                          <p className="mt-1 text-sm text-[#7C9B88]">
                            Open this tab when Lotse starts.
                          </p>
                        </div>
                        <Select<WorkspaceMode>
                          value={workspaceNavigation.start}
                          onValueChange={(start) => {
                            if (start) saveWorkspaceNavigation({ ...workspaceNavigation, start });
                          }}
                        >
                          <SelectTrigger aria-label="Show on Start" className="min-w-36">
                            <SelectValue>{workspaceLabels[workspaceNavigation.start]}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {workspaceNavigation.order.map((mode) => (
                              <SelectItem
                                key={mode}
                                value={mode}
                                disabled={mode === "feed" && !feedEnabled}
                              >
                                {workspaceLabels[mode]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {!feedEnabled && workspaceNavigation.start === "feed" && (
                        <p className="pb-3 text-sm text-[#7C9B88]">
                          Lotse opens Workspace while Feed is disabled.
                        </p>
                      )}
                      <p className="border-t border-[#294536] pt-4 font-semibold">Tab order</p>
                      <ol
                        aria-label="Main tab order"
                        className="divide-y divide-[var(--ios-separator)] pb-2"
                      >
                        {workspaceNavigation.order.map((mode, index) => (
                          <li key={mode} className="flex items-center justify-between gap-3 py-2">
                            <span>
                              {workspaceLabels[mode]}
                              {mode === "feed" && !feedEnabled && (
                                <span className="ml-2 text-sm text-[#7C9B88]">Disabled</span>
                              )}
                            </span>
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Move ${workspaceLabels[mode]} up`}
                                disabled={index === 0}
                                onClick={() =>
                                  saveWorkspaceNavigation({
                                    ...workspaceNavigation,
                                    order: moveWorkspaceTab(workspaceNavigation.order, index, -1),
                                  })
                                }
                              >
                                <ArrowUp size={14} />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Move ${workspaceLabels[mode]} down`}
                                disabled={index === workspaceNavigation.order.length - 1}
                                onClick={() =>
                                  saveWorkspaceNavigation({
                                    ...workspaceNavigation,
                                    order: moveWorkspaceTab(workspaceNavigation.order, index, 1),
                                  })
                                }
                              >
                                <ArrowDown size={14} />
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </section>
                  <section className="mt-10">
                    <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">Feed</h2>
                    <div className="overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <label className="flex cursor-pointer items-center justify-between gap-5 py-5 text-[#E8FFF0]">
                        <span>
                          <span className="block font-semibold">Enable Feed</span>
                          <span className="mt-1 block text-sm text-[#7C9B88]">
                            Show task agent updates in the Feed tab.
                          </span>
                        </span>
                        <Switch
                          checked={feedEnabled}
                          onCheckedChange={(enabled) => {
                            void invoke("set_feed_enabled", { enabled }).catch((reason: unknown) =>
                              setError(message(reason)),
                            );
                          }}
                          aria-label="Enable Feed"
                          className="shrink-0"
                        />
                      </label>
                    </div>
                  </section>
                  <section className="mt-10">
                    <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">Notifications</h2>
                    <div className="overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <label className="flex cursor-pointer items-center justify-between gap-5 py-5 text-[#E8FFF0]">
                        <span>
                          <span className="block font-semibold">System notifications</span>
                          <span className="mt-1 block text-sm text-[#7C9B88]">
                            Alert when an agent finishes, fails, or needs your input. Click an agent
                            alert to open the chat.
                          </span>
                        </span>
                        <Switch
                          checked={systemNotifications}
                          onCheckedChange={(enabled) => {
                            systemNotificationsRef.current = enabled;
                            setSystemNotifications(enabled);
                          }}
                          aria-label="System notifications"
                          className="shrink-0"
                        />
                      </label>
                    </div>
                  </section>
                  <section className="mt-10">
                    <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">Review</h2>
                    <div className="overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <div className="flex flex-wrap items-center justify-between gap-5 py-5 text-[#E8FFF0]">
                        <div>
                          <h3 className="font-semibold">Default diff view</h3>
                          <p className="mt-1 text-sm text-[#7C9B88]">
                            Used when opening a repository or comparison.
                          </p>
                        </div>
                        <Select
                          value={defaultFileViewMode}
                          onValueChange={(value) => {
                            if (value === "split" || value === "unified")
                              setDefaultFileViewMode(value);
                          }}
                        >
                          <SelectTrigger
                            className="h-9 w-40 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                            aria-label="Default diff view"
                          >
                            <SelectValue>
                              {(value) => (value === "unified" ? "Unified" : "Split")}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="split">Split</SelectItem>
                            <SelectItem value="unified">Unified</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="border-t border-[#294536]" />
                      <label className="flex cursor-pointer items-center justify-between gap-5 py-5 text-[#E8FFF0]">
                        <span>
                          <span className="block font-semibold">Show entire file in diffs</span>
                          <span className="mt-1 block text-sm text-[#7C9B88]">
                            Applies to Split and Unified. Turn off to show changes with one context
                            line.
                          </span>
                        </span>
                        <Switch
                          checked={showFullFileDiff}
                          onCheckedChange={changeFullFileDiff}
                          className="shrink-0"
                        />
                      </label>
                      <div className="border-t border-[#294536]" />
                      <label className="flex cursor-pointer items-center justify-between gap-5 py-5 text-[#E8FFF0]">
                        <span>
                          <span className="block font-semibold">Auto-open edited file</span>
                          <span className="mt-1 block text-sm text-[#7C9B88]">
                            Only while viewing Working Copy.
                          </span>
                        </span>
                        <Switch
                          checked={autoOpenEditedFile}
                          onCheckedChange={setAutoOpenEditedFile}
                          className="shrink-0"
                        />
                      </label>
                    </div>
                  </section>
                  <section className="mt-10">
                    <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">Workspace</h2>
                    <div className="overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <label className="flex cursor-pointer items-center justify-between gap-5 py-5 text-[#E8FFF0]">
                        <span>
                          <span className="block font-semibold">Reserve space for simulator</span>
                          <span className="mt-1 block text-sm text-[#7C9B88]">
                            Keep a resizable area on the right across all tabs.
                          </span>
                        </span>
                        <Switch
                          checked={simulatorSpace.enabled}
                          onCheckedChange={(enabled) =>
                            setSimulatorSpace((current) => ({ ...current, enabled }))
                          }
                          className="shrink-0"
                        />
                      </label>
                    </div>
                  </section>
                </div>
                <div hidden={settingsPage !== "voice"} data-settings-page="voice">
                  {settingsPage === "voice" && <VoiceSettings />}
                </div>
                <div hidden={settingsPage !== "meeting-notes"} data-settings-page="meeting-notes">
                  {settingsPage === "meeting-notes" && (
                    <MeetingNotesSettings
                      key={effectiveProvider}
                      provider={effectiveProvider}
                      providerName={
                        aiSettings?.providers.find((provider) => provider.id === effectiveProvider)
                          ?.name
                      }
                      models={chatModels}
                    />
                  )}
                </div>
                <div hidden={settingsPage !== "tasks"} data-settings-page="tasks">
                  {repository && (
                    <section className="mt-10">
                      <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">Tasks</h2>
                      <div className="divide-y divide-[var(--ios-separator)] rounded-xl border border-[#294536] bg-[#111A15] px-5">
                        <div className="flex flex-wrap items-center justify-between gap-4 py-5">
                          <div>
                            <h3 className="font-semibold text-[#E8FFF0]">Task view</h3>
                            <p className="mt-1 text-sm text-[#7C9B88]">
                              Saved for this repository.
                            </p>
                          </div>
                          <Select
                            value={taskView}
                            onValueChange={(value) => {
                              if (value === "list" || value === "kanban" || value === "gantt") {
                                setTaskView(value);
                                if (value === "list") setBoardDrawerOpen(false);
                              }
                            }}
                          >
                            <SelectTrigger
                              className="h-9 w-40 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                              aria-label="Task view"
                            >
                              <SelectValue>
                                {(value) =>
                                  value === "kanban"
                                    ? "Kanban"
                                    : value === "gantt"
                                      ? "Gantt"
                                      : "List"
                                }
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="list">List</SelectItem>
                              <SelectItem value="kanban">Kanban</SelectItem>
                              <SelectItem value="gantt">Gantt</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-4 py-5">
                          <div>
                            <h3 className="font-semibold text-[#E8FFF0]">
                              Open new tasks in modal
                            </h3>
                            <p className="mt-1 text-sm text-[#7C9B88]">
                              Open a new task or subtask after creating it in Kanban or Gantt.
                            </p>
                          </div>
                          <Switch
                            checked={openNewTaskInDrawer}
                            onCheckedChange={setOpenNewTaskInDrawer}
                            aria-label="Open new tasks in modal"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-4 py-5">
                          <div>
                            <h3 className="font-semibold text-[#E8FFF0]">
                              Close Kanban modal on outside click
                            </h3>
                            <p className="mt-1 text-sm text-[#7C9B88]">
                              When off, close the modal with Escape or its close button.
                            </p>
                          </div>
                          <Switch
                            checked={closeKanbanModalOnOutsideClick}
                            onCheckedChange={setCloseKanbanModalOnOutsideClick}
                            aria-label="Close Kanban modal on outside click"
                          />
                        </div>
                      </div>
                    </section>
                  )}

                  <section className="mt-10">
                    <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">Display</h2>
                    <div className="rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <div className="grid gap-2 py-4 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                        <div>
                          <p className="text-sm font-semibold text-[#E8FFF0]">Comment order</p>
                          <p className="mt-1 text-xs text-[#7C9B88]">
                            Global default; each task can override it.
                          </p>
                        </div>
                        <Select
                          value={taskCommentSortDefault}
                          onValueChange={(value) => {
                            if (value === "oldest" || value === "newest")
                              setTaskCommentSortDefault(value);
                          }}
                        >
                          <SelectTrigger
                            className="h-9 w-full border-[#294536] bg-[#050807] text-[#E8FFF0]"
                            aria-label="Default task comment order"
                          >
                            <SelectValue>
                              {(value) => (value === "newest" ? "Newest first" : "Oldest first")}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="newest">Newest first</SelectItem>
                            <SelectItem value="oldest">Oldest first</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </section>

                  <section className="mt-10">
                    <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">
                      New task defaults
                    </h2>
                    <div className="divide-y divide-[var(--ios-separator)] rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <div className="grid gap-2 py-4 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                        <div>
                          <p className="text-sm font-semibold text-[#E8FFF0]">New task location</p>
                          <p className="mt-1 text-xs text-[#7C9B88]">
                            Global default; each task can override it.
                          </p>
                        </div>
                        <Select
                          value={taskLocationDefault}
                          onValueChange={(value) =>
                            value && setTaskLocationDefault(value as TaskLocation)
                          }
                        >
                          <SelectTrigger
                            className="h-9 w-full border-[#294536] bg-[#050807] text-[#E8FFF0]"
                            aria-label="Default task location"
                          >
                            <SelectValue>
                              {(value) =>
                                value === "workspace"
                                  ? "Workspace"
                                  : value === "existing"
                                    ? "Work on existing"
                                    : "New Branch"
                              }
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="workspace">Workspace</SelectItem>
                            <SelectItem value="worktree">New Branch</SelectItem>
                            <SelectItem value="existing">Work on existing</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2 py-4 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                        <p className="text-sm font-semibold text-[#E8FFF0]">New branch start</p>
                        <div>
                          <Select
                            disabled={!repository}
                            value={
                              !defaultBranchStart
                                ? "none"
                                : defaultBranchStart.kind === "workspace"
                                  ? "workspace"
                                  : `${defaultBranchStart.kind}:${defaultBranchStart.branch}`
                            }
                            onOpenChange={(open) => {
                              if (open && repository) {
                                const root = repository.rootPath;
                                void invoke<BranchRefs>("list_branch_refs")
                                  .then((refs) => {
                                    if (repositoryRef.current?.rootPath === root)
                                      setDefaultBranchRefs(refs);
                                  })
                                  .catch((reason) => setError(message(reason)));
                              }
                            }}
                            onValueChange={(value) => {
                              if (!repository || !value) return;
                              const start =
                                value === "workspace"
                                  ? { kind: "workspace" as const }
                                  : value.startsWith("branch:")
                                    ? { kind: "branch" as const, branch: value.slice(7) }
                                    : value.startsWith("remote:")
                                      ? { kind: "remote" as const, branch: value.slice(7) }
                                      : null;
                              saveDefaultBranchStart(repository.rootPath, start);
                              setDefaultBranchStart(start);
                            }}
                          >
                            <SelectTrigger
                              className="h-9 w-full border-[#294536] bg-[#050807] text-[#E8FFF0]"
                              aria-label="Default new branch start"
                            >
                              <SelectValue>
                                {() =>
                                  !defaultBranchStart
                                    ? "Choose for each task"
                                    : defaultBranchStart.kind === "workspace"
                                      ? "Current workspace"
                                      : `${defaultBranchStart.branch} (${defaultBranchStart.kind === "branch" ? "local" : "remote"})`
                                }
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Choose for each task</SelectItem>
                              <SelectItem value="workspace">Current workspace</SelectItem>
                              {(defaultBranchRefs?.refs ?? []).map((branch) => (
                                <SelectItem key={`branch:${branch}`} value={`branch:${branch}`}>
                                  {branch} (local)
                                </SelectItem>
                              ))}
                              {(defaultBranchRefs?.remoteRefs ?? []).map((branch) => (
                                <SelectItem key={`remote:${branch}`} value={`remote:${branch}`}>
                                  {branch} (remote)
                                </SelectItem>
                              ))}
                              {defaultBranchStart &&
                                defaultBranchStart.kind !== "workspace" &&
                                defaultBranchRefs &&
                                !(
                                  defaultBranchStart.kind === "branch"
                                    ? defaultBranchRefs.refs
                                    : defaultBranchRefs.remoteRefs
                                ).includes(defaultBranchStart.branch) && (
                                  <SelectItem
                                    value={`${defaultBranchStart.kind}:${defaultBranchStart.branch}`}
                                  >
                                    {defaultBranchStart.branch} (unavailable)
                                  </SelectItem>
                                )}
                            </SelectContent>
                          </Select>
                          <p className="mt-1 text-xs text-[#7C9B88]">
                            {repository
                              ? `Repository default for new branch tasks in ${repository.name}; each task can override it.`
                              : "Open a repository to set its default start."}
                          </p>
                        </div>
                      </div>
                      <div className="grid gap-2 py-4 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                        <label
                          htmlFor="new-branch-prefix"
                          className="text-sm font-semibold text-[#E8FFF0]"
                        >
                          New branch prefix
                        </label>
                        <div>
                          <Input
                            id="new-branch-prefix"
                            aria-label="New branch prefix"
                            value={branchPrefix}
                            disabled={!repository}
                            onChange={(event) => {
                              if (repository) {
                                const prefix = event.currentTarget.value;
                                saveBranchPrefix(repository.rootPath, prefix);
                                setBranchPrefix(prefix);
                              }
                            }}
                            className="h-9 w-full border-[#294536] bg-[#050807] font-mono text-[#E8FFF0]"
                          />
                          <p className="mt-1 text-xs text-[#7C9B88]">
                            {repository
                              ? `Repository default for new branches in ${repository.name}; each task can override the branch name.`
                              : "Open a repository to set its branch prefix."}
                          </p>
                        </div>
                      </div>
                    </div>
                  </section>

                  {repository && taskStorageRoot === repository.rootPath && (
                    <TaskStatusSettings
                      key={repository.rootPath}
                      settings={taskStatuses}
                      onChange={changeTaskStatusSettings}
                    />
                  )}

                  <section className="mt-10" aria-labelledby="custom-fields-title">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2
                          id="custom-fields-title"
                          className="text-[17px] font-semibold text-[#E8FFF0]"
                        >
                          Task custom fields
                        </h2>
                        <p className="mt-1 text-sm text-[#7C9B88]">
                          Available in every repository. Values belong to individual tasks.
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {(["text", "select"] as const).map((type) => (
                          <button
                            key={type}
                            type="button"
                            className="quiet-button"
                            onClick={() => {
                              const name = `New ${type === "text" ? "text" : "selection"} field`;
                              const names = new Set(
                                customFields.map((field) => field.name.toLowerCase()),
                              );
                              let candidate = name;
                              for (let number = 2; names.has(candidate.toLowerCase()); number++)
                                candidate = `${name} ${number}`;
                              updateCustomFields([
                                ...customFields,
                                {
                                  id: crypto.randomUUID(),
                                  name: candidate,
                                  type,
                                  options: [],
                                  showOnCards: false,
                                  multiline: type === "text",
                                  hyperlink: false,
                                },
                              ]);
                            }}
                          >
                            <Plus size={14} /> {type === "text" ? "Text field" : "Selection field"}
                          </button>
                        ))}
                      </div>
                    </div>
                    {customFieldError && (
                      <p role="alert" className="mb-3 text-sm text-[#FB7185]">
                        {customFieldError}
                      </p>
                    )}
                    <div className="divide-y divide-[var(--ios-separator)] overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      {customFields.length === 0 && (
                        <p className="py-5 text-sm text-[#7C9B88]">No custom fields yet.</p>
                      )}
                      {customFields.map((field, index) => (
                        <div key={field.id} className="space-y-3 py-5">
                          <div className="flex flex-wrap items-end gap-3">
                            <label className="min-w-48 flex-1 space-y-1 text-xs font-semibold text-[#7C9B88]">
                              Field name
                              <Input
                                key={`${field.id}:${field.name}`}
                                defaultValue={field.name}
                                maxLength={80}
                                className="mt-1 h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                onBlur={(event) => {
                                  const name = event.currentTarget.value.trim();
                                  if (
                                    !name ||
                                    customFields.some(
                                      (other) =>
                                        other.id !== field.id &&
                                        other.name.toLowerCase() === name.toLowerCase(),
                                    )
                                  ) {
                                    event.currentTarget.value = field.name;
                                    setCustomFieldError(
                                      "Field names must be non-empty and unique.",
                                    );
                                    return;
                                  }
                                  if (name !== field.name)
                                    updateCustomFields(
                                      customFields.map((item) =>
                                        item.id === field.id ? { ...item, name } : item,
                                      ),
                                    );
                                }}
                              />
                            </label>
                            <span className="pb-2 text-xs text-[#7C9B88]">
                              {field.type === "text" ? "Text" : "Selection"}
                            </span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                className="quiet-button h-9 px-2 disabled:opacity-40"
                                aria-label={`Move ${field.name} up`}
                                disabled={index === 0}
                                onClick={() =>
                                  updateCustomFields(
                                    moveTaskCustomField(customFields, field.id, -1),
                                  )
                                }
                              >
                                <ArrowUp size={15} />
                              </button>
                              <button
                                type="button"
                                className="quiet-button h-9 px-2 disabled:opacity-40"
                                aria-label={`Move ${field.name} down`}
                                disabled={index === customFields.length - 1}
                                onClick={() =>
                                  updateCustomFields(moveTaskCustomField(customFields, field.id, 1))
                                }
                              >
                                <ArrowDown size={15} />
                              </button>
                            </div>
                            <button
                              type="button"
                              className="quiet-button h-9 px-2 text-[#FB7185]"
                              aria-label={`Delete field ${field.name}`}
                              onClick={() =>
                                setConfirmation({
                                  title: `Delete ${field.name}?`,
                                  description:
                                    "This removes the field and its values from tasks in every repository. This cannot be undone.",
                                  actionLabel: "Delete field",
                                  action: () => {
                                    if (clearCustomFieldValues(field.id))
                                      updateCustomFields(
                                        customFields.filter((item) => item.id !== field.id),
                                      );
                                  },
                                })
                              }
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                          {field.type === "text" && (
                            <label className="flex items-center justify-between gap-3 text-sm text-[#E8FFF0]">
                              Allow multiple lines
                              <Switch
                                checked={field.multiline}
                                onCheckedChange={(multiline) => {
                                  if (!multiline) {
                                    try {
                                      if (
                                        hasTaskCustomFieldLineBreaks(field.id) ||
                                        tasks.some((task) =>
                                          /[\r\n\u2028\u2029]/.test(
                                            task.customFields[field.id] ?? "",
                                          ),
                                        )
                                      ) {
                                        setCustomFieldError(
                                          `Remove line breaks from existing ${field.name} values before switching to a single line.`,
                                        );
                                        return;
                                      }
                                    } catch (reason) {
                                      setCustomFieldError(
                                        `Could not check task values: ${message(reason)}`,
                                      );
                                      return;
                                    }
                                  }
                                  updateCustomFields(
                                    customFields.map((item) =>
                                      item.id === field.id
                                        ? {
                                            ...item,
                                            multiline,
                                            hyperlink: multiline ? false : item.hyperlink,
                                          }
                                        : item,
                                    ),
                                  );
                                }}
                                aria-label={`Allow multiple lines for ${field.name}`}
                              />
                            </label>
                          )}
                          {field.type === "text" && !field.multiline && (
                            <label className="flex items-center justify-between gap-3 text-sm text-[#E8FFF0]">
                              <span>
                                Open as hyperlink
                                <span className="mt-1 block text-xs text-[#7C9B88]">
                                  Requires a full http:// or https:// URL.
                                </span>
                              </span>
                              <Switch
                                checked={field.hyperlink}
                                onCheckedChange={(hyperlink) =>
                                  updateCustomFields(
                                    customFields.map((item) =>
                                      item.id === field.id ? { ...item, hyperlink } : item,
                                    ),
                                  )
                                }
                                aria-label={`Open ${field.name} as hyperlink`}
                              />
                            </label>
                          )}
                          <label className="flex items-center justify-between gap-3 text-sm text-[#E8FFF0]">
                            Show filled values in list and Kanban
                            <Switch
                              checked={field.showOnCards}
                              onCheckedChange={(showOnCards) =>
                                updateCustomFields(
                                  customFields.map((item) =>
                                    item.id === field.id ? { ...item, showOnCards } : item,
                                  ),
                                )
                              }
                              aria-label={`Show ${field.name} in list and Kanban`}
                            />
                          </label>
                          {field.type === "select" && (
                            <div className="space-y-2">
                              <p className="text-xs font-semibold text-[#7C9B88]">Options</p>
                              {field.options.map((option) => (
                                <div key={option.id} className="flex items-center gap-2">
                                  <Input
                                    key={`${option.id}:${option.label}`}
                                    defaultValue={option.label}
                                    maxLength={80}
                                    aria-label={`Option ${option.label}`}
                                    className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                    onBlur={(event) => {
                                      const label = event.currentTarget.value.trim();
                                      if (
                                        !label ||
                                        field.options.some(
                                          (other) =>
                                            other.id !== option.id &&
                                            other.label.toLowerCase() === label.toLowerCase(),
                                        )
                                      ) {
                                        event.currentTarget.value = option.label;
                                        setCustomFieldError(
                                          "Option names must be non-empty and unique within a field.",
                                        );
                                        return;
                                      }
                                      if (label !== option.label)
                                        updateCustomFields(
                                          customFields.map((item) =>
                                            item.id === field.id
                                              ? {
                                                  ...item,
                                                  options: item.options.map((entry) =>
                                                    entry.id === option.id
                                                      ? { ...entry, label }
                                                      : entry,
                                                  ),
                                                }
                                              : item,
                                          ),
                                        );
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="quiet-button h-9 px-2 text-[#FB7185]"
                                    aria-label={`Delete option ${option.label}`}
                                    onClick={() =>
                                      setConfirmation({
                                        title: `Delete ${option.label}?`,
                                        description:
                                          "Tasks using this option will have an empty value in this field across every repository. This cannot be undone.",
                                        actionLabel: "Delete option",
                                        action: () => {
                                          if (clearCustomFieldValues(field.id, option.id))
                                            updateCustomFields(
                                              customFields.map((item) =>
                                                item.id === field.id
                                                  ? {
                                                      ...item,
                                                      options: item.options.filter(
                                                        (entry) => entry.id !== option.id,
                                                      ),
                                                    }
                                                  : item,
                                              ),
                                            );
                                        },
                                      })
                                    }
                                  >
                                    <X size={14} />
                                  </button>
                                </div>
                              ))}
                              <button
                                type="button"
                                className="quiet-button text-xs"
                                onClick={() => {
                                  const labels = new Set(
                                    field.options.map((option) => option.label.toLowerCase()),
                                  );
                                  let label = "New option";
                                  for (let number = 2; labels.has(label.toLowerCase()); number++)
                                    label = `New option ${number}`;
                                  updateCustomFields(
                                    customFields.map((item) =>
                                      item.id === field.id
                                        ? {
                                            ...item,
                                            options: [
                                              ...item.options,
                                              { id: crypto.randomUUID(), label },
                                            ],
                                          }
                                        : item,
                                    ),
                                  );
                                }}
                              >
                                <Plus size={13} /> Add option
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
                <div hidden={settingsPage !== "agents"} data-settings-page="agents">
                  {settingsPage === "agents" && (
                    <Suspense fallback={null}>
                      <AgentsSettings
                        agents={agents}
                        draft={agentDraft}
                        setDraft={setAgentDraft}
                        models={chatModels}
                        modelsLoaded={modelsLoaded}
                        modelsStatus={modelsStatus}
                        onChange={setAgents}
                        onConfirm={setConfirmation}
                      />
                    </Suspense>
                  )}
                </div>
                <div hidden={settingsPage !== "usage"} data-settings-page="usage">
                  {settingsPage === "usage" && (
                    <Suspense fallback={null}>
                      <UsageSettings />
                    </Suspense>
                  )}
                </div>
                <div hidden={settingsPage !== "playbooks"} data-settings-page="playbooks">
                  {settingsPage === "playbooks" && (
                    <Suspense fallback={null}>
                      <PlaybooksSettings
                        playbooks={playbooks}
                        setPlaybooks={setPlaybooks}
                        selectedPlaybookId={selectedPlaybookId}
                        playbookDraft={playbookDraft}
                        setPlaybookDraft={setPlaybookDraft}
                        playbookError={playbookError}
                        playbookSaveNotice={playbookSaveNotice}
                        createPlaybook={createPlaybook}
                        selectPlaybook={selectPlaybook}
                        savePlaybook={savePlaybook}
                        deletePlaybook={deletePlaybook}
                      />
                    </Suspense>
                  )}
                </div>
                <div hidden={settingsPage !== "pipelines"} data-settings-page="pipelines">
                  <PipelineDesigner
                    pipelines={pipelines}
                    agents={agents}
                    onChange={(next) => {
                      setPipelines(next);
                      fileStore.setJSON(pipelinesStorageKey, next);
                    }}
                    onConfirm={setConfirmation}
                  />
                </div>
                {settingsPage === "jev" && (
                  <div data-settings-page="jev">
                    <Suspense fallback={null}>
                      <JevSettings onOpenCredentials={() => setSettingsPage("providers")} />
                    </Suspense>
                  </div>
                )}
                <div hidden={settingsPage !== "providers"} data-settings-page="providers">
                  {settingsPage === "providers" && (
                    <Suspense fallback={null}>
                      <OpenRouterCredentials />
                    </Suspense>
                  )}
                  <section className="mt-10">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <h2 className="text-[17px] font-semibold text-[#E8FFF0]">
                        Provider defaults & credentials
                      </h2>
                      <button
                        type="button"
                        onClick={() => setModelsRevision((value) => value + 1)}
                        className="quiet-button h-8 px-3"
                      >
                        <RefreshCw size={14} /> Refresh models
                      </button>
                    </div>
                    {aiSettingsError && (
                      <p role="alert" className="mb-4 text-sm text-[#FB7185]">
                        {aiSettingsError}
                      </p>
                    )}
                    <div className="flex flex-col overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <div className="contents">
                        <div className="order-1 flex flex-wrap items-start justify-between gap-3 py-5">
                          <div>
                            <h3 className="font-semibold text-[#E8FFF0]">
                              Global default provider
                            </h3>
                          </div>
                          <Select
                            value={providerSettingsDraft.activeProvider}
                            disabled={providerSettingsSaving}
                            onValueChange={(value) => {
                              if (value) void selectProvider(value);
                            }}
                          >
                            <SelectTrigger
                              className="h-9 w-52 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                              aria-label="Active model provider"
                            >
                              <SelectValue>
                                {(value) =>
                                  providerSettingsDraft.providers.find(
                                    (provider) => provider.id === value,
                                  )?.name ||
                                  value ||
                                  "Choose a provider"
                                }
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent className="ios-select-content">
                              {providerSettingsDraft.providers.map((provider) => (
                                <SelectItem key={provider.id} value={provider.id}>
                                  {provider.name || provider.id}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        {repository && (
                          <div className="order-2 flex flex-wrap items-start justify-between gap-3 border-t border-[#294536] py-5">
                            <div>
                              <h3 className="font-semibold text-[#E8FFF0]">
                                Repository default provider
                              </h3>
                              <p
                                className="mt-1 max-w-md truncate text-xs text-[#7C9B88]"
                                title={repository.rootPath}
                              >
                                {repository.rootPath}
                              </p>
                            </div>
                            <Select
                              value={
                                providerSettingsDraft.repositoryProviders[repository.rootPath] ??
                                "*"
                              }
                              disabled={providerSettingsSaving}
                              onValueChange={(value) => {
                                if (value) void selectRepositoryProvider(value);
                              }}
                            >
                              <SelectTrigger
                                className="h-9 w-52 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                aria-label="Repository default model provider"
                              >
                                <SelectValue>
                                  {(value) =>
                                    value === "*"
                                      ? "Use global default"
                                      : providerSettingsDraft.providers.find(
                                          (provider) => provider.id === value,
                                        )?.name ||
                                        value ||
                                        "Choose a provider"
                                  }
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent className="ios-select-content">
                                <SelectItem value="*">Use global default</SelectItem>
                                {providerSettingsDraft.providers.map((provider) => (
                                  <SelectItem key={provider.id} value={provider.id}>
                                    {provider.name || provider.id}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                        <div className="order-4 space-y-3 border-t border-[#294536] py-5">
                          <div className="mb-4">
                            <h3 className="font-semibold text-[#E8FFF0]">Model providers</h3>
                            <p className="mt-1 text-sm text-[#7C9B88]">
                              OpenAI-compatible providers use an environment variable or a secret
                              stored as plaintext in ~/.lotse/credentials.json.
                            </p>
                          </div>
                          {providerSettingsDraft.providers.map((provider, index) => (
                            <div
                              key={provider.rowId}
                              className="rounded-lg border border-[#294536] bg-[#0B110E] p-3"
                            >
                              <div className="grid gap-2 sm:grid-cols-2">
                                <label className="grid gap-1 text-xs font-medium text-[#7C9B88]">
                                  Provider ID
                                  <Input
                                    value={provider.id}
                                    onChange={(event) => {
                                      const value = event.currentTarget.value;
                                      setProviderSettingsDraft((current) => ({
                                        ...current,
                                        activeProvider:
                                          current.activeProvider === provider.id
                                            ? value
                                            : current.activeProvider,
                                        repositoryProviders: Object.fromEntries(
                                          Object.entries(current.repositoryProviders).map(
                                            ([root, id]) => [root, id === provider.id ? value : id],
                                          ),
                                        ),
                                        providers: current.providers.map((item, itemIndex) =>
                                          itemIndex === index ? { ...item, id: value } : item,
                                        ),
                                      }));
                                    }}
                                    placeholder="Provider ID"
                                    aria-label="Provider ID"
                                    className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                  />
                                </label>
                                <label className="grid gap-1 text-xs font-medium text-[#7C9B88]">
                                  Display name
                                  <Input
                                    value={provider.name}
                                    onChange={(event) => {
                                      const value = event.currentTarget.value;
                                      setProviderSettingsDraft((current) => ({
                                        ...current,
                                        providers: current.providers.map((item, itemIndex) =>
                                          itemIndex === index ? { ...item, name: value } : item,
                                        ),
                                      }));
                                    }}
                                    placeholder="Display name"
                                    aria-label="Provider display name"
                                    className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                  />
                                </label>
                                <label className="grid gap-1 text-xs font-medium text-[#7C9B88]">
                                  Base URL
                                  <Input
                                    value={provider.baseUrl}
                                    onChange={(event) => {
                                      const value = event.currentTarget.value;
                                      setProviderSettingsDraft((current) => ({
                                        ...current,
                                        providers: current.providers.map((item, itemIndex) =>
                                          itemIndex === index ? { ...item, baseUrl: value } : item,
                                        ),
                                      }));
                                    }}
                                    placeholder="https://provider.example/v1"
                                    aria-label="Provider base URL"
                                    className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                  />
                                </label>
                                <label className="grid gap-1 text-xs font-medium text-[#7C9B88]">
                                  API key
                                  <Input
                                    type="password"
                                    value={provider.secret ?? ""}
                                    onChange={(event) => {
                                      const value = event.currentTarget.value;
                                      setProviderSettingsDraft((current) => ({
                                        ...current,
                                        providers: current.providers.map((item, itemIndex) =>
                                          itemIndex === index ? { ...item, secret: value } : item,
                                        ),
                                      }));
                                    }}
                                    placeholder="Stored in ~/.lotse/credentials.json"
                                    aria-label={`API key for ${provider.name || provider.id || "provider"}`}
                                    className="h-9 border-[#294536] bg-[#050807] font-mono text-[#E8FFF0]"
                                  />
                                </label>
                                <button
                                  type="button"
                                  className="quiet-button h-9 px-3 text-[#FB7185]"
                                  aria-label={`Remove ${provider.name || provider.id || "provider"}`}
                                  onClick={() =>
                                    setProviderSettingsDraft((current) => ({
                                      activeProvider:
                                        current.activeProvider === provider.id
                                          ? (current.providers.find(
                                              (_, itemIndex) => itemIndex !== index,
                                            )?.id ?? "")
                                          : current.activeProvider,
                                      repositoryProviders: Object.fromEntries(
                                        Object.entries(current.repositoryProviders).filter(
                                          ([, id]) => id !== provider.id,
                                        ),
                                      ),
                                      providers: current.providers.filter(
                                        (_, itemIndex) => itemIndex !== index,
                                      ),
                                    }))
                                  }
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="order-5 flex flex-wrap justify-end gap-2 pb-5">
                          <button
                            type="button"
                            className="quiet-button"
                            onClick={() => {
                              const rowId = crypto.randomUUID();
                              setProviderSettingsDraft((current) =>
                                current.providers.some((provider) => provider.id === "openrouter")
                                  ? current
                                  : {
                                      ...current,
                                      activeProvider: "openrouter",
                                      providers: [
                                        ...current.providers,
                                        { ...openRouterProvider, rowId },
                                      ],
                                    },
                              );
                            }}
                          >
                            Add OpenRouter
                          </button>
                          <button
                            type="button"
                            className="quiet-button"
                            onClick={() => {
                              const rowId = crypto.randomUUID();
                              setProviderSettingsDraft((current) => ({
                                ...current,
                                activeProvider:
                                  current.activeProvider ||
                                  `provider${current.providers.length + 1}`,
                                providers: [
                                  ...current.providers,
                                  {
                                    rowId,
                                    id: `provider${current.providers.length + 1}`,
                                    name: "",
                                    baseUrl: "",
                                    envKey: "",
                                  },
                                ],
                              }));
                            }}
                          >
                            <Plus size={14} /> Custom provider
                          </button>
                          <button
                            type="button"
                            className="accent-button"
                            disabled={providerSettingsSaving}
                            onClick={() => void saveProviderSettings()}
                          >
                            {providerSettingsSaving ? "Saving…" : "Save providers"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>
                  <section className="mt-10">
                    <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">Setup</h2>
                    <div className="rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <div className="flex flex-wrap items-center justify-between gap-5 py-5 text-[#E8FFF0]">
                        <div>
                          <h3 className="font-semibold">Onboarding</h3>
                          <p className="mt-1 text-sm text-[#7C9B88]">
                            Review model provider setup and API key settings.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="quiet-button"
                          onClick={() => {
                            setAuthOnboardingOpen(true);
                            void loadOnboardingAuth();
                          }}
                        >
                          Show onboarding
                        </button>
                      </div>
                    </div>
                  </section>
                </div>
                <div hidden={settingsPage !== "agent"} data-settings-page="agent">
                  <section className="mt-10">
                    <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">
                      Defaults & personalization
                    </h2>
                    <div className="overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <div className="py-5">
                        <div className="mb-5 grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                          <div>
                            <p className="text-sm font-semibold text-[#E8FFF0]">Default agent</p>
                            <p className="mt-1 text-xs text-[#7C9B88]">
                              For new tasks and review chats.
                            </p>
                          </div>
                          <Select
                            value={defaultAgent?.id ?? ""}
                            onValueChange={(value) => setDefaultAgentId(value ?? "")}
                          >
                            <SelectTrigger
                              className="h-9 w-full border-[#294536] bg-[#050807] text-[#E8FFF0]"
                              aria-label="Default agent"
                            >
                              <SelectValue>{() => defaultAgent?.title ?? "None"}</SelectValue>
                            </SelectTrigger>
                            <SelectContent className="ios-select-content">
                              <SelectItem value="">None</SelectItem>
                              {agents.map((agent) => (
                                <SelectItem key={agent.id} value={agent.id}>
                                  {agent.title}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <h3 className="font-semibold text-[#E8FFF0]">Mode defaults</h3>
                        <p className="mt-1 text-sm text-[#7C9B88]">
                          Used for new chats without an agent model.
                        </p>
                        {modelsStatus && (
                          <p role="status" className="mt-2 text-sm text-[#7C9B88]">
                            {modelsStatus}{" "}
                            <button
                              type="button"
                              className="underline"
                              onClick={() => setModelsRevision((value) => value + 1)}
                            >
                              Refresh
                            </button>
                          </p>
                        )}
                        <div className="mt-4 divide-y divide-[var(--ios-separator)] border-y border-[#294536]">
                          {(["default", "plan"] as const).map((mode) => (
                            <div
                              key={mode}
                              className="grid gap-2 py-4 sm:grid-cols-[140px_minmax(0,1fr)_160px] sm:items-center"
                            >
                              <p className="text-sm font-semibold text-[#E8FFF0]">
                                {mode === "default" ? "Default mode" : "Plan mode"}
                              </p>
                              <ModelPicker
                                value={chatDefaults[mode].model}
                                models={chatModels}
                                onChange={(value) => updateChatDefault(mode, { model: value })}
                                className="h-9 w-full truncate rounded-md border border-[#294536] bg-[#050807] px-3 text-[#E8FFF0] outline-none focus:border-[var(--ios-label)]"
                                ariaLabel={`${mode} mode model`}
                              />
                              <Select
                                value={chatDefaults[mode].effort}
                                onValueChange={(value) => {
                                  if (value)
                                    updateChatDefault(mode, { effort: value as ChatEffort });
                                }}
                              >
                                <SelectTrigger
                                  className="h-9 w-full border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                  aria-label={`${mode} mode effort`}
                                >
                                  <SelectValue>
                                    {() =>
                                      chatDefaults[mode].effort[0].toUpperCase() +
                                      chatDefaults[mode].effort.slice(1)
                                    }
                                  </SelectValue>
                                </SelectTrigger>
                                <SelectContent className="ios-select-content">
                                  {chatEfforts.map((value) => (
                                    <SelectItem key={value} value={value}>
                                      {value[0].toUpperCase() + value.slice(1)}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ))}
                          <div className="grid gap-2 py-4 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                            <p className="text-sm font-semibold text-[#E8FFF0]">Commit messages</p>
                            <ModelPicker
                              value={commitMessageModel}
                              models={chatModels}
                              onChange={setCommitMessageModel}
                              className="h-9 w-full truncate rounded-md border border-[#294536] bg-[#050807] px-3 text-[#E8FFF0] outline-none focus:border-[var(--ios-label)]"
                              ariaLabel="Commit message model"
                            />
                          </div>
                          <label className="flex items-center justify-between gap-5 py-4">
                            <span>
                              <span className="block text-sm font-semibold text-[#E8FFF0]">
                                Clear chat after commit
                              </span>
                              <span className="mt-1 block text-xs text-[#7C9B88]">
                                Off keeps the Working Copy conversation after a commit.
                              </span>
                            </span>
                            <Switch
                              checked={autoClearChatAfterCommit}
                              onCheckedChange={setAutoClearChatAfterCommit}
                              aria-label="Clear chat after commit"
                              className="shrink-0"
                            />
                          </label>
                        </div>
                        <div className="mt-5">
                          <h3 className="font-semibold text-[#E8FFF0]">Favorite models</h3>
                          <p className="mt-1 text-sm text-[#7C9B88]">
                            Quickly select these models from the chat composer.
                          </p>
                          <div className="mt-4 max-w-sm">
                            <ModelPicker
                              value=""
                              models={chatModels.filter(
                                (entry) => !favoriteModelIds.has(entry.model),
                              )}
                              onChange={(id) =>
                                setFavoriteModels((current) =>
                                  current.includes(id) ? current : [...current, id],
                                )
                              }
                              className="h-9 w-full rounded-md border border-[#294536] bg-[#050807] px-3 text-[#E8FFF0] outline-none focus:border-[var(--ios-label)]"
                              ariaLabel="Add favorite model"
                            />
                          </div>
                          {favoriteModels.length > 0 && (
                            <div className="mt-3 max-w-sm divide-y divide-[var(--ios-separator)] rounded-md border border-[#294536]">
                              {favoriteModels.map((id) => (
                                <div
                                  key={id}
                                  className="flex min-h-10 items-center gap-2 px-3 text-sm font-normal text-[#E8FFF0]"
                                >
                                  <span className="min-w-0 flex-1 truncate" title={id}>
                                    {chatModelLabel(id, chatModels)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFavoriteModels((current) =>
                                        current.filter((value) => value !== id),
                                      )
                                    }
                                    aria-label={`Remove ${chatModelLabel(id, chatModels)} from favorites`}
                                    className="grid size-7 shrink-0 place-items-center rounded text-[#7C9B88] hover:bg-[var(--ios-fill)] hover:text-[#E8FFF0]"
                                  >
                                    <X size={14} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="border-t border-[#294536] py-5">
                        <div className="sm:flex sm:items-start sm:justify-between sm:gap-5">
                          <div>
                            <h3 className="font-semibold text-[#E8FFF0]">User rules</h3>
                            <p className="mt-1 text-sm text-[#7C9B88]">
                              Saved on this device and applied to the next message in every review
                              conversation.
                            </p>
                          </div>
                          <span className="mt-2 block shrink-0 text-sm text-[#7C9B88] sm:mt-0">
                            All chats
                          </span>
                        </div>
                        <Textarea
                          value={userRulesDraft}
                          onChange={(event) => setUserRulesDraft(event.currentTarget.value)}
                          maxLength={maxUserRulesLength}
                          placeholder="Explain everything in plain language, assuming I’m new to the topic."
                          className="mt-4 min-h-32 resize-y rounded-md border border-[#294536] bg-[#050807] px-3 py-2 text-sm text-[#E8FFF0] outline-none placeholder:text-[#7C9B88] focus:border-[var(--ios-label)]"
                        />
                        <div className="mt-3 flex flex-wrap justify-end gap-2">
                          {!!userRulesDraft && (
                            <button
                              type="button"
                              onClick={clearUserRules}
                              className="quiet-button text-[#fb7185]"
                            >
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={userRulesDraft.trim() === userRules}
                            onClick={saveUserRules}
                            className="accent-button"
                          >
                            Save rules
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
                <div hidden={settingsPage !== "mcp"} data-settings-page="mcp">
                  <section className="mt-10" aria-labelledby="mcp-settings-title">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div>
                        <h2
                          id="mcp-settings-title"
                          className="text-[17px] font-semibold text-[#E8FFF0]"
                        >
                          MCP servers
                        </h2>
                        <p className="mt-1 text-sm text-[#7C9B88]">
                          Available to the Codex agent in new and resumed chats. Lotse's built-in
                          server is always available. For Figma, add its MCP URL and sign in. For
                          Slack, enter the required app credentials and user token scopes, save,
                          then copy the generated callback URL into your Slack app.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="quiet-button shrink-0"
                        disabled={!mcpServersLoaded || mcpServersSaving || mcpLoginPending !== null}
                        onClick={() => {
                          const server = mcpDraft({
                            name: "",
                            kind: "http",
                            url: "",
                            command: "",
                            args: [],
                            env: {},
                            bearerTokenEnvVar: "",
                            bearerTokenStored: false,
                            oauthClientId: "",
                            oauthCallbackUrl: "",
                            oauthScopes: [],
                            oauthSecretStored: false,
                            enabled: true,
                          });
                          setExpandedMcpServer(mcpServers.length);
                          setMcpServers((current) => [...current, server]);
                          setMcpServersSaved(false);
                          setMcpServersDirty(true);
                        }}
                      >
                        <Plus size={14} /> Add server
                      </button>
                    </div>
                    <fieldset
                      disabled={!mcpServersLoaded || mcpServersSaving || mcpLoginPending !== null}
                      className="space-y-2 min-w-0"
                    >
                      {mcpServers.map((server, index) => (
                        <div
                          key={server.rowId}
                          className="overflow-hidden rounded-xl border border-[#294536] bg-[#111A15]"
                        >
                          <button
                            type="button"
                            aria-expanded={expandedMcpServer === index}
                            aria-controls={`mcp-server-${index}-settings`}
                            onClick={() =>
                              setExpandedMcpServer((current) => (current === index ? null : index))
                            }
                            className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--ios-fill)]"
                          >
                            <ChevronDown
                              size={16}
                              className={`shrink-0 text-[#7C9B88] transition-transform ${expandedMcpServer === index ? "rotate-180" : ""}`}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-[#E8FFF0]">
                                {server.name.trim() || "New server"}
                              </span>
                              <span className="block text-xs font-normal text-[#7C9B88]">
                                {server.kind === "stdio" ? "Local command" : "HTTP URL"}
                              </span>
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-normal text-[#7C9B88]">
                              <span
                                className={`size-1.5 rounded-full ${server.enabled ? "bg-[var(--ios-label)]" : "bg-[var(--ios-tertiary-label)]"}`}
                              />
                              {server.enabled ? "Enabled" : "Disabled"}
                            </span>
                          </button>
                          <div
                            id={`mcp-server-${index}-settings`}
                            role="region"
                            aria-label={`${server.name.trim() || "New server"} settings`}
                            hidden={expandedMcpServer !== index}
                            className="border-t border-[#294536] px-4 pb-4 pt-3"
                          >
                            <div className="mb-4 flex items-center justify-between gap-3">
                              <label className="flex items-center gap-2 text-sm text-[#E8FFF0]">
                                <Switch
                                  checked={server.enabled}
                                  onCheckedChange={(enabled) => updateMcpServer(index, { enabled })}
                                  aria-label={`Enable ${server.name || "MCP server"}`}
                                />{" "}
                                Enabled
                              </label>
                              <button
                                type="button"
                                className="quiet-button h-9 px-3 text-[#FB7185]"
                                aria-label={`Remove ${server.name || "MCP server"}`}
                                onClick={() => {
                                  setExpandedMcpServer((current) =>
                                    current === index
                                      ? null
                                      : current !== null && current > index
                                        ? current - 1
                                        : current,
                                  );
                                  setMcpServers((current) =>
                                    current.filter((_, itemIndex) => itemIndex !== index),
                                  );
                                  setMcpServersSaved(false);
                                  setMcpServersDirty(true);
                                }}
                              >
                                <Trash2 size={14} /> Remove
                              </button>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <label className="grid gap-1 text-xs font-medium text-[#7C9B88]">
                                Server name
                                <Input
                                  value={server.name}
                                  onChange={(event) =>
                                    updateMcpServer(index, { name: event.currentTarget.value })
                                  }
                                  placeholder="my-server"
                                  aria-label="MCP server name"
                                  className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                />
                              </label>
                              <label className="grid gap-1 text-xs font-medium text-[#7C9B88]">
                                Connection type
                                <Select
                                  value={server.kind}
                                  onValueChange={(value) => {
                                    if (value === "http") updateMcpServer(index, { kind: value });
                                    else if (value === "stdio")
                                      updateMcpServer(index, {
                                        kind: value,
                                        bearerTokenEnvVar: "",
                                        bearerToken: "",
                                        bearerTokenStored: false,
                                        oauthClientId: "",
                                        oauthCallbackUrl: "",
                                        oauthScopesText: "",
                                        oauthClientSecret: undefined,
                                        oauthSecretStored: false,
                                      });
                                  }}
                                >
                                  <SelectTrigger
                                    className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                    aria-label="MCP connection type"
                                  >
                                    <SelectValue>
                                      {(value) =>
                                        value === "stdio" ? "Local command (stdio)" : "HTTP URL"
                                      }
                                    </SelectValue>
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="http">HTTP URL</SelectItem>
                                    <SelectItem value="stdio">Local command (stdio)</SelectItem>
                                  </SelectContent>
                                </Select>
                              </label>
                              {server.kind === "http" ? (
                                <>
                                  <label className="grid gap-1 text-xs font-medium text-[#7C9B88] sm:col-span-2">
                                    MCP URL
                                    <Input
                                      value={server.url}
                                      onChange={(event) =>
                                        updateMcpServer(index, { url: event.currentTarget.value })
                                      }
                                      placeholder="https://example.com/mcp"
                                      aria-label="MCP URL"
                                      className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                    />
                                  </label>
                                  <label className="grid gap-1 text-xs font-medium text-[#7C9B88] sm:col-span-2">
                                    Bearer token (optional)
                                    <Input
                                      type="password"
                                      value={server.bearerToken ?? ""}
                                      onChange={(event) =>
                                        updateMcpServer(index, {
                                          bearerToken: event.currentTarget.value || undefined,
                                          bearerTokenEnvVar: "",
                                        })
                                      }
                                      placeholder={
                                        server.bearerTokenStored
                                          ? "Token stored; leave blank to keep it"
                                          : "Enter token"
                                      }
                                      aria-label="MCP bearer token"
                                      className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                    />
                                    <span className="font-normal text-[#7C9B88]">
                                      Stored as plaintext in ~/.lotse/credentials.json, readable
                                      only by your user account.
                                    </span>
                                  </label>
                                  {server.bearerTokenStored && (
                                    <button
                                      type="button"
                                      className="quiet-button w-fit text-[#FB7185] sm:col-span-2"
                                      onClick={() =>
                                        updateMcpServer(index, {
                                          bearerToken: "",
                                          bearerTokenStored: false,
                                        })
                                      }
                                    >
                                      Remove stored bearer token
                                    </button>
                                  )}
                                  {!!server.bearerTokenEnvVar && (
                                    <label className="grid gap-1 text-xs font-medium text-[#7C9B88] sm:col-span-2">
                                      Legacy bearer token environment variable
                                      <Input
                                        value={server.bearerTokenEnvVar}
                                        onChange={(event) =>
                                          updateMcpServer(index, {
                                            bearerTokenEnvVar: event.currentTarget.value,
                                          })
                                        }
                                        aria-label="MCP bearer token environment variable"
                                        className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                      />
                                      <span className="font-normal">
                                        Enter a token above to replace this environment variable.
                                      </span>
                                    </label>
                                  )}
                                  <label className="grid gap-1 text-xs font-medium text-[#7C9B88]">
                                    OAuth client ID{" "}
                                    {isSlackMcp(server.url) ? "(required for Slack)" : "(optional)"}
                                    <Input
                                      value={server.oauthClientId ?? ""}
                                      onChange={(event) =>
                                        updateMcpServer(index, {
                                          oauthClientId: event.currentTarget.value,
                                        })
                                      }
                                      placeholder="OAuth client ID"
                                      aria-label="OAuth client ID"
                                      className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                    />
                                  </label>
                                  <label className="grid gap-1 text-xs font-medium text-[#7C9B88]">
                                    OAuth client secret (~/.lotse/credentials.json)
                                    <Input
                                      type="password"
                                      value={server.oauthClientSecret ?? ""}
                                      onChange={(event) =>
                                        updateMcpServer(index, {
                                          oauthClientSecret: event.currentTarget.value,
                                        })
                                      }
                                      placeholder={
                                        server.oauthError
                                          ? "Saved secret unavailable"
                                          : server.oauthSecretStored
                                            ? "Stored in ~/.lotse/credentials.json"
                                            : isSlackMcp(server.url)
                                              ? "Required for Slack"
                                              : "Optional"
                                      }
                                      aria-label="OAuth client secret"
                                      className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                    />
                                  </label>
                                  {server.oauthSecretStored && (
                                    <button
                                      type="button"
                                      className="quiet-button w-fit text-[#FB7185] sm:col-span-2"
                                      onClick={() =>
                                        updateMcpServer(index, {
                                          oauthClientSecret: "",
                                          oauthSecretStored: false,
                                        })
                                      }
                                    >
                                      Remove stored OAuth secret
                                    </button>
                                  )}
                                  <label className="grid gap-1 text-xs font-medium text-[#7C9B88] sm:col-span-2">
                                    OAuth callback URL{" "}
                                    {isSlackMcp(server.url) && "(required for Slack)"}
                                    <Input
                                      value={server.oauthCallbackUrl ?? ""}
                                      onChange={(event) =>
                                        updateMcpServer(index, {
                                          oauthCallbackUrl: event.currentTarget.value,
                                        })
                                      }
                                      placeholder="http://localhost:43123/callback"
                                      aria-label="OAuth callback URL"
                                      className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                    />
                                    <span className="font-normal text-[#7C9B88]">
                                      Save to generate the complete callback URL, then copy it into
                                      your provider app. Keep the host, port, and full path
                                      unchanged.
                                    </span>
                                  </label>
                                  {!!server.oauthClientId &&
                                    !!server.oauthCallbackUrl &&
                                    !mcpServersDirty && (
                                      <button
                                        type="button"
                                        className="quiet-button w-fit sm:col-span-2"
                                        onClick={() => {
                                          void navigator.clipboard
                                            .writeText(server.oauthCallbackUrl)
                                            .catch((reason) =>
                                              setMcpServersError(
                                                `Could not copy callback URL: ${message(reason)}`,
                                              ),
                                            );
                                        }}
                                      >
                                        <Copy size={14} /> Copy callback URL
                                      </button>
                                    )}
                                  {isSlackMcp(server.url) && (
                                    <p className="text-xs text-[#7C9B88] sm:col-span-2">
                                      Use User Token Scopes in Slack OAuth &amp; Permissions. Enable
                                      MCP under Agents in your Slack app; your workspace may require
                                      admin approval.{" "}
                                      <button
                                        type="button"
                                        className="underline"
                                        onClick={() => {
                                          void openUrl(
                                            "https://docs.slack.dev/ai/slack-mcp-server/developing/",
                                          ).catch((reason) => setMcpServersError(message(reason)));
                                        }}
                                      >
                                        Slack setup guide
                                      </button>
                                    </p>
                                  )}
                                  {server.oauthError && (
                                    <p
                                      role="alert"
                                      className="text-xs text-[#FB7185] sm:col-span-2"
                                    >
                                      {server.oauthError}
                                    </p>
                                  )}
                                  <label className="grid gap-1 text-xs font-medium text-[#7C9B88] sm:col-span-2">
                                    OAuth scopes{" "}
                                    {isSlackMcp(server.url)
                                      ? "(required Slack user token scopes)"
                                      : "(space or comma separated)"}
                                    <Input
                                      value={server.oauthScopesText}
                                      onChange={(event) =>
                                        updateMcpServer(index, {
                                          oauthScopesText: event.currentTarget.value,
                                        })
                                      }
                                      placeholder="search:read.public channels:history"
                                      aria-label="OAuth scopes"
                                      className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                    />
                                  </label>
                                  {!server.bearerTokenEnvVar &&
                                    !server.bearerTokenStored &&
                                    !server.bearerToken && (
                                      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                                        <button
                                          type="button"
                                          className="quiet-button"
                                          disabled={
                                            !server.enabled ||
                                            mcpServersDirty ||
                                            mcpLoginPending !== null
                                          }
                                          onClick={() => void loginMcp(server.name)}
                                        >
                                          {mcpLoginPending === server.name
                                            ? mcpLoginStarted === server.name
                                              ? "Waiting for sign-in…"
                                              : "Opening sign-in…"
                                            : mcpAuthStatuses[server.name]?.toLowerCase() ===
                                                "oauth"
                                              ? "Reconnect OAuth"
                                              : "Connect with OAuth"}
                                        </button>
                                        <span role="status" className="text-xs text-[#7C9B88]">
                                          {mcpServersDirty
                                            ? "Save servers before connecting."
                                            : mcpLoginStarted === server.name
                                              ? "Complete sign-in in your browser."
                                              : mcpAuthStatuses[server.name]?.toLowerCase() ===
                                                  "oauth"
                                                ? "Signed in with OAuth"
                                                : mcpAuthStatuses[server.name] === "missingSecret"
                                                  ? "Saved secret missing"
                                                  : mcpAuthStatuses[server.name] === "notLoggedIn"
                                                    ? "Sign-in required"
                                                    : ""}
                                        </span>
                                      </div>
                                    )}
                                </>
                              ) : (
                                <>
                                  <label className="grid gap-1 text-xs font-medium text-[#7C9B88] sm:col-span-2">
                                    Command
                                    <Input
                                      value={server.command}
                                      onChange={(event) =>
                                        updateMcpServer(index, {
                                          command: event.currentTarget.value,
                                        })
                                      }
                                      placeholder="/absolute/path/to/server"
                                      aria-label="MCP command"
                                      className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                                    />
                                  </label>
                                  <label className="grid gap-1 text-xs font-medium text-[#7C9B88]">
                                    Arguments, one per line
                                    <Textarea
                                      value={server.argsText}
                                      onChange={(event) =>
                                        updateMcpServer(index, {
                                          argsText: event.currentTarget.value,
                                        })
                                      }
                                      aria-label="MCP command arguments"
                                      className="min-h-24 border-[#294536] bg-[#050807] font-mono text-[#E8FFF0]"
                                    />
                                  </label>
                                  <label className="grid gap-1 text-xs font-medium text-[#7C9B88]">
                                    Environment, KEY=value per line
                                    <Textarea
                                      value={server.envText}
                                      onChange={(event) =>
                                        updateMcpServer(index, {
                                          envText: event.currentTarget.value,
                                        })
                                      }
                                      aria-label="MCP environment variables"
                                      className="min-h-24 border-[#294536] bg-[#050807] font-mono text-[#E8FFF0]"
                                    />
                                  </label>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                      {mcpServersLoaded && mcpServers.length === 0 && (
                        <p className="rounded-xl border border-[#294536] bg-[#111A15] px-5 py-4 text-sm text-[#7C9B88]">
                          No additional MCP servers configured.
                        </p>
                      )}
                    </fieldset>
                    {mcpLoginPending && (
                      <div
                        role="status"
                        className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-[#294536] p-3 text-sm text-[#7C9B88]"
                      >
                        <span>
                          {mcpLoginStarted
                            ? `Complete ${mcpLoginPending} sign-in in your browser, or cancel to retry.`
                            : `Opening ${mcpLoginPending} sign-in…`}
                        </span>
                        <button
                          type="button"
                          className="quiet-button shrink-0"
                          disabled={!mcpLoginStarted || mcpLoginCancelling}
                          onClick={() => void cancelMcpLogin()}
                        >
                          {mcpLoginCancelling ? "Cancelling…" : "Cancel sign-in"}
                        </button>
                      </div>
                    )}
                    {mcpServersError && (
                      <p role="alert" className="mt-3 text-sm text-[#FB7185]">
                        {mcpServersError}
                      </p>
                    )}
                    {mcpServersSaved && (
                      <p role="status" className="mt-3 text-sm text-[#7C9B88]">
                        MCP servers saved. Changes apply to the next chat turn.
                      </p>
                    )}
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        className="accent-button"
                        disabled={
                          !mcpServersLoaded ||
                          mcpServersSaving ||
                          mcpLoginPending !== null ||
                          !mcpServersDirty
                        }
                        onClick={() => void saveMcpServers()}
                      >
                        {mcpServersSaving ? "Saving…" : "Save MCP servers"}
                      </button>
                    </div>
                  </section>
                </div>
                <div hidden={settingsPage !== "github"} data-settings-page="github">
                  <GitHubSettings github={githubInbox} />
                </div>
                <div hidden={settingsPage !== "telegram"} data-settings-page="telegram">
                  {settingsPage === "telegram" && (
                    <Suspense fallback={null}>
                      <TelegramSettings
                        key={repositoryRoot ?? "none"}
                        repositoryRoot={repositoryRoot}
                        status={telegram.status}
                        onChange={(status) => {
                          if (repositoryRef.current?.rootPath === repositoryRoot)
                            telegram.updateStatus(status);
                        }}
                      />
                    </Suspense>
                  )}
                  {telegram.error && (
                    <p role="alert" className="mt-3 text-sm text-[#FB7185]">
                      {telegram.error}
                    </p>
                  )}
                </div>
                <div hidden={settingsPage !== "credentials"} data-settings-page="credentials">
                  {browserSupported && settingsPage === "credentials" && (
                    <WebsiteCredentialsSettings />
                  )}
                </div>
                <div hidden={settingsPage !== "repository"} data-settings-page="repository">
                  <section className="mt-10">
                    <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">
                      Git & commands
                    </h2>
                    <div className="overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5">
                      <label className="flex cursor-pointer items-center justify-between gap-5 py-5 text-[#E8FFF0]">
                        <span>
                          <span className="block font-semibold">
                            Automatically fetch and pull branches
                          </span>
                          <span className="mt-1 block text-sm text-[#7C9B88]">
                            On branch switch or task start from a branch, fetch origin and fast
                            forward tracked local branches.
                          </span>
                        </span>
                        <Switch
                          checked={autoFetchPullOnBranchSwitch}
                          onCheckedChange={setAutoFetchPullOnBranchSwitch}
                          aria-label="Automatically fetch and pull branches"
                          className="shrink-0"
                        />
                      </label>
                      <div className="border-t border-[#294536]" />
                      <div className="py-5 sm:flex sm:items-start sm:justify-between sm:gap-5">
                        <div>
                          <h3 className="font-semibold text-[#E8FFF0]">Run command</h3>
                          <p className="mt-1 text-sm text-[#7C9B88]">
                            {repository
                              ? "Runs from the repository root."
                              : "Open a repository to configure a command."}
                          </p>
                        </div>
                        <div className="mt-3 w-full sm:mt-0 sm:max-w-sm">
                          <Input
                            value={settingsRunCommandDraft}
                            disabled={!repository}
                            onChange={(event) =>
                              setSettingsRunCommandDraft(event.currentTarget.value)
                            }
                            placeholder="npm test"
                            className="h-9 w-full rounded-md border border-[#294536] bg-[#050807] px-3 text-sm text-[#E8FFF0] outline-none placeholder:text-[#7C9B88] focus:border-[var(--ios-label)] disabled:opacity-50"
                          />
                          <div className="mt-3 flex flex-wrap justify-end gap-2">
                            {!!runCommand && (
                              <button
                                type="button"
                                onClick={() => {
                                  saveRunCommand("");
                                  setSettingsRunCommandDraft("");
                                }}
                                className="quiet-button text-[#fb7185]"
                              >
                                Remove
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!repository || !settingsRunCommandDraft.trim()}
                              onClick={() => saveRunCommand(settingsRunCommandDraft)}
                              className="accent-button"
                            >
                              Save command
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="border-t border-[#294536] py-5 sm:flex sm:items-start sm:justify-between sm:gap-5">
                        <div>
                          <h3 className="font-semibold text-[#E8FFF0]">Orphaned worktrees</h3>
                          <p className="mt-1 text-sm text-[#7C9B88]">
                            Remove Lotse worktrees left behind by deleted tasks in this repository.
                            Git branches remain.
                          </p>
                          {worktreeCleanupStatus && (
                            <p
                              role={worktreeCleanupStatus.error ? "alert" : "status"}
                              className={`mt-2 text-sm ${worktreeCleanupStatus.error ? "text-[#FB7185]" : "text-[#7C9B88]"}`}
                            >
                              {worktreeCleanupStatus.message}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void cleanUpOrphanedWorktrees()}
                          disabled={
                            !repository ||
                            taskStorageRoot !== repository.rootPath ||
                            worktreeCleanupBusy
                          }
                          className="quiet-button mt-3 shrink-0 disabled:opacity-50 sm:mt-0"
                        >
                          {worktreeCleanupBusy ? "Working…" : "Clean up worktrees"}
                        </button>
                      </div>
                    </div>
                  </section>
                </div>
                <div hidden={settingsPage !== "diagnostics"} data-settings-page="diagnostics">
                  <PerformanceDiagnostics />
                </div>
              </SettingsLayout>
            )}
            {workspaceMode === "feed" && !settingsOpen && repository && (
              <>
                <div>{workspaceErrorBanner}</div>
                <FeedWorkspace
                  key={repository.rootPath}
                  repositoryRoot={repository.rootPath}
                  tasks={tasks}
                  onOpenTask={(id) => {
                    const task = tasksRef.current.find((item) => item.id === id);
                    if (!task) {
                      setError("This task is no longer available in this repository.");
                      return;
                    }
                    setZenMode(false);
                    openBoardTask(task, "detail");
                  }}
                />
              </>
            )}
            <div
              ref={taskGridRef}
              className={`${settingsOpen || workspaceMode === "feed" ? "hidden" : "grid"} min-h-0 flex-1`}
              style={{
                gridTemplateColumns:
                  memoryMode && repository
                    ? `${sidebarWidths.left}px minmax(0, 1fr)`
                    : zenMode
                      ? "minmax(0, 1fr)"
                      : inlineTaskMode && repository
                        ? `${taskColumns.tasks}px minmax(0, 1fr)`
                        : tasksTabActive && boardMode && repository
                          ? "minmax(0, 1fr)"
                          : tasksTabActive && repository
                            ? `${taskColumns.tasks}px minmax(0, 1fr) ${taskColumns.changes}px`
                            : emptyWorkspaceComparison
                              ? agentChatExpanded
                                ? "0px minmax(0, 1fr) 0px"
                                : `0px minmax(0, 1fr) min(${sidebarWidths.right}px, 100%)`
                              : repository
                                ? `${sidebarWidths.left}px minmax(0, 1fr) min(${sidebarWidths.right}px, max(0px, calc(100% - ${sidebarWidths.left}px)))`
                                : `${sidebarWidths.left}px minmax(0, 1fr)`,
              }}
            >
              {repository && (
                <MemoryWorkspace
                  key={repository.rootPath}
                  repositoryRoot={repository.rootPath}
                  flushRef={memoryFlushRef}
                  openRef={memoryOpenRef}
                  visible={memoryMode}
                  workspaceErrorBanner={memoryMode ? workspaceErrorBanner : null}
                />
              )}
              {!zenMode && !tasksTabActive && !memoryMode && !emptyWorkspaceComparison && (
                <aside className="ios-file-list relative z-10 flex min-h-0 flex-col border-r border-[#294536] bg-[#0B110E]">
                  <div className="ios-file-sidebar-header">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="text-[13px] font-semibold text-[#7C9B88]">Changes</h2>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          className="ios-sidebar-more-button"
                          aria-label="File list options"
                          title="File list options"
                        >
                          <Ellipsis size={17} />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          className="w-40 border border-[#294536] bg-[#111A15] p-1.5"
                        >
                          <DropdownMenuItem
                            onClick={() => setExpandedFolders(expandedFolderPaths(visibleFiles))}
                          >
                            Expand all
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setExpandedFolders(new Set())}>
                            Collapse all
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <div
                      className="ios-sidebar-divider ios-sidebar-search-divider"
                      aria-hidden="true"
                    />
                    <label className="ios-sidebar-search mt-2">
                      <Search size={13} />
                      <input
                        value={filter}
                        onChange={(event) => setFilter(event.currentTarget.value)}
                        placeholder="Search files"
                        className="min-w-0 flex-1 bg-transparent text-sm text-[#E8FFF0] outline-none placeholder:text-[#7C9B88]"
                      />
                    </label>
                  </div>
                  <nav
                    className="ios-source-list min-h-0 flex-1 overflow-y-auto"
                    aria-label="Changed files"
                  >
                    <FileTreeView
                      tree={fileTree}
                      parentPath=""
                      depth={0}
                      expandedFolders={expandedFolders}
                      approvedFiles={approvedFiles}
                      onToggle={toggleFolder}
                      selectedPath={selectedFile?.path}
                      onSelect={(file) => {
                        setWorkspaceMode("workspace");
                        selectChangedFile(file);
                      }}
                    />
                    {repository && comparison && !visibleFiles.length && (
                      <p className="px-2 py-8 text-center text-sm text-[#7C9B88]">
                        No matching files
                      </p>
                    )}
                  </nav>
                  {comparisonMode === "workingCopy" && comparison?.files.length ? (
                    <section
                      className="ios-commit-section"
                      aria-label={
                        repository?.hasOrigin ? "Commit and push changes" : "Commit changes"
                      }
                    >
                      <div className="ios-chat-composer">
                        <textarea
                          value={commitMessage}
                          onChange={(event) => setCommitMessage(event.currentTarget.value)}
                          onKeyDown={(event) => {
                            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                              event.preventDefault();
                              void commitChanges();
                            }
                          }}
                          disabled={commitRunning || commitGenerating || fileEditDirty}
                          maxLength={4_000}
                          rows={2}
                          placeholder="Commit message"
                          aria-label="Commit message"
                          className="ios-chat-textarea ios-commit-message"
                        />
                        <div className="ios-commit-actions">
                          <button
                            type="button"
                            onClick={() => void generateCommitMessage()}
                            disabled={commitRunning || commitGenerating || fileEditDirty}
                            className="ios-commit-generate"
                          >
                            {commitGenerating ? (
                              <LoaderCircle size={13} className="animate-spin" />
                            ) : (
                              <Sparkles size={13} />
                            )}{" "}
                            {commitGenerating ? "Generating…" : "Generate"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void commitChanges()}
                            disabled={
                              !commitMessage.trim() ||
                              commitRunning ||
                              commitGenerating ||
                              aiChatRunning ||
                              fileEditDirty
                            }
                            className="accent-button ios-commit-button"
                          >
                            {commitRunning ? (
                              <LoaderCircle size={14} className="animate-spin" />
                            ) : (
                              <Check size={15} />
                            )}
                            {commitRunning
                              ? repository?.hasOrigin
                                ? "Committing & pushing…"
                                : "Committing…"
                              : repository?.hasOrigin
                                ? "Commit & Push"
                                : "Commit"}
                          </button>
                        </div>
                      </div>
                      <p className="ios-commit-caption">
                        {repository?.hasOrigin
                          ? "Stages, commits, and pushes all current changes."
                          : "Stages and commits all current changes."}{" "}
                        ⌘↵ to run.
                      </p>
                    </section>
                  ) : null}
                  <button
                    type="button"
                    aria-label="Resize file sidebar"
                    onPointerDown={(event) => startResizing("left", event)}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowLeft") resizeSidebar("left", sidebarWidths.left - 16);
                      if (event.key === "ArrowRight")
                        resizeSidebar("left", sidebarWidths.left + 16);
                    }}
                    className="sidebar-resize-handle right-[-4px]"
                  />
                </aside>
              )}

              <section
                className={`ios-workspace min-h-0 min-w-0 flex-col bg-[#0B110E] ${tasksTabActive ? "task-mode-list relative border-r border-[#294536]" : ""} ${memoryMode || agentChatExpanded || zenMode ? "hidden" : "flex"}`}
                style={{ gridColumn: tasksTabActive ? "1" : "2" }}
              >
                {!memoryMode && !tasksTabActive && workspaceErrorBanner}
                <div className="min-h-0 flex flex-1 flex-col">
                  {tasksTabActive ? (
                    <>
                      <div className="ios-file-sidebar-header task-list-header flex shrink-0 items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
                          <h2>Tasks</h2>
                          <div role="group" aria-label="Task view" className="task-view-switch">
                            <button
                              type="button"
                              aria-pressed={taskView === "list"}
                              onClick={() => {
                                setTaskView("list");
                                setBoardDrawerOpen(false);
                                setBoardAddingSubtaskId(null);
                              }}
                            >
                              <ListTodo size={14} /> List
                            </button>
                            <button
                              type="button"
                              aria-pressed={taskView === "kanban"}
                              onClick={() => {
                                setTaskView("kanban");
                                setBoardDrawerOpen(false);
                              }}
                            >
                              <LayoutGrid size={14} /> Kanban
                            </button>
                            <button
                              type="button"
                              aria-pressed={taskView === "gantt"}
                              onClick={() => {
                                setTaskView("gantt");
                                setBoardDrawerOpen(false);
                              }}
                            >
                              <ChartGantt size={14} /> Gantt
                            </button>
                          </div>
                          <TaskFilter
                            value={taskFilter}
                            onChange={setTaskFilter}
                            fields={taskFilterOptions}
                            error={parsedTaskFilter.error}
                          />
                          <button
                            type="button"
                            className="quiet-button px-2 py-1"
                            onClick={() => setTaskArchiveOpen(true)}
                          >
                            <Archive size={14} /> Archive
                          </button>
                        </div>
                        <NewTaskButton
                          key={repository?.rootPath}
                          statuses={boardStatusColumns}
                          defaultStatus={taskStatuses.defaultStatus}
                          onCreate={({ status, ...draft }) => createTask(null, status, draft)}
                        />
                      </div>
                      {taskView === "gantt" ? (
                        <TaskGantt
                          tasks={filteredTasks}
                          groups={filteredBoardGroups}
                          onOpenTask={(task) => openBoardTask(task, "detail")}
                          renderTaskOptions={renderTaskOptions}
                          renderStatusOptions={(group) =>
                            renderStatusOptions(group.status, group.label)
                          }
                          renderAgentStatus={(task) => {
                            const run = taskRuns[task.id];
                            const attention = taskAttention(task, run);
                            if (run?.input || run?.approval) {
                              const label = run.input
                                ? "Agent awaiting input"
                                : "Agent awaiting approval";
                              return (
                                <span
                                  role="img"
                                  aria-label={label}
                                  title={label}
                                  className="task-attention task-attention-waiting"
                                >
                                  <CircleAlert size={12} />
                                </span>
                              );
                            }
                            if (run || taskStartingIds.has(task.id))
                              return (
                                <span
                                  role="img"
                                  aria-label="Agent working"
                                  title={run?.status ?? "Agent starting"}
                                >
                                  <LoaderCircle size={13} className="animate-spin" />
                                </span>
                              );
                            return attention ? (
                              <span
                                role="img"
                                aria-label={attention}
                                title={attention}
                                className="task-attention"
                              >
                                <CircleAlert size={12} />
                              </span>
                            ) : null;
                          }}
                        />
                      ) : taskView === "kanban" ? (
                        <div className="task-board-scroll min-h-0 flex-1 overflow-x-auto overflow-y-hidden px-4 pb-4">
                          <div className="task-board flex h-full min-h-0 items-stretch gap-3">
                            <DragDropProvider
                              onDragMove={previewBoardDrag}
                              onDragOver={overBoardDrag}
                              onDragEnd={endBoardDrag}
                            >
                              {filteredBoardGroups.map((group) => {
                                const draftKey = `status:${group.status}`;
                                return (
                                  <Fragment key={group.key}>
                                    <BoardColumnTarget id={group.key} board>
                                      {({ ref, isDropTarget }) => (
                                        <section
                                          ref={ref}
                                          data-drop-target={
                                            boardDropTarget?.status === group.status || isDropTarget
                                          }
                                          className={`task-board-column flex h-full min-h-0 flex-col rounded-xl border ${boardDropTarget?.status === group.status || isDropTarget ? "border-[#A3FF12] bg-[#183522]" : "border-[#294536] bg-[#111A15]"}`}
                                          aria-label={`${group.label} tasks`}
                                        >
                                          <header className="flex min-h-12 items-center gap-2 border-b border-[#294536] px-3">
                                            <ListTodo size={15} className="text-[#7C9B88]" />
                                            <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                                              {group.label}
                                            </span>
                                            <span className="text-xs text-[#7C9B88]">
                                              {group.tasks.length}
                                            </span>
                                            {renderStatusOptions(group.status, group.label)}
                                          </header>
                                          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain p-2">
                                            {group.tasks.map((task, index) => {
                                              const parent = task.parentId
                                                ? tasks.find((item) => item.id === task.parentId)
                                                : null;
                                              const run = taskRuns[task.id];
                                              const attention = taskAttention(task, run);
                                              const color = taskColors.find(
                                                (item) => item.value === task.color,
                                              )!;
                                              const visibleCustomFields = customFields.filter(
                                                (field) =>
                                                  field.showOnCards &&
                                                  taskCustomFieldLabel(task, field),
                                              );
                                              return (
                                                <SortableBoardTask
                                                  key={task.id}
                                                  id={task.id}
                                                  index={index}
                                                  group={group.key}
                                                >
                                                  {({ ref, isDragging }) => (
                                                    <div
                                                      ref={ref}
                                                      tabIndex={0}
                                                      role="group"
                                                      data-drop-position={
                                                        boardDropTarget?.taskId === task.id
                                                          ? boardDropTarget.position
                                                          : undefined
                                                      }
                                                      aria-label={`Drag ${task.title}`}
                                                      onClick={(event) => {
                                                        if (
                                                          event.currentTarget.contains(
                                                            event.target as Node,
                                                          ) &&
                                                          !event.defaultPrevented &&
                                                          !(event.target as HTMLElement).closest(
                                                            "button, input, textarea",
                                                          )
                                                        )
                                                          openBoardTask(task);
                                                      }}
                                                      className={`task-board-card rounded-lg border bg-[#0B110E] p-3 ${isDragging ? "task-row-dragging" : ""}`}
                                                      style={{
                                                        borderLeftColor:
                                                          task.color === "clear"
                                                            ? undefined
                                                            : color.color,
                                                        borderLeftWidth:
                                                          task.color === "clear" ? undefined : 3,
                                                      }}
                                                    >
                                                      <div className="flex items-start gap-2">
                                                        <button
                                                          type="button"
                                                          onClick={() => openBoardTask(task)}
                                                          className="pointer-events-none min-w-0 flex-1 break-words text-left text-sm font-medium text-[#E8FFF0] hover:underline"
                                                        >
                                                          {task.title}
                                                          <TaskNumber number={task.number} />
                                                        </button>
                                                        {renderTaskOptions(task)}
                                                      </div>
                                                      {parent && (
                                                        <p
                                                          className="mt-1 truncate text-[11px] text-[#7C9B88]"
                                                          title={parent.title}
                                                        >
                                                          ↳ {parent.title}
                                                        </p>
                                                      )}
                                                      {(visibleCustomFields.length > 0 ||
                                                        attention ||
                                                        (run && !run.input && !run.approval)) && (
                                                        <div className="mt-2 flex flex-wrap items-start gap-x-3 gap-y-1">
                                                          {visibleCustomFields.map(
                                                            (field, fieldIndex) => (
                                                              <span
                                                                key={field.id}
                                                                className={`min-w-0 max-w-full text-xs text-[#7C9B88] ${fieldIndex > 0 ? "border-l border-[#7C9B88]/35 pl-3" : ""} ${field.multiline ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "truncate"}`}
                                                                title={`${field.name}: ${taskCustomFieldLabel(task, field)}`}
                                                              >
                                                                {field.name}:{" "}
                                                                <TaskCustomFieldValue
                                                                  task={task}
                                                                  field={field}
                                                                />
                                                              </span>
                                                            ),
                                                          )}
                                                          {attention && (
                                                            <span
                                                              role="status"
                                                              className={`task-attention ${run?.input || run?.approval ? "task-attention-waiting" : ""}`}
                                                            >
                                                              <CircleAlert size={12} />
                                                              {attention}
                                                            </span>
                                                          )}
                                                          {run && !run.input && !run.approval && (
                                                            <LoaderCircle
                                                              size={13}
                                                              className="shrink-0 animate-spin"
                                                              aria-label="Task running"
                                                            />
                                                          )}
                                                        </div>
                                                      )}
                                                      {boardAddingSubtaskId === task.id && (
                                                        <form
                                                          onSubmit={(event) => {
                                                            event.preventDefault();
                                                            createTask(task.id, group.status);
                                                          }}
                                                          className="mt-2 flex gap-1"
                                                        >
                                                          <Input
                                                            autoFocus
                                                            value={newTaskDrafts[task.id] ?? ""}
                                                            onChange={(event) => {
                                                              const value =
                                                                event.currentTarget.value;
                                                              setNewTaskDrafts((current) => ({
                                                                ...current,
                                                                [task.id]: value,
                                                              }));
                                                            }}
                                                            onKeyDown={(event) => {
                                                              if (event.key === "Escape")
                                                                setBoardAddingSubtaskId(null);
                                                            }}
                                                            placeholder="Subtask title"
                                                            aria-label={`New subtask for ${task.title}`}
                                                            className="h-8 min-w-0 flex-1 px-2 text-xs"
                                                          />
                                                          <button
                                                            type="submit"
                                                            className="quiet-button h-8 px-2 text-xs"
                                                          >
                                                            Add
                                                          </button>
                                                        </form>
                                                      )}
                                                    </div>
                                                  )}
                                                </SortableBoardTask>
                                              );
                                            })}
                                          </div>
                                          <form
                                            onSubmit={(event) => {
                                              event.preventDefault();
                                              createTask(null, group.status);
                                            }}
                                            className="flex shrink-0 gap-1 border-t border-[#294536] p-2"
                                          >
                                            <Input
                                              value={newTaskDrafts[draftKey] ?? ""}
                                              onChange={(event) => {
                                                const value = event.currentTarget.value;
                                                setNewTaskDrafts((current) => ({
                                                  ...current,
                                                  [draftKey]: value,
                                                }));
                                              }}
                                              placeholder="Add task…"
                                              aria-label={`Add task to ${group.label}`}
                                              className="h-8 min-w-0 flex-1 px-2 text-xs"
                                            />
                                            <button
                                              type="submit"
                                              className="quiet-button h-8 px-2 text-xs"
                                              aria-label={`Create task in ${group.label}`}
                                            >
                                              <Plus size={15} />
                                            </button>
                                          </form>
                                        </section>
                                      )}
                                    </BoardColumnTarget>
                                  </Fragment>
                                );
                              })}
                            </DragDropProvider>
                          </div>
                        </div>
                      ) : (
                        <div className="task-list-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
                          <div className="w-full">
                            <DragDropProvider onDragEnd={endTaskDrag}>
                              <div className="task-list">
                                {taskGroups.map((group) => (
                                  <Fragment key={group.key}>
                                    <BoardColumnTarget id={group.key}>
                                      {({ ref, isDropTarget }) => (
                                        <div
                                          ref={ref}
                                          className={`task-status-row flex min-h-10 items-center gap-2 px-3 py-1.5 ${isDropTarget ? "bg-[#294536] ring-1 ring-inset ring-[#52745d]" : ""}`}
                                        >
                                          {!isTaskFilterActive && (
                                            <button
                                              type="button"
                                              aria-expanded={!collapsedTaskIds.has(group.key)}
                                              aria-label={`${collapsedTaskIds.has(group.key) ? "Expand" : "Collapse"} ${group.label}`}
                                              onClick={() =>
                                                setCollapsedTaskIds((current) => {
                                                  const next = new Set(current);
                                                  if (next.has(group.key)) next.delete(group.key);
                                                  else next.add(group.key);
                                                  return next;
                                                })
                                              }
                                              className="grid size-5 shrink-0 place-items-center text-[#7C9B88]"
                                            >
                                              {collapsedTaskIds.has(group.key) ? (
                                                <ChevronRight size={14} />
                                              ) : (
                                                <ChevronDown size={14} />
                                              )}
                                            </button>
                                          )}
                                          <ListTodo size={15} className="shrink-0 text-[#7C9B88]" />
                                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#E8FFF0]">
                                            {group.label}
                                          </span>
                                          <span className="text-xs text-[#7C9B88]">
                                            {group.tasks.length}
                                          </span>
                                          {renderStatusOptions(group.status, group.label)}
                                        </div>
                                      )}
                                    </BoardColumnTarget>
                                    {(isTaskFilterActive || !collapsedTaskIds.has(group.key)) && (
                                      <>
                                        {group.tasks.map((task) => {
                                          const index = visibleTaskIndexes.get(task.id)!;
                                          const run = taskRuns[task.id];
                                          const attention = taskAttention(task, run);
                                          const hasChildren =
                                            !isTaskFilterActive && taskLayout.parents.has(task.id);
                                          const collapsed = collapsedTaskIds.has(task.id);
                                          const color = taskColors.find(
                                            (item) => item.value === task.color,
                                          )!;
                                          const status = run?.input
                                            ? "Awaiting input"
                                            : run && !task.completed
                                              ? "Working…"
                                              : boardStatusColumns.find(
                                                  (item) => item.id === taskBoardStatus(task),
                                                )?.label;
                                          const readyToPlan =
                                            !task.completed &&
                                            (task.manualStatus === null ||
                                              task.manualStatus === "inbox") &&
                                            !run &&
                                            !task.planReady;
                                          const closingParents =
                                            taskLayout.closingParents.get(task.id) ?? [];
                                          return (
                                            <SortableTask key={task.id} id={task.id} index={index}>
                                              {({ ref, handleRef, isDragging }) => (
                                                <Fragment>
                                                  <div
                                                    ref={ref}
                                                    role="group"
                                                    aria-label={task.title}
                                                    onClick={(event) => {
                                                      if (
                                                        !(event.target as HTMLElement).closest(
                                                          "button, input, textarea",
                                                        )
                                                      )
                                                        openBoardTask(task);
                                                    }}
                                                    style={{
                                                      paddingLeft: `${12 + taskLayout.depths.get(task.id)! * 16}px`,
                                                    }}
                                                    className={`task-row grid gap-2 py-2 pr-3 ${isDragging ? "task-row-dragging" : ""} ${selectedTaskId === task.id ? "bg-[#183522]" : "hover:bg-[#111A15]"}`}
                                                  >
                                                    <button
                                                      ref={handleRef}
                                                      type="button"
                                                      className="task-drag-handle mt-[2px] self-start"
                                                      aria-label={`Drag ${task.title}`}
                                                    >
                                                      <GripVertical size={16} />
                                                    </button>
                                                    <button
                                                      type="button"
                                                      role="checkbox"
                                                      aria-checked={task.completed}
                                                      aria-label={`Completion: ${task.title}`}
                                                      onClick={() => {
                                                        const next = !task.completed
                                                          ? "done"
                                                          : taskStatuses.defaultStatus === "done"
                                                            ? boardStatusColumns.find(
                                                                (status) => status.id !== "done",
                                                              )?.id
                                                            : taskStatuses.defaultStatus;
                                                        if (next) setTaskStatus(task.id, next);
                                                      }}
                                                      style={{
                                                        borderColor:
                                                          task.color === "clear"
                                                            ? undefined
                                                            : color.color,
                                                        borderWidth: task.color === "clear" ? 1 : 2,
                                                        backgroundColor:
                                                          task.completed && task.color !== "clear"
                                                            ? color.color
                                                            : undefined,
                                                        color:
                                                          task.completed && task.color !== "clear"
                                                            ? "white"
                                                            : undefined,
                                                      }}
                                                      className="task-check mt-[3px] grid size-6 shrink-0 self-start place-items-center rounded-full border text-[#39FF88]"
                                                    >
                                                      {task.completed && <Check size={13} />}
                                                    </button>
                                                    <div className="task-row-content min-w-0">
                                                      <div className="task-row-heading flex min-w-0 items-start gap-1">
                                                        {hasChildren && (
                                                          <button
                                                            type="button"
                                                            aria-expanded={!collapsed}
                                                            aria-label={`${collapsed ? "Expand" : "Collapse"} ${task.title}`}
                                                            onClick={(event) => {
                                                              event.stopPropagation();
                                                              setCollapsedTaskIds((current) => {
                                                                const next = new Set(current);
                                                                if (next.has(task.id))
                                                                  next.delete(task.id);
                                                                else next.add(task.id);
                                                                return next;
                                                              });
                                                            }}
                                                            className="mt-[3px] grid size-6 shrink-0 place-items-center text-[#7C9B88] hover:text-[#E8FFF0]"
                                                          >
                                                            {collapsed ? (
                                                              <ChevronRight size={15} />
                                                            ) : (
                                                              <ChevronDown size={15} />
                                                            )}
                                                          </button>
                                                        )}
                                                        <button
                                                          type="button"
                                                          onClick={() => openBoardTask(task)}
                                                          className={`min-w-0 flex-1 break-words text-left text-sm font-medium ${task.completed ? "line-through opacity-60" : ""}`}
                                                        >
                                                          {task.title}
                                                          <TaskNumber number={task.number} />
                                                        </button>
                                                      </div>
                                                      {(run || status || attention) && (
                                                        <div className="task-row-meta flex flex-wrap items-center gap-1.5 text-xs text-[#7C9B88]">
                                                          {run && !run.input && !run.approval && (
                                                            <LoaderCircle
                                                              size={14}
                                                              className="animate-spin"
                                                              aria-label="Planning"
                                                            />
                                                          )}
                                                          {status}
                                                          {attention && (
                                                            <span
                                                              role="status"
                                                              className={`task-attention ${run?.input || run?.approval ? "task-attention-waiting" : ""}`}
                                                            >
                                                              <CircleAlert size={12} />
                                                              {attention}
                                                            </span>
                                                          )}
                                                        </div>
                                                      )}
                                                      {customFields
                                                        .filter(
                                                          (field) =>
                                                            field.showOnCards &&
                                                            taskCustomFieldLabel(task, field),
                                                        )
                                                        .map((field) => (
                                                          <div
                                                            key={field.id}
                                                            className={`text-xs text-[var(--ios-secondary-label)] ${field.multiline ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "truncate"}`}
                                                            title={`${field.name}: ${taskCustomFieldLabel(task, field)}`}
                                                          >
                                                            {field.name}:{" "}
                                                            <TaskCustomFieldValue
                                                              task={task}
                                                              field={field}
                                                            />
                                                          </div>
                                                        ))}
                                                    </div>
                                                    <DropdownMenu>
                                                      <DropdownMenuTrigger
                                                        className="task-status-button mt-[3px] self-start"
                                                        aria-label="Task options"
                                                        title="Task options"
                                                      >
                                                        <Ellipsis size={15} />
                                                      </DropdownMenuTrigger>
                                                      <DropdownMenuContent
                                                        align="end"
                                                        className="min-w-40"
                                                      >
                                                        {readyToPlan && (
                                                          <DropdownMenuItem
                                                            onClick={() => {
                                                              selectTask(task);
                                                              void sendTaskMessage(
                                                                task,
                                                                "plan",
                                                                task.title,
                                                              );
                                                            }}
                                                          >
                                                            Start planning
                                                          </DropdownMenuItem>
                                                        )}
                                                        <DropdownMenuGroup>
                                                          <DropdownMenuLabel>
                                                            Status
                                                          </DropdownMenuLabel>
                                                          {boardStatusColumns.map(
                                                            ({ id, label }) => (
                                                              <DropdownMenuItem
                                                                key={id}
                                                                onClick={() =>
                                                                  setTaskStatus(task.id, id)
                                                                }
                                                              >
                                                                {label}
                                                                {taskBoardStatus(task) === id && (
                                                                  <Check className="ml-auto" />
                                                                )}
                                                              </DropdownMenuItem>
                                                            ),
                                                          )}
                                                        </DropdownMenuGroup>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuGroup>
                                                          <DropdownMenuLabel className="flex items-center gap-1.5">
                                                            <Palette size={13} /> Color label
                                                          </DropdownMenuLabel>
                                                          {taskColors.map((item) => (
                                                            <DropdownMenuItem
                                                              key={item.value}
                                                              onClick={() =>
                                                                updateTask(task.id, (current) => ({
                                                                  ...current,
                                                                  color: item.value,
                                                                }))
                                                              }
                                                            >
                                                              <span
                                                                className={`task-color-dot ${item.value === "clear" ? "task-color-dot-clear" : ""}`}
                                                                style={{
                                                                  backgroundColor: item.color,
                                                                }}
                                                              />
                                                              {item.label}
                                                              {task.color === item.value && (
                                                                <Check className="ml-auto" />
                                                              )}
                                                            </DropdownMenuItem>
                                                          ))}
                                                        </DropdownMenuGroup>
                                                        <DropdownMenuSeparator />
                                                        {renderArchiveTaskOption(task)}
                                                        <DropdownMenuItem
                                                          variant="destructive"
                                                          disabled={protectedTaskIds.has(task.id)}
                                                          onClick={() =>
                                                            confirmDeleteTasks(
                                                              taskSubtreeIds(tasks, [task.id]),
                                                            )
                                                          }
                                                        >
                                                          <Trash2 size={13} /> Delete task
                                                        </DropdownMenuItem>
                                                      </DropdownMenuContent>
                                                    </DropdownMenu>
                                                  </div>
                                                  {closingParents.map((parent) => (
                                                    <TaskCreateRow
                                                      key={`new-${parent.id}`}
                                                      depth={taskLayout.depths.get(parent.id)! + 1}
                                                      parent
                                                      value={newTaskDrafts[parent.id] ?? ""}
                                                      onChange={(value) =>
                                                        setNewTaskDrafts((current) => ({
                                                          ...current,
                                                          [parent.id]: value,
                                                        }))
                                                      }
                                                      onSubmit={() =>
                                                        createTask(
                                                          parent.id,
                                                          taskBoardStatus(parent),
                                                        )
                                                      }
                                                    />
                                                  ))}
                                                </Fragment>
                                              )}
                                            </SortableTask>
                                          );
                                        })}
                                        <TaskCreateRow
                                          depth={0}
                                          parent={false}
                                          value={newTaskDrafts[`status:${group.status}`] ?? ""}
                                          onChange={(value) =>
                                            setNewTaskDrafts((current) => ({
                                              ...current,
                                              [`status:${group.status}`]: value,
                                            }))
                                          }
                                          onSubmit={() => createTask(null, group.status)}
                                        />
                                      </>
                                    )}
                                  </Fragment>
                                ))}
                              </div>
                            </DragDropProvider>
                          </div>
                        </div>
                      )}
                    </>
                  ) : selectedFile && comparison ? (
                    <>
                      <div className="ios-file-toolbar h-14 shrink-0 border-b border-[#294536] px-4">
                        <div className="ios-file-title flex min-w-0 items-center gap-2">
                          <FileCode2 size={16} className="shrink-0 text-[#A3FF12]" />
                          <strong className="truncate text-sm font-semibold">
                            {selectedFile.path}
                          </strong>
                          {selectedFile.binary ? (
                            <span className="shrink-0 text-sm text-[#7C9B88]">binary</span>
                          ) : (
                            <span className="shrink-0 font-mono text-sm">
                              <span className="ios-tree-additions">
                                +{selectedFile.additions ?? 0}
                              </span>{" "}
                              <span className="ios-tree-deletions">
                                −{selectedFile.deletions ?? 0}
                              </span>
                            </span>
                          )}
                        </div>
                        {!selectedFile.binary && (
                          <div className="file-view-switch" role="group" aria-label="File view">
                            {(["split", "unified"] as const).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => selectFileViewMode(mode)}
                                disabled={diffLoading}
                                aria-pressed={fileViewMode === mode}
                                className="file-view-button"
                              >
                                {mode === "split" ? (
                                  <GitCompareArrows size={14} />
                                ) : (
                                  <FileText size={14} />
                                )}
                                {mode === "split" ? "Split" : "Unified"}
                              </button>
                            ))}
                            {comparison.mode === "workingCopy" &&
                              selectedFile.status !== "deleted" && (
                                <button
                                  type="button"
                                  onClick={() => void openSelectedFileInEditor()}
                                  disabled={diffLoading}
                                  className="file-view-button"
                                >
                                  <Pencil size={14} />
                                  Edit
                                </button>
                              )}
                            {fileViewMode !== "edit" && (
                              <>
                                <span aria-hidden="true" className="mx-1 h-4 w-px bg-[#294536]" />
                                <button
                                  type="button"
                                  onClick={() => navigateChange(-1)}
                                  disabled={diffLoading || !changeBlocks.length}
                                  aria-label="Previous change"
                                  title="Previous change"
                                  className="file-view-button px-1.5"
                                >
                                  <ArrowUp size={14} />
                                </button>
                                <span
                                  className="min-w-9 text-center font-mono text-xs text-[#7C9B88]"
                                  aria-live="polite"
                                >
                                  {activeChangeNavigation ? activeChangeNavigation.index + 1 : 0}/
                                  {changeBlocks.length}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => navigateChange(1)}
                                  disabled={diffLoading || !changeBlocks.length}
                                  aria-label="Next change"
                                  title="Next change"
                                  className="file-view-button px-1.5"
                                >
                                  <ArrowDown size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                        <div className="ios-review-actions flex items-center justify-end gap-2 text-sm text-[#7C9B88]">
                          {fileViewMode === "edit" ? (
                            <>
                              <span
                                aria-live="polite"
                                className={`file-edit-status ${fileEditDirty ? "text-[#FBBF24]" : "text-[#7C9B88]"}`}
                              >
                                {fileEditSaving ? "Saving…" : fileEditDirty ? "Unsaved" : ""}
                              </span>
                              <button
                                type="button"
                                onClick={discardCurrentFileEdit}
                                disabled={!fileEditDirty || fileEditSaving}
                                className="quiet-button h-9 px-3 disabled:opacity-40"
                              >
                                Discard
                              </button>
                              <button
                                type="button"
                                onClick={() => void saveCurrentFileEdit()}
                                disabled={!fileEditDirty || fileEditSaving}
                                className="accent-button h-9 px-3 disabled:opacity-40"
                              >
                                <Save size={14} /> Save
                              </button>
                            </>
                          ) : (
                            <>
                              {comparison.mode === "workingCopy" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmation({
                                      title: `Revert ${selectedFile.path.split("/").pop()}?`,
                                      description:
                                        "All staged and unstaged changes to this file will be discarded. This cannot be undone.",
                                      actionLabel: "Revert file",
                                      action: () => void revertFile(),
                                    })
                                  }
                                  disabled={revertRunning || fileEditDirty}
                                  aria-label={revertRunning ? "Reverting file" : "Revert file"}
                                  title="Revert file"
                                  className="grid size-9 place-items-center rounded-md border border-[#294536] bg-[#111A15] text-[#FB7185] hover:bg-[#3a1b24] disabled:opacity-40"
                                >
                                  <RotateCcw
                                    size={15}
                                    className={revertRunning ? "animate-spin" : undefined}
                                  />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={toggleFileApproval}
                                aria-pressed={approvedFiles.has(selectedFile.path)}
                                className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-bold ${approvedFiles.has(selectedFile.path) ? "border-[#294536] bg-[#183522] text-[#E8FFF0]" : "border-[#294536] bg-[#111A15] text-[#E8FFF0] hover:bg-[#183522]"}`}
                              >
                                <Check size={15} className="text-[#39FF88]" />{" "}
                                {approvedFiles.has(selectedFile.path) ? "Approved" : "Approve"}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="ios-diff-scroll min-h-0 flex-1 overflow-hidden bg-[#111A15]">
                        {diffLoading ? (
                          <div className="grid h-full place-items-center text-sm text-[#7C9B88]">
                            Loading diff…
                          </div>
                        ) : selectedFile.binary ? (
                          <div className="grid h-full place-items-center px-8 text-center">
                            <div>
                              <FileCode2 size={30} className="mx-auto mb-3 text-[#7C9B88]" />
                              <p className="text-sm font-semibold">Binary file</p>
                              <p className="mt-1 text-sm text-[#7C9B88]">
                                Line selection is unavailable for this file.
                              </p>
                            </div>
                          </div>
                        ) : fileViewMode === "edit" ? (
                          fileEditLoading || fileEditDraft?.path !== selectedFile.path ? (
                            <div className="grid h-full place-items-center text-sm text-[#7C9B88]">
                              Loading file…
                            </div>
                          ) : (
                            <Suspense
                              fallback={
                                <div
                                  role="status"
                                  className="grid h-full place-items-center text-sm text-[#7C9B88]"
                                >
                                  Loading file…
                                </div>
                              }
                            >
                              <CodeMirrorFileEditor
                                key={`${fileEditDraft.path}:${fileEditRevision}`}
                                path={fileEditDraft.path}
                                content={fileEditDraft.original}
                                onChange={(content) =>
                                  setFileEditDraft((current) =>
                                    current ? { ...current, content } : null,
                                  )
                                }
                                onSave={() => void saveCurrentFileEdit()}
                              />
                            </Suspense>
                          )
                        ) : largeDiff ? (
                          <div
                            role="status"
                            className="grid h-full place-items-center p-8 text-center text-sm text-[#7C9B88]"
                          >
                            Large diff hidden.
                          </div>
                        ) : diff ? (
                          <Suspense
                            fallback={
                              <div
                                role="status"
                                className="grid h-full place-items-center text-sm text-[#7C9B88]"
                              >
                                Loading diff…
                              </div>
                            }
                          >
                            <CodeMirrorReviewWorkspace
                              mode={fileViewMode}
                              diff={diff}
                              changeBlocks={changeBlocks}
                              navigation={activeChangeNavigation}
                              selection={selection}
                              onSelectLine={selectLine}
                            />
                          </Suspense>
                        ) : (
                          <div className="grid h-full place-items-center text-sm text-[#7C9B88]">
                            No text diff
                          </div>
                        )}
                      </div>
                    </>
                  ) : repository && comparisonMode === "branch" && !comparison ? (
                    <div className="grid h-full place-items-center p-8 text-center">
                      <div className="max-w-sm">
                        <div className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl border border-[#294536] bg-[#111A15] text-[#A3FF12] shadow-xl shadow-black/20">
                          {loading ? (
                            <LoaderCircle size={25} className="animate-spin" />
                          ) : (
                            <GitCompareArrows size={25} />
                          )}
                        </div>
                        <h1 className="text-[28px] font-bold tracking-tight">
                          {loading ? "Loading diff" : "Compare branches"}
                        </h1>
                        <p className="mt-2 text-[15px] leading-6 text-[#7C9B88]">
                          {loading
                            ? "Loading the selected branch comparison."
                            : "Choose another comparison from the chat header."}
                        </p>
                        {branchComparisonError && (
                          <p role="alert" className="mt-3 text-sm text-[#FB7185]">
                            {branchComparisonError}
                          </p>
                        )}
                        {branchComparisonError && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() =>
                              void loadComparison(repository, false, "branch", baseRef, compareRef)
                            }
                            className="accent-button mt-5 px-4"
                          >
                            <GitCompareArrows size={14} /> Retry
                          </button>
                        )}
                      </div>
                    </div>
                  ) : agentChatExpanded ? null : repository && comparison ? (
                    <div className="grid h-full place-items-center p-8 text-center text-sm text-[#7C9B88]">
                      Select a changed file to start reviewing.
                    </div>
                  ) : (
                    <div className="grid h-full place-items-center p-8 text-center">
                      <div className="max-w-sm">
                        <div className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl border border-[#294536] bg-[#111A15] text-[#A3FF12] shadow-xl shadow-black/20">
                          <GitBranch size={25} />
                        </div>
                        <h1 className="text-[28px] font-bold tracking-tight">Open a repository</h1>
                        <p className="mt-2 text-[15px] leading-6 text-[#7C9B88]">
                          Choose a Git repository to start making changes.
                        </p>
                        <button
                          type="button"
                          onClick={() => discardFileEdit(() => void chooseRepository())}
                          disabled={loading}
                          className="mt-5 inline-flex h-9 items-center gap-2 rounded-md bg-[#A3FF12] px-4 text-sm font-bold text-[#050807] hover:bg-[#A3FF12] disabled:opacity-50"
                        >
                          <FolderGit2 size={14} /> {loading ? "Opening…" : "Open repository"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {terminalMounted && repository && (
                  <TerminalPanel
                    key={repository.rootPath}
                    rootPath={repository.rootPath}
                    visible={terminalOpen && !taskMode && !memoryMode && !settingsOpen && !zenMode}
                    onClose={() => {
                      setTerminalOpen(false);
                      setTerminalMounted(false);
                    }}
                  />
                )}
                {taskMode && (inlineTaskMode || !boardMode) && repository && (
                  <button
                    type="button"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize Tasks and Details columns"
                    aria-valuenow={Math.round((taskColumns.tasks / taskGridWidth) * 100)}
                    aria-valuetext={`${Math.round(taskColumns.tasks)} pixels`}
                    onPointerDown={(event) => startTaskResizing("tasks", event)}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                        event.preventDefault();
                        adjustTaskDivider("tasks", event.key === "ArrowRight" ? 16 : -16);
                      }
                    }}
                    className="sidebar-resize-handle right-[-4px]"
                  />
                )}
              </section>

              {repository && inlineTaskMode && (
                <section
                  aria-label="Task workspace"
                  className="flex min-h-0 min-w-0 flex-col"
                  style={{ gridColumn: 2, gridRow: 1 }}
                >
                  {taskDetailContent}
                </section>
              )}

              {repository && (taskMode || taskTerminals.length > 0) && (
                <div
                  className={
                    zenMode || !taskMode || boardMode
                      ? "hidden"
                      : "relative flex min-h-0 min-w-0 flex-col"
                  }
                  style={{ gridColumn: 2, gridRow: 1 }}
                >
                  <div className="task-list-toolbar flex min-h-12 min-w-0 shrink-0 flex-wrap items-center gap-2 border-b border-[#294536] bg-[#0B110E] px-3 py-1">
                    <div
                      role="tablist"
                      aria-label="Task panels"
                      onKeyDown={(event) => {
                        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                        event.preventDefault();
                        const tabs: TaskDetailsTab[] = [
                          "details",
                          "changes",
                          "draw",
                          ...(showSandboxTab ? ["sandbox" as const] : []),
                          ...(browserSupported ? ["browser" as const] : []),
                        ];
                        const next =
                          tabs[
                            (tabs.indexOf(taskDetailsTab) +
                              (event.key === "ArrowRight" ? 1 : tabs.length - 1)) %
                              tabs.length
                          ];
                        setTaskDetailsTab(next);
                        (
                          event.currentTarget.querySelector(
                            `#task-${next}-tab`,
                          ) as HTMLButtonElement | null
                        )?.focus();
                      }}
                      className="task-modal-tabs"
                    >
                      <button
                        id="task-details-tab"
                        type="button"
                        role="tab"
                        aria-controls="task-details-panel"
                        aria-selected={taskDetailsTab === "details"}
                        tabIndex={taskDetailsTab === "details" ? 0 : -1}
                        onClick={() => setTaskDetailsTab("details")}
                        className="task-board-modal-tab"
                      >
                        Details
                      </button>
                      <button
                        id="task-changes-tab"
                        type="button"
                        role="tab"
                        aria-controls="task-changes-panel"
                        aria-selected={taskDetailsTab === "changes"}
                        aria-label={
                          selectedTaskHasPendingChanges ? "Changes, uncommitted changes" : "Changes"
                        }
                        tabIndex={taskDetailsTab === "changes" ? 0 : -1}
                        onClick={() => setTaskDetailsTab("changes")}
                        className="task-board-modal-tab"
                      >
                        Changes
                        {selectedTaskHasPendingChanges && (
                          <span
                            className="ml-1 size-1.5 shrink-0 rounded-full bg-[#FFD28A]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                      <button
                        id="task-draw-tab"
                        type="button"
                        role="tab"
                        aria-controls="task-draw-panel"
                        aria-selected={taskDetailsTab === "draw"}
                        tabIndex={taskDetailsTab === "draw" ? 0 : -1}
                        onClick={() => setTaskDetailsTab("draw")}
                        className="task-board-modal-tab"
                      >
                        Draw
                      </button>
                      {showSandboxTab && (
                        <button
                          id="task-sandbox-tab"
                          type="button"
                          role="tab"
                          aria-controls="task-sandbox-panel"
                          aria-selected={taskDetailsTab === "sandbox"}
                          tabIndex={taskDetailsTab === "sandbox" ? 0 : -1}
                          onClick={() => setTaskDetailsTab("sandbox")}
                          className="task-board-modal-tab"
                        >
                          Sandbox
                        </button>
                      )}
                      {browserSupported && (
                        <button
                          id="task-browser-tab"
                          type="button"
                          role="tab"
                          aria-controls="task-browser-panel"
                          aria-selected={taskDetailsTab === "browser"}
                          tabIndex={taskDetailsTab === "browser" ? 0 : -1}
                          onClick={() => setTaskDetailsTab("browser")}
                          className="task-board-modal-tab"
                        >
                          Browser
                        </button>
                      )}
                    </div>
                    {taskMode && !boardMode && !zenMode && taskGitToolbar && (
                      <div className="ml-auto flex min-w-0 items-center gap-1">
                        {taskGitToolbar}
                      </div>
                    )}
                  </div>
                  <div
                    id="task-details-panel"
                    role="tabpanel"
                    aria-labelledby="task-details-tab"
                    data-active={taskDetailsTab === "details"}
                    className="task-tab-panel min-h-0 flex-1"
                    style={{ display: taskDetailsTab === "details" ? undefined : "none" }}
                  >
                    <TaskSurface board={boardMode} target={boardDetailHost}>
                      <TaskDetailsPanel
                        active={
                          taskVisualSessionOpen &&
                          (boardMode ? boardTab === "detail" : taskDetailsTab === "details")
                        }
                        commentSortDefault={taskCommentSortDefault}
                        statusOptions={boardStatusColumns}
                        commentDrafts={commentDrafts.current}
                        key={repository.rootPath}
                        branchPrefix={branchPrefix}
                        onBranchNameChange={(newBranchName) => {
                          if (
                            selectedTask &&
                            taskStartEditable(
                              selectedTask,
                              taskStartingRef.current.has(selectedTask.id),
                            )
                          )
                            updateTaskAtRoot(repository.rootPath, selectedTask.id, (task) => ({
                              ...task,
                              newBranchName,
                            }));
                        }}
                        onScheduleChange={(schedule) => {
                          if (selectedTask)
                            updateTaskAtRoot(repository.rootPath, selectedTask.id, (task) => ({
                              ...task,
                              ...schedule,
                            }));
                        }}
                        customFields={customFields}
                        onCustomFieldChange={(id, value) => {
                          if (selectedTask)
                            changeTaskCustomField(repository.rootPath, selectedTask.id, id, value);
                        }}
                        assetBusy={selectedTaskRootBusy}
                        task={selectedTask}
                        branches={branchRefs?.refs ?? []}
                        remoteBranches={branchRefs?.remoteRefs ?? []}
                        workspaceBranch={repository.currentBranch}
                        startLocked={
                          !taskStartEditable(
                            selectedTask,
                            !!(selectedTask && taskStartingIds.has(selectedTask.id)),
                          )
                        }
                        onTitleChange={(title) => {
                          if (selectedTask) {
                            updateTask(selectedTask.id, (task) => ({ ...task, title }));
                          }
                        }}
                        onDescriptionChange={(description) => {
                          if (selectedTask)
                            updateTaskAtRoot(repository.rootPath, selectedTask.id, (task) => ({
                              ...task,
                              description,
                            }));
                        }}
                        onStatusChange={(status) => {
                          if (selectedTask) setTaskStatus(selectedTask.id, status);
                        }}
                        onColorChange={(color) => {
                          if (selectedTask)
                            updateTask(selectedTask.id, (task) => ({ ...task, color }));
                        }}
                        onLocationChange={(location) => {
                          if (
                            selectedTask &&
                            taskStartEditable(
                              selectedTask,
                              taskStartingRef.current.has(selectedTask.id),
                            )
                          )
                            updateTask(selectedTask.id, (task) => ({
                              ...task,
                              ...taskLocationFields(
                                location,
                                loadDefaultBranchStart(repository.rootPath),
                              ),
                              worktree: null,
                            }));
                        }}
                        onStartChange={(worktreeStart) => {
                          if (
                            selectedTask &&
                            taskStartEditable(
                              selectedTask,
                              taskStartingRef.current.has(selectedTask.id),
                            )
                          )
                            updateTask(selectedTask.id, (task) => ({ ...task, worktreeStart }));
                        }}
                        onStartOpen={() => {
                          void invoke<BranchRefs>("list_branch_refs")
                            .then(setBranchRefs)
                            .catch((reason) => setError(message(reason)));
                        }}
                        onAddAssets={(paths) => {
                          if (selectedTask) void addTaskAssets(selectedTask.id, paths);
                        }}
                        onRemoveAsset={(assetId) => {
                          if (selectedTask) void removeTaskAsset(selectedTask, assetId);
                        }}
                        onAddComment={(body) => {
                          if (selectedTask)
                            updateTask(selectedTask.id, (task) => ({
                              ...task,
                              comments: [
                                ...task.comments,
                                {
                                  id: crypto.randomUUID(),
                                  author: "user",
                                  body,
                                  createdAt: Date.now(),
                                },
                              ],
                            }));
                        }}
                        onUpdateComment={(commentId, body) => {
                          if (selectedTask)
                            updateTask(selectedTask.id, (task) => ({
                              ...task,
                              comments: task.comments.map((comment) =>
                                comment.id === commentId ? { ...comment, body } : comment,
                              ),
                            }));
                        }}
                        onDeleteComment={(commentId) => {
                          if (selectedTask)
                            updateTask(selectedTask.id, (task) => ({
                              ...task,
                              comments: task.comments.filter((comment) => comment.id !== commentId),
                            }));
                        }}
                      />
                    </TaskSurface>
                  </div>
                  <div
                    id="task-draw-panel"
                    role="tabpanel"
                    aria-labelledby="task-draw-tab"
                    data-active={taskDetailsTab === "draw"}
                    className="task-tab-panel min-h-0 flex-1"
                    style={{ display: taskDetailsTab === "draw" ? undefined : "none" }}
                  >
                    <TaskSurface board={boardMode} target={boardDrawHost}>
                      {selectedTask && taskVisualSessionOpen && (
                        <TaskDrawingPanel
                          key={`${repository.rootPath}:${selectedTask.id}`}
                          active={boardMode ? boardTab === "draw" : taskDetailsTab === "draw"}
                          value={selectedTask.drawing}
                          onChange={(drawing) => {
                            const rootPath = repository.rootPath;
                            const id = selectedTask.id;
                            const update = (task: RepositoryTask) =>
                              task.id === id ? { ...task, drawing } : task;
                            const active = repositoryRef.current?.rootPath === rootPath;
                            const previous = active
                              ? tasksRef.current
                              : loadTasks(rootPath, chatDefaults);
                            const next = timestampTaskUpdates(previous, previous.map(update));
                            if (active) setTasks(next);
                            else saveTasks(rootPath, next);
                          }}
                        />
                      )}
                    </TaskSurface>
                  </div>
                  {showSandboxTab && (
                    <div
                      id="task-sandbox-panel"
                      role="tabpanel"
                      aria-labelledby="task-sandbox-tab"
                      data-active={taskDetailsTab === "sandbox"}
                      className="task-tab-panel min-h-0 flex-1"
                      style={{ display: taskDetailsTab === "sandbox" ? undefined : "none" }}
                    >
                      <TaskSurface board={boardMode} target={boardSandboxHost}>
                        {selectedTask && taskVisualSessionOpen && (
                          <TaskSandboxPanel
                            key={`${repository.rootPath}:${selectedTask.id}`}
                            active={
                              boardMode ? boardTab === "sandbox" : taskDetailsTab === "sandbox"
                            }
                            repositoryRoot={repository.rootPath}
                            taskId={selectedTask.id}
                            value={selectedTask.sandboxHtml}
                          />
                        )}
                      </TaskSurface>
                    </div>
                  )}
                  {browserSupported && (
                    <div
                      id="task-browser-panel"
                      role="tabpanel"
                      aria-labelledby="task-browser-tab"
                      data-active={taskDetailsTab === "browser"}
                      className="task-tab-panel min-h-0 flex-1"
                      style={{ display: taskDetailsTab === "browser" ? undefined : "none" }}
                    >
                      <TaskSurface board={boardMode} target={boardBrowserHost}>
                        {selectedTask && taskVisualSessionOpen && (
                          <TaskBrowser
                            key={`${repository.rootPath}:${selectedTask.id}`}
                            repositoryRoot={repository.rootPath}
                            taskId={selectedTask.id}
                            active={
                              boardMode ? boardTab === "browser" : taskDetailsTab === "browser"
                            }
                          />
                        )}
                      </TaskSurface>
                    </div>
                  )}
                  <div
                    id="task-changes-panel"
                    role="tabpanel"
                    aria-labelledby="task-changes-tab"
                    data-active={taskDetailsTab === "changes"}
                    className="task-tab-panel min-h-0 flex-1"
                    style={{ display: taskDetailsTab === "changes" ? undefined : "none" }}
                  >
                    <TaskSurface board={boardMode} target={boardChangesHost}>
                      <TaskChangesPanel
                        key={selectedTask?.id ?? "none"}
                        task={selectedTask}
                        repository={repository}
                        model={commitMessageModel}
                        revision={taskChangesRevision}
                        active={
                          taskMode &&
                          !settingsOpen &&
                          !zenMode &&
                          (boardMode
                            ? (inlineTaskMode || boardDrawerOpen) && boardTab === "changes"
                            : taskDetailsTab === "changes")
                        }
                        taskRunning={selectedTaskRootBusy}
                        runningBranches={
                          new Set(
                            tasks
                              .filter(
                                (task) =>
                                  (!!taskRuns[task.id] || taskStartingIds.has(task.id)) &&
                                  task.worktree,
                              )
                              .map((task) => task.worktree!.branch),
                          )
                        }
                        onPendingChange={(pending) =>
                          setTaskPendingChanges((current) =>
                            current &&
                            current.taskId === selectedTask?.id &&
                            current.location === selectedTask?.location &&
                            current.pending === pending
                              ? current
                              : {
                                  taskId: selectedTask?.id ?? "",
                                  location: selectedTask?.location ?? "workspace",
                                  pending,
                                },
                          )
                        }
                        onMerged={() => {
                          void refreshRef.current();
                        }}
                        onWorkspaceCommit={(repo) => {
                          setRepository(repo);
                          void refreshRef.current();
                        }}
                      />
                    </TaskSurface>
                  </div>
                  <TaskSurface board={boardMode} target={boardDetailHost}>
                    {taskTerminals.map((terminal) => (
                      <TerminalPanel
                        key={terminal.key}
                        rootPath={terminal.rootPath}
                        taskId={terminal.taskId}
                        visible={terminal.key === activeTaskTerminalKey}
                        onClose={() => {
                          setTaskTerminals((current) =>
                            current.filter((item) => item.key !== terminal.key),
                          );
                          setTerminalOpen(false);
                        }}
                      />
                    ))}
                    {terminalOpen &&
                      taskMode &&
                      !zenMode &&
                      (!selectedTask ||
                        (selectedTask.location === "worktree" && !selectedTask.worktree)) && (
                        <div className="ios-terminal-panel h-[clamp(180px,32vh,300px)] shrink-0 border-t border-[#294536] bg-[#0B110E] p-4 text-sm text-[#7C9B88]">
                          {selectedTask
                            ? "The worktree starts with the first Agent message."
                            : "Select a task to open its terminal."}
                        </div>
                      )}
                  </TaskSurface>
                  <button
                    type="button"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize Details and Agent columns"
                    aria-valuenow={Math.round((taskColumns.changes / taskGridWidth) * 100)}
                    aria-valuetext={`${Math.round(taskColumns.changes)} pixels`}
                    onPointerDown={(event) => startTaskResizing("changes", event)}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                        event.preventDefault();
                        adjustTaskDivider("changes", event.key === "ArrowRight" ? 16 : -16);
                      }
                    }}
                    className="sidebar-resize-handle right-[-4px]"
                  />
                </div>
              )}

              {repository && !memoryMode && (
                <div
                  className={boardMode ? "hidden" : "relative flex min-h-0 min-w-0 flex-col"}
                  style={{
                    gridColumn: zenMode
                      ? "1"
                      : tasksTabActive
                        ? "3"
                        : agentChatExpanded
                          ? "2 / 4"
                          : "3",
                    gridRow: 1,
                  }}
                >
                  <div className="flex min-h-0 flex-1 flex-col">
                    <TaskSurface board={boardMode} target={boardChatHost}>
                      <AiChatPanel
                        onOpenTask={(id) => {
                          const task = tasksRef.current.find((task) => task.id === id);
                          if (!task) {
                            setError("This task is no longer available in this repository.");
                            return;
                          }
                          if (workspaceMode === "workspace") {
                            setZenMode(false);
                            openBoardTask(task, "detail");
                          } else
                            discardFileEdit(() => {
                              setZenMode(false);
                              setWorkspaceMode("tasks");
                              openBoardTask(task, "detail");
                            });
                        }}
                        key={taskMode ? (selectedTask?.id ?? "no-task") : "agent-chat"}
                        searchMessage={searchChatMessage}
                        messages={
                          taskMode
                            ? (selectedTask?.chatMessages ?? [])
                            : (review?.chatMessages ?? [])
                        }
                        draft={
                          taskMode && selectedTask
                            ? (taskDrafts[selectedTask.id] ?? "")
                            : aiChatDraft
                        }
                        running={
                          taskMode
                            ? !!selectedTaskRun ||
                              !!(selectedTask && taskStartingIds.has(selectedTask.id))
                            : aiChatRunning
                        }
                        status={taskMode ? (selectedTaskRun?.status ?? "Starting…") : aiChatStatus}
                        streamingEntries={
                          taskMode ? (selectedTaskRun?.timeline ?? []) : aiChatTimeline
                        }
                        comparison={review ? comparison : null}
                        models={chatModels}
                        favoriteModels={favoriteModels}
                        modelsStatus={modelsStatus}
                        modelsLoaded={modelsLoaded}
                        serverModel={taskMode ? null : aiChatServerModel}
                        model={
                          taskMode
                            ? (selectedTask?.chatModel ?? chatDefaults.default.model)
                            : aiChatModel
                        }
                        effort={
                          taskMode
                            ? (selectedTask?.chatEffort ?? chatDefaults.default.effort)
                            : aiChatEffort
                        }
                        mode={taskMode ? (selectedTask?.chatMode ?? "default") : aiChatMode}
                        goalSettings={normalizeChatGoal(
                          taskMode ? selectedTask?.chatGoal : review?.chatGoal,
                        )}
                        onGoalSettingsChange={changeChatGoal}
                        verifyCompletion={
                          taskMode
                            ? selectedTask?.verifyCompletion
                            : !!review && workspaceJevEnabled(review)
                        }
                        onVerifyCompletionChange={changeVerifyCompletion}
                        plan={taskMode ? (selectedTaskRun?.plan ?? null) : aiChatPlan}
                        centered={zenMode || (!taskMode && agentChatExpanded)}
                        zenMode={zenMode}
                        hideHeader={boardMode && !inlineTaskMode}
                        belowHeader={taskMode && zenMode ? taskGitToolbar : null}
                        headerControls={
                          zenMode ? (
                            <WindowRepositoryTitle repository={repository} />
                          ) : !taskMode ? (
                            <div className="ios-workspace-comparison-controls">
                              <span className="ios-comparison-selector-wrap">
                                <GitBranch size={13} className="ios-comparison-selector-icon" />
                                <Popover
                                  open={branchPickerOpen}
                                  onOpenChange={(open) => {
                                    setBranchPickerOpen(open);
                                    if (open)
                                      void invoke<BranchRefs>("list_branch_refs")
                                        .then(setBranchRefs)
                                        .catch((reason) => setError(message(reason)));
                                    else setBranchFilter("");
                                  }}
                                >
                                  <PopoverTrigger
                                    disabled={branchActionBusy}
                                    aria-label="Switch branch"
                                    className="ios-comparison-selector flex items-center"
                                  >
                                    <span className="flex-1 truncate text-left">
                                      {branchSwitching
                                        ? "Switching branch…"
                                        : (repository?.currentBranch ?? "Detached HEAD")}
                                    </span>
                                    {branchSwitching ? (
                                      <LoaderCircle size={14} className="animate-spin" />
                                    ) : (
                                      <ChevronDown size={14} />
                                    )}
                                  </PopoverTrigger>
                                  <PopoverContent align="start" className="ios-branch-menu">
                                    <div className="ios-branch-filter">
                                      <Input
                                        autoFocus
                                        value={branchFilter}
                                        onChange={(event) =>
                                          setBranchFilter(event.currentTarget.value)
                                        }
                                        placeholder="Filter branches"
                                        aria-label="Filter branches"
                                      />
                                      {repository?.hasOrigin && (
                                        <div className="ios-branch-sync-actions">
                                          <button
                                            type="button"
                                            disabled={branchActionBusy}
                                            onClick={() => void fetchBranches()}
                                            className="ios-branch-fetch"
                                          >
                                            {branchesFetching ? (
                                              <LoaderCircle size={14} className="animate-spin" />
                                            ) : (
                                              <RefreshCw size={14} />
                                            )}{" "}
                                            {branchesFetching ? "Fetching…" : "Fetch"}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={branchActionBusy}
                                            onClick={() => discardFileEdit(() => void pullBranch())}
                                            className="ios-branch-fetch"
                                          >
                                            {branchPulling ? (
                                              <LoaderCircle size={14} className="animate-spin" />
                                            ) : (
                                              <ArrowDown size={14} />
                                            )}{" "}
                                            {branchPulling ? "Pulling…" : "Pull"}
                                            {branchRefs?.pullCount != null &&
                                              branchRefs.pullCount > 0 &&
                                              ` (${branchRefs.pullCount})`}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={branchActionBusy || !repository.currentBranch}
                                            onClick={() => void pushBranch()}
                                            className="ios-branch-fetch"
                                          >
                                            {branchPushing ? (
                                              <LoaderCircle size={14} className="animate-spin" />
                                            ) : (
                                              <ArrowUp size={14} />
                                            )}{" "}
                                            {branchPushing ? "Pushing…" : "Push"}
                                            {branchRefs?.pushCount != null &&
                                              branchRefs.pushCount > 0 &&
                                              ` (${branchRefs.pushCount})`}
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                    <div className="ios-branch-separator" />
                                    <div className="ios-branch-list">
                                      <p className="ios-branch-heading">Local branches</p>
                                      <BranchTreeView
                                        tree={localBranchTree}
                                        parentPath="local"
                                        depth={0}
                                        expandedFolders={expandedBranchFolders}
                                        forceExpanded={!!branchFilterTerm}
                                        currentBranch={repository?.currentBranch}
                                        disabled={branchActionBusy}
                                        onToggle={toggleBranchFolder}
                                        onSelect={(branch) =>
                                          discardFileEdit(() => void switchBranch(branch))
                                        }
                                      />
                                      {remoteBranches.length ? (
                                        <>
                                          <div className="ios-branch-separator" />
                                          <p className="ios-branch-heading">Remote branches</p>
                                          <BranchTreeView
                                            tree={remoteBranchTree}
                                            parentPath="origin"
                                            depth={0}
                                            expandedFolders={expandedBranchFolders}
                                            forceExpanded={!!branchFilterTerm}
                                            currentBranch={
                                              repository?.currentBranch
                                                ? `origin/${repository.currentBranch}`
                                                : null
                                            }
                                            disabled={branchActionBusy}
                                            onToggle={toggleBranchFolder}
                                            onSelect={(branch) =>
                                              discardFileEdit(() => void switchBranch(branch))
                                            }
                                          />
                                        </>
                                      ) : null}
                                      {!localBranches.length && !remoteBranches.length && (
                                        <p className="px-2 py-3 text-sm text-[#7C9B88]">
                                          No matching branches
                                        </p>
                                      )}
                                    </div>
                                  </PopoverContent>
                                </Popover>
                              </span>
                              <span className="ios-comparison-selector-wrap">
                                <GitCompareArrows
                                  size={13}
                                  className="ios-comparison-selector-icon"
                                />
                                <Select
                                  value={comparisonMode === "branch" ? baseRef : "workingCopy"}
                                  onValueChange={(value) => {
                                    if (value === null) return;
                                    if (value === "workingCopy")
                                      switchComparisonMode("workingCopy");
                                    else selectBranchComparison(value);
                                  }}
                                >
                                  <SelectTrigger
                                    aria-label="Comparison context"
                                    className="ios-comparison-selector"
                                  >
                                    <SelectValue>
                                      {(value) =>
                                        value === "workingCopy"
                                          ? "Working Copy"
                                          : repository?.currentBranch
                                            ? `${value} → ${repository.currentBranch}`
                                            : value
                                      }
                                    </SelectValue>
                                  </SelectTrigger>
                                  <SelectContent className="ios-select-content ios-comparison-select-content">
                                    <SelectItem value="workingCopy">
                                      {repository?.currentBranch
                                        ? `Working Copy · ${repository.currentBranch}`
                                        : "Working Copy"}
                                    </SelectItem>
                                    {repository?.currentBranch &&
                                      branchRefs?.refs.some(
                                        (ref) => ref !== repository.currentBranch,
                                      ) && (
                                        <SelectGroup>
                                          <SelectLabel>
                                            Compare with {repository.currentBranch}
                                          </SelectLabel>
                                          {branchRefs.refs
                                            .filter((ref) => ref !== repository.currentBranch)
                                            .map((ref) => (
                                              <SelectItem key={ref} value={ref}>
                                                {ref} → {repository.currentBranch}
                                              </SelectItem>
                                            ))}
                                        </SelectGroup>
                                      )}
                                  </SelectContent>
                                </Select>
                              </span>
                            </div>
                          ) : null
                        }
                        error={error}
                        images={taskMode ? (selectedTask?.attachments ?? []) : aiChatUploads}
                        taskAssets={taskMode ? (selectedTask?.assets ?? []) : []}
                        selectedAssetIds={
                          taskMode && selectedTask
                            ? (taskAssetSelections[selectedTask.id] ?? [])
                            : []
                        }
                        onToggleTaskAsset={(id) => {
                          if (selectedTask)
                            setTaskAssetSelections((current) => ({
                              ...current,
                              [selectedTask.id]: (current[selectedTask.id] ?? []).includes(id)
                                ? (current[selectedTask.id] ?? []).filter((value) => value !== id)
                                : [...(current[selectedTask.id] ?? []), id],
                            }));
                        }}
                        onDraftChange={(value) =>
                          taskMode && selectedTask
                            ? setTaskDrafts((current) => ({ ...current, [selectedTask.id]: value }))
                            : setAiChatDraft(value)
                        }
                        onModelChange={(value) =>
                          taskMode && selectedTask
                            ? updateTask(selectedTask.id, (task) => ({ ...task, chatModel: value }))
                            : updateReviewChatConfig({ model: value, effort: aiChatEffort })
                        }
                        onEffortChange={(value) =>
                          taskMode && selectedTask
                            ? updateTask(selectedTask.id, (task) => ({
                                ...task,
                                chatEffort: value,
                              }))
                            : updateReviewChatConfig({ model: aiChatModel, effort: value })
                        }
                        onModeChange={(mode) => {
                          if (taskMode && selectedTask) selectTaskChatMode(selectedTask.id, mode);
                          else {
                            selectAiChatMode(mode);
                            if (mode === "plan" && reviewRef.current)
                              void persistReview({
                                ...reviewRef.current,
                                chatGoal: {
                                  ...normalizeChatGoal(reviewRef.current.chatGoal),
                                  enabled: false,
                                },
                              });
                          }
                        }}
                        onResetConfig={() =>
                          taskMode && selectedTask
                            ? updateTask(selectedTask.id, (task) => ({
                                ...task,
                                chatModel: chatDefaults[task.chatMode].model,
                                chatEffort: chatDefaults[task.chatMode].effort,
                              }))
                            : updateReviewChatConfig(chatDefaults[aiChatMode])
                        }
                        onDismissError={() => setError("")}
                        onZenModeChange={setZenMode}
                        onSend={sendComposerMessage}
                        onAutoSendVoice={(draft) =>
                          sendComposerMessage(draft, undefined, "voice-auto")
                        }
                        onOpenVoiceSettings={() => {
                          void openSettings("voice", true);
                        }}
                        voiceSuspended={settingsOpen}
                        voiceContext={
                          boardMode && !inlineTaskMode && !boardDrawerOpen
                            ? ""
                            : (activeQueueKey ?? "")
                        }
                        queuedMessages={activeQueueKey ? (chatQueues[activeQueueKey] ?? []) : []}
                        queuePaused={activeQueueKey ? pausedQueueKeys.has(activeQueueKey) : false}
                        canSteerQueued={
                          taskMode
                            ? !!selectedTaskRun && !selectedTaskRun.completion?.cancelCheck
                            : reviewRunQueueKeyRef.current === activeQueueKey &&
                              !workspaceCompletionRef.current?.cancelCheck
                        }
                        onSteerQueued={(id) => {
                          if (activeQueueKey) void steerQueued(activeQueueKey, id);
                        }}
                        onDeleteQueued={(id) => {
                          if (activeQueueKey) void deleteQueued(activeQueueKey, id);
                        }}
                        onEditQueued={(id, body) => {
                          if (activeQueueKey && !queueBusyRef.current.has(activeQueueKey))
                            changeQueue(activeQueueKey, (items) =>
                              items.map((item) =>
                                item.id === id ? { ...item, body: body.trim() } : item,
                              ),
                            );
                        }}
                        onMoveQueued={(id, offset) => {
                          if (activeQueueKey && !queueBusyRef.current.has(activeQueueKey))
                            changeQueue(activeQueueKey, (items) =>
                              moveQueuedMessage(items, id, offset),
                            );
                        }}
                        pipelines={pipelines}
                        canRunPipeline={
                          taskMode &&
                          !!selectedTask &&
                          !!comparison &&
                          !!review &&
                          !selectedTaskRun &&
                          !taskStartingIds.has(selectedTask.id) &&
                          !taskGitAction &&
                          (!activeQueueKey || !chatQueues[activeQueueKey]?.length)
                        }
                        onRunPipeline={startPipeline}
                        onManagePipelines={() => {
                          void openSettings("pipelines");
                        }}
                        onPauseQueue={() => {
                          if (activeQueueKey) setQueuePaused(activeQueueKey, true);
                        }}
                        onStopPipeline={() => {
                          void stopPipeline();
                        }}
                        onResumeQueue={() => {
                          if (activeQueueKey) {
                            setQueuePaused(activeQueueKey, false);
                            queueDispatchRef.current(activeQueueKey);
                          }
                        }}
                        onImplementPlan={() => {
                          if (taskMode && selectedTask) void implementTask(selectedTask);
                          else {
                            selectAiChatMode("default");
                            void sendAiChat(implementPlanPrompt, chatRequestContext, "default");
                          }
                        }}
                        onCancel={() => {
                          if (taskMode && selectedTask) void cancelTaskPlan(selectedTask.id);
                          else void cancelAiChat();
                        }}
                        onClear={
                          taskMode && selectedTask ? () => clearTaskChat(selectedTask) : clearAiChat
                        }
                        onAddFiles={(paths) =>
                          void addChatFiles(paths, taskMode ? selectedTask?.id : undefined)
                        }
                        onPasteImage={(image) =>
                          void pasteChatImage(image, taskMode ? selectedTask?.id : undefined)
                        }
                        onRemoveImage={(path) =>
                          removeChatImage(path, taskMode ? selectedTask?.id : undefined)
                        }
                        taskMode={taskMode}
                        taskLocation={taskMode ? selectedTask?.location : undefined}
                        taskLocationLocked={
                          !!selectedTask?.started ||
                          !!(selectedTask && taskStartingIds.has(selectedTask.id))
                        }
                        taskWorktreeStart={selectedTask?.worktreeStart}
                        agentInput={taskMode ? (selectedTaskRun?.input ?? null) : agentUserInput}
                        agentApproval={inlineAgentApproval}
                        approvalResponding={
                          inlineAgentApproval?.source === "mcp" &&
                          mcpRespondingRequestId === inlineAgentApproval.requestId
                        }
                        onAnswerInput={(answers) => {
                          if (taskMode && selectedTask)
                            void answerTaskQuestion(selectedTask.id, answers);
                          else void answerReviewQuestion(answers);
                        }}
                        onCancelInput={() => {
                          if (taskMode && selectedTask) void cancelTaskPlan(selectedTask.id);
                          else void cancelAgentQuestion();
                        }}
                        onRespondApproval={(approved) =>
                          respondToApproval(inlineAgentApproval, approved)
                        }
                        agents={agents}
                        chatAgent={(taskMode ? selectedTask?.chatAgent : review?.chatAgent) ?? null}
                        onAgentChange={selectChatAgent}
                        onManageAgents={() => {
                          void openSettings("agents", true);
                        }}
                        playbooks={playbooks}
                        canRunPlaybooks={!!comparison && !!review}
                        variablePrompt={
                          variablePrompt &&
                          (taskMode
                            ? !!selectedTask && variablePrompt.taskId === selectedTask.id
                            : variablePrompt.taskId === null)
                            ? variablePrompt.playbook
                            : null
                        }
                        onRunPlaybook={(playbook) =>
                          runPlaybook(playbook, taskMode ? selectedTask : null)
                        }
                        onManagePlaybooks={() => {
                          void openSettings("playbooks", true);
                        }}
                        onSubmitPlaybookValues={confirmVariablePrompt}
                        onCancelPlaybook={() => setVariablePrompt(null)}
                        taskSelected={!taskMode || !!selectedTask}
                        active
                      />
                    </TaskSurface>
                    {!zenMode && !taskMode && !agentChatExpanded && (
                      <button
                        type="button"
                        aria-label="Resize Review Agent sidebar"
                        onPointerDown={(event) => startResizing("right", event)}
                        onKeyDown={(event) => {
                          if (event.key === "ArrowLeft")
                            resizeSidebar("right", sidebarWidths.right + 16);
                          if (event.key === "ArrowRight")
                            resizeSidebar("right", sidebarWidths.right - 16);
                        }}
                        className="sidebar-resize-handle left-[-4px]"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
          <Dialog
            open={boardTaskDialogOpen}
            onOpenChange={(open, details) => {
              if (!open && details.reason === "escape-key" && details.event.defaultPrevented) {
                details.cancel();
                return;
              }
              const finish = () => {
                if (!open) {
                  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                  window.dispatchEvent(new Event("flush-task-fields"));
                  window.dispatchEvent(new Event("flush-task-drawing"));
                }
                setBoardDrawerOpen(open);
                if (!open) setBoardFolderError("");
              };
              if (!open && browserSupported && boardTab === "browser")
                void hideTaskBrowsers()
                  .catch(() => {})
                  .then(finish);
              else finish();
            }}
            disablePointerDismissal={!closeKanbanModalOnOutsideClick}
          >
            <DialogContent
              keepMounted
              showCloseButton={false}
              className="task-detail-dialog !animate-none flex h-[88vh] w-[94vw] !max-w-[1800px] min-h-0 flex-col gap-0 overflow-hidden rounded-xl border border-[#294536] bg-[var(--ios-grouped-background)] p-0 shadow-2xl shadow-black/50"
            >
              <DialogDescription className="sr-only">
                Task detail, chat and changes
              </DialogDescription>
              {!inlineTaskMode && taskDetailContent}
              {boardTaskDialogOpen && notificationErrorBanner}
            </DialogContent>
          </Dialog>
          {simulatorSpace.enabled && (
            <aside
              className="relative flex min-h-0 shrink-0 flex-col border-l border-[#294536] bg-[#0B110E]"
              style={{
                width: Math.min(simulatorSpace.width, Math.max(200, window.innerWidth - 320)),
              }}
              aria-label="Simulator space"
            >
              <button
                type="button"
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize simulator space"
                aria-valuemin={200}
                aria-valuemax={Math.max(200, Math.min(960, window.innerWidth - 320))}
                aria-valuenow={simulatorSpace.width}
                aria-valuetext={`${simulatorSpace.width} pixels`}
                onPointerDown={startSimulatorResizing}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    resizeSimulator(simulatorSpace.width + (event.key === "ArrowLeft" ? 16 : -16));
                  }
                }}
                className="sidebar-resize-handle left-[-4px]"
              />
              <header className="flex h-12 shrink-0 items-center border-b border-[#294536] px-4 text-sm font-semibold text-[#E8FFF0]">
                Simulator
              </header>
            </aside>
          )}
        </div>
        {!boardTaskDialogOpen && notificationErrorBanner}

        {runOutputOpen && (
          <Dialog open onOpenChange={(open) => !open && setRunOutputOpen(false)}>
            <DialogContent
              aria-label="Run output"
              showCloseButton={false}
              className="ios-sheet flex h-[min(500px,78vh)] w-[min(760px,92vw)] !max-w-none flex-col overflow-hidden rounded-xl border border-[#294536] bg-[#050807] p-0 shadow-2xl shadow-black/60"
            >
              <header className="flex h-12 shrink-0 items-center gap-2 border-b border-[#294536] px-4">
                <Terminal size={15} className="text-[#39FF88]" />
                <strong className="text-sm text-[#E8FFF0]">Run</strong>
                <span className="ml-2 inline-flex items-center gap-1.5 text-sm text-[#7C9B88]">
                  {runStatus === "running" || runStatus === "stopping" ? (
                    <LoaderCircle size={13} className="animate-spin" />
                  ) : runStatus === "success" ? (
                    <Check size={13} />
                  ) : runStatus === "failed" ? (
                    <X size={13} />
                  ) : null}
                  {runStatus === "running"
                    ? "Running…"
                    : runStatus === "stopping"
                      ? "Stopping…"
                      : runStatus === "success"
                        ? "Succeeded"
                        : runStatus === "failed"
                          ? runError ||
                            (runExitCode === null ? "Failed" : `Exited with code ${runExitCode}`)
                          : "Ready"}
                </span>
                <div className="ml-auto flex items-center gap-2">
                  {runStatus === "running" || runStatus === "stopping" ? (
                    <button
                      type="button"
                      onClick={() => void stopRepositoryRun()}
                      disabled={runStatus === "stopping"}
                      className="quiet-button h-8 text-[#7C9B88] hover:text-[#E8FFF0] disabled:opacity-50"
                    >
                      <Square size={12} /> Stop
                    </button>
                  ) : (
                    runCommand && (
                      <button
                        type="button"
                        onClick={() => void startRepositoryRun()}
                        className="quiet-button h-8"
                      >
                        <Play size={12} fill="currentColor" /> Run again
                      </button>
                    )
                  )}
                  {!!runOutput && (
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard.writeText(runOutput)}
                      className="quiet-button h-8"
                    >
                      <Copy size={12} /> Copy logs
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setRunOutputOpen(false)}
                    className="grid size-8 place-items-center rounded-md text-[#7C9B88] hover:bg-[#294536] hover:text-white"
                    aria-label="Close Run output"
                  >
                    <X size={15} />
                  </button>
                </div>
              </header>
              <div className="min-h-0 flex-1 overflow-auto bg-[#050807] p-4 font-mono text-xs leading-5 text-[#E8FFF0]">
                <pre className="whitespace-pre-wrap break-words font-inherit">
                  {runOutput ||
                    (runStatus === "running" || runStatus === "stopping"
                      ? "Starting Run…"
                      : runError || "No output.")}
                </pre>
                <div ref={runOutputBottomRef} />
              </div>
              <footer className="flex min-h-9 shrink-0 items-center gap-3 border-t border-[#294536] px-4 py-1.5 text-[11px] text-[#7C9B88]">
                <span className="min-w-0 flex-1 truncate">
                  {runCommand || "No command configured"}
                </span>
                {runExitCode !== null && <span>Exit code {runExitCode}</span>}
              </footer>
            </DialogContent>
          </Dialog>
        )}

        <AgentAttentionStack
          key={repository?.rootPath ?? "no-repository"}
          requests={visibleAttentionRequests}
          onOpen={({ taskId, kind, requestId }) =>
            discardFileEdit(() => {
              setSettingsOpen(false);
              setZenMode(false);
              setTerminalOpen(false);
              if (kind === "approval")
                setMcpApprovals((current) => [
                  ...current.filter((approval) => approval.requestId === requestId),
                  ...current.filter((approval) => approval.requestId !== requestId),
                ]);
              if (taskId === null) {
                setWorkspaceMode("workspace");
                setBoardDrawerOpen(false);
              } else {
                const task = tasksRef.current.find((task) => task.id === taskId);
                if (!task) {
                  setError("This task is no longer available in this repository.");
                  return;
                }
                if (workspaceMode !== "workspace") setWorkspaceMode("tasks");
                openBoardTask(task, "detail");
              }
            })
          }
        />

        {confirmation && (
          <AlertDialog
            open
            onOpenChange={(open) => {
              if (!open) {
                confirmation.cancel?.();
                setConfirmation(null);
              }
            }}
          >
            <AlertDialogContent className="ios-alert-dialog border-0 bg-[var(--ios-elevated-background)]">
              <AlertDialogHeader>
                <AlertDialogTitle>{confirmation.title}</AlertDialogTitle>
                <AlertDialogDescription className="whitespace-pre-wrap">
                  {confirmation.description}
                </AlertDialogDescription>
                {confirmation.details && (
                  <details className="w-full min-w-0 overflow-hidden rounded-md border border-black/10 bg-black/5 p-3 text-left text-sm text-[var(--ios-foreground)]">
                    <summary className="cursor-pointer font-medium">Show command</summary>
                    <pre className="mt-3 max-h-48 max-w-full overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] font-mono text-xs leading-5">
                      {confirmation.details}
                    </pre>
                  </details>
                )}
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={confirmation.cancel}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() => {
                    confirmation.action();
                    setConfirmation(null);
                  }}
                >
                  {confirmation.actionLabel}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}

        {taskArchiveOpen && repositoryRoot && (
          <Suspense fallback={null}>
            <TaskArchive
              tasks={loadArchivedTasks(repositoryRoot, chatDefaults)}
              onClose={() => setTaskArchiveOpen(false)}
            />
          </Suspense>
        )}
        {taskArchiveReport && taskArchiveReport.root === repositoryRoot && (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) setTaskArchiveReport(null);
            }}
          >
            <DialogContent className="max-h-[80vh] overflow-y-auto">
              <DialogTitle>Archive result</DialogTitle>
              <DialogDescription>{taskArchiveReport.summary}</DialogDescription>
              {taskArchiveReport.skipped.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {taskArchiveReport.skipped.map(({ taskId, reason }) => (
                    <li key={taskId}>{reason}</li>
                  ))}
                </ul>
              )}
            </DialogContent>
          </Dialog>
        )}
        <Dialog
          open={!!searchArchive}
          onOpenChange={(open) => {
            if (!open) setSearchArchive(null);
          }}
        >
          <DialogContent className="spotlight-archive w-[min(760px,94vw)] !max-w-none max-h-[85vh] overflow-y-auto">
            <DialogTitle>Workspace chat</DialogTitle>
            <DialogDescription>
              Saved conversation ·{" "}
              {searchArchive?.session.mode === "branch"
                ? `${searchArchive.session.baseRef} → ${searchArchive.session.compareRef}`
                : `Working copy · ${searchArchive?.session.baseOid.slice(0, 7)}`}{" "}
              · Read only
            </DialogDescription>
            {searchArchive?.session.chatMessages.map((entry) => (
              <article
                key={entry.id}
                data-archive-message={entry.id}
                className="border-t border-[var(--ios-separator)] py-4"
              >
                <p className="mb-2 text-xs text-[var(--ios-secondary-label)]">
                  {entry.role === "user" ? "You" : "Agent"} ·{" "}
                  {new Date(entry.createdAt).toLocaleString()}
                </p>
                <div className="whitespace-pre-wrap text-sm">
                  <SearchHighlight text={entry.body} query={searchArchive.query} />
                </div>
              </article>
            ))}
          </DialogContent>
        </Dialog>
        {authOnboardingOpen && (
          <Dialog open onOpenChange={() => {}}>
            <DialogContent
              showCloseButton={false}
              className="ios-sheet max-h-[90vh] w-[min(560px,94vw)] !max-w-none overflow-y-auto rounded-xl border border-[#294536] bg-[#111A15] p-6 shadow-2xl shadow-black/60"
            >
              <DialogTitle className="text-lg font-bold text-[#E8FFF0]">
                Set up a model provider
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm leading-6 text-[#7C9B88]">
                Connect OpenRouter or another OpenAI-compatible provider using an API key.
              </DialogDescription>
              <div className="mt-5 space-y-3">
                <section
                  className="rounded-lg border border-[#294536] bg-[#0B110E] p-4"
                  aria-labelledby="onboarding-provider-title"
                >
                  <div className="flex items-start gap-3">
                    <Blocks
                      size={16}
                      className={`mt-0.5 shrink-0 ${providerAvailable ? "text-[#39FF88]" : "text-[#7C9B88]"}`}
                    />
                    <div>
                      <h3 id="onboarding-provider-title" className="font-semibold text-[#E8FFF0]">
                        Model provider
                      </h3>
                      <p className="mt-1 text-sm text-[#7C9B88]">
                        {providerAvailable
                          ? `${effectiveProvider} is active.`
                          : "OpenRouter is prefilled. Edit these fields to use another compatible provider."}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1 text-xs font-medium text-[#A9C8B5]">
                      Provider ID
                      <Input
                        value={onboardingProviderDraft.id}
                        disabled={providerTestLoading}
                        onChange={(event) => {
                          const id = event.currentTarget.value;
                          updateOnboardingProvider({ id, envKey: `${id.toUpperCase()}_API_KEY` });
                        }}
                        className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                      />
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-[#A9C8B5]">
                      Display name
                      <Input
                        value={onboardingProviderDraft.name}
                        disabled={providerTestLoading}
                        onChange={(event) =>
                          updateOnboardingProvider({ name: event.currentTarget.value })
                        }
                        className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                      />
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-[#A9C8B5] sm:col-span-2">
                      Base URL
                      <Input
                        value={onboardingProviderDraft.baseUrl}
                        disabled={providerTestLoading}
                        onChange={(event) =>
                          updateOnboardingProvider({ baseUrl: event.currentTarget.value })
                        }
                        className="h-9 border-[#294536] bg-[#050807] text-[#E8FFF0]"
                      />
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-[#A9C8B5] sm:col-span-2">
                      API key
                      <Input
                        type="password"
                        value={onboardingProviderDraft.secret ?? ""}
                        disabled={providerTestLoading}
                        onChange={(event) =>
                          updateOnboardingProvider({
                            secret: event.currentTarget.value || undefined,
                          })
                        }
                        placeholder="Stored in ~/.lotse/credentials.json; leave blank to keep an existing key"
                        className="h-9 border-[#294536] bg-[#050807] font-mono text-[#E8FFF0]"
                      />
                    </label>
                  </div>
                  {providerTestResult && (
                    <p
                      role={providerTestResult.ok ? "status" : "alert"}
                      className={`mt-3 text-sm ${providerTestResult.ok ? "text-[#39FF88]" : "text-[#FB7185]"}`}
                    >
                      {providerTestResult.message}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      className="quiet-button"
                      disabled={
                        authOnboardingLoading ||
                        providerTestLoading ||
                        providerSettingsSaving ||
                        !aiSettings
                      }
                      onClick={() => void testOnboardingProvider()}
                    >
                      {providerTestLoading ? "Testing…" : "Test credentials"}
                    </button>
                    <button
                      type="button"
                      className="quiet-button"
                      disabled={
                        authOnboardingLoading ||
                        providerTestLoading ||
                        providerSettingsSaving ||
                        !aiSettings
                      }
                      onClick={() => void saveOnboardingProvider()}
                    >
                      {providerSettingsSaving ? "Saving…" : "Save and use provider"}
                    </button>
                  </div>
                </section>
              </div>
              {aiSettingsError && (
                <p role="alert" className="mt-4 text-sm text-[#FB7185]">
                  {aiSettingsError}
                </p>
              )}
              <div className="mt-6 flex items-center justify-end gap-2">
                {settingsOpen && (
                  <button
                    type="button"
                    onClick={() => setAuthOnboardingOpen(false)}
                    className="quiet-button"
                  >
                    Close
                  </button>
                )}
                {!providerAvailable && (
                  <button
                    type="button"
                    onClick={() => void loadOnboardingAuth()}
                    disabled={authOnboardingLoading}
                    className="quiet-button disabled:opacity-50"
                  >
                    {authOnboardingLoading ? "Checking…" : "Retry"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={completeAuthOnboarding}
                  disabled={authOnboardingLoading || providerSettingsSaving || !providerAvailable}
                  className="accent-button disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Continue
                </button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </main>
    </TooltipProvider>
  );
}

export default App;
