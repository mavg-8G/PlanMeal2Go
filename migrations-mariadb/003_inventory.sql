ALTER TABLE meals
  ADD COLUMN IF NOT EXISTS status varchar(10) NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'completed', 'cancelled')),
  ADD COLUMN IF NOT EXISTS completed_at datetime(3) NULL,
  ADD COLUMN IF NOT EXISTS record_revision int NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS meal_record_diners (
  household_id char(36) NOT NULL,
  meal_id char(36) NOT NULL,
  user_id varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  name varchar(255) NOT NULL,
  PRIMARY KEY (household_id, meal_id, user_id),
  CONSTRAINT recorded_diners_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES meals(household_id, id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory_batches (
  id char(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  household_id char(36) NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  kind varchar(6) NOT NULL CHECK (kind IN ('raw', 'cooked')),
  name varchar(120) NOT NULL CHECK (CHAR_LENGTH(name) >= 1),
  unit varchar(30) NOT NULL CHECK (CHAR_LENGTH(unit) >= 1),
  stocked_on date NOT NULL,
  location varchar(12) NOT NULL CHECK (location IN ('refrigerador', 'congelador', 'despensa', 'otra')),
  target_on date NULL,
  CONSTRAINT inventory_batch_household_unique UNIQUE (household_id, id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS meal_preparations (
  id char(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  household_id char(36) NOT NULL,
  meal_id char(36) NOT NULL,
  name varchar(120) NOT NULL CHECK (CHAR_LENGTH(name) >= 1),
  expected_milli int NULL CHECK (expected_milli > 0 AND expected_milli % 1000 = 0),
  batch_id char(36) NULL,
  entry_mode varchar(9) NULL CHECK (entry_mode IN ('yield', 'leftovers')),
  CONSTRAINT preparation_household_unique UNIQUE (household_id, id),
  CONSTRAINT preparation_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES meals(household_id, id) ON DELETE CASCADE,
  CONSTRAINT preparation_batch_fk FOREIGN KEY (household_id, batch_id)
    REFERENCES inventory_batches(household_id, id)
) ENGINE=InnoDB;
CREATE INDEX IF NOT EXISTS preparations_meal_idx ON meal_preparations(household_id, meal_id);
CREATE UNIQUE INDEX IF NOT EXISTS preparation_batch_unique ON meal_preparations(batch_id);

CREATE TABLE IF NOT EXISTS meal_allocations (
  id char(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  household_id char(36) NOT NULL,
  meal_id char(36) NOT NULL,
  batch_id char(36) NULL,
  preparation_id char(36) NULL,
  quantity_milli int NOT NULL CHECK (quantity_milli > 0),
  created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT allocation_one_source CHECK (
    (batch_id IS NOT NULL AND preparation_id IS NULL) OR (batch_id IS NULL AND preparation_id IS NOT NULL)
  ),
  CONSTRAINT allocation_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES meals(household_id, id) ON DELETE CASCADE,
  CONSTRAINT allocation_batch_fk FOREIGN KEY (household_id, batch_id)
    REFERENCES inventory_batches(household_id, id),
  CONSTRAINT allocation_preparation_fk FOREIGN KEY (household_id, preparation_id)
    REFERENCES meal_preparations(household_id, id)
) ENGINE=InnoDB;
CREATE INDEX IF NOT EXISTS allocations_household_meal_idx ON meal_allocations(household_id, meal_id);
CREATE UNIQUE INDEX IF NOT EXISTS allocation_batch_unique ON meal_allocations(meal_id, batch_id);
CREATE UNIQUE INDEX IF NOT EXISTS allocation_preparation_unique ON meal_allocations(meal_id, preparation_id);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id char(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  household_id char(36) NOT NULL,
  batch_id char(36) NOT NULL,
  meal_id char(36) NULL,
  kind varchar(7) NOT NULL CHECK (kind IN ('entry', 'yield', 'consume', 'discard')),
  delta_milli int NOT NULL CHECK (delta_milli <> 0),
  created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT movement_batch_fk FOREIGN KEY (household_id, batch_id)
    REFERENCES inventory_batches(household_id, id) ON DELETE CASCADE,
  CONSTRAINT movement_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES meals(household_id, id),
  CONSTRAINT movement_meal_kind CHECK (
    (meal_id IS NULL AND kind IN ('entry', 'discard')) OR (meal_id IS NOT NULL AND kind IN ('yield', 'consume'))
  )
) ENGINE=InnoDB;
CREATE INDEX IF NOT EXISTS movements_batch_idx ON inventory_movements(household_id, batch_id);
CREATE INDEX IF NOT EXISTS movements_meal_idx ON inventory_movements(household_id, meal_id);
