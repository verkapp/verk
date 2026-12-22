package src

import (
	"os"
	"regexp"
	"testing"
)

// Every colour theme of the frontend needs its native colours here, with the
// same mode, or the window would open in the wrong colours.
func TestColorThemesMatchFrontend(t *testing.T) {
	data, err := os.ReadFile("../frontend/src/app/themes.ts")
	if err != nil {
		t.Fatalf("themes.ts: %v", err)
	}
	entries := regexp.MustCompile(`id: '([a-z-]+)',\s*label: '[^']*',\s*dark: (true|false)`).FindAllStringSubmatch(string(data), -1)
	if len(entries) < 10 {
		t.Fatalf("only %d themes found in themes.ts", len(entries))
	}
	for _, entry := range entries {
		id, dark := entry[1], entry[2] == "true"
		if got := normalizeColorTheme(id, dark); got != id {
			t.Errorf("theme %q (dark=%v) is unknown to the backend (got %q)", id, dark, got)
		}
	}
	if normalizeColorTheme("nord", false) != defaultLightTheme {
		t.Error("a dark theme must not be accepted as the light one")
	}
	if normalizeColorTheme("", true) != defaultDarkTheme {
		t.Error("empty theme should fall back to the default")
	}
}
