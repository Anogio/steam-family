import { apiUrl } from './api-url';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Its message is safe to show to the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    /** Whether the same request could succeed later. */
    readonly isTemporary = false,
  ) {
    super(message);
  }
}

export async function callApi<T = void>(
  method: Method,
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const text = await (await requestApi(method, path, body, signal)).text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** For answers that arrive bit by bit. */
export async function requestApi(
  method: Method,
  path: string,
  body?: unknown,
  signal?: AbortSignal | null,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method,
      credentials: 'include',
      signal,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      'Could not reach the server. Check your connection and try again.',
      undefined,
      true,
    );
  }
  if (response.status === 401) {
    window.location.assign('/');
    throw new ApiError('Your session has ended. Sign in again.');
  }
  if (!response.ok) throw parseError(await response.text(), response.status >= 500);
  return response;
}

function parseError(text: string, isTemporary: boolean): ApiError {
  try {
    const error = JSON.parse(text)?.error;
    if (typeof error?.message === 'string')
      return new ApiError(error.message, error.code, isTemporary);
  } catch {
    // The hosting platform can answer with plain text.
  }
  return new ApiError('Something went wrong. Try again in a moment.', undefined, isTemporary);
}

export function errorMessage(cause: unknown): string {
  if (cause instanceof ApiError) return cause.message;
  console.error(cause);
  return 'Something went wrong. Try again.';
}
