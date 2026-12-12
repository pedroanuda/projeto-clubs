#[derive(sqlx::FromRow, Debug, Clone)]
pub struct PaymentRow {
    pub id: i64,
    pub value: Option<f64>,
    pub subtotal: Option<f64>,
    pub discount: f64,
    pub r#type: Option<String>,
    pub date: Option<String>,
    pub owner_id: Option<String>,
    pub owner_name: Option<String>,
    pub notes: Option<String>,
    pub items_count: i64,
}

#[derive(sqlx::FromRow, Debug, Clone)]
pub struct PaymentItemDetailRow {
    pub id: i64,
    pub item_type: String,
    pub package_id: Option<i64>,
    pub scheduling_id: Option<i64>,
    pub amount: f64,
    pub dog_id: String,
    pub dog_name: String,
    pub description: String,
    pub item_date: Option<String>,
}

#[derive(sqlx::FromRow, Debug, Clone)]
pub struct PendingPackageRow {
    pub package_id: i64,
    pub dog_id: String,
    pub dog_name: String,
    pub model_name: Option<String>,
    pub cycle_type: String,
    pub price: Option<f64>,
    pub model_base_price: Option<f64>,
    pub start_date: Option<String>,
    pub cycle_end_date: Option<String>,
    pub consumed_count: i64,
}

#[derive(sqlx::FromRow, Debug, Clone)]
pub struct PendingSchedulingRow {
    pub scheduling_id: i64,
    pub dog_id: String,
    pub dog_name: String,
    pub date: String,
    pub total_charged: f64,
    pub services_summary: Option<String>,
}
