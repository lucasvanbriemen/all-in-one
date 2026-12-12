// Calls Rails the same way the app does, so Claude can only do what the app can do.
const APP_URL = process.env.AI_APP_URL || "http://127.0.0.1:3000";
const APP_TOKEN = process.env.AI_APP_TOKEN;

export async function app(method, path, body) {
  const response = await fetch(`${APP_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${APP_TOKEN}`,
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual", // a missing/wrong token redirects to the login page
    signal: AbortSignal.timeout(8000),
  }).catch(error => {
    throw new Error(`Couldn't reach the app (${error.cause?.code ?? error.message})`);
  });
  if (!response.ok) throw new Error(`The app answered ${response.status} for ${method} ${path}`);

  const text = await response.text();
  return text ? JSON.parse(text) : {};
}
