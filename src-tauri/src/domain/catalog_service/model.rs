#[derive(sqlx::FromRow, serde::Deserialize, serde::Serialize, Debug, Clone)]
pub struct CatalogService {
    pub id: i64,
    pub name: Option<String>,
    pub icon: Option<String>,
    pub base_price: Option<f64>,
    pub status: String,
    pub register_date: Option<String>,
    pub update_date: Option<String>,
}
