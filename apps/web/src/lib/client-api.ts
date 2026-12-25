import { apiUrl } from './api-url';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Its message is safe to show to the user. */
export class ApiError extends Error {}

export async function callApi<T = void>(method: Method, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.');
  }
  if (response.status === 401) {
    window.location.assign('/');
    throw new ApiError('Your session has ended. Sign in again.');
  }
  const text = await response.text();
  if (!response.ok) throw new ApiError(errorMessage(text));
  return (text ? JSON.parse(text) : undefined) as T;
}

function errorMessage(text: string): string {
  try {
    const message: unknown = JSON.parse(text)?.error?.message;
    if (typeof message === 'string') return message;
  } catch {
    // The hosting platform can answer with plain text.
  }
  return 'Something went wrong. Try again in a moment.';
}
