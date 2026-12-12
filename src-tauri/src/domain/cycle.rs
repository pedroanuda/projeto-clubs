use chrono::{Days, Months, NaiveDate};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LessFrequentPlacement {
    None,
    First,
    Last,
}

impl LessFrequentPlacement {
    pub fn from_str(raw: &str) -> Result<Self, String> {
        match raw {
            "none" => Ok(Self::None),
            "first" => Ok(Self::First),
            "last" => Ok(Self::Last),
            _ => Err("Posicionamento inválido. Use 'none', 'first' ou 'last'.".to_string()),
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::None => "none",
            Self::First => "first",
            Self::Last => "last",
        }
    }
}

pub fn parse_iso_date(raw: &str) -> Result<NaiveDate, String> {
    NaiveDate::parse_from_str(raw.trim(), "%Y-%m-%d")
        .map_err(|_| format!("Data inválida '{}'. Use o formato AAAA-MM-DD.", raw))
}

pub fn extract_iso_date(raw: &str) -> Result<NaiveDate, String> {
    let trimmed = raw.trim();
    let date_part = trimmed
        .split(|c| c == ' ' || c == 'T')
        .next()
        .unwrap_or(trimmed);
    parse_iso_date(date_part)
}

pub fn format_iso_date(date: NaiveDate) -> String {
    date.format("%Y-%m-%d").to_string()
}

/// Fim padrão de um ciclo mensal: start + 1 mês - 1 dia.
/// Ex.: 2026-12-01 -> 2026-12-31; 2026-12-12 -> 2027-01-11.
pub fn default_cycle_end(start: NaiveDate) -> NaiveDate {
    let next_month = start
        .checked_add_months(Months::new(1))
        .unwrap_or(start);
    next_month
        .checked_sub_days(Days::new(1))
        .unwrap_or(start)
}

/// Número de semanas (arredondado para cima) dentro de [start, end] inclusivo.
pub fn weeks_in_cycle(start: NaiveDate, end: NaiveDate) -> i64 {
    if end < start {
        return 1;
    }
    let days = (end - start).num_days() + 1;
    ((days + 6) / 7).max(1)
}

pub fn suggest_service_quota(frequency: &str, amount: i64, visit_weeks: i64) -> i64 {
    let safe_amount = amount.max(0);
    if frequency == "weekly" {
        safe_amount * visit_weeks.max(1)
    } else {
        safe_amount
    }
}

pub fn suggest_visits_quota(
    cycle_type: &str,
    model_visits_quota: Option<i64>,
    service_quotas: &[i64],
) -> i64 {
    if cycle_type == "visits" {
        if let Some(q) = model_visits_quota {
            if q >= 1 {
                return q;
            }
        }
    }

    service_quotas
        .iter()
        .copied()
        .max()
        .unwrap_or(1)
        .max(1)
}

/// Distribui os serviços nas `n_visits` vindas geradas.
/// Serviços com quota >= n_visits entram em todas as vindas.
/// Serviços menos frequentes (quota < n_visits) seguem `placement`:
/// - None: não são incluídos automaticamente (ficam manuais)
/// - First: entram nas primeiras `quota` vindas
/// - Last: entram nas últimas `quota` vindas
pub fn distribute_services(
    n_visits: usize,
    quotas: &[(i64, i64)],
    placement: LessFrequentPlacement,
) -> Vec<Vec<i64>> {
    if n_visits == 0 {
        return Vec::new();
    }

    let mut per_visit: Vec<Vec<i64>> = vec![Vec::new(); n_visits];

    for &(service_id, quota) in quotas {
        if quota <= 0 {
            continue;
        }
        let q = quota as usize;
        if q >= n_visits {
            for visit in &mut per_visit {
                visit.push(service_id);
            }
        } else {
            match placement {
                LessFrequentPlacement::None => {}
                LessFrequentPlacement::First => {
                    for visit in per_visit.iter_mut().take(q) {
                        visit.push(service_id);
                    }
                }
                LessFrequentPlacement::Last => {
                    let start = n_visits.saturating_sub(q);
                    for visit in per_visit.iter_mut().skip(start) {
                        visit.push(service_id);
                    }
                }
            }
        }
    }

    per_visit
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calculates_default_cycle_end() {
        assert_eq!(
            default_cycle_end(NaiveDate::from_ymd_opt(2026, 12, 1).unwrap()),
            NaiveDate::from_ymd_opt(2026, 12, 31).unwrap()
        );
        assert_eq!(
            default_cycle_end(NaiveDate::from_ymd_opt(2026, 12, 12).unwrap()),
            NaiveDate::from_ymd_opt(2027, 1, 11).unwrap()
        );
        // Fevereiro não bissexto
        assert_eq!(
            default_cycle_end(NaiveDate::from_ymd_opt(2026, 2, 1).unwrap()),
            NaiveDate::from_ymd_opt(2026, 2, 28).unwrap()
        );
        // Fevereiro bissexto (2028)
        assert_eq!(
            default_cycle_end(NaiveDate::from_ymd_opt(2028, 2, 1).unwrap()),
            NaiveDate::from_ymd_opt(2028, 2, 29).unwrap()
        );
        // 31/01 -> clamp para 28/02 - 1 dia = 27/02
        assert_eq!(
            default_cycle_end(NaiveDate::from_ymd_opt(2026, 1, 31).unwrap()),
            NaiveDate::from_ymd_opt(2026, 2, 27).unwrap()
        );
    }

    #[test]
    fn calculates_weeks_in_cycle() {
        let feb_start = NaiveDate::from_ymd_opt(2026, 2, 1).unwrap();
        let feb_end = NaiveDate::from_ymd_opt(2026, 2, 28).unwrap();
        assert_eq!(weeks_in_cycle(feb_start, feb_end), 4);

        let dec_start = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap();
        let dec_end = NaiveDate::from_ymd_opt(2026, 12, 31).unwrap();
        assert_eq!(weeks_in_cycle(dec_start, dec_end), 5);
    }

    #[test]
    fn suggests_quotas_correctly() {
        assert_eq!(suggest_service_quota("weekly", 1, 4), 4);
        assert_eq!(suggest_service_quota("weekly", 1, 5), 5);
        assert_eq!(suggest_service_quota("monthly", 1, 5), 1);
        assert_eq!(suggest_service_quota("cycle", 4, 5), 4);

        assert_eq!(suggest_visits_quota("visits", Some(4), &[4, 1]), 4);
        assert_eq!(suggest_visits_quota("visits", Some(6), &[4, 1]), 6);
        assert_eq!(suggest_visits_quota("monthly", None, &[5, 1]), 5);
    }

    #[test]
    fn distributes_services_by_placement() {
        let quotas = vec![(1, 4), (2, 1)]; // Banho 4x, Tosa 1x

        // Manual (None): só entra Banho
        let none = distribute_services(4, &quotas, LessFrequentPlacement::None);
        assert_eq!(none, vec![vec![1], vec![1], vec![1], vec![1]]);

        // First: Tosa entra na 1ª
        let first = distribute_services(4, &quotas, LessFrequentPlacement::First);
        assert_eq!(first, vec![vec![1, 2], vec![1], vec![1], vec![1]]);

        // Last: Tosa entra na última
        let last = distribute_services(4, &quotas, LessFrequentPlacement::Last);
        assert_eq!(last, vec![vec![1], vec![1], vec![1], vec![1, 2]]);
    }
}
