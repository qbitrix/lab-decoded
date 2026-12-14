import type { ExperimentDef } from './types';
import { validateExperiment } from './experiments';

const KEY = 'labdecoded.library.v1';

export function loadLibrary(): ExperimentDef[] {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => !validateExperiment(x)) : [];
  } catch {
    return [];
  }
}
export function saveLibrary(list: ExperimentDef[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

// share links: #x-<hex of deflate-raw(JSON)> (hash may only hold letters, digits and hyphens)
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}
export async function encodeShare(e: ExperimentDef) {
  const raw = new TextEncoder().encode(JSON.stringify(e));
  const z = typeof CompressionStream !== 'undefined' ? await pipe(raw, new CompressionStream('deflate-raw')) : raw;
  return `x-${typeof CompressionStream !== 'undefined' ? 'z' : 'r'}-${Array.from(z, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}
export async function decodeShare(hash: string): Promise<ExperimentDef | null> {
  const m = hash.replace(/^#/, '').match(/^x-([zr])-([0-9a-f]+)$/);
  if (!m) return null;
  const bytes = new Uint8Array(m[2].match(/../g)!.map((h) => parseInt(h, 16)));
  const raw = m[1] === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
  const obj = JSON.parse(new TextDecoder().decode(raw));
  return validateExperiment(obj) ? null : obj;
}
