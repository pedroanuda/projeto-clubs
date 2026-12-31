#[derive(sqlx::FromRow, serde::Deserialize, serde::Serialize, Debug, Clone)]
pub struct PackageModel {
    pub id: i64,
    pub name: Option<String>,
    pub base_price: Option<f64>,
    pub cycle_type: String,
    pub visits_quota: Option<i64>,
    pub status: String,
    pub register_date: Option<String>,
    pub update_date: Option<String>,
}

#[derive(sqlx::FromRow, serde::Deserialize, serde::Serialize, Debug, Clone)]
pub struct PackageModelServiceRow {
    pub package_model_id: i64,
    pub service_id: i64,
    pub amount: Option<i64>,
    pub frequency: Option<String>,
    pub service_name: Option<String>,
    pub service_icon: Option<String>,
    pub service_base_price: Option<f64>,
    pub service_status: String,
}
