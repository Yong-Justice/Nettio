"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest, formatDate, formatXaf, NettioApiError } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";

type Staff = {
  id: string; email: string; name: string; role: string;
  twoFactorEnabled: boolean; mustEnroll2FA: boolean; permissions: string[];
};
type Overview = {
  active_services: number; active_areas: number; published_prices: number;
  pending_partners: number; open_orders: number; open_dispatch: number; pending_agents: number;
};
type Row = Record<string, unknown>;
type NavItem = { key: string; label: string; permission: string; section?: string };

const navGroups: { label: string; items: NavItem[] }[] = [
  { label: "Workspace", items: [
    { key: "overview", label: "Overview", permission: "dashboard.view" },
    { key: "bookings", label: "Bookings", permission: "bookings.view", section: "bookings" },
    { key: "dispatch", label: "Dispatch board", permission: "dispatch.view", section: "dispatch" },
    { key: "dispatch_policies", label: "Dispatch rules", permission: "dispatch.view", section: "dispatch_policies" },
    { key: "customers", label: "Customers", permission: "customers.view", section: "customers" },
    { key: "tickets", label: "Support tickets", permission: "support.manage", section: "tickets" },
    { key: "complaints", label: "Complaints", permission: "support.manage", section: "complaints" }
  ]},
  { label: "Partner network", items: [
    { key: "partners", label: "Partners", permission: "partners.view", section: "partners" },
    { key: "partner_documents", label: "Partner documents", permission: "partners.verify", section: "partner_documents" },
    { key: "agents", label: "Field agents", permission: "agents.view", section: "agents" },
    { key: "agent_credentials", label: "Agent IDs & uniforms", permission: "agents.manage", section: "agent_credentials" }
  ]},
  { label: "Services", items: [
    { key: "services", label: "Service catalogue", permission: "services.view", section: "services" },
    { key: "areas", label: "Service areas", permission: "areas.view", section: "areas" },
    { key: "pricing", label: "Pricing rules", permission: "pricing.view", section: "pricing" },
    { key: "waste", label: "Waste plans", permission: "waste.view", section: "waste" },
    { key: "waste_pickups", label: "Waste pickups", permission: "waste.manage", section: "waste_pickups" },
    { key: "contracts", label: "Cleaning & contracts", permission: "contracts.view", section: "contracts" },
    { key: "laundry", label: "Laundry operations", permission: "laundry.view", section: "laundry" },
    { key: "rentals", label: "Equipment rental", permission: "rentals.view", section: "rentals" }
  ]},
  { label: "Commerce & finance", items: [
    { key: "products", label: "Product catalogue", permission: "products.view", section: "products" },
    { key: "product_orders", label: "Customer product orders", permission: "products.manage", section: "product_orders" },
    { key: "procurement", label: "Supplier procurement", permission: "products.manage", section: "procurement" },
    { key: "payments", label: "Payments", permission: "payments.view", section: "payments" },
    { key: "refunds", label: "Refund requests", permission: "refunds.manage", section: "refunds" },
    { key: "payouts", label: "Partner settlements", permission: "payouts.manage", section: "payouts" }
  ]},
  { label: "Control", items: [
    { key: "reviews", label: "Reviews", permission: "reviews.manage", section: "reviews" },
    { key: "environment", label: "Environmental reports", permission: "environment.view", section: "environment" },
    { key: "staff", label: "Staff & access", permission: "staff.view", section: "staff" },
    { key: "audit", label: "Audit trail", permission: "audit.view", section: "audit" }
  ]}
];

const sectionTitles: Record<string, { title: string; description: string }> = {
  bookings: { title: "Bookings", description: "Requests received from customers, with honest fulfilment and payment status." },
  dispatch: { title: "Dispatch board", description: "Provider offers, acceptance windows, escalation and live assignments." },
  dispatch_policies: { title: "Dispatch rules", description: "Configure one-at-a-time provider offers, timeouts, radius widening and escalation. Automatic matching remains off until pilot checks pass." },
  customers: { title: "Customers & support", description: "Customer accounts, recent activity and support follow-up." },
  partners: { title: "Partners", description: "Independent service businesses and providers in the Nettio network." },
  agents: { title: "Field agents", description: "Verified pickup, delivery and field operations personnel." },
  services: { title: "Service catalogue", description: "All services offered on the marketplace, in English and French." },
  areas: { title: "Service areas", description: "The neighborhoods where Nettio is currently accepting service requests." },
  pricing: { title: "Pricing rules", description: "Area-specific XAF prices, minimum fees and publication controls." },
  waste: { title: "Waste collection", description: "One-off jobs, recurring plans, larger loads and disposal records." },
  contracts: { title: "Cleaning & contracts", description: "Home, commercial, event and institutional cleaning requests." },
  laundry: { title: "Laundry operations", description: "Intake, item counts, weight, custody, quality checks and return delivery." },
  rentals: { title: "Equipment rental", description: "Partner-owned equipment, availability, deposits and rental bookings." },
  products: { title: "Products & suppliers", description: "Supplier stock checks, Nettio retail prices and procurement records." },
  payments: { title: "Payments & payouts", description: "Payment status and provider reconciliation. Sensitive actions are restricted." },
  staff: { title: "Staff & access", description: "Staff accounts, roles, invitations and two-factor security." },
  payouts: { title: "Partner settlements", description: "Draft partner balances from completed accepted jobs and commission rules. Payment confirmation remains external." },
  refunds: { title: "Refund requests", description: "Review refund requests against successful payments and available refundable balances." },
  tickets: { title: "Support tickets", description: "Assign and resolve customer support cases with an auditable conversation history." },
  complaints: { title: "Complaints", description: "Investigate service quality, lateness, property damage and safety complaints." },
  reviews: { title: "Reviews", description: "Moderate customer feedback after verified completed orders." },
  environment: { title: "Environmental reports", description: "Review, refer and track community environmental reports without promising direct cleanup." },
  procurement: { title: "Supplier procurement", description: "Create purchase orders after a supplier's availability and procurement cost are confirmed." },
  product_orders: { title: "Customer product orders", description: "Track supplier-sourced products, delivery and customer payment status." },
  partner_documents: { title: "Partner documents", description: "Review identity, business, insurance, authorisation and disposal evidence." },
  agent_credentials: { title: "Agent IDs & uniforms", description: "Issue, track and revoke official Nettio identity cards, badges and uniforms." },
  waste_pickups: { title: "Waste pickups", description: "Track scheduled, collected and legally disposed waste pickups." },
  audit: { title: "Audit trail", description: "A traceable record of privileged actions and access decisions." }
};

const columns: Record<string, { key: string; label: string; type?: "date" | "money" | "status" | "phone" }[]> = {
  bookings: [
    { key: "booking_reference", label: "Reference" }, { key: "service_name", label: "Service" },
    { key: "city", label: "City" }, { key: "neighborhood", label: "Area" },
    { key: "total_xaf", label: "Customer total", type: "money" }, { key: "status", label: "Status", type: "status" },
    { key: "created_at", label: "Received", type: "date" }
  ],
  dispatch: [
    { key: "service_name", label: "Service" }, { key: "booking_reference", label: "Booking" },
    { key: "city", label: "City" }, { key: "neighborhood", label: "Area" },
    { key: "active_offers", label: "Active offers" }, { key: "matching_radius_km", label: "Radius (km)" },
    { key: "status", label: "Dispatch status", type: "status" }, { key: "created_at", label: "Created", type: "date" }
  ],
  dispatch_policies: [
    { key: "service_name", label: "Service" }, { key: "city", label: "City" },
    { key: "neighborhood", label: "Area" }, { key: "first_offer_radius_km", label: "First radius (km)" },
    { key: "max_radius_km", label: "Maximum radius (km)" }, { key: "offer_timeout_seconds", label: "Timeout (sec)" },
    { key: "max_offer_rounds", label: "Offer rounds" }, { key: "auto_dispatch_enabled", label: "Automatic", type: "status" }
  ],
  customers: [
    { key: "full_name", label: "Customer" }, { key: "phone", label: "Phone", type: "phone" },
    { key: "created_at", label: "Joined", type: "date" }
  ],
  partners: [
    { key: "display_name", label: "Partner" }, { key: "partner_type", label: "Partner type" },
    { key: "phone", label: "Phone", type: "phone" }, { key: "verification_status", label: "Verification", type: "status" },
    { key: "operating_status", label: "Operations", type: "status" }, { key: "completed_jobs", label: "Jobs" },
    { key: "created_at", label: "Registered", type: "date" }
  ],
  agents: [
    { key: "display_name", label: "Agent" }, { key: "phone", label: "Phone", type: "phone" },
    { key: "transport_mode", label: "Transport" }, { key: "verification_status", label: "Verification", type: "status" },
    { key: "operating_status", label: "Availability", type: "status" }, { key: "created_at", label: "Registered", type: "date" }
  ],
  services: [
    { key: "name_en", label: "Service (EN)" }, { key: "name_fr", label: "Service (FR)" },
    { key: "division", label: "Division" }, { key: "unit", label: "Pricing unit" },
    { key: "is_active", label: "Published", type: "status" }, { key: "sort_order", label: "Order" }
  ],
  areas: [
    { key: "city", label: "City" }, { key: "neighborhood", label: "Neighborhood" },
    { key: "service_radius_km", label: "Radius (km)" }, { key: "is_active", label: "Live", type: "status" }
  ],
  pricing: [
    { key: "name_en", label: "Service" }, { key: "city", label: "City" },
    { key: "neighborhood", label: "Area" }, { key: "unit_price_xaf", label: "Price", type: "money" },
    { key: "min_fee_xaf", label: "Minimum fee", type: "money" }, { key: "available", label: "Available", type: "status" },
    { key: "published", label: "Published", type: "status" }
  ],
  waste: [
    { key: "service_scope", label: "Scope" }, { key: "frequency", label: "Frequency" },
    { key: "quantity_units", label: "Quantity" }, { key: "customer_price_xaf", label: "Customer fee", type: "money" },
    { key: "partner_payout_xaf", label: "Partner payout", type: "money" }, { key: "status", label: "Status", type: "status" },
    { key: "next_pickup_at", label: "Next pickup", type: "date" }
  ],
  contracts: [
    { key: "customer_organization", label: "Customer / organisation" }, { key: "service_scope", label: "Scope" },
    { key: "site_address", label: "Site" }, { key: "quote_xaf", label: "Quote", type: "money" },
    { key: "status", label: "Status", type: "status" }, { key: "starts_at", label: "Start date", type: "date" }
  ],
  laundry: [
    { key: "intake_code", label: "Intake code" }, { key: "item_count", label: "Items" },
    { key: "weight_kg", label: "Weight (kg)" }, { key: "custody_state", label: "Custody", type: "status" },
    { key: "received_at", label: "Received", type: "date" }, { key: "completed_at", label: "Completed", type: "date" }
  ],
  rentals: [
    { key: "equipment_name", label: "Equipment" }, { key: "equipment_category", label: "Category" },
    { key: "condition_status", label: "Condition", type: "status" },
    { key: "rental_price_xaf", label: "Daily price", type: "money" }, { key: "deposit_xaf", label: "Deposit", type: "money" }
  ],
  products: [
    { key: "sku", label: "SKU" }, { key: "name_en", label: "Product" },
    { key: "name_fr", label: "Nom" }, { key: "category", label: "Category" },
    { key: "nettio_retail_price_xaf", label: "Retail price", type: "money" }, { key: "is_published", label: "Published", type: "status" }
  ],
  payments: [
    { key: "reference", label: "Payment reference" }, { key: "provider", label: "Provider" },
    { key: "amount_xaf", label: "Amount", type: "money" }, { key: "status", label: "Status", type: "status" },
    { key: "order_id", label: "Order ID" }
  ],
  staff: [
    { key: "display_name", label: "Staff member" }, { key: "email", label: "Work email" },
    { key: "role", label: "Role" }, { key: "status", label: "Access", type: "status" },
    { key: "must_enroll_2fa", label: "2FA setup required", type: "status" },
    { key: "last_login_at", label: "Last sign-in", type: "date" }
  ],
  payouts: [
    { key: "partner_name", label: "Partner" }, { key: "payout_reference", label: "Settlement ref" },
    { key: "period_start", label: "Period from" }, { key: "period_end", label: "Period to" },
    { key: "gross_jobs_xaf", label: "Gross jobs", type: "money" }, { key: "commission_xaf", label: "Commission", type: "money" },
    { key: "net_payout_xaf", label: "Partner amount", type: "money" }, { key: "status", label: "Status", type: "status" }
  ],
  refunds: [
    { key: "refund_reference", label: "Refund ref" }, { key: "payment_reference", label: "Payment ref" },
    { key: "provider", label: "Provider" }, { key: "amount_xaf", label: "Amount", type: "money" },
    { key: "reason", label: "Reason" }, { key: "status", label: "Status", type: "status" },
    { key: "created_at", label: "Requested", type: "date" }
  ],
  tickets: [
    { key: "ticket_reference", label: "Ticket" }, { key: "customer_name", label: "Customer" },
    { key: "phone", label: "Phone", type: "phone" }, { key: "category", label: "Category" },
    { key: "subject", label: "Subject" }, { key: "priority", label: "Priority", type: "status" },
    { key: "status", label: "Status", type: "status" }, { key: "created_at", label: "Created", type: "date" }
  ],
  complaints: [
    { key: "booking_reference", label: "Booking" }, { key: "partner_name", label: "Partner" },
    { key: "category", label: "Category" }, { key: "description", label: "Description" },
    { key: "status", label: "Status", type: "status" }, { key: "assigned_to", label: "Assigned to" },
    { key: "created_at", label: "Reported", type: "date" }
  ],
  reviews: [
    { key: "booking_reference", label: "Booking" }, { key: "service_name", label: "Service" },
    { key: "partner_name", label: "Partner" }, { key: "rating", label: "Rating" },
    { key: "review_text", label: "Comment" }, { key: "moderation_status", label: "Moderation", type: "status" },
    { key: "created_at", label: "Submitted", type: "date" }
  ],
  environment: [
    { key: "report_type", label: "Report type" }, { key: "title", label: "Title" },
    { key: "address_text", label: "Location" }, { key: "city", label: "City" },
    { key: "neighborhood", label: "Area" }, { key: "status", label: "Status", type: "status" },
    { key: "referred_to", label: "Referred to" }, { key: "created_at", label: "Reported", type: "date" }
  ],
  procurement: [
    { key: "purchase_reference", label: "Purchase ref" }, { key: "supplier_name", label: "Supplier" },
    { key: "status", label: "Status", type: "status" }, { key: "subtotal_cost_xaf", label: "Subtotal", type: "money" },
    { key: "delivery_cost_xaf", label: "Delivery", type: "money" }, { key: "total_cost_xaf", label: "Total cost", type: "money" },
    { key: "expected_at", label: "Expected", type: "date" }, { key: "created_at", label: "Created", type: "date" }
  ],
  product_orders: [
    { key: "order_reference", label: "Product order" }, { key: "customer_name", label: "Customer" },
    { key: "phone", label: "Phone", type: "phone" }, { key: "status", label: "Status", type: "status" },
    { key: "subtotal_xaf", label: "Subtotal", type: "money" }, { key: "delivery_fee_xaf", label: "Delivery", type: "money" },
    { key: "total_xaf", label: "Total", type: "money" }, { key: "requested_at", label: "Requested", type: "date" }
  ],
  partner_documents: [
    { key: "partner_name", label: "Partner" }, { key: "document_type", label: "Document" },
    { key: "original_filename", label: "File" }, { key: "review_status", label: "Review", type: "status" },
    { key: "expires_at", label: "Expires", type: "date" }, { key: "reviewed_at", label: "Reviewed", type: "date" }
  ],
  agent_credentials: [
    { key: "agent_name", label: "Agent" }, { key: "credential_type", label: "Credential" },
    { key: "serial_number", label: "Serial" }, { key: "status", label: "Status", type: "status" },
    { key: "issued_at", label: "Issued", type: "date" }, { key: "expires_at", label: "Expires", type: "date" },
    { key: "returned_at", label: "Returned", type: "date" }
  ],
  waste_pickups: [
    { key: "operator_name", label: "Operator" }, { key: "status", label: "Status", type: "status" },
    { key: "scheduled_at", label: "Scheduled", type: "date" }, { key: "collected_at", label: "Collected", type: "date" },
    { key: "quantity_units", label: "Quantity" }, { key: "disposal_site", label: "Disposal site" }
  ],
  audit: [
    { key: "created_at", label: "Time", type: "date" }, { key: "actor_role", label: "Role" },
    { key: "action", label: "Action" }, { key: "resource_type", label: "Record type" },
    { key: "resource_id", label: "Record ID" }, { key: "outcome", label: "Outcome", type: "status" }
  ]
};

const descriptions: Record<string, string> = {
  overview: "A live operating view of service coverage, orders and the partner network.",
  bookings: "Requests received from customers. A received request is not a provider confirmation.",
  dispatch: "See which providers were offered a job, response deadlines and the next dispatch step.",
  customers: "Customer records and service history are available to authorised support staff.",
  partners: "Keep independent service providers verified, available and accountable.",
  agents: "Manage trusted field agents and the movement of customer property.",
  services: "Maintain the bilingual catalogue. Do not publish services without local partner capacity.",
  areas: "Control the cities and neighborhoods where customers can place paid service requests.",
  pricing: "Prices are in XAF and should reflect verified partner costs, platform fees and fulfilment costs.",
  waste: "Manage one-off pickups, recurring schedules, commercial routes and lawful disposal records.",
  contracts: "Scope office, institutional, event and ceremony work before confirming a quote.",
  laundry: "Track item counts, weights and every pickup, provider handover and return.",
  rentals: "List partner-owned equipment and track inspection, condition and deposits.",
  products: "Nettio can source products after a customer order; supplier availability must be confirmed.",
  payments: "Payment status is reconciled from provider webhooks, never from a customer redirect alone.",
  staff: "Staff invitations are single-use. Every account must enrol in authenticator-app 2FA.",
  audit: "Privileged actions are recorded for accountability and investigation."
};

function safeText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function StatusTag({ value }: { value: unknown }) {
  const text = safeText(value).replace(/_/g, " ");
  const v = text.toLowerCase();
  const state = ["active","verified","successful","completed","delivered","available","published","true","success"].includes(v)
    ? "good"
    : ["pending","pending review","received","finding provider","in progress","offered","review","paused","needs confirmation","false"].includes(v)
      ? "waiting"
      : ["failed","rejected","suspended","cancelled","disputed","denied"].includes(v) ? "bad" : "neutral";
  return <span className={`status-tag ${state}`}>{text}</span>;
}

function CellValue({ row, column }: { row: Row; column: { key: string; label: string; type?: string } }) {
  const value = row[column.key];
  if (column.type === "status") return <StatusTag value={value} />;
  if (column.type === "date") return <span className="table-muted">{formatDate(value)}</span>;
  if (column.type === "money") return <span className="money-cell">{formatXaf(value)}</span>;
  if (column.type === "phone") return <span className="mono-cell">{safeText(value)}</span>;
  if (column.key === "division" || column.key === "partner_type" || column.key === "service_scope" || column.key === "role") {
    return <span>{safeText(value).replace(/_/g, " ")}</span>;
  }
  return <span>{safeText(value)}</span>;
}

export default function OperationsConsole() {
  const [staff, setStaff] = useState<Staff | null>(null);
  const [section, setSection] = useState("overview");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notice, setNotice] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState("support");
  const [inviteUrl, setInviteUrl] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [ticketReply, setTicketReply] = useState<{id:string;reference:string}|null>(null);
  const [ticketMessage, setTicketMessage] = useState("");
  const [ticketInternalOnly, setTicketInternalOnly] = useState(false);
  const [ticketReplyBusy, setTicketReplyBusy] = useState(false);
  const [areaFormOpen, setAreaFormOpen] = useState(false);
  const [areaCity, setAreaCity] = useState("");
  const [areaNeighborhood, setAreaNeighborhood] = useState("");
  const [areaRadius, setAreaRadius] = useState("3");
  const [areaLat, setAreaLat] = useState("");
  const [areaLng, setAreaLng] = useState("");
  const [areaActive, setAreaActive] = useState(false);
  const [priceFormOpen, setPriceFormOpen] = useState(false);
  const [dispatchFormOpen, setDispatchFormOpen] = useState(false);
  const [serviceOptions, setServiceOptions] = useState<Row[]>([]);
  const [areaOptions, setAreaOptions] = useState<Row[]>([]);
  const [priceService, setPriceService] = useState("");
  const [priceArea, setPriceArea] = useState("");
  const [priceValue, setPriceValue] = useState("");
  const [priceMinFee, setPriceMinFee] = useState("0");
  const [priceBasis, setPriceBasis] = useState("unit");
  const [priceAvailable, setPriceAvailable] = useState(false);
  const [pricePublished, setPricePublished] = useState(false);
  const [policyService, setPolicyService] = useState("");
  const [policyArea, setPolicyArea] = useState("");
  const [policyFirstRadius, setPolicyFirstRadius] = useState("3");
  const [policyMaxRadius, setPolicyMaxRadius] = useState("12");
  const [policyTimeout, setPolicyTimeout] = useState("180");
  const [policyRounds, setPolicyRounds] = useState("5");
  const [policyStep, setPolicyStep] = useState("2");
  const [policyBuffer, setPolicyBuffer] = useState("10");
  const [policyAuto, setPolicyAuto] = useState(false);
  const [formBusy, setFormBusy] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ data: { staff: Staff } }>("/api/v1/admin/me")
      .then((response) => {
        if (!active) return;
        const person = response.data.staff;
        setStaff(person);
        if (!person.twoFactorEnabled || person.mustEnroll2FA) {
          window.location.replace("/security/two-factor");
        }
      })
      .catch((cause) => {
        if (!active) return;
        if (cause instanceof NettioApiError && cause.status === 401) window.location.replace("/login");
        else if (cause instanceof NettioApiError && cause.status === 403) window.location.replace("/login");
        else setError(cause instanceof Error ? cause.message : "Unable to verify staff access.");
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const loadSection = useCallback(async () => {
    if (!staff || !staff.twoFactorEnabled || staff.mustEnroll2FA) return;
    setLoading(true);
    setError("");
    try {
      if (section === "overview") {
        const result = await apiRequest<{ data: Overview }>("/api/v1/admin/overview");
        setOverview(result.data);
        const recent = await apiRequest<{ data: Row[] }>("/api/v1/admin/data?section=bookings");
        setRows(recent.data.slice(0, 8));
      } else {
        const result = await apiRequest<{ data: Row[] }>(`/api/v1/admin/data?section=${encodeURIComponent(section)}`);
        setRows(result.data ?? []);
      }
    } catch (cause) {
      if (cause instanceof NettioApiError && cause.status === 401) window.location.replace("/login");
      else if (cause instanceof NettioApiError && cause.status === 428) window.location.replace("/security/two-factor");
      else setError(cause instanceof Error ? cause.message : "Unable to load this workspace section.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [staff, section, refreshKey]);

  useEffect(() => { void loadSection(); }, [loadSection]);

  const activeItem = navGroups.flatMap((group) => group.items).find((item) => item.key === section);
  const title = section === "overview" ? "Overview" : sectionTitles[section]?.title ?? "Workspace";
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) => Object.values(row).some((value) => safeText(value).toLowerCase().includes(term)));
  }, [rows, search]);
  const visibleGroups = navGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) => staff?.permissions.includes(item.permission))
  })).filter((group) => group.items.length > 0);

  async function signOut() {
    await authClient.signOut();
    window.location.replace("/login");
  }

  async function loadServiceAreaOptions() {
    const [services, areas] = await Promise.all([
      apiRequest<{data: Row[]}>("/api/v1/admin/data?section=services"),
      apiRequest<{data: Row[]}>("/api/v1/admin/data?section=areas")
    ]);
    setServiceOptions(services.data ?? []);
    setAreaOptions(areas.data ?? []);
  }

  async function openPriceForm() {
    try {
      await loadServiceAreaOptions();
      setPriceFormOpen(true);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load service and area options."); }
  }

  async function openDispatchForm() {
    try {
      await loadServiceAreaOptions();
      setDispatchFormOpen(true);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load dispatch scopes."); }
  }

  async function submitArea(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy) return;
    setFormBusy(true); setError("");
    try {
      await apiRequest("/api/v1/admin/areas", {
        method: "POST",
        body: JSON.stringify({
          city: areaCity.trim(), neighborhood: areaNeighborhood.trim(),
          service_radius_km: Number(areaRadius), is_active: areaActive,
          center_latitude: areaLat.trim() ? Number(areaLat) : null,
          center_longitude: areaLng.trim() ? Number(areaLng) : null
        })
      });
      setNotice(areaActive ? "Service area saved and activated. Publish prices before taking paid bookings." : "Service area saved as inactive.");
      setAreaCity(""); setAreaNeighborhood(""); setAreaRadius("3"); setAreaLat(""); setAreaLng("");
      setAreaActive(false); setAreaFormOpen(false); void loadSection();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Service area could not be saved."); }
    finally { setFormBusy(false); }
  }

  async function submitPrice(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy) return;
    setFormBusy(true); setError("");
    try {
      await apiRequest("/api/v1/admin/pricing", {
        method: "PUT",
        body: JSON.stringify({
          service_id: priceService, area_id: priceArea,
          unit_price_xaf: Number(priceValue), min_fee_xaf: Number(priceMinFee),
          pricing_basis: priceBasis, available: priceAvailable, published: pricePublished
        })
      });
      setNotice(pricePublished && priceAvailable ? "Area price saved and published." : "Area price saved but remains unpublished or unavailable.");
      setPriceFormOpen(false); setPriceValue(""); setPriceMinFee("0"); setPricePublished(false); setPriceAvailable(false);
      void loadSection();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Price could not be saved."); }
    finally { setFormBusy(false); }
  }

  async function submitDispatchPolicy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy) return;
    setFormBusy(true); setError("");
    try {
      await apiRequest("/api/v1/admin/dispatch/policies", {
        method: "PUT",
        body: JSON.stringify({
          service_id: policyService || null, area_id: policyArea || null,
          first_offer_radius_km: Number(policyFirstRadius), max_radius_km: Number(policyMaxRadius),
          offer_timeout_seconds: Number(policyTimeout), max_offer_rounds: Number(policyRounds),
          escalation_radius_step_km: Number(policyStep), eta_buffer_minutes: Number(policyBuffer),
          auto_dispatch_enabled: policyAuto
        })
      });
      setNotice(policyAuto ? "Dispatch rule saved with automatic dispatch enabled." : "Dispatch rule saved. Automatic dispatch remains off; operators can advance offers manually.");
      setDispatchFormOpen(false); void loadSection();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Dispatch policy could not be saved."); }
    finally { setFormBusy(false); }
  }

  async function inviteStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviteBusy(true); setNotice(""); setError("");
    try {
      const result = await apiRequest<{ data: { inviteUrl: string } }>("/api/v1/admin/staff/invitations", {
        method: "POST",
        body: JSON.stringify({ email: inviteEmail, name: inviteName, role: inviteRole })
      });
      setInviteUrl(result.data.inviteUrl);
      setInviteEmail(""); setInviteName("");
      setNotice("Invitation created. Copy the link now; it is shown only once.");
      void loadSection();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create invitation.");
    } finally { setInviteBusy(false); }
  }

  async function partnerApproval(row: Row) {
    const id = String(row.id ?? "");
    if (!id) return;
    try {
      await apiRequest(`/api/v1/admin/partners/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ verification_status: "verified" })
      });
      setNotice("Partner verified. It remains paused until coverage, availability and pricing are configured.");
      void loadSection();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Partner update failed."); }
  }

  async function togglePartnerJobs(row: Row) {
    const id = String(row.id ?? "");
    if (!id || row.verification_status !== "verified") return;
    const enabling = row.accepting_jobs !== true;
    if (enabling && !window.confirm("Enable new job offers for this verified partner? Nettio will check service capability, coverage and availability first.")) return;
    if (!enabling && !window.confirm("Pause new job offers for this partner? Existing accepted jobs will remain assigned.")) return;
    await runRowMutation(
      "/api/v1/admin/partners/" + encodeURIComponent(id),
      "PATCH",
      { operating_status: enabling ? "active" : "paused", accepting_jobs: enabling },
      enabling ? "Partner is now accepting new jobs." : "Partner paused for new offers. Existing assignments remain."
    );
  }

  async function advanceDispatch(row: Row) {
    const id = String(row.id ?? "");
    if (!id) return;
    try {
      const result = await apiRequest<{data: {state: string; offerSequence?: number; matchingRadiusKm?: number}}>("/api/v1/admin/dispatch/advance", {
        method: "POST",
        body: JSON.stringify({ dispatch_request_id: id })
      });
      setNotice(result.data.state === "active_offer"
        ? `Provider offer #${result.data.offerSequence} sent within ${result.data.matchingRadiusKm} km.`
        : result.data.state === "waiting" ? "A provider offer is already awaiting a response."
        : result.data.state === "unfilled" ? "No suitable provider is available within the configured radius."
        : "Dispatch is not ready for another provider offer.");
      void loadSection();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Dispatch could not be advanced."); }
  }

  async function toggleService(row: Row) {
    const id = String(row.id ?? "");
    if (!id) return;
    try {
      await apiRequest("/api/v1/admin/services", {
        method: "PATCH",
        body: JSON.stringify({
          id, name_en: row.name_en, name_fr: row.name_fr,
          description_en: row.description_en ?? "", description_fr: row.description_fr ?? "",
          is_active: row.is_active !== true, sort_order: Number(row.sort_order ?? 100)
        })
      });
      setNotice(row.is_active === true ? "Service hidden from the public catalogue." : "Service is active in the catalogue.");
      void loadSection();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Service update failed."); }
  }

  async function runRowMutation(path: string, method: "PATCH" | "POST", body: Record<string, unknown>, success: string) {
    try {
      await apiRequest(path, { method, body: JSON.stringify(body) });
      setNotice(success);
      setError("");
      void loadSection();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The record could not be updated.");
    }
  }

  async function decideRefund(row: Row, status: "approved" | "rejected") {
    const id = String(row.id ?? "");
    if (!id || !window.confirm((status === "approved" ? "Approve" : "Reject") + " this refund request? This does not transfer or return money.")) return;
    await runRowMutation("/api/v1/admin/refunds", "PATCH", { id, status },
      status === "approved" ? "Refund request approved for provider processing. No money has moved." : "Refund request rejected.");
  }

  async function moderateReview(row: Row, moderation_status: "published" | "hidden") {
    const id = String(row.id ?? "");
    if (!id) return;
    await runRowMutation("/api/v1/admin/reviews/" + encodeURIComponent(id), "PATCH", { moderation_status },
      moderation_status === "published" ? "Customer review published." : "Customer review hidden.");
  }

  async function updateEnvironmentReport(row: Row, status: "under_review" | "referred" | "resolved" | "rejected") {
    const id = String(row.id ?? "");
    if (!id) return;
    let referred_to: string | null = null;
    if (status === "referred") {
      const target = window.prompt("Organisation or authority receiving this referral:");
      if (!target || !target.trim()) return;
      referred_to = target.trim().slice(0, 180);
    }
    await runRowMutation("/api/v1/admin/environment/reports/" + encodeURIComponent(id), "PATCH", { status, referred_to },
      status === "referred" ? "Environmental report referred. This does not promise direct cleanup." :
      status === "resolved" ? "Environmental report marked resolved." :
      status === "rejected" ? "Environmental report rejected." : "Environmental report moved into review.");
  }

  async function updateTicket(row: Row, status: "in_progress" | "waiting_customer" | "resolved" | "closed") {
    const id = String(row.id ?? "");
    if (!id) return;
    if ((status === "resolved" || status === "closed") && !window.confirm("Mark this support ticket as " + status.replace("_", " ") + "?")) return;
    await runRowMutation("/api/v1/admin/support/tickets", "PATCH", {
      id, status, priority: String(row.priority ?? "normal")
    }, "Support ticket updated to " + status.replace("_", " ") + ".");
  }

  async function updateWastePlan(row: Row, status: "active" | "paused" | "cancelled") {
    const id = String(row.id ?? "");
    if (!id) return;
    await runRowMutation("/api/v1/admin/waste/plans", "PATCH", { id, status }, "Waste plan updated to " + status + ".");
  }

  async function approvePayout(row: Row) {
    const id = String(row.id ?? "");
    if (!id || !window.confirm("Approve this payout draft? This is internal approval only; no partner transfer will happen.")) return;
    await runRowMutation("/api/v1/admin/payouts/" + encodeURIComponent(id) + "/approve", "POST", {},
      "Payout approved for processing. No money has moved.");
  }

  async function updateAgentCredential(row: Row, status: "returned" | "revoked" | "lost") {
    const id = String(row.agent_id ?? "");
    const credentialId = String(row.id ?? "");
    if (!id || !credentialId) return;
    if (!window.confirm("Mark this official Nettio credential as " + status + "?")) return;
    await runRowMutation("/api/v1/admin/agents/" + encodeURIComponent(id) + "/credentials", "PATCH",
      { credential_id: credentialId, status }, "Agent credential marked " + status + ".");
  }

  async function toggleProduct(row: Row) {
    const id = String(row.id ?? "");
    if (!id) return;
    const publishing = row.is_published !== true;
    await runRowMutation("/api/v1/admin/products", "PATCH", {
      id, name_en: String(row.name_en ?? ""), name_fr: String(row.name_fr ?? ""),
      category: String(row.category ?? ""), nettio_retail_price_xaf: Number(row.nettio_retail_price_xaf),
      is_published: publishing
    }, publishing ? "Product published in the customer catalogue." : "Product hidden from the customer catalogue.");
  }

  async function replyToTicket(row: Row) {
    const id = String(row.id ?? "");
    if (!id) return;
    setTicketReply({ id, reference: String(row.ticket_reference ?? id) });
    setTicketMessage("");
    setTicketInternalOnly(false);
  }

  async function submitTicketReply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ticketReply || ticketReplyBusy || !ticketMessage.trim()) return;
    setTicketReplyBusy(true);
    setError("");
    try {
      await apiRequest("/api/v1/admin/support/tickets/" + encodeURIComponent(ticketReply.id) + "/messages", {
        method: "POST",
        body: JSON.stringify({ message: ticketMessage.trim(), internal_only: ticketInternalOnly })
      });
      setNotice(ticketInternalOnly ? "Internal support note saved." : "Customer reply recorded.");
      setTicketReply(null);
      setTicketMessage("");
      setTicketInternalOnly(false);
      void loadSection();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Support reply could not be recorded.");
    } finally {
      setTicketReplyBusy(false);
    }
  }

  async function openPartnerDocument(row: Row) {
    const partnerId = String(row.partner_id ?? "");
    const documentId = String(row.id ?? "");
    if (!partnerId || !documentId) return;
    const popup = window.open("about:blank", "_blank");
    if (!popup) {
      setError("Allow pop-ups for Nettio to open a private document.");
      return;
    }
    popup.opener = null;
    popup.document.title = "Opening secure Nettio document…";
    popup.document.body.textContent = "Preparing a short-lived secure document link…";
    try {
      const response = await apiRequest<{data:{url:string}}>(
        "/api/v1/admin/partners/" + encodeURIComponent(partnerId) +
        "/documents/" + encodeURIComponent(documentId) + "/download"
      );
      popup.location.href = response.data.url;
    } catch (cause) {
      popup.close();
      setError(cause instanceof Error ? cause.message : "The private document could not be opened.");
    }
  }

  async function reviewPartnerDocument(row: Row, review_status: "approved" | "rejected") {
    const partnerId = String(row.partner_id ?? "");
    const documentId = String(row.id ?? "");
    if (!partnerId || !documentId) return;
    const reviewer_note = review_status === "rejected"
      ? (window.prompt("Reason for rejecting this document:") ?? "").trim()
      : "";
    if (review_status === "rejected" && reviewer_note.length < 4) return;
    if (!window.confirm((review_status === "approved" ? "Approve" : "Reject") + " this partner document?")) return;
    await runRowMutation(
      "/api/v1/admin/partners/" + encodeURIComponent(partnerId) +
      "/documents/" + encodeURIComponent(documentId),
      "PATCH",
      { review_status, reviewer_note },
      review_status === "approved" ? "Partner document approved." : "Partner document rejected with a review note."
    );
  }

  function selectSection(key: string) {
    setSection(key); setSearch(""); setError(""); setNotice(""); setInviteUrl("");
    setInviteOpen(false); setTicketReply(null); setMobileMenu(false);
  }

  const navLabel = (key: string) => navGroups.flatMap((g) => g.items).find((i) => i.key === key)?.label ?? "Overview";

  return (
    <div className="ops-shell">
      <aside className={`ops-sidebar ${mobileMenu ? "ops-sidebar-open" : ""}`}>
        <div className="ops-brand">
          <div className="ops-brand-symbol">n</div>
          <div className="ops-brand-type"><strong>nettio</strong><small>OPERATIONS</small></div>
          <button className="ops-close" onClick={() => setMobileMenu(false)} aria-label="Close navigation">×</button>
        </div>
        <div className="ops-workspace-switch"><span className="workspace-pulse" /> Cameroon operations <span className="switch-arrow">⌄</span></div>
        <nav className="ops-navigation">
          {visibleGroups.map((group) => (
            <div className="ops-nav-group" key={group.label}>
              <p>{group.label}</p>
              {group.items.map((item) => (
                <button key={item.key} className={section === item.key ? "ops-nav-link active" : "ops-nav-link"} onClick={() => selectSection(item.key)}>
                  <span className={`nav-glyph glyph-${item.key}`} aria-hidden="true">{navGlyph(item.key)}</span>
                  <span>{item.label}</span>
                  {item.key === "partners" && overview?.pending_partners ? <em>{overview.pending_partners}</em> : null}
                  {item.key === "dispatch" && overview?.open_dispatch ? <em>{overview.open_dispatch}</em> : null}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="ops-sidebar-foot">
          <div className="staff-avatar">{staff?.name?.slice(0,1).toUpperCase() ?? "N"}</div>
          <div className="staff-identity"><strong>{staff?.name ?? "Nettio staff"}</strong><small>{staff?.role?.replace(/_/g, " ") ?? "Authorised access"}</small></div>
          <button className="signout-mini" onClick={signOut} title="Sign out" aria-label="Sign out">↗</button>
        </div>
      </aside>

      {mobileMenu && <button className="ops-scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)} />}

      <main className="ops-main">
        <header className="ops-topbar">
          <div className="ops-top-left">
            <button className="ops-menu-button" onClick={() => setMobileMenu(true)} aria-label="Open navigation">☰</button>
            <div className="ops-breadcrumb"><span>Workspace</span><i>/</i><strong>{title}</strong></div>
          </div>
          <div className="ops-top-right">
            <span className="ops-environment"><i /> Connected · Preview</span>
            <span className="ops-timezone">Africa / Douala</span>
            <div className="ops-top-user"><span className="staff-avatar small">{staff?.name?.slice(0,1).toUpperCase() ?? "N"}</span><span>{staff?.name}</span></div>
          </div>
        </header>

        <div className="ops-content">
          <div className="ops-page-heading">
            <div>
              <div className="ops-eyebrow">NETTIO · CONTROL ROOM</div>
              <h1>{title}</h1>
              <p>{section === "overview" ? descriptions.overview : descriptions[section] ?? "Manage Nettio operations and service configuration."}</p>
            </div>
            <div className="ops-page-actions">
              {section === "staff" && staff?.permissions.includes("staff.manage") &&
                <button className="button-primary compact" onClick={() => { setInviteOpen((v) => !v); setInviteUrl(""); }}>+ Invite staff</button>}
              {section === "areas" && staff?.permissions.includes("areas.manage") &&
                <button className="button-primary compact" onClick={() => setAreaFormOpen((v) => !v)}>+ Add area</button>}
              {section === "pricing" && staff?.permissions.includes("pricing.manage") &&
                <button className="button-primary compact" onClick={() => void openPriceForm()}>+ Add price</button>}
              {section === "dispatch_policies" && staff?.permissions.includes("dispatch.manage") &&
                <button className="button-primary compact" onClick={() => void openDispatchForm()}>+ Configure rule</button>}
              <button className="button-quiet compact" onClick={() => setRefreshKey((v) => v + 1)}>↻ Refresh</button>
            </div>
          </div>

          {error && <div className="ops-alert error"><strong>Unable to complete request</strong><span>{error}</span><button onClick={() => setError("")}>×</button></div>}
          {notice && <div className="ops-alert success"><span>{notice}</span><button onClick={() => setNotice("")}>×</button></div>}

          {section === "overview" ? (
            <OverviewPanel
              overview={overview}
              rows={rows}
              loading={loading}
              onOpen={(value) => selectSection(value)}
            />
          ) : (
            <section className="ops-workspace-panel">
              <div className="table-toolbar">
                <div className="table-toolbar-left">
                  <strong>{navLabel(section)}</strong>
                  <span>{filteredRows.length} records</span>
                </div>
                <div className="table-toolbar-right">
                  <label className="table-search">
                    <span aria-hidden="true">⌕</span>
                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this view…" />
                    {search && <button onClick={() => setSearch("")} aria-label="Clear search">×</button>}
                  </label>
                  <button className="button-quiet compact" onClick={() => setRefreshKey((v) => v + 1)}>Refresh data</button>
                </div>
              </div>

              {section === "staff" && inviteOpen && staff?.permissions.includes("staff.manage") && (
                <form className="inline-invite-form" onSubmit={inviteStaff}>
                  <div><label>Full name</label><input required value={inviteName} onChange={(e) => setInviteName(e.target.value)} placeholder="Staff member" /></div>
                  <div><label>Work email</label><input required type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="name@company.com" /></div>
                  <div><label>Role</label><select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                    {["admin","operations_manager","dispatcher","finance_admin","support","sales","inventory_manager","moderator","marketing","auditor","laundry_manager","cleaning_manager","rental_manager","catalogue_manager","partner_manager","collector","field_agent"].map((role) => <option key={role} value={role}>{role.replace(/_/g, " ")}</option>)}
                  </select></div>
                  <button className="button-primary compact" type="submit" disabled={inviteBusy}>{inviteBusy ? "Creating…" : "Create invite"}</button>
                  {inviteUrl && <div className="invite-link-result"><span>One-time invitation link</span><code>{inviteUrl}</code><button type="button" className="button-quiet compact" onClick={() => navigator.clipboard.writeText(inviteUrl)}>Copy link</button></div>}
                </form>
              )}

              {section === "tickets" && ticketReply && staff?.permissions.includes("support.manage") && (
                <form className="admin-edit-form" onSubmit={submitTicketReply}>
                  <div className="admin-edit-heading">
                    <strong>Reply to {ticketReply.reference}</strong>
                    <span>Customer-visible messages are sent to the support thread; internal notes remain staff-only.</span>
                  </div>
                  <div className="admin-form-grid">
                    <label>Message<textarea required maxLength={5000} rows={3} value={ticketMessage} onChange={(e) => setTicketMessage(e.target.value)} placeholder="Write a clear update or support response." /></label>
                    <label className="form-check"><input type="checkbox" checked={ticketInternalOnly} onChange={(e) => setTicketInternalOnly(e.target.checked)} /> Internal note (not visible to customer)</label>
                    <div className="admin-form-actions">
                      <button className="button-primary compact" disabled={ticketReplyBusy || !ticketMessage.trim()}>{ticketReplyBusy ? "Saving…" : ticketInternalOnly ? "Save internal note" : "Send customer reply"}</button>
                      <button type="button" className="button-quiet compact" onClick={() => setTicketReply(null)}>Cancel</button>
                    </div>
                  </div>
                </form>
              )}

              {section === "areas" && areaFormOpen && staff?.permissions.includes("areas.manage") && (
                <form className="admin-edit-form" onSubmit={submitArea}>
                  <div className="admin-edit-heading"><strong>New service area</strong><span>Activation is optional. A paid service area also needs published service prices.</span></div>
                  <div className="admin-form-grid four">
                    <label>City<input required maxLength={100} value={areaCity} onChange={(e) => setAreaCity(e.target.value)} placeholder="Douala" /></label>
                    <label>Neighborhood<input required maxLength={120} value={areaNeighborhood} onChange={(e) => setAreaNeighborhood(e.target.value)} placeholder="Akwa" /></label>
                    <label>Coverage radius (km)<input type="number" min="0.5" max="100" step="0.5" required value={areaRadius} onChange={(e) => setAreaRadius(e.target.value)} /></label>
                    <label>Centre latitude (optional)<input inputMode="decimal" value={areaLat} onChange={(e) => setAreaLat(e.target.value)} placeholder="4.0511" /></label>
                    <label>Centre longitude (optional)<input inputMode="decimal" value={areaLng} onChange={(e) => setAreaLng(e.target.value)} placeholder="9.7679" /></label>
                    <label className="form-check"><input type="checkbox" checked={areaActive} onChange={(e) => setAreaActive(e.target.checked)} /> Activate customer bookings in this area</label>
                    <div className="admin-form-actions"><button className="button-primary compact" disabled={formBusy}>{formBusy ? "Saving…" : "Save service area"}</button><button type="button" className="button-quiet compact" onClick={() => setAreaFormOpen(false)}>Cancel</button></div>
                  </div>
                </form>
              )}

              {section === "pricing" && priceFormOpen && staff?.permissions.includes("pricing.manage") && (
                <form className="admin-edit-form" onSubmit={submitPrice}>
                  <div className="admin-edit-heading"><strong>Area-specific service price</strong><span>Set the verified Nettio customer price in FCFA. Do not publish a rate until partner cost and fulfilment are confirmed.</span></div>
                  <div className="admin-form-grid four">
                    <label>Service<select required value={priceService} onChange={(e) => setPriceService(e.target.value)}><option value="">Choose service</option>{serviceOptions.map((row) => <option key={String(row.id)} value={String(row.id)}>{String(row.name_en)} / {String(row.name_fr)}</option>)}</select></label>
                    <label>Service area<select required value={priceArea} onChange={(e) => setPriceArea(e.target.value)}><option value="">Choose active area</option>{areaOptions.filter((row) => row.is_active === true).map((row) => <option key={String(row.id)} value={String(row.id)}>{String(row.city)} — {String(row.neighborhood)}</option>)}</select></label>
                    <label>Unit price (FCFA)<input type="number" min="1" step="1" required value={priceValue} onChange={(e) => setPriceValue(e.target.value)} /></label>
                    <label>Minimum fee (FCFA)<input type="number" min="0" step="1" required value={priceMinFee} onChange={(e) => setPriceMinFee(e.target.value)} /></label>
                    <label>Pricing basis<select value={priceBasis} onChange={(e) => setPriceBasis(e.target.value)}>{["unit","session","hour","kg","item","pickup","quote","day","task","route","bin"].map((value) => <option key={value}>{value}</option>)}</select></label>
                    <label className="form-check"><input type="checkbox" checked={priceAvailable} onChange={(e) => setPriceAvailable(e.target.checked)} /> Available for booking</label>
                    <label className="form-check"><input type="checkbox" checked={pricePublished} onChange={(e) => setPricePublished(e.target.checked)} /> Publish customer-facing rate</label>
                    <div className="admin-form-actions"><button className="button-primary compact" disabled={formBusy}>{formBusy ? "Saving…" : "Save price"}</button><button type="button" className="button-quiet compact" onClick={() => setPriceFormOpen(false)}>Cancel</button></div>
                  </div>
                </form>
              )}

              {section === "dispatch_policies" && dispatchFormOpen && staff?.permissions.includes("dispatch.manage") && (
                <form className="admin-edit-form" onSubmit={submitDispatchPolicy}>
                  <div className="admin-edit-heading"><strong>Dispatch rule</strong><span>Rules can be scoped to a service, area or both. Automatic dispatch starts disabled.</span></div>
                  <div className="admin-form-grid four">
                    <label>Service scope<select value={policyService} onChange={(e) => setPolicyService(e.target.value)}><option value="">All services</option>{serviceOptions.map((row) => <option key={String(row.id)} value={String(row.id)}>{String(row.name_en)}</option>)}</select></label>
                    <label>Area scope<select value={policyArea} onChange={(e) => setPolicyArea(e.target.value)}><option value="">All areas</option>{areaOptions.map((row) => <option key={String(row.id)} value={String(row.id)}>{String(row.city)} — {String(row.neighborhood)}</option>)}</select></label>
                    <label>First radius (km)<input type="number" min="0.5" max="100" step="0.5" required value={policyFirstRadius} onChange={(e) => setPolicyFirstRadius(e.target.value)} /></label>
                    <label>Maximum radius (km)<input type="number" min="0.5" max="100" step="0.5" required value={policyMaxRadius} onChange={(e) => setPolicyMaxRadius(e.target.value)} /></label>
                    <label>Partner response time (sec)<input type="number" min="30" max="1800" step="15" required value={policyTimeout} onChange={(e) => setPolicyTimeout(e.target.value)} /></label>
                    <label>Maximum offer rounds<input type="number" min="1" max="20" step="1" required value={policyRounds} onChange={(e) => setPolicyRounds(e.target.value)} /></label>
                    <label>Radius escalation step (km)<input type="number" min="0.5" max="20" step="0.5" required value={policyStep} onChange={(e) => setPolicyStep(e.target.value)} /></label>
                    <label>ETA safety buffer (min)<input type="number" min="0" max="120" step="1" required value={policyBuffer} onChange={(e) => setPolicyBuffer(e.target.value)} /></label>
                    <label className="form-check"><input type="checkbox" checked={policyAuto} onChange={(e) => setPolicyAuto(e.target.checked)} /> Enable automatic dispatch</label>
                    <div className="admin-form-actions"><button className="button-primary compact" disabled={formBusy}>{formBusy ? "Saving…" : "Save dispatch rule"}</button><button type="button" className="button-quiet compact" onClick={() => setDispatchFormOpen(false)}>Cancel</button></div>
                  </div>
                </form>
              )}

              <DataTable
                section={section}
                rows={filteredRows}
                loading={loading}
                permissions={staff?.permissions ?? []}
                onApprovePartner={partnerApproval}
                onTogglePartnerJobs={togglePartnerJobs}
                onToggleService={toggleService}
                onAdvanceDispatch={advanceDispatch}
                onRefundDecision={decideRefund}
                onModerateReview={moderateReview}
                onEnvironmentAction={updateEnvironmentReport}
                onTicketStatus={updateTicket}
                onWastePlanStatus={updateWastePlan}
                onApprovePayout={approvePayout}
                onCredentialStatus={updateAgentCredential}
                onToggleProduct={toggleProduct}
                onReplyTicket={replyToTicket}
                onOpenPartnerDocument={openPartnerDocument}
                onReviewPartnerDocument={reviewPartnerDocument}
              />

              <div className="table-footer">
                <span>Data is served from Nettio's private API.</span>
                <span>Amounts are XAF · Times are Africa/Douala</span>
              </div>
            </section>
          )}

          <footer className="ops-footer">
            <span>NETTIO OPERATIONS</span>
            <span>Secure staff session · Two-factor enabled</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

function navGlyph(key: string): string {
  const glyphs: Record<string,string> = {
    overview:"⌂",bookings:"▤",dispatch:"↗",dispatch_policies:"⚙",customers:"◎",partners:"◉",agents:"⇢",
    services:"≡",areas:"⌖",pricing:"₣",waste:"♻",contracts:"▧",laundry:"▱",
    rentals:"⚒",products:"▣",payments:"↔",staff:"♙",audit:"≣"
  };
  return glyphs[key] ?? "·";
}

function OverviewPanel({ overview, rows, loading, onOpen }: { overview: Overview | null; rows: Row[]; loading: boolean; onOpen: (section: string) => void }) {
  const metrics = [
    { label: "Active services", value: overview?.active_services ?? "—", action: "services" },
    { label: "Live service areas", value: overview?.active_areas ?? "—", action: "areas" },
    { label: "Published prices", value: overview?.published_prices ?? "—", action: "pricing" },
    { label: "Open bookings", value: overview?.open_orders ?? "—", action: "bookings" },
    { label: "Dispatch to review", value: overview?.open_dispatch ?? "—", action: "dispatch" },
    { label: "Partners awaiting review", value: overview?.pending_partners ?? "—", action: "partners" }
  ];
  return (
    <div className="overview-layout">
      <div className="metric-strip">
        {metrics.map((metric) => (
          <button className="metric-strip-item" key={metric.label} onClick={() => onOpen(metric.action)}>
            <span>{metric.label}</span><strong>{metric.value}</strong>
          </button>
        ))}
      </div>
      <div className="overview-columns">
        <section className="ops-workspace-panel overview-table-panel">
          <div className="panel-heading-inline">
            <div><h2>Recent bookings</h2><p>Latest customer requests and their current state</p></div>
            <button className="button-text" onClick={() => onOpen("bookings")}>View all →</button>
          </div>
          <DataTable section="bookings" rows={rows} loading={loading} permissions={[]} compact />
        </section>
        <aside className="ops-side-rail">
          <section className="ops-workspace-panel rail-panel">
            <div className="panel-heading-inline"><div><h2>Needs attention</h2><p>Items requiring an operator</p></div></div>
            <AttentionRow label="Partner verification" value={overview?.pending_partners} onClick={() => onOpen("partners")} />
            <AttentionRow label="Dispatch requests" value={overview?.open_dispatch} onClick={() => onOpen("dispatch")} />
            <AttentionRow label="Field agent checks" value={overview?.pending_agents} onClick={() => onOpen("agents")} />
          </section>
          <section className="ops-note-panel">
            <span className="note-kicker">OPERATING RULE</span>
            <p>A request is not provider-confirmed until a verified partner accepts it. Keep customer updates honest and timestamps visible.</p>
          </section>
          <section className="ops-workspace-panel rail-panel">
            <div className="panel-heading-inline"><div><h2>Service coverage</h2><p>Launch configuration</p></div></div>
            <div className="coverage-line"><span>Active catalogue</span><strong>{overview?.active_services ?? "—"}</strong></div>
            <div className="coverage-line"><span>Areas activated</span><strong>{overview?.active_areas ?? "—"}</strong></div>
            <div className="coverage-line"><span>Published area prices</span><strong>{overview?.published_prices ?? "—"}</strong></div>
            <button className="button-text rail-link" onClick={() => onOpen("areas")}>Manage coverage →</button>
          </section>
        </aside>
      </div>
    </div>
  );
}

function AttentionRow({ label, value, onClick }: { label: string; value?: number; onClick: () => void }) {
  return <button className="attention-row" onClick={onClick}><span>{label}</span><strong>{value ?? "—"}</strong><i>›</i></button>;
}

function DataTable({
  section, rows, loading, permissions, compact = false, onApprovePartner, onTogglePartnerJobs, onToggleService, onAdvanceDispatch,
  onRefundDecision, onModerateReview, onEnvironmentAction, onTicketStatus, onWastePlanStatus,
  onApprovePayout, onCredentialStatus, onToggleProduct, onReplyTicket, onOpenPartnerDocument, onReviewPartnerDocument
}: {
  section: string; rows: Row[]; loading: boolean; permissions: string[]; compact?: boolean;
  onApprovePartner?: (row: Row) => void;
  onTogglePartnerJobs?: (row: Row) => void;
  onToggleService?: (row: Row) => void;
  onAdvanceDispatch?: (row: Row) => void;
  onRefundDecision?: (row: Row, status: "approved" | "rejected") => void;
  onModerateReview?: (row: Row, status: "published" | "hidden") => void;
  onEnvironmentAction?: (row: Row, status: "under_review" | "referred" | "resolved" | "rejected") => void;
  onTicketStatus?: (row: Row, status: "in_progress" | "waiting_customer" | "resolved" | "closed") => void;
  onWastePlanStatus?: (row: Row, status: "active" | "paused" | "cancelled") => void;
  onApprovePayout?: (row: Row) => void;
  onCredentialStatus?: (row: Row, status: "returned" | "revoked" | "lost") => void;
  onToggleProduct?: (row: Row) => void;
  onReplyTicket?: (row: Row) => void;
  onOpenPartnerDocument?: (row: Row) => void;
  onReviewPartnerDocument?: (row: Row, status: "approved" | "rejected") => void;
}) {
  const configured = columns[section] ?? [];
  const visibleColumns = compact ? configured.slice(0, 6) : configured;
  const canApprove = permissions.includes("partners.verify");
  const canManagePartners = permissions.includes("partners.manage");
  const canEditServices = permissions.includes("services.manage");
  const canManageDispatch = permissions.includes("dispatch.manage");
  const canRefund = permissions.includes("refunds.manage");
  const canModerate = permissions.includes("reviews.manage");
  const canEnvironment = permissions.includes("environment.manage");
  const canSupport = permissions.includes("support.manage");
  const canWaste = permissions.includes("waste.manage");
  const canPayout = permissions.includes("payouts.manage");
  const canAgentCredential = permissions.includes("agents.manage");
  const canProducts = permissions.includes("products.manage");
  const canReviewPartnerDocuments = permissions.includes("partners.verify");
  const hasActions = !compact && (
    (section === "partners" && (canApprove || canManagePartners)) ||
    (section === "services" && canEditServices) ||
    (section === "dispatch" && canManageDispatch) ||
    (section === "refunds" && canRefund) ||
    (section === "reviews" && canModerate) ||
    (section === "environment" && canEnvironment) ||
    (section === "tickets" && canSupport) ||
    (section === "waste" && canWaste) ||
    (section === "payouts" && canPayout) ||
    (section === "agent_credentials" && canAgentCredential) ||
    (section === "products" && canProducts) ||
    (section === "partner_documents" && canReviewPartnerDocuments)
  );

  if (loading) return <div className="table-state">Loading operational records…</div>;
  if (!rows.length) return <div className="table-empty"><strong>No records yet</strong><span>When Nettio has records in this section, they will appear here.</span></div>;

  return (
    <div className="table-scroll">
      <table className={compact ? "ops-table compact" : "ops-table"}>
        <thead><tr>{visibleColumns.map((column) => <th key={column.key}>{column.label}</th>)}{hasActions ? <th className="actions-col">Action</th> : null}</tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={String(row.id ?? row.booking_reference ?? row.intake_code ?? index)}>
              {visibleColumns.map((column) => <td key={column.key}><CellValue row={row} column={column} /></td>)}
              {!compact && section==="partners" && (canApprove || canManagePartners) ? <td className="actions-cell">{row.verification_status==="pending_review" && canApprove ? <button className="row-action" onClick={() => onApprovePartner?.(row)}>Verify partner</button> : row.verification_status==="verified" && canManagePartners ? <button className="row-action" onClick={() => onTogglePartnerJobs?.(row)}>{row.accepting_jobs===true ? "Pause jobs" : "Enable jobs"}</button> : <span className="table-muted">—</span>}</td> : null}
              {!compact && section==="services" && canEditServices ? <td className="actions-cell"><button className="row-action" onClick={() => onToggleService?.(row)}>{row.is_active===true ? "Hide service" : "Publish service"}</button></td> : null}
              {!compact && section==="dispatch" && canManageDispatch ? <td className="actions-cell">{["received","finding_provider","unfilled"].includes(String(row.status)) ? <button className="row-action" onClick={() => onAdvanceDispatch?.(row)}>Offer next</button> : <span className="table-muted">—</span>}</td> : null}
              {!compact && section === "refunds" && canRefund ? <td className="actions-cell">{row.status === "requested" ? <><button className="row-action" onClick={() => onRefundDecision?.(row, "approved")}>Approve request</button><button className="row-action subtle" onClick={() => onRefundDecision?.(row, "rejected")}>Reject</button></> : <span className="table-muted">—</span>}</td> : null}
              {!compact && section === "reviews" && canModerate ? <td className="actions-cell">{row.moderation_status === "pending" ? <><button className="row-action" onClick={() => onModerateReview?.(row, "published")}>Publish</button><button className="row-action subtle" onClick={() => onModerateReview?.(row, "hidden")}>Hide</button></> : <span className="table-muted">—</span>}</td> : null}
              {!compact && section === "environment" && canEnvironment ? <td className="actions-cell">{["submitted","under_review","referred"].includes(String(row.status)) ? <><button className="row-action" onClick={() => onEnvironmentAction?.(row, "under_review")}>Review</button><button className="row-action subtle" onClick={() => onEnvironmentAction?.(row, "referred")}>Refer</button><button className="row-action subtle" onClick={() => onEnvironmentAction?.(row, "resolved")}>Resolve</button></> : <span className="table-muted">—</span>}</td> : null}
              {!compact && section === "tickets" && canSupport ? <td className="actions-cell"><button className="row-action" onClick={() => onReplyTicket?.(row)}>Reply / note</button>{row.status === "open" ? <button className="row-action subtle" onClick={() => onTicketStatus?.(row, "in_progress")}>Take ticket</button> : row.status === "in_progress" ? <><button className="row-action subtle" onClick={() => onTicketStatus?.(row, "waiting_customer")}>Await customer</button><button className="row-action subtle" onClick={() => onTicketStatus?.(row, "resolved")}>Resolve</button></> : row.status === "waiting_customer" ? <button className="row-action subtle" onClick={() => onTicketStatus?.(row, "in_progress")}>Resume</button> : <span className="table-muted">—</span>}</td> : null}
              {!compact && section === "waste" && canWaste ? <td className="actions-cell">{row.status === "pending" ? <button className="row-action" onClick={() => onWastePlanStatus?.(row, "active")}>Activate</button> : row.status === "active" ? <><button className="row-action" onClick={() => onWastePlanStatus?.(row, "paused")}>Pause</button><button className="row-action subtle" onClick={() => onWastePlanStatus?.(row, "cancelled")}>Cancel</button></> : row.status === "paused" ? <button className="row-action" onClick={() => onWastePlanStatus?.(row, "active")}>Resume</button> : <span className="table-muted">—</span>}</td> : null}
              {!compact && section === "payouts" && canPayout ? <td className="actions-cell">{row.status === "draft" ? <button className="row-action" onClick={() => onApprovePayout?.(row)}>Approve draft</button> : <span className="table-muted">—</span>}</td> : null}
              {!compact && section === "agent_credentials" && canAgentCredential ? <td className="actions-cell">{["issued","active"].includes(String(row.status)) ? <><button className="row-action" onClick={() => onCredentialStatus?.(row, "returned")}>Returned</button><button className="row-action subtle" onClick={() => onCredentialStatus?.(row, "revoked")}>Revoke</button><button className="row-action subtle" onClick={() => onCredentialStatus?.(row, "lost")}>Lost</button></> : <span className="table-muted">—</span>}</td> : null}
              {!compact && section === "products" && canProducts ? <td className="actions-cell"><button className="row-action" onClick={() => onToggleProduct?.(row)}>{row.is_published === true ? "Hide product" : "Publish product"}</button></td> : null}
              {!compact && section === "partner_documents" && canReviewPartnerDocuments ? <td className="actions-cell"><button className="row-action" onClick={() => onOpenPartnerDocument?.(row)}>Open document</button>{row.review_status === "pending_review" ? <><button className="row-action subtle" onClick={() => onReviewPartnerDocument?.(row, "approved")}>Approve</button><button className="row-action subtle" onClick={() => onReviewPartnerDocument?.(row, "rejected")}>Reject</button></> : <span className="table-muted">Reviewed</span>}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
