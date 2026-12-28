CREATE TABLE IF NOT EXISTS `user` (
  id varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin PRIMARY KEY,
  name varchar(255) NOT NULL,
  email varchar(254) NOT NULL UNIQUE,
  `emailVerified` boolean NOT NULL DEFAULT 0,
  image longtext,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `session` (
  id varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin PRIMARY KEY,
  token varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL UNIQUE,
  `expiresAt` datetime(3) NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `ipAddress` varchar(64),
  `userAgent` longtext,
  `userId` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL REFERENCES `user`(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE INDEX IF NOT EXISTS session_user_idx ON `session`(`userId`);

CREATE TABLE IF NOT EXISTS account (
  id varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin PRIMARY KEY,
  `accountId` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `providerId` varchar(64) NOT NULL,
  `userId` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL REFERENCES `user`(id) ON DELETE CASCADE,
  `accessToken` longtext,
  `refreshToken` longtext,
  `idToken` longtext,
  `accessTokenExpiresAt` datetime(3),
  `refreshTokenExpiresAt` datetime(3),
  scope longtext,
  password longtext,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE (`providerId`, `accountId`)
) ENGINE=InnoDB;
CREATE INDEX IF NOT EXISTS account_user_idx ON account(`userId`);

CREATE TABLE IF NOT EXISTS verification (
  id varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin PRIMARY KEY,
  identifier varchar(255) NOT NULL,
  value longtext NOT NULL,
  `expiresAt` datetime(3) NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON verification(identifier);

CREATE TABLE IF NOT EXISTS households (
  id char(36) DEFAULT (UUID()) PRIMARY KEY,
  name varchar(80) NOT NULL CHECK (CHAR_LENGTH(name) >= 1),
  timezone varchar(80) NOT NULL,
  created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS memberships (
  household_id char(36) NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  user_id varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL REFERENCES `user`(id) ON DELETE CASCADE,
  role varchar(6) NOT NULL CHECK (role IN ('owner', 'member')),
  joined_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  owner_household_id varchar(36) GENERATED ALWAYS AS (CASE WHEN role = 'owner' THEN RTRIM(household_id) ELSE NULL END) STORED,
  UNIQUE KEY household_owner_idx (owner_household_id),
  PRIMARY KEY (household_id, user_id)
) ENGINE=InnoDB;
CREATE INDEX IF NOT EXISTS memberships_user_idx ON memberships(user_id);

CREATE TABLE IF NOT EXISTS invitations (
  id char(36) PRIMARY KEY DEFAULT (UUID()),
  household_id char(36) NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  email varchar(254) NOT NULL,
  token_digest varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL UNIQUE,
  created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3) + INTERVAL 7 DAY),
  accepted_at datetime(3),
  revoked_at datetime(3),
  CHECK (accepted_at IS NULL OR revoked_at IS NULL)
) ENGINE=InnoDB;
CREATE INDEX IF NOT EXISTS invitations_household_idx ON invitations(household_id, created_at DESC);

CREATE TABLE IF NOT EXISTS login_attempts (
  email varchar(254) PRIMARY KEY,
  attempts int NOT NULL,
  window_end datetime(3) NOT NULL
) ENGINE=InnoDB;
