use serde::{Deserialize, Serialize};

use crate::domain::payment::model::{PaymentItemDetailRow, PaymentRow};

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PaymentSummaryDto {
    pub id: i64,
    pub value: f64,
    pub subtotal: f64,
    pub discount: f64,
    pub r#type: String,
    pub date: String,
    pub notes: Option<String>,
    pub items_count: i64,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PaymentItemDetailDto {
    pub id: i64,
    pub item_type: String,
    pub package_id: Option<i64>,
    pub scheduling_id: Option<i64>,
    pub amount: f64,
    pub dog_id: String,
    pub dog_name: String,
    pub description: String,
    pub item_date: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PaymentDetailDto {
    pub id: i64,
    pub value: f64,
    pub subtotal: f64,
    pub discount: f64,
    pub r#type: String,
    pub date: String,
    pub owner_id: Option<String>,
    pub owner_name: Option<String>,
    pub notes: Option<String>,
    pub items: Vec<PaymentItemDetailDto>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PendingPaymentItemDto {
    pub item_type: String,
    pub package_id: Option<i64>,
    pub scheduling_id: Option<i64>,
    pub dog_id: String,
    pub dog_name: String,
    pub title: String,
    pub subtitle: String,
    pub date: Option<String>,
    pub amount: f64,
    pub is_overdue: bool,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct PaymentItemInput {
    pub item_type: String,
    pub package_id: Option<i64>,
    pub scheduling_id: Option<i64>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct CreatePaymentDto {
    pub owner_id: Option<String>,
    pub items: Vec<PaymentItemInput>,
    pub discount: Option<f64>,
    pub r#type: String,
    pub date: String,
    pub notes: Option<String>,
}

impl From<PaymentRow> for PaymentSummaryDto {
    fn from(row: PaymentRow) -> Self {
        let value = row.value.unwrap_or(0.0);
        let subtotal = row.subtotal.unwrap_or(value + row.discount);
        PaymentSummaryDto {
            id: row.id,
            value,
            subtotal,
            discount: row.discount,
            r#type: row.r#type.unwrap_or_else(|| "pix".to_string()),
            date: row.date.unwrap_or_default(),
            notes: row.notes,
            items_count: row.items_count,
        }
    }
}

impl From<PaymentItemDetailRow> for PaymentItemDetailDto {
    fn from(row: PaymentItemDetailRow) -> Self {
        PaymentItemDetailDto {
            id: row.id,
            item_type: row.item_type,
            package_id: row.package_id,
            scheduling_id: row.scheduling_id,
            amount: row.amount,
            dog_id: row.dog_id,
            dog_name: row.dog_name,
            description: row.description,
            item_date: row.item_date,
        }
    }
}
