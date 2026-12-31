import { isDefaultServiceNowHost, originPatternForUrl } from "./custom-domains.js";

const statusElement = document.getElementById("status");
const statusTitleElement = document.getElementById("status-title");
const statusDetailElement = document.getElementById("status-detail");
const toggleButton = document.getElementById("toggle");
const enableButton = document.getElementById("enable");
const disableButton = document.getElementById("disable");

function setStatus(title, detail, state = "ready") {
  statusTitleElement.textContent = title;
  statusDetailElement.textContent = detail;
  statusElement.dataset.state = state;
}

let activeTab = null;
let originPattern = null;

async function injectPanel() {
  await chrome.scripting.insertCSS({
    target: { tabId: activeTab.id, allFrames: true },
    files: ["panel.css"],
  });
  await chrome.scripting.executeScript({
    target: { tabId: activeTab.id, allFrames: true },
    files: ["content.js"],
  });
}

async function togglePanel() {
  try {
    await chrome.tabs.sendMessage(activeTab.id, { type: "TOGGLE_CATALOG_XRAY" });
  } catch {
    await injectPanel();
  }
  window.close();
}

async function refresh() {
  [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!activeTab?.url) {
    setStatus("Aba não identificada", "Não consegui identificar a URL desta aba.", "error");
    toggleButton.disabled = true;
    return;
  }

  const url = new URL(activeTab.url);
  originPattern = originPatternForUrl(activeTab.url);

  if (!originPattern) {
    setStatus("Fora de uma instância", "O Catalog X-Ray funciona em instâncias ServiceNow via HTTPS.", "error");
    toggleButton.disabled = true;
    return;
  }

  if (isDefaultServiceNowHost(url.hostname)) {
    setStatus("Ativo nesta instância", url.hostname);
    enableButton.hidden = true;
    disableButton.hidden = true;
    return;
  }

  const enabled = await chrome.permissions.contains({ origins: [originPattern] });
  if (enabled) {
    setStatus("Ativo nesta instância", url.hostname);
  } else {
    setStatus(
      "Domínio customizado",
      `${url.hostname} ainda não está ativado. A permissão vale só para esta origem.`,
      "pending",
    );
  }
  enableButton.hidden = enabled;
  disableButton.hidden = !enabled;
}

toggleButton.addEventListener("click", async () => {
  toggleButton.disabled = true;
  try {
    await togglePanel();
  } catch {
    setStatus("Não consegui abrir", "Confira se esta aba é uma instância ServiceNow.", "error");
    toggleButton.disabled = false;
  }
});

enableButton.addEventListener("click", async () => {
  enableButton.disabled = true;
  const granted = await chrome.permissions.request({ origins: [originPattern] });
  if (!granted) {
    setStatus("Permissão não concedida", "Nada foi ativado neste domínio.", "error");
    enableButton.disabled = false;
    return;
  }

  await chrome.runtime.sendMessage({ type: "RECONCILE_CUSTOM_DOMAINS" });
  try {
    await injectPanel();
  } catch {
    // O registro dinâmico vale para os próximos carregamentos.
  }
  await refresh();
});

disableButton.addEventListener("click", async () => {
  disableButton.disabled = true;
  await chrome.permissions.remove({ origins: [originPattern] });
  await chrome.runtime.sendMessage({ type: "RECONCILE_CUSTOM_DOMAINS" });
  await refresh();
  disableButton.disabled = false;
});

refresh().catch((error) => {
  console.error("[Catalog X-Ray popup]", error);
  setStatus("Não consegui verificar", "Feche e abra o popup para tentar de novo.", "error");
});
