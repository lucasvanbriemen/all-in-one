// Today's weather at home (WeatherController in Rails, from OpenWeatherMap).
import { app } from "./app.mjs";

export const WEATHER_TOOLS = [
  {
    name: "get_weather",
    description:
      "Today's weather at home: temperature now, feels like, today's low and high, humidity and the condition. " +
      "Only today; there's no forecast for other days.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: () => app("GET", "/weather"),
  },
];
