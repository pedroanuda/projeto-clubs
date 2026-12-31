use crate::{
    domain::package_model::{
        dto::PackageModelServiceDto,
        model::{PackageModel, PackageModelServiceRow},
    },
    infrastructure::db,
};

pub async fn list_package_models(
    include_archived: bool,
    search: Option<&str>,
) -> Result<Vec<PackageModel>, sqlx::Error> {
    let pool = db::get_pool();

    let mut query = String::from(
        "SELECT id, name, base_price, cycle_type, visits_quota, status, register_date, update_date FROM PackageModel WHERE 1=1",
    );

    if !include_archived {
        query.push_str(" AND status = 'active'");
    }

    let search_trimmed = search.map(str::trim).filter(|s| !s.is_empty());
    if search_trimmed.is_some() {
        query.push_str(" AND name LIKE $1");
    }

    query.push_str(" ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, LOWER(name) ASC");

    let mut q = sqlx::query_as::<_, PackageModel>(&query);
    if let Some(term) = search_trimmed {
        q = q.bind(format!("%{term}%"));
    }

    q.fetch_all(pool).await
}

pub async fn get_all_package_model_services() -> Result<Vec<PackageModelServiceRow>, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, PackageModelServiceRow>(
        "SELECT
            pms.package_model_id,
            pms.service_id,
            pms.amount,
            pms.frequency,
            s.name AS service_name,
            s.icon AS service_icon,
            s.base_price AS service_base_price,
            s.status AS service_status
        FROM PackageModel_Service pms
        JOIN Service s ON s.id = pms.service_id
        ORDER BY LOWER(s.name) ASC",
    )
    .fetch_all(pool)
    .await
}

pub async fn get_package_model_by_id(id: i64) -> Result<PackageModel, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, PackageModel>(
        "SELECT id, name, base_price, cycle_type, visits_quota, status, register_date, update_date FROM PackageModel WHERE id = $1",
    )
    .bind(id)
    .fetch_one(pool)
    .await
}

pub async fn get_services_for_package_model(
    package_model_id: i64,
) -> Result<Vec<PackageModelServiceRow>, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, PackageModelServiceRow>(
        "SELECT
            pms.package_model_id,
            pms.service_id,
            pms.amount,
            pms.frequency,
            s.name AS service_name,
            s.icon AS service_icon,
            s.base_price AS service_base_price,
            s.status AS service_status
        FROM PackageModel_Service pms
        JOIN Service s ON s.id = pms.service_id
        WHERE pms.package_model_id = $1
        ORDER BY LOWER(s.name) ASC",
    )
    .bind(package_model_id)
    .fetch_all(pool)
    .await
}

pub async fn exists_package_model(id: i64) -> Result<bool, sqlx::Error> {
    let pool = db::get_pool();

    let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM PackageModel WHERE id = $1")
        .bind(id)
        .fetch_one(pool)
        .await?;

    Ok(count.0 > 0)
}

pub async fn insert_package_model(
    name: &str,
    base_price: f64,
    cycle_type: &str,
    visits_quota: Option<i64>,
    services: &[PackageModelServiceDto],
) -> Result<i64, sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    let result = sqlx::query(
        "INSERT INTO PackageModel (name, base_price, cycle_type, visits_quota, status)
         VALUES ($1, $2, $3, $4, 'active')",
    )
    .bind(name)
    .bind(base_price)
    .bind(cycle_type)
    .bind(visits_quota)
    .execute(&mut *tx)
    .await?;

    let model_id = result.last_insert_rowid();

    for item in services {
        sqlx::query(
            "INSERT INTO PackageModel_Service (package_model_id, service_id, frequency, amount)
             VALUES ($1, $2, $3, $4)",
        )
        .bind(model_id)
        .bind(item.service_id)
        .bind(&item.frequency)
        .bind(item.amount)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(model_id)
}

pub async fn update_package_model(
    id: i64,
    name: &str,
    base_price: f64,
    cycle_type: &str,
    visits_quota: Option<i64>,
    services: &[PackageModelServiceDto],
) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();
    let mut tx = pool.begin().await?;

    sqlx::query(
        "UPDATE PackageModel
         SET name = $1, base_price = $2, cycle_type = $3, visits_quota = $4
         WHERE id = $5",
    )
    .bind(name)
    .bind(base_price)
    .bind(cycle_type)
    .bind(visits_quota)
    .bind(id)
    .execute(&mut *tx)
    .await?;

    sqlx::query("DELETE FROM PackageModel_Service WHERE package_model_id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;

    for item in services {
        sqlx::query(
            "INSERT INTO PackageModel_Service (package_model_id, service_id, frequency, amount)
             VALUES ($1, $2, $3, $4)",
        )
        .bind(id)
        .bind(item.service_id)
        .bind(&item.frequency)
        .bind(item.amount)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(())
}

pub async fn set_package_model_status(id: i64, status: &str) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query("UPDATE PackageModel SET status = $1 WHERE id = $2")
        .bind(status)
        .bind(id)
        .execute(pool)
        .await?;

    Ok(())
}

pub async fn delete_package_model(id: i64) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query("DELETE FROM PackageModel WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;

    Ok(())
}

pub async fn is_package_model_in_use(id: i64) -> Result<bool, sqlx::Error> {
    let pool = db::get_pool();

    let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM Package WHERE model_id = $1")
        .bind(id)
        .fetch_one(pool)
        .await?;

    Ok(count.0 > 0)
}
