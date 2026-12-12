// Every tool Claude gets, served to Claude Code by mcp.mjs. A new subject is a new file here.
// Later, the voice assistant can point its Claude Code at the same mcp.mjs.
import { EMAIL_TOOLS } from "./email.mjs";
import { HOME_TOOLS } from "./home.mjs";
import { MESSAGE_TOOLS } from "./messages.mjs";
import { WEATHER_TOOLS } from "./weather.mjs";

export const TOOLS = [...HOME_TOOLS, ...WEATHER_TOOLS, ...EMAIL_TOOLS, ...MESSAGE_TOOLS];
