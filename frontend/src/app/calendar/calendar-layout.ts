/** Data type carried by a task dragged from a list onto the calendar. */
export const TASK_DRAG_TYPE = 'application/x-verk-task';

/** Calendar grid step, in minutes. */
export const SNAP = 15;

export interface SlotInput {
  id: string;
  /** Minutes since midnight. */
  start: number;
  /** Minutes since midnight, clipped to the day. */
  end: number;
}

export interface SlotLayout {
  id: string;
  start: number;
  end: number;
  /** Column of the event inside its overlap cluster, and the cluster width. */
  col: number;
  cols: number;
}

/**
 * Places the events of one day side by side when they overlap: each cluster
 * of overlapping events is split into as many columns as it needs.
 */
export function layoutDay(events: SlotInput[]): SlotLayout[] {
  const sorted = [...events].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: SlotLayout[] = [];
  let cluster: SlotLayout[] = [];
  let columnsEnd: number[] = [];
  let clusterEnd = -1;

  const flush = () => {
    for (const item of cluster) {
      item.cols = columnsEnd.length;
    }
    out.push(...cluster);
    cluster = [];
    columnsEnd = [];
  };

  for (const event of sorted) {
    if (cluster.length > 0 && event.start >= clusterEnd) {
      flush();
      clusterEnd = -1;
    }
    let col = columnsEnd.findIndex((end) => end <= event.start);
    if (col < 0) {
      col = columnsEnd.length;
      columnsEnd.push(event.end);
    } else {
      columnsEnd[col] = event.end;
    }
    cluster.push({ ...event, col, cols: 1 });
    clusterEnd = Math.max(clusterEnd, event.end);
  }
  flush();
  return out;
}

export function snap(minutes: number, step = SNAP): number {
  return Math.round(minutes / step) * step;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
