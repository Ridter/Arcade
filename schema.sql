CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  nickname_key TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS game_saves (
  player_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  save_json TEXT NOT NULL,
  stars INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  best_score INTEGER NOT NULL DEFAULT 0,
  rank_name TEXT NOT NULL DEFAULT '见习小警官',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, game_id),
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_game_saves_rank
  ON game_saves (game_id, stars DESC, wins DESC, best_score DESC);

CREATE TABLE IF NOT EXISTS battle_rooms (
  code TEXT PRIMARY KEY,
  host_id TEXT NOT NULL,
  guest_id TEXT,
  host_role TEXT NOT NULL DEFAULT 'police',
  status TEXT NOT NULL DEFAULT 'waiting',
  course_id INTEGER NOT NULL DEFAULT 1,
  speed_key TEXT NOT NULL DEFAULT 'easy',
  seed INTEGER NOT NULL,
  round_no INTEGER NOT NULL DEFAULT 1,
  start_at INTEGER,
  winner_id TEXT,
  win_reason TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS battle_racers (
  room_code TEXT NOT NULL,
  player_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  tape_idx INTEGER NOT NULL DEFAULT 0,
  hits INTEGER NOT NULL DEFAULT 0,
  misses INTEGER NOT NULL DEFAULT 0,
  finished INTEGER NOT NULL DEFAULT 0,
  finish_ms INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (room_code, player_id)
);

CREATE TABLE IF NOT EXISTS chess_matches (
  code TEXT PRIMARY KEY,
  host_id TEXT NOT NULL,
  host_name TEXT NOT NULL,
  guest_id TEXT,
  guest_name TEXT,
  status TEXT NOT NULL DEFAULT 'waiting',
  moves_json TEXT NOT NULL DEFAULT '[]',
  result TEXT NOT NULL DEFAULT '*',
  winner_id TEXT,
  end_reason TEXT,
  resigned_color INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_challenges (
  id TEXT PRIMARY KEY,
  answer_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_attempts (
  ip TEXT NOT NULL,
  nickname_key TEXT NOT NULL,
  fail_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (ip, nickname_key)
);

CREATE TABLE IF NOT EXISTS quiz_questions (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  stem TEXT NOT NULL,
  choices_json TEXT NOT NULL,
  answer INTEGER NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_quiz_questions_enabled
  ON quiz_questions (enabled, subject, sort_order);

CREATE TABLE IF NOT EXISTS quiz_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
