/** Le peu de Node dont les essais ont besoin pour lire un fichier du site. */
declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string): Uint8Array<ArrayBuffer>;
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readdirSync(path: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
}
declare module 'node:zlib' {
  export function gunzipSync(bytes: Uint8Array): Uint8Array<ArrayBuffer>;
}
declare module 'node:v8' {
  export function setFlagsFromString(flags: string): void;
}
