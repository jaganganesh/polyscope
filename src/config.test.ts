import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('polyscope configs', () => {
  it('sets GitHub Pages base path in vite.config.ts', () => {
    const viteConfig = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
    expect(viteConfig).toContain("base: '/polyscope/'");
  });

  it('targets src unit tests in vitest.config.ts', () => {
    const vitestConfig = fs.readFileSync(path.resolve('vitest.config.ts'), 'utf8');
    expect(vitestConfig).toContain("'src/**/*.test.ts'");
  });
});
