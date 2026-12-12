use crate::{
    domain::pet_package::model::{
        PackagePetRow, PackageRow, PackageServiceQuotaRow, PackageUsageRow,
    },
    infrastructure::db,
};

const PACKAGE_SELECT: &str = "
SELECT
    p.id,
    p.status,
    p.cycle_type,
    p.model_id,
    p.dog_id,
    p.payment_id,
    p.price,
    p.start_date,
    p.cycle_end_date,
    p.end_date,
    p.visits_quota,
    p.renewed_from_id,
    p.register_date,
    p.update_date,
    pm.name AS model_name,
    pm.base_price AS model_base_price,
    pm.status AS model_status
FROM Package p
JOIN PackageModel pm ON pm.id = p.model_id
";

pub async fn get_package_by_id(id: i64) -> Result<PackageRow, sqlx::Error> {
    let pool = db::get_pool();
    let query = format!("{PACKAGE_SELECT} WHERE p.id = $1");
    sqlx::query_as::<_, PackageRow>(&query)
        .bind(id)
        .fetch_one(pool)
        .await
}

pub async fn get_active_package_by_dog(dog_id: &str) -> Result<Option<PackageRow>, sqlx::Error> {
    let pool = db::get_pool();
    let query = format!("{PACKAGE_SELECT} WHERE p.dog_id = $1 AND p.status = 'in-progress' LIMIT 1");
    sqlx::query_as::<_, PackageRow>(&query)
        .bind(dog_id)
        .fetch_optional(pool)
        .await
}

pub async fn list_packages_by_dog(dog_id: &str) -> Result<Vec<PackageRow>, sqlx::Error> {
    let pool = db::get_pool();
    let query = format!(
        "{PACKAGE_SELECT}
         WHERE p.dog_id = $1
         ORDER BY
            CASE WHEN p.status = 'in-progress' THEN 0 ELSE 1 END,
            COALESCE(p.end_date, p.start_date, p.register_date) DESC,
            p.id DESC"
    );
    sqlx::query_as::<_, PackageRow>(&query)
        .bind(dog_id)
        .fetch_all(pool)
        .await
}

pub async fn get_package_service_quotas(
    package_id: i64,
) -> Result<Vec<PackageServiceQuotaRow>, sqlx::Error> {
    let pool = db::get_pool();
    sqlx::query_as::<_, PackageServiceQuotaRow>(
        "WITH effective_quotas AS (
            SELECT ps.package_id, ps.service_id, ps.quota
            FROM Package_Service ps
            WHERE ps.package_id = $1
            UNION
            SELECT
                p.id AS package_id,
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
                END AS quota
            FROM Package p
            JOIN PackageModel_Service pms ON pms.package_model_id = p.model_id
            WHERE p.id = $1
              AND NOT EXISTS (
                  SELECT 1 FROM Package_Service ps2
                  WHERE ps2.package_id = p.id AND ps2.service_id = pms.service_id
              )
        )
        SELECT
            eq.package_id,
            eq.service_id,
            eq.quota,
            (
                SELECT COUNT(*)
                FROM Service_Scheduling ss
                JOIN Scheduling s ON s.id = ss.scheduling_id
                WHERE s.package_id = eq.package_id
                  AND COALESCE(s.status, 'todate') != 'cancelled'
                  AND ss.service_id = eq.service_id
                  AND ss.source = 'package'
            ) AS used,
            s.name AS service_name,
            s.icon AS service_icon
        FROM effective_quotas eq
        JOIN Service s ON s.id = eq.service_id
        ORDER BY LOWER(s.name) ASC",
    )
    .bind(package_id)
    .fetch_all(pool)
    .await
}

pub async fn get_usage_by_dog(dog_id: &str) -> Result<Vec<PackageUsageRow>, sqlx::Error> {
    let pool = db::get_pool();
    sqlx::query_as::<_, PackageUsageRow>(
        "SELECT
            p.id AS package_id,
            COALESCE(SUM(CASE WHEN s.id IS NOT NULL AND COALESCE(s.status, 'todate') != 'cancelled' THEN 1 ELSE 0 END), 0) AS booked,
            COALESCE(SUM(CASE WHEN s.status IN ('fulfilled', 'lost') THEN 1 ELSE 0 END), 0) AS consumed
        FROM Package p
        LEFT JOIN Scheduling s ON s.package_id = p.id
        WHERE p.dog_id = $1
        GROUP BY p.id",
    )
    .bind(dog_id)
    .fetch_all(pool)
    .await
}

pub async fn count_booked_schedulings(package_id: i64) -> Result<i64, sqlx::Error> {
    let pool = db::get_pool();
    let count: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM Scheduling WHERE package_id = $1 AND COALESCE(status, 'todate') != 'cancelled'",
    )
    .bind(package_id)
    .fetch_one(pool)
    .await?;
    Ok(count.0)
}

pub async fn count_future_open_schedulings(
    package_id: i64,
    today: &str,
) -> Result<i64, sqlx::Error> {
    let pool = db::get_pool();
    let count: (i64,) = sqlx::query_as(
        "SELECT COUNT(*)
         FROM Scheduling s
         WHERE s.package_id = $1
           AND s.date > $2
           AND COALESCE(s.status, 'todate') = 'todate'
           AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.scheduling_id = s.id)",
    )
    .bind(package_id)
    .bind(today)
    .fetch_one(pool)
    .await?;
    Ok(count.0)
}

pub async fn get_last_scheduling_date(package_id: i64) -> Result<Option<String>, sqlx::Error> {
    let pool = db::get_pool();
    let row: (Option<String>,) = sqlx::query_as(
        "SELECT MAX(date) FROM Scheduling WHERE package_id = $1 AND COALESCE(status, 'todate') != 'cancelled'",
    )
    .bind(package_id)
    .fetch_one(pool)
    .await?;
    Ok(row.0)
}

pub async fn list_linked_pets_by_model(
    model_id: i64,
    include_completed: bool,
) -> Result<Vec<PackagePetRow>, sqlx::Error> {
    let pool = db::get_pool();

    let mut query = String::from(
        "SELECT
            p.id AS package_id,
            p.status AS package_status,
            p.cycle_type,
            p.price AS package_price,
            pm.base_price AS model_base_price,
            p.start_date,
            d.id AS dog_id,
            d.name AS dog_name,
            d.status AS dog_status,
            d.picture_path AS dog_picture_path,
            b.name AS breed_name,
            GROUP_CONCAT(o.name, '||') AS owners_names
        FROM Package p
        JOIN PackageModel pm ON pm.id = p.model_id
        JOIN Dogs d ON d.id = p.dog_id
        JOIN Breeds b ON b.id = d.breed_id
        LEFT JOIN Dogs_Owners do ON do.dog_id = d.id
        LEFT JOIN Owners o ON o.id = do.owner_id
        WHERE p.model_id = $1",
    );

    if !include_completed {
        query.push_str(" AND p.status = 'in-progress'");
    }

    query.push_str(
        " GROUP BY p.id
        ORDER BY
            CASE WHEN p.status = 'in-progress' THEN 0 ELSE 1 END,
            CASE WHEN d.status = 'active' THEN 0 ELSE 1 END,
            LOWER(d.name) ASC",
    );

    sqlx::query_as::<_, PackagePetRow>(&query)
        .bind(model_id)
        .fetch_all(pool)
        .await
}

pub async fn insert_package(
    dog_id: &str,
    model_id: i64,
    cycle_type: &str,
    price: f64,
    start_date: Option<&str>,
    cycle_end_date: Option<&str>,
    visits_quota: i64,
    renewed_from_id: Option<i64>,
    service_quotas: &[(i64, i64)],
    replace_active: bool,
    today: Option<&str>,
) -> Result<i64, sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    if replace_active {
        let active_ids: Vec<(i64,)> =
            sqlx::query_as("SELECT id FROM Package WHERE dog_id = $1 AND status = 'in-progress'")
                .bind(dog_id)
                .fetch_all(&mut *tx)
                .await?;

        for (old_id,) in active_ids {
            sqlx::query("UPDATE PackageRecurrence SET status = 'ended' WHERE package_id = $1 AND status = 'active'")
                .bind(old_id)
                .execute(&mut *tx)
                .await?;

            if let Some(t) = today {
                sqlx::query(
                    "DELETE FROM Scheduling
                     WHERE package_id = $1
                       AND date > $2
                       AND COALESCE(status, 'todate') = 'todate'
                       AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.scheduling_id = Scheduling.id)",
                )
                .bind(old_id)
                .bind(t)
                .execute(&mut *tx)
                .await?;
            }
        }

        sqlx::query(
            "UPDATE Package
             SET status = 'completed',
                 end_date = COALESCE(end_date, CURRENT_TIMESTAMP)
             WHERE dog_id = $1 AND status = 'in-progress'",
        )
        .bind(dog_id)
        .execute(&mut *tx)
        .await?;
    }

    let result = sqlx::query(
        "INSERT INTO Package (status, cycle_type, model_id, dog_id, price, start_date, cycle_end_date, visits_quota, renewed_from_id)
         VALUES ('in-progress', $1, $2, $3, $4, $5, $6, $7, $8)",
    )
    .bind(cycle_type)
    .bind(model_id)
    .bind(dog_id)
    .bind(price)
    .bind(start_date)
    .bind(cycle_end_date)
    .bind(visits_quota)
    .bind(renewed_from_id)
    .execute(&mut *tx)
    .await?;

    let id = result.last_insert_rowid();

    for &(service_id, quota) in service_quotas {
        sqlx::query(
            "INSERT INTO Package_Service (package_id, service_id, quota) VALUES ($1, $2, $3)",
        )
        .bind(id)
        .bind(service_id)
        .bind(quota)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(id)
}

pub async fn update_package_price(id: i64, price: f64) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    sqlx::query("UPDATE Package SET price = $1 WHERE id = $2")
        .bind(price)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn update_package_cycle(
    id: i64,
    cycle_end_date: Option<&str>,
    visits_quota: i64,
    service_quotas: Option<&[(i64, i64)]>,
) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    sqlx::query("UPDATE Package SET cycle_end_date = $1, visits_quota = $2 WHERE id = $3")
        .bind(cycle_end_date)
        .bind(visits_quota)
        .bind(id)
        .execute(&mut *tx)
        .await?;

    if let Some(quotas) = service_quotas {
        sqlx::query("DELETE FROM Package_Service WHERE package_id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;

        for &(service_id, quota) in quotas {
            sqlx::query(
                "INSERT INTO Package_Service (package_id, service_id, quota) VALUES ($1, $2, $3)",
            )
            .bind(id)
            .bind(service_id)
            .bind(quota)
            .execute(&mut *tx)
            .await?;
        }
    }

    tx.commit().await?;
    Ok(())
}

pub async fn complete_package(id: i64, today: Option<&str>) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    sqlx::query("UPDATE PackageRecurrence SET status = 'ended' WHERE package_id = $1 AND status = 'active'")
        .bind(id)
        .execute(&mut *tx)
        .await?;

    if let Some(t) = today {
        sqlx::query(
            "DELETE FROM Scheduling
             WHERE package_id = $1
               AND date > $2
               AND COALESCE(status, 'todate') = 'todate'
               AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.scheduling_id = Scheduling.id)",
        )
        .bind(id)
        .bind(t)
        .execute(&mut *tx)
        .await?;
    }

    sqlx::query(
        "UPDATE Package
         SET status = 'completed',
             end_date = COALESCE(end_date, CURRENT_TIMESTAMP)
         WHERE id = $1",
    )
    .bind(id)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

pub async fn is_package_in_use(id: i64) -> Result<bool, sqlx::Error> {
    let pool = db::get_pool();

    let scheduling_count: (i64,) =
        sqlx::query_as("SELECT COUNT(*) FROM Scheduling WHERE package_id = $1")
            .bind(id)
            .fetch_one(pool)
            .await?;

    if scheduling_count.0 > 0 {
        return Ok(true);
    }

    let payment_item_count: (i64,) =
        sqlx::query_as("SELECT COUNT(*) FROM Payment_Item WHERE package_id = $1")
            .bind(id)
            .fetch_one(pool)
            .await?;

    if payment_item_count.0 > 0 {
        return Ok(true);
    }

    let payment_linked: (i64,) =
        sqlx::query_as("SELECT COUNT(*) FROM Package WHERE id = $1 AND payment_id IS NOT NULL")
            .bind(id)
            .fetch_one(pool)
            .await?;

    Ok(payment_linked.0 > 0)
}

pub async fn delete_package(id: i64) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    sqlx::query("DELETE FROM Package WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}
