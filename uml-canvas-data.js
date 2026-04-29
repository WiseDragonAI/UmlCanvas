/*
 * WHY: Keep ecommerce model facts separate from page rendering.
 * WHAT: Provides domain groupings, flows, lifecycle facts, and evidence citations for the visualization.
 */

export const modelSummary = {
  title: "Ecommerce UML Data Model",
  status: "Standalone ecommerce operating model",
  sourceRoot: "data/ecommerce-data-model.md",
  purpose:
    "A multi-channel commerce system covering catalog, inventory, cart, checkout, orders, payments, fulfillment, returns, marketing, and operations.",
  invariant:
    "Commercial truth is ledgered through explicit order, payment, inventory, fulfillment, refund, and audit records.",
  scope: ["Storefront", "Marketplace", "POS", "B2B", "Warehouse", "Payments"],
  postTypes: ["physical goods", "digital goods", "gift cards", "returns"],
};

export const tabRegistry = [
  {
    id: "model",
    label: "Model Map",
    status: "ready",
    description: "Current comprehension view.",
  },
  {
    id: "future-1",
    label: "TBD",
    status: "tbd",
    description: "Reserved tab slot.",
  },
  {
    id: "future-2",
    label: "TBD",
    status: "tbd",
    description: "Reserved tab slot.",
  },
  {
    id: "future-3",
    label: "TBD",
    status: "tbd",
    description: "Reserved tab slot.",
  },
];

export const domains = [
  {
    id: "platform",
    title: "Platform Setup",
    strapline: "Store, channels, staff, and money context.",
    accent: "sky",
    role: "Tenant root",
    tables: ["store", "sales_channel", "staff_user", "currency_rate"],
    rules: ["Every commercial record resolves to one store.", "Channel and currency context are explicit."],
    inputs: ["merchant setup", "staff setup", "channel activation"],
    outputs: ["store_id", "sales_channel_id", "currency evidence"],
  },
  {
    id: "customer",
    title: "Customer Identity",
    strapline: "Profiles, addresses, sessions, groups, and consent.",
    accent: "emerald",
    role: "Buyer namespace",
    tables: ["customer", "customer_group", "customer_group_member", "customer_address", "customer_consent", "customer_session"],
    rules: ["Consent is explicit.", "Sessions can be anonymous or customer-linked.", "Groups are many-to-many."],
    inputs: ["signup", "checkout identity", "marketing consent"],
    outputs: ["customer_id", "address evidence", "consent snapshot"],
  },
  {
    id: "catalog",
    title: "Catalog",
    strapline: "Products, variants, options, media, collections, and listings.",
    accent: "purple",
    role: "Sellable surface",
    tables: ["product", "product_variant", "product_option", "product_option_value", "product_variant_option_value", "product_media", "collection", "collection_product", "product_channel_listing"],
    rules: ["Products group variants.", "Variant choices are option-value combinations.", "Channel publication is independent."],
    inputs: ["merchant catalog", "media assets", "channel listing"],
    outputs: ["product_variant_id", "collection membership", "listing state"],
  },
  {
    id: "pricing",
    title: "Pricing and Tax",
    strapline: "Price lists, price rows, tax zones, rates, and tax evidence.",
    accent: "gold",
    role: "Amount logic",
    tables: ["price_list", "price_list_item", "tax_zone", "tax_rate", "tax_line"],
    rules: ["Prices are variant-scoped.", "Tax lines preserve calculated evidence.", "Rates are dated."],
    inputs: ["price book", "destination", "tax class"],
    outputs: ["unit price", "tax rate", "tax amount"],
  },
  {
    id: "inventory",
    title: "Inventory",
    strapline: "Warehouses, stock, reservations, movements, suppliers, and purchase orders.",
    accent: "green",
    role: "Stock truth",
    tables: ["warehouse", "inventory_item", "inventory_level", "inventory_reservation", "stock_movement", "supplier", "purchase_order", "purchase_order_line"],
    rules: ["Stock movement is ledgered.", "Reservations are source-linked.", "Availability is warehouse-specific."],
    inputs: ["receiving", "reservation", "shipment", "adjustment"],
    outputs: ["available quantity", "stock movement", "purchase line"],
  },
  {
    id: "commerce",
    title: "Commerce Flow",
    strapline: "Cart, checkout, order, order lines, adjustments, status, and notes.",
    accent: "orange",
    role: "Commercial contract",
    tables: ["cart", "cart_line", "checkout", "checkout_line", "customer_order", "order_line", "order_status_history", "order_note", "order_adjustment"],
    rules: ["Checkout snapshots become orders.", "Order lines drive fulfillment and refunds.", "Status history is auditable."],
    inputs: ["cart intent", "checkout acceptance", "staff action"],
    outputs: ["order_id", "order_line_id", "status history"],
  },
  {
    id: "payments",
    title: "Payments",
    strapline: "Providers, methods, intents, transactions, refunds, disputes, and settlement.",
    accent: "pink",
    role: "Financial rail",
    tables: ["payment_provider", "payment_method", "payment_intent", "payment_transaction", "refund", "refund_line", "dispute", "payout", "payout_transaction"],
    rules: ["Payment intents own provider workflow.", "Transactions are immutable events.", "Payouts reconcile many transactions."],
    inputs: ["authorization", "capture", "refund", "chargeback"],
    outputs: ["transaction", "refund evidence", "settlement mapping"],
  },
  {
    id: "fulfillment",
    title: "Fulfillment",
    strapline: "Fulfillment orders, lines, shipments, tracking, returns, and return lines.",
    accent: "teal",
    role: "Physical execution",
    tables: ["carrier_service", "fulfillment_order", "fulfillment_line", "shipment", "shipment_event", "return_request", "return_line"],
    rules: ["Orders can split into multiple fulfillment orders.", "Shipments carry tracking events.", "Returns map back to order lines."],
    inputs: ["warehouse assignment", "carrier event", "return request"],
    outputs: ["shipment", "tracking event", "return line"],
  },
  {
    id: "marketing",
    title: "Marketing and Loyalty",
    strapline: "Discounts, redemptions, gift cards, campaigns, and segments.",
    accent: "lime",
    role: "Demand layer",
    tables: ["discount", "discount_redemption", "gift_card", "gift_card_transaction", "campaign", "customer_segment", "customer_segment_member"],
    rules: ["Redemptions are source-linked.", "Gift cards are balance ledgers.", "Segments explain campaign eligibility."],
    inputs: ["campaign", "coupon", "gift card", "segment refresh"],
    outputs: ["discount amount", "stored-value movement", "target segment"],
  },
  {
    id: "ops",
    title: "Operations",
    strapline: "Webhooks, delivery attempts, and audit history.",
    accent: "slate",
    role: "Integration and audit",
    tables: ["webhook_subscription", "webhook_delivery", "audit_log"],
    rules: ["Webhook attempts are retryable.", "Audit events preserve actor and entity context."],
    inputs: ["domain event", "admin action"],
    outputs: ["delivery attempt", "audit event"],
  },
];

export const relationshipEdges = [
  ["platform", "customer", "store / channel context"],
  ["platform", "catalog", "store catalog ownership"],
  ["platform", "ops", "events and audit"],
  ["customer", "commerce", "buyer and address"],
  ["catalog", "pricing", "variant pricing"],
  ["catalog", "inventory", "variant stock item"],
  ["pricing", "commerce", "price and tax snapshot"],
  ["inventory", "commerce", "cart reservation"],
  ["commerce", "payments", "payment and refund"],
  ["commerce", "fulfillment", "fulfillable order lines"],
  ["commerce", "marketing", "discounts and gift cards"],
  ["fulfillment", "inventory", "shipment and return movements"],
];

export const flows = [
  {
    id: "browse",
    label: "Browse to cart",
    steps: ["sales_channel", "product_channel_listing", "price_list_item", "cart", "cart_line", "inventory_reservation"],
    outcome: "A channel-visible variant gets priced, added to cart, and optionally reserved.",
  },
  {
    id: "checkout",
    label: "Checkout to order",
    steps: ["checkout", "checkout_line", "tax_line", "payment_intent", "customer_order", "order_line"],
    outcome: "Checkout snapshots identity, addresses, prices, taxes, payment intent, and final order lines.",
  },
  {
    id: "fulfillment",
    label: "Fulfillment path",
    steps: ["fulfillment_order", "fulfillment_line", "shipment", "shipment_event", "stock_movement"],
    outcome: "Order lines split into fulfillment work, shipment tracking, and inventory movements.",
  },
  {
    id: "post_purchase",
    label: "Return and refund",
    steps: ["return_request", "return_line", "refund", "refund_line", "payment_transaction"],
    outcome: "Returns and refunds map back to exact order lines and payment transactions.",
  },
];

export const lifecycleFacts = [
  {
    label: "Cart",
    states: ["active", "reserved", "checkout_started", "converted", "abandoned", "expired"],
    invariant: "inventory reservations expire or convert; they do not silently hold stock forever.",
  },
  {
    label: "Checkout",
    states: ["open", "addressed", "rated", "payment_pending", "completed", "canceled"],
    invariant: "checkout totals are snapshots used to create the order.",
  },
  {
    label: "Order",
    states: ["pending", "confirmed", "paid", "partially_fulfilled", "fulfilled", "closed", "canceled"],
    invariant: "status changes are retained in order_status_history.",
  },
  {
    label: "Payment",
    states: ["requires_method", "authorized", "captured", "failed", "refunded", "disputed"],
    invariant: "provider transactions remain separate from payment intent state.",
  },
  {
    label: "Fulfillment",
    states: ["open", "assigned", "picking", "packed", "shipped", "delivered", "exception"],
    invariant: "tracking events belong to shipment records.",
  },
  {
    label: "Return",
    states: ["requested", "approved", "received", "refunded", "rejected", "closed"],
    invariant: "return lines preserve order-line quantity and disposition.",
  },
];

export const sourceEvidence = [
  {
    file: "data/ecommerce-data-model.md",
    fact: "The ecommerce model contains 67 tables across store, customer, catalog, inventory, commerce, payment, fulfillment, marketing, and operations domains.",
  },
  {
    file: "generated/uml-canvas-positions.json",
    fact: "The layout ledger defines 10 differentiated zones and one explicit position per table.",
  },
  {
    file: "server.js",
    fact: "Domain assignment is inferred from ecommerce table names, not from the previous model categories.",
  },
];

export const openOperationalGaps = [
  "Add realistic ecommerce seed data.",
  "Add saved layout presets per model.",
  "Add model-name configuration instead of the historical bundled source filename.",
  "Add import/export commands for external DDL files.",
];
