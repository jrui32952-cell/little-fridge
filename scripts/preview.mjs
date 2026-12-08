// Local UI preview/test server only. Production uses netlify/functions + MongoDB.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { createHandlers } from '../server/handlers.js';
const publicRoot = fileURLToPath(new URL('../public/', import.meta.url));
const records = new Map();
let fail = false;
const model = {
  find: (filter = {}) => ({ sort: () => ({ lean: async () => [...records.values()].filter(item => Object.entries(filter).every(([key, value]) => item[key] === value)).sort((a,b) => b.createdAt.localeCompare(a.createdAt)) }) }),
  create: async fields => { const now = new Date().toISOString(); const item = { ...fields, _id: randomBytes(12).toString('hex'), createdAt: now, updatedAt: now }; records.set(item._id, item); return item; },
  findByIdAndUpdate: async (id, update) => { const old = records.get(id); if (!old) return null; const item = { ...old, ...update.$set, updatedAt: new Date().toISOString() }; records.set(id,item); return item; },
  findByIdAndDelete: async id => { const item = records.get(id); records.delete(id); return item; }
};
const handlers = createHandlers({ connect: async () => { if (fail) throw new Error('Preview failure'); }, model });
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml' };
const server = http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    // Test controls exist only in this standalone localhost preview script.
    if (url.pathname === '/__preview/control' && req.method === 'POST') {
      let raw=''; for await (const part of req) raw+=part;
      const data = JSON.parse(raw);
      if (data.reset) records.clear();
      if (typeof data.fail === 'boolean') fail=data.fail;
      if (data.record) records.set(data.record._id,data.record);
      res.writeHead(200,{'Content-Type':'application/json'});res.end('{}');return;
    }
    if (url.pathname.startsWith('/api/')) {
      let body=''; for await (const part of req) body+=part;
      const request = new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,...(body?{body}: {})});
      const response = await (url.pathname === '/api/fridge-items' ? handlers.list(request) : handlers.item(request));
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return;
    }
    const target=path.resolve(publicRoot, '.'+decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!target.startsWith(publicRoot)) { res.writeHead(403);res.end();return; }
    let bytes=await readFile(target);
    if (path.extname(target)==='.html') bytes=Buffer.from(bytes.toString().replace('<body>','<body data-preview="true"><aside style="padding:8px 16px;text-align:center;background:#e5edf5;font:12px Arial">Temporary preview · records held in memory · no MongoDB connection</aside>'));
    res.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream'});res.end(bytes);
  } catch {res.writeHead(404);res.end('Not found');}
});
server.listen(Number(process.env.PREVIEW_PORT || 4173),'127.0.0.1',()=>console.log('Local UI preview: http://localhost:'+server.address().port+' — temporary memory storage, not MongoDB.'));
