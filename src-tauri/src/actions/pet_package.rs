use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    actions::ApiResponse,
    domain::pet_package::{
        dto::{CreatePetPackageDto, UpdatePetPackageDto},
        service,
    },
};

#[derive(Deserialize)]
#[serde(tag = "action", content = "params")]
pub enum PackageAction {
    Create(CreatePetPackageDto),
    Update(UpdatePetPackageDto),
    Delete {
        id: i64,
    },
    Complete {
        id: i64,
    },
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
        PackageAction::Delete { id } => json!(service::delete_package(id).await?),
        PackageAction::Complete { id } => json!(service::complete_package(id).await?),
        PackageAction::ListByPet { dog_id } => json!(service::list_packages_by_dog(&dog_id).await?),
        PackageAction::ListPetsByModel {
            model_id,
            include_completed,
        } => json!(service::list_pets_by_model(model_id, include_completed).await?),
    };

    Ok(response)
}
