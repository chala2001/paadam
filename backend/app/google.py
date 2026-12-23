from google.auth.exceptions import GoogleAuthError
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

from app.errors import ApiError


def verify_google_token(credential: str, client_id: str) -> dict:
    try:
        return id_token.verify_oauth2_token(credential, google_requests.Request(), client_id)
    except (ValueError, GoogleAuthError):
        raise ApiError(401, "BAD_TOKEN", "Google login failed. Please try again.")
