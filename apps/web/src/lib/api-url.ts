/** The API's public address, for browsers. Next.js writes it into the bundle at build time. */
export function apiUrl(path: string): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001') + path;
}
