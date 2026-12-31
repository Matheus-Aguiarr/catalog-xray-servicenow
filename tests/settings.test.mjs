import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SHORTCUT,
  createSettingsStore,
  matchesShortcut,
  shortcutLabel,
} from "../src/settings.js";

test("labels and matches the default shortcut", () => {
  assert.equal(shortcutLabel(DEFAULT_SHORTCUT), "Alt + X");
  assert.equal(
    matchesShortcut(
      { key: "X", altKey: true, ctrlKey: false, metaKey: false, shiftKey: false },
      DEFAULT_SHORTCUT,
    ),
    true,
  );
  assert.equal(
    matchesShortcut(
      { key: "x", altKey: true, ctrlKey: false, metaKey: false, shiftKey: true },
      DEFAULT_SHORTCUT,
    ),
    false,
  );
});

test("persists shortcut and panel position through the settings store", async () => {
  const values = new Map();
  const storage = {
    async get(key) {
      return { [key]: values.get(key) };
    },
    async set(entries) {
      Object.entries(entries).forEach(([key, value]) => values.set(key, value));
    },
    async remove(key) {
      values.delete(key);
    },
  };
  const store = createSettingsStore(storage);

  const shortcut = await store.saveShortcut({
    altKey: false,
    ctrlKey: true,
    metaKey: false,
    shiftKey: true,
    key: "k",
  });
  assert.equal(shortcut.label, "Ctrl + Shift + K");
  assert.deepEqual(await store.loadShortcut(), shortcut);

  await store.savePanelPosition({ left: 120, top: 80 });
  assert.deepEqual(await store.loadPanelPosition(), { left: 120, top: 80 });
  await store.resetPanelPosition();
  assert.equal(await store.loadPanelPosition(), null);

  assert.equal(await store.loadThemePreference(), "auto");
  assert.equal(await store.saveThemePreference("dark"), "dark");
  assert.equal(await store.loadThemePreference(), "dark");
  assert.equal(await store.saveThemePreference("invalid"), "auto");
});
