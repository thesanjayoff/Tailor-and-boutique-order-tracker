export type Locale = 'en' | 'ta';
export type MeasurementUnit = 'in' | 'cm';
export type CustomerGroup = 'regular' | 'wedding' | 'school';
export type Urgency = 'normal' | 'urgent' | 'express';
export type Role = 'owner' | 'cutter' | 'tailor' | 'helper' | 'accountant';
export type PaymentMode = 'cash' | 'upi' | 'bank' | 'card';

export type LedgerEntryType =
  | 'charge'
  | 'advance'
  | 'part_payment'
  | 'balance'
  | 'discount'
  | 'waiver'
  | 'refund'
  | 'reversal';

export interface BilingualLabel {
  en: string;
  ta: string;
}

export interface ShopSettings {
  shopNameEn: string;
  shopNameTa: string;
  ownerName: string;
  phone: string;
  addressEn: string;
  addressTa: string;
  upiVpa: string;
  upiPayeeName: string;
  gstNumber: string; // Optional, entered by shop
  gstEnabled: boolean;
  gstRatePercent: number; // Editable by shop, never hardcoded as legal rule
  gstNoteShown: boolean;
  defaultUnit: MeasurementUnit;
  defaultDailyCapacity: number;
  quietHoursStart: string; // HH:mm
  quietHoursEnd: string; // HH:mm
  dailyMessageCap: number;
  pinEnabled: boolean;
  pinHash?: string;
  pinSalt?: string;
  backupCloudOptIn: boolean;
  syncEndpoint: string;
  syncEnabled: boolean;
  voiceProvider: 'offline' | 'bhashini' | 'sarvam';
  voiceApiKey?: string;
  voiceEndpoint?: string;
  aiEnabled: boolean;
  aiProvider: 'off' | 'local' | 'remote';
  aiEndpoint: string;
  aiModel: string;
  messagingApiEnabled: boolean;
  messagingProvider: 'none' | 'whatsapp_business' | 'sms_dlt';
  messagingConsentConfirmed: boolean;
}

export interface Worker {
  id: string;
  name: string;
  nameTa: string;
  role: Role;
  phone?: string;
  dailyCapacity: number;
  specialties: string[]; // garmentTemplateIds
  pieceRatePerGarmentPaise: Record<string, number>;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MeasurementFieldDef {
  id: string;
  labelEn: string;
  labelTa: string;
  icon: 'chest' | 'waist' | 'hip' | 'length' | 'shoulder' | 'sleeve' | 'neck' | 'armhole' | 'thigh' | 'ankle' | 'rise' | 'other';
  defaultValue?: number;
  min?: number;
  max?: number;
  aliases: string[]; // Tamil + English + Tanglish keywords for voice entry
}

export interface GarmentTemplate {
  id: string;
  code: string;
  nameEn: string;
  nameTa: string;
  dailyCapacity: number;
  defaultLeadDays: number;
  fields: MeasurementFieldDef[];
  necklineOptions: BilingualLabel[];
  sleeveOptions: BilingualLabel[];
  stageIds: string[];
  active: boolean;
  updatedAt: string;
}

export interface StageConfig {
  id: string;
  nameEn: string;
  nameTa: string;
  color: string;
  order: number;
  isFinal?: boolean;
  isDelivery?: boolean;
  isAlteration?: boolean;
}

export interface Customer {
  id: string;
  nameEn: string;
  nameTa: string;
  phone?: string;
  area?: string;
  notes?: string;
  preferredLanguage: Locale;
  groups: CustomerGroup[];
  familyGroupId?: string;
  familyRelation?: string; // e.g. mother, daughter, sister
  sharedContactWithId?: string;
  optedOutMessages?: boolean;
  photoConsentForGallery?: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MeasurementEntryValue {
  value: number;
  note?: string;
}

export interface MeasurementProfile {
  id: string;
  customerId: string;
  garmentTemplateId: string;
  version: number;
  unit: MeasurementUnit;
  values: Record<string, MeasurementEntryValue>;
  takenBy: string;
  takenAt: string;
  sourceOrderId?: string;
  note?: string;
  parentProfileId?: string;
  createdAt: string;
}

export interface PhotoAsset {
  id: string;
  dataUrl: string; // EXIF-stripped compressed image
  kind: 'garment' | 'cloth' | 'design' | 'custody' | 'gallery';
  label?: string;
  faceWarningAcknowledged?: boolean;
  galleryApproved?: boolean;
  sha256: string;
  createdAt: string;
}

export interface CustodyItem {
  id: string;
  tagNumber: string;
  itemType: 'cloth' | 'lining' | 'buttons' | 'lace' | 'alteration_garment' | 'other';
  description: string;
  quantity: number;
  unitLabel: string; // meters, pcs, set
  color?: string;
  photoId?: string;
  receivedAt: string;
  receivedBy: string;
  returnedAt?: string;
  returnedBy?: string;
  conditionNote?: string;
}

export interface OrderGarmentItem {
  id: string;
  garmentTemplateId: string;
  quantity: number;
  designDescription: string;
  neckline?: string;
  sleeve?: string;
  lining: boolean;
  embroideryWork?: string;
  referencePhotoIds: string[];
  measurementProfileId?: string;
  unitPricePaise: number;
  priceListId?: string;
  priceOverrideReason?: string;
  extraChargesPaise: number;
  extraChargeNote?: string;
  fitNotes?: string;
  assignedWorkerId?: string;
}

export interface StageHistoryEntry {
  id: string;
  stageId: string;
  changedBy: string;
  changedAt: string;
  note?: string;
}

export interface TrialAppointment {
  id: string;
  orderId: string;
  customerId: string;
  date: string; // YYYY-MM-DD
  slot: string; // HH:mm
  durationMinutes: number;
  notes?: string;
  status: 'scheduled' | 'completed' | 'missed' | 'cancelled';
  createdAt: string;
}

export interface DeliveryRecord {
  deliveredAt: string;
  handedOverBy: string;
  itemsReturnedIds: string[];
  balanceCollectedPaise: number;
  acknowledgementType: 'tap' | 'signature';
  signatureDataUrl?: string;
  acknowledgedByName: string;
  notes?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  tagNumber: string;
  customerId: string;
  garments: OrderGarmentItem[];
  custodyItems: CustodyItem[];
  stageId: string;
  stageHistory: StageHistoryEntry[];
  urgency: Urgency;
  trialDate?: string;
  deliveryDate: string;
  suggestedDate?: string;
  dateOverrideReason?: string;
  discountPaise: number;
  discountReason?: string;
  notes?: string;
  assignedWorkerId?: string;
  parentOrderId?: string; // For alterations / re-dos
  isAlteration?: boolean;
  alterationWaived?: boolean;
  alterationFitNotes?: string;
  waitingForCloth?: boolean;
  delivery?: DeliveryRecord;
  galleryPhotoConsent?: boolean;
  deletedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerEntry {
  id: string;
  orderId: string;
  customerId: string;
  type: LedgerEntryType;
  amountPaise: number; // Always positive integer; sign derived by type
  paymentMode?: PaymentMode;
  reference?: string;
  note: string;
  reversesEntryId?: string;
  createdBy: string;
  createdAt: string;
}

export interface PriceListItem {
  garmentTemplateId: string;
  basePricePaise: number;
  liningChargePaise: number;
  embroideryChargePaise: number;
  expressChargePaise: number;
  notes?: string;
}

export interface PriceList {
  id: string;
  name: string;
  effectiveFrom: string; // YYYY-MM-DD
  isFictionalExample: boolean;
  items: PriceListItem[];
  createdBy: string;
  createdAt: string;
}

export interface Quote {
  id: string;
  quoteNumber: string;
  customerId: string;
  priceListId: string;
  items: Array<{
    garmentTemplateId: string;
    quantity: number;
    lining: boolean;
    embroidery: boolean;
    express: boolean;
    unitTotalPaise: number;
    note?: string;
  }>;
  discountPaise: number;
  totalPaise: number;
  status: 'draft' | 'approved' | 'converted';
  convertedOrderId?: string;
  createdAt: string;
}

export interface OutsourcedJob {
  id: string;
  orderId: string;
  vendorName: string;
  vendorPhone?: string;
  workType: 'embroidery' | 'fall_pico' | 'dyeing' | 'aari' | 'handwork' | 'other';
  itemDescription: string;
  sentDate: string;
  expectedReturnDate: string;
  receivedDate?: string;
  costPaise: number;
  paidPaise: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PieceRateEntry {
  id: string;
  workerId: string;
  orderId: string;
  garmentTemplateId: string;
  quantity: number;
  ratePaise: number;
  totalPaise: number;
  workDate: string;
  note?: string;
  createdAt: string;
}

export interface FestivalPeriod {
  id: string;
  nameEn: string;
  nameTa: string;
  startDate: string;
  endDate: string;
  cutoffDate: string;
  dailyCapacityOverride?: number;
  notes?: string;
  active: boolean;
}

export interface MessageTemplate {
  id: string;
  key:
    | 'order_confirmation'
    | 'trial_reminder'
    | 'ready_pickup'
    | 'balance_due'
    | 'delay_notice'
    | 'festival_cutoff'
    | 'waiting_cloth'
    | 'thank_you';
  nameEn: string;
  nameTa: string;
  bodyEn: string;
  bodyTa: string;
}

export interface MessageLogEntry {
  id: string;
  customerId: string;
  orderId?: string;
  templateKey: MessageTemplate['key'];
  channel: 'whatsapp' | 'sms';
  sentAt: string;
  sentBy: string;
  // Intentionally does NOT store message body content
}

export interface StatusLinkRecord {
  id: string;
  orderId: string;
  customerId: string;
  tokenHash: string;
  tokenPreview: string; // masked, only last 6 chars for management UI
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
  accessCount: number;
}

export interface AuditLogEntry {
  id: string;
  action:
    | 'price_override'
    | 'soft_delete'
    | 'restore'
    | 'hard_delete'
    | 'ledger_reversal'
    | 'export'
    | 'backup_restore'
    | 'pin_change'
    | 'role_change'
    | 'status_link_create'
    | 'status_link_revoke'
    | 'date_override'
    | 'ai_request'
    | 'sync_push'
    | 'sync_pull';
  entityType: string;
  entityId: string;
  actor: string;
  actorRole: Role;
  summary: string;
  timestamp: string;
}

export interface SyncEvent {
  id: string;
  entityType: string;
  entityId: string;
  op: 'upsert' | 'append' | 'delete';
  fieldPath?: string;
  payload: unknown;
  actor: string;
  role: Role;
  lamport: number;
  deviceId: string;
  timestamp: string;
}

export interface PilotMetricEntry {
  id: string;
  shopCode: string;
  metricType: 'new_order_time' | 'repeat_order_time' | 'delivery_time' | 'voice_accuracy' | 'ocr_accuracy' | 'festival_accuracy' | 'pilot_weekly';
  appValue: number;
  baselineValue?: number;
  unit: string;
  notes?: string;
  recordedAt: string;
}

export interface AppState {
  schemaVersion: number;
  deviceId: string;
  lamport: number;
  currentRole: Role;
  currentActor: string;
  locale: Locale;
  settings: ShopSettings;
  workers: Worker[];
  garmentTemplates: GarmentTemplate[];
  stages: StageConfig[];
  customers: Customer[];
  measurements: MeasurementProfile[];
  orders: Order[];
  photos: PhotoAsset[];
  ledger: LedgerEntry[];
  priceLists: PriceList[];
  quotes: Quote[];
  trials: TrialAppointment[];
  outsourcedJobs: OutsourcedJob[];
  pieceRates: PieceRateEntry[];
  festivals: FestivalPeriod[];
  messageTemplates: MessageTemplate[];
  messageLogs: MessageLogEntry[];
  statusLinks: StatusLinkRecord[];
  auditLogs: AuditLogEntry[];
  syncEvents: SyncEvent[];
  pilotMetrics: PilotMetricEntry[];
  lastBackupAt?: string;
  lastSyncedAt?: string;
  isDemoData: boolean;
}
