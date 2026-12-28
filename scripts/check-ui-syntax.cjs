const fs = require('node:fs');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const html = fs.readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)];
const inlineScripts = scripts.filter(([, attrs]) => !/\\bsrc\\s*=/.test(attrs));
if (inlineScripts.length === 0) throw new Error('No inline application scripts found in index.html');
for (let i = 0; i < inlineScripts.length; i++) {
  const [, attrs, source] = inlineScripts[i];
  const isModule = /\\btype\\s*=\\s*[\"']module[\"']/i.test(attrs);
  if (isModule) {
    execFileSync(process.execPath, ['--input-type=module', '--check'], { input: source, encoding: 'utf8' });
  } else {
    new vm.Script(source, { filename: `index.html:inline-script-${i + 1}` });
  }
}
new vm.Script(fs.readFileSync('tenant-config.js', 'utf8'), { filename: 'tenant-config.js' });
const auth = fs.readFileSync('account-auth.js', 'utf8');
execFileSync(process.execPath, ['--input-type=module', '--check'], { input: auth, encoding: 'utf8' });
const sync = fs.readFileSync('shared-pos-sync.js', 'utf8');
execFileSync(process.execPath, ['--input-type=module', '--check'], { input: sync, encoding: 'utf8' });
new vm.Script(fs.readFileSync('themes/theme-manager.js', 'utf8'), { filename: 'themes/theme-manager.js' });
JSON.parse(fs.readFileSync('tenant.config.example.json', 'utf8'));
JSON.parse(fs.readFileSync('tenant-config.schema.json', 'utf8'));
process.stdout.write(`Validated ${inlineScripts.length} inline scripts, account modules, theme manager and tenant JSON files.\\n`);
