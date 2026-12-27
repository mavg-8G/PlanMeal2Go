CREATE TABLE dbo.meals (
  id uniqueidentifier NOT NULL DEFAULT NEWID() PRIMARY KEY,
  household_id uniqueidentifier NOT NULL REFERENCES dbo.households(id) ON DELETE CASCADE,
  meal_date date NOT NULL,
  slot nvarchar(9) NOT NULL CHECK (slot IN (N'breakfast', N'lunch', N'snack')),
  name nvarchar(120) NOT NULL CHECK (LEN(name) >= 1),
  created_at datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT meals_household_id_unique UNIQUE (household_id, id)
);

CREATE INDEX meals_household_date_idx ON dbo.meals(household_id, meal_date)
  INCLUDE (slot, name, created_at);

CREATE TABLE dbo.meal_participants (
  household_id uniqueidentifier NOT NULL,
  meal_id uniqueidentifier NOT NULL,
  user_id nvarchar(64) COLLATE Latin1_General_100_BIN2 NOT NULL,
  PRIMARY KEY (household_id, meal_id, user_id),
  CONSTRAINT meal_participants_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES dbo.meals(household_id, id) ON DELETE CASCADE,
  CONSTRAINT meal_participants_membership_fk FOREIGN KEY (household_id, user_id)
    REFERENCES dbo.memberships(household_id, user_id)
);

CREATE INDEX meal_participants_membership_idx ON dbo.meal_participants(household_id, user_id, meal_id);
