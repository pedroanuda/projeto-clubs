use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    actions::ApiResponse,
    domain::catalog_service::{dto::ServiceDto, service},
};

#[derive(Deserialize)]
#[serde(tag = "action", content = "params")]
pub enum ServiceAction {
    Create(ServiceDto),
    Update(ServiceDto),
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

pub async fn handle(action: ServiceAction) -> Result<Value, ApiResponse> {
    let response = match action {
        ServiceAction::Create(dto) => json!(service::register_service(&dto).await?),
        ServiceAction::Update(dto) => json!(service::update_service(&dto).await?),
        ServiceAction::Get { id } => json!(service::get_service(id).await?),
        ServiceAction::List {
            include_archived,
            search,
        } => json!(service::list_services(include_archived, search).await?),
        ServiceAction::Delete { id } => json!(service::delete_service(id).await?),
        ServiceAction::Restore { id } => json!(service::restore_service(id).await?),
    };

    Ok(response)
}
