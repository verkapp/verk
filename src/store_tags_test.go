package src

import (
	"testing"
	"time"
)

func TestTagsOnTasks(t *testing.T) {
	st := newTestStore(t)
	work, err := st.createTag("Verk", "")
	if err != nil {
		t.Fatalf("createTag: %v", err)
	}
	again, err := st.createTag("  verk ", "")
	if err != nil || again.ID != work.ID {
		t.Fatalf("same name should reuse the tag: %v %+v", err, again)
	}
	other, _ := st.createTag("Overdrive", "#559fe0")

	tags := []string{work.ID, other.ID, work.ID}
	task, err := st.createTask(TaskInput{Title: "Redesign", Tags: &tags})
	if err != nil {
		t.Fatalf("createTask: %v", err)
	}
	if len(task.Tags) != 2 {
		t.Fatalf("tags not deduplicated: %v", task.Tags)
	}
	// An update without tags keeps them.
	if task, err = st.updateTask(task.ID, TaskInput{Title: "Redesign 2"}); err != nil || len(task.Tags) != 2 {
		t.Fatalf("tags lost on update: %v %v", err, task.Tags)
	}

	snap, _ := st.snapshot()
	dir := t.TempDir()
	if err := writeSnapshotTree(dir, snap); err != nil {
		t.Fatalf("writeSnapshotTree: %v", err)
	}
	back, err := readSnapshotTree(dir)
	if err != nil || len(back.Tags) != 2 || back.Tasks[0].Tags != snap.Tasks[0].Tags {
		t.Fatalf("tags lost in the repository: %v %+v", err, back.Tags)
	}

	if err := st.deleteTag(work.ID); err != nil {
		t.Fatalf("deleteTag: %v", err)
	}
	task, _ = st.getTask(task.ID)
	if len(task.Tags) != 1 || task.Tags[0] != other.ID {
		t.Fatalf("deleted tag still on the task: %v", task.Tags)
	}

	// The deletion reaches a machine that still has the tag on the task.
	local, _ := st.snapshot()
	merged := mergeSnapshots(local, back, time.Now().UnixMilli())
	if len(merged.Tags) != 1 || merged.Tasks[0].Tags != other.ID {
		t.Fatalf("merge kept the deleted tag: %+v %q", merged.Tags, merged.Tasks[0].Tags)
	}
}
