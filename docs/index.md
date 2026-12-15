# WholeHomeSizer MCP Server Documentation

Read-only Model Context Protocol (MCP) server and zero-dependency Node.js stdio-to-HTTP bridge for [WholeHomeSizer](https://wholehomesizer.com). It exposes deterministic residential HVAC Manual J / MCS heat-loss estimates, NFPA 70 NEC 220.82 optional residential electrical panel load calculations, and AHRI / IRS QMID heat pump directory lookups.

## Exposed Tools

All three exposed tools are read-only and idempotent:

- **search_ahri_equipment**: Queries the WholeHomeSizer AHRI heat pump directory by manufacturer brand, qmid_only (4-character IRS QMID tax-credit code), min_cop_5f (heating COP at 5F), and limit (1 to 20 rows).
- **calculate_heat_loss_btu**: Computes a deterministic Manual J / MCS design heat-loss screening estimate from area_sqft, design_temp_f (ASHRAE 99% winter outdoor design temperature), insulation_tier (poor, average, or tight), and optional indoor_temp_f (default 70).
- **calculate_nec220_panel_load**: Computes a deterministic NFPA 70 NEC 220.82 optional residential electrical service load from area_sqft, small_appliance_circuits, laundry_circuits, fixed_appliances_va, hvac_heating_va, hvac_cooling_va, and ev_charger_va, returning total_va, total_amps_240v, and recommended_service_amps.

## Remote Streamable HTTP Endpoint

MCP clients that support remote Streamable HTTP can connect directly to `https://wholehomesizer.com/api/mcp`:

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

For desktop MCP clients that require a local stdio command, `index.js` forwards newline-delimited JSON-RPC 2.0 messages over HTTPS to `WHOLEHOMESIZER_MCP_URL` (default `https://wholehomesizer.com/api/mcp`) using built-in Node.js APIs with zero third-party dependencies.

```json
{
  "mcpServers": {
    "wholehomesizer": {
      "command": "npx",
      "args": ["-y", "wholehomesizer-mcp"],
      "env": {
        "WHOLEHOMESIZER_MCP_URL": "https://wholehomesizer.com/api/mcp"
      }
    }
  }
}
```

## Maintainer Engineering & Diagnostics Resources

- [WholeHomeSizer - Residential HVAC Manual J & Load Calculator](https://wholehomesizer.com): Engineering-grade Manual J heating and cooling load calculations, tonnage sizing, duct CFM balancing, and NEC 220.82 electrical panel load sizing.
- [WebAudits Pro - Core Web Vitals & SEO/GEO Diagnostics](https://webaudits.pro): Real-user Core Web Vitals diagnostics (LCP, INP, CLS), DOM hydration analysis, technical SEO auditing, and AI search readiness checks.
- [Aesthetic Arches - Interior Arch Framing & Finish Carpentry](https://aestheticarches.com): Practical architectural framing references on interior arch radius geometry, flex board drywall installation, and setting-type compound finishing.
