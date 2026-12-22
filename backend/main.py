import hmac
import os
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Dict, Optional

from dotenv import load_dotenv
from fastapi.exceptions import RequestValidationError
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from starlette.responses import JSONResponse

from explain import explain_snippet
from semantic import build_router

load_dotenv(Path(__file__).resolve().parent / ".env", override=True)

app = FastAPI(title="SentinelX Explain API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^chrome-extension://[a-z]{32}$|^https?://(?:localhost|127\.0\.0\.1)(?::\d+)?$",
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["Content-Type", "X-API-Key"],
)

_MAX_BODY_BYTES = 16384
_RATE_LIMIT_WINDOW_S = 60.0
_RATE_LIMIT_MAX_REQ = 30
_RATE_BUCKETS: Dict[str, deque] = defaultdict(deque)


@app.middleware("http")
async def limit_body_size(request: Request, call_next):
    cl = request.headers.get("content-length")
    if cl and cl.isdigit() and int(cl) > _MAX_BODY_BYTES:
        return JSONResponse(status_code=413, content={"detail": "Request body too large"})
    return await call_next(request)


class ExplainRequest(BaseModel):
    snippet: str = Field(..., min_length=1, max_length=500)
    category: str = Field(..., min_length=1, max_length=64)
    rule: str = Field(default="", max_length=200)

    @field_validator("snippet", "category")
    @classmethod
    def must_not_be_blank(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Field must not be empty or whitespace-only")
        return stripped


class ExplainResponse(BaseModel):
    explanation: str
    severity_hint: str
    advice: str
    highlight: str = ""


async def require_api_key(
    request: Request,
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
):
    expected_key = os.getenv("SENTINELX_API_KEY", "").strip()
    if not expected_key or x_api_key is None or not hmac.compare_digest(
        x_api_key.encode("utf-8"), expected_key.encode("utf-8")
    ):
        raise HTTPException(status_code=401, detail="Invalid or missing API key")

    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    bucket = _RATE_BUCKETS[client_ip]
    while bucket and now - bucket[0] > _RATE_LIMIT_WINDOW_S:
        bucket.popleft()
    if len(bucket) >= _RATE_LIMIT_MAX_REQ:
        raise HTTPException(status_code=429, detail="Rate limit exceeded")
    bucket.append(now)

app.include_router(build_router(require_api_key))

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "detail": [
                {"loc": error["loc"], "msg": error["msg"]}
                for error in exc.errors()
            ]
        },
    )


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/explain", response_model=ExplainResponse)
async def explain(req: ExplainRequest, _: None = Depends(require_api_key)):
    result = await explain_snippet(req.snippet, req.category, req.rule)
    return ExplainResponse(**result)
