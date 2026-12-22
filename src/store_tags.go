package src

import (
	"database/sql"
	"errors"
	"strings"
	"time"
)

var tagColors = []string{"#7b6cf0", "#4aa985", "#559fe0", "#ea8a62", "#dd7ba2", "#d3a640", "#8a8f98", "#e06a6a"}

const (
	maxTagName    = 32
	maxTaskTags   = 12
	tombstoneTag  = "tag"
	tagsSeparator = ","
)

// encodeTags stores tag IDs in the tasks.tags column, deduplicated, in the
// order the user put them.
func encodeTags(ids []string) string {
	seen := map[string]bool{}
	out := []string{}
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if id == "" || seen[id] || strings.Contains(id, tagsSeparator) {
			continue
		}
		seen[id] = true
		out = append(out, id)
		if len(out) == maxTaskTags {
			break
		}
	}
	return strings.Join(out, tagsSeparator)
}

func decodeTags(value string) []string {
	if value == "" {
		return []string{}
	}
	return strings.Split(value, tagsSeparator)
}

func (s *store) listTags() ([]Tag, error) {
	rows, err := s.db.Query(`SELECT id, name, color, position FROM tags ORDER BY position ASC, created_at ASC, id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	tags := []Tag{}
	for rows.Next() {
		var t Tag
		if err := rows.Scan(&t.ID, &t.Name, &t.Color, &t.Position); err != nil {
			return nil, err
		}
		tags = append(tags, t)
	}
	return tags, rows.Err()
}

func (s *store) getTag(id string) (Tag, error) {
	var t Tag
	err := s.db.QueryRow(`SELECT id, name, color, position FROM tags WHERE id = ?`, id).Scan(&t.ID, &t.Name, &t.Color, &t.Position)
	if errors.Is(err, sql.ErrNoRows) {
		return Tag{}, errNotFound
	}
	return t, err
}

func cleanTagName(name string) string {
	return clip(strings.Join(strings.Fields(name), " "), maxTagName)
}

// createTag adds a tag, or returns the existing one with the same name
// (case ignored), so typing a known name never makes a duplicate.
func (s *store) createTag(name, color string) (Tag, error) {
	name = cleanTagName(name)
	if name == "" {
		return Tag{}, errors.New("le nom de l’étiquette est obligatoire")
	}
	var existing string
	err := s.db.QueryRow(`SELECT id FROM tags WHERE lower(name) = lower(?)`, name).Scan(&existing)
	if err == nil {
		return s.getTag(existing)
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return Tag{}, err
	}
	var count, position int
	if err := s.db.QueryRow(`SELECT COUNT(*), COALESCE(MAX(position), -1) + 1 FROM tags`).Scan(&count, &position); err != nil {
		return Tag{}, err
	}
	if color == "" {
		color = tagColors[count%len(tagColors)]
	}
	id := newID()
	now := time.Now().UnixMilli()
	if _, err := s.db.Exec(`INSERT INTO tags (id, name, color, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
		id, name, color, position, now, now); err != nil {
		return Tag{}, err
	}
	return s.getTag(id)
}

func (s *store) updateTag(id, name, color string) (Tag, error) {
	name = cleanTagName(name)
	if name == "" {
		return Tag{}, errors.New("le nom de l’étiquette est obligatoire")
	}
	res, err := s.db.Exec(`UPDATE tags SET name = ?, color = CASE WHEN ? = '' THEN color ELSE ? END, updated_at = ? WHERE id = ?`,
		name, color, color, time.Now().UnixMilli(), id)
	if err != nil {
		return Tag{}, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return Tag{}, errNotFound
	}
	return s.getTag(id)
}

// deleteTag removes the tag and takes it off every task.
func (s *store) deleteTag(id string) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.Exec(`DELETE FROM tags WHERE id = ?`, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return errNotFound
	}
	now := time.Now().UnixMilli()
	rows, err := tx.Query(`SELECT id, tags FROM tasks WHERE tags != ''`)
	if err != nil {
		return err
	}
	type change struct{ id, tags string }
	changes := []change{}
	for rows.Next() {
		var taskID, value string
		if err := rows.Scan(&taskID, &value); err != nil {
			_ = rows.Close()
			return err
		}
		kept := []string{}
		for _, tagID := range decodeTags(value) {
			if tagID != id {
				kept = append(kept, tagID)
			}
		}
		if next := encodeTags(kept); next != value {
			changes = append(changes, change{taskID, next})
		}
	}
	if err := rows.Close(); err != nil {
		return err
	}
	for _, c := range changes {
		if _, err := tx.Exec(`UPDATE tasks SET tags = ?, updated_at = ? WHERE id = ?`, c.tags, now, c.id); err != nil {
			return err
		}
	}
	if err := recordTombstone(tx, tombstoneTag, id, "", now); err != nil {
		return err
	}
	return tx.Commit()
}

// setTaskTags replaces the tags of a task.
func (s *store) setTaskTags(id string, tags []string) (Task, error) {
	res, err := s.db.Exec(`UPDATE tasks SET tags = ?, updated_at = ? WHERE id = ?`, encodeTags(tags), time.Now().UnixMilli(), id)
	if err != nil {
		return Task{}, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return Task{}, errNotFound
	}
	return s.getTask(id)
}
