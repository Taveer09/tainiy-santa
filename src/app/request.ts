export class RequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, method = "GET", body?: unknown, key?: string): Promise<T> {
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (key) headers.set("Idempotency-Key", key);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch("/api/" + path, {
      method, headers, cache: "no-store", signal: controller.signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 204) return undefined as T;
    const result = await response.json();
    if (!response.ok) throw new RequestError(response.status, result.error ?? "Попробуйте ещё раз.");
    return result;
  } catch (cause) {
    if (controller.signal.aborted) {
      throw new RequestError(504, "Сайт долго отвечает. Попробуй ещё раз.");
    }
    throw cause;
  } finally {
    window.clearTimeout(timeout);
  }
}
