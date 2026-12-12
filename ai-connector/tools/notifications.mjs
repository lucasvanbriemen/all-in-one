// Unread notifications, one stack per source (NotificationController#stacks in Rails).
import { app } from "./app.mjs";

export const NOTIFICATION_TOOLS = [
  {
    name: "get_notifications",
    description:
      "The user's unread notifications, grouped per source (a chat, a mailbox, the bank...), newest first: " +
      "how many, from whom, and a preview of the newest few. Use it for \"anything new?\" or \"what did I miss?\".",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const stacks = await app("GET", "/notifications/stacks?limit=25");
      return stacks.map(stack => ({
        source: stack.title || stack.source,
        kind: stack.kind,
        unread: stack.count,
        from: stack.senders,
        latest_at: stack.latest_at,
        newest: (stack.previews ?? []).map(preview => [preview.title, preview.body].filter(Boolean).join(": ").slice(0, 300)),
      }));
    },
  },
];
