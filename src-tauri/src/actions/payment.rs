use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    actions::ApiResponse,
    domain::payment::{dto::CreatePaymentDto, service},
};

#[derive(Deserialize)]
#[serde(tag = "action", content = "params")]
pub enum PaymentAction {
    ListPendingByOwner {
        owner_id: Option<String>,
        dog_id: Option<String>,
        today: String,
    },
    Create(CreatePaymentDto),
    Get {
        id: i64,
    },
    Delete {
        id: i64,
    },
}

pub async fn handle(action: PaymentAction) -> Result<Value, ApiResponse> {
    let response = match action {
        PaymentAction::ListPendingByOwner {
            owner_id,
            dog_id,
            today,
        } => json!(service::list_pending_by_owner(owner_id, dog_id, today).await?),
        PaymentAction::Create(dto) => json!(service::create_payment(&dto).await?),
        PaymentAction::Get { id } => json!(service::get_payment(id).await?),
        PaymentAction::Delete { id } => json!(service::delete_payment(id).await?),
    };

    Ok(response)
}
