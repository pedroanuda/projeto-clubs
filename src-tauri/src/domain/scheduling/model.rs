#[derive(sqlx::FromRow, Debug, Clone)]
pub struct SchedulingRow {
    pub id: i64,
    pub date: String,
    pub time: Option<String>,
    pub status: String,
    pub status_reason: Option<String>,
    pub observations: Option<String>,
    pub payment_status: String,
    pub recurrence_id: Option<i64>,
    pub package_id: Option<i64>,
    pub package_name: Option<String>,
    pub package_cycle_type: Option<String>,
    pub visits_quota: Option<i64>,
    pub package_paid: i64,
    pub dog_id: String,
    pub dog_name: String,
    pub dog_picture_path: Option<String>,
    pub breed_name: String,
    pub owner_id: Option<String>,
    pub owner_name: Option<String>,
    pub payment_id: Option<i64>,
    pub payment_value: Option<f64>,
    pub payment_subtotal: Option<f64>,
    pub payment_discount: Option<f64>,
    pub payment_type: Option<String>,
    pub payment_date: Option<String>,
    pub payment_notes: Option<String>,
    pub payment_items_count: Option<i64>,
    pub visit_index: Option<i64>,
}

#[derive(sqlx::FromRow, Debug, Clone)]
pub struct SchedulingServiceRow {
    pub scheduling_id: i64,
    pub service_id: i64,
    pub service_name: Option<String>,
    pub service_icon: Option<String>,
    pub price: Option<f64>,
    pub source: String,
    pub charged: i64,
}

#[derive(sqlx::FromRow, Debug, Clone)]
pub struct DaySummaryRow {
    pub date: String,
    pub total: i64,
    pub fulfilled: i64,
    pub pending_payment: i64,
}

#[derive(sqlx::FromRow, Debug, Clone)]
pub struct RecurrenceRow {
    pub id: i64,
    pub package_id: i64,
    pub interval_weeks: i64,
    pub weekdays: String,
    pub time: Option<String>,
    pub start_date: String,
    pub monthly_services_on: String,
    pub status: String,
}
