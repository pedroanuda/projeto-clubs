use crate::{
    actions::ApiResponse,
    domain::catalog_service::{
        dto::{DeleteOutcome, ServiceDto},
        repository,
    },
};

pub fn validate_service(dto: &ServiceDto) -> Result<(), String> {
    if dto.name.trim().is_empty() {
        return Err("O nome do serviço é obrigatório.".to_string());
    }

    if !dto.base_price.is_finite() || dto.base_price < 0.0 {
        return Err("O preço do serviço deve ser maior ou igual a zero.".to_string());
    }

    Ok(())
}

pub fn decide_delete_outcome(in_use: bool) -> DeleteOutcome {
    DeleteOutcome { archived: in_use }
}

pub async fn list_services(
    include_archived: Option<bool>,
    search: Option<String>,
) -> Result<ApiResponse<Vec<ServiceDto>>, ApiResponse> {
    let services: Vec<ServiceDto> =
        repository::list_services(include_archived.unwrap_or(false), search.as_deref())
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?
        .into_iter()
        .map(ServiceDto::from)
        .collect();

    Ok(ApiResponse::success(services))
}

pub async fn get_service(id: i64) -> Result<ApiResponse<ServiceDto>, ApiResponse> {
    let service = repository::get_service_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Serviço não encontrado."))?;

    Ok(ApiResponse::success(ServiceDto::from(service)))
}

pub async fn register_service(dto: &ServiceDto) -> Result<ApiResponse<i64>, ApiResponse> {
    validate_service(dto).map_err(|msg| ApiResponse::error(&msg))?;

    let name = dto.name.trim();
    let icon = dto
        .icon
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let id = repository::insert_service(name, icon, dto.base_price)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(id))
}

pub async fn update_service(dto: &ServiceDto) -> Result<ApiResponse, ApiResponse> {
    validate_service(dto).map_err(|msg| ApiResponse::error(&msg))?;

    let id = dto
        .id
        .ok_or_else(|| ApiResponse::error("ID do serviço é obrigatório para atualização."))?;

    let exists = repository::exists_service(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if !exists {
        return Err(ApiResponse::error(
            "Não é possível atualizar um serviço que não existe.",
        ));
    }

    let name = dto.name.trim();
    let icon = dto
        .icon
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    repository::update_service(id, name, icon, dto.base_price)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

pub async fn delete_service(id: i64) -> Result<ApiResponse<DeleteOutcome>, ApiResponse> {
    let exists = repository::exists_service(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if !exists {
        return Err(ApiResponse::error(
            "Não é possível apagar um serviço que não existe.",
        ));
    }

    let in_use = repository::is_service_in_use(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let outcome = decide_delete_outcome(in_use);

    if outcome.archived {
        repository::set_service_status(id, "archived")
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?;
    } else {
        repository::delete_service(id)
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?;
    }

    Ok(ApiResponse::success(outcome))
}

pub async fn restore_service(id: i64) -> Result<ApiResponse, ApiResponse> {
    let exists = repository::exists_service(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if !exists {
        return Err(ApiResponse::error("Serviço não encontrado."));
    }

    repository::set_service_status(id, "active")
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_service() -> ServiceDto {
        ServiceDto {
            id: None,
            name: "Banho".to_string(),
            icon: Some("shower".to_string()),
            base_price: 50.0,
            status: None,
            register_date: None,
            update_date: None,
        }
    }

    #[test]
    fn validates_valid_service() {
        assert!(validate_service(&sample_service()).is_ok());
    }

    #[test]
    fn rejects_empty_service_name() {
        let mut s = sample_service();
        s.name = "   ".to_string();
        assert!(validate_service(&s).is_err());
    }

    #[test]
    fn rejects_negative_or_nan_price() {
        let mut s = sample_service();
        s.base_price = -1.0;
        assert!(validate_service(&s).is_err());

        s.base_price = f64::NAN;
        assert!(validate_service(&s).is_err());
    }

    #[test]
    fn delete_outcome_archives_when_in_use() {
        assert_eq!(decide_delete_outcome(true), DeleteOutcome { archived: true });
        assert_eq!(
            decide_delete_outcome(false),
            DeleteOutcome { archived: false }
        );
    }
}
