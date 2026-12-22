import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { errorMessage } from '../api';
import { DEFAULT_DURATION, DURATIONS, formatCreatedAt, formatMinutes, fromDueInputs, fromPlanInputs, resumeDay, toDueInputs, toPlanInputs } from '../dates';
import { Subtask, Task, TaskImage } from '../models';
import { Store } from '../store';
import { TagPickerComponent } from '../ui/tag-picker.component';
import { DropdownComponent, DropdownOption } from '../ui/dropdown.component';
import { IconComponent } from '../ui/icon.component';

interface TimePreset {
  id: string;
  label: string;
  value: string;
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Lecture du fichier impossible.'));
    reader.readAsDataURL(file);
  });
}

const TIME_PRESETS: TimePreset[] = [
  { id: 'day', label: 'Fin de journée', value: '' },
  { id: 'morning', label: 'Matin · 9h', value: '09:00' },
  { id: 'noon', label: 'Midi · 12h', value: '12:00' },
  { id: 'afternoon', label: 'Après-midi · 14h', value: '14:00' },
  { id: 'evening', label: 'Soir · 18h', value: '18:00' },
];

function isPresetTime(time: string): boolean {
  return time === '' || time === '23:59' || TIME_PRESETS.some((preset) => preset.value === time);
}

@Component({
  selector: 'app-task-drawer',
  standalone: true,
  imports: [IconComponent, DropdownComponent, TagPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-drawer.component.html',
  styleUrl: './task-drawer.component.css',
})
export class TaskDrawerComponent implements OnInit, AfterViewInit {
  readonly store = inject(Store);

  readonly task = input<Task | null>(null);
  readonly presetDue = input<number | null>(null);
  /** Slot to book when the task is created from the calendar. */
  readonly presetPlan = input<{ at: number; duration: number } | null>(null);
  readonly closed = output<void>();

  readonly title = signal('');
  readonly description = signal('');
  readonly dueDate = signal('');
  readonly dueTime = signal('');
  readonly customTime = signal(false);
  readonly profileId = signal('');
  /** IDs of the shared tags on the task. */
  readonly tags = signal<string[]>([]);
  readonly planDate = signal('');
  readonly planTime = signal('');
  readonly planDuration = signal(DEFAULT_DURATION);
  readonly taskId = signal<string | null>(null);
  readonly createdAt = signal<number | null>(null);
  readonly isDone = signal(false);
  readonly subtasks = signal<Subtask[]>([]);
  readonly images = signal<TaskImage[]>([]);

  readonly saving = signal(false);
  readonly savedAt = signal<number | null>(null);
  readonly dirty = signal(false);
  readonly confirmDelete = signal(false);
  readonly lightbox = signal<string | null>(null);

  readonly suggestions = signal<string[]>([]);
  readonly breakingDown = signal(false);
  readonly aiError = signal<string | null>(null);
  readonly addSubtaskTitle = signal('');
  readonly draggedSubtaskId = signal<string | null>(null);
  readonly subtaskDrop = signal<{ id: string; after: boolean } | null>(null);

  readonly titleInput = viewChild<ElementRef<HTMLTextAreaElement>>('titleInput');

  readonly doneSubtasks = computed(() => this.subtasks().filter((subtask) => subtask.done).length);
  readonly progress = computed(() =>
    this.subtasks().length === 0
      ? 0
      : Math.round((this.doneSubtasks() / this.subtasks().length) * 100),
  );
  readonly createdLabel = computed(() => {
    const created = this.createdAt();
    return created ? `Créée le ${formatCreatedAt(created)}` : 'À la création';
  });
  readonly dueAt = computed(() => fromDueInputs(this.dueDate(), this.dueTime()));
  readonly plannedAt = computed(() => fromPlanInputs(this.planDate(), this.planTime()));
  readonly timeOptions: DropdownOption[] = [
    ...TIME_PRESETS.map((preset) => ({ value: preset.id, label: preset.label })),
    { value: 'custom', label: 'Heure précise…' },
  ];
  readonly profileOptions = computed<DropdownOption[]>(() =>
    this.store.profiles().map((profile) => ({ value: profile.id, label: profile.name, color: profile.color })),
  );
  readonly timePreset = computed(() => {
    if (this.customTime()) {
      return 'custom';
    }
    const time = this.dueTime();
    if (time === '' || time === '23:59') {
      return 'day';
    }
    return TIME_PRESETS.find((preset) => preset.value === time)?.id ?? 'custom';
  });
  readonly resumeLabel = computed(() => resumeDay().label);

  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private saveQueue: Promise<Task | null> = Promise.resolve(null);
  private confirmTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    const task = this.task();
    if (task) {
      this.hydrate(task);
    } else {
      const due = toDueInputs(this.presetDue());
      this.dueDate.set(due.date);
      this.dueTime.set(due.time);
      this.customTime.set(!isPresetTime(due.time));
      this.profileId.set(this.store.activeProfile()?.id ?? '');
      // A task created while a tag is picked in the sidebar gets that tag.
      const filter = this.store.activeTag();
      this.tags.set(filter ? [filter.id] : []);
      const plan = this.presetPlan();
      if (plan) {
        this.setPlanInputs(plan.at, plan.duration);
      }
    }
  }

  ngAfterViewInit(): void {
    const element = this.titleInput()?.nativeElement;
    if (element) {
      setTimeout(() => {
        this.resizeTitle();
        if (!this.taskId()) {
          element.focus();
        }
      });
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.lightbox()) {
      this.lightbox.set(null);
      return;
    }
    void this.close();
  }

  @HostListener('document:paste', ['$event'])
  onPaste(event: ClipboardEvent): void {
    const files = this.clipboardFiles(event);
    const paths = files.length === 0 ? this.clipboardFilePaths(event) : [];
    if (files.length === 0 && paths.length === 0) {
      return;
    }
    event.preventDefault();
    if (files.length > 0) {
      void this.attachFiles(files);
    } else {
      void this.attachPaths(paths);
    }
  }

  private clipboardFiles(event: ClipboardEvent): File[] {
    const data = event.clipboardData;
    if (!data) {
      return [];
    }
    const files = Array.from(data.files ?? []);
    if (files.length > 0) {
      return files;
    }
    return Array.from(data.items ?? [])
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter((file): file is File => file !== null);
  }

  /** Some WebViews expose Finder files as file:// URIs rather than blobs. */
  private clipboardFilePaths(event: ClipboardEvent): string[] {
    const data = event.clipboardData;
    if (!data) {
      return [];
    }
    const uriList = data.getData('text/uri-list');
    if (!uriList) {
      return [];
    }
    const paths: string[] = [];
    for (const line of uriList.split(/\r?\n/)) {
      const value = line.trim();
      if (!value.startsWith('file://')) {
        continue;
      }
      try {
        let path = decodeURIComponent(new URL(value).pathname);
        if (/^\/[A-Za-z]:/.test(path)) {
          path = path.slice(1);
        }
        if (path) {
          paths.push(path);
        }
      } catch {
        // Ignore malformed clipboard URIs.
      }
    }
    return paths;
  }

  private hydrate(task: Task): void {
    this.taskId.set(task.id);
    this.createdAt.set(task.createdAt);
    this.isDone.set(task.done);
    this.title.set(task.title);
    this.description.set(task.description);
    this.profileId.set(task.profileId);
    this.tags.set(task.tags);
    const due = toDueInputs(task.dueAt);
    this.dueDate.set(due.date);
    this.dueTime.set(due.time);
    this.customTime.set(!isPresetTime(due.time));
    this.setPlanInputs(task.plannedAt, task.duration);
    this.subtasks.set(task.subtasks);
    this.images.set(task.images);
  }

  private applyTask(task: Task): void {
    this.isDone.set(task.done);
    this.subtasks.set(task.subtasks);
    this.images.set(task.images);
    if (!this.taskId()) {
      this.taskId.set(task.id);
      this.createdAt.set(task.createdAt);
    }
  }

  onTagsChange(tags: string[]): void {
    this.tags.set(tags);
    this.markDirty();
  }

  private markDirty(): void {
    this.dirty.set(true);
    this.savedAt.set(null);
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => void this.persist(), 650);
  }

  private clearSaveTimer(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
  }

  /** Persists title/description/due date. Creates the task on first save. */
  persist(): Promise<Task | null> {
    this.clearSaveTimer();
    const title = this.title().trim();
    if (!title) {
      return Promise.resolve(null);
    }
    const input = {
      title,
      description: this.description(),
      dueAt: this.dueAt(),
      plannedAt: this.plannedAt(),
      duration: this.planDuration(),
      profileId: this.profileId(),
      tags: this.tags(),
    };
    this.dirty.set(false);
    this.saving.set(true);

    const run = async (): Promise<Task | null> => {
      try {
        let updated: Task;
        const currentId = this.taskId();
        if (currentId) {
          updated = await this.store.updateTask(currentId, input);
        } else {
          updated = await this.store.createTask(input);
          this.taskId.set(updated.id);
          this.createdAt.set(updated.createdAt);
        }
        this.savedAt.set(Date.now());
        return updated;
      } catch {
        this.dirty.set(true);
        return null;
      } finally {
        this.saving.set(false);
      }
    };

    this.saveQueue = this.saveQueue.then(run, run);
    return this.saveQueue;
  }

  private async ensureSaved(): Promise<string | null> {
    if (!this.title().trim()) {
      this.store.notify('Donne d’abord un titre à la tâche.', 'error');
      return null;
    }
    if (this.taskId() && !this.dirty()) {
      return this.taskId();
    }
    const task = await this.persist();
    return task?.id ?? this.taskId();
  }

  onTitle(value: string): void {
    this.title.set(value);
    this.markDirty();
    this.resizeTitle();
  }

  /** Keeps the one-line-looking title usable on WebViews without field-sizing. */
  private resizeTitle(): void {
    const element = this.titleInput()?.nativeElement;
    if (!element) {
      return;
    }
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }

  onTitleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void this.persist();
    }
  }

  onDescription(value: string): void {
    this.description.set(value);
    this.markDirty();
  }

  onDate(value: string): void {
    this.dueDate.set(value);
    if (!value) {
      this.dueTime.set('');
      this.customTime.set(false);
    }
    this.markDirty();
  }

  onTimePreset(value: string): void {
    if (value === 'custom') {
      this.customTime.set(true);
      if (!this.dueTime()) {
        this.dueTime.set('09:00');
      }
      this.markDirty();
      return;
    }
    const preset = TIME_PRESETS.find((candidate) => candidate.id === value);
    if (!preset) {
      return;
    }
    this.customTime.set(false);
    this.dueTime.set(preset.value);
    this.markDirty();
  }

  onTime(value: string): void {
    this.dueTime.set(value);
    if (!value) {
      this.customTime.set(false);
    }
    this.markDirty();
  }

  onProfileChange(value: string): void {
    this.profileId.set(value);
    this.markDirty();
  }

  private setPlanInputs(at: number | null, duration: number): void {
    const plan = toPlanInputs(at);
    this.planDate.set(plan.date);
    this.planTime.set(plan.time);
    this.planDuration.set(duration > 0 ? duration : DEFAULT_DURATION);
  }

  /** The duration list, plus the current value when it was set by a calendar drag. */
  readonly durationOptions = computed<DropdownOption[]>(() => {
    const current = this.planDuration();
    const list = DURATIONS.some((option) => option.value === current)
      ? DURATIONS
      : [...DURATIONS, { value: current, label: formatMinutes(current) }].sort((a, b) => a.value - b.value);
    return list.map((option) => ({ value: String(option.value), label: option.label }));
  });

  onPlanDate(value: string): void {
    this.planDate.set(value);
    if (value && !this.planTime()) {
      this.planTime.set('09:00');
    }
    if (!value) {
      this.planTime.set('');
    }
    this.markDirty();
  }

  onPlanTime(value: string): void {
    this.planTime.set(value);
    this.markDirty();
  }

  onPlanDuration(value: string): void {
    this.planDuration.set(Number(value) || 0);
    this.markDirty();
  }

  clearPlan(): void {
    this.planDate.set('');
    this.planTime.set('');
    this.planDuration.set(DEFAULT_DURATION);
    this.markDirty();
  }

  clearDue(): void {
    this.dueDate.set('');
    this.dueTime.set('');
    this.customTime.set(false);
    this.markDirty();
  }

  async close(): Promise<void> {
    this.clearSaveTimer();
    if (this.dirty() && this.title().trim()) {
      await this.persist();
    }
    this.closed.emit();
  }

  async toggleDone(): Promise<void> {
    const id = await this.ensureSaved();
    if (!id) {
      return;
    }
    try {
      await this.store.setTaskDone(id, !this.isDone());
      this.closed.emit();
    } catch {
      // The store already surfaced the error.
    }
  }

  async dropTask(): Promise<void> {
    const id = await this.ensureSaved();
    if (!id) {
      return;
    }
    try {
      await this.store.setTaskWontDo(id);
      this.closed.emit();
    } catch {
      // The store already surfaced the error.
    }
  }

  async defer(): Promise<void> {
    const id = await this.ensureSaved();
    if (!id) {
      return;
    }
    const task = this.store.tasks().find((candidate) => candidate.id === id);
    if (!task) {
      return;
    }
    try {
      await this.store.deferTask(task);
      this.closed.emit();
    } catch {
      // The store already surfaced the error.
    }
  }

  async deleteTask(): Promise<void> {
    const id = this.taskId();
    if (!id) {
      this.closed.emit();
      return;
    }
    try {
      await this.store.deleteTask(id);
      this.closed.emit();
    } catch {
      this.confirmDelete.set(false);
    }
  }

  requestDelete(): void {
    this.confirmDelete.set(true);
    if (this.confirmTimer) {
      clearTimeout(this.confirmTimer);
    }
    this.confirmTimer = setTimeout(() => this.confirmDelete.set(false), 5000);
  }

  /* ------------------------------ subtasks ----------------------------- */

  async addSubtask(event: Event): Promise<void> {
    event.preventDefault();
    const title = this.addSubtaskTitle().trim();
    if (!title) {
      return;
    }
    const id = await this.ensureSaved();
    if (!id) {
      return;
    }
    try {
      const task = await this.store.addSubtask(id, title);
      this.applyTask(task);
      this.addSubtaskTitle.set('');
    } catch {
      // handled by the store
    }
  }

  async toggleSubtask(subtask: Subtask): Promise<void> {
    try {
      const task = await this.store.setSubtaskDone(subtask.id, !subtask.done);
      this.applyTask(task);
    } catch {
      // handled by the store
    }
  }

  async renameSubtask(subtask: Subtask, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const value = input.value.trim();
    if (!value || value === subtask.title) {
      input.value = subtask.title;
      return;
    }
    try {
      const task = await this.store.updateSubtask(subtask.id, value);
      this.applyTask(task);
    } catch {
      input.value = subtask.title;
    }
  }

  async deleteSubtask(subtask: Subtask): Promise<void> {
    try {
      const task = await this.store.deleteSubtask(subtask.id);
      this.applyTask(task);
    } catch {
      // handled by the store
    }
  }

  /* ----------------------- réordonnancement des sous-tâches ------------------- */

  onSubtaskDragStart(event: DragEvent, subtask: Subtask): void {
    this.draggedSubtaskId.set(subtask.id);
    this.subtaskDrop.set(null);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', subtask.id);
      const row = (event.target as HTMLElement | null)?.closest('.sub-row');
      if (row) {
        event.dataTransfer.setDragImage(row, 14, 18);
      }
    }
  }

  onSubtaskDragOver(event: DragEvent, subtask: Subtask): void {
    const dragged = this.draggedSubtaskId();
    if (!dragged) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    if (dragged === subtask.id) {
      this.subtaskDrop.set(null);
      return;
    }
    const row = (event.target as HTMLElement | null)?.closest('.sub-row');
    if (!row) {
      return;
    }
    const rect = row.getBoundingClientRect();
    this.subtaskDrop.set({ id: subtask.id, after: event.clientY > rect.top + rect.height / 2 });
  }

  onSubtaskDrop(event: DragEvent, subtask: Subtask): void {
    const dragged = this.draggedSubtaskId();
    const target = this.subtaskDrop();
    this.resetSubtaskDrag();
    if (!dragged || dragged === subtask.id) {
      return;
    }
    event.preventDefault();
    const targetId = target?.id ?? subtask.id;
    const after = target?.after ?? false;
    const ids = this.subtasks()
      .map((item) => item.id)
      .filter((id) => id !== dragged);
    const targetIndex = ids.indexOf(targetId);
    if (targetIndex < 0) {
      return;
    }
    ids.splice(targetIndex + (after ? 1 : 0), 0, dragged);
    const ordered = ids
      .map((id) => this.subtasks().find((item) => item.id === id))
      .filter((item): item is Subtask => item !== undefined);
    this.subtasks.set(ordered);
    const taskId = this.taskId();
    if (!taskId) {
      return;
    }
    void this.store
      .reorderSubtasks(taskId, ids)
      .then((task) => this.applyTask(task))
      .catch(() => undefined);
  }

  onSubtaskDragEnd(): void {
    this.resetSubtaskDrag();
  }

  subtaskDropPosition(id: string): 'before' | 'after' | null {
    const target = this.subtaskDrop();
    if (!target || target.id !== id) {
      return null;
    }
    return target.after ? 'after' : 'before';
  }

  private resetSubtaskDrag(): void {
    this.draggedSubtaskId.set(null);
    this.subtaskDrop.set(null);
  }

  /* ------------------------------ pièces jointes ----------------------- */

  async addAttachment(): Promise<void> {
    const id = await this.ensureSaved();
    if (!id) {
      return;
    }
    try {
      const task = await this.store.addAttachment(id);
      this.applyTask(task);
    } catch {
      // handled by the store
    }
  }

  async deleteAttachment(attachment: TaskImage, event: Event): Promise<void> {
    event.stopPropagation();
    try {
      const task = await this.store.deleteAttachment(attachment.id);
      this.applyTask(task);
      if (this.lightbox()) {
        this.lightbox.set(null);
      }
    } catch {
      // handled by the store
    }
  }

  async openAttachment(attachment: TaskImage): Promise<void> {
    if (this.isImageAttachment(attachment)) {
      this.lightbox.set(attachment.dataUrl);
      return;
    }
    try {
      await this.store.openAttachment(attachment.id);
    } catch {
      // handled by the store
    }
  }

  isImageAttachment(attachment: TaskImage): boolean {
    return (
      attachment.dataUrl.length > 0 &&
      (attachment.mime.startsWith('image/') || attachment.dataUrl.startsWith('data:image/'))
    );
  }

  attachmentExtension(attachment: TaskImage): string {
    const dot = attachment.name.lastIndexOf('.');
    if (dot < 0 || dot === attachment.name.length - 1) {
      return 'FICHIER';
    }
    return attachment.name.slice(dot + 1).toUpperCase().slice(0, 4);
  }

  formatAttachmentSize(bytes: number): string {
    if (bytes <= 0) {
      return '';
    }
    if (bytes < 1024) {
      return `${bytes} o`;
    }
    if (bytes < 1024 * 1024) {
      return `${Math.round(bytes / 1024)} Ko`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
  }

  private async attachFiles(files: File[]): Promise<void> {
    const id = await this.ensureSaved();
    if (!id) {
      return;
    }
    try {
      const payload = await Promise.all(
        files.map(async (file) => ({
          name: file.name || `pièce-jointe-${Date.now()}`,
          data: await readFileAsDataURL(file),
        })),
      );
      const task = await this.store.addAttachments(id, payload);
      this.applyTask(task);
      this.store.notify(
        `${payload.length} pièce${payload.length > 1 ? 's jointes ajoutées' : ' jointe ajoutée'}.`,
        'accent',
      );
    } catch (error) {
      this.store.notify(errorMessage(error), 'error');
    }
  }

  private async attachPaths(paths: string[]): Promise<void> {
    const id = await this.ensureSaved();
    if (!id) {
      return;
    }
    try {
      const task = await this.store.addAttachmentPaths(id, paths);
      this.applyTask(task);
      this.store.notify(
        `${paths.length} pièce${paths.length > 1 ? 's jointes ajoutées' : ' jointe ajoutée'}.`,
        'accent',
      );
    } catch (error) {
      this.store.notify(errorMessage(error), 'error');
    }
  }

  /* --------------------------------- Claude ----------------------------- */

  async breakdown(): Promise<void> {
    this.aiError.set(null);
    if (!this.title().trim()) {
      this.store.notify('Donne d’abord un titre à la tâche.', 'error');
      return;
    }
    const id = await this.ensureSaved();
    if (!id) {
      return;
    }
    this.breakingDown.set(true);
    try {
      const suggestions = await this.store.breakDown(id);
      const existing = new Set(this.subtasks().map((subtask) => subtask.title.toLowerCase()));
      const fresh = suggestions.filter((suggestion) => !existing.has(suggestion.toLowerCase()));
      if (fresh.length === 0) {
        this.aiError.set('Claude n’a rien proposé de nouveau. Essaie avec une description plus détaillée.');
      }
      this.suggestions.set(fresh);
    } catch (error) {
      this.aiError.set(errorMessage(error));
    } finally {
      this.breakingDown.set(false);
    }
  }

  dismissSuggestions(): void {
    this.suggestions.set([]);
  }

  editSuggestion(index: number, value: string): void {
    this.suggestions.update((items) => items.map((item, i) => (i === index ? value : item)));
  }

  async addSuggestion(index: number): Promise<void> {
    const title = (this.suggestions()[index] ?? '').trim();
    if (!title) {
      this.suggestions.update((items) => items.filter((_, i) => i !== index));
      return;
    }
    const id = await this.ensureSaved();
    if (!id) {
      return;
    }
    try {
      const task = await this.store.addSubtask(id, title);
      this.applyTask(task);
      this.suggestions.update((items) => items.filter((_, i) => i !== index));
    } catch {
      // handled by the store
    }
  }

  async addAllSuggestions(): Promise<void> {
    const id = await this.ensureSaved();
    if (!id || this.suggestions().some((item) => item.trim()) === false) {
      return;
    }
    const titles = this.suggestions()
      .map((item) => item.trim())
      .filter(Boolean);
    try {
      const task = await this.store.addSubtasks(id, titles);
      this.applyTask(task);
      this.suggestions.set([]);
      this.store.notify(
        `${titles.length} sous-tâche${titles.length > 1 ? 's ajoutées' : ' ajoutée'}.`,
        'accent',
      );
    } catch {
      // handled by the store
    }
  }
}
