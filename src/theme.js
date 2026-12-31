export const THEME_PREFERENCES = ["auto", "light", "dark"];

export function normalizeThemePreference(value) {
  return THEME_PREFERENCES.includes(value) ? value : "auto";
}

export function parseColor(value) {
  const text = String(value || "").trim();
  const rgb = text.match(
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i,
  );
  if (rgb) {
    const alpha = rgb[4]?.endsWith("%")
      ? Number(rgb[4].slice(0, -1)) / 100
      : rgb[4] === undefined
        ? 1
        : Number(rgb[4]);
    return {
      r: Number(rgb[1]),
      g: Number(rgb[2]),
      b: Number(rgb[3]),
      a: alpha,
    };
  }

  const triplet = text.match(/^([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)$/);
  if (triplet) {
    return {
      r: Number(triplet[1]),
      g: Number(triplet[2]),
      b: Number(triplet[3]),
      a: 1,
    };
  }

  const hex = text.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const expanded =
      hex[1].length === 3
        ? [...hex[1]].map((character) => character + character).join("")
        : hex[1];
    return {
      r: Number.parseInt(expanded.slice(0, 2), 16),
      g: Number.parseInt(expanded.slice(2, 4), 16),
      b: Number.parseInt(expanded.slice(4, 6), 16),
      a: 1,
    };
  }

  return null;
}

export function relativeLuminance(color) {
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel(color.r) +
    0.7152 * channel(color.g) +
    0.0722 * channel(color.b)
  );
}

export function themeFromColor(value) {
  const color = typeof value === "string" ? parseColor(value) : value;
  if (!color || color.a === 0) return null;
  return relativeLuminance(color) < 0.32 ? "dark" : "light";
}

export function resolveTheme(preference, detectedTheme) {
  const normalized = normalizeThemePreference(preference);
  if (normalized !== "auto") return normalized;
  return detectedTheme === "dark" ? "dark" : "light";
}

function explicitTheme(documentImpl) {
  const elements = [documentImpl?.documentElement, documentImpl?.body].filter(
    Boolean,
  );
  for (const element of elements) {
    const values = [
      element.dataset?.theme,
      element.dataset?.colorScheme,
      element.getAttribute?.("data-theme"),
      element.getAttribute?.("data-color-scheme"),
      element.className,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    if (/(^|[\s_-])dark($|[\s_-])|dark-theme|theme-dark/.test(values)) {
      return "dark";
    }
    if (/(^|[\s_-])light($|[\s_-])|light-theme|theme-light/.test(values)) {
      return "light";
    }
  }
  return null;
}

export function detectInstanceTheme({
  documentImpl = globalThis.document,
  windowImpl = globalThis.window,
} = {}) {
  const explicit = explicitTheme(documentImpl);
  if (explicit) return explicit;

  const root = documentImpl?.documentElement;
  const body = documentImpl?.body;
  const getStyle = windowImpl?.getComputedStyle?.bind(windowImpl);

  if (root && getStyle) {
    const rootStyle = getStyle(root);
    const serviceNowVariables = [
      "--now-color_background--primary",
      "--now-container--color",
      "--now-color--neutral-0",
    ];
    for (const variable of serviceNowVariables) {
      const theme = themeFromColor(rootStyle.getPropertyValue(variable));
      if (theme) return theme;
    }
  }

  if (getStyle) {
    for (const element of [body, root]) {
      if (!element) continue;
      const theme = themeFromColor(getStyle(element).backgroundColor);
      if (theme) return theme;
    }
  }

  return windowImpl?.matchMedia?.("(prefers-color-scheme: dark)")?.matches
    ? "dark"
    : "light";
}
