use std::collections::{HashMap, HashSet};

use crate::{
    actions::ApiResponse,
    domain::{
        catalog_service::{dto::DeleteOutcome, service::decide_delete_outcome},
        package_model::{
            dto::{PackageModelDto, PackageModelServiceDto},
            repository,
        },
    },
};

pub fn resolve_cycle_config(dto: &PackageModelDto) -> Result<(String, Option<i64>), String> {
    let cycle_type = dto
        .cycle_type
        .as_deref()
        .unwrap_or("monthly")
        .trim()
        .to_string();

    if cycle_type != "monthly" && cycle_type != "visits" {
        return Err("Perfil de ciclo inválido. Use 'monthly' ou 'visits'.".to_string());
    }

    if cycle_type == "visits" {
        let quota = dto.visits_quota.unwrap_or_else(|| {
            dto.services
                .iter()
                .map(|s| s.amount)
                .max()
                .unwrap_or(1)
        });
        if quota < 1 {
            return Err("A cota de vindas do ciclo deve ser pelo menos 1.".to_string());
        }
        Ok((cycle_type, Some(quota)))
    } else {
        Ok((cycle_type, None))
    }
}

pub fn validate_package_model(dto: &PackageModelDto) -> Result<(), String> {
    if dto.name.trim().is_empty() {
        return Err("O nome do pacote é obrigatório.".to_string());
    }

    if !dto.base_price.is_finite() || dto.base_price < 0.0 {
        return Err("O preço do pacote deve ser maior ou igual a zero.".to_string());
    }

    if dto.services.is_empty() {
        return Err("Inclua pelo menos um serviço no pacote.".to_string());
    }

    let (cycle_type, _) = resolve_cycle_config(dto)?;

    let mut seen_ids = HashSet::new();
    for item in &dto.services {
        if !seen_ids.insert(item.service_id) {
            return Err("Um mesmo serviço não pode ser incluído mais de uma vez.".to_string());
        }

        if item.amount < 1 {
            return Err("A quantidade de cada serviço deve ser pelo menos 1.".to_string());
        }

        if cycle_type == "visits" {
            if item.frequency != "cycle" && item.frequency != "monthly" {
                return Err(
                    "Em pacotes por vindas, use frequência 'cycle' para os serviços.".to_string(),
                );
            }
        } else if item.frequency != "monthly" && item.frequency != "weekly" {
            return Err("Frequência inválida. Use 'monthly' ou 'weekly'.".to_string());
        }
    }

    Ok(())
}

pub async fn list_package_models(
    include_archived: Option<bool>,
    search: Option<String>,
) -> Result<ApiResponse<Vec<PackageModelDto>>, ApiResponse> {
    let models =
        repository::list_package_models(include_archived.unwrap_or(false), search.as_deref())
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let rows = repository::get_all_package_model_services()
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let mut grouped: HashMap<i64, Vec<PackageModelServiceDto>> = HashMap::new();
    for row in rows {
        let model_id = row.package_model_id;
        grouped
            .entry(model_id)
            .or_default()
            .push(PackageModelServiceDto::from(row));
    }

    let dtos: Vec<PackageModelDto> = models
        .into_iter()
        .map(|m| {
            let items = grouped.remove(&m.id).unwrap_or_default();
            PackageModelDto::from_parts(m, items)
        })
        .collect();

    Ok(ApiResponse::success(dtos))
}

pub async fn get_package_model(id: i64) -> Result<ApiResponse<PackageModelDto>, ApiResponse> {
    let model = repository::get_package_model_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Modelo de pacote não encontrado."))?;

    let items = repository::get_services_for_package_model(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?
        .into_iter()
        .map(PackageModelServiceDto::from)
        .collect();

    Ok(ApiResponse::success(PackageModelDto::from_parts(
        model, items,
    )))
}

pub async fn register_package_model(
    dto: &PackageModelDto,
) -> Result<ApiResponse<i64>, ApiResponse> {
    validate_package_model(dto).map_err(|msg| ApiResponse::error(&msg))?;
    let (cycle_type, visits_quota) =
        resolve_cycle_config(dto).map_err(|msg| ApiResponse::error(&msg))?;

    let normalized_services: Vec<PackageModelServiceDto> = dto
        .services
        .iter()
        .cloned()
        .map(|mut s| {
            if cycle_type == "visits" {
                s.frequency = "cycle".to_string();
            }
            s
        })
        .collect();

    let id = repository::insert_package_model(
        dto.name.trim(),
        dto.base_price,
        &cycle_type,
        visits_quota,
        &normalized_services,
    )
    .await
    .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(id))
}

pub async fn update_package_model(dto: &PackageModelDto) -> Result<ApiResponse, ApiResponse> {
    validate_package_model(dto).map_err(|msg| ApiResponse::error(&msg))?;
    let (cycle_type, visits_quota) =
        resolve_cycle_config(dto).map_err(|msg| ApiResponse::error(&msg))?;

    let id = dto
        .id
        .ok_or_else(|| ApiResponse::error("ID do pacote é obrigatório para atualização."))?;

    let exists = repository::exists_package_model(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if !exists {
        return Err(ApiResponse::error(
            "Não é possível atualizar um pacote que não existe.",
        ));
    }

    let normalized_services: Vec<PackageModelServiceDto> = dto
        .services
        .iter()
        .cloned()
        .map(|mut s| {
            if cycle_type == "visits" {
                s.frequency = "cycle".to_string();
            }
            s
        })
        .collect();

    repository::update_package_model(
        id,
        dto.name.trim(),
        dto.base_price,
        &cycle_type,
        visits_quota,
        &normalized_services,
    )
    .await
    .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

pub async fn delete_package_model(id: i64) -> Result<ApiResponse<DeleteOutcome>, ApiResponse> {
    let exists = repository::exists_package_model(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if !exists {
        return Err(ApiResponse::error(
            "Não é possível apagar um pacote que não existe.",
        ));
    }

    let in_use = repository::is_package_model_in_use(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let outcome = decide_delete_outcome(in_use);

    if outcome.archived {
        repository::set_package_model_status(id, "archived")
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?;
    } else {
        repository::delete_package_model(id)
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?;
    }

    Ok(ApiResponse::success(outcome))
}

pub async fn restore_package_model(id: i64) -> Result<ApiResponse, ApiResponse> {
    let exists = repository::exists_package_model(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if !exists {
        return Err(ApiResponse::error("Modelo de pacote não encontrado."));
    }

    repository::set_package_model_status(id, "active")
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_item(service_id: i64) -> PackageModelServiceDto {
        PackageModelServiceDto {
            service_id,
            amount: 4,
            frequency: "monthly".to_string(),
            name: None,
            icon: None,
            base_price: None,
            service_status: None,
        }
    }

    fn sample_package() -> PackageModelDto {
        PackageModelDto {
            id: None,
            name: "Mensal Básico".to_string(),
            base_price: 200.0,
            cycle_type: Some("monthly".to_string()),
            visits_quota: None,
            status: None,
            register_date: None,
            update_date: None,
            services: vec![sample_item(1)],
        }
    }

    #[test]
    fn validates_visits_package() {
        let mut p = sample_package();
        p.cycle_type = Some("visits".to_string());
        p.visits_quota = Some(4);
        p.services[0].frequency = "cycle".to_string();
        assert!(validate_package_model(&p).is_ok());

        p.visits_quota = Some(0);
        assert!(validate_package_model(&p).is_err());
    }

    #[test]
    fn validates_valid_package() {
        assert!(validate_package_model(&sample_package()).is_ok());
    }

    #[test]
    fn rejects_empty_services() {
        let mut p = sample_package();
        p.services.clear();
        assert!(validate_package_model(&p).is_err());
    }

    #[test]
    fn rejects_duplicate_service() {
        let mut p = sample_package();
        p.services.push(sample_item(1));
        assert!(validate_package_model(&p).is_err());
    }

    #[test]
    fn rejects_invalid_frequency_and_amount() {
        let mut p = sample_package();
        p.services[0].frequency = "daily".to_string();
        assert!(validate_package_model(&p).is_err());

        p.services[0].frequency = "weekly".to_string();
        p.services[0].amount = 0;
        assert!(validate_package_model(&p).is_err());
    }
}
