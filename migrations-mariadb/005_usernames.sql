ALTER TABLE `user`
  ADD COLUMN IF NOT EXISTS username varchar(64) CHARACTER SET ascii COLLATE ascii_bin NULL;

-- Reserve cuenta- for deterministic fallbacks when a legacy name is invalid or ambiguous.
UPDATE `user` AS u
JOIN (
  SELECT id, candidate,
    COUNT(*) OVER (PARTITION BY BINARY candidate) AS candidates,
    ROW_NUMBER() OVER (ORDER BY id) AS account_number
  FROM (
    SELECT id, LOWER(SUBSTRING_INDEX(email, '@', 1)) AS candidate FROM `user`
  ) AS local_parts
) AS legacy ON legacy.id = u.id
SET u.username = CASE
  WHEN legacy.candidates = 1 AND legacy.candidate REGEXP BINARY '^[a-z0-9._-]{3,64}$'
    AND legacy.candidate NOT LIKE 'cuenta-%' THEN legacy.candidate
  ELSE CONCAT('cuenta-', legacy.account_number)
END
WHERE u.username IS NULL;

ALTER TABLE `user` MODIFY username varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS user_username_idx ON `user`(username);

ALTER TABLE invitations
  MODIFY email varchar(254) NULL,
  ADD COLUMN IF NOT EXISTS username varchar(64) CHARACTER SET ascii COLLATE ascii_bin NULL;

UPDATE invitations AS i JOIN `user` AS u ON u.email = i.email
SET i.username = u.username WHERE i.username IS NULL;

-- The owner must issue a new invitation when the old address has no account.
UPDATE invitations SET revoked_at = UTC_TIMESTAMP(3)
WHERE username IS NULL AND accepted_at IS NULL AND revoked_at IS NULL;

ALTER TABLE login_attempts CHANGE COLUMN IF EXISTS email username varchar(254) NOT NULL;

UPDATE login_attempts AS a JOIN `user` AS u ON u.email = a.username
SET a.username = u.username WHERE INSTR(a.username, '@') > 0;

DELETE FROM login_attempts WHERE INSTR(username, '@') > 0;
ALTER TABLE login_attempts MODIFY username varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL;
