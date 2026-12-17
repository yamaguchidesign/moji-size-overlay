# Chrome Web Store listing (English) — draft

Status: draft, 2026-12-17. Not submitted. Publisher: kufudesign.
Use with the English build (1.0.3 = `auto/20261213-moji-en` rebased on main 62f44f6).
The current store build (1.0.2) has a Japanese-only UI and shows "(算出)" instead of "(computed)".

This folder is not part of the extension package (`.cws.json` `include` lists the shipped files).

---

## Name (max 45 chars)

Pick one. Each is also usable as `extName` in `_locales/en/messages.json`
(the current `extName` on the English branch is 46 chars and should be replaced).

| # | Name | Length |
|---|---|---|
| A (recommended) | Font Size Overlay: See CSS font-size on Page | 44 |
| B | Font Size Overlay - CSS font-size Checker | 41 |
| C | Font Size Overlay: rem, em & px on the Page | 43 |

## Summary (max 132 chars)

See the font-size written in the CSS (rem, em, %, px) next to the text. Label the whole page at once or one element on hover.

(125 chars. Also usable as `extDescription`.)

## Category

Developer Tools (currently: Productivity > Tools).

## Description

```
Font Size Overlay puts the font-size from a page's CSS right next to the text. You can check a whole page's type sizes without opening DevTools and clicking element by element.

WHAT IT SHOWS
- The value as it is written: 1.25rem, 0.875em, 120%, 14px, and so on.
- It reads inline styles and the page's stylesheets, and picks the rule that wins on specificity.
- It reads the size out of the font shorthand (for example "font: 700 1.5rem/1.2 serif") and resolves CSS variables.
- Values written in the CSS are shown on an orange label.
- When an element has no font-size of its own (it is only inherited), or the stylesheet cannot be read because it is on another domain, the label shows the computed pixel value in gray with "(computed)".

TWO DISPLAY MODES
- Show all + hover: every element that directly contains text gets a label, and the element under your cursor gets its own label as well.
- Hover only: a label appears only for the element you point at, and follows your cursor.
Hidden elements are skipped. Labels are placed again when you scroll, resize the window or the page changes.

HOW TO USE
1. Click the toolbar icon on the page you want to check.
2. Turn on "Show overlay". Chrome asks for permission for that site only.
3. Choose a display mode. If nothing appears, reload the page.

PERMISSIONS AND PRIVACY
- No site access is requested at install. The extension does not have standing access to all sites.
- When you turn it on for a site, Chrome asks for access to that site only. The extension then runs on that site's pages until you turn it off.
- The on/off setting is saved per site, and the display mode is saved once for all sites, in your browser's local storage.
- No account, no analytics, no network requests. Nothing about the pages you visit leaves your browser.

LIMITS
- It shows what the CSS says. It does not check whether a @media rule applies at the current width, and it does not take !important or cascade layers into account. For the size the browser actually uses, see the Computed panel in DevTools.
- It works on http and https pages. It does not run on chrome:// pages or the Chrome Web Store.

GOOD FOR
- Designers and front-end developers checking a build against the design
- Seeing whether a site uses rem, em, % or px
- Reviewing the type scale of a page at a glance

Free. Available in English and Japanese.
```

## Permission justifications (dashboard "Privacy practices" tab)

Single purpose:
> Shows the CSS font-size of text elements as labels on the current web page.

| Permission | Justification |
|---|---|
| activeTab | Used when the user opens the popup, to read the current tab's URL (origin) so the on/off setting can be saved and applied per site. |
| storage | Saves the per-site on/off setting and the display mode in chrome.storage.local. Nothing is sent anywhere. |
| scripting | Injects the overlay script and style into the current tab when the user turns it on, and registers them for that site only (chrome.scripting.registerContentScripts) so the overlay stays on after reload. The registration is removed when the user turns it off. |
| Host permissions (optional_host_permissions: http://*/*, https://*/*) | Requested at run time with chrome.permissions.request, one site at a time, only when the user turns the overlay on for that site. Nothing is granted at install. |
| Remote code | No. All code is in the package. |

Data usage: does not collect or use any user data (matches the current declaration).

Privacy policy URL: the URL now registered in the store, https://yamaguchi-seesaw.github.io/moji-size-overlay/ , returns 404 (checked 2026-12-17). It must point to a live page before resubmitting. `docs/index.html` is Japanese only; an English version is needed.

## Search terms

There is no keyword field. These are placed naturally in the name, summary and description:

font size, CSS font-size, font size checker, font size inspector, rem, em, px, type scale, typography, check font size, inspect text size, overlay, front-end, designer, developer tools

## Screenshots (to prepare, 1280x800)

1. Show all + hover on a sample page that mixes rem, a CSS variable, inline px and inherited text.
2. Hover only, cursor on a heading.
3. Popup in English (toggle, display mode).
4. Orange vs gray "(computed)" side by side, with a one-line caption.
