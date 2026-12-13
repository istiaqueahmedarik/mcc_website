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

  const code = data?.code;
  let message = "The verification service is unavailable. Try again.";
  if (code === "VERIFICATION_SETUP_REQUIRED") message = "Apply the admin verification database migration and try again.";
  else if (code === "BACKEND_URL_MISSING") message = "Set the frontend’s server URL to the running API and restart it.";
  else if (code === "BACKEND_UNREACHABLE" || response.status === 502 || response.status === 504) message = "The API is unreachable. Start the backend and try again.";
  else if (response.status === 401) message = "Your session expired. Sign in to continue.";
  else if (response.status === 403) message = "Admin access is required.";
  else if (response.status === 404) message = "The API could not find this verification resource. Check that the backend is up to date.";
  else if (response.status < 500 && typeof data?.error === "string") message = data.error;
  throw Object.assign(new Error(message), { code });
}
