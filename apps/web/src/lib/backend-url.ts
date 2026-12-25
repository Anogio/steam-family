/** The API's address for this server, which can be private. */
export function backendUrl(): string {
  return process.env.BACKEND_URL ?? 'http://localhost:3001';
}
