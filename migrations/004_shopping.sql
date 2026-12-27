ALTER TABLE dbo.meal_preparations ADD archived_at datetime2(3) NULL;

CREATE TABLE dbo.shopping_needs (
  id uniqueidentifier NOT NULL DEFAULT NEWID() PRIMARY KEY,
  household_id uniqueidentifier NOT NULL REFERENCES dbo.households(id) ON DELETE CASCADE,
  meal_id uniqueidentifier NULL,
  preparation_id uniqueidentifier NULL,
  week_start date NULL,
  product nvarchar(120) NOT NULL CHECK (LEN(product) > 0),
  unit nvarchar(30) NOT NULL CHECK (LEN(unit) > 0),
  quantity_milli int NOT NULL CHECK (quantity_milli > 0),
  created_at datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  archived_at datetime2(3) NULL,
  CONSTRAINT shopping_need_household_unique UNIQUE (household_id, id),
  CONSTRAINT shopping_need_origin CHECK (
    (meal_id IS NULL AND week_start IS NOT NULL AND preparation_id IS NULL)
    OR (meal_id IS NOT NULL AND week_start IS NULL)
  ),
  CONSTRAINT shopping_need_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES dbo.meals(household_id, id),
  CONSTRAINT shopping_need_preparation_fk FOREIGN KEY (household_id, preparation_id)
    REFERENCES dbo.meal_preparations(household_id, id)
);

CREATE INDEX shopping_needs_week_idx ON dbo.shopping_needs(household_id, week_start, archived_at);
CREATE INDEX shopping_needs_meal_idx ON dbo.shopping_needs(household_id, meal_id, archived_at);
CREATE INDEX shopping_needs_preparation_idx ON dbo.shopping_needs(household_id, preparation_id, archived_at);

CREATE TABLE dbo.shopping_purchases (
  id uniqueidentifier NOT NULL PRIMARY KEY,
  household_id uniqueidentifier NOT NULL REFERENCES dbo.households(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  purchased_on date NOT NULL,
  product nvarchar(120) NOT NULL CHECK (LEN(product) > 0),
  unit nvarchar(30) NOT NULL CHECK (LEN(unit) > 0),
  quantity_milli int NOT NULL CHECK (quantity_milli > 0),
  batch_id uniqueidentifier NULL,
  created_at datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT shopping_purchase_household_unique UNIQUE (household_id, id),
  CONSTRAINT shopping_purchase_batch_fk FOREIGN KEY (household_id, batch_id)
    REFERENCES dbo.inventory_batches(household_id, id)
);

CREATE INDEX shopping_purchases_week_idx ON dbo.shopping_purchases(household_id, week_start, created_at);

CREATE TABLE dbo.shopping_coverage (
  household_id uniqueidentifier NOT NULL,
  purchase_id uniqueidentifier NOT NULL,
  need_id uniqueidentifier NOT NULL,
  quantity_milli int NOT NULL CHECK (quantity_milli > 0),
  source_name nvarchar(250) NULL,
  PRIMARY KEY (household_id, purchase_id, need_id),
  CONSTRAINT shopping_coverage_purchase_fk FOREIGN KEY (household_id, purchase_id)
    REFERENCES dbo.shopping_purchases(household_id, id) ON DELETE CASCADE,
  CONSTRAINT shopping_coverage_need_fk FOREIGN KEY (household_id, need_id)
    REFERENCES dbo.shopping_needs(household_id, id)
);

CREATE INDEX shopping_coverage_need_idx ON dbo.shopping_coverage(household_id, need_id, purchase_id) INCLUDE (quantity_milli);
