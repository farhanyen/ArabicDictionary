#!/usr/bin/env node
/**
 * Watches src/ and manifest.json, rebuilds dist/content.js via bun, and
 * notifies ArabicDictionary's MV3 service worker on http://127.0.0.1:3850.
 */
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const PORT = 3850;
let buildVersion = Date.now();
let building = false;
let pending = false;

function rebuild() {
    if (building) {
        pending = true;
        return;
    }
    building = true;
    const child = spawn('bun', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
    child.on('close', (code) => {
        building = false;
        if (code === 0) {
            buildVersion = Date.now();
            console.log(`[legacy-dev] Rebuilt (${buildVersion}) — extension will auto-reload`);
        }
        if (pending) {
            pending = false;
            rebuild();
        }
    });
}

let debounce = null;
for (const target of ['src', 'manifest.json']) {
    fs.watch(resolve(ROOT, target), { recursive: target === 'src' }, () => {
        clearTimeout(debounce);
        debounce = setTimeout(rebuild, 150);
    });
}

http.createServer((_req, res) => {
    res.writeHead(200, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
    });
    res.end(JSON.stringify({ version: buildVersion }));
}).listen(PORT, '127.0.0.1', () => {
    console.log(`[legacy-dev] Watching src/ & manifest.json — reload server on http://127.0.0.1:${PORT}`);
});
