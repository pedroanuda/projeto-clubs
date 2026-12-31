use std::collections::{HashMap, HashSet};

use chrono::Days;

use crate::{
    actions::ApiResponse,
    domain::{
        cycle::{
            default_cycle_end, format_iso_date, parse_iso_date,
            suggest_service_quota, suggest_visits_quota, weeks_in_cycle,
        },
        package_model::{dto::PackageModelServiceDto, repository as package_model_repository},
        payment::{dto::PaymentSummaryDto, repository as payment_repository},
        pet::repository as pet_repository,
        pet_package::{
            dto::{
                CreatePetPackageDto, LinkedPetPackageDto, PackageServiceQuotaDto, PetPackageDto,
                RenewPackageDto, RenewPreviewDto, UpdatePetPackageCycleDto, UpdatePetPackageDto,
            },
            repository,
        },
        scheduling::{
            dto::{RecurrenceDto, SaveRecurrenceDto},
            recurrence::{
                next_pattern_date_after, plan_monthly_generation, plan_visits_generation,
                save_recurrence,
            },
            repository as scheduling_repository,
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
        return Err("Não é possível vincular um modelo de pacote arquivado.".to_string());
    }
    Ok(())
}

pub async fn list_packages_by_dog(
    dog_id: &str,
) -> Result<ApiResponse<Vec<PetPackageDto>>, ApiResponse> {
    let packages = repository::list_packages_by_dog(dog_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let all_services = package_model_repository::get_all_package_model_services()
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let mut grouped_services: HashMap<i64, Vec<PackageModelServiceDto>> = HashMap::new();
    for row in all_services {
        grouped_services
            .entry(row.package_model_id)
            .or_default()
            .push(PackageModelServiceDto::from(row));
    }

    let usage_rows = repository::get_usage_by_dog(dog_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;
    let mut usage_map: HashMap<i64, (i64, i64)> = HashMap::new();
    for u in usage_rows {
        usage_map.insert(u.package_id, (u.booked, u.consumed));
    }

    let mut dtos = Vec::with_capacity(packages.len());
    for pkg in packages {
        let model_services = grouped_services
            .get(&pkg.model_id)
            .cloned()
            .unwrap_or_default();

        let service_quotas: Vec<PackageServiceQuotaDto> =
            repository::get_package_service_quotas(pkg.id)
                .await
                .map_err(|e| ApiResponse::error(&e.to_string()))?
                .into_iter()
                .map(PackageServiceQuotaDto::from)
                .collect();

        let (booked, consumed) = usage_map.get(&pkg.id).copied().unwrap_or((0, 0));

        let recurrence = if pkg.status == "in-progress" {
            scheduling_repository::get_active_recurrence_by_package(pkg.id)
                .await
                .map_err(|e| ApiResponse::error(&e.to_string()))?
                .map(RecurrenceDto::from)
        } else {
            None
        };

        let payment = payment_repository::get_payment_summary_by_package(pkg.id)
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?
            .map(PaymentSummaryDto::from);

        dtos.push(PetPackageDto::from_parts(
            pkg,
            model_services,
            service_quotas,
            booked,
            consumed,
            recurrence,
            payment,
        ));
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

    let model_services = package_model_repository::get_services_for_package_model(model.id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let start_iso = match dto.start_date.as_deref() {
        Some(s) if !s.trim().is_empty() => {
            let d = parse_iso_date(s).map_err(|msg| ApiResponse::error(&msg))?;
            Some(format_iso_date(d))
        }
        _ => dto.today.clone(),
    };

    let cycle_end_iso = if model.cycle_type == "monthly" {
        if let Some(end_raw) = dto.cycle_end_date.as_deref().filter(|s| !s.trim().is_empty()) {
            let d = parse_iso_date(end_raw).map_err(|msg| ApiResponse::error(&msg))?;
            Some(format_iso_date(d))
        } else if let Some(ref s) = start_iso {
            let start_d = parse_iso_date(s).map_err(|msg| ApiResponse::error(&msg))?;
            Some(format_iso_date(default_cycle_end(start_d)))
        } else {
            None
        }
    } else {
        None
    };

    let weeks = match (&start_iso, &cycle_end_iso) {
        (Some(s), Some(e)) => {
            let sd = parse_iso_date(s).unwrap();
            let ed = parse_iso_date(e).unwrap();
            weeks_in_cycle(sd, ed)
        }
        _ => 4,
    };

    let service_quotas: Vec<(i64, i64)> = if let Some(ref custom) = dto.service_quotas {
        custom.iter().map(|q| (q.service_id, q.quota.max(0))).collect()
    } else {
        model_services
            .iter()
            .map(|ms| {
                let freq = ms.frequency.as_deref().unwrap_or("monthly");
                let amount = ms.amount.unwrap_or(1);
                (ms.service_id, suggest_service_quota(freq, amount, weeks))
            })
            .collect()
    };

    let quota_values: Vec<i64> = service_quotas.iter().map(|(_, q)| *q).collect();
    let visits_quota = dto
        .visits_quota
        .filter(|&q| q >= 1)
        .unwrap_or_else(|| suggest_visits_quota(&model.cycle_type, model.visits_quota, &quota_values));

    let id = repository::insert_package(
        &dto.dog_id,
        dto.model_id,
        &model.cycle_type,
        resolved_price,
        start_iso.as_deref(),
        cycle_end_iso.as_deref(),
        visits_quota,
        None,
        &service_quotas,
        replace_active,
        dto.today.as_deref(),
    )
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

pub async fn update_package_cycle(
    dto: &UpdatePetPackageCycleDto,
) -> Result<ApiResponse, ApiResponse> {
    if dto.visits_quota < 1 {
        return Err(ApiResponse::error(
            "A cota de vindas do ciclo deve ser pelo menos 1.",
        ));
    }

    let existing = repository::get_package_by_id(dto.id)
        .await
        .map_err(|_| ApiResponse::error("Vínculo de pacote não encontrado."))?;

    if existing.status != "in-progress" {
        return Err(ApiResponse::error(
            "Apenas pacotes ativos podem ter o ciclo alterado.",
        ));
    }

    let booked = repository::count_booked_schedulings(dto.id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if dto.visits_quota < booked {
        return Err(ApiResponse::error(&format!(
            "A cota não pode ser menor que o número de vindas já agendadas ({booked})."
        )));
    }

    let cycle_end = match dto.cycle_end_date.as_deref().filter(|s| !s.trim().is_empty()) {
        Some(raw) => {
            let d = parse_iso_date(raw).map_err(|msg| ApiResponse::error(&msg))?;
            Some(format_iso_date(d))
        }
        None => None,
    };

    let quotas_vec: Option<Vec<(i64, i64)>> = dto
        .service_quotas
        .as_ref()
        .map(|list| list.iter().map(|q| (q.service_id, q.quota.max(0))).collect());

    repository::update_package_cycle(
        dto.id,
        cycle_end.as_deref(),
        dto.visits_quota,
        quotas_vec.as_deref(),
    )
    .await
    .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

pub async fn count_future_open(id: i64, today: String) -> Result<ApiResponse<i64>, ApiResponse> {
    parse_iso_date(&today).map_err(|msg| ApiResponse::error(&msg))?;
    let count = repository::count_future_open_schedulings(id, &today)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;
    Ok(ApiResponse::success(count))
}

pub async fn complete_package(
    id: i64,
    today: Option<String>,
) -> Result<ApiResponse, ApiResponse> {
    let existing = repository::get_package_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Vínculo de pacote não encontrado."))?;

    if existing.status != "in-progress" {
        return Err(ApiResponse::error("Este pacote já foi concluído."));
    }

    if let Some(ref t) = today {
        parse_iso_date(t).map_err(|msg| ApiResponse::error(&msg))?;
    }

    repository::complete_package(id, today.as_deref())
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

async fn compute_renew_plan(
    dto: &RenewPackageDto,
) -> Result<
    (
        RenewPreviewDto,
        Vec<(i64, i64)>,
        Option<RecurrenceDto>,
        f64,
        String,
        i64,
    ),
    String,
> {
    let today_date = parse_iso_date(&dto.today)?;
    let existing = repository::get_package_by_id(dto.id)
        .await
        .map_err(|_| "Vínculo de pacote não encontrado.".to_string())?;

    if existing.status != "in-progress" {
        return Err("Apenas pacotes ativos podem ser renovados.".to_string());
    }

    let model = package_model_repository::get_package_model_by_id(existing.model_id)
        .await
        .map_err(|_| "Modelo de pacote não encontrado.".to_string())?;

    let model_services = package_model_repository::get_services_for_package_model(model.id)
        .await
        .map_err(|e| e.to_string())?;

    let active_rec = scheduling_repository::get_active_recurrence_by_package(existing.id)
        .await
        .map_err(|e| e.to_string())?
        .map(RecurrenceDto::from);

    let future_open_to_remove = repository::count_future_open_schedulings(existing.id, &dto.today)
        .await
        .map_err(|e| e.to_string())?;

    let cycle_type = existing.cycle_type.clone();

    let next_start = if let Some(ref raw) = dto.start_date.as_deref().filter(|s| !s.trim().is_empty())
    {
        parse_iso_date(raw)?
    } else if cycle_type == "monthly" {
        if let Some(ref end_str) = existing.cycle_end_date {
            parse_iso_date(end_str)
                .ok()
                .and_then(|d| d.checked_add_days(Days::new(1)))
                .unwrap_or(today_date)
        } else {
            today_date
        }
    } else if let Some(ref rec) = active_rec {
        let last_date = repository::get_last_scheduling_date(existing.id)
            .await
            .map_err(|e| e.to_string())?
            .and_then(|s| parse_iso_date(&s).ok())
            .unwrap_or(today_date);
        let anchor = parse_iso_date(&rec.start_date).unwrap_or(today_date);
        next_pattern_date_after(anchor, last_date.max(today_date), rec.interval_weeks, &rec.weekdays)
            .unwrap_or(today_date)
    } else {
        today_date
    };

    let next_cycle_end = if cycle_type == "monthly" {
        Some(default_cycle_end(next_start))
    } else {
        None
    };

    let weeks = next_cycle_end
        .map(|end| weeks_in_cycle(next_start, end))
        .unwrap_or(4);

    let service_quotas: Vec<(i64, i64)> = model_services
        .iter()
        .map(|ms| {
            let freq = ms.frequency.as_deref().unwrap_or("monthly");
            let amount = ms.amount.unwrap_or(1);
            (ms.service_id, suggest_service_quota(freq, amount, weeks))
        })
        .collect();

    let quota_values: Vec<i64> = service_quotas.iter().map(|(_, q)| *q).collect();
    let mut visits_quota = suggest_visits_quota(&cycle_type, model.visits_quota, &quota_values);

    let mut next_dates = Vec::new();
    if dto.keep_recurrence {
        if let Some(ref rec) = active_rec {
            let occupied = HashSet::new();
            let dates = if cycle_type == "monthly" {
                let (d, _) = plan_monthly_generation(
                    next_start,
                    next_start,
                    next_cycle_end.unwrap_or_else(|| default_cycle_end(next_start)),
                    rec.interval_weeks,
                    &rec.weekdays,
                    &occupied,
                );
                if !d.is_empty() {
                    visits_quota = d.len() as i64;
                }
                d
            } else {
                let (d, _) = plan_visits_generation(
                    next_start,
                    next_start,
                    rec.interval_weeks,
                    &rec.weekdays,
                    &occupied,
                    visits_quota as usize,
                );
                d
            };
            next_dates = dates.into_iter().map(format_iso_date).collect();
        }
    }

    let price = existing
        .price
        .unwrap_or_else(|| model.base_price.unwrap_or(0.0));

    let preview = RenewPreviewDto {
        start_date: format_iso_date(next_start),
        cycle_end_date: next_cycle_end.map(format_iso_date),
        visits_quota,
        cycle_type,
        has_recurrence: active_rec.is_some(),
        future_open_to_remove,
        next_dates,
    };

    Ok((
        preview,
        service_quotas,
        active_rec,
        price,
        existing.dog_id,
        existing.model_id,
    ))
}

pub async fn preview_renew(dto: &RenewPackageDto) -> Result<ApiResponse<RenewPreviewDto>, ApiResponse> {
    let (preview, _, _, _, _, _) = compute_renew_plan(dto)
        .await
        .map_err(|msg| ApiResponse::error(&msg))?;
    Ok(ApiResponse::success(preview))
}

pub async fn renew_package(dto: &RenewPackageDto) -> Result<ApiResponse<i64>, ApiResponse> {
    let (preview, service_quotas, active_rec, price, dog_id, model_id) = compute_renew_plan(dto)
        .await
        .map_err(|msg| ApiResponse::error(&msg))?;

    let new_package_id = repository::insert_package(
        &dog_id,
        model_id,
        &preview.cycle_type,
        price,
        Some(&preview.start_date),
        preview.cycle_end_date.as_deref(),
        preview.visits_quota,
        Some(dto.id),
        &service_quotas,
        true,
        Some(&dto.today),
    )
    .await
    .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if dto.keep_recurrence {
        if let Some(rec) = active_rec {
            let save_dto = SaveRecurrenceDto {
                package_id: new_package_id,
                interval_weeks: rec.interval_weeks,
                weekdays: rec.weekdays,
                time: rec.time,
                start_date: preview.start_date.clone(),
                effective_from: preview.start_date,
                monthly_services_on: Some(rec.monthly_services_on),
            };
            let _ = save_recurrence(&save_dto).await?;
        }
    }

    Ok(ApiResponse::success(new_package_id))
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
