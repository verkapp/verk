import { inject, Injectable } from '@angular/core';

import { addDays, dueOnDay as dueOn, formatTime, resumeDay, startOfDay } from '../dates';
import { Task } from '../models';
import { Store } from '../store';
import { ContextMenu, MenuItem, SEPARATOR } from '../ui/context-menu';

/** Next Monday (never today). */
function nextMonday(now = Date.now()): Date {
  const today = startOfDay(now);
  const ahead = ((8 - today.getDay()) % 7) || 7;
  return addDays(today, ahead);
}

/** Next quarter hour from now. */
function nextQuarter(now = Date.now()): number {
  const step = 15 * 60_000;
  return Math.ceil(now / step) * step;
}

/**
 * The right-click actions of a task, shared by the lists, the calendar, the
 * timeline and the search.
 */
@Injectable({ providedIn: 'root' })
export class TaskMenu {
  private readonly store = inject(Store);
  private readonly menu = inject(ContextMenu);

  open(event: MouseEvent, task: Task, openTask: (id: string) => void): void {
    this.menu.open(event, this.items(task, openTask));
  }

  items(task: Task, openTask: (id: string) => void): MenuItem[] {
    const store = this.store;
    const quiet = <T>(promise: Promise<T>) => void promise.catch(() => undefined);
    const today = startOfDay(Date.now());
    const resume = resumeDay();
    const isDueOn = (day: Date) => task.dueAt !== null && startOfDay(task.dueAt).getTime() === day.getTime();
    const setDue = (dueAt: number | null) => void store.patchTask(task, { dueAt });
    const otherProfiles = store.profiles().filter((profile) => profile.id !== task.profileId);

    const due: MenuItem[] = [
      { label: 'Aujourd’hui', icon: 'today', checked: isDueOn(today), action: () => setDue(dueOn(task, today)) },
      { label: 'Demain', icon: 'sunrise', checked: isDueOn(addDays(today, 1)), action: () => setDue(dueOn(task, addDays(today, 1))) },
      {
        label: 'Lundi prochain',
        icon: 'calendar',
        checked: isDueOn(nextMonday()),
        action: () => setDue(dueOn(task, nextMonday())),
      },
      {
        label: 'Dans une semaine',
        icon: 'calendar',
        checked: isDueOn(addDays(today, 7)),
        action: () => setDue(dueOn(task, addDays(today, 7))),
      },
      SEPARATOR,
      { label: 'Sans échéance', icon: 'close', disabled: task.dueAt === null, action: () => setDue(null) },
    ];

    const plan: MenuItem[] = [
      {
        label: 'Maintenant',
        icon: 'play',
        hint: formatTime(nextQuarter()),
        action: () => void store.planTask(task, nextQuarter()),
      },
      {
        label: 'Demain matin',
        icon: 'sunrise',
        hint: '09:00',
        action: () => void store.planTask(task, addDays(today, 1).getTime() + 9 * 3_600_000),
      },
      {
        label: 'Cet après-midi',
        icon: 'today',
        hint: '14:00',
        disabled: Date.now() > today.getTime() + 14 * 3_600_000,
        action: () => void store.planTask(task, today.getTime() + 14 * 3_600_000),
      },
      SEPARATOR,
      { label: 'Retirer le créneau', icon: 'close', disabled: task.plannedAt === null, action: () => void store.planTask(task, null) },
    ];

    if (task.done) {
      return [
        { label: 'Ouvrir', icon: 'arrow-right', hint: '↵', action: () => openTask(task.id) },
        { label: 'Rouvrir', icon: 'refresh', action: () => quiet(store.setTaskDone(task.id, false)) },
        SEPARATOR,
        { label: 'Copier le titre', icon: 'list', action: () => void copy(task.title, store) },
        { label: 'Dupliquer', icon: 'plus', action: () => quiet(this.duplicate(task)) },
        SEPARATOR,
        {
          label: 'Supprimer',
          icon: 'trash',
          danger: true,
          confirm: 'Confirmer la suppression',
          action: () => quiet(store.deleteTask(task.id)),
        },
      ];
    }

    return [
      { label: 'Ouvrir', icon: 'arrow-right', hint: '↵', action: () => openTask(task.id) },
      { label: 'Marquer faite', icon: 'check', action: () => quiet(store.setTaskDone(task.id, true)) },
      {
        label: task.startedAt !== null ? 'Mettre en pause' : 'Commencer',
        icon: task.startedAt !== null ? 'pause' : 'play',
        action: () => quiet(store.setTaskStarted(task.id, task.startedAt === null)),
      },
      SEPARATOR,
      { label: 'Échéance', icon: 'flag', children: due },
      { label: 'Planifier un créneau', icon: 'clock', children: plan },
      { label: 'Étiquettes', icon: 'tag', children: this.tagItems(task, openTask) },
      { label: `Reprendre ${resume.label}`, icon: 'sunrise', action: () => quiet(store.deferTask(task)) },
      ...(otherProfiles.length > 0
        ? [
            {
              label: 'Déplacer vers',
              icon: 'folder',
              children: otherProfiles.map((profile) => ({
                label: profile.name,
                color: profile.color,
                action: () => {
                  void store.patchTask(task, { profileId: profile.id }).then((moved) => {
                    if (moved) {
                      store.notify(`Tâche déplacée dans « ${profile.name} ».`, 'default');
                    }
                  });
                },
              })),
            } satisfies MenuItem,
          ]
        : []),
      SEPARATOR,
      { label: 'Copier le titre', icon: 'list', action: () => void copy(task.title, store) },
      { label: 'Dupliquer', icon: 'plus', action: () => quiet(this.duplicate(task)) },
      SEPARATOR,
      { label: 'Ne pas faire', icon: 'ban', action: () => quiet(store.setTaskWontDo(task.id)) },
      {
        label: 'Supprimer',
        icon: 'trash',
        danger: true,
        confirm: 'Confirmer la suppression',
        action: () => quiet(store.deleteTask(task.id)),
      },
    ];
  }

  /** Ticks the task's tags; picking one adds or removes it. */
  private tagItems(task: Task, openTask: (id: string) => void): MenuItem[] {
    const tags = this.store.tags();
    if (tags.length === 0) {
      return [
        { label: 'Aucune étiquette', disabled: true },
        SEPARATOR,
        { label: 'Créer dans la tâche…', icon: 'plus', action: () => openTask(task.id) },
      ];
    }
    return tags.map((tag) => ({
      label: tag.name,
      color: tag.color,
      checked: task.tags.includes(tag.id),
      action: () => void this.store.toggleTaskTag(task, tag.id),
    }));
  }

  /** Copies title, description, dates, tags and subtasks into a new open task. */
  private async duplicate(task: Task): Promise<void> {
    const copy = await this.store.createTask({
      title: task.title,
      description: task.description,
      dueAt: task.dueAt,
      plannedAt: task.plannedAt,
      duration: task.duration,
      profileId: task.profileId,
      tags: task.tags,
    });
    if (task.subtasks.length > 0) {
      await this.store.addSubtasks(copy.id, task.subtasks.map((subtask) => subtask.title));
    }
    this.store.notify('Tâche dupliquée.', 'accent');
  }
}

async function copy(text: string, store: Store): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    store.notify('Titre copié.', 'default');
  } catch {
    store.notify('Impossible de copier dans le presse-papiers.', 'error');
  }
}
