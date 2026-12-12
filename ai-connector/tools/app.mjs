// Calls Rails the same way the app does, so Claude can only do what the app can do.
const APP_URL = process.env.AI_APP_URL || "http://127.0.0.1:3000";
// From the app's AI page, the tools act with the chatting user's login (AI_APP_TOKEN, set per
// conversation by claude.mjs). From the speaker there's no login, so they show the connector's
// secret instead, which Rails also accepts (see Authentication#connector_request?).
const APP_TOKEN = process.env.AI_APP_TOKEN;
const SECRET = process.env.AI_CONNECTOR_SECRET;

export async function app(method, path, body) {
  const response = await fetch(`${APP_URL}${path}`, {
    method,
    headers: {
      ...(APP_TOKEN ? { Authorization: `Bearer ${APP_TOKEN}` } : {}),
      ...(SECRET ? { "X-Connector-Secret": SECRET } : {}),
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
