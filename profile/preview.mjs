import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

function buildPreviewHtml(readmeMd) {
  const lightHtml = readmeMd
    .replace(/<picture>[\s\S]*?<img([^>]*?)src="([^"]+)"([^>]*?)\/?>[\s\S]*?<\/picture>/g, '<img$1src="$2"$3 />');
  const darkHtml = readmeMd.replace(
    /<picture>[\s\S]*?prefers-color-scheme:\s*dark[^>]*?srcset="([^"]+)"[\s\S]*?<img([^>]*?)src="[^"]+"([^>]*?)\/?>[\s\S]*?<\/picture>/g,
    '<img$2src="$1"$3 />'
  );

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>GitHub Profile Cards Preview — Light & Dark</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, sans-serif; background: #0d1117; color: #e6edf3; }
  .bar { position: sticky; top: 0; z-index: 20; display: flex; justify-content: space-between; align-items: center; padding: 12px 20px; background: #161b22; border-bottom: 1px solid #30363d; }
  .bar h1 { margin: 0; font-size: 15px; font-weight: 700; }
  .tabs { display: flex; gap: 8px; }
  .tabs button { padding: 7px 14px; border-radius: 8px; border: 1px solid #30363d; background: #21262d; color: #e6edf3; cursor: pointer; font-weight: 600; font-size: 13px; }
  .tabs button.active { background: #e1141a; border-color: #e1141a; color: #fff; }
  .stage { display: flex; justify-content: center; gap: 28px; padding: 28px 20px 60px; flex-wrap: wrap; }
  .pane { width: 100%; max-width: 896px; border-radius: 14px; padding: 24px; border: 1px solid #30363d; }
  .pane.light { background: #ffffff; color: #1f2328; border-color: #d0d7de; }
  .pane.dark { background: #0d1117; color: #e6edf3; border-color: #30363d; }
  .pane h2 { margin: 0 0 14px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.65; }
  .pane p { margin: 0 0 10px; line-height: 0; }
  .pane a { text-decoration: none; }
  .pane img { border-radius: 10px; vertical-align: top; }
  .hidden { display: none; }
</style>
</head>
<body>
  <div class="bar">
    <h1>GitHub Profile README Preview (896px GitHub Width)</h1>
    <div class="tabs">
      <button id="btn-both" class="active" onclick="setMode('both')">Side / Stack Both</button>
      <button id="btn-dark" onclick="setMode('dark')">Dark Mode</button>
      <button id="btn-light" onclick="setMode('light')">Light Mode</button>
    </div>
  </div>
  <div class="stage">
    <section id="pane-dark" class="pane dark">
      <h2>GitHub Dark Mode</h2>
      ${darkHtml}
    </section>
    <section id="pane-light" class="pane light">
      <h2>GitHub Light Mode</h2>
      ${lightHtml}
    </section>
  </div>
  <script>
    function setMode(m) {
      document.getElementById('pane-dark').classList.toggle('hidden', m === 'light');
      document.getElementById('pane-light').classList.toggle('hidden', m === 'dark');
      ['both','dark','light'].forEach(k => document.getElementById('btn-' + k).classList.toggle('active', k === m));
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    if (reqUrl.pathname === '/' || reqUrl.pathname === '/index.html') {
      const readme = await fs.readFile(path.join(rootDir, 'README.md'), 'utf8');
      res.writeHead(200, { 'Content-Type': MIME['.html'] });
      res.end(buildPreviewHtml(readme));
      return;
    }
    const cleanRel = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
    const absPath = path.resolve(rootDir, cleanRel);
    if (!absPath.startsWith(rootDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    const data = await fs.readFile(absPath);
    const ext = path.extname(absPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}`);
});
