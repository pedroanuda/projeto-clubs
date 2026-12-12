use crate::{
    domain::payment::model::{
        PaymentItemDetailRow, PaymentRow, PendingPackageRow, PendingSchedulingRow,
    },
    infrastructure::db,
};

pub async fn get_payment_row(id: i64) -> Result<PaymentRow, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, PaymentRow>(
        "SELECT
            pay.id,
            pay.value,
            pay.subtotal,
            COALESCE(pay.discount, 0.0) AS discount,
            pay.type,
            pay.date,
            pay.owner_id,
            o.name AS owner_name,
            pay.notes,
            (SELECT COUNT(*) FROM Payment_Item pi WHERE pi.payment_id = pay.id) AS items_count
        FROM Payment pay
        LEFT JOIN Owners o ON o.id = pay.owner_id
        WHERE pay.id = $1",
    )
    .bind(id)
    .fetch_one(pool)
    .await
}

pub async fn get_payment_summary_by_package(
    package_id: i64,
) -> Result<Option<PaymentRow>, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, PaymentRow>(
        "SELECT
            pay.id,
            pay.value,
            pay.subtotal,
            COALESCE(pay.discount, 0.0) AS discount,
            pay.type,
            pay.date,
            pay.owner_id,
            o.name AS owner_name,
            pay.notes,
            (SELECT COUNT(*) FROM Payment_Item pi2 WHERE pi2.payment_id = pay.id) AS items_count
        FROM Payment_Item pi
        JOIN Payment pay ON pay.id = pi.payment_id
        LEFT JOIN Owners o ON o.id = pay.owner_id
        WHERE pi.package_id = $1
        LIMIT 1",
    )
    .bind(package_id)
    .fetch_optional(pool)
    .await
}

pub async fn get_payment_items(payment_id: i64) -> Result<Vec<PaymentItemDetailRow>, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, PaymentItemDetailRow>(
        "SELECT
            pi.id,
            pi.item_type,
            pi.package_id,
            pi.scheduling_id,
            pi.amount,
            CASE WHEN pi.item_type = 'package' THEN dp.id ELSE ds.id END AS dog_id,
            CASE WHEN pi.item_type = 'package' THEN dp.name ELSE ds.name END AS dog_name,
            CASE
                WHEN pi.item_type = 'package' THEN COALESCE(pm.name, 'Pacote')
                ELSE 'Agendamento (' || s.date || ')'
            END AS description,
            CASE
                WHEN pi.item_type = 'package' THEN date(p.start_date)
                ELSE s.date
            END AS item_date
        FROM Payment_Item pi
        LEFT JOIN Package p ON p.id = pi.package_id
        LEFT JOIN PackageModel pm ON pm.id = p.model_id
        LEFT JOIN Dogs dp ON dp.id = p.dog_id
        LEFT JOIN Scheduling s ON s.id = pi.scheduling_id
        LEFT JOIN Dogs ds ON ds.id = s.dog_id
        WHERE pi.payment_id = $1
        ORDER BY pi.item_type ASC, pi.id ASC",
    )
    .bind(payment_id)
    .fetch_all(pool)
    .await
}

pub async fn list_pending_packages(
    owner_id: Option<&str>,
    dog_id: Option<&str>,
) -> Result<Vec<PendingPackageRow>, sqlx::Error> {
    let pool = db::get_pool();

    if let Some(oid) = owner_id {
        sqlx::query_as::<_, PendingPackageRow>(
            "SELECT
                p.id AS package_id,
                d.id AS dog_id,
                d.name AS dog_name,
                pm.name AS model_name,
                p.cycle_type,
                p.price,
                pm.base_price AS model_base_price,
                date(p.start_date) AS start_date,
                p.cycle_end_date,
                (
                    SELECT COUNT(*)
                    FROM Scheduling s
                    WHERE s.package_id = p.id AND s.status IN ('fulfilled', 'lost')
                ) AS consumed_count
            FROM Package p
            JOIN PackageModel pm ON pm.id = p.model_id
            JOIN Dogs d ON d.id = p.dog_id
            JOIN Dogs_Owners do ON do.dog_id = d.id
            WHERE do.owner_id = $1
              AND p.payment_id IS NULL
              AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.package_id = p.id)
              AND (p.status = 'in-progress' OR p.status = 'completed')
            ORDER BY
                CASE WHEN p.status = 'in-progress' THEN 0 ELSE 1 END,
                LOWER(d.name) ASC,
                p.id DESC",
        )
        .bind(oid)
        .fetch_all(pool)
        .await
    } else if let Some(did) = dog_id {
        sqlx::query_as::<_, PendingPackageRow>(
            "SELECT
                p.id AS package_id,
                d.id AS dog_id,
                d.name AS dog_name,
                pm.name AS model_name,
                p.cycle_type,
                p.price,
                pm.base_price AS model_base_price,
                date(p.start_date) AS start_date,
                p.cycle_end_date,
                (
                    SELECT COUNT(*)
                    FROM Scheduling s
                    WHERE s.package_id = p.id AND s.status IN ('fulfilled', 'lost')
                ) AS consumed_count
            FROM Package p
            JOIN PackageModel pm ON pm.id = p.model_id
            JOIN Dogs d ON d.id = p.dog_id
            WHERE p.dog_id = $1
              AND p.payment_id IS NULL
              AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.package_id = p.id)
            ORDER BY
                CASE WHEN p.status = 'in-progress' THEN 0 ELSE 1 END,
                p.id DESC",
        )
        .bind(did)
        .fetch_all(pool)
        .await
    } else {
        Ok(Vec::new())
    }
}

pub async fn list_pending_schedulings(
    owner_id: Option<&str>,
    dog_id: Option<&str>,
) -> Result<Vec<PendingSchedulingRow>, sqlx::Error> {
    let pool = db::get_pool();

    if let Some(oid) = owner_id {
        sqlx::query_as::<_, PendingSchedulingRow>(
            "SELECT
                s.id AS scheduling_id,
                d.id AS dog_id,
                d.name AS dog_name,
                s.date,
                COALESCE(SUM(CASE WHEN ss.charged = 1 THEN COALESCE(ss.price, 0.0) ELSE 0.0 END), 0.0) AS total_charged,
                GROUP_CONCAT(CASE WHEN ss.charged = 1 THEN sv.name ELSE NULL END, ', ') AS services_summary
            FROM Scheduling s
            JOIN Dogs d ON d.id = s.dog_id
            JOIN Dogs_Owners do ON do.dog_id = d.id
            LEFT JOIN Service_Scheduling ss ON ss.scheduling_id = s.id
            LEFT JOIN Service sv ON sv.id = ss.service_id
            WHERE do.owner_id = $1
              AND s.status != 'cancelled'
              AND s.payment_status = 'pending'
              AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.scheduling_id = s.id)
            GROUP BY s.id
            HAVING total_charged > 0
            ORDER BY s.date ASC, LOWER(d.name) ASC",
        )
        .bind(oid)
        .fetch_all(pool)
        .await
    } else if let Some(did) = dog_id {
        sqlx::query_as::<_, PendingSchedulingRow>(
            "SELECT
                s.id AS scheduling_id,
                d.id AS dog_id,
                d.name AS dog_name,
                s.date,
                COALESCE(SUM(CASE WHEN ss.charged = 1 THEN COALESCE(ss.price, 0.0) ELSE 0.0 END), 0.0) AS total_charged,
                GROUP_CONCAT(CASE WHEN ss.charged = 1 THEN sv.name ELSE NULL END, ', ') AS services_summary
            FROM Scheduling s
            JOIN Dogs d ON d.id = s.dog_id
            LEFT JOIN Service_Scheduling ss ON ss.scheduling_id = s.id
            LEFT JOIN Service sv ON sv.id = ss.service_id
            WHERE s.dog_id = $1
              AND s.status != 'cancelled'
              AND s.payment_status = 'pending'
              AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.scheduling_id = s.id)
            GROUP BY s.id
            HAVING total_charged > 0
            ORDER BY s.date ASC",
        )
        .bind(did)
        .fetch_all(pool)
        .await
    } else {
        Ok(Vec::new())
    }
}

pub async fn get_package_charge_amount(package_id: i64) -> Result<Option<(f64, bool)>, sqlx::Error> {
    let pool = db::get_pool();

    let row: Option<(Option<f64>, Option<f64>, i64)> = sqlx::query_as(
        "SELECT
            p.price,
            pm.base_price,
            (SELECT COUNT(*) FROM Payment_Item pi WHERE pi.package_id = p.id) AS paid_count
        FROM Package p
        JOIN PackageModel pm ON pm.id = p.model_id
        WHERE p.id = $1",
    )
    .bind(package_id)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|(price, base_price, paid_count)| {
        let amount = price.unwrap_or_else(|| base_price.unwrap_or(0.0));
        (amount, paid_count > 0)
    }))
}

pub async fn get_scheduling_charge_amount(
    scheduling_id: i64,
) -> Result<Option<(f64, bool, String)>, sqlx::Error> {
    let pool = db::get_pool();

    let row: Option<(String, f64, i64)> = sqlx::query_as(
        "SELECT
            s.status,
            COALESCE((
                SELECT SUM(COALESCE(ss.price, 0.0))
                FROM Service_Scheduling ss
                WHERE ss.scheduling_id = s.id AND ss.charged = 1
            ), 0.0) AS total_charged,
            (SELECT COUNT(*) FROM Payment_Item pi WHERE pi.scheduling_id = s.id) AS paid_count
        FROM Scheduling s
        WHERE s.id = $1",
    )
    .bind(scheduling_id)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|(status, total, paid_count)| (total, paid_count > 0, status)))
}

pub async fn insert_payment_with_items(
    owner_id: Option<&str>,
    subtotal: f64,
    discount: f64,
    net_value: f64,
    payment_type: &str,
    date: &str,
    notes: Option<&str>,
    resolved_items: &[(String, Option<i64>, Option<i64>, f64)],
) -> Result<i64, sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    let result = sqlx::query(
        "INSERT INTO Payment (value, subtotal, discount, type, date, owner_id, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(net_value)
    .bind(subtotal)
    .bind(discount)
    .bind(payment_type)
    .bind(date)
    .bind(owner_id)
    .bind(notes)
    .execute(&mut *tx)
    .await?;

    let payment_id = result.last_insert_rowid();

    for (item_type, package_id, scheduling_id, amount) in resolved_items {
        sqlx::query(
            "INSERT INTO Payment_Item (payment_id, item_type, package_id, scheduling_id, amount)
             VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(payment_id)
        .bind(item_type)
        .bind(package_id)
        .bind(scheduling_id)
        .bind(amount)
        .execute(&mut *tx)
        .await?;

        if let Some(sid) = scheduling_id {
            sqlx::query("UPDATE Scheduling SET payment_status = 'paid' WHERE id = $1")
                .bind(sid)
                .execute(&mut *tx)
                .await?;
        }
    }

    tx.commit().await?;
    Ok(payment_id)
}

pub async fn delete_payment_and_reopen_items(payment_id: i64) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    let scheduling_ids: Vec<(i64,)> = sqlx::query_as(
        "SELECT scheduling_id FROM Payment_Item WHERE payment_id = $1 AND scheduling_id IS NOT NULL",
    )
    .bind(payment_id)
    .fetch_all(&mut *tx)
    .await?;

    sqlx::query("DELETE FROM Payment_Item WHERE payment_id = $1")
        .bind(payment_id)
        .execute(&mut *tx)
        .await?;

    sqlx::query("DELETE FROM Payment WHERE id = $1")
        .bind(payment_id)
        .execute(&mut *tx)
        .await?;

    for (sid,) in scheduling_ids {
        let total: (f64,) = sqlx::query_as(
            "SELECT COALESCE(SUM(COALESCE(price, 0.0)), 0.0)
             FROM Service_Scheduling
             WHERE scheduling_id = $1 AND charged = 1",
        )
        .bind(sid)
        .fetch_one(&mut *tx)
        .await?;

        let next_status = if total.0 > 0.0001 {
            "pending"
        } else {
            "included"
        };

        sqlx::query("UPDATE Scheduling SET payment_status = $1 WHERE id = $2")
            .bind(next_status)
            .bind(sid)
            .execute(&mut *tx)
            .await?;
    }

    tx.commit().await?;
    Ok(())
}
