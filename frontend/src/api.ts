export async function request<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin", ...options });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      message =
        typeof data.detail === "string"
          ? data.detail
          : typeof data.message === "string"
            ? data.message
            : message;
    } catch {
      /* Preserve HTTP status for a non-JSON response. */
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}
export function post<T>(url: string, csrf: string, body: unknown): Promise<T> {
  return request<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify(body),
  });
}
export function upload<T>(
  url: string,
  csrf: string,
  file: File,
  target?: string,
): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  if (target) form.append("target", target);
  return request<T>(url, {
    method: "POST",
    headers: { "X-CSRF-Token": csrf },
    body: form,
  });
}
