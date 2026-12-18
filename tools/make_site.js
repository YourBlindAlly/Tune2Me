// Builds the public help and privacy pages from src/help/helpText.ts and PRIVACY.md.
// Usage: node tools/make_site.js <output folder>
// Rerun and republish whenever either file changes.
const fs = require('fs');
const path = require('path');

const out = process.argv[2];
if (!out) throw new Error('Give the output folder.');
fs.mkdirSync(out, { recursive: true });
const root = path.join(__dirname, '..');
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) =>
  escape(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(https?:\/\/[^\s<]+[^\s<.,])/g, '<a href="$1">$1</a>');

const source = fs.readFileSync(path.join(root, 'src/help/helpText.ts'), 'utf8');
const start = source.indexOf('export const HELP_SECTIONS');
if (start < 0) throw new Error('helpText.ts changed shape.');
const literal = source.slice(source.indexOf('[', source.indexOf('=', start)));
const sections = new Function(`return ${literal.replace(/;\s*$/, '')}`)();

const style = `
  body { font-family: -apple-system, system-ui, "Segoe UI", sans-serif; max-width: 42rem; margin: 2rem auto; padding: 0 1rem; line-height: 1.55; color: #1a1a1a; background: #fff; }
  @media (prefers-color-scheme: dark) { body { color: #eee; background: #111; } a { color: #8ab4ff; } }
  h1, h2 { line-height: 1.25; }
  nav a { margin-right: 1rem; }
`;
const page = (title, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>${style}</style>
</head>
<body>
<header>
<nav><a href="index.html">Tune2Me help</a> <a href="privacy.html">Privacy policy</a></nav>
</header>
<main>
${body}
</main>
</body>
</html>
`;

let help = '<h1>Tune2Me help</h1>\n<p>An accessible instrument tuner for iPhone and iPad, built to work with VoiceOver.</p>\n';
for (const section of sections) {
  help += `<h2>${escape(section.heading)}</h2>\n`;
  for (const p of section.paragraphs) help += `<p>${inline(p)}</p>\n`;
}
help += '<h2>Contact</h2>\n<p>Questions or problems: <a href="mailto:rusty@YourBlindAlly.com">rusty@YourBlindAlly.com</a></p>\n';
fs.writeFileSync(path.join(out, 'index.html'), page('Tune2Me help', help));

let privacy = '';
for (const block of fs.readFileSync(path.join(root, 'PRIVACY.md'), 'utf8').split(/\r?\n\r?\n/)) {
  const text = block.trim();
  if (!text) continue;
  privacy += text.startsWith('# ') ? `<h1>${escape(text.slice(2))}</h1>\n` : `<p>${inline(text)}</p>\n`;
}
privacy += '<p>You can also write to <a href="mailto:rusty@YourBlindAlly.com">rusty@YourBlindAlly.com</a>.</p>\n';
fs.writeFileSync(path.join(out, 'privacy.html'), page('Tune2Me privacy policy', privacy));
console.log(`wrote ${sections.length} help sections to ${out}`);
