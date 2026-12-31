use std::collections::HashSet;

use crate::{
    actions::ApiResponse,
    domain::{
        cycle::parse_iso_date,
        payment::{
            dto::{
                CreatePaymentDto, PaymentDetailDto, PaymentItemDetailDto, PendingPaymentItemDto,
            },
            repository,
        },
    },
};

pub fn validate_payment_type(payment_type: &str) -> Result<(), String> {
    match payment_type {
        "cash" | "pix" | "credit" | "debit" => Ok(()),
        _ => Err("Meio de pagamento inválido. Use dinheiro, pix, crédito ou débito.".to_string()),
    }
}

pub fn calculate_net_total(subtotal: f64, discount: f64) -> Result<f64, String> {
    if !subtotal.is_finite() || subtotal < 0.0 {
        return Err("Subtotal inválido.".to_string());
    }
    if !discount.is_finite() || discount < 0.0 {
        return Err("O desconto deve ser maior ou igual a zero.".to_string());
    }
    if discount > subtotal + 0.001 {
        return Err("O desconto não pode ser maior que o subtotal.".to_string());
    }
    Ok((subtotal - discount).max(0.0))
}

pub async fn list_pending_by_owner(
    owner_id: Option<String>,
    dog_id: Option<String>,
    today: String,
) -> Result<ApiResponse<Vec<PendingPaymentItemDto>>, ApiResponse> {
    parse_iso_date(&today).map_err(|msg| ApiResponse::error(&msg))?;

    let packages = repository::list_pending_packages(owner_id.as_deref(), dog_id.as_deref())
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let schedulings = repository::list_pending_schedulings(owner_id.as_deref(), dog_id.as_deref())
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let mut result: Vec<PendingPaymentItemDto> = Vec::new();

    for p in packages {
        let amount = p.price.unwrap_or_else(|| p.model_base_price.unwrap_or(0.0));
        let cycle_overdue = p
            .cycle_end_date
            .as_deref()
            .map(|end| end < today.as_str())
            .unwrap_or(false);
        let is_overdue = cycle_overdue || p.consumed_count > 0;
        let model_name = p.model_name.unwrap_or_else(|| "Pacote".to_string());
        let subtitle = if p.cycle_type == "monthly" {
            match (&p.start_date, &p.cycle_end_date) {
                (Some(s), Some(e)) => format!("Mensal · {} a {}", s, e),
                _ => "Pacote mensal".to_string(),
            }
        } else {
            "Pacote regular (ciclo)".to_string()
        };

        result.push(PendingPaymentItemDto {
            item_type: "package".to_string(),
            package_id: Some(p.package_id),
            scheduling_id: None,
            dog_id: p.dog_id,
            dog_name: p.dog_name,
            title: model_name,
            subtitle,
            date: p.start_date,
            amount,
            is_overdue,
        });
    }

    for s in schedulings {
        let is_overdue = s.date.as_str() < today.as_str();
        let subtitle = s
            .services_summary
            .filter(|t| !t.trim().is_empty())
            .unwrap_or_else(|| "Serviços avulsos".to_string());

        result.push(PendingPaymentItemDto {
            item_type: "scheduling".to_string(),
            package_id: None,
            scheduling_id: Some(s.scheduling_id),
            dog_id: s.dog_id,
            dog_name: s.dog_name,
            title: format!("Agendamento ({})", s.date),
            subtitle,
            date: Some(s.date),
            amount: s.total_charged,
            is_overdue,
        });
    }

    Ok(ApiResponse::success(result))
}

pub async fn create_payment(dto: &CreatePaymentDto) -> Result<ApiResponse<i64>, ApiResponse> {
    if dto.items.is_empty() {
        return Err(ApiResponse::error(
            "Selecione pelo menos um pacote ou agendamento para registrar o pagamento.",
        ));
    }

    validate_payment_type(&dto.r#type).map_err(|msg| ApiResponse::error(&msg))?;
    parse_iso_date(&dto.date).map_err(|msg| ApiResponse::error(&msg))?;

    let mut seen_packages = HashSet::new();
    let mut seen_schedulings = HashSet::new();
    let mut resolved_items: Vec<(String, Option<i64>, Option<i64>, f64)> = Vec::new();
    let mut subtotal = 0.0;

    for item in &dto.items {
        match item.item_type.as_str() {
            "package" => {
                let pkg_id = item
                    .package_id
                    .ok_or_else(|| ApiResponse::error("ID do pacote é obrigatório."))?;
                if !seen_packages.insert(pkg_id) {
                    return Err(ApiResponse::error(
                        "Um mesmo pacote não pode ser incluído duas vezes no pagamento.",
                    ));
                }
                let (amount, already_paid) = repository::get_package_charge_amount(pkg_id)
                    .await
                    .map_err(|e| ApiResponse::error(&e.to_string()))?
                    .ok_or_else(|| ApiResponse::error("Pacote não encontrado."))?;
                if already_paid {
                    return Err(ApiResponse::error(
                        "Um dos pacotes selecionados já possui pagamento registrado.",
                    ));
                }
                subtotal += amount;
                resolved_items.push(("package".to_string(), Some(pkg_id), None, amount));
            }
            "scheduling" => {
                let sched_id = item
                    .scheduling_id
                    .ok_or_else(|| ApiResponse::error("ID do agendamento é obrigatório."))?;
                if !seen_schedulings.insert(sched_id) {
                    return Err(ApiResponse::error(
                        "Um mesmo agendamento não pode ser incluído duas vezes no pagamento.",
                    ));
                }
                let (amount, already_paid, status) =
                    repository::get_scheduling_charge_amount(sched_id)
                        .await
                        .map_err(|e| ApiResponse::error(&e.to_string()))?
                        .ok_or_else(|| ApiResponse::error("Agendamento não encontrado."))?;
                if already_paid {
                    return Err(ApiResponse::error(
                        "Um dos agendamentos selecionados já possui pagamento registrado.",
                    ));
                }
                if status == "cancelled" {
                    return Err(ApiResponse::error(
                        "Não é possível registrar pagamento para um agendamento cancelado.",
                    ));
                }
                if amount <= 0.0001 {
                    return Err(ApiResponse::error(
                        "O agendamento selecionado não possui valor cobrado pendente.",
                    ));
                }
                subtotal += amount;
                resolved_items.push(("scheduling".to_string(), None, Some(sched_id), amount));
            }
            _ => {
                return Err(ApiResponse::error("Tipo de item de pagamento inválido."));
            }
        }
    }

    let discount = dto.discount.unwrap_or(0.0);
    let net_value =
        calculate_net_total(subtotal, discount).map_err(|msg| ApiResponse::error(&msg))?;

    let notes = dto
        .notes
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let payment_id = repository::insert_payment_with_items(
        dto.owner_id.as_deref(),
        subtotal,
        discount,
        net_value,
        &dto.r#type,
        &dto.date,
        notes,
        &resolved_items,
    )
    .await
    .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(payment_id))
}

pub async fn get_payment(id: i64) -> Result<ApiResponse<PaymentDetailDto>, ApiResponse> {
    let row = repository::get_payment_row(id)
        .await
        .map_err(|_| ApiResponse::error("Pagamento não encontrado."))?;

    let items: Vec<PaymentItemDetailDto> = repository::get_payment_items(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?
        .into_iter()
        .map(PaymentItemDetailDto::from)
        .collect();

    let value = row.value.unwrap_or(0.0);
    let subtotal = row.subtotal.unwrap_or(value + row.discount);

    Ok(ApiResponse::success(PaymentDetailDto {
        id: row.id,
        value,
        subtotal,
        discount: row.discount,
        r#type: row.r#type.unwrap_or_else(|| "pix".to_string()),
        date: row.date.unwrap_or_default(),
        owner_id: row.owner_id,
        owner_name: row.owner_name,
        notes: row.notes,
        items,
    }))
}

pub async fn delete_payment(id: i64) -> Result<ApiResponse, ApiResponse> {
    let _existing = repository::get_payment_row(id)
        .await
        .map_err(|_| ApiResponse::error("Pagamento não encontrado."))?;

    repository::delete_payment_and_reopen_items(id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_payment_types() {
        assert!(validate_payment_type("cash").is_ok());
        assert!(validate_payment_type("pix").is_ok());
        assert!(validate_payment_type("credit").is_ok());
        assert!(validate_payment_type("debit").is_ok());
        assert!(validate_payment_type("boleto").is_err());
    }

    #[test]
    fn calculates_net_total_with_discount() {
        assert_eq!(calculate_net_total(430.0, 40.0).unwrap(), 390.0);
        assert_eq!(calculate_net_total(200.0, 0.0).unwrap(), 200.0);
        assert_eq!(calculate_net_total(200.0, 200.0).unwrap(), 0.0);
        assert!(calculate_net_total(200.0, -5.0).is_err());
        assert!(calculate_net_total(200.0, 250.0).is_err());
    }
}
