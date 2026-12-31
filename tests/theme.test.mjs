import assert from "node:assert/strict";
import test from "node:test";
import {
  detectInstanceTheme,
  normalizeThemePreference,
  parseColor,
  resolveTheme,
  themeFromColor,
} from "../src/theme.js";

test("parses browser, ServiceNow triplet and hex colors", () => {
  assert.deepEqual(parseColor("rgb(16, 23, 21)"), {
    r: 16,
    g: 23,
    b: 21,
    a: 1,
  });
  assert.deepEqual(parseColor("255, 255, 255"), {
    r: 255,
    g: 255,
    b: 255,
    a: 1,
  });
  assert.deepEqual(parseColor("#173f38"), {
    r: 23,
    g: 63,
    b: 56,
    a: 1,
  });
  assert.equal(parseColor("transparent"), null);
});

test("classifies light and dark instance backgrounds", () => {
  assert.equal(themeFromColor("rgb(251, 251, 250)"), "light");
  assert.equal(themeFromColor("rgb(16, 23, 21)"), "dark");
  assert.equal(themeFromColor("rgba(0, 0, 0, 0)"), null);
});

test("manual theme preference wins over detection", () => {
  assert.equal(normalizeThemePreference("dark"), "dark");
  assert.equal(normalizeThemePreference("sepia"), "auto");
  assert.equal(resolveTheme("auto", "dark"), "dark");
  assert.equal(resolveTheme("light", "dark"), "light");
  assert.equal(resolveTheme("dark", "light"), "dark");
});

test("detects explicit theme, ServiceNow variables and page background", () => {
  const darkDocument = {
    documentElement: { dataset: { theme: "dark" }, className: "" },
    body: { dataset: {}, className: "" },
  };
  assert.equal(
    detectInstanceTheme({ documentImpl: darkDocument, windowImpl: {} }),
    "dark",
  );

  const root = { dataset: {}, className: "" };
  const body = { dataset: {}, className: "" };
  const variableWindow = {
    getComputedStyle(element) {
      return {
        backgroundColor: "rgba(0, 0, 0, 0)",
        getPropertyValue(name) {
          return element === root &&
            name === "--now-color_background--primary"
            ? "16, 23, 21"
            : "";
        },
      };
    },
  };
  assert.equal(
    detectInstanceTheme({
      documentImpl: { documentElement: root, body },
      windowImpl: variableWindow,
    }),
    "dark",
  );

  const backgroundWindow = {
    getComputedStyle(element) {
      return {
        backgroundColor:
          element === body ? "rgb(251, 251, 250)" : "rgba(0, 0, 0, 0)",
        getPropertyValue() {
          return "";
        },
      };
    },
  };
  assert.equal(
    detectInstanceTheme({
      documentImpl: { documentElement: root, body },
      windowImpl: backgroundWindow,
    }),
    "light",
  );
});
