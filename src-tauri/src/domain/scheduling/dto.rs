use serde::{Deserialize, Serialize};

use crate::domain::{
    payment::dto::PaymentSummaryDto,
    scheduling::model::{DaySummaryRow, RecurrenceRow, SchedulingRow, SchedulingServiceRow},
};

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SchedulingServiceDto {
    pub service_id: i64,
    pub name: String,
    pub icon: Option<String>,
    pub price: f64,
    pub source: String,
    pub charged: bool,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SchedulingServiceInput {
    pub service_id: i64,
    pub price: f64,
    pub source: String,
    pub charged: bool,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SchedulingDto {
    pub id: i64,
    pub date: String,
    pub time: Option<String>,
    pub status: String,
    pub status_reason: Option<String>,
    pub observations: Option<String>,
    pub payment_status: String,
    pub payment: Option<PaymentSummaryDto>,
    pub total_charged: f64,
    pub package_id: Option<i64>,
    pub package_name: Option<String>,
    pub package_cycle_type: Option<String>,
    pub package_payment_status: Option<String>,
    pub recurrence_id: Option<i64>,
    pub visit_index: Option<i64>,
    pub visits_quota: Option<i64>,
    pub dog_id: String,
    pub dog_name: String,
    pub dog_picture_path: Option<String>,
    pub breed_name: String,
    pub owner_id: Option<String>,
    pub owner_name: Option<String>,
    pub services: Vec<SchedulingServiceDto>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct CreateSchedulingDto {
    pub dog_id: String,
    pub date: String,
    pub time: Option<String>,
    pub observations: Option<String>,
    pub link_active_package: Option<bool>,
    pub allow_over_quota: Option<bool>,
    pub services: Option<Vec<SchedulingServiceInput>>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct DaySummaryDto {
    pub date: String,
    pub total: i64,
    pub fulfilled: i64,
    pub pending_payment: i64,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct RecurrenceDto {
    pub id: i64,
    pub package_id: i64,
    pub interval_weeks: i64,
    pub weekdays: Vec<u32>,
    pub time: Option<String>,
    pub start_date: String,
    pub monthly_services_on: String,
    pub status: String,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SaveRecurrenceDto {
    pub package_id: i64,
    pub interval_weeks: i64,
    pub weekdays: Vec<u32>,
    pub time: Option<String>,
    pub start_date: String,
    pub effective_from: String,
    pub monthly_services_on: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct RecurrencePreviewDto {
    pub dates_to_create: Vec<String>,
    pub conflict_dates: Vec<String>,
    pub removed_dates: Vec<String>,
    pub unscheduled_remaining: i64,
    pub resulting_visits_quota: i64,
    pub cycle_type: String,
}

impl From<SchedulingServiceRow> for SchedulingServiceDto {
    fn from(row: SchedulingServiceRow) -> Self {
        SchedulingServiceDto {
            service_id: row.service_id,
            name: row.service_name.unwrap_or_default(),
            icon: row.service_icon,
            price: row.price.unwrap_or(0.0),
            source: row.source,
            charged: row.charged != 0,
        }
    }
}

impl SchedulingDto {
    pub fn from_parts(row: SchedulingRow, services: Vec<SchedulingServiceDto>) -> Self {
        let total_charged: f64 = services
            .iter()
            .filter(|s| s.charged)
            .map(|s| s.price)
            .sum();

        let payment = row.payment_id.map(|pid| {
            let value = row.payment_value.unwrap_or(0.0);
            let discount = row.payment_discount.unwrap_or(0.0);
            let subtotal = row.payment_subtotal.unwrap_or(value + discount);
            PaymentSummaryDto {
                id: pid,
                value,
                subtotal,
                discount,
                r#type: row.payment_type.unwrap_or_else(|| "pix".to_string()),
                date: row.payment_date.unwrap_or_default(),
                notes: row.payment_notes,
                items_count: row.payment_items_count.unwrap_or(1),
            }
        });

        let package_payment_status = row.package_id.map(|_| {
            if row.package_paid > 0 {
                "paid".to_string()
            } else {
                "pending".to_string()
            }
        });

        SchedulingDto {
            id: row.id,
            date: row.date,
            time: row.time,
            status: row.status,
            status_reason: row.status_reason,
            observations: row.observations,
            payment_status: row.payment_status,
            payment,
            total_charged,
            package_id: row.package_id,
            package_name: row.package_name,
            package_cycle_type: row.package_cycle_type,
            package_payment_status,
            recurrence_id: row.recurrence_id,
            visit_index: row.visit_index,
            visits_quota: row.visits_quota,
            dog_id: row.dog_id,
            dog_name: row.dog_name,
            dog_picture_path: row.dog_picture_path,
            breed_name: row.breed_name,
            owner_id: row.owner_id,
            owner_name: row.owner_name,
            services,
        }
    }
}

impl From<DaySummaryRow> for DaySummaryDto {
    fn from(row: DaySummaryRow) -> Self {
        DaySummaryDto {
            date: row.date,
            total: row.total,
            fulfilled: row.fulfilled,
            pending_payment: row.pending_payment,
        }
    }
}

impl From<RecurrenceRow> for RecurrenceDto {
    fn from(row: RecurrenceRow) -> Self {
        let weekdays = row
            .weekdays
            .split(',')
            .filter_map(|s| s.trim().parse::<u32>().ok())
            .collect();

        RecurrenceDto {
            id: row.id,
            package_id: row.package_id,
            interval_weeks: row.interval_weeks,
            weekdays,
            time: row.time,
            start_date: row.start_date,
            monthly_services_on: row.monthly_services_on,
            status: row.status,
        }
    }
}
