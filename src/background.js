// Catalog X-Ray background service worker.
// - Reads g_ck from the page's main world for Table API calls.
// - Reconciles dynamically registered content scripts for custom domains.
// - Toggles or injects the panel from the keyboard command.
import { reconcileCustomDomains } from "./custom-domains.js";

const reconcile = () =>
  reconcileCustomDomains({
    permissions: chrome.permissions,
    scripting: chrome.scripting,
  }).catch((error) => console.error("[Catalog X-Ray] custom domain reconcile", error));

chrome.runtime.onInstalled.addListener(reconcile);
chrome.runtime.onStartup.addListener(reconcile);
chrome.permissions.onAdded.addListener(reconcile);
chrome.permissions.onRemoved.addListener(reconcile);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "RECONCILE_CUSTOM_DOMAINS") {
    reconcile().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message?.type !== "GET_TOKEN" || !sender.tab) return;

  chrome.scripting
    .executeScript({
      target: { tabId: sender.tab.id, frameIds: [sender.frameId] },
      world: "MAIN",
      func: () => window.g_ck || null,
    })
    .then((results) => sendResponse({ token: results?.[0]?.result || null }))
    .catch(() => sendResponse({ token: null }));

  return true;
});

async function toggleCatalogXray(tab) {
  if (!tab?.id) return;

  try {
    await chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_CATALOG_XRAY" });
    return;
  } catch {
    // The content script is not present yet. A keyboard command is a user
    // invocation, so activeTab lets us inject it once on a custom domain.
  }

  try {
    await chrome.scripting.insertCSS({
      target: { tabId: tab.id, allFrames: true },
      files: ["panel.css"],
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ["content.js"],
    });
  } catch {
    // Unsupported page or a page without a Catalog Item/RITM.
  }
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-catalog-xray") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  toggleCatalogXray(tab);
});
