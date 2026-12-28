ALTER TABLE meal_preparations ADD COLUMN IF NOT EXISTS archived_at datetime(3) NULL;

CREATE TABLE IF NOT EXISTS shopping_needs (
  id char(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  household_id char(36) NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  meal_id char(36) NULL,
  preparation_id char(36) NULL,
  week_start date NULL,
  product varchar(120) NOT NULL CHECK (CHAR_LENGTH(product) > 0),
  unit varchar(30) NOT NULL CHECK (CHAR_LENGTH(unit) > 0),
  quantity_milli int NOT NULL CHECK (quantity_milli > 0),
  created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at datetime(3) NULL,
  CONSTRAINT shopping_need_household_unique UNIQUE (household_id, id),
  CONSTRAINT shopping_need_origin CHECK (
    (meal_id IS NULL AND week_start IS NOT NULL AND preparation_id IS NULL)
    OR (meal_id IS NOT NULL AND week_start IS NULL)
  ),
  CONSTRAINT shopping_need_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES meals(household_id, id),
  CONSTRAINT shopping_need_preparation_fk FOREIGN KEY (household_id, preparation_id)
    REFERENCES meal_preparations(household_id, id)
) ENGINE=InnoDB;

CREATE INDEX IF NOT EXISTS shopping_needs_week_idx ON shopping_needs(household_id, week_start, archived_at);
CREATE INDEX IF NOT EXISTS shopping_needs_meal_idx ON shopping_needs(household_id, meal_id, archived_at);
CREATE INDEX IF NOT EXISTS shopping_needs_preparation_idx ON shopping_needs(household_id, preparation_id, archived_at);

CREATE TABLE IF NOT EXISTS shopping_purchases (
  id char(36) NOT NULL PRIMARY KEY,
  household_id char(36) NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  purchased_on date NOT NULL,
  product varchar(120) NOT NULL CHECK (CHAR_LENGTH(product) > 0),
  unit varchar(30) NOT NULL CHECK (CHAR_LENGTH(unit) > 0),
  quantity_milli int NOT NULL CHECK (quantity_milli > 0),
  batch_id char(36) NULL,
  created_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT shopping_purchase_household_unique UNIQUE (household_id, id),
  CONSTRAINT shopping_purchase_batch_fk FOREIGN KEY (household_id, batch_id)
    REFERENCES inventory_batches(household_id, id)
) ENGINE=InnoDB;

CREATE INDEX IF NOT EXISTS shopping_purchases_week_idx ON shopping_purchases(household_id, week_start, created_at);

CREATE TABLE IF NOT EXISTS shopping_coverage (
  household_id char(36) NOT NULL,
  purchase_id char(36) NOT NULL,
  need_id char(36) NOT NULL,
  quantity_milli int NOT NULL CHECK (quantity_milli > 0),
  source_name varchar(250) NULL,
  PRIMARY KEY (household_id, purchase_id, need_id),
  CONSTRAINT shopping_coverage_purchase_fk FOREIGN KEY (household_id, purchase_id)
    REFERENCES shopping_purchases(household_id, id) ON DELETE CASCADE,
  CONSTRAINT shopping_coverage_need_fk FOREIGN KEY (household_id, need_id)
    REFERENCES shopping_needs(household_id, id)
) ENGINE=InnoDB;

CREATE INDEX IF NOT EXISTS shopping_coverage_need_idx ON shopping_coverage(household_id, need_id, purchase_id);
