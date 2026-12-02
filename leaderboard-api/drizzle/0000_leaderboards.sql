CREATE TABLE campaign_ranks (
  player_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  highest_level INTEGER NOT NULL CHECK (highest_level BETWEEN 1 AND 3),
  stars_total INTEGER NOT NULL CHECK (stars_total BETWEEN 1 AND 9),
  campaign_score INTEGER NOT NULL CHECK (campaign_score >= 0),
  clears INTEGER NOT NULL CHECK (clears BETWEEN 1 AND 99),
  updated_at TEXT NOT NULL
);

CREATE INDEX campaign_rank_order ON campaign_ranks (highest_level DESC, stars_total DESC, campaign_score DESC);

CREATE TABLE daily_ranks (
  challenge_date TEXT NOT NULL,
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100000),
  hp INTEGER NOT NULL CHECK (hp BETWEEN 0 AND 20),
  kills INTEGER NOT NULL CHECK (kills BETWEEN 0 AND 999),
  seconds INTEGER NOT NULL CHECK (seconds BETWEEN 0 AND 86400),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (challenge_date, player_id)
);

CREATE INDEX daily_rank_order ON daily_ranks (challenge_date, score DESC, seconds ASC);
