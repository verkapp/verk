export interface Subtask {
  id: string;
  title: string;
  done: boolean;
  position: number;
}

export interface Profile {
  id: string;
  name: string;
  color: string;
  position: number;
  createdAt: number;
  /** "HH:MM" after which unfinished tasks of the day move to the next working day; "" = off. */
  autoDeferAt: string;
}

export interface TaskImage {
  id: string;
  name: string;
  mime: string;
  size: number;
  dataUrl: string;
  createdAt: number;
}

export interface AttachmentInput {
  name: string;
  data: string;
}

export interface Task {
  id: string;
  profileId: string;
  title: string;
  description: string;
  done: boolean;
  /** Closed without being done (done is true too). */
  wontDo: boolean;
  position: number;
  createdAt: number;
  dueAt: number | null;
  /** Start of the time slot booked in the calendar (independent of the deadline). */
  plannedAt: number | null;
  /** Length of the planned slot in minutes; 0 means the default length. */
  duration: number;
  completedAt: number | null;
  startedAt: number | null;
  timeSpent: number;
  /** IDs of the shared tags put on the task. */
  tags: string[];
  subtasks: Subtask[];
  images: TaskImage[];
}

/** Coloured label shared by the tasks of every profile. */
export interface Tag {
  id: string;
  name: string;
  color: string;
  position: number;
}

/** Colours offered for tags. */
export const TAG_COLORS = ['#7b6cf0', '#4aa985', '#559fe0', '#ea8a62', '#dd7ba2', '#d3a640', '#8a8f98', '#e06a6a'];

export interface TaskInput {
  title: string;
  description: string;
  dueAt: number | null;
  plannedAt: number | null;
  duration: number;
  profileId: string;
  /** Replaces the task's tags; left out, they stay as they are. */
  tags?: string[];
}

export interface Settings {
  accent: AccentName;
  theme: ThemeName;
  coachEnabled: boolean;
  coachOnStart: boolean;
  timeTracking: boolean;
  showMomentum: boolean;
  notifications: boolean;
  autoUpdate: boolean;
  claudeEnabled: boolean;
  claudePath: string;
  closeToTray: boolean;
  /** Small always-on-top window showing the running task. */
  focusOverlay: boolean;
  /** Colour themes (see themes.ts) used in light and in dark mode. */
  lightTheme: string;
  darkTheme: string;
}

export interface NotificationStatus {
  available: boolean;
  authorized: boolean;
  error: string;
}

export interface ClaudeStatus {
  available: boolean;
  path: string;
  version: string;
  error: string;
}

export interface SyncStatus {
  configured: boolean;
  remote: string;
  branch: string;
  enabled: boolean;
  syncing: boolean;
  lastSyncAt: number;
  lastError: string;
  generation: number;
  gitAvailable: boolean;
}

export interface AppInfo {
  version: string;
  dataDir: string;
  database: string;
  databasePath: string;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  available: boolean;
  downloading: boolean;
  ready: boolean;
  notes: string;
  releaseUrl: string;
  publishedAt: number;
  error: string;
}

export type ViewName = 'today' | 'all' | 'calendar' | 'timeline' | 'coach' | 'history' | 'settings';
export type ThemeName = 'system' | 'light' | 'dark';

export const THEMES: { id: ThemeName; label: string; icon: 'monitor' | 'today' | 'moon' }[] = [
  { id: 'system', label: 'Système', icon: 'monitor' },
  { id: 'light', label: 'Clair', icon: 'today' },
  { id: 'dark', label: 'Sombre', icon: 'moon' },
];

/** « theme » takes the accent of the colour theme. */
export type AccentName = 'theme' | 'lavande' | 'menthe' | 'ciel' | 'peche' | 'rose' | 'beurre';
export type TaskFilter = 'all' | 'overdue' | 'today' | 'undated';
export type ToastTone = 'default' | 'error' | 'accent';

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

export interface Stats {
  open: number;
  dueToday: number;
  overdue: number;
  doneToday: number;
  stale: number;
  completion: number;
}

export interface HistoryGroup {
  key: string;
  label: string;
  tasks: Task[];
}

export const ACCENTS: { id: AccentName; label: string; color: string; soft: string }[] = [
  { id: 'lavande', label: 'Lavande', color: '#7b6cf0', soft: '#ece8ff' },
  { id: 'menthe', label: 'Menthe', color: '#4aa985', soft: '#e3f4ec' },
  { id: 'ciel', label: 'Ciel', color: '#559fe0', soft: '#e6f1fb' },
  { id: 'peche', label: 'Pêche', color: '#ea8a62', soft: '#fceee7' },
  { id: 'rose', label: 'Rose', color: '#dd7ba2', soft: '#fbe9f0' },
  { id: 'beurre', label: 'Beurre', color: '#d3a640', soft: '#f9f1da' },
];
