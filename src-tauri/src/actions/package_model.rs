use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    actions::ApiResponse,
    domain::package_model::{dto::PackageModelDto, service},
};

#[derive(Deserialize)]
#[serde(tag = "action", content = "params")]
pub enum PackageModelAction {
    Create(PackageModelDto),
    Update(PackageModelDto),
    Get {
        id: i64,
    },
    List {
        include_archived: Option<bool>,
        search: Option<String>,
    },
    Delete {
        id: i64,
    },
    Restore {
        id: i64,
    },
}

pub async fn handle(action: PackageModelAction) -> Result<Value, ApiResponse> {
    let response = match action {
        PackageModelAction::Create(dto) => json!(service::register_package_model(&dto).await?),
        PackageModelAction::Update(dto) => json!(service::update_package_model(&dto).await?),
        PackageModelAction::Get { id } => json!(service::get_package_model(id).await?),
        PackageModelAction::List {
            include_archived,
            search,
        } => json!(service::list_package_models(include_archived, search).await?),
        PackageModelAction::Delete { id } => json!(service::delete_package_model(id).await?),
        PackageModelAction::Restore { id } => json!(service::restore_package_model(id).await?),
    };

    Ok(response)
}
