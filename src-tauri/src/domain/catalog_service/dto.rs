use serde::{Deserialize, Serialize};

use crate::domain::catalog_service::model::CatalogService;

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct ServiceDto {
    pub id: Option<i64>,
    pub name: String,
    pub icon: Option<String>,
    pub base_price: f64,
    pub status: Option<String>,
    pub register_date: Option<String>,
    pub update_date: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Clone, PartialEq, Eq)]
pub struct DeleteOutcome {
    pub archived: bool,
}

impl From<CatalogService> for ServiceDto {
    fn from(s: CatalogService) -> Self {
        ServiceDto {
            id: Some(s.id),
            name: s.name.unwrap_or_default(),
            icon: s.icon,
            base_price: s.base_price.unwrap_or(0.0),
            status: Some(s.status),
            register_date: s.register_date,
            update_date: s.update_date,
        }
    }
}
