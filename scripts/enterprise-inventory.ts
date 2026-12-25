import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const EXCLUDED_DIRS = new Set(['.git', 'node_modules', 'dist', 'coverage', '.next']);
const SOURCE_ROOTS = ['server.ts', 'src', 'scripts', 'services', '.github/workflows'];
const LOCKFILES = ['bun.lock', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'];

function walk(target: string): string[] {
  if (!fs.existsSync(target)) return [];
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  if (!stat.isDirectory()) return [];

  return fs.readdirSync(target, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory() && EXCLUDED_DIRS.has(entry.name)) return [];
    return walk(path.join(target, entry.name));
  });
}

function countMatches(source: string, expression: RegExp): number {
  return Array.from(source.matchAll(expression)).length;
}

const files = SOURCE_ROOTS.flatMap((entry) => walk(path.join(ROOT, entry)))
  .filter((file, index, all) => all.indexOf(file) === index)
  .sort();
const contents = new Map(files.map((file) => [file, fs.readFileSync(file, 'utf8')]));
const allSource = Array.from(contents.entries())
  .filter(([file]) => /\.(?:[cm]?[jt]sx?)$/.test(file))
  .map(([, content]) => content)
  .join('\n');

const server = contents.get(path.join(ROOT, 'server.ts')) || '';
const packageJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
  packageManager?: string;
  scripts?: Record<string, string>;
};
const workflows = files
  .filter((file) => file.endsWith('.yml') || file.endsWith('.yaml'))
  .map((file) => ({ file: path.relative(ROOT, file), cron: fs.readFileSync(file, 'utf8').match(/^\s*-\s*cron:\s*["']?([^"'\n]+)["']?/gm) || [] }));
const routePattern = /\bapp\.(get|post|put|patch|delete|options|all)\s*\(\s*(['"`])([^'"`]+)\2/g;
const routes = Array.from(server.matchAll(routePattern), (match) => ({
  method: match[1].toUpperCase(),
  path: match[3],
}));
const directLegacyMethods = /\bdb\.(get[A-Z]\w*|add[A-Z]\w*|update[A-Z]\w*|delete[A-Z]\w*|remove[A-Z]\w*|save|reset|clear)\s*\(/g;
const providerCalls = /\b(sendResendEmail|sendTwilioSms|sendGmailMessage|sendWhatsAppMessage)\s*\(/g;
const legacyImports = /from\s+['"][^'"]*(?:\/db\/db|db\.ts)['"]/g;
const workerEntrypointScripts = Object.entries(packageJson.scripts || {})
  .filter(([, command]) => /worker|scheduler|queue/i.test(command));

const result = {
  generatedAt: new Date().toISOString(),
  sourceRoots: SOURCE_ROOTS,
  filesScanned: files.length,
  packageManager: packageJson.packageManager || null,
  lockfilesPresent: LOCKFILES.filter((name) => fs.existsSync(path.join(ROOT, name))),
  server: {
    characters: server.length,
    routeRegistrations: routes.length,
    directLegacyDatabaseCalls: countMatches(server, directLegacyMethods),
    legacyStoreImports: countMatches(server, legacyImports),
    directProviderCalls: countMatches(server, providerCalls),
    dataJsonReferences: countMatches(server, /data\/db\.json/g),
    routeInventory: routes,
  },
  repository: {
    legacyStoreImports: countMatches(allSource, legacyImports),
    directProviderCalls: countMatches(allSource, providerCalls),
    dataJsonReferences: countMatches(allSource, /data\/db\.json/g),
    appCompositionModules: files.filter((file) => /[/\\]src[/\\]app[/\\]/.test(file)).map((file) => path.relative(ROOT, file)),
    workerEntrypointScripts,
    scheduledWorkflows: workflows,
  },
};

const json = process.argv.includes('--json');
if (json) {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} else {
  process.stdout.write([
    'HAL enterprise architecture inventory',
    `Files scanned: ${result.filesScanned}`,
    `Package manager: ${result.packageManager || 'not declared'}`,
    `Lockfiles: ${result.lockfilesPresent.join(', ') || 'none'}`,
    `Express route registrations in server.ts: ${result.server.routeRegistrations}`,
    `Direct legacy db.* calls in server.ts: ${result.server.directLegacyDatabaseCalls}`,
    `Legacy store imports in server.ts: ${result.server.legacyStoreImports}`,
    `Direct provider call sites in server.ts: ${result.server.directProviderCalls}`,
    `data/db.json references in server.ts: ${result.server.dataJsonReferences}`,
    `App composition modules: ${result.repository.appCompositionModules.length}`,
    `Worker-like package scripts: ${result.repository.workerEntrypointScripts.length}`,
    `Scheduled GitHub workflows: ${result.repository.scheduledWorkflows.length}`,
    '',
    'Route inventory:',
    ...routes.map((route) => `  ${route.method.padEnd(7)} ${route.path}`),
    '',
    'Scheduled workflows:',
    ...workflows.map((workflow) => `  ${workflow.file}: ${workflow.cron.join(', ') || 'no cron found'}`),
  ].join('\n') + '\n');
}
