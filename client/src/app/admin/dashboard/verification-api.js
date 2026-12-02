export async function verificationRequest(path, { body, signal } = {}) {
  const response = await fetch(`/api/${path}`, {
    cache: "no-store",
    signal,
    ...(body === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;

  const message = response.status === 401 ? "Your session expired. Sign in to continue."
    : response.status === 403 ? "Admin access is required."
      : response.status < 500 && typeof data?.error === "string" ? data.error
        : "The verification service is unavailable. Try again.";
  throw Object.assign(new Error(message), { code: data?.code });
}
