CREATE TABLE IF NOT EXISTS meals (
  id char(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  household_id char(36) NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  meal_date date NOT NULL,
  slot varchar(9) NOT NULL CHECK (slot IN ('breakfast', 'lunch', 'snack')),
  name varchar(120) NOT NULL CHECK (CHAR_LENGTH(name) >= 1),
  created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT meals_household_id_unique UNIQUE (household_id, id)
) ENGINE=InnoDB;

CREATE INDEX IF NOT EXISTS meals_household_date_idx ON meals(household_id, meal_date);

CREATE TABLE IF NOT EXISTS meal_participants (
  household_id char(36) NOT NULL,
  meal_id char(36) NOT NULL,
  user_id varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  PRIMARY KEY (household_id, meal_id, user_id),
  CONSTRAINT meal_participants_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES meals(household_id, id) ON DELETE CASCADE,
  CONSTRAINT meal_participants_membership_fk FOREIGN KEY (household_id, user_id)
    REFERENCES memberships(household_id, user_id)
) ENGINE=InnoDB;

CREATE INDEX IF NOT EXISTS meal_participants_membership_idx ON meal_participants(household_id, user_id, meal_id);
