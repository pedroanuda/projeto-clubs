use crate::{domain::catalog_service::model::CatalogService, infrastructure::db};

pub async fn list_services(
    include_archived: bool,
    search: Option<&str>,
) -> Result<Vec<CatalogService>, sqlx::Error> {
    let pool = db::get_pool();

    let mut query = String::from(
        "SELECT id, name, icon, base_price, status, register_date, update_date FROM Service WHERE 1=1",
    );

    if !include_archived {
        query.push_str(" AND status = 'active'");
    }

    let search_trimmed = search.map(str::trim).filter(|s| !s.is_empty());
    if search_trimmed.is_some() {
        query.push_str(" AND name LIKE $1");
    }

    query.push_str(" ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, LOWER(name) ASC");

    let mut q = sqlx::query_as::<_, CatalogService>(&query);
    if let Some(term) = search_trimmed {
        q = q.bind(format!("%{term}%"));
    }

    q.fetch_all(pool).await
}

pub async fn get_service_by_id(id: i64) -> Result<CatalogService, sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query_as::<_, CatalogService>(
        "SELECT id, name, icon, base_price, status, register_date, update_date FROM Service WHERE id = $1",
    )
    .bind(id)
    .fetch_one(pool)
    .await
}

pub async fn exists_service(id: i64) -> Result<bool, sqlx::Error> {
    let pool = db::get_pool();

    let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM Service WHERE id = $1")
        .bind(id)
        .fetch_one(pool)
        .await?;

    Ok(count.0 > 0)
}

pub async fn insert_service(
    name: &str,
    icon: Option<&str>,
    base_price: f64,
) -> Result<i64, sqlx::Error> {
    let pool = db::get_pool();

    let result = sqlx::query(
        "INSERT INTO Service (name, icon, base_price, status) VALUES ($1, $2, $3, 'active')",
    )
    .bind(name)
    .bind(icon)
    .bind(base_price)
    .execute(pool)
    .await?;

    Ok(result.last_insert_rowid())
}

pub async fn update_service(
    id: i64,
    name: &str,
    icon: Option<&str>,
    base_price: f64,
) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query("UPDATE Service SET name = $1, icon = $2, base_price = $3 WHERE id = $4")
        .bind(name)
        .bind(icon)
        .bind(base_price)
        .bind(id)
        .execute(pool)
        .await?;

    Ok(())
}

pub async fn set_service_status(id: i64, status: &str) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query("UPDATE Service SET status = $1 WHERE id = $2")
        .bind(status)
        .bind(id)
        .execute(pool)
        .await?;

    Ok(())
}

pub async fn delete_service(id: i64) -> Result<(), sqlx::Error> {
    let pool = db::get_pool();

    sqlx::query("DELETE FROM Service WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;

    Ok(())
}

pub async fn is_service_in_use(id: i64) -> Result<bool, sqlx::Error> {
    let pool = db::get_pool();

    let in_packages: (i64,) =
        sqlx::query_as("SELECT COUNT(*) FROM PackageModel_Service WHERE service_id = $1")
            .bind(id)
            .fetch_one(pool)
            .await?;

    if in_packages.0 > 0 {
        return Ok(true);
    }

    let in_schedulings: (i64,) =
        sqlx::query_as("SELECT COUNT(*) FROM Service_Scheduling WHERE service_id = $1")
            .bind(id)
            .fetch_one(pool)
            .await?;

    Ok(in_schedulings.0 > 0)
}
