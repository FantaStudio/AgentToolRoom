import type { IConfiguration } from 'dependency-cruiser';

const config = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-unresolved',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: 'main-does-not-import-front-end-processes',
      severity: 'error',
      from: { path: '^src/main/' },
      to: { path: '^src/(preload|renderer|inventory)/' },
    },
    {
      name: 'inventory-does-not-import-other-processes',
      severity: 'error',
      from: { path: '^src/inventory/' },
      to: { path: '^src/(main|preload|renderer)/' },
    },
    {
      name: 'preload-only-imports-contracts',
      severity: 'error',
      from: { path: '^src/preload/' },
      to: { path: '^src/(main|renderer|inventory|local-files)/' },
    },
    {
      name: 'renderer-only-imports-contracts',
      severity: 'error',
      from: { path: '^src/renderer/' },
      to: {
        path: '^src/(main|preload|inventory|local-files)/|^node_modules/electron/',
      },
    },
    {
      name: 'renderer-cannot-import-node-builtins',
      severity: 'error',
      from: { path: '^src/renderer/' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'contracts-are-portable',
      severity: 'error',
      from: { path: '^src/contracts/', pathNot: String.raw`\.test\.ts$` },
      to: { pathNot: '^(src/contracts/|node_modules/zod/)' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
  },
} satisfies IConfiguration;

export default config;
