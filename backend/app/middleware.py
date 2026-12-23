from fastapi import FastAPI, Request
from fastapi.responses import Response

from app.errors import error_response

MAX_BODY_BYTES = 100 * 1024
CHANGING_METHODS = {"POST", "PATCH", "PUT", "DELETE"}


def add_request_guards(app: FastAPI) -> None:
    @app.middleware("http")
    async def guard(request: Request, call_next) -> Response:
        if request.url.path.startswith("/api"):
            length = request.headers.get("content-length")
            if length and length.isdigit() and int(length) > MAX_BODY_BYTES:
                return error_response(413, "TOO_LARGE", "The request is too large.")
            if request.method in CHANGING_METHODS and request.headers.get("x-requested-with") != "paadam":
                return error_response(403, "BAD_REQUEST_HEADER", "Missing request header.")
        return await call_next(request)
