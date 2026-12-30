import { isDefaultServiceNowHost, originPatternForUrl } from "./custom-domains.js";

const originElement = document.getElementById("origin");
const statusElement = document.getElementById("status");
const toggleButton = document.getElementById("toggle");
const enableButton = document.getElementById("enable");
const disableButton = document.getElementById("disable");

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
    originElement.textContent = "Aba atual";
    statusElement.textContent = "Não consegui identificar a URL desta aba.";
    toggleButton.disabled = true;
    return;
  }

  const url = new URL(activeTab.url);
  originElement.textContent = url.hostname;
  originPattern = originPatternForUrl(activeTab.url);

  if (!originPattern) {
    statusElement.textContent = "O Catalog X-Ray funciona em instâncias ServiceNow via HTTPS.";
    toggleButton.disabled = true;
    return;
  }

  if (isDefaultServiceNowHost(url.hostname)) {
    statusElement.textContent = "Domínio padrão do ServiceNow: ativado automaticamente.";
    enableButton.hidden = true;
    disableButton.hidden = true;
    return;
  }

  const enabled = await chrome.permissions.contains({ origins: [originPattern] });
  statusElement.textContent = enabled
    ? "Domínio customizado ativado. O painel carrega automaticamente nesta instância."
    : "Domínio customizado ainda não ativado. Você pode ativar só para esta origem, sem liberar a web inteira.";
  enableButton.hidden = enabled;
  disableButton.hidden = !enabled;
}

toggleButton.addEventListener("click", async () => {
  toggleButton.disabled = true;
  try {
    await togglePanel();
  } catch {
    statusElement.textContent = "Não consegui injetar o painel nesta aba. Confira se ela é uma instância ServiceNow.";
    toggleButton.disabled = false;
  }
});

enableButton.addEventListener("click", async () => {
  enableButton.disabled = true;
  const granted = await chrome.permissions.request({ origins: [originPattern] });
  if (!granted) {
    statusElement.textContent = "Permissão não concedida. Nada foi ativado neste domínio.";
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
  statusElement.textContent = "Não consegui verificar esta aba.";
});
