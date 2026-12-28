const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('index.html', 'utf8');
const inlineScripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/g)];
if (inlineScripts.length !== 1) {
  throw new Error('Expected exactly one inline application script in index.html');
}
new vm.Script(inlineScripts[0][1], { filename: 'index.html:inline-script' });
new vm.Script(fs.readFileSync('tenant-config.js', 'utf8'), { filename: 'tenant-config.js' });
JSON.parse(fs.readFileSync('tenant.config.example.json', 'utf8'));
JSON.parse(fs.readFileSync('tenant-config.schema.json', 'utf8'));
process.stdout.write('UI JavaScript and tenant JSON files passed syntax checks.\\n');
