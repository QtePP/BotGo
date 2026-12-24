-- Reference only. Map to the approved authorization service before integration.
-- The isolated SQLite runner stores UTC epoch milliseconds in the time columns.
CREATE TABLE IF NOT EXISTS uat_desktop_grant (
    state_digest   varchar(64) PRIMARY KEY NOT NULL CHECK (length(state_digest) = 64),
    nonce_digest   varchar(64) UNIQUE NOT NULL CHECK (length(nonce_digest) = 64),
    client_id      varchar(64) NOT NULL CHECK (client_id = 'paymentgo-uat'),
    instance_id    varchar(43) NOT NULL CHECK (length(instance_id) = 43),
    code_challenge varchar(43) NOT NULL CHECK (length(code_challenge) = 43),
    account_id     varchar(256) NOT NULL CHECK (length(account_id) BETWEEN 1 AND 256),
    issued_at      timestamp with time zone NOT NULL,
    expires_at     timestamp with time zone NOT NULL CHECK (expires_at > issued_at),
    consumed_at    timestamp with time zone
);
