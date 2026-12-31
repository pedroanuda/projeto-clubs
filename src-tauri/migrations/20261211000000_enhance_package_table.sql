ALTER TABLE Package ADD COLUMN price REAL;
ALTER TABLE Package ADD COLUMN start_date TEXT;
ALTER TABLE Package ADD COLUMN end_date TEXT;
ALTER TABLE Package ADD COLUMN register_date TEXT;
ALTER TABLE Package ADD COLUMN update_date TEXT;

UPDATE Package
SET start_date = COALESCE(start_date, CURRENT_TIMESTAMP),
    register_date = COALESCE(register_date, CURRENT_TIMESTAMP),
    update_date = COALESCE(update_date, CURRENT_TIMESTAMP)
WHERE register_date IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_package_one_active_per_dog
ON Package (dog_id)
WHERE status = 'in-progress';

CREATE INDEX IF NOT EXISTS idx_package_model_status
ON Package (model_id, status);

CREATE INDEX IF NOT EXISTS idx_package_dog_status
ON Package (dog_id, status);

CREATE TRIGGER package_set_dates_on_insert
AFTER INSERT ON Package
FOR EACH ROW
WHEN NEW.start_date IS NULL OR NEW.register_date IS NULL OR NEW.update_date IS NULL
BEGIN
    UPDATE Package
    SET start_date = COALESCE(NEW.start_date, CURRENT_TIMESTAMP),
        register_date = COALESCE(NEW.register_date, CURRENT_TIMESTAMP),
        update_date = COALESCE(NEW.update_date, CURRENT_TIMESTAMP)
    WHERE id = NEW.id;
END;

CREATE TRIGGER package_update_date
AFTER UPDATE ON Package
FOR EACH ROW
WHEN NEW.update_date = OLD.update_date OR NEW.update_date IS NULL
BEGIN
    UPDATE Package
    SET update_date = CURRENT_TIMESTAMP
    WHERE id = OLD.id;
END;
