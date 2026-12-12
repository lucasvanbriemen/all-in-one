// A small MCP server over stdio (newline-delimited JSON-RPC) that hands Claude Code the app's tools.
// Claude Code starts it itself; see claude.mjs. Try it by hand:
//   echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node mcp.mjs
import readline from "node:readline";

import { TOOLS } from "./tools/index.mjs";

function reply(id, result, error) {
  const message = { jsonrpc: "2.0", id, ...(error ? { error: { code: -32000, message: error } } : { result }) };
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

async function handle(request) {
  const { id, method, params } = request;
  if (id == null) return; // a notification: nothing to answer

  switch (method) {
    case "initialize":
      return reply(id, {
        protocolVersion: params?.protocolVersion ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "aio", version: "1.0.0" },
      });
    case "ping":
      return reply(id, {});
    case "tools/list":
      return reply(id, { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case "tools/call": {
      const tool = TOOLS.find(t => t.name === params?.name);
      if (!tool) return reply(id, { content: [{ type: "text", text: `Unknown tool ${params?.name}` }], isError: true });
      try {
        const result = await tool.run(params.arguments ?? {});
        return reply(id, { content: [{ type: "text", text: JSON.stringify(result) }] });
      } catch (error) {
        // A failed tool is an answer Claude can read and explain, not a protocol error.
        return reply(id, { content: [{ type: "text", text: error.message }], isError: true });
      }
    }
    default:
      return reply(id, undefined, `Method not found: ${method}`);
  }
}

readline.createInterface({ input: process.stdin }).on("line", line => {
  if (!line.trim()) return;
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    return;
  }
  handle(request);
});
