package src

func (a *App) ListTags() ([]Tag, error) {
	if err := a.ready(); err != nil {
		return nil, err
	}
	return a.store.listTags()
}

func (a *App) CreateTag(name, color string) (Tag, error) {
	if err := a.ready(); err != nil {
		return Tag{}, err
	}
	tag, err := a.store.createTag(name, color)
	if err == nil {
		a.requestSync()
	}
	return tag, err
}

func (a *App) UpdateTag(id, name, color string) (Tag, error) {
	if err := a.ready(); err != nil {
		return Tag{}, err
	}
	tag, err := a.store.updateTag(id, name, color)
	if err == nil {
		a.requestSync()
	}
	return tag, err
}

func (a *App) DeleteTag(id string) error {
	if err := a.ready(); err != nil {
		return err
	}
	if err := a.store.deleteTag(id); err != nil {
		return err
	}
	a.requestSync()
	a.tasksChanged()
	return nil
}

func (a *App) SetTaskTags(id string, tags []string) (Task, error) {
	if err := a.ready(); err != nil {
		return Task{}, err
	}
	task, err := a.store.setTaskTags(id, tags)
	if err == nil {
		a.requestSync()
	}
	return task, err
}
