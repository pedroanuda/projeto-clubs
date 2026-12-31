-- 1. Perfil de ciclo e cota no modelo de pacote
ALTER TABLE PackageModel ADD COLUMN cycle_type TEXT NOT NULL DEFAULT 'monthly'
    CHECK (cycle_type IN ('monthly', 'visits'));
ALTER TABLE PackageModel ADD COLUMN visits_quota INTEGER
    CHECK (visits_quota IS NULL OR visits_quota >= 1);

-- 2. Permitir frequency = 'cycle' em PackageModel_Service
CREATE TABLE PackageModel_Service_new (
    package_model_id INTEGER,
    service_id INTEGER,
    frequency TEXT CHECK (frequency IN ('monthly', 'weekly', 'cycle')),
    amount INTEGER,
    FOREIGN KEY (package_model_id) REFERENCES PackageModel(id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES Service(id) ON DELETE CASCADE,
    PRIMARY KEY (package_model_id, service_id)
);

INSERT INTO PackageModel_Service_new (package_model_id, service_id, frequency, amount)
SELECT package_model_id, service_id, frequency, amount FROM PackageModel_Service;

DROP TABLE PackageModel_Service;
ALTER TABLE PackageModel_Service_new RENAME TO PackageModel_Service;

-- 3. Package como ciclo
ALTER TABLE Package ADD COLUMN cycle_type TEXT NOT NULL DEFAULT 'monthly'
    CHECK (cycle_type IN ('monthly', 'visits'));
ALTER TABLE Package ADD COLUMN cycle_end_date TEXT;
ALTER TABLE Package ADD COLUMN visits_quota INTEGER;
ALTER TABLE Package ADD COLUMN renewed_from_id INTEGER REFERENCES Package(id) ON DELETE SET NULL;

UPDATE Package
SET cycle_end_date = date(COALESCE(start_date, CURRENT_TIMESTAMP), '+1 month', '-1 day')
WHERE cycle_type = 'monthly' AND cycle_end_date IS NULL;

-- 4. Snapshot de quotas por serviço no ciclo
CREATE TABLE Package_Service (
    package_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    quota INTEGER NOT NULL CHECK (quota >= 0),
    FOREIGN KEY (package_id) REFERENCES Package(id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES Service(id) ON DELETE CASCADE,
    PRIMARY KEY (package_id, service_id)
);

INSERT INTO Package_Service (package_id, service_id, quota)
SELECT
    p.id,
    pms.service_id,
    CASE
        WHEN pms.frequency = 'weekly' AND p.cycle_end_date IS NOT NULL THEN
            COALESCE(pms.amount, 1) * MAX(
                1,
                CAST(
                    ((julianday(p.cycle_end_date) - julianday(date(COALESCE(p.start_date, CURRENT_TIMESTAMP))) + 1) + 6) / 7
                    AS INTEGER
                )
            )
        ELSE COALESCE(pms.amount, 1)
    END
FROM Package p
JOIN PackageModel_Service pms ON pms.package_model_id = p.model_id;

UPDATE Package
SET visits_quota = COALESCE(
    (SELECT MAX(quota) FROM Package_Service ps WHERE ps.package_id = Package.id),
    1
)
WHERE visits_quota IS NULL;

-- 5. Regra de agendamento automático do ciclo
CREATE TABLE PackageRecurrence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    package_id INTEGER NOT NULL,
    interval_weeks INTEGER NOT NULL DEFAULT 1 CHECK (interval_weeks BETWEEN 1 AND 4),
    weekdays TEXT NOT NULL,
    time TEXT,
    start_date TEXT NOT NULL,
    monthly_services_on TEXT NOT NULL DEFAULT 'none'
        CHECK (monthly_services_on IN ('none', 'first', 'last')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
    register_date TEXT,
    update_date TEXT,
    FOREIGN KEY (package_id) REFERENCES Package(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_recurrence_one_active_per_package
ON PackageRecurrence (package_id)
WHERE status = 'active';

-- 6. Extensões em Scheduling
ALTER TABLE Scheduling ADD COLUMN status_reason TEXT;
ALTER TABLE Scheduling ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('included', 'pending', 'paid'));
ALTER TABLE Scheduling ADD COLUMN recurrence_id INTEGER REFERENCES PackageRecurrence(id) ON DELETE SET NULL;
ALTER TABLE Scheduling ADD COLUMN register_date TEXT;
ALTER TABLE Scheduling ADD COLUMN update_date TEXT;

UPDATE Scheduling SET status = 'todate' WHERE status IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_scheduling_dog_date ON Scheduling (dog_id, date);
CREATE INDEX IF NOT EXISTS idx_scheduling_date ON Scheduling (date);
CREATE INDEX IF NOT EXISTS idx_scheduling_package ON Scheduling (package_id);
CREATE INDEX IF NOT EXISTS idx_scheduling_recurrence ON Scheduling (recurrence_id);

-- 7. Extensões em Service_Scheduling
ALTER TABLE Service_Scheduling ADD COLUMN source TEXT NOT NULL DEFAULT 'extra'
    CHECK (source IN ('package', 'extra'));
ALTER TABLE Service_Scheduling ADD COLUMN charged INTEGER NOT NULL DEFAULT 1;

-- 8. Extensões em Payment + tabela Payment_Item (N itens por pagamento + desconto)
ALTER TABLE Payment ADD COLUMN subtotal REAL;
ALTER TABLE Payment ADD COLUMN discount REAL NOT NULL DEFAULT 0;
ALTER TABLE Payment ADD COLUMN owner_id TEXT REFERENCES Owners(id) ON DELETE SET NULL;
ALTER TABLE Payment ADD COLUMN notes TEXT;
ALTER TABLE Payment ADD COLUMN register_date TEXT;
ALTER TABLE Payment ADD COLUMN update_date TEXT;

CREATE TABLE Payment_Item (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payment_id INTEGER NOT NULL,
    item_type TEXT NOT NULL CHECK (item_type IN ('package', 'scheduling')),
    package_id INTEGER UNIQUE,
    scheduling_id INTEGER UNIQUE,
    amount REAL NOT NULL CHECK (amount >= 0),
    FOREIGN KEY (payment_id) REFERENCES Payment(id) ON DELETE CASCADE,
    FOREIGN KEY (package_id) REFERENCES Package(id) ON DELETE CASCADE,
    FOREIGN KEY (scheduling_id) REFERENCES Scheduling(id) ON DELETE CASCADE,
    CHECK (
        (item_type = 'package' AND package_id IS NOT NULL AND scheduling_id IS NULL) OR
        (item_type = 'scheduling' AND scheduling_id IS NOT NULL AND package_id IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_payment_item_payment ON Payment_Item (payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_owner ON Payment (owner_id);

-- 9. Triggers de register_date / update_date
CREATE TRIGGER recurrence_set_dates_on_insert
AFTER INSERT ON PackageRecurrence
FOR EACH ROW
WHEN NEW.register_date IS NULL OR NEW.update_date IS NULL
BEGIN
    UPDATE PackageRecurrence
    SET register_date = COALESCE(NEW.register_date, CURRENT_TIMESTAMP),
        update_date = COALESCE(NEW.update_date, CURRENT_TIMESTAMP)
    WHERE id = NEW.id;
END;

CREATE TRIGGER recurrence_update_date
AFTER UPDATE ON PackageRecurrence
FOR EACH ROW
WHEN NEW.update_date = OLD.update_date OR NEW.update_date IS NULL
BEGIN
    UPDATE PackageRecurrence
    SET update_date = CURRENT_TIMESTAMP
    WHERE id = OLD.id;
END;

CREATE TRIGGER scheduling_set_dates_on_insert
AFTER INSERT ON Scheduling
FOR EACH ROW
WHEN NEW.register_date IS NULL OR NEW.update_date IS NULL
BEGIN
    UPDATE Scheduling
    SET register_date = COALESCE(NEW.register_date, CURRENT_TIMESTAMP),
        update_date = COALESCE(NEW.update_date, CURRENT_TIMESTAMP)
    WHERE id = NEW.id;
END;

CREATE TRIGGER scheduling_update_date
AFTER UPDATE ON Scheduling
FOR EACH ROW
WHEN NEW.update_date = OLD.update_date OR NEW.update_date IS NULL
BEGIN
    UPDATE Scheduling
    SET update_date = CURRENT_TIMESTAMP
    WHERE id = OLD.id;
END;

CREATE TRIGGER payment_set_dates_on_insert
AFTER INSERT ON Payment
FOR EACH ROW
WHEN NEW.register_date IS NULL OR NEW.update_date IS NULL
BEGIN
    UPDATE Payment
    SET register_date = COALESCE(NEW.register_date, CURRENT_TIMESTAMP),
        update_date = COALESCE(NEW.update_date, CURRENT_TIMESTAMP)
    WHERE id = NEW.id;
END;

CREATE TRIGGER payment_update_date
AFTER UPDATE ON Payment
FOR EACH ROW
WHEN NEW.update_date = OLD.update_date OR NEW.update_date IS NULL
BEGIN
    UPDATE Payment
    SET update_date = CURRENT_TIMESTAMP
    WHERE id = OLD.id;
END;
