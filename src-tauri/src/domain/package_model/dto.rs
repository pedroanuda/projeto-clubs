use serde::{Deserialize, Serialize};

use crate::domain::package_model::model::{PackageModel, PackageModelServiceRow};

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PackageModelServiceDto {
    pub service_id: i64,
    pub amount: i64,
    pub frequency: String,
    pub name: Option<String>,
    pub icon: Option<String>,
    pub base_price: Option<f64>,
    pub service_status: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PackageModelDto {
    pub id: Option<i64>,
    pub name: String,
    pub base_price: f64,
    pub cycle_type: Option<String>,
    pub visits_quota: Option<i64>,
    pub status: Option<String>,
    pub register_date: Option<String>,
    pub update_date: Option<String>,
    pub services: Vec<PackageModelServiceDto>,
}

impl From<PackageModelServiceRow> for PackageModelServiceDto {
    fn from(row: PackageModelServiceRow) -> Self {
        PackageModelServiceDto {
            service_id: row.service_id,
            amount: row.amount.unwrap_or(1),
            frequency: row.frequency.unwrap_or_else(|| "monthly".to_string()),
            name: row.service_name,
            icon: row.service_icon,
            base_price: row.service_base_price,
            service_status: Some(row.service_status),
        }
    }
}

impl PackageModelDto {
    pub fn from_parts(model: PackageModel, services: Vec<PackageModelServiceDto>) -> Self {
        PackageModelDto {
            id: Some(model.id),
            name: model.name.unwrap_or_default(),
            base_price: model.base_price.unwrap_or(0.0),
            cycle_type: Some(model.cycle_type),
            visits_quota: model.visits_quota,
            status: Some(model.status),
            register_date: model.register_date,
            update_date: model.update_date,
            services,
        }
    }
}
