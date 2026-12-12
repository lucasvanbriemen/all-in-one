// The user's WhatsApp and Slack chats (ChannelsController and MessagesController in Rails).
// Reading only: nothing is sent, and reading a chat doesn't mark it as read.
import { app } from "./app.mjs";

const PLATFORMS = ["whatsapp", "slack"];

export const MESSAGE_TOOLS = [
  {
    name: "list_chats",
    description:
      "The user's chats on WhatsApp or Slack, most recent first: id, name, unread count and the last message. " +
      "Use read_chat with an id to read one.",
    inputSchema: {
      type: "object",
      properties: {
        platform: { type: "string", enum: PLATFORMS },
        only_unread: { type: "boolean", description: "Only chats with unread messages" },
      },
      required: ["platform"],
      additionalProperties: false,
    },
    run: async ({ platform, only_unread = false }) => {
      const chats = await app("GET", `/channels?type=${platform}`);
      return chats
        .filter(chat => !only_unread || chat.unread_count > 0)
        .slice(0, 30)
        .map(chat => ({
          id: chat.id,
          name: chat.display_name,
          unread: chat.unread_count,
          last_message: chat.last_message_preview,
          last_from: chat.last_message_author,
          at: chat.last_message?.created_at,
        }));
    },
  },
  {
    name: "read_chat",
    description: "The last 50 messages in one chat, oldest first, by its id from list_chats.",
    inputSchema: {
      type: "object",
      properties: { chat: { type: "string" } },
      required: ["chat"],
      additionalProperties: false,
    },
    run: async ({ chat }) => {
      // peek: Claude reading a chat shouldn't clear its unread count in the app.
      const messages = await app("GET", `/channels/${encodeURIComponent(chat)}/messages?peek=1`);
      return messages.map(message => ({
        from: message.from_me ? "the user" : message.contact?.display_name || "unknown",
        at: message.created_at,
        text: message.body || (message.file_uploads?.length ? "[a file]" : ""),
      }));
    },
  },
];
