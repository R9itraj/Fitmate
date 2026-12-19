const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

let refreshing: Promise<boolean> | undefined;

/** Swaps the refresh token for a new pair. Only one refresh runs at a time, even if several requests fail together. */
async function refresh(): Promise<boolean> {
  const rt = sessionStorage.getItem("refresh");
  if (!rt) return false;
  refreshing ??= fetch(API_BASE_URL + "/api/v1/auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: rt }),
  })
    .then(async (r) => {
      if (!r.ok) return false;
      const t = await r.json();
      sessionStorage.setItem("token", t.token);
      sessionStorage.setItem("refresh", t.refreshToken);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = undefined;
    });
  return refreshing;
}

export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  retry = true,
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
    if (retry && (await refresh())) return api<T>(path, method, body, false);
    sessionStorage.clear();
    location.reload();
  }

  if (res.status === 429) {
    throw new Error("Too many requests. Wait a minute and try again.");
  }

  if (!res.ok) {
    throw new Error(
      (await res.json().catch(() => null))?.detail ??
        "Request failed. Check that the server is running.",
    );
  }

  return res.json();
}

/** Revokes the refresh token on the server, then clears this browser. */
export async function signOut() {
  const rt = sessionStorage.getItem("refresh");
  try {
    if (rt) {
      await fetch(API_BASE_URL + "/api/v1/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: rt }),
      });
    }
  } finally {
    sessionStorage.clear();
    location.reload();
  }
}
