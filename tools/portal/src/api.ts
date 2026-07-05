/** Typed fetch wrappers for every endpoint in shared/api.ts. */
import type {
  ArtGenerateRequest,
  ArtGenerateResult,
  ContentSnapshot,
  GeometryPatch,
  NewRoomRequest,
  PuzzleGraph,
  ValidateResult,
  WriteResult,
} from '../shared/api';

/** Shape of tools/art_manifest.json (served raw by GET /api/art/manifest). */
export interface ArtManifestEntry {
  id: string;
  kind: string;
  out?: string | null;
  crops?: string[];
}

export interface ArtManifest {
  style_prefix?: string;
  entries?: ArtManifestEntry[];
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? (JSON.parse(text) as unknown) : null;
  } catch {
    data = null;
  }
  if (data === null) {
    const detail = text.slice(0, 300) || res.statusText;
    throw new Error(`הבקשה אל ${url} נכשלה (HTTP ${res.status}): ${detail}`);
  }
  return data as T;
}

function jsonBody(method: 'POST' | 'PUT', body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export function getContent(): Promise<ContentSnapshot> {
  return requestJson<ContentSnapshot>('/api/content');
}

export function getGraph(): Promise<PuzzleGraph> {
  return requestJson<PuzzleGraph>('/api/graph');
}

export function postRoom(req: NewRoomRequest): Promise<WriteResult> {
  return requestJson<WriteResult>('/api/rooms', jsonBody('POST', req));
}

export function putGeometry(roomId: string, patch: GeometryPatch): Promise<WriteResult> {
  return requestJson<WriteResult>(
    `/api/rooms/${encodeURIComponent(roomId)}/geometry`,
    jsonBody('PUT', patch),
  );
}

export function postValidate(): Promise<ValidateResult> {
  return requestJson<ValidateResult>('/api/validate', jsonBody('POST', {}));
}

export function postArtGenerate(req: ArtGenerateRequest): Promise<ArtGenerateResult> {
  return requestJson<ArtGenerateResult>('/api/art/generate', jsonBody('POST', req));
}

export function getArtManifest(): Promise<ArtManifest> {
  return requestJson<ArtManifest>('/api/art/manifest');
}
