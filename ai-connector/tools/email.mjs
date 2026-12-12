// The user's email (EmailsController in Rails). Reading only: nothing is sent or marked as read.
import { app } from "./app.mjs";

// The same mailboxes as MailboxConfig::GROUPS in Rails.
const MAILBOXES = ["home", "work", "github", "pathe"];
// An email body longer than this is cut, so one newsletter can't fill the conversation.
const MAX_BODY_CHARS = 8000;

// Emails arrive as HTML; Claude reads them better as plain text.
function htmlToText(html) {
  return String(html ?? "")
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*/g, "\n\n")
    .trim();
}

export const EMAIL_TOOLS = [
  {
    name: "list_emails",
    description:
      `The newest emails in one mailbox (${MAILBOXES.join(", ")}), 20 per page, newest first: ` +
      "id, subject, sender and date. Use read_email with an id for the full text.",
    inputSchema: {
      type: "object",
      properties: {
        mailbox: { type: "string", enum: MAILBOXES },
        page: { type: "number", minimum: 1 },
      },
      required: ["mailbox"],
      additionalProperties: false,
    },
    run: async ({ mailbox, page = 1 }) => {
      const data = await app("GET", `/email/${mailbox}?page=${page}`);
      return {
        page: Number(data.current_page),
        pages: data.total_pages,
        emails: (data.emails ?? []).map(email => ({
          id: email.id,
          subject: email.subject,
          from: email.sender_name || email.from,
          date: email.created_at,
        })),
      };
    },
  },
  {
    name: "read_email",
    description: "One email's full text, by its id from list_emails.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "number" } },
      required: ["id"],
      additionalProperties: false,
    },
    run: async ({ id }) => {
      const email = await app("GET", `/emails/${id}`);
      const body = htmlToText(email.html_body);
      return {
        subject: email.subject,
        from: email.sender_name ? `${email.sender_name} <${email.sender_email}>` : email.sender_email,
        to: email.to,
        received: `${email.time_ago} ago`,
        body: body.length > MAX_BODY_CHARS ? `${body.slice(0, MAX_BODY_CHARS)}\n[cut off]` : body,
      };
    },
  },
];
