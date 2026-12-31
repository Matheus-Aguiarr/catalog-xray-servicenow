# Catalog X-Ray for ServiceNow

[English](README.md) | [Português](README.pt-BR.md)

See which Catalog UI Policies and Client Scripts affect each variable of a ServiceNow Catalog Item, without hunting through tables.

Catalog X-Ray is a Chrome extension for ServiceNow developers and administrators. Open a Catalog Item and it shows, directly in the Variables related list, how many active UI Policies and Client Scripts are linked to each variable. Click a badge or use the floating panel to inspect the logic behind that field.

![Catalog X-Ray demo: badges in the Variables related list opening the UI Policy and Client Script logic for a variable](docs/demo.gif)

## Why

Understanding why a catalog variable appears, disappears, becomes mandatory, or changes behavior usually means jumping between the Catalog Item, UI Policies, UI Policy Actions, and Client Scripts.

Catalog X-Ray puts that map where the work happens: beside the variable itself.

## Features

- **Badges in the Variables related list** showing `UI Policy ×N` and `Client Script ×N` beside each affected variable.
- Badges also appear beside variable labels in the catalog form/Try It view when the labels can be identified.
- **Clickable summary cards**:
  - **Active UI Policies** shows the general UI Policy list for the item.
  - **Affected variables** lists the variables and their logic counts; selecting one shows its UI Policies and Client Scripts.
  - **Client Scripts** shows the general Client Script list for the item.
- Readable UI Policy conditions using the variable technical name, operator, and value instead of only the raw encoded query.
- One-click copy button for the original encoded query.
- Direct links to open each UI Policy or Client Script record.
- Client Scripts are resolved by both `cat_variable` (`IO:<sys_id>`) and `variable_name`, so onChange scripts stay linked to the right variable.
- Floating panel that can be dragged anywhere on screen.
- Minimize, expand, and close controls.
- Configurable keyboard shortcut to open/close the panel. The default is **Alt + X**.
- The extension popup can toggle the panel and enable Catalog X-Ray on a custom ServiceNow domain.
- **Alt + Shift + X** also toggles the panel.
- Custom/vanity ServiceNow domains can be enabled one origin at a time from the extension popup.
- Panel position and shortcut preference are saved locally in Chrome.
- Light/dark glass theme that follows the ServiceNow instance, with Auto / Light / Dark override in settings.

![Catalog X-Ray switching between dark and light themes](docs/theme.gif)

![Catalog X-Ray panel being dragged and restored to its default position](docs/drag.gif)

## Install locally

Catalog X-Ray is not on the Chrome Web Store yet. To test the current version:

1. Clone this repository:

   ```bash
   git clone https://github.com/Matheus-Aguiarr/catalog-xray-servicenow.git
   cd catalog-xray-servicenow
   ```

2. Install dependencies and build the extension:

   ```bash
   npm ci
   npm run build
   ```

3. Open `chrome://extensions` in Chrome.
4. Enable **Developer mode**.
5. Click **Load unpacked**.
6. Select the generated `dist/` folder.
7. Open a Catalog Item in a ServiceNow instance.
8. Look at the **Variables** related list or use the Catalog X-Ray panel in the corner of the screen.

To update after pulling a new version, run `npm run build` again, click the reload button for Catalog X-Ray in `chrome://extensions`, and refresh the ServiceNow page.

Use a personal developer instance while testing new versions.

### Custom ServiceNow domains

Instances on `*.service-now.com` work automatically. If your instance uses a custom domain, open it, click the Catalog X-Ray icon, and choose **Ativar nesta instância**. Chrome asks for access only to that exact HTTPS origin; Catalog X-Ray does not request access to every website. You can disable that domain later from the same popup.

## How to use

### From the related list

In the Catalog Item **Variables** related list, affected variables display badges such as:

```text
Idade  UI Policy ×1  Client Script ×1
```

Clicking a badge opens the panel on that variable and highlights the corresponding UI Policy or Client Script.

### From the panel

The three cards at the top of the panel are navigation:

- **Active UI Policies**: every UI Policy linked directly to the Catalog Item.
- **Affected variables**: choose a variable to see only the logic linked to it.
- **Client Scripts**: every Catalog Client Script linked directly to the item.

Drag the panel by its top bar. Use the gear button to change the open/close shortcut or restore the default panel position.

## Privacy

No catalog data leaves the ServiceNow instance.

- `https://*.service-now.com/*` is enabled automatically.
- A custom ServiceNow domain runs only after you approve that exact HTTPS origin in the extension popup.
- The extension does not request `<all_urls>`.
- It uses your existing logged-in ServiceNow session.
- It queries that same instance through the Table API.
- There is no external server, account, analytics, or tracking.
- Chrome local storage is used only for the panel position and keyboard shortcut preference.

## How it works

The content script detects a Catalog Item or RITM from the page URL, reads the item `sys_id`, and queries the instance Table API:

| Table | Purpose |
| --- | --- |
| `sc_cat_item` | Catalog Item name and identity |
| `item_option_new` | Variables belonging to the item |
| `catalog_ui_policy` | UI Policies linked to the item, including `catalog_conditions` |
| `catalog_ui_policy_action` | What each policy does to each variable |
| `catalog_script_client` | Client Scripts linked to the item and their variables |

The extension then builds a variable-by-variable impact map and injects the badges into the related list and catalog form.

## Development

The source is split by responsibility under `src/`: page context detection, ServiceNow API access, catalog data mapping, condition parsing, panel/settings, badges, popup, and custom-domain registration. Styles live under `styles/`, and the Chrome-loadable extension is generated in `dist/`.

```bash
npm run build
npm test
npm run check
```

## Status

Current version: **0.6.0**

Catalog X-Ray is an independent personal project and is not affiliated with ServiceNow.
