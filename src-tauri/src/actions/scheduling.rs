use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    actions::ApiResponse,
    domain::scheduling::{
        dto::{CreateSchedulingDto, SaveRecurrenceDto, SchedulingServiceInput},
        recurrence, service,
    },
};

#[derive(Deserialize)]
#[serde(tag = "action", content = "params")]
pub enum SchedulingAction {
    ListByDate {
        date: String,
    },
    SummaryByRange {
        from: String,
        to: String,
    },
    ListByPet {
        dog_id: String,
        from: Option<String>,
        to: Option<String>,
    },
    ListByPackage {
        package_id: i64,
    },
    Get {
        id: i64,
    },
    Create(CreateSchedulingDto),
    Reschedule {
        id: i64,
        date: String,
        time: Option<String>,
    },
    SetStatus {
        id: i64,
        status: String,
        reason: Option<String>,
    },
    SetStatusBulk {
        ids: Vec<i64>,
        status: String,
    },
    UpdateServices {
        id: i64,
        services: Vec<SchedulingServiceInput>,
    },
    UpdateObservations {
        id: i64,
        observations: Option<String>,
    },
    Delete {
        id: i64,
    },
    GetRecurrence {
        package_id: i64,
    },
    PreviewRecurrence(SaveRecurrenceDto),
    SaveRecurrence(SaveRecurrenceDto),
    StopRecurrence {
        package_id: i64,
        effective_from: String,
    },
}

pub async fn handle(action: SchedulingAction) -> Result<Value, ApiResponse> {
    let response = match action {
        SchedulingAction::ListByDate { date } => json!(service::list_by_date(date).await?),
        SchedulingAction::SummaryByRange { from, to } => {
            json!(service::summary_by_range(from, to).await?)
        }
        SchedulingAction::ListByPet { dog_id, from, to } => {
            json!(service::list_by_pet(dog_id, from, to).await?)
        }
        SchedulingAction::ListByPackage { package_id } => {
            json!(service::list_by_package(package_id).await?)
        }
        SchedulingAction::Get { id } => json!(service::get_scheduling(id).await?),
        SchedulingAction::Create(dto) => json!(service::create_scheduling(&dto).await?),
        SchedulingAction::Reschedule { id, date, time } => {
            json!(service::reschedule(id, date, time).await?)
        }
        SchedulingAction::SetStatus { id, status, reason } => {
            json!(service::set_status(id, status, reason).await?)
        }
        SchedulingAction::SetStatusBulk { ids, status } => {
            json!(service::set_status_bulk(ids, status).await?)
        }
        SchedulingAction::UpdateServices { id, services } => {
            json!(service::update_services(id, services).await?)
        }
        SchedulingAction::UpdateObservations { id, observations } => {
            json!(service::update_observations(id, observations).await?)
        }
        SchedulingAction::Delete { id } => json!(service::delete_scheduling(id).await?),
        SchedulingAction::GetRecurrence { package_id } => {
            json!(recurrence::get_recurrence(package_id).await?)
        }
        SchedulingAction::PreviewRecurrence(dto) => json!(recurrence::preview_recurrence(&dto).await?),
        SchedulingAction::SaveRecurrence(dto) => json!(recurrence::save_recurrence(&dto).await?),
        SchedulingAction::StopRecurrence {
            package_id,
            effective_from,
        } => json!(recurrence::stop_recurrence(package_id, effective_from).await?),
    };

    Ok(response)
}
