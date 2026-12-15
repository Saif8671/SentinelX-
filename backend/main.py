import os
from typing import Optional

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from explain import explain_snippet

app = FastAPI(title="SentinelX Explain API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["*"],
)


class ExplainRequest(BaseModel):
    snippet: str = Field(..., max_length=500)
    category: str = Field(..., max_length=64)
    rule: str = Field(default="", max_length=256)


class ExplainResponse(BaseModel):
    explanation: str
    severity_hint: str
    advice: str


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/explain", response_model=ExplainResponse)
async def explain(
    req: ExplainRequest,
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
):
    expected_key = os.getenv("SENTINELX_API_KEY", "").strip()
    if expected_key and x_api_key != expected_key:
        raise HTTPException(status_code=401, detail="Invalid or missing API key")

    # Privacy: never log req.snippet
    result = await explain_snippet(req.snippet, req.category, req.rule)
    return ExplainResponse(**result)
