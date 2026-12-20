import hmac
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi.exceptions import RequestValidationError
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from starlette.responses import JSONResponse

from explain import explain_snippet

load_dotenv(Path(__file__).resolve().parent / ".env", override=True)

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
    rule: str = Field(default="", max_length=200)


class ExplainResponse(BaseModel):
    explanation: str
    severity_hint: str
    advice: str
    highlight: str = ""


async def require_api_key(
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
):
    expected_key = os.getenv("SENTINELX_API_KEY", "").strip()
    if not expected_key or x_api_key is None or not hmac.compare_digest(
        x_api_key.encode("utf-8"), expected_key.encode("utf-8")
    ):
        raise HTTPException(status_code=401, detail="Invalid or missing API key")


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
