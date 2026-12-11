ALTER TABLE Service ADD COLUMN register_date TEXT;
ALTER TABLE Service ADD COLUMN update_date TEXT;

UPDATE Service
SET register_date = CURRENT_TIMESTAMP,
    update_date = CURRENT_TIMESTAMP
WHERE register_date IS NULL;

ALTER TABLE PackageModel ADD COLUMN register_date TEXT;
ALTER TABLE PackageModel ADD COLUMN update_date TEXT;

UPDATE PackageModel
SET register_date = CURRENT_TIMESTAMP,
    update_date = CURRENT_TIMESTAMP
WHERE register_date IS NULL;

CREATE TRIGGER service_set_dates_on_insert
AFTER INSERT ON Service
FOR EACH ROW
WHEN NEW.register_date IS NULL OR NEW.update_date IS NULL
BEGIN
    UPDATE Service
    SET register_date = COALESCE(NEW.register_date, CURRENT_TIMESTAMP),
        update_date = COALESCE(NEW.update_date, CURRENT_TIMESTAMP)
    WHERE id = NEW.id;
END;

CREATE TRIGGER service_update_date
AFTER UPDATE ON Service
FOR EACH ROW
WHEN NEW.update_date = OLD.update_date OR NEW.update_date IS NULL
BEGIN
    UPDATE Service
    SET update_date = CURRENT_TIMESTAMP
    WHERE id = OLD.id;
END;

CREATE TRIGGER package_model_set_dates_on_insert
AFTER INSERT ON PackageModel
FOR EACH ROW
WHEN NEW.register_date IS NULL OR NEW.update_date IS NULL
BEGIN
    UPDATE PackageModel
    SET register_date = COALESCE(NEW.register_date, CURRENT_TIMESTAMP),
        update_date = COALESCE(NEW.update_date, CURRENT_TIMESTAMP)
    WHERE id = NEW.id;
END;

CREATE TRIGGER package_model_update_date
AFTER UPDATE ON PackageModel
FOR EACH ROW
WHEN NEW.update_date = OLD.update_date OR NEW.update_date IS NULL
BEGIN
    UPDATE PackageModel
    SET update_date = CURRENT_TIMESTAMP
    WHERE id = OLD.id;
END;
