#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

export const DEFAULT_MCP_URL = "https://wholehomesizer.com/api/mcp";
const DEFAULT_TIMEOUT_MS = 30000;

export function makeRpcError(id, code, message) {
  return {
    jsonrpc: "2.0",
    id: id !== undefined ? id : null,
    error: {
      code,
      message
    }
  };
}

/**
 * Forward a single JSON-RPC 2.0 payload over Streamable HTTP POST.
 * Returns null for HTTP 202 Accepted notifications with no body.
 */
export async function forwardRpcRequest(
  payload,
  endpointUrl = process.env.WHOLEHOMESIZER_MCP_URL || DEFAULT_MCP_URL,
  fetchImpl = globalThis.fetch
) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return makeRpcError(null, -32600, "Invalid JSON-RPC 2.0 request payload.");
  }

  if (typeof fetchImpl !== "function") {
    return makeRpcError(payload.id, -32603, "Global fetch implementation is unavailable.");
  }

  let response;
  try {
    response = await fetchImpl(endpointUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream"
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS)
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return makeRpcError(payload.id, -32603, `Upstream MCP request failed: ${reason}`);
  }

  if (response.status === 202) {
    return null;
  }

  let rawText = "";
  try {
    rawText = await response.text();
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return makeRpcError(payload.id, -32603, `Failed to read upstream MCP response: ${reason}`);
  }

  if (!rawText.trim()) {
    if (!response.ok) {
      return makeRpcError(payload.id, -32603, `Upstream MCP HTTP ${response.status} with empty body.`);
    }
    return null;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return makeRpcError(
      payload.id,
      -32603,
      `Upstream MCP HTTP ${response.status} returned invalid JSON: ${reason}`
    );
  }

  if (!response.ok && (!parsed || typeof parsed !== "object" || !parsed.error)) {
    return makeRpcError(payload.id, -32603, `Upstream MCP returned HTTP ${response.status}.`);
  }

  return parsed;
}

export function startStdioBridge({
  input = process.stdin,
  output = process.stdout,
  errorOutput = process.stderr,
  endpointUrl = process.env.WHOLEHOMESIZER_MCP_URL || DEFAULT_MCP_URL,
  fetchImpl = globalThis.fetch
} = {}) {
  const rl = readline.createInterface({
    input,
    crlfDelay: Infinity,
    terminal: false
  });

  let queue = Promise.resolve();

  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return;
    }

    queue = queue
      .then(async () => {
        let payload;
        try {
          payload = JSON.parse(trimmed);
        } catch (err) {
          const reason = err instanceof Error ? err.message : String(err);
          const parseErr = makeRpcError(null, -32700, `Parse error: ${reason}`);
          output.write(JSON.stringify(parseErr) + "\n");
          return;
        }

        const reply = await forwardRpcRequest(payload, endpointUrl, fetchImpl);
        if (reply !== null && reply !== undefined) {
          output.write(JSON.stringify(reply) + "\n");
        }
      })
      .catch((err) => {
        const reason = err instanceof Error ? err.message : String(err);
        errorOutput.write(`WholeHomeSizer MCP bridge error: ${reason}\n`);
      });
  });

  return rl;
}

function isExecutedDirectly() {
  if (typeof process.argv[1] !== "string" || process.argv[1].length === 0) {
    return false;
  }
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch (err) {
    process.stderr.write(`Entrypoint check failed: ${err instanceof Error ? err.message : String(err)}\n`);
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (isExecutedDirectly()) {
  startStdioBridge();
}
