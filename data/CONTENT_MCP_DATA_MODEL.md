# Ecommerce Data Model

## 1) Intent

This schema models a multi-channel ecommerce operating system with store setup, customer identity, catalog, pricing, inventory, checkout, orders, payments, fulfillment, returns, marketing, tax, and operational audit surfaces.

## 2) Canonical DDL

```sql
-- @what: Stores the merchant store/account that owns all ecommerce records.
-- @why: Multi-store commerce needs a tenant root for catalog, orders, payments, and operational policies.
CREATE TABLE IF NOT EXISTS store (
  store_id TEXT PRIMARY KEY,
  store_key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  default_currency_code TEXT NOT NULL,
  default_locale TEXT NOT NULL,
  timezone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- @what: Stores storefront, marketplace, POS, and API sales channels.
-- @why: Availability, pricing, orders, and attribution differ by channel.
CREATE TABLE IF NOT EXISTS sales_channel (
  sales_channel_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  channel_key TEXT NOT NULL,
  channel_type TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(store_id, channel_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores staff/admin users for store operations.
-- @why: Operational actions, approvals, and audit events need accountable actors.
CREATE TABLE IF NOT EXISTS staff_user (
  staff_user_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(store_id, email),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores customer profiles.
-- @why: Orders, sessions, consent, segmentation, and support workflows need a stable customer identity.
CREATE TABLE IF NOT EXISTS customer (
  customer_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  display_name TEXT,
  default_locale TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(store_id, email),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores reusable customer group labels.
-- @why: Pricing, discounts, segmentation, and support policies often target customer groups.
CREATE TABLE IF NOT EXISTS customer_group (
  customer_group_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  group_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(store_id, group_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Links customers to groups.
-- @why: One customer can belong to multiple operational or marketing groups.
CREATE TABLE IF NOT EXISTS customer_group_member (
  customer_group_member_id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  customer_group_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(customer_id, customer_group_id),
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id),
  FOREIGN KEY (customer_group_id) REFERENCES customer_group(customer_group_id)
);

-- @what: Stores customer shipping and billing addresses.
-- @why: Checkout, tax, fulfillment, fraud checks, and returns require historical address records.
CREATE TABLE IF NOT EXISTS customer_address (
  customer_address_id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  address_type TEXT NOT NULL,
  recipient_name TEXT,
  line1 TEXT NOT NULL,
  line2 TEXT,
  city TEXT NOT NULL,
  region TEXT,
  postal_code TEXT,
  country_code TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id)
);

-- @what: Stores customer privacy and marketing consent snapshots.
-- @why: Messaging, tracking, and regulatory compliance require explicit consent evidence.
CREATE TABLE IF NOT EXISTS customer_consent (
  customer_consent_id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  consent_type TEXT NOT NULL,
  status TEXT NOT NULL,
  evidence_ref TEXT,
  captured_at TEXT NOT NULL,
  expires_at TEXT,
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id)
);

-- @what: Stores customer web/app sessions.
-- @why: Cart attribution, device continuity, and fraud analysis need session context.
CREATE TABLE IF NOT EXISTS customer_session (
  customer_session_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  customer_id TEXT,
  sales_channel_id TEXT NOT NULL,
  anonymous_id TEXT,
  user_agent_hash TEXT,
  ip_hash TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  FOREIGN KEY (store_id) REFERENCES store(store_id),
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id),
  FOREIGN KEY (sales_channel_id) REFERENCES sales_channel(sales_channel_id)
);

-- @what: Stores the canonical sellable product family.
-- @why: Products group variants, media, collections, SEO, and merchant-facing lifecycle state.
CREATE TABLE IF NOT EXISTS product (
  product_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  product_key TEXT NOT NULL,
  title TEXT NOT NULL,
  vendor TEXT,
  product_type TEXT,
  status TEXT NOT NULL DEFAULT draft,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(store_id, product_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores sellable SKU-level product variants.
-- @why: Price, inventory, barcode, weight, and fulfillment behavior are variant-specific.
CREATE TABLE IF NOT EXISTS product_variant (
  product_variant_id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  sku TEXT,
  barcode TEXT,
  title TEXT NOT NULL,
  weight_grams INTEGER,
  requires_shipping INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(product_id, sku),
  FOREIGN KEY (product_id) REFERENCES product(product_id)
);

-- @what: Stores option names such as size or color.
-- @why: Variant choice dimensions must remain ordered and product-scoped.
CREATE TABLE IF NOT EXISTS product_option (
  product_option_id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  option_name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(product_id, option_name),
  FOREIGN KEY (product_id) REFERENCES product(product_id)
);

-- @what: Stores allowed values for a product option.
-- @why: Option values need stable IDs for variant mapping and merchandising.
CREATE TABLE IF NOT EXISTS product_option_value (
  product_option_value_id TEXT PRIMARY KEY,
  product_option_id TEXT NOT NULL,
  option_value TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(product_option_id, option_value),
  FOREIGN KEY (product_option_id) REFERENCES product_option(product_option_id)
);

-- @what: Links variants to selected option values.
-- @why: A variant is defined by a combination of option values.
CREATE TABLE IF NOT EXISTS product_variant_option_value (
  product_variant_option_value_id TEXT PRIMARY KEY,
  product_variant_id TEXT NOT NULL,
  product_option_value_id TEXT NOT NULL,
  UNIQUE(product_variant_id, product_option_value_id),
  FOREIGN KEY (product_variant_id) REFERENCES product_variant(product_variant_id),
  FOREIGN KEY (product_option_value_id) REFERENCES product_option_value(product_option_value_id)
);

-- @what: Stores product and variant media.
-- @why: Ecommerce merchandising needs ordered images, videos, and rich media per sellable object.
CREATE TABLE IF NOT EXISTS product_media (
  product_media_id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  product_variant_id TEXT,
  media_type TEXT NOT NULL,
  media_url TEXT NOT NULL,
  alt_text TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES product(product_id),
  FOREIGN KEY (product_variant_id) REFERENCES product_variant(product_variant_id)
);

-- @what: Stores merchandising collections.
-- @why: Navigation, campaigns, and channel publication often operate on product sets.
CREATE TABLE IF NOT EXISTS collection (
  collection_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  collection_key TEXT NOT NULL,
  title TEXT NOT NULL,
  collection_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(store_id, collection_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Links products to collections.
-- @why: Products can appear in many manual or rule-generated collections.
CREATE TABLE IF NOT EXISTS collection_product (
  collection_product_id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(collection_id, product_id),
  FOREIGN KEY (collection_id) REFERENCES collection(collection_id),
  FOREIGN KEY (product_id) REFERENCES product(product_id)
);

-- @what: Stores channel-level product publication state.
-- @why: A product can be available on one sales channel and hidden on another.
CREATE TABLE IF NOT EXISTS product_channel_listing (
  product_channel_listing_id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  sales_channel_id TEXT NOT NULL,
  listing_status TEXT NOT NULL DEFAULT draft,
  published_at TEXT,
  external_listing_ref TEXT,
  UNIQUE(product_id, sales_channel_id),
  FOREIGN KEY (product_id) REFERENCES product(product_id),
  FOREIGN KEY (sales_channel_id) REFERENCES sales_channel(sales_channel_id)
);

-- @what: Stores named price lists.
-- @why: Markets, B2B groups, and promotions need price surfaces separate from products.
CREATE TABLE IF NOT EXISTS price_list (
  price_list_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  price_list_key TEXT NOT NULL,
  currency_code TEXT NOT NULL,
  customer_group_id TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(store_id, price_list_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id),
  FOREIGN KEY (customer_group_id) REFERENCES customer_group(customer_group_id)
);

-- @what: Stores variant prices inside a price list.
-- @why: Variant prices are versionable values scoped to currency and customer segment.
CREATE TABLE IF NOT EXISTS price_list_item (
  price_list_item_id TEXT PRIMARY KEY,
  price_list_id TEXT NOT NULL,
  product_variant_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  compare_at_amount_minor INTEGER,
  valid_from TEXT,
  valid_to TEXT,
  UNIQUE(price_list_id, product_variant_id),
  FOREIGN KEY (price_list_id) REFERENCES price_list(price_list_id),
  FOREIGN KEY (product_variant_id) REFERENCES product_variant(product_variant_id)
);

-- @what: Stores tax regions.
-- @why: Tax calculation depends on destination and merchant registration regions.
CREATE TABLE IF NOT EXISTS tax_zone (
  tax_zone_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  zone_key TEXT NOT NULL,
  country_code TEXT NOT NULL,
  region TEXT,
  status TEXT NOT NULL DEFAULT active,
  UNIQUE(store_id, zone_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores tax rates for zones and product tax classes.
-- @why: Order and refund tax lines need deterministic rate evidence.
CREATE TABLE IF NOT EXISTS tax_rate (
  tax_rate_id TEXT PRIMARY KEY,
  tax_zone_id TEXT NOT NULL,
  tax_class_key TEXT NOT NULL,
  rate_basis_points INTEGER NOT NULL,
  valid_from TEXT NOT NULL,
  valid_to TEXT,
  FOREIGN KEY (tax_zone_id) REFERENCES tax_zone(tax_zone_id)
);

-- @what: Stores physical or logical stock locations.
-- @why: Availability, routing, transfers, and fulfillment require location-specific inventory.
CREATE TABLE IF NOT EXISTS warehouse (
  warehouse_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  warehouse_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  address_ref TEXT,
  status TEXT NOT NULL DEFAULT active,
  UNIQUE(store_id, warehouse_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores inventory identity for each variant.
-- @why: Multiple variants or bundles can map to inventory tracking units.
CREATE TABLE IF NOT EXISTS inventory_item (
  inventory_item_id TEXT PRIMARY KEY,
  product_variant_id TEXT NOT NULL,
  inventory_sku TEXT NOT NULL,
  tracked INTEGER NOT NULL DEFAULT 1,
  safety_stock INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(inventory_sku),
  FOREIGN KEY (product_variant_id) REFERENCES product_variant(product_variant_id)
);

-- @what: Stores on-hand and available inventory per warehouse.
-- @why: Stock availability must be computed at the warehouse-item level.
CREATE TABLE IF NOT EXISTS inventory_level (
  inventory_level_id TEXT PRIMARY KEY,
  inventory_item_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  on_hand_quantity INTEGER NOT NULL DEFAULT 0,
  reserved_quantity INTEGER NOT NULL DEFAULT 0,
  available_quantity INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE(inventory_item_id, warehouse_id),
  FOREIGN KEY (inventory_item_id) REFERENCES inventory_item(inventory_item_id),
  FOREIGN KEY (warehouse_id) REFERENCES warehouse(warehouse_id)
);

-- @what: Stores temporary stock holds for carts, checkouts, and orders.
-- @why: High-concurrency checkout needs explicit reservation lifecycle.
CREATE TABLE IF NOT EXISTS inventory_reservation (
  inventory_reservation_id TEXT PRIMARY KEY,
  inventory_item_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  reservation_source_type TEXT NOT NULL,
  reservation_source_id TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (inventory_item_id) REFERENCES inventory_item(inventory_item_id),
  FOREIGN KEY (warehouse_id) REFERENCES warehouse(warehouse_id)
);

-- @what: Stores immutable stock movement ledger entries.
-- @why: Receiving, adjustment, reservation, shipment, and return events must be auditable.
CREATE TABLE IF NOT EXISTS stock_movement (
  stock_movement_id TEXT PRIMARY KEY,
  inventory_item_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  movement_type TEXT NOT NULL,
  quantity_delta INTEGER NOT NULL,
  source_type TEXT,
  source_id TEXT,
  occurred_at TEXT NOT NULL,
  FOREIGN KEY (inventory_item_id) REFERENCES inventory_item(inventory_item_id),
  FOREIGN KEY (warehouse_id) REFERENCES warehouse(warehouse_id)
);

-- @what: Stores product suppliers.
-- @why: Procurement, lead times, and supplier SKUs are separate from merchant catalog records.
CREATE TABLE IF NOT EXISTS supplier (
  supplier_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  supplier_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  UNIQUE(store_id, supplier_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores purchase orders to suppliers.
-- @why: Inbound replenishment requires a planned receiving document.
CREATE TABLE IF NOT EXISTS purchase_order (
  purchase_order_id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT draft,
  ordered_at TEXT,
  expected_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (supplier_id) REFERENCES supplier(supplier_id),
  FOREIGN KEY (warehouse_id) REFERENCES warehouse(warehouse_id)
);

-- @what: Stores purchase order lines.
-- @why: Receiving and landed cost analysis happen per inventory item.
CREATE TABLE IF NOT EXISTS purchase_order_line (
  purchase_order_line_id TEXT PRIMARY KEY,
  purchase_order_id TEXT NOT NULL,
  inventory_item_id TEXT NOT NULL,
  ordered_quantity INTEGER NOT NULL,
  received_quantity INTEGER NOT NULL DEFAULT 0,
  unit_cost_minor INTEGER,
  FOREIGN KEY (purchase_order_id) REFERENCES purchase_order(purchase_order_id),
  FOREIGN KEY (inventory_item_id) REFERENCES inventory_item(inventory_item_id)
);

-- @what: Stores active shopping carts.
-- @why: Carts preserve intent before checkout and can outlive one browser session.
CREATE TABLE IF NOT EXISTS cart (
  cart_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  customer_id TEXT,
  customer_session_id TEXT,
  sales_channel_id TEXT NOT NULL,
  currency_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (store_id) REFERENCES store(store_id),
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id),
  FOREIGN KEY (customer_session_id) REFERENCES customer_session(customer_session_id),
  FOREIGN KEY (sales_channel_id) REFERENCES sales_channel(sales_channel_id)
);

-- @what: Stores cart line items.
-- @why: Quantity, price snapshot, and reservation state must be explicit before checkout.
CREATE TABLE IF NOT EXISTS cart_line (
  cart_line_id TEXT PRIMARY KEY,
  cart_id TEXT NOT NULL,
  product_variant_id TEXT NOT NULL,
  inventory_reservation_id TEXT,
  quantity INTEGER NOT NULL,
  unit_price_minor INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (cart_id) REFERENCES cart(cart_id),
  FOREIGN KEY (product_variant_id) REFERENCES product_variant(product_variant_id),
  FOREIGN KEY (inventory_reservation_id) REFERENCES inventory_reservation(inventory_reservation_id)
);

-- @what: Stores checkout state derived from a cart.
-- @why: Address, shipping, tax, payment, and fraud checks evolve during checkout before order creation.
CREATE TABLE IF NOT EXISTS checkout (
  checkout_id TEXT PRIMARY KEY,
  cart_id TEXT NOT NULL,
  customer_id TEXT,
  billing_address_id TEXT,
  shipping_address_id TEXT,
  checkout_status TEXT NOT NULL DEFAULT open,
  subtotal_minor INTEGER NOT NULL DEFAULT 0,
  discount_minor INTEGER NOT NULL DEFAULT 0,
  tax_minor INTEGER NOT NULL DEFAULT 0,
  shipping_minor INTEGER NOT NULL DEFAULT 0,
  total_minor INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (cart_id) REFERENCES cart(cart_id),
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id),
  FOREIGN KEY (billing_address_id) REFERENCES customer_address(customer_address_id),
  FOREIGN KEY (shipping_address_id) REFERENCES customer_address(customer_address_id)
);

-- @what: Stores checkout line price and tax snapshots.
-- @why: Checkout totals need line-level evidence before conversion to an order.
CREATE TABLE IF NOT EXISTS checkout_line (
  checkout_line_id TEXT PRIMARY KEY,
  checkout_id TEXT NOT NULL,
  cart_line_id TEXT NOT NULL,
  product_variant_id TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price_minor INTEGER NOT NULL,
  line_total_minor INTEGER NOT NULL,
  FOREIGN KEY (checkout_id) REFERENCES checkout(checkout_id),
  FOREIGN KEY (cart_line_id) REFERENCES cart_line(cart_line_id),
  FOREIGN KEY (product_variant_id) REFERENCES product_variant(product_variant_id)
);

-- @what: Stores customer orders.
-- @why: Orders are the commercial contract after checkout acceptance.
CREATE TABLE IF NOT EXISTS customer_order (
  order_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  checkout_id TEXT,
  customer_id TEXT,
  sales_channel_id TEXT NOT NULL,
  order_number TEXT NOT NULL,
  order_status TEXT NOT NULL DEFAULT pending,
  payment_status TEXT NOT NULL DEFAULT unpaid,
  fulfillment_status TEXT NOT NULL DEFAULT unfulfilled,
  currency_code TEXT NOT NULL,
  total_minor INTEGER NOT NULL,
  placed_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(store_id, order_number),
  FOREIGN KEY (store_id) REFERENCES store(store_id),
  FOREIGN KEY (checkout_id) REFERENCES checkout(checkout_id),
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id),
  FOREIGN KEY (sales_channel_id) REFERENCES sales_channel(sales_channel_id)
);

-- @what: Stores order line items.
-- @why: Fulfillment, returns, refunds, and revenue reporting happen at line granularity.
CREATE TABLE IF NOT EXISTS order_line (
  order_line_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  product_variant_id TEXT NOT NULL,
  title_snapshot TEXT NOT NULL,
  sku_snapshot TEXT,
  quantity INTEGER NOT NULL,
  unit_price_minor INTEGER NOT NULL,
  discount_minor INTEGER NOT NULL DEFAULT 0,
  tax_minor INTEGER NOT NULL DEFAULT 0,
  line_total_minor INTEGER NOT NULL,
  FOREIGN KEY (order_id) REFERENCES customer_order(order_id),
  FOREIGN KEY (product_variant_id) REFERENCES product_variant(product_variant_id)
);

-- @what: Stores order state transitions.
-- @why: Support, fraud, fulfillment, and payment workflows need an auditable status timeline.
CREATE TABLE IF NOT EXISTS order_status_history (
  order_status_history_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  previous_status TEXT,
  next_status TEXT NOT NULL,
  changed_by_staff_user_id TEXT,
  reason TEXT,
  changed_at TEXT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES customer_order(order_id),
  FOREIGN KEY (changed_by_staff_user_id) REFERENCES staff_user(staff_user_id)
);

-- @what: Stores operational notes attached to orders.
-- @why: Customer service and fulfillment exceptions need human-readable context.
CREATE TABLE IF NOT EXISTS order_note (
  order_note_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  staff_user_id TEXT,
  note_text TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT internal,
  created_at TEXT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES customer_order(order_id),
  FOREIGN KEY (staff_user_id) REFERENCES staff_user(staff_user_id)
);

-- @what: Stores order-level charges and credits such as shipping, handling, or manual adjustments.
-- @why: Totals must explain every amount not represented by a product line.
CREATE TABLE IF NOT EXISTS order_adjustment (
  order_adjustment_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  adjustment_type TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES customer_order(order_id)
);

-- @what: Stores tax amount evidence for checkout, order, and refund lines.
-- @why: Tax reporting requires line-level calculated amounts and rate references.
CREATE TABLE IF NOT EXISTS tax_line (
  tax_line_id TEXT PRIMARY KEY,
  tax_rate_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  taxable_amount_minor INTEGER NOT NULL,
  tax_amount_minor INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (tax_rate_id) REFERENCES tax_rate(tax_rate_id)
);

-- @what: Stores external payment service providers.
-- @why: Payment methods, intents, transactions, refunds, and disputes need provider scoping.
CREATE TABLE IF NOT EXISTS payment_provider (
  payment_provider_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  provider_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  UNIQUE(store_id, provider_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores customer payment instruments or references.
-- @why: Reuse, mandates, risk checks, and payment attempts need stable method metadata.
CREATE TABLE IF NOT EXISTS payment_method (
  payment_method_id TEXT PRIMARY KEY,
  customer_id TEXT,
  payment_provider_id TEXT NOT NULL,
  method_type TEXT NOT NULL,
  provider_method_ref TEXT NOT NULL,
  display_label TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id),
  FOREIGN KEY (payment_provider_id) REFERENCES payment_provider(payment_provider_id)
);

-- @what: Stores payment authorization/capture intent for a checkout or order.
-- @why: Payment workflows can span multiple transactions and asynchronous provider events.
CREATE TABLE IF NOT EXISTS payment_intent (
  payment_intent_id TEXT PRIMARY KEY,
  checkout_id TEXT,
  order_id TEXT,
  payment_provider_id TEXT NOT NULL,
  payment_method_id TEXT,
  amount_minor INTEGER NOT NULL,
  currency_code TEXT NOT NULL,
  intent_status TEXT NOT NULL DEFAULT requires_payment_method,
  provider_intent_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (checkout_id) REFERENCES checkout(checkout_id),
  FOREIGN KEY (order_id) REFERENCES customer_order(order_id),
  FOREIGN KEY (payment_provider_id) REFERENCES payment_provider(payment_provider_id),
  FOREIGN KEY (payment_method_id) REFERENCES payment_method(payment_method_id)
);

-- @what: Stores individual payment provider transactions.
-- @why: Authorizations, captures, voids, and failures must be auditable separately from intents.
CREATE TABLE IF NOT EXISTS payment_transaction (
  payment_transaction_id TEXT PRIMARY KEY,
  payment_intent_id TEXT NOT NULL,
  transaction_type TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  provider_transaction_ref TEXT,
  transaction_status TEXT NOT NULL,
  failure_code TEXT,
  processed_at TEXT NOT NULL,
  FOREIGN KEY (payment_intent_id) REFERENCES payment_intent(payment_intent_id)
);

-- @what: Stores refund headers.
-- @why: Refunds can contain multiple order lines, adjustments, and payment transactions.
CREATE TABLE IF NOT EXISTS refund (
  refund_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  payment_transaction_id TEXT,
  refund_status TEXT NOT NULL DEFAULT pending,
  amount_minor INTEGER NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL,
  processed_at TEXT,
  FOREIGN KEY (order_id) REFERENCES customer_order(order_id),
  FOREIGN KEY (payment_transaction_id) REFERENCES payment_transaction(payment_transaction_id)
);

-- @what: Stores refunded quantities and amounts per order line.
-- @why: Partial refunds and return-linked refunds need precise line mapping.
CREATE TABLE IF NOT EXISTS refund_line (
  refund_line_id TEXT PRIMARY KEY,
  refund_id TEXT NOT NULL,
  order_line_id TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  amount_minor INTEGER NOT NULL,
  FOREIGN KEY (refund_id) REFERENCES refund(refund_id),
  FOREIGN KEY (order_line_id) REFERENCES order_line(order_line_id)
);

-- @what: Stores payment disputes and chargebacks.
-- @why: Dispute evidence, status, and financial risk are provider-driven and order-linked.
CREATE TABLE IF NOT EXISTS dispute (
  dispute_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  payment_transaction_id TEXT NOT NULL,
  provider_dispute_ref TEXT NOT NULL,
  dispute_status TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  opened_at TEXT NOT NULL,
  due_at TEXT,
  FOREIGN KEY (order_id) REFERENCES customer_order(order_id),
  FOREIGN KEY (payment_transaction_id) REFERENCES payment_transaction(payment_transaction_id)
);

-- @what: Stores merchant payout batches.
-- @why: Settlement reconciliation needs provider payout records linked to payment transactions.
CREATE TABLE IF NOT EXISTS payout (
  payout_id TEXT PRIMARY KEY,
  payment_provider_id TEXT NOT NULL,
  provider_payout_ref TEXT NOT NULL,
  payout_status TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  currency_code TEXT NOT NULL,
  arrival_date TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (payment_provider_id) REFERENCES payment_provider(payment_provider_id)
);

-- @what: Links payment transactions to payout batches.
-- @why: Reconciliation requires many transaction rows per payout.
CREATE TABLE IF NOT EXISTS payout_transaction (
  payout_transaction_id TEXT PRIMARY KEY,
  payout_id TEXT NOT NULL,
  payment_transaction_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  UNIQUE(payout_id, payment_transaction_id),
  FOREIGN KEY (payout_id) REFERENCES payout(payout_id),
  FOREIGN KEY (payment_transaction_id) REFERENCES payment_transaction(payment_transaction_id)
);

-- @what: Stores carrier integrations and service levels.
-- @why: Fulfillment rating, labels, and tracking are carrier-service specific.
CREATE TABLE IF NOT EXISTS carrier_service (
  carrier_service_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  carrier_key TEXT NOT NULL,
  service_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  UNIQUE(store_id, carrier_key, service_name),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores fulfillable order partitions.
-- @why: One order can split across warehouses, dropshippers, or shipment batches.
CREATE TABLE IF NOT EXISTS fulfillment_order (
  fulfillment_order_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  warehouse_id TEXT,
  fulfillment_status TEXT NOT NULL DEFAULT open,
  assigned_at TEXT,
  closed_at TEXT,
  FOREIGN KEY (order_id) REFERENCES customer_order(order_id),
  FOREIGN KEY (warehouse_id) REFERENCES warehouse(warehouse_id)
);

-- @what: Stores fulfillment quantities per order line.
-- @why: Split shipments and partial fulfillment need line-level tracking.
CREATE TABLE IF NOT EXISTS fulfillment_line (
  fulfillment_line_id TEXT PRIMARY KEY,
  fulfillment_order_id TEXT NOT NULL,
  order_line_id TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  FOREIGN KEY (fulfillment_order_id) REFERENCES fulfillment_order(fulfillment_order_id),
  FOREIGN KEY (order_line_id) REFERENCES order_line(order_line_id)
);

-- @what: Stores outbound shipment records.
-- @why: Labels, tracking numbers, carrier events, and shipment cost are shipment-scoped.
CREATE TABLE IF NOT EXISTS shipment (
  shipment_id TEXT PRIMARY KEY,
  fulfillment_order_id TEXT NOT NULL,
  carrier_service_id TEXT,
  tracking_number TEXT,
  shipment_status TEXT NOT NULL DEFAULT label_created,
  shipped_at TEXT,
  delivered_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (fulfillment_order_id) REFERENCES fulfillment_order(fulfillment_order_id),
  FOREIGN KEY (carrier_service_id) REFERENCES carrier_service(carrier_service_id)
);

-- @what: Stores carrier tracking events.
-- @why: Customer notifications and delivery exception workflows need event history.
CREATE TABLE IF NOT EXISTS shipment_event (
  shipment_event_id TEXT PRIMARY KEY,
  shipment_id TEXT NOT NULL,
  event_code TEXT NOT NULL,
  event_message TEXT,
  event_location TEXT,
  occurred_at TEXT NOT NULL,
  FOREIGN KEY (shipment_id) REFERENCES shipment(shipment_id)
);

-- @what: Stores return merchandise authorization requests.
-- @why: Returns have their own approval, receiving, refund, and exchange lifecycle.
CREATE TABLE IF NOT EXISTS return_request (
  return_request_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  customer_id TEXT,
  return_status TEXT NOT NULL DEFAULT requested,
  reason TEXT,
  requested_at TEXT NOT NULL,
  closed_at TEXT,
  FOREIGN KEY (order_id) REFERENCES customer_order(order_id),
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id)
);

-- @what: Stores returned quantities per order line.
-- @why: Return approvals, receiving, and refunds need line-level mapping.
CREATE TABLE IF NOT EXISTS return_line (
  return_line_id TEXT PRIMARY KEY,
  return_request_id TEXT NOT NULL,
  order_line_id TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  disposition TEXT,
  received_quantity INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (return_request_id) REFERENCES return_request(return_request_id),
  FOREIGN KEY (order_line_id) REFERENCES order_line(order_line_id)
);

-- @what: Stores discount definitions.
-- @why: Promotions need reusable rules with eligibility, timing, and value configuration.
CREATE TABLE IF NOT EXISTS discount (
  discount_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  discount_code TEXT,
  discount_type TEXT NOT NULL,
  value_type TEXT NOT NULL,
  value_amount INTEGER NOT NULL,
  starts_at TEXT,
  ends_at TEXT,
  status TEXT NOT NULL DEFAULT active,
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores discount applications to checkout or order sources.
-- @why: Redemption evidence connects promotions to revenue and abuse controls.
CREATE TABLE IF NOT EXISTS discount_redemption (
  discount_redemption_id TEXT PRIMARY KEY,
  discount_id TEXT NOT NULL,
  customer_id TEXT,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  redeemed_at TEXT NOT NULL,
  FOREIGN KEY (discount_id) REFERENCES discount(discount_id),
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id)
);

-- @what: Stores gift card balances.
-- @why: Gift cards are stored-value instruments with independent balance lifecycle.
CREATE TABLE IF NOT EXISTS gift_card (
  gift_card_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  customer_id TEXT,
  code_hash TEXT NOT NULL,
  initial_balance_minor INTEGER NOT NULL,
  current_balance_minor INTEGER NOT NULL,
  currency_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  issued_at TEXT NOT NULL,
  expires_at TEXT,
  UNIQUE(store_id, code_hash),
  FOREIGN KEY (store_id) REFERENCES store(store_id),
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id)
);

-- @what: Stores gift card balance movements.
-- @why: Issuance, redemption, adjustment, and refund movements must be ledgered.
CREATE TABLE IF NOT EXISTS gift_card_transaction (
  gift_card_transaction_id TEXT PRIMARY KEY,
  gift_card_id TEXT NOT NULL,
  order_id TEXT,
  transaction_type TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  occurred_at TEXT NOT NULL,
  FOREIGN KEY (gift_card_id) REFERENCES gift_card(gift_card_id),
  FOREIGN KEY (order_id) REFERENCES customer_order(order_id)
);

-- @what: Stores marketing campaigns.
-- @why: Discounts, channels, collections, and order attribution need a campaign object.
CREATE TABLE IF NOT EXISTS campaign (
  campaign_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  campaign_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  starts_at TEXT,
  ends_at TEXT,
  status TEXT NOT NULL DEFAULT draft,
  UNIQUE(store_id, campaign_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores reusable customer segments.
-- @why: Campaigns, discounts, email sync, and analytics need auditable segment definitions.
CREATE TABLE IF NOT EXISTS customer_segment (
  customer_segment_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  segment_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  definition_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT active,
  UNIQUE(store_id, segment_key),
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores customer membership in computed or manual segments.
-- @why: Segment snapshots explain campaign eligibility and targeting decisions.
CREATE TABLE IF NOT EXISTS customer_segment_member (
  customer_segment_member_id TEXT PRIMARY KEY,
  customer_segment_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  included_at TEXT NOT NULL,
  UNIQUE(customer_segment_id, customer_id),
  FOREIGN KEY (customer_segment_id) REFERENCES customer_segment(customer_segment_id),
  FOREIGN KEY (customer_id) REFERENCES customer(customer_id)
);

-- @what: Stores currency conversion rates.
-- @why: Multi-currency storefronts and reporting require dated exchange-rate evidence.
CREATE TABLE IF NOT EXISTS currency_rate (
  currency_rate_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  base_currency_code TEXT NOT NULL,
  quote_currency_code TEXT NOT NULL,
  rate_decimal TEXT NOT NULL,
  valid_at TEXT NOT NULL,
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores webhook subscriptions for outbound integrations.
-- @why: External systems subscribe to order, product, inventory, and customer changes.
CREATE TABLE IF NOT EXISTS webhook_subscription (
  webhook_subscription_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  topic_key TEXT NOT NULL,
  target_url_hash TEXT NOT NULL,
  secret_ref TEXT,
  status TEXT NOT NULL DEFAULT active,
  created_at TEXT NOT NULL,
  FOREIGN KEY (store_id) REFERENCES store(store_id)
);

-- @what: Stores webhook delivery attempts.
-- @why: Integration reliability needs retryable, inspectable delivery history.
CREATE TABLE IF NOT EXISTS webhook_delivery (
  webhook_delivery_id TEXT PRIMARY KEY,
  webhook_subscription_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  delivery_status TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TEXT,
  next_retry_at TEXT,
  FOREIGN KEY (webhook_subscription_id) REFERENCES webhook_subscription(webhook_subscription_id)
);

-- @what: Stores immutable operational audit events.
-- @why: Admin changes, financial actions, and configuration edits require forensic history.
CREATE TABLE IF NOT EXISTS audit_log (
  audit_log_id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  staff_user_id TEXT,
  event_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload_ref TEXT,
  occurred_at TEXT NOT NULL,
  FOREIGN KEY (store_id) REFERENCES store(store_id),
  FOREIGN KEY (staff_user_id) REFERENCES staff_user(staff_user_id)
);

CREATE INDEX IF NOT EXISTS idx_sales_channel_store ON sales_channel(store_id, status);
CREATE INDEX IF NOT EXISTS idx_customer_store_email ON customer(store_id, email);
CREATE INDEX IF NOT EXISTS idx_customer_session_customer ON customer_session(customer_id, started_at);
CREATE INDEX IF NOT EXISTS idx_product_store_status ON product(store_id, status);
CREATE INDEX IF NOT EXISTS idx_product_variant_product ON product_variant(product_id, status);
CREATE INDEX IF NOT EXISTS idx_collection_product_product ON collection_product(product_id, collection_id);
CREATE INDEX IF NOT EXISTS idx_price_list_item_variant ON price_list_item(product_variant_id, price_list_id);
CREATE INDEX IF NOT EXISTS idx_inventory_level_item ON inventory_level(inventory_item_id, warehouse_id);
CREATE INDEX IF NOT EXISTS idx_stock_movement_item_time ON stock_movement(inventory_item_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_cart_customer ON cart(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_checkout_cart ON checkout(cart_id, checkout_status);
CREATE INDEX IF NOT EXISTS idx_order_customer_time ON customer_order(customer_id, placed_at);
CREATE INDEX IF NOT EXISTS idx_order_line_order ON order_line(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_intent_order ON payment_intent(order_id, intent_status);
CREATE INDEX IF NOT EXISTS idx_payment_transaction_intent ON payment_transaction(payment_intent_id, processed_at);
CREATE INDEX IF NOT EXISTS idx_fulfillment_order_order ON fulfillment_order(order_id, fulfillment_status);
CREATE INDEX IF NOT EXISTS idx_shipment_fulfillment ON shipment(fulfillment_order_id, shipment_status);
CREATE INDEX IF NOT EXISTS idx_return_request_order ON return_request(order_id, return_status);
CREATE INDEX IF NOT EXISTS idx_discount_redemption_customer ON discount_redemption(customer_id, redeemed_at);
CREATE INDEX IF NOT EXISTS idx_webhook_delivery_retry ON webhook_delivery(delivery_status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(entity_type, entity_id, occurred_at);
```
