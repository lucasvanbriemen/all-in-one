// Wake-up alarms (AlarmsController in Rails). Before an alarm the bedroom lights slowly come
// on, and at the time itself the speaker says good morning with a short briefing.
import { app } from "./app.mjs";

const done = alarms => ({ alarms: alarms.map(({ id, wake_at, daily }) => ({ id, wake_at, daily })) });

export const ALARM_TOOLS = [
  {
    name: "set_alarm",
    description:
      "Set a wake-up alarm. Give the local time (Europe/Amsterdam) as an ISO date-time like 2026-12-13T07:30; " +
      "work out the date from the context note (\"tomorrow at 7\" = the next 07:00).",
    inputSchema: {
      type: "object",
      properties: { wake_at: { type: "string", description: "Local date and time, e.g. 2026-12-13T07:30" } },
      required: ["wake_at"],
      additionalProperties: false,
    },
    run: async ({ wake_at }) => done(await app("POST", "/alarms", { wake_at })),
  },
  {
    name: "list_alarms",
    description: "The upcoming wake-up alarms, including the daily ones from the settings.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => done(await app("GET", "/alarms")),
  },
  {
    name: "cancel_alarm",
    description: "Cancel one upcoming alarm by its id from list_alarms. Cancelling a daily alarm only skips that one day.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "number" } },
      required: ["id"],
      additionalProperties: false,
    },
    run: async ({ id }) => done(await app("DELETE", `/alarms/${id}`)),
  },
  {
    name: "snooze_alarm",
    description: "Snooze: wake the user again in a few minutes (default 9).",
    inputSchema: {
      type: "object",
      properties: { minutes: { type: "number", minimum: 1, maximum: 60 } },
      additionalProperties: false,
    },
    run: async ({ minutes = 9 }) => done(await app("POST", "/alarms/snooze", { minutes })),
  },
];
