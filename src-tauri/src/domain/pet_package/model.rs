#[derive(sqlx::FromRow, serde::Deserialize, serde::Serialize, Debug, Clone)]
pub struct PackageRow {
    pub id: i64,
    pub status: String,
    pub model_id: i64,
    pub dog_id: String,
    pub payment_id: Option<i64>,
    pub price: Option<f64>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub register_date: Option<String>,
    pub update_date: Option<String>,
    pub model_name: Option<String>,
    pub model_base_price: Option<f64>,
    pub model_status: String,
}

#[derive(sqlx::FromRow, serde::Deserialize, serde::Serialize, Debug, Clone)]
pub struct PackagePetRow {
    pub package_id: i64,
    pub package_status: String,
    pub package_price: Option<f64>,
    pub model_base_price: Option<f64>,
    pub start_date: Option<String>,
    pub dog_id: String,
    pub dog_name: String,
    pub dog_status: String,
    pub dog_picture_path: Option<String>,
    pub breed_name: String,
    pub owners_names: Option<String>,
}
