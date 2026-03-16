/**
 * bare-server.js — Bare Server（バックエンド中継役）
 *
 * デプロイ先: Render / Railway / Fly.io など
 *
 * 起動:
 *   node bare-server.js
 *
 * 環境変数:
 *   PORT      — リッスンポート（デフォルト: 8080）
 *   ALLOWED   — 許可オリジン（カンマ区切り、デフォルト: * ）
 */

import { createBareServer } from '@tomphttp/bare-server-node';
import { createServer }     from 'node:http';

const PORT    = parseInt(process.env.PORT ?? '8080');
const ALLOWED = process.env.ALLOWED?.split(',').map(s => s.trim()) ?? [];

// ── Bare Server インスタンス ──────────────────────────────────────────
const bare = createBareServer('/bare/', {
  logErrors: false,
  localAddress: undefined,
  maintainer: {
    email: 'admin@example.com',
    website: 'https://example.com',
  },
});

// ── HTTP サーバー ─────────────────────────────────────────────────────
const server = createServer((req, res) => {
  // CORS ヘッダーを付与
  const origin = req.headers['origin'] ?? '*';
  const allowed = ALLOWED.length === 0 || ALLOWED.includes(origin);

  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-bare-*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Expose-Headers', 'x-bare-*');
  res.setHeader('Vary', 'Origin');

  // OPTIONS プリフライト
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Bare Server に委譲
  if (bare.shouldRoute(req)) {
    bare.routeRequest(req, res);
    return;
  }

  // ヘルスチェック
  if (req.url === '/' || req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', server: 'NetVeil Bare', port: PORT }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

// WebSocket アップグレード（Bare Server が処理）
server.on('upgrade', (req, socket, head) => {
  if (bare.shouldRoute(req)) {
    bare.routeUpgrade(req, socket, head);
  } else {
    socket.destroy();
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Bare Server] listening on http://0.0.0.0:${PORT}/bare/`);
});

// グレースフルシャットダウン
process.on('SIGTERM', () => {
  console.log('[Bare Server] SIGTERM received, shutting down...');
  server.close(() => process.exit(0));
});
