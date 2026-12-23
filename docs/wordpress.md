# WordPress plugin

Version 1.0.0 is the first public release: the whole planner on one page.

## Install

1. In WordPress, go to Plugins, Add Plugin, Upload Plugin, and choose `wireplat-1.0.0.zip`. Install and activate it.
2. Make a new page. Add a Shortcode block with `[wireplat]` and a second one with `[wireplat_check]`.
3. Set the page's visibility to Password protected, so it can be opened on a phone without logging in. Publish it, and leave it out of the menus.
4. Open the page, press "Run the check", then "Copy the report". Do this on each device that matters.

`[wireplat theme="light"]` or `"dark"` overrides the automatic match to the page background. The page asks search engines to stay away until the shortcode is `[wireplat public="yes"]`.

## Go public

1. Put `[wireplat public="yes"]` on the page and take `[wireplat_check]` off it. Search engines may then list it.
2. Set the title, the address and the visibility, then add it to the menu. A menu item with the CSS class `nav-wireplat` gets the icon. With the theme's "Page No Title" template, the planner's own name becomes the page heading.
3. Clear the site's cache once, and open the page logged out.

To test again later, put `[wireplat_check]` on any private page.

## Go back

- **Hide it:** deactivate the plugin. The page then shows the plain shortcode text.
- **Remove it:** delete the plugin, then the page. It adds no settings, tables or scheduled jobs, so nothing is left.
- **Return to an older version:** upload that ZIP and choose "Replace current with uploaded".

If a new version seems not to appear, clear the site's cache in the hosting dashboard. Script addresses change with each version, but the page around them may be cached.

## How it fits into the site

- Scripts load only on a page that holds one of the shortcodes. Other pages get one line of CSS for the menu icon.
- The planner lives in a shadow root. The theme's styles cannot reach it, and its styles and element ids cannot reach the theme or other tools.
- The server delivers static files and nothing else. Every calculation runs in the visitor's browser, and the lot is kept in that browser's local storage.
- The solver file is fetched only when someone asks for a plan.

## Tested here

WordPress 7.2 with Twenty Twenty-Five on PHP 8.3, installed from the ZIP by WordPress's own installer:

- Works at desktop and phone width, with a dark phone on a light site, and keeps the lot after a reload
- No Wireplat files on other pages, and no new settings or tables
- Blocked or missing files stop the planner with the reason, and it recovers when they come back
- Deactivating shows the shortcode text, and deleting leaves nothing

On EasyWP, 2026-12-22, version 0.8.0:

| | Mac, desktop app browser | iPhone, Safari |
| --- | --- | --- |
| Files arrive intact | Yes | Yes |
| Full plan, 448 simulations | 5.7 s, 4 at a time | 7.1 s, 3 at a time |
| Plan matches the tested one | Yes | Yes |
| Reference antennas | 10 of 10 | 9 of 10; the last is fixed in 0.8.1 |

EasyWP compresses the script but not the solver file, so a first visit downloads about 340 KB.

## Build

    npm i --no-save esbuild@0.28.2 && npm run build:wp

The ZIP is written to `dist/`. The build works out the answers the hosting check expects, using the same solver.
