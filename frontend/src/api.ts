const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const token = sessionStorage.getItem("token");

  const res = await fetch(API_BASE_URL + "/api/v1" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && token) {
    sessionStorage.clear();
    location.reload();
  }

  if (!res.ok) {
    throw new Error(
      (await res.json().catch(() => null))?.detail ??
        "Request failed. Check that the server is running.",
    );
  }

  return res.json();
}
