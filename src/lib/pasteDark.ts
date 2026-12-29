/**
 * Sanitize rich-text HTML pasted into the composer while Dark Mode ("carbon")
 * is active. Light-mode apps (Google Docs, Apple Notes, Word, Gmail, macOS RTF
 * clipboards) stamp explicit dark foreground colors (#000-#333 / rgb(34,34,34))
 * and white page backgrounds onto pasted spans, rendering dark-on-dark in our
 * dark editor. Stripping default dark body text colors (unless sitting on an
 * intentional highlight) lets pasted text inherit the editor's adaptive ink
 * color - and also keeps sent mail adaptive in the recipient's client.
 */

type Rgba = [number, number, number, number];

const NAMED_COLORS: Record<string, Rgba> = {
  black: [0, 0, 0, 1],
  white: [255, 255, 255, 1],
  transparent: [0, 0, 0, 0],
  yellow: [255, 255, 0, 1],
  lightyellow: [255, 255, 224, 1],
  khaki: [240, 230, 140, 1],
  gold: [255, 215, 0, 1],
  lime: [0, 255, 0, 1],
  lightgreen: [144, 238, 144, 1],
  cyan: [0, 255, 255, 1],
  aqua: [0, 255, 255, 1],
  lightblue: [173, 216, 230, 1],
  pink: [255, 192, 203, 1],
  orange: [255, 165, 0, 1],
  red: [255, 0, 0, 1],
  green: [0, 128, 0, 1],
  blue: [0, 0, 255, 1],
  purple: [128, 0, 128, 1],
  magenta: [255, 0, 255, 1],
  lavender: [230, 230, 250, 1],
  gray: [128, 128, 128, 1],
  grey: [128, 128, 128, 1],
  darkgray: [169, 169, 169, 1],
  darkgrey: [169, 169, 169, 1],
  dimgray: [105, 105, 105, 1],
  dimgrey: [105, 105, 105, 1],
  darkslategray: [47, 79, 79, 1],
  darkslategrey: [47, 79, 79, 1],
};

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseAlpha(raw: string | undefined): number {
  if (!raw) return 1;
  const trimmed = raw.trim();
  if (trimmed.endsWith("%")) {
    const v = parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v / 100)) : 1;
  }
  const v = parseFloat(trimmed);
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
}

function parseChannel(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.endsWith("%")) {
    const v = parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(v) ? clampByte((v / 100) * 255) : null;
  }
  const v = parseFloat(trimmed);
  return Number.isFinite(v) ? clampByte(v) : null;
}

/** Parse common CSS color notations (#hex, rgb/rgba, named) without DOM/canvas. */
export function parseSimpleCssColor(raw: string): Rgba | null {
  const v = raw.replace(/!important\s*$/i, "").trim().toLowerCase();
  if (!v) return null;
  if (v in NAMED_COLORS) return NAMED_COLORS[v];

  if (v.startsWith("#")) {
    const hex = v.slice(1);
    if (/^[0-9a-f]{3}$/.test(hex)) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        1,
      ];
    }
    if (/^[0-9a-f]{4}$/.test(hex)) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        parseInt(hex[3] + hex[3], 16) / 255,
      ];
    }
    if (/^[0-9a-f]{6}$/.test(hex)) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        1,
      ];
    }
    if (/^[0-9a-f]{8}$/.test(hex)) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        parseInt(hex.slice(6, 8), 16) / 255,
      ];
    }
    return null;
  }

  const rgbMatch = /^rgba?\(\s*([^)]+)\s*\)$/.exec(v);
  if (rgbMatch) {
    const inner = rgbMatch[1].trim();
    const [rgbPart, slashAlpha] = inner.split("/");
    const parts = rgbPart
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean);
    if (parts.length < 3) return null;
    const r = parseChannel(parts[0]);
    const g = parseChannel(parts[1]);
    const b = parseChannel(parts[2]);
    if (r == null || g == null || b == null) return null;
    const a = parseAlpha(slashAlpha ?? parts[3]);
    return [r, g, b, a];
  }

  return null;
}

function relativeLuminance([r, g, b]: Rgba): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** True for default dark neutral body text (#000-#333 / rgb(34,34,34), etc.)
 *  that becomes unreadable on a dark composer surface. Preserves colored text
 *  like blue links or red accents. */
export function isDefaultDarkBodyColor(value: string): boolean {
  const rgba = parseSimpleCssColor(value);
  if (!rgba || rgba[3] < 0.05) return false;
  const [r, g, b] = rgba;
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  return relativeLuminance(rgba) <= 0.24 && chroma <= 24;
}

/** True when a background value is absent, transparent, or a plain white/near-
 *  white page canvas rather than an intentional highlight (like yellow). */
export function isPlainOrTransparentBackground(value: string): boolean {
  const v = value.replace(/!important\s*$/i, "").trim().toLowerCase();
  if (
    !v ||
    v === "none" ||
    v === "transparent" ||
    v === "inherit" ||
    v === "initial" ||
    v === "unset"
  ) {
    return true;
  }
  const rgba = parseSimpleCssColor(v);
  if (!rgba) return false;
  if (rgba[3] < 0.05) return true;
  const [r, g, b] = rgba;
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  return relativeLuminance(rgba) >= 0.94 && chroma <= 16;
}

function isOpaqueWhiteCanvas(value: string): boolean {
  const rgba = parseSimpleCssColor(value);
  if (!rgba || rgba[3] < 0.05) return false;
  const [r, g, b] = rgba;
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  return relativeLuminance(rgba) >= 0.94 && chroma <= 16;
}

/** Extract the first color-looking token from a `background` shorthand. */
function backgroundColorToken(value: string): string {
  const clean = value.replace(/!important\s*$/i, "").trim();
  if (parseSimpleCssColor(clean)) return clean;
  const rgbMatch = /rgba?\([^)]+\)/i.exec(clean);
  if (rgbMatch) return rgbMatch[0];
  const hexMatch = /#[0-9a-f]{3,8}\b/i.exec(clean);
  if (hexMatch) return hexMatch[0];
  const tokens = clean.split(/\s+/);
  for (const tok of tokens) {
    if (parseSimpleCssColor(tok)) return tok;
  }
  return clean;
}

interface StyleDecl {
  name: string;
  rawName: string;
  value: string;
}

function parseStyleAttr(style: string): StyleDecl[] {
  const out: StyleDecl[] = [];
  for (const part of style.split(";")) {
    const colon = part.indexOf(":");
    if (colon < 0) continue;
    const rawName = part.slice(0, colon).trim();
    const value = part.slice(colon + 1).trim();
    if (!rawName || !value) continue;
    out.push({ name: rawName.toLowerCase(), rawName, value });
  }
  return out;
}

function serializeStyleAttr(decls: StyleDecl[]): string {
  return decls.map((d) => `${d.rawName}: ${d.value}`).join("; ");
}

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

/** Clean a clipboard HTML fragment for pasting into the Dark Mode composer:
 *  - Extracts the body inner HTML when the clipboard carries a full document
 *    (common for macOS RTF/WebKit, Chrome, Safari, Word, and Google Docs).
 *  - Drops <style>/<script>/<meta>/comments that shouldn't enter the editor.
 *  - Strips default dark foreground text colors (#000-#333) and plain white
 *    page backgrounds whenever the text does NOT sit on an intentional
 *    background highlight (e.g., yellow highlighter or <mark>). */
export function sanitizePastedHtmlForDarkMode(html: string): string {
  if (!html) return "";

  let frag = html;
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(frag);
  if (bodyMatch) {
    frag = bodyMatch[1];
  }
  frag = frag
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|head|title)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(meta|link)\b[^>]*\/?>/gi, "");

  // Track ancestor highlight state so dark text inside a highlighted <mark> or
  // <span style="background-color: yellow"> stays dark and readable.
  const highlightStack: boolean[] = [false];

  return frag.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g, (full, slash, rawTag, attrs) => {
    const tag = rawTag.toLowerCase();
    if (slash) {
      if (highlightStack.length > 1) highlightStack.pop();
      return full;
    }

    const selfClosing = /\/\s*$/.test(attrs) || VOID_TAGS.has(tag);
    const parentHighlighted = highlightStack[highlightStack.length - 1];

    // Inspect inline style, bgcolor, and <font color>.
    const styleMatch = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const bgcolorMatch = /\bbgcolor\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const bgcolor = bgcolorMatch ? (bgcolorMatch[1] ?? bgcolorMatch[2] ?? bgcolorMatch[3] ?? "") : "";

    let decls = styleMatch ? parseStyleAttr(styleMatch[1] ?? styleMatch[2] ?? "") : [];
    let ownHighlight = tag === "mark";
    let stripBgcolorAttr = false;

    if (bgcolor) {
      if (isOpaqueWhiteCanvas(bgcolor)) {
        stripBgcolorAttr = true;
      } else if (!isPlainOrTransparentBackground(bgcolor)) {
        ownHighlight = true;
      }
    }

    // Check background declarations first: strip plain white page canvas
    // backgrounds, and detect real highlights (yellow, cyan, etc.).
    const keptDecls: StyleDecl[] = [];
    for (const d of decls) {
      if (d.name === "background-color" || d.name === "background") {
        const tok = backgroundColorToken(d.value);
        if (d.name === "background-color" && isOpaqueWhiteCanvas(tok)) {
          // Drop white page canvas pasted from light-mode docs.
          continue;
        }
        if (
          d.name === "background" &&
          isOpaqueWhiteCanvas(tok) &&
          !/url\(|gradient\(/i.test(d.value)
        ) {
          continue;
        }
        if (!isPlainOrTransparentBackground(tok)) {
          ownHighlight = true;
        }
      }
      keptDecls.push(d);
    }
    decls = keptDecls;

    const effectiveHighlight = parentHighlighted || ownHighlight;

    // Strip default dark foreground colors when there is no highlight behind them.
    if (!effectiveHighlight) {
      decls = decls.filter((d) => !(d.name === "color" && isDefaultDarkBodyColor(d.value)));
    }

    let nextAttrs = attrs;

    if (styleMatch) {
      const nextStyle = serializeStyleAttr(decls);
      nextAttrs = nextAttrs.replace(
        /\s*\bstyle\s*=\s*(?:"[^"]*"|'[^']*')/i,
        nextStyle ? ` style="${nextStyle}"` : "",
      );
    }

    if (stripBgcolorAttr) {
      nextAttrs = nextAttrs.replace(/\s*\bbgcolor\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "");
    }

    if (!effectiveHighlight && tag === "font") {
      nextAttrs = nextAttrs.replace(
        /\s*\bcolor\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
        (m: string, q1?: string, q2?: string, q3?: string) => {
          const val = q1 ?? q2 ?? q3 ?? "";
          return isDefaultDarkBodyColor(val) ? "" : m;
        },
      );
    }

    if (!selfClosing) {
      highlightStack.push(effectiveHighlight);
    }

    return `<${rawTag}${nextAttrs}>`;
  });
}

/** Live-DOM counterpart for RTF/native pastes where WebKit inserts styled nodes
 *  without exposing `text/html` on the clipboard event. */
export function stripDarkTextColorsInDom(root: HTMLElement): void {
  const walk = (el: HTMLElement, parentHighlighted: boolean) => {
    const tag = el.tagName.toLowerCase();
    let ownHighlight = tag === "mark";

    const bgColor = el.style.backgroundColor;
    if (bgColor) {
      if (isOpaqueWhiteCanvas(bgColor)) {
        el.style.removeProperty("background-color");
      } else if (!isPlainOrTransparentBackground(bgColor)) {
        ownHighlight = true;
      }
    }

    const bgcolorAttr = el.getAttribute("bgcolor");
    if (bgcolorAttr) {
      if (isOpaqueWhiteCanvas(bgcolorAttr)) {
        el.removeAttribute("bgcolor");
      } else if (!isPlainOrTransparentBackground(bgcolorAttr)) {
        ownHighlight = true;
      }
    }

    const effectiveHighlight = parentHighlighted || ownHighlight;
    if (!effectiveHighlight) {
      if (el.style.color && isDefaultDarkBodyColor(el.style.color)) {
        el.style.removeProperty("color");
      }
      if (tag === "font") {
        const fontColor = el.getAttribute("color");
        if (fontColor && isDefaultDarkBodyColor(fontColor)) {
          el.removeAttribute("color");
        }
      }
      if (el.getAttribute("style")?.trim() === "") {
        el.removeAttribute("style");
      }
    }

    for (const child of el.children) {
      walk(child as HTMLElement, effectiveHighlight);
    }
  };

  for (const child of root.children) {
    walk(child as HTMLElement, false);
  }
}
