package src

import (
	"github.com/wailsapp/wails/v3/pkg/application"
)

// chromePalette mirrors the frontend tokens in styles.css for the native
// window chrome: --bg for the title and menu bars, --text and --muted for
// labels, --line for the border and the soft lavender accent for the hovered
// menu entry.
type chromePalette struct {
	bg, line, text, muted, hover uint32
}

func colour(r, g, b uint8) uint32 {
	return *application.NewRGBPtr(r, g, b)
}

// Native colours of each colour theme of frontend/src/app/themes.ts: the
// window background (--chrome), its border (--line), --text and --muted, and
// a soft accent for the hovered menu entry.
var themeChromes = map[string]chromePalette{
	"overdrive-light": {colour(0xe9, 0xea, 0xec), colour(0xe1, 0xe4, 0xe8), colour(0x2b, 0x2f, 0x36), colour(0x5c, 0x64, 0x70), colour(0xdd, 0xe8, 0xe1)},
	"nord-light":      {colour(0xe5, 0xe9, 0xf0), colour(0xdd, 0xe2, 0xea), colour(0x2e, 0x34, 0x40), colour(0x69, 0x73, 0x8a), colour(0xd6, 0xdf, 0xea)},
	"discord-light":   {colour(0xe3, 0xe5, 0xe8), colour(0xe6, 0xe7, 0xea), colour(0x06, 0x06, 0x07), colour(0x5c, 0x5e, 0x66), colour(0xe0, 0xe3, 0xff)},
	"github-light":    {colour(0xf6, 0xf8, 0xfa), colour(0xe4, 0xe8, 0xec), colour(0x1f, 0x23, 0x28), colour(0x65, 0x6d, 0x76), colour(0xdd, 0xf4, 0xff)},
	"latte":           {colour(0xe6, 0xe9, 0xef), colour(0xdc, 0xe0, 0xe8), colour(0x4c, 0x4f, 0x69), colour(0x7c, 0x7f, 0x93), colour(0xe6, 0xd9, 0xfb)},
	"solarized-light": {colour(0xee, 0xe8, 0xd5), colour(0xe8, 0xe1, 0xcc), colour(0x07, 0x36, 0x42), colour(0x7d, 0x8c, 0x8f), colour(0xdd, 0xe9, 0xf0)},
	"overdrive-dark":  {colour(0x0b, 0x0c, 0x0f), colour(0x2a, 0x2e, 0x36), colour(0xe1, 0xe3, 0xe8), colour(0x8b, 0x91, 0x9c), colour(0x4a, 0x2a, 0x2c)},
	"nord":            {colour(0x24, 0x29, 0x33), colour(0x3b, 0x42, 0x52), colour(0xec, 0xef, 0xf4), colour(0x9a, 0xa3, 0xb5), colour(0x3d, 0x52, 0x5c)},
	"discord":         {colour(0x1e, 0x1f, 0x22), colour(0x3b, 0x3d, 0x44), colour(0xf2, 0xf3, 0xf5), colour(0x94, 0x9b, 0xa4), colour(0x35, 0x3a, 0x6e)},
	"darcula":         {colour(0x3c, 0x3f, 0x41), colour(0x39, 0x3b, 0x3d), colour(0xd0, 0xd0, 0xd0), colour(0x8c, 0x8c, 0x8c), colour(0x55, 0x42, 0x30)},
	"dracula":         {colour(0x21, 0x22, 0x2c), colour(0x36, 0x38, 0x49), colour(0xf8, 0xf8, 0xf2), colour(0x8f, 0x98, 0xc4), colour(0x47, 0x3d, 0x63)},
	"gruvbox":         {colour(0x1d, 0x20, 0x21), colour(0x3c, 0x38, 0x36), colour(0xeb, 0xdb, 0xb2), colour(0xa8, 0x99, 0x84), colour(0x55, 0x3a, 0x22)},
	"mocha":           {colour(0x18, 0x18, 0x25), colour(0x2e, 0x2e, 0x42), colour(0xcd, 0xd6, 0xf4), colour(0x93, 0x99, 0xb2), colour(0x45, 0x3d, 0x5e)},
	"tokyo-night":     {colour(0x16, 0x16, 0x1e), colour(0x29, 0x2e, 0x42), colour(0xc0, 0xca, 0xf5), colour(0x82, 0x8b, 0xb8), colour(0x2d, 0x3a, 0x5e)},
	"github-dark":     {colour(0x01, 0x04, 0x09), colour(0x21, 0x26, 0x2d), colour(0xe6, 0xed, 0xf3), colour(0x8d, 0x96, 0xa0), colour(0x1c, 0x2f, 0x4d)},
	"solarized-dark":  {colour(0x00, 0x21, 0x2b), colour(0x0b, 0x3a, 0x45), colour(0xe3, 0xdf, 0xd0), colour(0x7f, 0x92, 0x95), colour(0x0e, 0x40, 0x5a)},
}

// darkColorThemes lists the dark themes, the others being light.
var darkColorThemes = map[string]bool{
	defaultDarkTheme: true, "overdrive-dark": true, "nord": true, "discord": true, "darcula": true, "dracula": true,
	"gruvbox": true, "mocha": true, "tokyo-night": true, "github-dark": true, "solarized-dark": true,
}

const (
	defaultLightTheme = "verk-light"
	defaultDarkTheme  = "verk-dark"
)

// normalizeColorTheme keeps a known theme of the right mode, or the default.
func normalizeColorTheme(id string, dark bool) string {
	_, known := themeChromes[id]
	if (known || id == defaultLightTheme || id == defaultDarkTheme) && darkColorThemes[id] == dark {
		return id
	}
	if dark {
		return defaultDarkTheme
	}
	return defaultLightTheme
}

// useColorThemes points the native palettes at the chosen themes.
func useColorThemes(settings Settings) {
	lightChrome, darkChrome = verkLightChrome, verkDarkChrome
	if p, ok := themeChromes[settings.LightTheme]; ok {
		lightChrome = p
	}
	if p, ok := themeChromes[settings.DarkTheme]; ok {
		darkChrome = p
	}
}

var (
	lightChrome = verkLightChrome
	darkChrome  = verkDarkChrome
)

var (
	verkLightChrome = chromePalette{
		bg:    colour(0xfb, 0xfa, 0xf8),
		line:  colour(0xea, 0xe7, 0xe1),
		text:  colour(0x26, 0x24, 0x2a),
		muted: colour(0x8f, 0x8b, 0x92),
		hover: colour(0xec, 0xe8, 0xff),
	}
	verkDarkChrome = chromePalette{
		bg:    colour(0x18, 0x17, 0x1b),
		line:  colour(0x34, 0x32, 0x3a),
		text:  colour(0xec, 0xeb, 0xef),
		muted: colour(0x91, 0x8e, 0x98),
		hover: colour(0x3a, 0x35, 0x58),
	}
)

// startupTheme reads the appearance setting before the window is created.
func (a *App) startupTheme() string {
	if a.store == nil {
		return themeSystem
	}
	settings, err := a.store.getSettings()
	if err != nil {
		return themeSystem
	}
	useColorThemes(settings)
	return settings.Theme
}

// resolveDark turns the setting into the theme to paint, asking the OS when
// the setting follows it.
func resolveDark(theme string) bool {
	switch theme {
	case themeDark:
		return true
	case themeLight:
		return false
	default:
		return systemPrefersDark()
	}
}

func windowsTheme(dark bool) application.Theme {
	if dark {
		return application.Dark
	}
	return application.Light
}

func macAppearance(theme string) application.MacAppearanceType {
	switch theme {
	case themeLight:
		return application.NSAppearanceNameAqua
	case themeDark:
		return application.NSAppearanceNameDarkAqua
	default:
		return application.DefaultAppearance
	}
}

// windowBackground matches --bg so the window does not flash before the
// webview paints.
func windowBackground(dark bool) application.RGBA {
	p := lightChrome
	if dark {
		p = darkChrome
	}
	return application.NewRGB(uint8(p.bg>>0), uint8(p.bg>>8), uint8(p.bg>>16))
}

// windowsChrome is the theme Wails applies when it creates the window.
// Later changes go through applyNativeTheme.
func windowsChrome() application.ThemeSettings {
	window := func(p chromePalette, active bool) *application.WindowTheme {
		text := p.text
		if !active {
			text = p.muted
		}
		return &application.WindowTheme{BorderColour: &p.line, TitleBarColour: &p.bg, TitleTextColour: &text}
	}
	menu := func(p chromePalette) *application.MenuBarTheme {
		return &application.MenuBarTheme{
			Default:  &application.TextTheme{Text: &p.text, Background: &p.bg},
			Hover:    &application.TextTheme{Text: &p.text, Background: &p.hover},
			Selected: &application.TextTheme{Text: &p.text, Background: &p.hover},
		}
	}
	return application.ThemeSettings{
		LightModeActive:   window(lightChrome, true),
		LightModeInactive: window(lightChrome, false),
		LightModeMenuBar:  menu(lightChrome),
		DarkModeActive:    window(darkChrome, true),
		DarkModeInactive:  window(darkChrome, false),
		DarkModeMenuBar:   menu(darkChrome),
	}
}

// refreshNativeTheme repaints the native chrome after the theme setting
// changed. It is a no-op on platforms whose chrome follows only at launch.
func (a *App) refreshNativeTheme() {
	if a.store == nil || a.window == nil {
		return
	}
	settings, err := a.store.getSettings()
	if err != nil {
		return
	}
	useColorThemes(settings)
	dark := resolveDark(settings.Theme)
	a.window.SetBackgroundColour(windowBackground(dark))
	a.applyNativeTheme(dark)
}
