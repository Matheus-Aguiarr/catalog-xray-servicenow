import { normalizeThemePreference } from "./theme.js";

export const DEFAULT_SHORTCUT = {
  altKey: true,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  key: "x",
  label: "Alt + X",
};

export function shortcutLabel(value) {
  const parts = [];
  if (value.ctrlKey) parts.push("Ctrl");
  if (value.altKey) parts.push("Alt");
  if (value.shiftKey) parts.push("Shift");
  if (value.metaKey) parts.push("Meta");
  parts.push(value.key.length === 1 ? value.key.toUpperCase() : value.key);
  return parts.join(" + ");
}

export function matchesShortcut(event, shortcut) {
  return (
    event.key.toLowerCase() === shortcut.key &&
    event.altKey === shortcut.altKey &&
    event.ctrlKey === shortcut.ctrlKey &&
    event.metaKey === shortcut.metaKey &&
    event.shiftKey === shortcut.shiftKey
  );
}

export function createSettingsStore(storage) {
  return {
    async loadShortcut() {
      try {
        const stored = await storage.get("catalogXrayShortcut");
        if (stored.catalogXrayShortcut?.key) return stored.catalogXrayShortcut;
      } catch {
        // Usa o atalho padrão.
      }
      return { ...DEFAULT_SHORTCUT };
    },

    async saveShortcut(value) {
      const shortcut = { ...value, label: shortcutLabel(value) };
      try {
        await storage.set({ catalogXrayShortcut: shortcut });
      } catch {
        // O atalho continua válido nesta página mesmo sem persistir.
      }
      return shortcut;
    },

    async loadPanelPosition() {
      try {
        const stored = await storage.get("catalogXrayPanelPosition");
        const position = stored.catalogXrayPanelPosition;
        if (Number.isFinite(position?.left) && Number.isFinite(position?.top)) {
          return position;
        }
      } catch {
        // Usa a posição padrão.
      }
      return null;
    },

    async savePanelPosition(position) {
      try {
        await storage.set({ catalogXrayPanelPosition: position });
      } catch {
        // A posição continua válida nesta página mesmo sem persistir.
      }
    },

    async loadThemePreference() {
      try {
        const stored = await storage.get("catalogXrayTheme");
        return normalizeThemePreference(stored.catalogXrayTheme);
      } catch {
        return "auto";
      }
    },

    async saveThemePreference(value) {
      const preference = normalizeThemePreference(value);
      try {
        await storage.set({ catalogXrayTheme: preference });
      } catch {
        // A preferência continua válida nesta página mesmo sem persistir.
      }
      return preference;
    },

    async resetPanelPosition() {
      try {
        await storage.remove("catalogXrayPanelPosition");
      } catch {
        // Nada a fazer: a posição visual já foi restaurada.
      }
    },
  };
}
