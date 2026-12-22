package src

import "testing"

func TestPlannedSlotRoundTrip(t *testing.T) {
	st := newTestStore(t)
	plan := int64(1_800_000_000_000)

	task, err := st.createTask(TaskInput{Title: "Atelier", PlannedAt: &plan, Duration: 90})
	if err != nil {
		t.Fatalf("createTask: %v", err)
	}
	if task.PlannedAt == nil || *task.PlannedAt != plan || task.Duration != 90 {
		t.Fatalf("slot not persisted: %v %d", task.PlannedAt, task.Duration)
	}

	updated, err := st.updateTask(task.ID, TaskInput{Title: "Atelier", Duration: 5000})
	if err != nil {
		t.Fatalf("updateTask: %v", err)
	}
	if updated.PlannedAt != nil {
		t.Fatal("slot should be cleared")
	}
	if updated.Duration != maxDuration {
		t.Fatalf("duration not capped: %d", updated.Duration)
	}

	if _, err := st.updateTask(task.ID, TaskInput{Title: "Atelier", PlannedAt: &plan, Duration: 45}); err != nil {
		t.Fatalf("updateTask: %v", err)
	}
	snap, err := st.snapshot()
	if err != nil {
		t.Fatalf("snapshot: %v", err)
	}
	if len(snap.Tasks) != 1 || snap.Tasks[0].PlannedAt == nil || snap.Tasks[0].Duration != 45 {
		t.Fatalf("slot missing from snapshot: %+v", snap.Tasks)
	}
	if err := st.replaceSnapshot(snap); err != nil {
		t.Fatalf("replaceSnapshot: %v", err)
	}
	again, err := st.getTask(task.ID)
	if err != nil {
		t.Fatalf("getTask: %v", err)
	}
	if again.PlannedAt == nil || *again.PlannedAt != plan || again.Duration != 45 {
		t.Fatalf("slot lost through snapshot: %v %d", again.PlannedAt, again.Duration)
	}
}

func TestDeferMovesPlannedSlot(t *testing.T) {
	st := newTestStore(t)
	due := int64(1_800_000_000_000)
	plan := due - 3_600_000
	task, err := st.createTask(TaskInput{Title: "Rapport", DueAt: &due, PlannedAt: &plan, Duration: 30})
	if err != nil {
		t.Fatalf("createTask: %v", err)
	}
	day := int64(86_400_000)
	if err := st.deferTasks(map[string]int64{task.ID: due + day}, due); err != nil {
		t.Fatalf("deferTasks: %v", err)
	}
	moved, err := st.getTask(task.ID)
	if err != nil {
		t.Fatalf("getTask: %v", err)
	}
	if moved.PlannedAt == nil || *moved.PlannedAt != plan+day {
		t.Fatalf("slot should move with the deadline: %v", moved.PlannedAt)
	}
}
