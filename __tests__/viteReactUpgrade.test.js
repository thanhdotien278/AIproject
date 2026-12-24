const fs = require('node:fs');
const path = require('node:path');

describe('Vite v8 & @vitejs/plugin-react v6 upgrade', () => {
  const rootDir = path.resolve(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

  test('declares Vite v8, @vitejs/plugin-react v6, and Babel 7 override for Jest compatibility', () => {
    expect(pkg.devDependencies.vite).toMatch(/^\^?8\./);
    expect(pkg.devDependencies['@vitejs/plugin-react']).toMatch(/^\^?6\./);
    expect(pkg.overrides['@babel/plugin-transform-runtime']).toMatch(/^\^?7\./);
  });

  test('dashboard build produces index.html referencing an existing JS bundle', () => {
    const dashboardDir = path.join(rootDir, 'frontend/public/dashboard');
    const html = fs.readFileSync(path.join(dashboardDir, 'index.html'), 'utf8');
    const match = html.match(/src="\/dashboard\/(assets\/[^"]+\.js)"/);

    expect(match).not.toBeNull();
    expect(fs.existsSync(path.join(dashboardDir, match[1]))).toBe(true);
  });
});
