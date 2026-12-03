ALTER TABLE tasks ADD COLUMN plan_week TEXT
  CHECK (plan_week GLOB 'S0[1-9]' OR plan_week GLOB 'S[1-3][0-9]' OR plan_week GLOB 'S4[0-8]');

CREATE UNIQUE INDEX tasks_active_plan_week ON tasks (plan_week)
  WHERE plan_week IS NOT NULL AND archived = 0;
