import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_MCP_URL,
  forwardRpcRequest,
  startStdioBridge
} from "./index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EXPECTED_REPO_URL = "https://github.com/xcalibur73/wholehomesizer-mcp";
const EXPECTED_MCP_URL = "https://wholehomesizer.com/api/mcp";
const EXPECTED_TOOLS = [
  "search_ahri_equipment",
  "calculate_heat_loss_btu",
  "calculate_nec220_panel_load"
];

function readJson(filename) {
  const fullPath = path.join(__dirname, filename);
  return JSON.parse(fs.readFileSync(fullPath, "utf8"));
}

test("manifest and registry metadata files stay consistent", () => {
  const pkg = readJson("package.json");
  const glama = readJson("glama.json");
  const mcp = readJson("mcp.json");
  const server = readJson("server.json");
  const lhm = readJson("lhm.plugin.json");

  assert.strictEqual(pkg.name, "wholehomesizer-mcp");
  assert.strictEqual(pkg.version, "1.0.0");
  assert.strictEqual(pkg.type, "module");
  assert.strictEqual(pkg.main, "index.js");
  assert.strictEqual(pkg.bin["wholehomesizer-mcp"], "./index.js");
  assert.strictEqual(pkg.repository.url, `${EXPECTED_REPO_URL}.git`);
  assert.strictEqual(pkg.homepage, "https://wholehomesizer.com");
  assert.strictEqual(pkg.license, "MIT");
  assert.strictEqual(pkg.dependencies, undefined);
  assert.strictEqual(pkg.devDependencies, undefined);

  assert.strictEqual(glama.$schema, "https://glama.ai/mcp/schemas/server.json");
  assert.deepStrictEqual(glama.maintainers, ["xcalibur73"]);

  assert.strictEqual(mcp.mcpServers.wholehomesizer.url, EXPECTED_MCP_URL);

  assert.strictEqual(
    server.$schema,
    "https://static.modelcontextprotocol.io/schemas/2025-10-17/server.schema.json"
  );
  assert.strictEqual(server.name, "io.github.xcalibur73/wholehomesizer-mcp");
  assert.strictEqual(server.homepage, "https://wholehomesizer.com");
  assert.strictEqual(server.repository.url, EXPECTED_REPO_URL);
  assert.deepStrictEqual(server.remotes, [
    { type: "streamable-http", url: EXPECTED_MCP_URL }
  ]);
  assert.deepStrictEqual(
    server.tools.map((t) => t.name),
    EXPECTED_TOOLS
  );

  assert.strictEqual(lhm.identifier, "xcalibur73-wholehomesizer-mcp");
  assert.strictEqual(lhm.homepage, EXPECTED_REPO_URL);
  assert.strictEqual(lhm.cloudEndpoint, EXPECTED_MCP_URL);
  assert.deepStrictEqual(
    lhm.tools.map((t) => t.name),
    EXPECTED_TOOLS
  );
  for (const tool of lhm.tools) {
    assert.strictEqual(tool.annotations.readOnlyHint, true);
    assert.strictEqual(tool.annotations.destructiveHint, false);
  }
});

test("client configuration templates match public endpoints and package name", () => {
  const claude = readJson("claude_desktop_config.json");
  const cursor = readJson("cursor_mcp.json");
  const antigravity = readJson("antigravity_mcp_config.json");

  assert.strictEqual(claude.mcpServers.wholehomesizer.command, "npx");
  assert.deepStrictEqual(claude.mcpServers.wholehomesizer.args, ["-y", "wholehomesizer-mcp"]);
  assert.strictEqual(
    claude.mcpServers.wholehomesizer.env.WHOLEHOMESIZER_MCP_URL,
    EXPECTED_MCP_URL
  );

  assert.strictEqual(cursor.mcpServers.wholehomesizer.url, EXPECTED_MCP_URL);

  assert.strictEqual(antigravity.mcpServers.wholehomesizer.command, "npx");
  assert.deepStrictEqual(
    antigravity.mcpServers.wholehomesizer.args,
    ["-y", "wholehomesizer-mcp"]
  );
  assert.strictEqual(
    antigravity.mcpServers.wholehomesizer.env.WHOLEHOMESIZER_MCP_URL,
    EXPECTED_MCP_URL
  );
});

test("forwardRpcRequest forwards initialize and checks request headers and signal", async () => {
  let capturedUrl = "";
  let capturedOptions = null;

  const mockFetch = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        result: {
          protocolVersion: "2025-03-26",
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "wholehomesizer-mcp", version: "1.0.0" }
        }
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const payload = {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-03-26", capabilities: {} }
  };

  const res = await forwardRpcRequest(payload, DEFAULT_MCP_URL, mockFetch);

  assert.strictEqual(capturedUrl, EXPECTED_MCP_URL);
  assert.strictEqual(capturedOptions.method, "POST");
  assert.strictEqual(capturedOptions.headers["Content-Type"], "application/json");
  assert.strictEqual(capturedOptions.signal instanceof AbortSignal, true);
  assert.strictEqual(res.jsonrpc, "2.0");
  assert.strictEqual(res.id, 1);
  assert.strictEqual(res.result.serverInfo.name, "wholehomesizer-mcp");
});

test("forwardRpcRequest returns null for HTTP 202 notifications/initialized", async () => {
  const mockFetch = async () => new Response(null, { status: 202 });

  const res = await forwardRpcRequest(
    { jsonrpc: "2.0", method: "notifications/initialized" },
    EXPECTED_MCP_URL,
    mockFetch
  );

  assert.strictEqual(res, null);
});

test("forwardRpcRequest forwards tools/list and tools/call responses", async () => {
  const mockFetch = async (_url, options) => {
    const reqBody = JSON.parse(options.body);
    if (reqBody.method === "tools/list") {
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: reqBody.id,
          result: {
            tools: EXPECTED_TOOLS.map((name) => ({ name }))
          }
        }),
        { status: 200 }
      );
    }

    if (reqBody.method === "tools/call" && reqBody.params.name === "calculate_nec220_panel_load") {
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: reqBody.id,
          result: {
            content: [{ type: "text", text: "{\"recommended_service_amps\":200}" }],
            structuredContent: {
              total_va: 28500,
              total_amps_240v: 118.8,
              recommended_service_amps: 125
            }
          }
        }),
        { status: 200 }
      );
    }

    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id: reqBody.id,
        error: { code: -32601, message: "Method not found" }
      }),
      { status: 200 }
    );
  };

  const listRes = await forwardRpcRequest(
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    EXPECTED_MCP_URL,
    mockFetch
  );
  assert.deepStrictEqual(
    listRes.result.tools.map((t) => t.name),
    EXPECTED_TOOLS
  );

  const callRes = await forwardRpcRequest(
    {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "calculate_nec220_panel_load",
        arguments: { area_sqft: 2200 }
      }
    },
    EXPECTED_MCP_URL,
    mockFetch
  );
  assert.strictEqual(callRes.id, 3);
  assert.strictEqual(callRes.result.structuredContent.recommended_service_amps, 125);
});

test("forwardRpcRequest handles HTTP failures, invalid JSON, and network errors cleanly", async () => {
  const empty502 = await forwardRpcRequest(
    { jsonrpc: "2.0", id: 10, method: "tools/list" },
    EXPECTED_MCP_URL,
    async () => new Response("", { status: 502 })
  );
  assert.strictEqual(empty502.id, 10);
  assert.strictEqual(empty502.error.code, -32603);
  assert.strictEqual(empty502.error.message, "Upstream MCP HTTP 502 with empty body.");

  const badJson = await forwardRpcRequest(
    { jsonrpc: "2.0", id: 11, method: "tools/list" },
    EXPECTED_MCP_URL,
    async () => new Response("<html>bad gateway</html>", { status: 502 })
  );
  assert.strictEqual(badJson.id, 11);
  assert.strictEqual(badJson.error.code, -32603);
  assert.strictEqual(badJson.error.message.startsWith("Upstream MCP HTTP 502 returned invalid JSON:"), true);

  const networkFail = await forwardRpcRequest(
    { jsonrpc: "2.0", id: 12, method: "tools/list" },
    EXPECTED_MCP_URL,
    async () => {
      throw new Error("ECONNRESET");
    }
  );
  assert.strictEqual(networkFail.id, 12);
  assert.strictEqual(networkFail.error.code, -32603);
  assert.strictEqual(networkFail.error.message, "Upstream MCP request failed: ECONNRESET");
});

test("startStdioBridge handles parse errors, 202 notifications, and valid responses in sequence", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const errorOutput = new PassThrough();

  const lines = [];
  output.setEncoding("utf8");
  output.on("data", (chunk) => {
    for (const part of chunk.split("\n")) {
      if (part.trim()) {
        lines.push(JSON.parse(part));
      }
    }
  });

  const mockFetch = async (_url, options) => {
    const req = JSON.parse(options.body);
    if (req.method === "notifications/initialized") {
      return new Response(null, { status: 202 });
    }
    return new Response(
      JSON.stringify({ jsonrpc: "2.0", id: req.id, result: { ok: true } }),
      { status: 200 }
    );
  };

  const rl = startStdioBridge({
    input,
    output,
    errorOutput,
    endpointUrl: EXPECTED_MCP_URL,
    fetchImpl: mockFetch
  });

  input.write("{bad json\n");
  input.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  input.write(JSON.stringify({ jsonrpc: "2.0", id: 99, method: "tools/list" }) + "\n");
  input.end();

  await new Promise((resolve) => rl.on("close", resolve));
  await new Promise((resolve) => setImmediate(resolve));

  assert.strictEqual(lines.length, 2);
  assert.strictEqual(lines[0].id, null);
  assert.strictEqual(lines[0].error.code, -32700);
  assert.strictEqual(lines[1].id, 99);
  assert.deepStrictEqual(lines[1].result, { ok: true });
});
