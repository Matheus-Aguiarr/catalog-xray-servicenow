import { escapeHtml } from "./panel-views.js";
import { DEFAULT_SHORTCUT, matchesShortcut, shortcutLabel } from "./settings.js";
import { detectInstanceTheme, resolveTheme } from "./theme.js";

export function createPanelController({
  documentImpl = globalThis.document,
  windowImpl = globalThis.window,
  runtime = globalThis.chrome?.runtime,
  settingsStore,
}) {
  const state = {
    shortcut: { ...DEFAULT_SHORTCUT },
    hidden: false,
    collapsed: false,
    settingsOpen: false,
    position: null,
    returnPosition: null,
    shiftReasons: new Set(),
    themePreference: "auto",
    resolvedTheme: "light",
    viewController: null,
  };

  const getPanel = () => documentImpl.getElementById("catalog-xray-panel");

  function prefersReducedMotion() {
    return windowImpl.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  }

  function animatePanelHeight(panel, mutate, reason = null) {
    if (!panel || prefersReducedMotion()) {
      mutate();
      return;
    }
    const startHeight = panel.getBoundingClientRect().height;
    mutate();
    panel.style.height = "auto";
    const endHeight = panel.getBoundingClientRect().height;
    if (Math.abs(endHeight - startHeight) < 1) {
      panel.style.height = "";
      return;
    }
    fitPanelToViewport(panel, endHeight, reason);
    panel.classList.add("cx-animating-height");
    panel.style.height = `${startHeight}px`;
    panel.getBoundingClientRect();
    panel.style.height = `${endHeight}px`;
    windowImpl.setTimeout(() => {
      panel.classList.remove("cx-animating-height");
      panel.style.height = "";
    }, 380);
  }

  function fitPanelToViewport(panel, projectedHeight, reason = null) {
    if (!panel || !state.position) return;
    const margin = 8;
    const rect = panel.getBoundingClientRect();
    const maxTop = Math.max(
      margin,
      windowImpl.innerHeight - projectedHeight - margin,
    );
    const desiredTop = Math.min(Math.max(rect.top, margin), maxTop);
    const deltaY = rect.top - desiredTop;
    if (Math.abs(deltaY) < 1) {
      if (reason && state.returnPosition) state.shiftReasons.add(reason);
      return;
    }

    if (!state.returnPosition) {
      state.returnPosition = { left: rect.left, top: rect.top };
    }
    if (reason) state.shiftReasons.add(reason);
    state.position = { left: rect.left, top: desiredTop };
    applyPosition(panel);
    if (!prefersReducedMotion() && panel.animate) {
      panel.animate(
        [
          { transform: `translateY(${deltaY}px)` },
          { transform: "translateY(0)" },
        ],
        { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
  }

  function returnPanelHome(panel) {
    if (!panel || !state.returnPosition) return;
    const start = panel.getBoundingClientRect();
    state.position = state.returnPosition;
    state.returnPosition = null;
    state.shiftReasons.clear();
    applyPosition(panel);
    settingsStore.savePanelPosition(state.position);
    if (prefersReducedMotion() || !panel.animate) return;
    const end = panel.getBoundingClientRect();
    const deltaX = start.left - end.left;
    const deltaY = start.top - end.top;
    if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) return;
    panel.animate(
      [
        { transform: `translate(${deltaX}px, ${deltaY}px)` },
        { transform: "translate(0, 0)" },
      ],
      { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }

  function animatePositionReset(panel) {
    const start = panel.getBoundingClientRect();
    panel.style.left = "";
    panel.style.top = "";
    panel.style.right = "";
    panel.style.bottom = "";
    if (prefersReducedMotion() || !panel.animate) return;
    const end = panel.getBoundingClientRect();
    const deltaX = start.left - end.left;
    const deltaY = start.top - end.top;
    if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) return;
    panel.animate(
      [
        { transform: `translate(${deltaX}px, ${deltaY}px)` },
        { transform: "translate(0, 0)" },
      ],
      { duration: 440, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }

  function applyTheme() {
    const detected = detectInstanceTheme({ documentImpl, windowImpl });
    state.resolvedTheme = resolveTheme(state.themePreference, detected);
    documentImpl.documentElement.dataset.catalogXrayTheme = state.resolvedTheme;
    const panel = getPanel();
    if (panel) panel.dataset.theme = state.resolvedTheme;
    const themeOptions = panel?.querySelector(".cx-theme-options");
    if (themeOptions) themeOptions.dataset.selected = state.themePreference;
    panel?.querySelectorAll("[data-theme-preference]").forEach((button) => {
      const selected = button.dataset.themePreference === state.themePreference;
      button.classList.toggle("cx-theme-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    return state.resolvedTheme;
  }

  function updateShortcutLabels() {
    const label = state.shortcut.label || shortcutLabel(state.shortcut);
    documentImpl.querySelectorAll(".cx-shortcut-value").forEach((element) => {
      element.innerHTML = label
        .split(" + ")
        .map((part) => `<kbd>${escapeHtml(part)}</kbd>`)
        .join('<span aria-hidden="true">+</span>');
      element.setAttribute("aria-label", label);
    });
  }

  function toggle() {
    const panel = getPanel();
    if (!panel) return false;
    state.hidden = !state.hidden;
    panel.classList.toggle("cx-hidden", state.hidden);
    if (!state.hidden) {
      state.collapsed = false;
      panel.classList.remove("cx-collapsed");
    }
    return true;
  }

  function clampPosition(panel, left, top) {
    const rect = panel.getBoundingClientRect();
    const margin = 8;
    return {
      left: Math.min(
        Math.max(margin, left),
        Math.max(margin, windowImpl.innerWidth - rect.width - margin),
      ),
      top: Math.min(
        Math.max(margin, top),
        Math.max(margin, windowImpl.innerHeight - rect.height - margin),
      ),
    };
  }

  function applyPosition(panel = getPanel()) {
    if (!panel || !state.position) return;
    state.position = clampPosition(panel, state.position.left, state.position.top);
    panel.style.left = `${state.position.left}px`;
    panel.style.top = `${state.position.top}px`;
    panel.style.right = "auto";
    panel.style.bottom = "auto";
  }

  function enableDrag(panel) {
    const headerElement = panel.querySelector(".cx-header");
    if (!headerElement) return;
    headerElement.title = "Arraste para mover";

    headerElement.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button")) return;
      const rect = panel.getBoundingClientRect();
      const offsetX = event.clientX - rect.left;
      const offsetY = event.clientY - rect.top;
      panel.classList.add("cx-dragging");
      headerElement.setPointerCapture?.(event.pointerId);
      event.preventDefault();

      const move = (moveEvent) => {
        state.position = clampPosition(
          panel,
          moveEvent.clientX - offsetX,
          moveEvent.clientY - offsetY,
        );
        applyPosition(panel);
      };
      const finish = () => {
        panel.classList.remove("cx-dragging");
        headerElement.removeEventListener("pointermove", move);
        headerElement.removeEventListener("pointerup", finish);
        headerElement.removeEventListener("pointercancel", finish);
        state.returnPosition = null;
        state.shiftReasons.clear();
        settingsStore.savePanelPosition(state.position);
      };

      headerElement.addEventListener("pointermove", move);
      headerElement.addEventListener("pointerup", finish);
      headerElement.addEventListener("pointercancel", finish);
    });
  }

  async function copyText(text) {
    try {
      await windowImpl.navigator.clipboard.writeText(text);
      return true;
    } catch {
      const textarea = documentImpl.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      documentImpl.body.appendChild(textarea);
      textarea.select();
      const copied = documentImpl.execCommand("copy");
      textarea.remove();
      return copied;
    }
  }

  function header(title) {
    return `<div class="cx-header">
      <span class="cx-logo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="m9 9 6 6M15 9l-6 6" stroke="#8fd0ae"/></svg></span>
      <span class="cx-title">Catalog X-Ray</span>
      <span class="cx-subtitle">${escapeHtml(title)}</span>
      <button class="cx-settings-button" title="Configurações" aria-label="Configurações">⚙</button>
      <button class="cx-min" title="Minimizar" aria-label="Minimizar">–</button>
      <button class="cx-expand" title="Expandir" aria-label="Expandir">▢</button>
      <button class="cx-close" title="Fechar" aria-label="Fechar">×</button>
    </div>
    <div class="cx-settings${state.settingsOpen ? " cx-settings-open" : ""}"><div class="cx-settings-inner">
      <div class="cx-setting-row">
        <div><strong>Tema</strong><span>Segue a instância por padrão</span></div>
        <div class="cx-theme-options" data-selected="auto" role="group" aria-label="Tema do Catalog X-Ray">
          <button type="button" data-theme-preference="auto">Auto</button>
          <button type="button" data-theme-preference="light">Claro</button>
          <button type="button" data-theme-preference="dark">Escuro</button>
        </div>
      </div>
      <div class="cx-setting-row">
        <div><strong>Atalho</strong><span>Abrir ou fechar o painel</span></div>
        <div class="cx-shortcut-controls">
          <span class="cx-shortcut-value"><kbd>Alt</kbd><span aria-hidden="true">+</span><kbd>X</kbd></span>
          <button class="cx-shortcut-capture" type="button">Alterar</button>
          <button class="cx-shortcut-reset cx-text-button" type="button">Restaurar</button>
        </div>
      </div>
      <div class="cx-setting-row">
        <div><strong>Posição</strong><span>Arraste pela barra superior</span></div>
        <button class="cx-position-reset cx-ghost-button" type="button">Restaurar</button>
      </div>
      <p class="cx-settings-foot">Também abre pelo ícone da extensão ou com <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>X</kbd>.</p>
    </div></div>`;
  }

  function render(title, bodyHtml, queriesByPolicyId = new Map()) {
    getPanel()?.remove();
    const panel = documentImpl.createElement("div");
    panel.id = "catalog-xray-panel";
    panel.classList.toggle("cx-hidden", state.hidden);
    panel.classList.toggle("cx-collapsed", state.collapsed);
    panel.innerHTML = `${header(title)}${bodyHtml}`;
    documentImpl.body.appendChild(panel);
    applyTheme();
    applyPosition(panel);
    enableDrag(panel);

    panel.querySelector(".cx-close")?.addEventListener("click", () => {
      state.hidden = true;
      panel.classList.add("cx-hidden");
    });
    panel.querySelector(".cx-min")?.addEventListener("click", () => {
      animatePanelHeight(panel, () => {
        state.collapsed = true;
        panel.classList.add("cx-collapsed");
      });
      returnPanelHome(panel);
    });
    panel.querySelector(".cx-expand")?.addEventListener("click", () => {
      animatePanelHeight(panel, () => {
        state.collapsed = false;
        panel.classList.remove("cx-collapsed");
      }, "expand");
    });

    const settings = panel.querySelector(".cx-settings");
    settings?.classList.toggle("cx-settings-open", state.settingsOpen);
    panel.querySelector(".cx-settings-button")?.addEventListener("click", () => {
      if (state.collapsed) {
        animatePanelHeight(panel, () => {
          state.collapsed = false;
          panel.classList.remove("cx-collapsed");
        }, "expand");
      }
      const openingSettings = !state.settingsOpen;
      if (openingSettings) {
        const settingsHeight =
          settings?.querySelector(".cx-settings-inner")?.scrollHeight || 0;
        const projectedHeight =
          Math.max(
            panel.getBoundingClientRect().height,
            panel.scrollHeight,
          ) +
          settingsHeight +
          10;
        fitPanelToViewport(panel, projectedHeight, "settings");
      }
      state.settingsOpen = openingSettings;
      settings?.classList.toggle("cx-settings-open", state.settingsOpen);
      if (!openingSettings) {
        state.shiftReasons.delete("settings");
        if (state.shiftReasons.size === 0) returnPanelHome(panel);
      }
    });

    const captureButton = panel.querySelector(".cx-shortcut-capture");
    captureButton?.addEventListener("click", () => {
      captureButton.textContent = "Pressione a combinação...";
      captureButton.classList.add("cx-capturing");

      const capture = async (event) => {
        if (["Alt", "Control", "Meta", "Shift"].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        documentImpl.removeEventListener("keydown", capture, true);

        if (!event.altKey && !event.ctrlKey && !event.metaKey) {
          captureButton.textContent = "Use Ctrl, Alt ou Meta + tecla";
          captureButton.classList.remove("cx-capturing");
          return;
        }

        state.shortcut = await settingsStore.saveShortcut({
          altKey: event.altKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
          key: event.key.toLowerCase(),
        });
        updateShortcutLabels();
        captureButton.textContent = "Alterar";
        captureButton.classList.remove("cx-capturing");
      };

      documentImpl.addEventListener("keydown", capture, true);
    });

    panel.querySelector(".cx-shortcut-reset")?.addEventListener("click", async () => {
      state.shortcut = await settingsStore.saveShortcut({ ...DEFAULT_SHORTCUT });
      updateShortcutLabels();
    });

    panel.querySelectorAll("[data-theme-preference]").forEach((button) => {
      button.addEventListener("click", async () => {
        state.themePreference = await settingsStore.saveThemePreference(
          button.dataset.themePreference,
        );
        applyTheme();
      });
    });

    panel.querySelector(".cx-position-reset")?.addEventListener("click", async () => {
      state.position = null;
      state.returnPosition = null;
      state.shiftReasons.clear();
      animatePositionReset(panel);
      await settingsStore.resetPanelPosition();
    });

    updateShortcutLabels();

    panel.querySelectorAll(".cx-copy-query").forEach((button) => {
      button.addEventListener("click", async () => {
        const query = queriesByPolicyId.get(button.dataset.policyId) || "";
        const copied = query && (await copyText(query));
        button.textContent = copied ? "✓" : "!";
        button.title = copied ? "Copied" : "Could not copy";
        windowImpl.setTimeout(() => {
          button.textContent = "⧉";
          button.title = "Copy encoded query";
        }, 1400);
      });
    });

    return panel;
  }

  function renderLoading() {
    return render(
      "carregando...",
      '<div class="cx-body"><p class="cx-muted">Buscando UI Policies deste item...</p></div>',
    );
  }

  function renderError(error) {
    return render(
      "erro",
      `<div class="cx-body">
        <p>Nao consegui buscar os dados: <strong>${escapeHtml(error.message)}</strong></p>
        <p class="cx-muted">Confere se voce esta logado na instancia e se seu usuario tem acesso de leitura a catalog_ui_policy. Depois recarrega a pagina.</p>
      </div>`,
    );
  }

  function focusItems(policyIds, scriptIds) {
    const panel = getPanel();
    if (!panel) return;
    state.hidden = false;
    state.collapsed = false;
    panel.classList.remove("cx-hidden", "cx-collapsed");
    panel
      .querySelectorAll(".cx-highlight")
      .forEach((item) => item.classList.remove("cx-highlight"));

    const visibleCard = (selector) =>
      [...panel.querySelectorAll(selector)].find(
        (card) => !card.closest(".cx-view-hidden"),
      );
    const targets = [
      ...policyIds.map((id) => visibleCard(`[data-policy-card="${id}"]`)),
      ...scriptIds.map((id) => visibleCard(`[data-script-card="${id}"]`)),
    ].filter(Boolean);

    targets.forEach((target) => target.classList.add("cx-highlight"));
    targets[0]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function init() {
    documentImpl.addEventListener(
      "keydown",
      (event) => {
        if (matchesShortcut(event, state.shortcut) && getPanel()) {
          event.preventDefault();
          event.stopPropagation();
          toggle();
        }
      },
      true,
    );

    runtime?.onMessage.addListener((message) => {
      if (message?.type === "TOGGLE_CATALOG_XRAY") toggle();
    });

    windowImpl.addEventListener("resize", () => applyPosition());

    settingsStore.loadShortcut().then((shortcut) => {
      state.shortcut = shortcut;
      updateShortcutLabels();
    });
    settingsStore.loadPanelPosition().then((position) => {
      state.position = position;
      applyPosition();
    });
    settingsStore.loadThemePreference().then((preference) => {
      state.themePreference = preference;
      applyTheme();
    });

    windowImpl
      .matchMedia?.("(prefers-color-scheme: dark)")
      ?.addEventListener?.("change", () => {
        if (state.themePreference === "auto") applyTheme();
      });

    if (windowImpl.MutationObserver) {
      let themeTimer = null;
      const observer = new windowImpl.MutationObserver(() => {
        if (state.themePreference !== "auto") return;
        windowImpl.clearTimeout(themeTimer);
        themeTimer = windowImpl.setTimeout(applyTheme, 120);
      });
      observer.observe(documentImpl.documentElement, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme", "data-color-scheme"],
      });
      if (documentImpl.body) {
        observer.observe(documentImpl.body, {
          attributes: true,
          attributeFilter: ["class", "style", "data-theme", "data-color-scheme"],
        });
      }
    }
  }

  return {
    init,
    render,
    renderLoading,
    renderError,
    focusItems,
    setViewController(controller) {
      state.viewController = controller;
    },
    selectVariable(variableId) {
      state.viewController?.selectVariable(variableId);
    },
  };
}
