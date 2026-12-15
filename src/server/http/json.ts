import { z } from 'zod';

import { HttpError } from './errors';

const MAX_JSON_BYTES = 1_000_000;
const MAX_JSON_DEPTH = 256;

export async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new HttpError(413, 'The request body is too large.');
  }

  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel().catch(() => undefined);
          throw new HttpError(413, 'The request body is too large.');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  }

  try {
    return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks, size)));
  } catch {
    throw new HttpError(400, 'The request body must be valid JSON.');
  }
}

export async function parseJson<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
  if (mediaType !== 'application/json' && !mediaType?.endsWith('+json')) {
    throw new HttpError(415, 'The request body must use JSON.');
  }

  const value = await readJsonBody(request, MAX_JSON_BYTES);
  const pending: Array<{ depth: number; value: unknown }> = [{ depth: 0, value }];
  while (pending.length) {
    const current = pending.pop();
    if (!current) break;
    if (current.depth > MAX_JSON_DEPTH || (typeof current.value === 'number' && !Number.isFinite(current.value))) {
      throw new HttpError(400, 'The request body contains invalid JSON values.');
    }
    if (typeof current.value === 'object' && current.value !== null) {
      for (const child of Object.values(current.value)) {
        pending.push({ depth: current.depth + 1, value: child });
      }
    }
  }

  return schema.parse(value);
}
