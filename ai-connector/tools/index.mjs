// Every tool Claude gets, served to Claude Code by mcp.mjs. A new subject is a new file here.
import { ALARM_TOOLS } from "./alarms.mjs";
import { EMAIL_TOOLS } from "./email.mjs";
import { HOME_TOOLS } from "./home.mjs";
import { MESSAGE_TOOLS } from "./messages.mjs";
import { NOTIFICATION_TOOLS } from "./notifications.mjs";
import { WEATHER_TOOLS } from "./weather.mjs";

export const TOOLS = [...HOME_TOOLS, ...WEATHER_TOOLS, ...EMAIL_TOOLS, ...MESSAGE_TOOLS, ...NOTIFICATION_TOOLS, ...ALARM_TOOLS];
