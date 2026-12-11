use std::collections::HashMap;

use crate::{
    actions::ApiResponse,
    domain::{
        package_model::{dto::PackageModelServiceDto, repository as package_model_repository},
        pet::repository as pet_repository,
        pet_package::{
            dto::{
                CreatePetPackageDto, LinkedPetPackageDto, PetPackageDto, UpdatePetPackageDto,
            },
            repository,
        },
    },
};

pub fn validate_package_price(price: f64) -> Result<(), String> {
    if !price.is_finite() || price < 0.0 {
        return Err("O valor do pacote deve ser maior ou igual a zero.".to_string());
    }

    Ok(())
}

pub fn resolve_package_price(
    override_price: Option<f64>,
    model_base_price: Option<f64>,
) -> Result<f64, String> {
    let resolved = override_price.unwrap_or_else(|| model_base_price.unwrap_or(0.0));
    validate_package_price(resolved)?;
    Ok(resolved)
}

pub fn validate_model_assignable(status: &str) -> Result<(), String> {
    if status != "active" {
        return Err(
            "Não é possível vincular um modelo de pacote arquivado. Restaure o modelo primeiro."
                .to_string(),
        );
    }

    Ok(())
}

pub async fn list_packages_by_dog(
    dog_id: &str,
) -> Result<ApiResponse<Vec<PetPackageDto>>, ApiResponse> {
    let rows = repository::list_packages_by_dog(dog_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let mut services_cache: HashMap<i64, Vec<PackageModelServiceDto>> = HashMap::new();
    let mut dtos = Vec::with_capacity(rows.len());

    for row in rows {
        let model_id = row.model_id;
        let services = if let Some(cached) = services_cache.get(&model_id) {
            cached.clone()
        } else {
            let loaded: Vec<PackageModelServiceDto> =
                package_model_repository::get_services_for_package_model(model_id)
                    .await
                    .map_err(|e| ApiResponse::error(&e.to_string()))?
                    .into_iter()
                    .map(PackageModelServiceDto::from)
                    .collect();
            services_cache.insert(model_id, loaded.clone());
            loaded
        };

        dtos.push(PetPackageDto::from_parts(row, services));
    }

    Ok(ApiResponse::success(dtos))
}

pub async fn list_pets_by_model(
    model_id: i64,
    include_completed: Option<bool>,
) -> Result<ApiResponse<Vec<LinkedPetPackageDto>>, ApiResponse> {
    let exists = package_model_repository::exists_package_model(model_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if !exists {
        return Err(ApiResponse::error("Modelo de pacote não encontrado."));
    }

    let pets: Vec<LinkedPetPackageDto> =
        repository::list_linked_pets_by_model(model_id, include_completed.unwrap_or(false))
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?
            .into_iter()
            .map(LinkedPetPackageDto::from)
            .collect();

    Ok(ApiResponse::success(pets))
}

pub async fn assign_package(dto: &CreatePetPackageDto) -> Result<ApiResponse<i64>, ApiResponse> {
    let pet_exists = pet_repository::exists_pet(&dto.dog_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if !pet_exists {
        return Err(ApiResponse::error("Pet não encontrado."));
    }

    let model = package_model_repository::get_package_model_by_id(dto.model_id)
        .await
        .map_err(|_| ApiResponse::error("Modelo de pacote não encontrado."))?;

    validate_model_assignable(&model.status).map_err(|msg| ApiResponse::error(&msg))?;

    let resolved_price =
        resolve_package_price(dto.price, model.base_price).map_err(|msg| ApiResponse::error(&msg))?;

    let replace_active = dto.replace_active.unwrap_or(false);
    if !replace_active {
        let active = repository::get_active_package_by_dog(&dto.dog_id)
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?;

        if active.is_some() {
            return Err(ApiResponse::error(
                "Este pet já possui um pacote ativo. Conclua ou troque o pacote atual.",
            ));
        }
    }

    let id = repository::insert_package(&dto.dog_id, dto.model_id, resolved_price, replace_active)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(id))
}

pub async fn update_package(dto: &UpdatePetPackageDto) -> Result<ApiResponse, ApiResponse> {
    validate_package_price(dto.price).map_err(|msg| ApiResponse::error(&msg))?;

    let existing = repository::get_package_by_id(dto.id)
        .await
        .map_err(|_| ApiResponse::error("Vínculo de pacote não encontrado."))?;

    if existing.status != "in-progress" {
        return Err(ApiResponse::error(
            "Apenas pacotes ativos podem ter o valor alterado.",
        ));
    }

    repository::update_package_price(dto.id, dto.price)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

pub async fn complete_package(id: i64) -> Result<ApiResponse, ApiResponse> {
    let existing = repository::get_package_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Vínculo de pacote não encontrado."))?;

    if existing.status != "in-progress" {
        return Err(ApiResponse::error("Este pacote já foi concluído."));
    }

    repository::complete_package(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

pub async fn delete_package(id: i64) -> Result<ApiResponse, ApiResponse> {
    let _existing = repository::get_package_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Vínculo de pacote não encontrado."))?;

    let in_use = repository::is_package_in_use(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if in_use {
        return Err(ApiResponse::error(
            "Este pacote possui agendamentos ou pagamento vinculados. Conclua o ciclo em vez de remover.",
        ));
    }

    repository::delete_package(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_non_negative_finite_prices() {
        assert!(validate_package_price(0.0).is_ok());
        assert!(validate_package_price(189.9).is_ok());
        assert!(validate_package_price(-0.01).is_err());
        assert!(validate_package_price(f64::NAN).is_err());
        assert!(validate_package_price(f64::INFINITY).is_err());
    }

    #[test]
    fn resolves_override_or_model_base_price() {
        assert_eq!(resolve_package_price(Some(180.0), Some(200.0)).unwrap(), 180.0);
        assert_eq!(resolve_package_price(None, Some(200.0)).unwrap(), 200.0);
        assert_eq!(resolve_package_price(None, None).unwrap(), 0.0);
        assert!(resolve_package_price(Some(-10.0), Some(200.0)).is_err());
    }

    #[test]
    fn rejects_archived_package_model() {
        assert!(validate_model_assignable("active").is_ok());
        assert!(validate_model_assignable("archived").is_err());
    }
}
