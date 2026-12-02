CREATE TABLE links (
    code        VARCHAR(32) PRIMARY KEY,
    target_url  TEXT        NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    clicks      INTEGER     NOT NULL DEFAULT 0 CHECK (clicks >= 0),
    CHECK (code ~ '^[A-Za-z0-9_-]{3,32}')
);