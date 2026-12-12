use std::collections::HashSet;

use chrono::{Datelike, Days, NaiveDate};

use crate::{
    actions::ApiResponse,
    domain::{
        cycle::{
            default_cycle_end, distribute_services, extract_iso_date, format_iso_date,
            parse_iso_date, LessFrequentPlacement,
        },
        package_model::repository as package_model_repository,
        pet_package::repository as pet_package_repository,
        scheduling::{
            dto::{RecurrenceDto, RecurrencePreviewDto, SaveRecurrenceDto},
            repository,
            service::validate_time_opt,
        },
    },
    infrastructure::db,
};

pub fn normalize_weekdays(weekdays: &[u32]) -> Result<Vec<u32>, String> {
    if weekdays.is_empty() {
        return Err("Selecione pelo menos um dia da semana.".to_string());
    }

    let mut unique: Vec<u32> = weekdays.to_vec();
    for &d in &unique {
        if !(1..=7).contains(&d) {
            return Err("Dia da semana inválido (use 1=segunda a 7=domingo).".to_string());
        }
    }
    unique.sort_unstable();
    unique.dedup();
    Ok(unique)
}

pub fn format_weekdays(days: &[u32]) -> String {
    days.iter()
        .map(u32::to_string)
        .collect::<Vec<_>>()
        .join(",")
}

fn monday_of_week(date: NaiveDate) -> NaiveDate {
    let offset = date.weekday().num_days_from_monday() as u64;
    date.checked_sub_days(Days::new(offset)).unwrap_or(date)
}

pub fn is_matching_week(anchor: NaiveDate, date: NaiveDate, interval_weeks: i64) -> bool {
    let anchor_mon = monday_of_week(anchor);
    let date_mon = monday_of_week(date);
    let diff_days = (date_mon - anchor_mon).num_days();
    if diff_days < 0 {
        return false;
    }
    let diff_weeks = diff_days / 7;
    diff_weeks % interval_weeks.max(1) == 0
}

pub fn pattern_dates_in_range(
    anchor: NaiveDate,
    start_from: NaiveDate,
    end_date: NaiveDate,
    interval_weeks: i64,
    weekdays: &[u32],
) -> Vec<NaiveDate> {
    if end_date < start_from || weekdays.is_empty() {
        return Vec::new();
    }

    let mut dates = Vec::new();
    let mut cur = start_from.max(anchor);
    while cur <= end_date {
        let wd = cur.weekday().number_from_monday();
        if weekdays.contains(&wd) && is_matching_week(anchor, cur, interval_weeks) {
            dates.push(cur);
        }
        match cur.checked_add_days(Days::new(1)) {
            Some(next) => cur = next,
            None => break,
        }
    }
    dates
}

/// Gera datas para pacote Regular (por vindas): avança até completar `target_count` datas livres.
pub fn plan_visits_generation(
    anchor: NaiveDate,
    start_from: NaiveDate,
    interval_weeks: i64,
    weekdays: &[u32],
    occupied: &HashSet<String>,
    target_count: usize,
) -> (Vec<NaiveDate>, Vec<NaiveDate>) {
    if target_count == 0 || weekdays.is_empty() {
        return (Vec::new(), Vec::new());
    }

    let mut to_create = Vec::new();
    let mut conflicts = Vec::new();
    let mut cur = start_from.max(anchor);
    let max_days = 365 * 2;

    for _ in 0..max_days {
        if to_create.len() >= target_count {
            break;
        }
        let wd = cur.weekday().number_from_monday();
        if weekdays.contains(&wd) && is_matching_week(anchor, cur, interval_weeks) {
            let iso = format_iso_date(cur);
            if occupied.contains(&iso) {
                conflicts.push(cur);
            } else {
                to_create.push(cur);
            }
        }
        match cur.checked_add_days(Days::new(1)) {
            Some(next) => cur = next,
            None => break,
        }
    }

    (to_create, conflicts)
}

/// Gera datas para pacote Mensal: todas as datas do padrão dentro de [start_from, cycle_end].
pub fn plan_monthly_generation(
    anchor: NaiveDate,
    start_from: NaiveDate,
    cycle_end: NaiveDate,
    interval_weeks: i64,
    weekdays: &[u32],
    occupied: &HashSet<String>,
) -> (Vec<NaiveDate>, Vec<NaiveDate>) {
    let candidates = pattern_dates_in_range(anchor, start_from, cycle_end, interval_weeks, weekdays);
    let mut to_create = Vec::new();
    let mut conflicts = Vec::new();

    for d in candidates {
        let iso = format_iso_date(d);
        if occupied.contains(&iso) {
            conflicts.push(d);
        } else {
            to_create.push(d);
        }
    }

    (to_create, conflicts)
}

/// Próxima data do padrão estritamente após `after_date` (útil na renovação de pacote Regular).
pub fn next_pattern_date_after(
    anchor: NaiveDate,
    after_date: NaiveDate,
    interval_weeks: i64,
    weekdays: &[u32],
) -> Option<NaiveDate> {
    if weekdays.is_empty() {
        return None;
    }
    let mut cur = after_date.checked_add_days(Days::new(1))?;
    for _ in 0..365 {
        let wd = cur.weekday().number_from_monday();
        if weekdays.contains(&wd) && is_matching_week(anchor, cur, interval_weeks) {
            return Some(cur);
        }
        cur = cur.checked_add_days(Days::new(1))?;
    }
    None
}

fn validate_recurrence_input(
    dto: &SaveRecurrenceDto,
) -> Result<(Vec<u32>, NaiveDate, NaiveDate, LessFrequentPlacement, Option<String>), String> {
    if !(1..=4).contains(&dto.interval_weeks) {
        return Err("O intervalo deve ser entre 1 e 4 semanas.".to_string());
    }
    let weekdays = normalize_weekdays(&dto.weekdays)?;
    let start_date = parse_iso_date(&dto.start_date)?;
    let effective_from = parse_iso_date(&dto.effective_from)?;
    let placement = LessFrequentPlacement::from_str(
        dto.monthly_services_on.as_deref().unwrap_or("none"),
    )?;
    let time = validate_time_opt(dto.time.as_deref())?;
    Ok((weekdays, start_date, effective_from, placement, time))
}

struct PlannedRecurrence {
    dates_to_create: Vec<NaiveDate>,
    conflict_dates: Vec<NaiveDate>,
    removed_dates: Vec<String>,
    unscheduled_remaining: i64,
    resulting_visits_quota: i64,
    cycle_type: String,
    existing_recurrence_id: Option<i64>,
    distinct_weeks_created: i64,
}

async fn compute_plan(
    dto: &SaveRecurrenceDto,
    weekdays: &[u32],
    start_date: NaiveDate,
    effective_from: NaiveDate,
) -> Result<PlannedRecurrence, String> {
    let pkg = pet_package_repository::get_package_by_id(dto.package_id)
        .await
        .map_err(|_| "Pacote não encontrado.".to_string())?;

    if pkg.status != "in-progress" {
        return Err("Apenas pacotes ativos podem ter agendamento automático.".to_string());
    }

    let existing_rec = repository::get_active_recurrence_by_package(dto.package_id)
        .await
        .map_err(|e| e.to_string())?;

    let existing_rec_id = existing_rec.as_ref().map(|r| r.id);
    let eff_iso = format_iso_date(effective_from);

    let removed_dates = if let Some(rec_id) = existing_rec_id {
        repository::list_removable_recurrence_dates(rec_id, &eff_iso)
            .await
            .map_err(|e| e.to_string())?
    } else {
        Vec::new()
    };

    let kept_booked = repository::count_booked_for_package_excluding_removable(
        dto.package_id,
        existing_rec_id,
        &eff_iso,
    )
    .await
    .map_err(|e| e.to_string())?;

    let gen_start = start_date.max(effective_from);
    let gen_start_iso = format_iso_date(gen_start);

    let occupied = repository::get_occupied_dates_for_dog(
        &pkg.dog_id,
        &gen_start_iso,
        existing_rec_id.map(|id| (id, eff_iso.as_str())),
    )
    .await
    .map_err(|e| e.to_string())?;

    let cycle_type = pkg.cycle_type.clone();
    let current_quota = pkg.visits_quota.unwrap_or(1).max(1);

    if cycle_type == "monthly" {
        let pkg_start = pkg
            .start_date
            .as_deref()
            .and_then(|s| extract_iso_date(s).ok())
            .unwrap_or(start_date);
        let cycle_end = pkg
            .cycle_end_date
            .as_deref()
            .and_then(|s| parse_iso_date(s).ok())
            .unwrap_or_else(|| default_cycle_end(pkg_start));

        let (dates_to_create, conflict_dates) = plan_monthly_generation(
            start_date,
            gen_start,
            cycle_end,
            dto.interval_weeks,
            weekdays,
            &occupied,
        );

        let resulting_visits_quota = (kept_booked + dates_to_create.len() as i64).max(1);
        let distinct_weeks: HashSet<NaiveDate> = dates_to_create
            .iter()
            .map(|&d| monday_of_week(d))
            .collect();

        Ok(PlannedRecurrence {
            dates_to_create,
            conflict_dates,
            removed_dates,
            unscheduled_remaining: 0,
            resulting_visits_quota,
            cycle_type,
            existing_recurrence_id: existing_rec_id,
            distinct_weeks_created: distinct_weeks.len() as i64,
        })
    } else {
        let to_schedule = (current_quota - kept_booked).max(0) as usize;
        let (dates_to_create, conflict_dates) = plan_visits_generation(
            start_date,
            gen_start,
            dto.interval_weeks,
            weekdays,
            &occupied,
            to_schedule,
        );
        let unscheduled_remaining = (to_schedule as i64 - dates_to_create.len() as i64).max(0);
        let distinct_weeks: HashSet<NaiveDate> = dates_to_create
            .iter()
            .map(|&d| monday_of_week(d))
            .collect();

        Ok(PlannedRecurrence {
            dates_to_create,
            conflict_dates,
            removed_dates,
            unscheduled_remaining,
            resulting_visits_quota: current_quota,
            cycle_type,
            existing_recurrence_id: existing_rec_id,
            distinct_weeks_created: distinct_weeks.len() as i64,
        })
    }
}

pub async fn get_recurrence(
    package_id: i64,
) -> Result<ApiResponse<Option<RecurrenceDto>>, ApiResponse> {
    let rec = repository::get_active_recurrence_by_package(package_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?
        .map(RecurrenceDto::from);

    Ok(ApiResponse::success(rec))
}

pub async fn preview_recurrence(
    dto: &SaveRecurrenceDto,
) -> Result<ApiResponse<RecurrencePreviewDto>, ApiResponse> {
    let (weekdays, start_date, effective_from, _, _) =
        validate_recurrence_input(dto).map_err(|msg| ApiResponse::error(&msg))?;

    let plan = compute_plan(dto, &weekdays, start_date, effective_from)
        .await
        .map_err(|msg| ApiResponse::error(&msg))?;

    Ok(ApiResponse::success(RecurrencePreviewDto {
        dates_to_create: plan.dates_to_create.into_iter().map(format_iso_date).collect(),
        conflict_dates: plan.conflict_dates.into_iter().map(format_iso_date).collect(),
        removed_dates: plan.removed_dates,
        unscheduled_remaining: plan.unscheduled_remaining,
        resulting_visits_quota: plan.resulting_visits_quota,
        cycle_type: plan.cycle_type,
    }))
}

pub async fn save_recurrence(
    dto: &SaveRecurrenceDto,
) -> Result<ApiResponse<RecurrenceDto>, ApiResponse> {
    let (weekdays, start_date, effective_from, placement, time) =
        validate_recurrence_input(dto).map_err(|msg| ApiResponse::error(&msg))?;

    let plan = compute_plan(dto, &weekdays, start_date, effective_from)
        .await
        .map_err(|msg| ApiResponse::error(&msg))?;

    let pkg = pet_package_repository::get_package_by_id(dto.package_id)
        .await
        .map_err(|_| ApiResponse::error("Pacote não encontrado."))?;

    let model_services = package_model_repository::get_services_for_package_model(pkg.model_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let mut pkg_service_quotas = pet_package_repository::get_package_service_quotas(dto.package_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let pool = db::get_pool();
    let mut tx = pool
        .begin()
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let eff_iso = format_iso_date(effective_from);

    // 1. Encerra regra ativa anterior e remove ocorrências futuras em aberto sem pagamento
    if let Some(old_rec_id) = plan.existing_recurrence_id {
        sqlx::query(
            "DELETE FROM Scheduling
             WHERE recurrence_id = $1
               AND date >= $2
               AND COALESCE(status, 'todate') = 'todate'
               AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.scheduling_id = Scheduling.id)",
        )
        .bind(old_rec_id)
        .bind(&eff_iso)
        .execute(&mut *tx)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

        sqlx::query("UPDATE PackageRecurrence SET status = 'ended' WHERE id = $1")
            .bind(old_rec_id)
            .execute(&mut *tx)
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?;
    }

    // 2. Se pacote mensal, atualiza visits_quota (4 ou 5) e quotas semanais automaticamente
    if plan.cycle_type == "monthly" {
        sqlx::query("UPDATE Package SET visits_quota = $1 WHERE id = $2")
            .bind(plan.resulting_visits_quota)
            .bind(dto.package_id)
            .execute(&mut *tx)
            .await
            .map_err(|e| ApiResponse::error(&e.to_string()))?;

        let weeks_factor = plan.distinct_weeks_created.max(1);
        for ms in &model_services {
            if ms.frequency.as_deref() == Some("weekly") {
                let new_q = ms.amount.unwrap_or(1) * weeks_factor;
                sqlx::query(
                    "INSERT INTO Package_Service (package_id, service_id, quota)
                     VALUES ($1, $2, $3)
                     ON CONFLICT(package_id, service_id) DO UPDATE SET quota = excluded.quota",
                )
                .bind(dto.package_id)
                .bind(ms.service_id)
                .bind(new_q)
                .execute(&mut *tx)
                .await
                .map_err(|e| ApiResponse::error(&e.to_string()))?;

                if let Some(entry) = pkg_service_quotas
                    .iter_mut()
                    .find(|q| q.service_id == ms.service_id)
                {
                    entry.quota = new_q;
                }
            }
        }
    }

    // 3. Cria nova regra ativa
    let weekdays_str = format_weekdays(&weekdays);
    let start_iso = format_iso_date(start_date);
    let rec_result = sqlx::query(
        "INSERT INTO PackageRecurrence (package_id, interval_weeks, weekdays, time, start_date, monthly_services_on, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'active')",
    )
    .bind(dto.package_id)
    .bind(dto.interval_weeks)
    .bind(&weekdays_str)
    .bind(time.as_deref())
    .bind(&start_iso)
    .bind(placement.as_str())
    .execute(&mut *tx)
    .await
    .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let new_rec_id = rec_result.last_insert_rowid();

    // 4. Distribui serviços e insere ocorrências
    let quota_pairs: Vec<(i64, i64)> = pkg_service_quotas
        .iter()
        .map(|q| (q.service_id, q.quota))
        .collect();
    let distributed = distribute_services(plan.dates_to_create.len(), &quota_pairs, placement);

    for (idx, date) in plan.dates_to_create.iter().enumerate() {
        let iso = format_iso_date(*date);
        let sched_res = sqlx::query(
            "INSERT INTO Scheduling (date, time, status, package_id, dog_id, payment_status, recurrence_id)
             VALUES ($1, $2, 'todate', $3, $4, 'included', $5)",
        )
        .bind(&iso)
        .bind(time.as_deref())
        .bind(dto.package_id)
        .bind(&pkg.dog_id)
        .bind(new_rec_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

        let sched_id = sched_res.last_insert_rowid();
        if let Some(service_ids) = distributed.get(idx) {
            for &sid in service_ids {
                sqlx::query(
                    "INSERT INTO Service_Scheduling (service_id, scheduling_id, price, source, charged)
                     VALUES ($1, $2, 0.0, 'package', 0)",
                )
                .bind(sid)
                .bind(sched_id)
                .execute(&mut *tx)
                .await
                .map_err(|e| ApiResponse::error(&e.to_string()))?;
            }
        }
    }

    tx.commit()
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(RecurrenceDto {
        id: new_rec_id,
        package_id: dto.package_id,
        interval_weeks: dto.interval_weeks,
        weekdays,
        time,
        start_date: start_iso,
        monthly_services_on: placement.as_str().to_string(),
        status: "active".to_string(),
    }))
}

pub async fn stop_recurrence(
    package_id: i64,
    effective_from: String,
) -> Result<ApiResponse, ApiResponse> {
    parse_iso_date(&effective_from).map_err(|msg| ApiResponse::error(&msg))?;

    let existing = repository::get_active_recurrence_by_package(package_id)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    let Some(rec) = existing else {
        return Ok(ApiResponse::success(None));
    };

    let pool = db::get_pool();
    let mut tx = pool
        .begin()
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    sqlx::query(
        "DELETE FROM Scheduling
         WHERE recurrence_id = $1
           AND date >= $2
           AND COALESCE(status, 'todate') = 'todate'
           AND NOT EXISTS (SELECT 1 FROM Payment_Item pi WHERE pi.scheduling_id = Scheduling.id)",
    )
    .bind(rec.id)
    .bind(&effective_from)
    .execute(&mut *tx)
    .await
    .map_err(|e| ApiResponse::error(&e.to_string()))?;

    sqlx::query("UPDATE PackageRecurrence SET status = 'ended' WHERE id = $1")
        .bind(rec.id)
        .execute(&mut *tx)
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    tx.commit()
        .await
        .map_err(|e| ApiResponse::error(&e.to_string()))?;

    Ok(ApiResponse::success(None))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_weekly_and_biweekly_visits_across_months() {
        // Quinzenal às quintas (4), começando em 2026-12-17 (quinta)
        let anchor = NaiveDate::from_ymd_opt(2026, 12, 17).unwrap();
        let occupied = HashSet::new();
        let (dates, conflicts) =
            plan_visits_generation(anchor, anchor, 2, &[4], &occupied, 4);

        assert!(conflicts.is_empty());
        assert_eq!(
            dates,
            vec![
                NaiveDate::from_ymd_opt(2026, 12, 17).unwrap(),
                NaiveDate::from_ymd_opt(2026, 12, 31).unwrap(),
                NaiveDate::from_ymd_opt(2027, 1, 14).unwrap(),
                NaiveDate::from_ymd_opt(2027, 1, 28).unwrap(),
            ]
        );
    }

    #[test]
    fn skips_conflicts_and_completes_visits_quota() {
        let anchor = NaiveDate::from_ymd_opt(2026, 12, 7).unwrap(); // segunda
        let mut occupied = HashSet::new();
        occupied.insert("2026-12-14".to_string());

        let (dates, conflicts) =
            plan_visits_generation(anchor, anchor, 1, &[1], &occupied, 4);

        assert_eq!(conflicts, vec![NaiveDate::from_ymd_opt(2026, 12, 14).unwrap()]);
        assert_eq!(dates.len(), 4);
        assert_eq!(dates[0], NaiveDate::from_ymd_opt(2026, 12, 7).unwrap());
        assert_eq!(dates[1], NaiveDate::from_ymd_opt(2026, 12, 21).unwrap());
        assert_eq!(dates[2], NaiveDate::from_ymd_opt(2026, 12, 28).unwrap());
        assert_eq!(dates[3], NaiveDate::from_ymd_opt(2027, 1, 4).unwrap());
    }

    #[test]
    fn monthly_generation_handles_5_vs_4_week_months() {
        // Dezembro/2026 tem 5 terças: 1, 8, 15, 22, 29
        let dec_start = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap();
        let dec_end = NaiveDate::from_ymd_opt(2026, 12, 31).unwrap();
        let occupied = HashSet::new();
        let (dec_dates, _) =
            plan_monthly_generation(dec_start, dec_start, dec_end, 1, &[2], &occupied);
        assert_eq!(dec_dates.len(), 5);

        // Janeiro/2027 tem 4 terças: 5, 12, 19, 26
        let jan_start = NaiveDate::from_ymd_opt(2027, 1, 1).unwrap();
        let jan_end = NaiveDate::from_ymd_opt(2027, 1, 31).unwrap();
        let (jan_dates, _) =
            plan_monthly_generation(jan_start, jan_start, jan_end, 1, &[2], &occupied);
        assert_eq!(jan_dates.len(), 4);
    }
}
