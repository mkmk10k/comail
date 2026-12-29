import { describe, expect, it } from "vitest";
import {
  isDefaultDarkBodyColor,
  sanitizePastedHtmlForDarkMode,
} from "./pasteDark";

describe("isDefaultDarkBodyColor", () => {
  it("matches #000-#333 and dark neutral rgb/rgba body text colors", () => {
    expect(isDefaultDarkBodyColor("#000")).toBe(true);
    expect(isDefaultDarkBodyColor("#000000")).toBe(true);
    expect(isDefaultDarkBodyColor("#111")).toBe(true);
    expect(isDefaultDarkBodyColor("#222")).toBe(true);
    expect(isDefaultDarkBodyColor("#222222")).toBe(true);
    expect(isDefaultDarkBodyColor("#333")).toBe(true);
    expect(isDefaultDarkBodyColor("#333333")).toBe(true);
    expect(isDefaultDarkBodyColor("rgb(0, 0, 0)")).toBe(true);
    expect(isDefaultDarkBodyColor("rgb(34, 34, 34)")).toBe(true);
    expect(isDefaultDarkBodyColor("rgba(0, 0, 0, 0.87)")).toBe(true);
    expect(isDefaultDarkBodyColor("black")).toBe(true);
  });

  it("preserves chromatic accent colors and light colors", () => {
    expect(isDefaultDarkBodyColor("#2563eb")).toBe(false);
    expect(isDefaultDarkBodyColor("#0000ee")).toBe(false);
    expect(isDefaultDarkBodyColor("#e5484d")).toBe(false);
    expect(isDefaultDarkBodyColor("#16a34a")).toBe(false);
    expect(isDefaultDarkBodyColor("#ffffff")).toBe(false);
    expect(isDefaultDarkBodyColor("#cccccc")).toBe(false);
  });
});

describe("sanitizePastedHtmlForDarkMode", () => {
  it("strips explicit #000-#333 text colors and white page backgrounds from rich paste", () => {
    const pasted =
      '<html><head><meta charset="utf-8"><style>body{color:#222}</style></head>' +
      '<body><!--StartFragment-->' +
      '<p style="color: #222222; background-color: #ffffff; font-weight: 600;">Hello Meru</p>' +
      '<span style="color: rgb(34, 34, 34); background-color: rgb(255, 255, 255);">Clause 2</span>' +
      '<font color="#000000">Legacy font</font>' +
      "<!--EndFragment--></body></html>";

    const out = sanitizePastedHtmlForDarkMode(pasted);
    expect(out).not.toContain("#222222");
    expect(out).not.toContain("rgb(34, 34, 34)");
    expect(out).not.toContain("#ffffff");
    expect(out).not.toContain("rgb(255, 255, 255)");
    expect(out).not.toContain('color="#000000"');
    expect(out).not.toContain("<style>");
    expect(out).toContain("font-weight: 600");
    expect(out).toContain("Hello Meru");
    expect(out).toContain("Clause 2");
    expect(out).toContain("Legacy font");
  });

  it("keeps dark text color when sitting on an intentional highlight", () => {
    const pasted =
      '<span style="background-color: #fff59d; color: #222222;">Highlighted</span>' +
      '<mark><span style="color: #000;">Marked</span></mark>';

    const out = sanitizePastedHtmlForDarkMode(pasted);
    expect(out).toContain("background-color: #fff59d");
    expect(out).toContain("color: #222222");
    expect(out).toContain("color: #000");
  });

  it("preserves deliberate colored links and accents", () => {
    const pasted =
      '<a href="https://rauta.ai" style="color: #2563eb; text-decoration: underline;">Rauta</a>';
    const out = sanitizePastedHtmlForDarkMode(pasted);
    expect(out).toContain("color: #2563eb");
    expect(out).toContain('href="https://rauta.ai"');
  });
});
