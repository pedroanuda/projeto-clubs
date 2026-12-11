use serde::{Deserialize, Serialize};

use crate::domain::{
    package_model::dto::PackageModelServiceDto,
    pet_package::model::{PackagePetRow, PackageRow},
};

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PetPackageDto {
    pub id: i64,
    pub status: String,
    pub model_id: i64,
    pub dog_id: String,
    pub payment_id: Option<i64>,
    pub price: f64,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub register_date: Option<String>,
    pub update_date: Option<String>,
    pub model_name: String,
    pub model_base_price: f64,
    pub model_status: String,
    pub services: Vec<PackageModelServiceDto>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct CreatePetPackageDto {
    pub dog_id: String,
    pub model_id: i64,
    pub price: Option<f64>,
    pub replace_active: Option<bool>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct UpdatePetPackageDto {
    pub id: i64,
    pub price: f64,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct LinkedPetPackageDto {
    pub package_id: i64,
    pub package_status: String,
    pub price: f64,
    pub start_date: Option<String>,
    pub dog_id: String,
    pub dog_name: String,
    pub dog_status: String,
    pub dog_picture_path: Option<String>,
    pub breed_name: String,
    pub owners_names: Vec<String>,
}

impl PetPackageDto {
    pub fn from_parts(row: PackageRow, services: Vec<PackageModelServiceDto>) -> Self {
        let model_base_price = row.model_base_price.unwrap_or(0.0);
        let price = row.price.unwrap_or(model_base_price);

        PetPackageDto {
            id: row.id,
            status: row.status,
            model_id: row.model_id,
            dog_id: row.dog_id,
            payment_id: row.payment_id,
            price,
            start_date: row.start_date,
            end_date: row.end_date,
            register_date: row.register_date,
            update_date: row.update_date,
            model_name: row.model_name.unwrap_or_default(),
            model_base_price,
            model_status: row.model_status,
            services,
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
