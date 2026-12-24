-- Private scratch database only. An approved subject comes from the gateway.
CREATE TABLE IF NOT EXISTS uat_desktop_attempt (
    state_digest TEXT PRIMARY KEY CHECK (length(state_digest) = 64),
    browser_digest TEXT UNIQUE NOT NULL CHECK (length(browser_digest) = 64),
    instance_id TEXT NOT NULL CHECK (length(instance_id) = 43),
    code_challenge TEXT NOT NULL CHECK (length(code_challenge) = 43),
    started_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL CHECK (expires_at > started_at),
    approved_at INTEGER
) STRICT;

CREATE TABLE IF NOT EXISTS uat_desktop_session (
    token_digest TEXT PRIMARY KEY CHECK (length(token_digest) = 64),
    account_id TEXT NOT NULL CHECK (length(account_id) BETWEEN 1 AND 256),
    issued_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL CHECK (expires_at > issued_at),
    revoked_at INTEGER
) STRICT;
