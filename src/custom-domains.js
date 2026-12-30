const CUSTOM_SCRIPT_PREFIX = "catalog-xray-custom-";

export function isDefaultServiceNowHost(hostname) {
  return hostname === "service-now.com" || hostname.endsWith(".service-now.com");
}

export function originPatternForUrl(urlValue) {
  const url = new URL(urlValue);
  if (url.protocol !== "https:") return null;
  return `${url.origin}/*`;
}

export function isCustomOriginPattern(pattern) {
  const match = pattern.match(/^https:\/\/([^/*]+)\/\*$/);
  return Boolean(match && !isDefaultServiceNowHost(match[1]));
}

export function customScriptId(originPattern) {
  let hash = 5381;
  for (const character of originPattern) {
    hash = ((hash << 5) + hash + character.charCodeAt(0)) >>> 0;
  }
  return `${CUSTOM_SCRIPT_PREFIX}${hash.toString(16)}`;
}

export function desiredCustomRegistrations(origins = []) {
  return [...new Set(origins.filter(isCustomOriginPattern))].map((originPattern) => ({
    id: customScriptId(originPattern),
    matches: [originPattern],
    js: ["content.js"],
    css: ["panel.css"],
    runAt: "document_idle",
    allFrames: true,
    persistAcrossSessions: true,
  }));
}

export async function reconcileCustomDomains({ permissions, scripting }) {
  const granted = await permissions.getAll();
  const desired = desiredCustomRegistrations(granted.origins || []);
  const registered = await scripting.getRegisteredContentScripts();
  const ours = registered.filter((script) => script.id.startsWith(CUSTOM_SCRIPT_PREFIX));
  const desiredIds = new Set(desired.map((script) => script.id));
  const registeredIds = new Set(ours.map((script) => script.id));

  const staleIds = ours
    .filter((script) => !desiredIds.has(script.id))
    .map((script) => script.id);
  if (staleIds.length) {
    await scripting.unregisterContentScripts({ ids: staleIds });
  }

  const missing = desired.filter((script) => !registeredIds.has(script.id));
  if (missing.length) {
    await scripting.registerContentScripts(missing);
  }

  return desired;
}
