"""Email + password accounts: password hashing and login tokens. Standard library only (scrypt, secrets)."""
import base64, hashlib, hmac, re, secrets

SESSION_DAYS = 30
MIN_PASSWORD = 8
MAX_PASSWORD = 200
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

# scrypt cost: ~16 MB and a few tens of ms per hash, slow enough to make guessing stolen hashes expensive.
_N, _R, _P = 2 ** 14, 8, 1

def _b64(b: bytes) -> str: return base64.urlsafe_b64encode(b).decode().rstrip("=")
def _unb64(s: str) -> bytes: return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

def hash_password(password: str) -> str:
    """'scrypt$n$r$p$salt$hash': a fresh random salt per password, so equal passwords never share a hash."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    return f"scrypt${_N}${_R}${_P}${_b64(salt)}${_b64(digest)}"

def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt, digest = stored.split("$")
        if scheme != "scrypt":
            return False
        got = hashlib.scrypt(password.encode(), salt=_unb64(salt), n=int(n), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(got, _unb64(digest))
    except (ValueError, TypeError):
        return False

# Spent on unknown emails too, so a login attempt takes the same time whether or not the account exists.
DUMMY_HASH = hash_password(secrets.token_urlsafe(16))

def new_token() -> str:
    return secrets.token_urlsafe(32)

def token_hash(token: str) -> str:
    """Only this hash is stored: a leaked database cannot be used to log in as anyone."""
    return hashlib.sha256(token.encode()).hexdigest()

def normalize_email(email: str) -> str:
    return (email or "").strip().lower()

def email_problem(email: str) -> str | None:
    if not email or len(email) > 254 or not EMAIL_RE.match(email):
        return "Enter a valid email address, like name@example.com."
    return None

def password_problem(password: str) -> str | None:
    if len(password or "") < MIN_PASSWORD:
        return f"Use a password of at least {MIN_PASSWORD} characters."
    if len(password) > MAX_PASSWORD:
        return f"Use a password of at most {MAX_PASSWORD} characters."
    return None
