package src

import (
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// Places the overlay can sit in. overlayCustom is where the user dragged it.
const (
	overlayTopRight     = "top-right"
	overlayTopCenter    = "top-center"
	overlayTopLeft      = "top-left"
	overlayBottomRight  = "bottom-right"
	overlayBottomCenter = "bottom-center"
	overlayBottomLeft   = "bottom-left"
	overlayCustom       = "custom"
)

func normalizeOverlayPosition(value string) string {
	switch value {
	case overlayTopCenter, overlayTopLeft, overlayBottomRight, overlayBottomCenter, overlayBottomLeft, overlayCustom:
		return value
	default:
		return overlayTopRight
	}
}

// Size of the floating « tâche en cours » window, in logical pixels.
const (
	overlayWidth  = 380
	overlayHeight = 60
	overlayMargin = 14
)

// overlayState is the small always-on-top window that shows the running
// task over every other app. It is created the first time it is needed and
// then only shown or hidden, so it keeps the place the user dragged it to.
type overlayState struct {
	mu        sync.Mutex
	window    *application.WebviewWindow
	visible   bool
	dismissed string // running set the user closed the overlay for
	// placedAt is when Verk last moved the window itself: the moves that
	// follow are not the user dragging it.
	placedAt  time.Time
	moveTimer *time.Timer
}

// startedKey identifies the set of running tasks: closing the overlay hides
// it until another task starts.
func startedKey(tasks []Task) string {
	ids := []string{}
	for _, t := range tasks {
		if !t.Done && t.StartedAt != nil {
			ids = append(ids, t.ID)
		}
	}
	sort.Strings(ids)
	return strings.Join(ids, ",")
}

// wantOverlay reports whether the overlay should be on screen, and the key of
// the running tasks.
func (a *App) wantOverlay() (bool, string) {
	if a.store == nil {
		return false, ""
	}
	settings, err := a.store.getSettings()
	if err != nil || !settings.FocusOverlay {
		return false, ""
	}
	tasks, err := a.store.listTasks()
	if err != nil {
		return false, ""
	}
	key := startedKey(tasks)
	return key != "", key
}

// refreshOverlay shows or hides the overlay after anything that can start or
// stop a task, or change the setting. Safe to call from any goroutine.
func (a *App) refreshOverlay() {
	if a.wapp == nil || a.ctx == nil || a.quitting.Load() {
		return
	}
	want, key := a.wantOverlay()
	a.overlay.mu.Lock()
	defer a.overlay.mu.Unlock()
	if a.overlay.dismissed != "" && a.overlay.dismissed != key {
		a.overlay.dismissed = ""
	}
	if want && a.overlay.dismissed == key {
		want = false
	}
	if want == a.overlay.visible {
		return
	}
	a.overlay.visible = want
	application.InvokeSync(func() {
		if want {
			if a.overlay.window == nil {
				a.overlay.window = a.newOverlayWindow()
			}
			a.overlay.window.Show()
			a.placeOverlayLocked()
		} else if a.overlay.window != nil {
			a.overlay.window.Hide()
		}
	})
}

// newOverlayWindow creates the overlay in the top right corner of the main
// screen. Must run on the main thread.
func (a *App) newOverlayWindow() *application.WebviewWindow {
	options := application.WebviewWindowOptions{
		Name:                       "overlay",
		Title:                      "Verk · tâche en cours",
		Width:                      overlayWidth,
		Height:                     overlayHeight,
		DisableResize:              true,
		Frameless:                  true,
		AlwaysOnTop:                true,
		BackgroundType:             application.BackgroundTypeTransparent,
		DefaultContextMenuDisabled: true,
		URL:                        "/?overlay=1",
		Mac: application.MacWindow{
			// Above other apps, on every Space and next to fullscreen apps.
			WindowLevel: application.MacWindowLevelFloating,
			CollectionBehavior: application.MacWindowCollectionBehaviorCanJoinAllSpaces |
				application.MacWindowCollectionBehaviorFullScreenAuxiliary,
			DisableShadow: true,
		},
		Windows: application.WindowsWindow{
			HiddenOnTaskbar: true,
		},
	}
	options.InitialPosition = application.WindowXY
	options.X, options.Y = a.overlayPoint()
	window := a.wapp.Window.NewWithOptions(options)
	a.overlay.placedAt = time.Now()
	// Dragging the overlay keeps it there, also after a restart.
	window.OnWindowEvent(events.Common.WindowDidMove, func(*application.WindowEvent) {
		a.overlay.mu.Lock()
		defer a.overlay.mu.Unlock()
		if time.Since(a.overlay.placedAt) < 600*time.Millisecond {
			return
		}
		if a.overlay.moveTimer != nil {
			a.overlay.moveTimer.Stop()
		}
		a.overlay.moveTimer = time.AfterFunc(400*time.Millisecond, a.saveDraggedOverlay)
	})
	return window
}

// overlayPoint is the absolute top-left corner for the chosen position.
func (a *App) overlayPoint() (int, int) {
	position := a.overlayPosition()
	if position == overlayCustom {
		x, okX, _ := a.store.settingInt("overlay_x")
		y, okY, _ := a.store.settingInt("overlay_y")
		if okX && okY {
			// Still on a connected screen? Otherwise fall back to the default.
			if screen := a.wapp.Screen.ScreenNearestDipPoint(application.Point{X: int(x), Y: int(y)}); screen != nil {
				area := screen.WorkArea
				if int(x) >= area.X-overlayWidth/2 && int(x) <= area.X+area.Width-overlayWidth/2 &&
					int(y) >= area.Y && int(y) <= area.Y+area.Height-overlayHeight/2 {
					return int(x), int(y)
				}
			}
		}
		position = overlayTopRight
	}
	screen := a.wapp.Screen.GetPrimary()
	if screen == nil {
		return overlayMargin, overlayMargin
	}
	area := screen.WorkArea
	x := area.X + area.Width - overlayWidth - overlayMargin
	y := area.Y + overlayMargin
	if strings.HasSuffix(position, "-left") {
		x = area.X + overlayMargin
	} else if strings.HasSuffix(position, "-center") {
		x = area.X + (area.Width-overlayWidth)/2
	}
	if strings.HasPrefix(position, "bottom-") {
		y = area.Y + area.Height - overlayHeight - overlayMargin
	}
	return x, y
}

// placeOverlayLocked moves the overlay to its position. Main thread, with
// overlay.mu held.
func (a *App) placeOverlayLocked() {
	if a.overlay.window == nil {
		return
	}
	x, y := a.overlayPoint()
	a.overlay.placedAt = time.Now()
	a.overlay.window.SetPosition(x, y)
}

func (a *App) overlayPosition() string {
	if a.store == nil {
		return overlayTopRight
	}
	value, _ := a.store.settingString("overlay_position")
	return normalizeOverlayPosition(value)
}

// saveDraggedOverlay remembers where the user dropped the overlay.
func (a *App) saveDraggedOverlay() {
	a.overlay.mu.Lock()
	window := a.overlay.window
	a.overlay.mu.Unlock()
	if window == nil || a.store == nil {
		return
	}
	x, y := window.Position()
	_ = a.store.setSetting("overlay_x", strconv.Itoa(x))
	_ = a.store.setSetting("overlay_y", strconv.Itoa(y))
	_ = a.store.setSetting("overlay_position", overlayCustom)
	a.emit("overlay:position", overlayCustom)
}

// GetOverlayPosition returns where the overlay sits: a corner, the middle
// of an edge, or "custom" once the user dragged it.
func (a *App) GetOverlayPosition() string {
	return a.overlayPosition()
}

// SetOverlayPosition moves the overlay to a corner or the middle of an edge.
func (a *App) SetOverlayPosition(position string) error {
	if err := a.ready(); err != nil {
		return err
	}
	position = normalizeOverlayPosition(position)
	if err := a.store.setSetting("overlay_position", position); err != nil {
		return err
	}
	a.overlay.mu.Lock()
	defer a.overlay.mu.Unlock()
	if a.overlay.window != nil {
		application.InvokeSync(a.placeOverlayLocked)
	}
	return nil
}

// tasksChanged tells every window (the main one and the overlay) that tasks
// changed, and updates the overlay.
func (a *App) tasksChanged() {
	a.emit("tasks:changed", nil)
	go a.refreshOverlay()
}

// HideOverlay closes the overlay until another task starts.
func (a *App) HideOverlay() {
	_, key := a.wantOverlay()
	a.overlay.mu.Lock()
	a.overlay.dismissed = key
	a.overlay.mu.Unlock()
	go a.refreshOverlay()
}

// OpenTaskInMain brings the main window back and opens a task in it.
func (a *App) OpenTaskInMain(id string) {
	a.sendAction("open-task:" + id)
}
