use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    actions::ApiResponse,
    domain::pet_package::{
        dto::{
            CreatePetPackageDto, RenewPackageDto, UpdatePetPackageCycleDto, UpdatePetPackageDto,
        },
        service,
    },
};

#[derive(Deserialize)]
#[serde(tag = "action", content = "params")]
pub enum PackageAction {
    Create(CreatePetPackageDto),
    Update(UpdatePetPackageDto),
    UpdateCycle(UpdatePetPackageCycleDto),
    Delete {
        id: i64,
    },
    Complete {
        id: i64,
        today: Option<String>,
    },
    CountFutureOpen {
        id: i64,
        today: String,
    },
    PreviewRenew(RenewPackageDto),
    Renew(RenewPackageDto),
    ListByPet {
        dog_id: String,
    },
    ListPetsByModel {
        model_id: i64,
        include_completed: Option<bool>,
    },
}

pub async fn handle(action: PackageAction) -> Result<Value, ApiResponse> {
    let response = match action {
        PackageAction::Create(dto) => json!(service::assign_package(&dto).await?),
        PackageAction::Update(dto) => json!(service::update_package(&dto).await?),
        PackageAction::UpdateCycle(dto) => json!(service::update_package_cycle(&dto).await?),
        PackageAction::Delete { id } => json!(service::delete_package(id).await?),
        PackageAction::Complete { id, today } => json!(service::complete_package(id, today).await?),
        PackageAction::CountFutureOpen { id, today } => {
            json!(service::count_future_open(id, today).await?)
        }
        PackageAction::PreviewRenew(dto) => json!(service::preview_renew(&dto).await?),
        PackageAction::Renew(dto) => json!(service::renew_package(&dto).await?),
        PackageAction::ListByPet { dog_id } => json!(service::list_packages_by_dog(&dog_id).await?),
        PackageAction::ListPetsByModel {
            model_id,
            include_completed,
        } => json!(service::list_pets_by_model(model_id, include_completed).await?),
    };

    Ok(response)
}
