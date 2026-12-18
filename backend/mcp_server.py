"""
FastMCP Server for UAE Plate Valuator
Exposes tools for AI agents to evaluate plates and fetch historical market comps from SQLite.
Uses the shared valuation pipeline so agents get identical normalized, inflation-indexed,
and ML-tuned results as the REST API.
"""

import json
try:
    from mcp.server.mcpserver import MCPServer
except ImportError:
    from mcp.server.fastmcp import FastMCP as MCPServer

from database import db
from inflation import adjust_comp_for_appreciation
from main import run_valuation_pipeline

mcp = MCPServer("PlateValuator")


@mcp.tool()
def fetch_market_comps(
    emirate: str = "dubai",
    limit: int = 20,
    verified_only: bool = False,
) -> str:
    """Fetch license plate auction comps from the local SQLite database with current-year inflation adjustments."""
    comps = db.get_comps(emirate=emirate, verified_only=verified_only, limit=min(max(limit, 1), 100))
    enriched = []
    for c in comps:
        adj = adjust_comp_for_appreciation(c["price_aed"], c["date"], c["digit_count"])
        enriched.append({
            **c,
            "adjusted_price_aed": adj["adjusted_price_aed"],
            "appreciation_pct": adj["appreciation_pct"],
            "sale_year": adj["sale_year"],
        })
    return json.dumps(enriched, indent=2)


@mcp.tool()
def evaluate_plate(emirate: str, code: str, number: str) -> str:
    """
    Calculate fair market value, liquidation value, dealer ask, factor breakdown,
    and identify plate patterns for any UAE vehicle license plate across all 7 emirates.
    """
    try:
        result = run_valuation_pipeline(emirate=emirate, code=code, number=number, check_live=False)
        return json.dumps(result, indent=2)
    except ValueError as e:
        return json.dumps({"error": str(e)})


if __name__ == "__main__":
    mcp.run()
