import { spawn } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Connect, Plugin, ViteDevServer } from 'vite';
import type { ArtGenerateRequest, ArtGenerateResult, GeometryPatch, NewRoomRequest } from '../shared/api';
import { buildSnapshot } from './content';
import { deriveGraph } from './graph';
import { createRoom, patchGeometry, runTsc } from './write';

const ART_TIMEOUT_MS = 10 * 60 * 1000;
const GEOMETRY_RE = /^\/api\/rooms\/([^/]+)\/geometry$/;

/**
 * The portal's server half: a Vite plugin exposing the shared/api.ts endpoints
 * as JSON middlewares. Registered directly in configureServer (not as a returned
 * post-hook) so it runs before Vite's own middlewares.
 */
export function portalPlugin(): Plugin {
  return {
    name: 'lemetz-portal',
    configureServer(server) {
      server.middlewares.use(
        (req: Connect.IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
          if (!req.url || !req.url.startsWith('/api/')) return next();
          route(server, req, res).catch((e) => sendJson(res, 500, { ok: false, errors: [String(e)] }));
        },
      );
    },
  };
}

/** Dispatch one API request; every branch resolves by writing a JSON response. */
async function route(server: ViteDevServer, req: Connect.IncomingMessage, res: ServerResponse): Promise<void> {
  const path = new URL(req.url ?? '', 'http://localhost').pathname;
  const method = req.method ?? 'GET';

  if (method === 'GET' && path === '/api/content') return sendJson(res, 200, await buildSnapshot(server));
  if (method === 'GET' && path === '/api/graph') {
    const snap = await buildSnapshot(server);
    return sendJson(res, 200, deriveGraph(snap.content));
  }
  if (method === 'POST' && path === '/api/rooms')
    return sendJson(res, 200, await createRoom(server, (await readBody(req)) as NewRoomRequest));

  const geo = GEOMETRY_RE.exec(path);
  if (method === 'PUT' && geo)
    return sendJson(res, 200, await patchGeometry(server, geo[1], (await readBody(req)) as GeometryPatch));

  if (method === 'POST' && path === '/api/validate') return sendJson(res, 200, runTsc(server.config.root));
  if (method === 'POST' && path === '/api/art/generate') return artGenerate(server, req, res);
  if (method === 'GET' && path === '/api/art/manifest') return artManifest(server, res);

  sendJson(res, 404, { ok: false, errors: [`Not found: ${method} ${path}`] });
}

// ----------------------------------------------------------------------- art

async function artGenerate(server: ViteDevServer, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = (await readBody(req)) as ArtGenerateRequest;
  if (!body.only) return sendJson(res, 200, { ok: false, output: 'Missing "only" (manifest entry id).' });
  const args = ['tools/generate_art.py', '--only', body.only];
  if (body.backend) args.push('--backend', body.backend);
  sendJson(res, 200, await runPython(server.config.root, args));
}

/** Spawn the art pipeline, capture combined stdout+stderr, hard-kill at 10 min. */
function runPython(root: string, args: string[]): Promise<ArtGenerateResult> {
  return new Promise((resolve) => {
    const child = spawn('python3', args, { cwd: root });
    let output = '';
    const capture = (d: Buffer): void => {
      output += d.toString();
    };
    child.stdout.on('data', capture);
    child.stderr.on('data', capture);
    const timer = setTimeout(() => child.kill('SIGKILL'), ART_TIMEOUT_MS);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, output });
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ ok: false, output: output + String(e) });
    });
  });
}

async function artManifest(server: ViteDevServer, res: ServerResponse): Promise<void> {
  const raw = await readFile(join(server.config.root, 'tools', 'art_manifest.json'), 'utf8');
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(raw);
}

// -------------------------------------------------------------------- helpers

/** Collect the request body and JSON-parse it; empty body -> {}. */
function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}
