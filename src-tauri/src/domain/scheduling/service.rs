use std::collections::{HashMap, HashSet};

use crate::{
    actions::ApiResponse,
    domain::{
        cycle::parse_iso_date,
        pet::repository as pet_repository,
        pet_package::repository as pet_package_repository,
        scheduling::{
            dto::{
                CreateSchedulingDto, DaySummaryDto, SchedulingDto, SchedulingServiceDto,
                SchedulingServiceInput,
            },
            model::SchedulingRow,
            repository,
        },
    },
};

pub fn validate_time_opt(raw: Option<&str>) -> Result<Option<String>, String> {
    let Some(t) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };

    let parts: Vec<&str> = t.split(':').collect();
    if parts.len() != 2 {
        return Err("Horário inválido. Use o formato HH:MM.".to_string());
    }
    let hour: u32 = parts[0]
        .parse()
        .map_err(|_| "Horário inválido. Use o formato HH:MM.".to_string())?;
    let min: u32 = parts[1]
        .parse()
        .map_err(|_| "Horário inválido. Use o formato HH:MM.".to_string())?;
    if hour > 23 || min > 59 {
        return Err("Horário fora do intervalo válido (00:00 a 23:59).".to_string());
    }

    Ok(Some(format!("{:02}:{:02}", hour, min)))
}

pub fn resolve_payment_status(services: &[SchedulingServiceInput]) -> &'static str {
    let total_charged: f64 = services
        .iter()
        .filter(|s| s.charged)
        .map(|s| s.price)
        .sum();
    if total_charged > 0.0001 {
        "pending"
    } else {
        "included"
    }
}

pub fn validate_status_transition(
    to_status: &str,
    reason: Option<&str>,
) -> Result<Option<String>, String> {
    match to_status {
        "todate" | "fulfilled" => Ok(None),
        "lost" => {
            let trimmed = reason.map(str::trim).unwrap_or("");
            if trimmed.is_empty() {
                return Err(
                    "Informe uma justificativa para marcar o agendamento como perdido/gasto."
                        .to_string(),
                );
            }
            Ok(Some(trimmed.to_string()))
        }
        "cancelled" => {
            let trimmed = reason
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from);
            Ok(trimmed)
        }
        _ => Err("Status de agendamento inválido.".to_string()),
    }
}

pub fn validate_package_service_entitlements(
    package_id: Option<i64>,
    services: &[SchedulingServiceInput],
    quotas: &HashMap<i64, (i64, String)>,
    used_counts: &HashMap<i64, i64>,
) -> Result<(), String> {
    for item in services {
        if item.source != "package" {
            continue;
        }
        if package_id.is_none() {
            return Err(
                "Não é possível marcar um serviço como incluso no pacote em um agendamento avulso."
                    .to_string(),
            );
        }
        match quotas.get(&item.service_id) {
            None => {
                return Err("Este serviço não faz parte do pacote do pet.".to_string());
            }
            Some((quota, name)) => {
                let used = used_counts.get(&item.service_id).copied().unwrap_or(0);
                if *quota <= 0 || used >= *quota {
                    return Err(format!(
                        "A cota de '{}' neste ciclo já foi utilizada ({}/{}). Adicione como avulso.",
                        name, used, quota
                    ));
                }
            }
        }
    }
    Ok(())
}

async fn check_package_services(
    package_id: Option<i64>,
    exclude_scheduling_id: Option<i64>,
    services: &[SchedulingServiceInput],
) -> Result<(), ApiResponse> {
    if !services.iter().any(|s| s.source == "package") {
        return Ok(());
    }

    let Some(pid) = package_id else {
        return Err(ApiResponse::error(
            "Não é possível marcar um serviço como incluso no pacote em um agendamento avulso.",
        ));
    };

    let quota_rows = pet_package_repository::get_package_service_quotas(pid)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let mut quotas: HashMap<i64, (i64, String)> = HashMap::new();
    for q in quota_rows {
        quotas.insert(
            q.service_id,
            (q.quota, q.service_name.unwrap_or_else(|| format!("#{}", q.service_id))),
        );
    }

    let used_rows = repository::get_package_service_usage_excluding(pid, exclude_scheduling_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;
    let used_counts: HashMap<i64, i64> = used_rows.into_iter().collect();

    validate_package_service_entitlements(Some(pid), services, &quotas, &used_counts)
        .map_err(|msg| ApiResponse::error(&msg))
}

pub fn validate_services(services: &[SchedulingServiceInput]) -> Result<(), String> {
    let mut seen = HashSet::new();
    for item in services {
        if !seen.insert(item.service_id) {
            return Err("Um mesmo serviço não pode ser adicionado duas vezes.".to_string());
        }
        if !item.price.is_finite() || item.price < 0.0 {
            return Err("O preço do serviço deve ser maior ou igual a zero.".to_string());
        }
        if item.source != "package" && item.source != "extra" {
            return Err("Origem do serviço inválida.".to_string());
        }
    }
    Ok(())
}

async fn hydrate_rows(rows: Vec<SchedulingRow>) -> Result<Vec<SchedulingDto>, sqlx::Error> {
    let ids: Vec<i64> = rows.iter().map(|r| r.id).collect();
    let svc_rows = repository::get_services_for_schedulings(&ids).await?;

    let mut grouped: HashMap<i64, Vec<SchedulingServiceDto>> = HashMap::new();
    for sr in svc_rows {
        grouped
            .entry(sr.scheduling_id)
            .or_default()
            .push(SchedulingServiceDto::from(sr));
    }

    Ok(rows
        .into_iter()
        .map(|row| {
            let svcs = grouped.remove(&row.id).unwrap_or_default();
            SchedulingDto::from_parts(row, svcs)
        })
        .collect())
}

pub async fn list_by_date(date: String) -> Result<ApiResponse<Vec<SchedulingDto>>, ApiResponse> {
    parse_iso_date(&date).map_err(|msg| ApiResponse::error(&msg))?;

    let rows = repository::list_schedulings_by_date(&date)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let dtos = hydrate_rows(rows)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(dtos))
}

pub async fn summary_by_range(
    from: String,
    to: String,
) -> Result<ApiResponse<Vec<DaySummaryDto>>, ApiResponse> {
    parse_iso_date(&from).map_err(|msg| ApiResponse::error(&msg))?;
    parse_iso_date(&to).map_err(|msg| ApiResponse::error(&msg))?;

    let rows = repository::get_summary_by_range(&from, &to)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(
        rows.into_iter()
            .map(DaySummaryDto::from)
            .collect::<Vec<_>>(),
    ))
}

pub async fn list_by_pet(
    dog_id: String,
    from: Option<String>,
    to: Option<String>,
) -> Result<ApiResponse<Vec<SchedulingDto>>, ApiResponse> {
    if let Some(ref f) = from {
        parse_iso_date(f).map_err(|msg| ApiResponse::error(&msg))?;
    }
    if let Some(ref t) = to {
        parse_iso_date(t).map_err(|msg| ApiResponse::error(&msg))?;
    }

    let rows = repository::list_schedulings_by_pet(&dog_id, from.as_deref(), to.as_deref())
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let dtos = hydrate_rows(rows)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(dtos))
}

pub async fn list_by_package(
    package_id: i64,
) -> Result<ApiResponse<Vec<SchedulingDto>>, ApiResponse> {
    let rows = repository::list_schedulings_by_package(package_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let dtos = hydrate_rows(rows)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(dtos))
}

pub async fn get_scheduling(id: i64) -> Result<ApiResponse<SchedulingDto>, ApiResponse> {
    let row = repository::get_scheduling_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Agendamento não encontrado."))?;

    let mut dtos = hydrate_rows(vec![row])
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(dtos.remove(0)))
}

pub async fn create_scheduling(dto: &CreateSchedulingDto) -> Result<ApiResponse<i64>, ApiResponse> {
    parse_iso_date(&dto.date).map_err(|msg| ApiResponse::error(&msg))?;
    let time = validate_time_opt(dto.time.as_deref()).map_err(|msg| ApiResponse::error(&msg))?;

    let pet_exists = pet_repository::exists_pet(&dto.dog_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;
    if !pet_exists {
        return Err(ApiResponse::error("Pet não encontrado."));
    }

    let existing_on_day = repository::get_scheduling_by_dog_and_date(&dto.dog_id, &dto.date)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    if let Some(ref existing) = existing_on_day {
        if existing.status != "cancelled" {
            return Err(ApiResponse::error(&format!(
                "Este pet já possui um agendamento em {} (status: {}).",
                existing.date, existing.status
            )));
        }
    }

    let link_package = dto.link_active_package.unwrap_or(true);
    let active_pkg = if link_package {
        pet_package_repository::get_active_package_by_dog(&dto.dog_id)
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?
    } else {
        None
    };

    let mut resolved_package_id: Option<i64> = None;
    let mut default_pkg_services: Vec<SchedulingServiceInput> = Vec::new();

    if let Some(pkg) = active_pkg {
        let booked = pet_package_repository::count_booked_schedulings(pkg.id)
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?;
        let quota = pkg.visits_quota.unwrap_or(1).max(1);

        if booked >= quota && !dto.allow_over_quota.unwrap_or(false) {
            return Err(ApiResponse::error(&format!(
                "QUOTA_EXCEEDED:Este ciclo já atingiu {}/{} vindas agendadas.",
                booked, quota
            )));
        }

        resolved_package_id = Some(pkg.id);

        if dto.services.is_none() {
            let quotas = pet_package_repository::get_package_service_quotas(pkg.id)
                .await
                .map_err(|e| ApiResponse::error(&e.to_string()))?;
            for q in quotas {
                if q.quota >= quota {
                    default_pkg_services.push(SchedulingServiceInput {
                        service_id: q.service_id,
                        price: 0.0,
                        source: "package".to_string(),
                        charged: false,
                    });
                }
            }
        }
    }

    let services = dto.services.clone().unwrap_or(default_pkg_services);
    validate_services(&services).map_err(|msg| ApiResponse::error(&msg))?;
    check_package_services(
        resolved_package_id,
        existing_on_day.as_ref().map(|e| e.id),
        &services,
    )
    .await?;

    let payment_status = resolve_payment_status(&services);
    let obs = dto
        .observations
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let id = if let Some(cancelled) = existing_on_day {
        repository::reactivate_scheduling(
            cancelled.id,
            time.as_deref(),
            obs,
            resolved_package_id,
            payment_status,
            &services,
        )
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;
        cancelled.id
    } else {
        repository::insert_scheduling(
            &dto.dog_id,
            &dto.date,
            time.as_deref(),
            obs,
            resolved_package_id,
            None,
            payment_status,
            &services,
        )
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?
    };

    Ok(ApiResponse::success(id))
}

pub async fn reschedule(
    id: i64,
    date: String,
    time: Option<String>,
) -> Result<ApiResponse, ApiResponse> {
    parse_iso_date(&date).map_err(|msg| ApiResponse::error(&msg))?;
    let clean_time = validate_time_opt(time.as_deref()).map_err(|msg| ApiResponse::error(&msg))?;

    let existing = repository::get_scheduling_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Agendamento não encontrado."))?;

    if existing.date != date {
        if let Some(conflict) = repository::get_scheduling_by_dog_and_date(&existing.dog_id, &date)
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?
        {
            return Err(ApiResponse::error(&format!(
                "Já existe um agendamento para {} em {} (status: {}).",
                existing.dog_name, conflict.date, conflict.status
            )));
        }
    }

    repository::reschedule(id, &date, clean_time.as_deref())
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

pub async fn set_status(
    id: i64,
    status: String,
    reason: Option<String>,
) -> Result<ApiResponse, ApiResponse> {
    let existing = repository::get_scheduling_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Agendamento não encontrado."))?;

    if status == "lost" && existing.package_id.is_none() {
        return Err(ApiResponse::error(
            "Apenas agendamentos vinculados a um pacote podem ser marcados como perdidos/gastos.",
        ));
    }

    let clean_reason = validate_status_transition(&status, reason.as_deref())
        .map_err(|msg| ApiResponse::error(&msg))?;

    repository::set_status(id, &status, clean_reason.as_deref())
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

pub async fn set_status_bulk(ids: Vec<i64>, status: String) -> Result<ApiResponse, ApiResponse> {
    if status != "fulfilled" && status != "todate" {
        return Err(ApiResponse::error(
            "Ação em lote permitida apenas para marcar ou desfazer presença.",
        ));
    }

    repository::set_status_bulk(&ids, &status)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

pub async fn update_services(
    id: i64,
    services: Vec<SchedulingServiceInput>,
) -> Result<ApiResponse, ApiResponse> {
    let existing = repository::get_scheduling_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Agendamento não encontrado."))?;

    if existing.payment_id.is_some() {
        return Err(ApiResponse::error(
            "Este agendamento já possui pagamento registrado. Desfaça o pagamento antes de alterar os serviços.",
        ));
    }

    validate_services(&services).map_err(|msg| ApiResponse::error(&msg))?;
    check_package_services(existing.package_id, Some(id), &services).await?;
    let payment_status = resolve_payment_status(&services);

    repository::replace_services(id, payment_status, &services)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

pub async fn update_observations(
    id: i64,
    observations: Option<String>,
) -> Result<ApiResponse, ApiResponse> {
    let _existing = repository::get_scheduling_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Agendamento não encontrado."))?;

    let clean = observations
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    repository::update_observations(id, clean)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

pub async fn delete_scheduling(id: i64) -> Result<ApiResponse, ApiResponse> {
    let existing = repository::get_scheduling_by_id(id)
        .await
        .map_err(|_| ApiResponse::error("Agendamento não encontrado."))?;

    if existing.payment_id.is_some() {
        return Err(ApiResponse::error(
            "Não é possível excluir um agendamento com pagamento registrado.",
        ));
    }

    if existing.status != "todate" && existing.status != "cancelled" {
        return Err(ApiResponse::error(
            "Apenas agendamentos em aberto ou cancelados podem ser excluídos.",
        ));
    }

    repository::delete_scheduling(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_time_formats() {
        assert_eq!(validate_time_opt(None).unwrap(), None);
        assert_eq!(validate_time_opt(Some("  ")).unwrap(), None);
        assert_eq!(validate_time_opt(Some("9:5")).unwrap(), Some("09:05".to_string()));
        assert_eq!(validate_time_opt(Some("14:30")).unwrap(), Some("14:30".to_string()));
        assert!(validate_time_opt(Some("25:00")).is_err());
        assert!(validate_time_opt(Some("10:60")).is_err());
        assert!(validate_time_opt(Some("abc")).is_err());
    }

    #[test]
    fn resolves_payment_status_from_charged_services() {
        let pkg_only = vec![SchedulingServiceInput {
            service_id: 1,
            price: 0.0,
            source: "package".to_string(),
            charged: false,
        }];
        assert_eq!(resolve_payment_status(&pkg_only), "included");

        let with_extra_free = vec![
            pkg_only[0].clone(),
            SchedulingServiceInput {
                service_id: 2,
                price: 30.0,
                source: "extra".to_string(),
                charged: false,
            },
        ];
        assert_eq!(resolve_payment_status(&with_extra_free), "included");

        let with_extra_charged = vec![
            pkg_only[0].clone(),
            SchedulingServiceInput {
                service_id: 2,
                price: 30.0,
                source: "extra".to_string(),
                charged: true,
            },
        ];
        assert_eq!(resolve_payment_status(&with_extra_charged), "pending");
    }

    #[test]
    fn enforces_reason_for_lost_status() {
        assert!(validate_status_transition("lost", None).is_err());
        assert!(validate_status_transition("lost", Some("   ")).is_err());
        assert_eq!(
            validate_status_transition("lost", Some("Cliente não compareceu")).unwrap(),
            Some("Cliente não compareceu".to_string())
        );
        assert_eq!(validate_status_transition("cancelled", None).unwrap(), None);
        assert_eq!(validate_status_transition("fulfilled", Some("ignored")).unwrap(), None);
    }

    #[test]
    fn enforces_package_service_entitlement_quota() {
        let mut quotas = HashMap::new();
        quotas.insert(1, (4, "Banho".to_string()));
        quotas.insert(2, (1, "Tosa".to_string()));

        let mut used = HashMap::new();
        used.insert(1, 2);
        used.insert(2, 1); // Tosa já usada 1/1 no ciclo

        let tosa_pkg = vec![SchedulingServiceInput {
            service_id: 2,
            price: 0.0,
            source: "package".to_string(),
            charged: false,
        }];
        // Deve rejeitar Tosa como do pacote pois 1/1 já foi usada
        assert!(validate_package_service_entitlements(Some(10), &tosa_pkg, &quotas, &used).is_err());

        // Deve rejeitar serviço que não existe no pacote
        let other_pkg = vec![SchedulingServiceInput {
            service_id: 99,
            price: 0.0,
            source: "package".to_string(),
            charged: false,
        }];
        assert!(validate_package_service_entitlements(Some(10), &other_pkg, &quotas, &used).is_err());

        // Deve rejeitar quando não há pacote
        let banho_pkg = vec![SchedulingServiceInput {
            service_id: 1,
            price: 0.0,
            source: "package".to_string(),
            charged: false,
        }];
        assert!(validate_package_service_entitlements(None, &banho_pkg, &quotas, &used).is_err());

        // Deve permitir Banho pois 2/4
        assert!(validate_package_service_entitlements(Some(10), &banho_pkg, &quotas, &used).is_ok());

        // Deve permitir Tosa como avulso mesmo com cota esgotada
        let tosa_extra = vec![SchedulingServiceInput {
            service_id: 2,
            price: 45.0,
            source: "extra".to_string(),
            charged: true,
        }];
        assert!(validate_package_service_entitlements(Some(10), &tosa_extra, &quotas, &used).is_ok());
    }
}
