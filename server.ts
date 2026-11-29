import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const MAX_PROXY_BYTES = 35 * 1024 * 1024; // 35 MB cap para listas M3U / XMLTV grandes

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local / metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a >= 224) return true; // Multicast & Reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local
    if (lower.startsWith('fe80')) return true; // Link-local
    return false;
  }

  return true;
}

async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL inválida.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Apenas protocolos HTTP e HTTPS são permitidos.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Credenciais embutidas na URL não são permitidas.');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Host local ou reservado não permitido.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Endereço IP privado ou reservado não permitido.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records.length) {
    throw new Error('Não foi possível resolver o endereço do servidor.');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Endereço de destino resolve para rede privada não permitida.');
    }
  }

  return parsed;
}

async function fetchWithSafeRedirects(
  initialUrl: string,
  extraHeaders: Record<string, string> = {},
  connectTimeoutMs = 15000,
  externalSignal?: AbortSignal
): Promise<{ response: globalThis.Response; finalUrl: string; clearConnectTimer: () => void }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 5; hop++) {
    const validUrl = await validatePublicHttpUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('Tempo esgotado na conexão com o servidor remoto.')), connectTimeoutMs);

    const onExternalAbort = () => controller.abort(externalSignal?.reason);
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        throw new Error('Conexão encerrada pelo cliente.');
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const resp = await fetch(validUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'IPTVSmartersPlayer',
          Accept: 'application/json, text/plain, */*',
          ...extraHeaders
        }
      });

      if (resp.status >= 300 && resp.status < 400) {
        clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
        const loc = resp.headers.get('location');
        try { await resp.body?.cancel(); } catch {}
        if (!loc) {
          return {
            response: resp,
            finalUrl: validUrl.toString(),
            clearConnectTimer: () => {}
          };
        }
        currentUrl = new URL(loc, validUrl).toString();
        continue;
      }

      return {
        response: resp,
        finalUrl: validUrl.toString(),
        clearConnectTimer: () => {
          clearTimeout(timer);
          if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
        }
      };
    } catch (err) {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
      throw err;
    }
  }

  throw new Error('Limite de redirecionamentos excedido.');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, proxy: true });
  });

  // Proxy seguro para APIs Xtream Codes, playlists M3U e guias XMLTV (apenas no preview web)
  app.get('/api/proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Parâmetro url obrigatório.' });
      return;
    }

    try {
      const { response, clearConnectTimer } = await fetchWithSafeRedirects(rawUrl);
      if (!response.ok) {
        clearConnectTimer();
        res.status(response.status).json({
          error: `Servidor remoto respondeu HTTP ${response.status}`,
          status: response.status
        });
        return;
      }

      const rawContentType = (response.headers.get('content-type') || 'text/plain; charset=utf-8').toLowerCase();
      const safeContentType =
        rawContentType.includes('application/json') ||
        rawContentType.includes('xml') ||
        rawContentType.includes('mpegurl') ||
        rawContentType.startsWith('text/plain') ||
        rawContentType.includes('octet-stream')
          ? response.headers.get('content-type') || 'text/plain; charset=utf-8'
          : 'text/plain; charset=utf-8';
      const contentEncoding = response.headers.get('content-encoding');
      res.setHeader('Content-Type', safeContentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      if (contentEncoding) {
        res.setHeader('Content-Encoding', contentEncoding);
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      clearConnectTimer();
      if (buffer.byteLength > MAX_PROXY_BYTES) {
        res.status(413).json({ error: 'Arquivo excede o limite máximo suportado pelo preview.' });
        return;
      }

      res.status(200).send(buffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha ao conectar ao servidor remoto.';
      res.status(502).json({ error: message });
    }
  });

  // Proxy de mídia para streams HTTP em previews HTTPS (HLS .m3u8, MPEG-TS, MP4)
  app.get('/api/stream', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).send('Parâmetro url obrigatório.');
      return;
    }

    const clientAbort = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        clientAbort.abort();
      }
    });

    try {
      const forwardHeaders: Record<string, string> = {};
      if (typeof req.headers.range === 'string') {
        forwardHeaders.Range = req.headers.range;
      }

      const { response, finalUrl, clearConnectTimer } = await fetchWithSafeRedirects(rawUrl, forwardHeaders, 14000, clientAbort.signal);
      clearConnectTimer();

      if (!response.ok && response.status !== 206) {
        res.status(response.status).send(`Stream indisponível (${response.status})`);
        return;
      }

      const contentType = response.headers.get('content-type') || '';
      const isPlaylist =
        finalUrl.toLowerCase().includes('.m3u8') ||
        contentType.toLowerCase().includes('mpegurl') ||
        contentType.toLowerCase().includes('x-mpegurl');

      if (isPlaylist) {
        const text = await response.text();
        const rewritten = text
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return line;
            if (trimmed.startsWith('#')) {
              return trimmed.replace(/URI="([^"]+)"/gi, (_m, uri: string) => {
                try {
                  const abs = new URL(uri, finalUrl).toString();
                  return `URI="/api/stream?url=${encodeURIComponent(abs)}"`;
                } catch {
                  return _m;
                }
              });
            }
            try {
              const abs = new URL(trimmed, finalUrl).toString();
              return `/api/stream?url=${encodeURIComponent(abs)}`;
            } catch {
              return line;
            }
          })
          .join('\n');

        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.status(200).send(rewritten);
        return;
      }

      res.status(response.status);
      for (const headerName of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const val = response.headers.get(headerName);
        if (val) res.setHeader(headerName, val);
      }

      if (!response.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(response.body as unknown as import('node:stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      req.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.pipe(res);
    } catch (err) {
      if (clientAbort.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Erro ao transmitir stream.';
      if (!res.headersSent) {
        res.status(502).send(message);
      } else {
        res.end();
      }
    }
  });

  // Stub seguro para $WEBAPIS e favicon no preview web (evita fallback HTML / 404 no console)
  app.get('/$WEBAPIS/*', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.status(200).send('/* Tizen WebAPIs unavailable in browser preview */');
  });
  app.get('/favicon.ico', (_req: Request, res: Response) => {
    res.status(204).end();
  });

  // Evita cache obsoleto de app.js / style.css / index.html durante testes no navegador móvel
  app.use((req: Request, res: Response, next) => {
    if (req.path === '/' || req.path.endsWith('.html') || req.path.endsWith('.js') || req.path.endsWith('.css')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
    next();
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LuminUs TV server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
