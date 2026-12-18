import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC_DIR = join(process.cwd(), "src");

function collectCssFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectCssFiles(full));
    } else if (entry.name.endsWith(".css")) {
      results.push(full);
    }
  }
  return results;
}

describe("design system CSS invariants", () => {
  it("imports Astryx core stylesheets in src/styles.css", () => {
    const styles = readFileSync(join(SRC_DIR, "styles.css"), "utf8");
    expect(styles).toMatch(/@import\s+["']@astryxdesign\/core\/reset\.css["'];/);
    expect(styles).toMatch(/@import\s+["']@astryxdesign\/core\/astryx\.css["'];/);
  });

  it("forbids :root overrides, @apply directives, and raw hex colors in src/**/*.css", () => {
    const cssFiles = collectCssFiles(SRC_DIR);
    expect(cssFiles.length).toBeGreaterThan(0);

    for (const file of cssFiles) {
      const content = readFileSync(file, "utf8");
      const rel = relative(process.cwd(), file);
      expect(content, `${rel} must not contain :root overrides`).not.toMatch(/:root\b/);
      expect(content, `${rel} must not use @apply`).not.toMatch(/@apply\b/);
      expect(content, `${rel} must not contain raw hex colors`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});
