ALTER TABLE dbo.meals ADD
  status nvarchar(10) NOT NULL CONSTRAINT meals_status_default DEFAULT N'planned',
  completed_at datetime2(3) NULL,
  record_revision int NOT NULL CONSTRAINT meals_record_revision_default DEFAULT 0;
EXEC(N'ALTER TABLE dbo.meals ADD CONSTRAINT meals_status_check CHECK (status IN (N''planned'', N''completed'', N''cancelled''))');

CREATE TABLE dbo.meal_record_diners (
  household_id uniqueidentifier NOT NULL,
  meal_id uniqueidentifier NOT NULL,
  user_id nvarchar(64) COLLATE Latin1_General_100_BIN2 NOT NULL,
  name nvarchar(255) NOT NULL,
  PRIMARY KEY (household_id, meal_id, user_id),
  CONSTRAINT recorded_diners_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES dbo.meals(household_id, id) ON DELETE CASCADE
);

CREATE TABLE dbo.inventory_batches (
  id uniqueidentifier NOT NULL DEFAULT NEWID() PRIMARY KEY,
  household_id uniqueidentifier NOT NULL REFERENCES dbo.households(id) ON DELETE CASCADE,
  kind nvarchar(6) NOT NULL CHECK (kind IN (N'raw', N'cooked')),
  name nvarchar(120) NOT NULL CHECK (LEN(name) >= 1),
  unit nvarchar(30) NOT NULL CHECK (LEN(unit) >= 1),
  stocked_on date NOT NULL,
  location nvarchar(12) NOT NULL CHECK (location IN (N'refrigerador', N'congelador', N'despensa', N'otra')),
  target_on date NULL,
  CONSTRAINT inventory_batch_household_unique UNIQUE (household_id, id)
);

CREATE TABLE dbo.meal_preparations (
  id uniqueidentifier NOT NULL DEFAULT NEWID() PRIMARY KEY,
  household_id uniqueidentifier NOT NULL,
  meal_id uniqueidentifier NOT NULL,
  name nvarchar(120) NOT NULL CHECK (LEN(name) >= 1),
  expected_milli int NULL CHECK (expected_milli > 0 AND expected_milli % 1000 = 0),
  batch_id uniqueidentifier NULL,
  entry_mode nvarchar(9) NULL CHECK (entry_mode IN (N'yield', N'leftovers')),
  CONSTRAINT preparation_household_unique UNIQUE (household_id, id),
  CONSTRAINT preparation_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES dbo.meals(household_id, id) ON DELETE CASCADE,
  CONSTRAINT preparation_batch_fk FOREIGN KEY (household_id, batch_id)
    REFERENCES dbo.inventory_batches(household_id, id)
);
CREATE INDEX preparations_meal_idx ON dbo.meal_preparations(household_id, meal_id);
CREATE UNIQUE INDEX preparation_batch_unique ON dbo.meal_preparations(batch_id) WHERE batch_id IS NOT NULL;

CREATE TABLE dbo.meal_allocations (
  id uniqueidentifier NOT NULL DEFAULT NEWID() PRIMARY KEY,
  household_id uniqueidentifier NOT NULL,
  meal_id uniqueidentifier NOT NULL,
  batch_id uniqueidentifier NULL,
  preparation_id uniqueidentifier NULL,
  quantity_milli int NOT NULL CHECK (quantity_milli > 0),
  created_at datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT allocation_one_source CHECK (
    (batch_id IS NOT NULL AND preparation_id IS NULL) OR (batch_id IS NULL AND preparation_id IS NOT NULL)
  ),
  CONSTRAINT allocation_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES dbo.meals(household_id, id) ON DELETE CASCADE,
  CONSTRAINT allocation_batch_fk FOREIGN KEY (household_id, batch_id)
    REFERENCES dbo.inventory_batches(household_id, id),
  CONSTRAINT allocation_preparation_fk FOREIGN KEY (household_id, preparation_id)
    REFERENCES dbo.meal_preparations(household_id, id)
);
CREATE INDEX allocations_household_meal_idx ON dbo.meal_allocations(household_id, meal_id);
CREATE UNIQUE INDEX allocation_batch_unique ON dbo.meal_allocations(meal_id, batch_id) WHERE batch_id IS NOT NULL;
CREATE UNIQUE INDEX allocation_preparation_unique ON dbo.meal_allocations(meal_id, preparation_id) WHERE preparation_id IS NOT NULL;

CREATE TABLE dbo.inventory_movements (
  id uniqueidentifier NOT NULL DEFAULT NEWID() PRIMARY KEY,
  household_id uniqueidentifier NOT NULL,
  batch_id uniqueidentifier NOT NULL,
  meal_id uniqueidentifier NULL,
  kind nvarchar(7) NOT NULL CHECK (kind IN (N'entry', N'yield', N'consume', N'discard')),
  delta_milli int NOT NULL CHECK (delta_milli <> 0),
  created_at datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT movement_batch_fk FOREIGN KEY (household_id, batch_id)
    REFERENCES dbo.inventory_batches(household_id, id) ON DELETE CASCADE,
  CONSTRAINT movement_meal_fk FOREIGN KEY (household_id, meal_id)
    REFERENCES dbo.meals(household_id, id),
  CONSTRAINT movement_meal_kind CHECK (
    (meal_id IS NULL AND kind IN (N'entry', N'discard')) OR (meal_id IS NOT NULL AND kind IN (N'yield', N'consume'))
  )
);
CREATE INDEX movements_batch_idx ON dbo.inventory_movements(household_id, batch_id) INCLUDE (delta_milli);
CREATE INDEX movements_meal_idx ON dbo.inventory_movements(household_id, meal_id) INCLUDE (batch_id, kind, delta_milli);
