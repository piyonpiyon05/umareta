CREATE TABLE players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nickname text NOT NULL CHECK (btrim(nickname) <> ''),
  settings jsonb NOT NULL DEFAULT '{}',
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  report_cursor bigint NOT NULL DEFAULT 0 CHECK (report_cursor >= 0)
);
--> statement-breakpoint
CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  token_digest text NOT NULL UNIQUE CHECK (btrim(token_digest) <> ''),
  expires_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX sessions_player_idx ON sessions (player_id);
--> statement-breakpoint
CREATE INDEX sessions_expiry_idx ON sessions (expires_at);
--> statement-breakpoint
CREATE TABLE lives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id),
  generation integer NOT NULL CHECK (generation >= 1),
  species text NOT NULL CHECK (species IN ('mushroom', 'crab', 'pigeon')),
  born_at timestamptz NOT NULL DEFAULT now(),
  died_at timestamptz,
  cause text,
  x double precision NOT NULL CHECK (x >= 0 AND x < 6000),
  bonus_cm numeric(6,2) NOT NULL DEFAULT 0 CHECK (bonus_cm >= 0),
  action_until timestamptz,
  cooldowns jsonb NOT NULL DEFAULT '{}',
  CONSTRAINT lives_player_generation UNIQUE (player_id, generation),
  CHECK (died_at IS NULL OR died_at >= born_at),
  CHECK ((died_at IS NULL AND cause IS NULL) OR
         (died_at IS NOT NULL AND cause IS NOT NULL AND btrim(cause) <> ''))
);
--> statement-breakpoint
CREATE UNIQUE INDEX lives_one_alive_per_player ON lives (player_id) WHERE died_at IS NULL;
