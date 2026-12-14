# WholeHomeSizer MCP Server

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![MCP Endpoint](https://img.shields.io/badge/MCP-Streamable%20HTTP-blue.svg)](https://wholehomesizer.com/api/mcp)

Read-only Model Context Protocol (MCP) server and zero-dependency Node.js stdio-to-HTTP bridge for [WholeHomeSizer.com](https://wholehomesizer.com/). Exposes deterministic residential HVAC Manual J / MCS heat-loss estimates, NEC 220.82 optional residential electrical panel load calculations, and AHRI / IRS QMID heat pump directory lookups.

## Exposed Tools

All three tools are read-only and idempotent:

1. `search_ahri_equipment`: Queries the WholeHomeSizer AHRI heat pump directory by manufacturer `brand`, `qmid_only` (4-character IRS QMID tax-credit code), `min_cop_5f` (heating COP at 5F), and `limit` (1 to 20 rows).
2. `calculate_heat_loss_btu`: Computes a deterministic Manual J / MCS design heat-loss screening estimate from `area_sqft`, `design_temp_f` (ASHRAE 99% winter outdoor design temperature), `insulation_tier` (`poor`, `average`, or `tight`), and optional `indoor_temp_f` (default `70`).
3. `calculate_nec220_panel_load`: Computes a deterministic NFPA 70 NEC 220.82 optional residential electrical service load from `area_sqft`, `small_appliance_circuits`, `laundry_circuits`, `fixed_appliances_va`, `hvac_heating_va`, `hvac_cooling_va`, and `ev_charger_va`, returning `total_va`, `total_amps_240v`, and `recommended_service_amps`.

## Remote Streamable HTTP Endpoint

MCP clients that support remote Streamable HTTP can connect directly with zero local setup:

```json
{
  "mcpServers": {
    "wholehomesizer": {
      "url": "https://wholehomesizer.com/api/mcp"
    }
  }
}
```

## Local Stdio Bridge (Node.js 18+)

For desktop MCP clients that require a local stdio command, `index.js` forwards newline-delimited JSON-RPC 2.0 messages over HTTPS to `WHOLEHOMESIZER_MCP_URL` (default `https://wholehomesizer.com/api/mcp`) using built-in Node.js APIs and zero third-party packages.

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "wholehomesizer": {
      "command": "npx",
      "args": [
        "-y",
        "wholehomesizer-mcp"
      ],
      "env": {
        "WHOLEHOMESIZER_MCP_URL": "https://wholehomesizer.com/api/mcp"
      }
    }
  }
}
```

### Cursor IDE (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "wholehomesizer": {
      "url": "https://wholehomesizer.com/api/mcp"
    }
  }
}
```

### Antigravity IDE (`mcp_config.json`)

```json
{
  "mcpServers": {
    "wholehomesizer": {
      "command": "npx",
      "args": [
        "-y",
        "wholehomesizer-mcp"
      ],
      "env": {
        "WHOLEHOMESIZER_MCP_URL": "https://wholehomesizer.com/api/mcp"
      }
    }
  }
}
```

### Windsurf IDE (`~/.codeium/windsurf/mcp_config.json`)

```json
{
  "mcpServers": {
    "wholehomesizer": {
      "serverUrl": "https://wholehomesizer.com/api/mcp"
    }
  }
}
```

## Verification

Run the built-in Node.js test suite (`node:test` and `node:assert/strict`):

```bash
node test_mcp_server.mjs
```

## Related WholeHomeSizer Web Tools

- Heat Pump and Manual J Sizing Calculator: [https://wholehomesizer.com/sizing/](https://wholehomesizer.com/sizing/)
- NEC 220.82 Electrical Panel Load Calculator: [https://wholehomesizer.com/electrical/](https://wholehomesizer.com/electrical/)
- AHRI and IRS QMID Certificate Lookup: [https://wholehomesizer.com/hardware/ahri-certificate-lookup/](https://wholehomesizer.com/hardware/ahri-certificate-lookup/)
- License: [MIT](LICENSE)
