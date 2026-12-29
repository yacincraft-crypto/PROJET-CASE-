const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('index.html', 'utf8');
const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (inlineScripts.length < 1) {
  throw new Error('Expected at least one inline application script in index.html');
}
inlineScripts.forEach((script, index) => {
  new vm.Script(script[1], { filename: `index.html:inline-script-${index + 1}` });
});
new vm.Script(fs.readFileSync('tenant-config.js', 'utf8'), { filename: 'tenant-config.js' });
const auth = fs.readFileSync('account-auth.js', 'utf8');
const { execFileSync } = require('node:child_process');
execFileSync(process.execPath, ['--input-type=module', '--check'], { input: auth, encoding: 'utf8' });
const sync = fs.readFileSync('shared-pos-sync.js', 'utf8');
execFileSync(process.execPath, ['--input-type=module', '--check'], { input: sync, encoding: 'utf8' });
new vm.Script(fs.readFileSync('themes/theme-manager.js', 'utf8'), { filename: 'themes/theme-manager.js' });
JSON.parse(fs.readFileSync('tenant.config.example.json', 'utf8'));
JSON.parse(fs.readFileSync('tenant-config.schema.json', 'utf8'));
process.stdout.write('UI, account modules, theme manager and tenant JSON files passed syntax checks.\n');
