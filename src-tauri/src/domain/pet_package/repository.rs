use crate::{
    domain::pet_package::model::{PackagePetRow, PackageRow},
    infrastructure::db,
};

pub async fn get_package_by_id(id: i64) -> Result<PackageRow, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, PackageRow>(
        "SELECT
            p.id,
            p.status,
            p.model_id,
            p.dog_id,
            p.payment_id,
            p.price,
            p.start_date,
            p.end_date,
            p.register_date,
            p.update_date,
            pm.name AS model_name,
            pm.base_price AS model_base_price,
            pm.status AS model_status
        FROM Package p
        JOIN PackageModel pm ON pm.id = p.model_id
        WHERE p.id = $1",
    )
    .bind(id)
    .fetch_one(pool)
    .await
}

pub async fn get_active_package_by_dog(dog_id: &str) -> Result<Option<PackageRow>, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, PackageRow>(
        "SELECT
            p.id,
            p.status,
            p.model_id,
            p.dog_id,
            p.payment_id,
            p.price,
            p.start_date,
            p.end_date,
            p.register_date,
            p.update_date,
            pm.name AS model_name,
            pm.base_price AS model_base_price,
            pm.status AS model_status
        FROM Package p
        JOIN PackageModel pm ON pm.id = p.model_id
        WHERE p.dog_id = $1 AND p.status = 'in-progress'
        LIMIT 1",
    )
    .bind(dog_id)
    .fetch_optional(pool)
    .await
}

pub async fn list_packages_by_dog(dog_id: &str) -> Result<Vec<PackageRow>, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, PackageRow>(
        "SELECT
            p.id,
            p.status,
            p.model_id,
            p.dog_id,
            p.payment_id,
            p.price,
            p.start_date,
            p.end_date,
            p.register_date,
            p.update_date,
            pm.name AS model_name,
            pm.base_price AS model_base_price,
            pm.status AS model_status
        FROM Package p
        JOIN PackageModel pm ON pm.id = p.model_id
        WHERE p.dog_id = $1
        ORDER BY
            CASE WHEN p.status = 'in-progress' THEN 0 ELSE 1 END,
            COALESCE(p.end_date, p.start_date, p.register_date) DESC,
            p.id DESC",
    )
    .bind(dog_id)
    .fetch_all(pool)
    .await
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
    price: f64,
    replace_active: bool,
) -> Result<i64, sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    if replace_active {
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
        "INSERT INTO Package (status, model_id, dog_id, price)
         VALUES ('in-progress', $1, $2, $3)",
    )
    .bind(model_id)
    .bind(dog_id)
    .bind(price)
    .execute(&mut *tx)
    .await?;

    let id = result.last_insert_rowid();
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

pub async fn complete_package(id: i64) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query(
        "UPDATE Package
         SET status = 'completed',
             end_date = COALESCE(end_date, CURRENT_TIMESTAMP)
         WHERE id = $1",
    )
    .bind(id)
    .execute(pool)
    .await?;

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
