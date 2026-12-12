use serde::{Deserialize, Serialize};

use crate::domain::{
    package_model::dto::PackageModelServiceDto,
    payment::dto::PaymentSummaryDto,
    pet_package::model::{PackagePetRow, PackageRow, PackageServiceQuotaRow},
    scheduling::dto::RecurrenceDto,
};

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PackageServiceQuotaDto {
    pub service_id: i64,
    pub quota: i64,
    pub used: i64,
    pub name: Option<String>,
    pub icon: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PackageUsageDto {
    pub visits_quota: i64,
    pub booked: i64,
    pub consumed: i64,
    pub to_schedule: i64,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PetPackageDto {
    pub id: i64,
    pub status: String,
    pub cycle_type: String,
    pub model_id: i64,
    pub dog_id: String,
    pub payment_id: Option<i64>,
    pub payment: Option<PaymentSummaryDto>,
    pub price: f64,
    pub start_date: Option<String>,
    pub cycle_end_date: Option<String>,
    pub end_date: Option<String>,
    pub visits_quota: i64,
    pub renewed_from_id: Option<i64>,
    pub register_date: Option<String>,
    pub update_date: Option<String>,
    pub model_name: String,
    pub model_base_price: f64,
    pub model_status: String,
    pub services: Vec<PackageModelServiceDto>,
    pub service_quotas: Vec<PackageServiceQuotaDto>,
    pub usage: PackageUsageDto,
    pub recurrence: Option<RecurrenceDto>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct ServiceQuotaInput {
    pub service_id: i64,
    pub quota: i64,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct CreatePetPackageDto {
    pub dog_id: String,
    pub model_id: i64,
    pub price: Option<f64>,
    pub replace_active: Option<bool>,
    pub start_date: Option<String>,
    pub cycle_end_date: Option<String>,
    pub visits_quota: Option<i64>,
    pub service_quotas: Option<Vec<ServiceQuotaInput>>,
    pub today: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct UpdatePetPackageDto {
    pub id: i64,
    pub price: f64,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct UpdatePetPackageCycleDto {
    pub id: i64,
    pub cycle_end_date: Option<String>,
    pub visits_quota: i64,
    pub service_quotas: Option<Vec<ServiceQuotaInput>>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct RenewPackageDto {
    pub id: i64,
    pub start_date: Option<String>,
    pub keep_recurrence: bool,
    pub today: String,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct RenewPreviewDto {
    pub start_date: String,
    pub cycle_end_date: Option<String>,
    pub visits_quota: i64,
    pub cycle_type: String,
    pub has_recurrence: bool,
    pub future_open_to_remove: i64,
    pub next_dates: Vec<String>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct LinkedPetPackageDto {
    pub package_id: i64,
    pub package_status: String,
    pub cycle_type: String,
    pub price: f64,
    pub start_date: Option<String>,
    pub dog_id: String,
    pub dog_name: String,
    pub dog_status: String,
    pub dog_picture_path: Option<String>,
    pub breed_name: String,
    pub owners_names: Vec<String>,
}

impl From<PackageServiceQuotaRow> for PackageServiceQuotaDto {
    fn from(row: PackageServiceQuotaRow) -> Self {
        PackageServiceQuotaDto {
            service_id: row.service_id,
            quota: row.quota,
            used: row.used,
            name: row.service_name,
            icon: row.service_icon,
        }
    }
}

impl PetPackageDto {
    pub fn from_parts(
        row: PackageRow,
        services: Vec<PackageModelServiceDto>,
        service_quotas: Vec<PackageServiceQuotaDto>,
        booked: i64,
        consumed: i64,
        recurrence: Option<RecurrenceDto>,
        payment: Option<PaymentSummaryDto>,
    ) -> Self {
        let model_base_price = row.model_base_price.unwrap_or(0.0);
        let price = row.price.unwrap_or(model_base_price);
        let visits_quota = row.visits_quota.unwrap_or(1).max(1);
        let to_schedule = (visits_quota - booked).max(0);

        PetPackageDto {
            id: row.id,
            status: row.status,
            cycle_type: row.cycle_type,
            model_id: row.model_id,
            dog_id: row.dog_id,
            payment_id: payment.as_ref().map(|p| p.id).or(row.payment_id),
            payment,
            price,
            start_date: row.start_date,
            cycle_end_date: row.cycle_end_date,
            end_date: row.end_date,
            visits_quota,
            renewed_from_id: row.renewed_from_id,
            register_date: row.register_date,
            update_date: row.update_date,
            model_name: row.model_name.unwrap_or_default(),
            model_base_price,
            model_status: row.model_status,
            services,
            service_quotas,
            usage: PackageUsageDto {
                visits_quota,
                booked,
                consumed,
                to_schedule,
            },
            recurrence,
        }
    }
}

impl From<PackagePetRow> for LinkedPetPackageDto {
    fn from(row: PackagePetRow) -> Self {
        let price = row
            .package_price
            .unwrap_or_else(|| row.model_base_price.unwrap_or(0.0));
        let owners_names = row
            .owners_names
            .map(|s| {
                s.split("||")
                    .map(str::trim)
                    .filter(|name| !name.is_empty())
                    .map(String::from)
                    .collect()
            })
            .unwrap_or_default();

        LinkedPetPackageDto {
            package_id: row.package_id,
            package_status: row.package_status,
            cycle_type: row.cycle_type,
            price,
            start_date: row.start_date,
            dog_id: row.dog_id,
            dog_name: row.dog_name,
            dog_status: row.dog_status,
            dog_picture_path: row.dog_picture_path,
            breed_name: row.breed_name,
            owners_names,
        }
    }
}
