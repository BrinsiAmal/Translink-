CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role          text NOT NULL CHECK (role IN ('client','transporteur','admin')),
  name          text NOT NULL,
  company       text NOT NULL DEFAULT '',
  email         text NOT NULL,
  phone         text NOT NULL DEFAULT '',
  country       text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  verified      boolean NOT NULL DEFAULT false,
  suspended     boolean NOT NULL DEFAULT false,
  token_version int NOT NULL DEFAULT 0,          -- incrémenté pour révoquer toutes les sessions
  failed_logins int NOT NULL DEFAULT 0,
  locked_until  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));   -- R7 : un email = un compte
CREATE INDEX users_role_idx ON users (role);

CREATE TABLE verifications (
  user_id      uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status       text NOT NULL CHECK (status IN ('pending','approved','rejected')),
  company_name text NOT NULL,
  car_serial   text NOT NULL,
  phone        text NOT NULL,
  file_cin     text NOT NULL,
  file_permis  text NOT NULL,
  file_photo   text NOT NULL,
  reason       text NOT NULL DEFAULT '',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at  timestamptz
);
CREATE INDEX verifications_status_idx ON verifications (status, submitted_at);

CREATE TABLE conversations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transporteur_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, transporteur_id)
);
CREATE INDEX conversations_transporteur_idx ON conversations (transporteur_id);

CREATE TABLE messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text            text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 1000),
  created_at      timestamptz NOT NULL DEFAULT now(),
  read_at         timestamptz
);
CREATE INDEX messages_conv_idx ON messages (conversation_id, created_at);
CREATE INDEX messages_unread_idx ON messages (conversation_id) WHERE read_at IS NULL;

CREATE TABLE offers (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transporteur_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  direction       text NOT NULL CHECK (direction IN ('tn_to_abroad','abroad_to_tn')),
  steps           jsonb NOT NULL,
  price_per_kg    numeric(10,2) NOT NULL CHECK (price_per_kg > 0),
  currency        text NOT NULL CHECK (currency IN ('TND','EUR')),
  min_weight      numeric(10,2) NOT NULL CHECK (min_weight > 0),
  capacity_kg     numeric(12,2) CHECK (capacity_kg IS NULL OR capacity_kg >= min_weight),
  departure_date  date NOT NULL,
  goods           text[] NOT NULL DEFAULT '{}',
  notes           text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled','done')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  done_at         timestamptz
);
CREATE INDEX offers_active_idx ON offers (departure_date) WHERE status = 'active';
CREATE INDEX offers_owner_idx ON offers (transporteur_id, created_at DESC);

CREATE TABLE audit_log (
  id       bigserial PRIMARY KEY,
  at       timestamptz NOT NULL DEFAULT now(),
  actor_id uuid,
  action   text NOT NULL,
  target   text,
  meta     jsonb
);
CREATE INDEX audit_log_at_idx ON audit_log (at DESC);
