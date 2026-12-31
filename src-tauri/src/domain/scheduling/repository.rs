use std::collections::HashSet;

use crate::{
    domain::scheduling::{
        dto::SchedulingServiceInput,
        model::{DaySummaryRow, RecurrenceRow, SchedulingRow, SchedulingServiceRow},
    },
    infrastructure::db,
};

const SCHEDULING_SELECT_BASE: &str = "
SELECT
    s.id,
    s.date,
    s.time,
    COALESCE(s.status, 'todate') AS status,
    s.status_reason,
    s.observations,
    s.payment_status,
    s.recurrence_id,
    s.package_id,
    pm.name AS package_name,
    p.cycle_type AS package_cycle_type,
    p.visits_quota AS visits_quota,
    CASE
        WHEN s.package_id IS NULL THEN 0
        WHEN EXISTS (SELECT 1 FROM Payment_Item pip WHERE pip.package_id = s.package_id) THEN 1
        ELSE 0
    END AS package_paid,
    d.id AS dog_id,
    d.name AS dog_name,
    d.picture_path AS dog_picture_path,
    b.name AS breed_name,
    (
        SELECT o.id
        FROM Dogs_Owners do2
        JOIN Owners o ON o.id = do2.owner_id
        WHERE do2.dog_id = d.id
        ORDER BY LOWER(o.name) ASC
        LIMIT 1
    ) AS owner_id,
    (
        SELECT o.name
        FROM Dogs_Owners do2
        JOIN Owners o ON o.id = do2.owner_id
        WHERE do2.dog_id = d.id
        ORDER BY LOWER(o.name) ASC
        LIMIT 1
    ) AS owner_name,
    pay.id AS payment_id,
    pay.value AS payment_value,
    pay.subtotal AS payment_subtotal,
    pay.discount AS payment_discount,
    pay.type AS payment_type,
    pay.date AS payment_date,
    pay.notes AS payment_notes,
    CASE
        WHEN pay.id IS NOT NULL THEN (SELECT COUNT(*) FROM Payment_Item pi2 WHERE pi2.payment_id = pay.id)
        ELSE NULL
    END AS payment_items_count,
    CASE
        WHEN s.package_id IS NOT NULL AND COALESCE(s.status, 'todate') != 'cancelled' THEN (
            SELECT COUNT(*)
            FROM Scheduling s2
            WHERE s2.package_id = s.package_id
              AND COALESCE(s2.status, 'todate') != 'cancelled'
              AND (s2.date < s.date OR (s2.date = s.date AND s2.id <= s.id))
        )
        ELSE NULL
    END AS visit_index
FROM Scheduling s
JOIN Dogs d ON d.id = s.dog_id
JOIN Breeds b ON b.id = d.breed_id
LEFT JOIN Package p ON p.id = s.package_id
LEFT JOIN PackageModel pm ON pm.id = p.model_id
LEFT JOIN Payment_Item pis ON pis.scheduling_id = s.id
LEFT JOIN Payment pay ON pay.id = pis.payment_id
";

pub async fn get_scheduling_by_id(id: i64) -> Result<SchedulingRow, sqlx::Error> {
    let pool = db::get_pool();
    let query = format!("{SCHEDULING_SELECT_BASE} WHERE s.id = $1");
    sqlx::query_as::<_, SchedulingRow>(&query)
        .bind(id)
        .fetch_one(pool)
        .await
}

pub async fn get_scheduling_by_dog_and_date(
    dog_id: &str,
    date: &str,
) -> Result<Option<SchedulingRow>, sqlx::Error> {
    let pool = db::get_pool();
    let query = format!("{SCHEDULING_SELECT_BASE} WHERE s.dog_id = $1 AND s.date = $2 LIMIT 1");
    sqlx::query_as::<_, SchedulingRow>(&query)
        .bind(dog_id)
        .bind(date)
        .fetch_optional(pool)
        .await
}

pub async fn list_schedulings_by_date(date: &str) -> Result<Vec<SchedulingRow>, sqlx::Error> {
    let pool = db::get_pool();
    let query = format!(
        "{SCHEDULING_SELECT_BASE}
         WHERE s.date = $1
         ORDER BY
            CASE WHEN s.time IS NULL OR s.time = '' THEN 1 ELSE 0 END,
            s.time ASC,
            LOWER(d.name) ASC"
    );
    sqlx::query_as::<_, SchedulingRow>(&query)
        .bind(date)
        .fetch_all(pool)
        .await
}

pub async fn list_schedulings_by_pet(
    dog_id: &str,
    from: Option<&str>,
    to: Option<&str>,
) -> Result<Vec<SchedulingRow>, sqlx::Error> {
    let pool = db::get_pool();
    let mut query = format!("{SCHEDULING_SELECT_BASE} WHERE s.dog_id = $1");

    if from.is_some() {
        query.push_str(" AND s.date >= $2");
    }
    if to.is_some() {
        let idx = if from.is_some() { 3 } else { 2 };
        query.push_str(&format!(" AND s.date <= ${idx}"));
    }

    query.push_str(" ORDER BY s.date DESC, COALESCE(s.time, '99:99') ASC");

    let mut q = sqlx::query_as::<_, SchedulingRow>(&query).bind(dog_id);
    if let Some(f) = from {
        q = q.bind(f);
    }
    if let Some(t) = to {
        q = q.bind(t);
    }

    q.fetch_all(pool).await
}

pub async fn list_schedulings_by_package(package_id: i64) -> Result<Vec<SchedulingRow>, sqlx::Error> {
    let pool = db::get_pool();
    let query = format!(
        "{SCHEDULING_SELECT_BASE}
         WHERE s.package_id = $1
         ORDER BY s.date ASC, COALESCE(s.time, '99:99') ASC"
    );
    sqlx::query_as::<_, SchedulingRow>(&query)
        .bind(package_id)
        .fetch_all(pool)
        .await
}

pub async fn get_services_for_schedulings(
    scheduling_ids: &[i64],
) -> Result<Vec<SchedulingServiceRow>, sqlx::Error> {
    if scheduling_ids.is_empty() {
        return Ok(Vec::new());
    }

    let pool = db::get_pool();
    let placeholders: Vec<String> = (1..=scheduling_ids.len())
        .map(|i| format!("${i}"))
        .collect();
    let query = format!(
        "SELECT
            ss.scheduling_id,
            ss.service_id,
            sv.name AS service_name,
            sv.icon AS service_icon,
            ss.price,
            ss.source,
            ss.charged
        FROM Service_Scheduling ss
        JOIN Service sv ON sv.id = ss.service_id
        WHERE ss.scheduling_id IN ({})
        ORDER BY CASE WHEN ss.source = 'package' THEN 0 ELSE 1 END, LOWER(sv.name) ASC",
        placeholders.join(", ")
    );

    let mut q = sqlx::query_as::<_, SchedulingServiceRow>(&query);
    for id in scheduling_ids {
        q = q.bind(id);
    }

    q.fetch_all(pool).await
}

pub async fn get_summary_by_range(from: &str, to: &str) -> Result<Vec<DaySummaryRow>, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, DaySummaryRow>(
        "SELECT
            s.date,
            SUM(CASE WHEN COALESCE(s.status, 'todate') != 'cancelled' THEN 1 ELSE 0 END) AS total,
            SUM(CASE WHEN s.status = 'fulfilled' THEN 1 ELSE 0 END) AS fulfilled,
            SUM(CASE WHEN COALESCE(s.status, 'todate') != 'cancelled' AND s.payment_status = 'pending' THEN 1 ELSE 0 END) AS pending_payment
        FROM Scheduling s
        WHERE s.date >= $1 AND s.date <= $2
        GROUP BY s.date
        ORDER BY s.date ASC",
    )
    .bind(from)
    .bind(to)
    .fetch_all(pool)
    .await
}

pub async fn get_occupied_dates_for_dog(
    dog_id: &str,
    from: &str,
    exclude_recurrence_id_from: Option<(i64, &str)>,
) -> Result<HashSet<String>, sqlx::Error> {
    let pool = db::get_pool();

    let rows: Vec<(String,)> = if let Some((rec_id, eff_from)) = exclude_recurrence_id_from {
        sqlx::query_as(
            "SELECT s.date
             FROM Scheduling s
             WHERE s.dog_id = $1
               AND s.date >= $2
               AND NOT (
                   s.recurrence_id = $3
                   AND s.date >= $4
                   AND COALESCE(s.status, 'todate') = 'todate'
                   AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.scheduling_id = s.id)
               )",
        )
        .bind(dog_id)
        .bind(from)
        .bind(rec_id)
        .bind(eff_from)
        .fetch_all(pool)
        .await?
    } else {
        sqlx::query_as(
            "SELECT date FROM Scheduling WHERE dog_id = $1 AND date >= $2",
        )
        .bind(dog_id)
        .bind(from)
        .fetch_all(pool)
        .await?
    };

    Ok(rows.into_iter().map(|(d,)| d).collect())
}

pub async fn insert_scheduling(
    dog_id: &str,
    date: &str,
    time: Option<&str>,
    observations: Option<&str>,
    package_id: Option<i64>,
    recurrence_id: Option<i64>,
    payment_status: &str,
    services: &[SchedulingServiceInput],
) -> Result<i64, sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    let result = sqlx::query(
        "INSERT INTO Scheduling (date, time, status, observations, package_id, dog_id, payment_status, recurrence_id)
         VALUES ($1, $2, 'todate', $3, $4, $5, $6, $7)",
    )
    .bind(date)
    .bind(time)
    .bind(observations)
    .bind(package_id)
    .bind(dog_id)
    .bind(payment_status)
    .bind(recurrence_id)
    .execute(&mut *tx)
    .await?;

    let id = result.last_insert_rowid();

    for item in services {
        sqlx::query(
            "INSERT INTO Service_Scheduling (service_id, scheduling_id, price, source, charged)
             VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(item.service_id)
        .bind(id)
        .bind(item.price)
        .bind(&item.source)
        .bind(if item.charged { 1 } else { 0 })
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(id)
}

pub async fn reactivate_scheduling(
    id: i64,
    time: Option<&str>,
    observations: Option<&str>,
    package_id: Option<i64>,
    payment_status: &str,
    services: &[SchedulingServiceInput],
) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    sqlx::query(
        "UPDATE Scheduling
         SET status = 'todate',
             status_reason = NULL,
             time = $1,
             observations = $2,
             package_id = $3,
             payment_status = $4,
             recurrence_id = NULL
         WHERE id = $5",
    )
    .bind(time)
    .bind(observations)
    .bind(package_id)
    .bind(payment_status)
    .bind(id)
    .execute(&mut *tx)
    .await?;

    sqlx::query("DELETE FROM Service_Scheduling WHERE scheduling_id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;

    for item in services {
        sqlx::query(
            "INSERT INTO Service_Scheduling (service_id, scheduling_id, price, source, charged)
             VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(item.service_id)
        .bind(id)
        .bind(item.price)
        .bind(&item.source)
        .bind(if item.charged { 1 } else { 0 })
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(())
}

pub async fn reschedule(id: i64, date: &str, time: Option<&str>) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    sqlx::query("UPDATE Scheduling SET date = $1, time = $2 WHERE id = $3")
        .bind(date)
        .bind(time)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn set_status(
    id: i64,
    status: &str,
    reason: Option<&str>,
) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    sqlx::query("UPDATE Scheduling SET status = $1, status_reason = $2 WHERE id = $3")
        .bind(status)
        .bind(reason)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn set_status_bulk(ids: &[i64], status: &str) -> Result<(), sqlx::Error> {
    if ids.is_empty() {
        return Ok(());
    }
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;
    for id in ids {
        sqlx::query(
            "UPDATE Scheduling
             SET status = $1,
                 status_reason = CASE WHEN $1 IN ('todate', 'fulfilled') THEN NULL ELSE status_reason END
             WHERE id = $2",
        )
        .bind(status)
        .bind(id)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn replace_services(
    id: i64,
    payment_status: &str,
    services: &[SchedulingServiceInput],
) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    sqlx::query("DELETE FROM Service_Scheduling WHERE scheduling_id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;

    for item in services {
        sqlx::query(
            "INSERT INTO Service_Scheduling (service_id, scheduling_id, price, source, charged)
             VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(item.service_id)
        .bind(id)
        .bind(item.price)
        .bind(&item.source)
        .bind(if item.charged { 1 } else { 0 })
        .execute(&mut *tx)
        .await?;
    }

    sqlx::query("UPDATE Scheduling SET payment_status = $1 WHERE id = $2")
        .bind(payment_status)
        .bind(id)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;
    Ok(())
}

pub async fn update_observations(id: i64, observations: Option<&str>) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    sqlx::query("UPDATE Scheduling SET observations = $1 WHERE id = $2")
        .bind(observations)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn delete_scheduling(id: i64) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    sqlx::query("DELETE FROM Scheduling WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn get_active_recurrence_by_package(
    package_id: i64,
) -> Result<Option<RecurrenceRow>, sqlx::Error> {
    let pool = db::get_pool();
    sqlx::query_as::<_, RecurrenceRow>(
        "SELECT id, package_id, interval_weeks, weekdays, time, start_date, monthly_services_on, status
         FROM PackageRecurrence
         WHERE package_id = $1 AND status = 'active'
         LIMIT 1",
    )
    .bind(package_id)
    .fetch_optional(pool)
    .await
}

pub async fn list_removable_recurrence_dates(
    recurrence_id: i64,
    effective_from: &str,
) -> Result<Vec<String>, sqlx::Error> {
    let pool = db::get_pool();
    let rows: Vec<(String,)> = sqlx::query_as(
        "SELECT s.date
         FROM Scheduling s
         WHERE s.recurrence_id = $1
           AND s.date >= $2
           AND COALESCE(s.status, 'todate') = 'todate'
           AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.scheduling_id = s.id)
         ORDER BY s.date ASC",
    )
    .bind(recurrence_id)
    .bind(effective_from)
    .fetch_all(pool)
    .await?;

    Ok(rows.into_iter().map(|(d,)| d).collect())
}

pub async fn get_package_service_usage_excluding(
    package_id: i64,
    exclude_scheduling_id: Option<i64>,
) -> Result<Vec<(i64, i64)>, sqlx::Error> {
    let pool = db::get_pool();
    if let Some(ex_id) = exclude_scheduling_id {
        sqlx::query_as(
            "SELECT ss.service_id, COUNT(*)
             FROM Service_Scheduling ss
             JOIN Scheduling s ON s.id = ss.scheduling_id
             WHERE s.package_id = $1
               AND COALESCE(s.status, 'todate') != 'cancelled'
               AND ss.source = 'package'
               AND s.id != $2
             GROUP BY ss.service_id",
        )
        .bind(package_id)
        .bind(ex_id)
        .fetch_all(pool)
        .await
    } else {
        sqlx::query_as(
            "SELECT ss.service_id, COUNT(*)
             FROM Service_Scheduling ss
             JOIN Scheduling s ON s.id = ss.scheduling_id
             WHERE s.package_id = $1
               AND COALESCE(s.status, 'todate') != 'cancelled'
               AND ss.source = 'package'
             GROUP BY ss.service_id",
        )
        .bind(package_id)
        .fetch_all(pool)
        .await
    }
}

pub async fn count_booked_for_package_excluding_removable(
    package_id: i64,
    exclude_recurrence_id: Option<i64>,
    effective_from: &str,
) -> Result<i64, sqlx::Error> {
    let pool = db::get_pool();
    let count: (i64,) = if let Some(rec_id) = exclude_recurrence_id {
        sqlx::query_as(
            "SELECT COUNT(*)
             FROM Scheduling s
             WHERE s.package_id = $1
               AND COALESCE(s.status, 'todate') != 'cancelled'
               AND NOT (
                   s.recurrence_id = $2
                   AND s.date >= $3
                   AND COALESCE(s.status, 'todate') = 'todate'
                   AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.scheduling_id = s.id)
               )",
        )
        .bind(package_id)
        .bind(rec_id)
        .bind(effective_from)
        .fetch_one(pool)
        .await?
    } else {
        sqlx::query_as(
            "SELECT COUNT(*)
             FROM Scheduling s
             WHERE s.package_id = $1
               AND COALESCE(s.status, 'todate') != 'cancelled'",
        )
        .bind(package_id)
        .fetch_one(pool)
        .await?
    };

    Ok(count.0)
}
