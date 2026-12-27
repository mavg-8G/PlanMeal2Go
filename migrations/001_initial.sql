CREATE TABLE dbo.[user] (
  id nvarchar(64) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
  name nvarchar(255) NOT NULL,
  email nvarchar(254) NOT NULL UNIQUE,
  emailVerified bit NOT NULL DEFAULT 0,
  image nvarchar(max),
  createdAt datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  updatedAt datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME()
);

CREATE TABLE dbo.[session] (
  id nvarchar(64) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
  token nvarchar(255) COLLATE Latin1_General_100_BIN2 NOT NULL UNIQUE,
  expiresAt datetime2(3) NOT NULL,
  createdAt datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  updatedAt datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  ipAddress nvarchar(64),
  userAgent nvarchar(max),
  userId nvarchar(64) COLLATE Latin1_General_100_BIN2 NOT NULL REFERENCES dbo.[user](id) ON DELETE CASCADE
);
CREATE INDEX session_user_idx ON dbo.[session](userId);

CREATE TABLE dbo.account (
  id nvarchar(64) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
  accountId nvarchar(255) COLLATE Latin1_General_100_BIN2 NOT NULL,
  providerId nvarchar(64) NOT NULL,
  userId nvarchar(64) COLLATE Latin1_General_100_BIN2 NOT NULL REFERENCES dbo.[user](id) ON DELETE CASCADE,
  accessToken nvarchar(max),
  refreshToken nvarchar(max),
  idToken nvarchar(max),
  accessTokenExpiresAt datetime2(3),
  refreshTokenExpiresAt datetime2(3),
  scope nvarchar(max),
  password nvarchar(max),
  createdAt datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  updatedAt datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  UNIQUE (providerId, accountId)
);
CREATE INDEX account_user_idx ON dbo.account(userId);

CREATE TABLE dbo.verification (
  id nvarchar(64) COLLATE Latin1_General_100_BIN2 PRIMARY KEY,
  identifier nvarchar(255) NOT NULL,
  value nvarchar(max) NOT NULL,
  expiresAt datetime2(3) NOT NULL,
  createdAt datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  updatedAt datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX verification_identifier_idx ON dbo.verification(identifier);

CREATE TABLE dbo.households (
  id uniqueidentifier PRIMARY KEY DEFAULT NEWID(),
  name nvarchar(80) NOT NULL CHECK (LEN(name) >= 1),
  timezone nvarchar(80) NOT NULL,
  created_at datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME()
);

CREATE TABLE dbo.memberships (
  household_id uniqueidentifier NOT NULL REFERENCES dbo.households(id) ON DELETE CASCADE,
  user_id nvarchar(64) COLLATE Latin1_General_100_BIN2 NOT NULL REFERENCES dbo.[user](id) ON DELETE CASCADE,
  role nvarchar(6) NOT NULL CHECK (role IN (N'owner', N'member')),
  joined_at datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  PRIMARY KEY (household_id, user_id)
);
CREATE INDEX memberships_user_idx ON dbo.memberships(user_id);
CREATE UNIQUE INDEX household_owner_idx ON dbo.memberships(household_id) WHERE role = N'owner';

CREATE TABLE dbo.invitations (
  id uniqueidentifier PRIMARY KEY DEFAULT NEWID(),
  household_id uniqueidentifier NOT NULL REFERENCES dbo.households(id) ON DELETE CASCADE,
  email nvarchar(254) NOT NULL,
  token_digest nvarchar(64) COLLATE Latin1_General_100_BIN2 NOT NULL UNIQUE,
  created_at datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  expires_at datetime2(3) NOT NULL DEFAULT DATEADD(day, 7, SYSUTCDATETIME()),
  accepted_at datetime2(3),
  revoked_at datetime2(3),
  CHECK (accepted_at IS NULL OR revoked_at IS NULL)
);
CREATE INDEX invitations_household_idx ON dbo.invitations(household_id, created_at DESC);

CREATE TABLE dbo.login_attempts (
  email nvarchar(254) PRIMARY KEY,
  attempts int NOT NULL,
  window_end datetime2(3) NOT NULL
);
