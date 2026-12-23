/** Dark or light, to match the site and not the visitor's system: a dark planner on a light page looks broken. */
function behind(e: Element | null): 'light' | 'dark' { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor.match(/[\d.]+/g)?.map(Number); if (c && c.length >= 3 && (c[3] ?? 1) > 0.5) { const n = getComputedStyle(e).backgroundColor.startsWith('color(') ? 1 : 255; return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / n < 0.4 ? 'dark' : 'light'; } } return 'light'; }
/** Keeps a theme chosen in the shortcode; otherwise takes it from the page behind. */
export function siteTheme(e: HTMLElement) { if (e.dataset.theme !== 'light' && e.dataset.theme !== 'dark') e.dataset.theme = behind(e.parentElement); }
