/**
 * Deterministic rich demo dataset (clearly fictional shop, people & example prices).
 * Includes:
 * - 3 workers
 * - 60 customers (Tamil & English names, family links, regular/wedding/school groups)
 * - 120 orders across all configurable stages
 * - 1 active festival peak period with deliberate overload days
 * - Linked alterations / re-dos
 * - Outsourced embroidery / fall-pico / dyeing jobs
 * - Append-only ledger advances, part payments, balances, discounts, waivers
 * - Dated fictional price list
 */
import type {
  AppState,
  Customer,
  FestivalPeriod,
  GarmentTemplate,
  LedgerEntry,
  MeasurementProfile,
  MessageTemplate,
  Order,
  OutsourcedJob,
  PieceRateEntry,
  PriceList,
  StageConfig,
  TrialAppointment,
  Worker,
} from '../types/domain';
import { addDaysYmd, todayYmd } from '../lib/utils';

function makeSeededRand(seed = 4207) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const DEFAULT_STAGES: StageConfig[] = [
  { id: 'received', nameEn: 'Received', nameTa: 'பெறப்பட்டது', color: '#6B665F', order: 1 },
  { id: 'cutting', nameEn: 'Cutting', nameTa: 'வெட்டுதல்', color: '#B47B2B', order: 2 },
  { id: 'stitching', nameEn: 'Stitching', nameTa: 'தையல்', color: '#8B2635', order: 3 },
  { id: 'embroidery', nameEn: 'Embroidery', nameTa: 'ஆரி / எம்பிராய்டரி', color: '#7A3E65', order: 4 },
  { id: 'trial', nameEn: 'Trial', nameTa: 'டிரையல்', color: '#2E6699', order: 5 },
  { id: 'finishing', nameEn: 'Finishing', nameTa: 'முடிவுப் பணி', color: '#5A7635', order: 6 },
  { id: 'ready', nameEn: 'Ready', nameTa: 'தயார்', color: '#2F6F4E', order: 7, isFinal: true },
  { id: 'delivered', nameEn: 'Delivered', nameTa: 'வழங்கப்பட்டது', color: '#3E4C59', order: 8, isDelivery: true },
  { id: 'alteration', nameEn: 'Alteration', nameTa: 'திருத்தம்', color: '#B34D2E', order: 9, isAlteration: true },
];

export const DEFAULT_GARMENT_TEMPLATES: GarmentTemplate[] = [
  {
    id: 'tpl_blouse',
    code: 'BL',
    nameEn: 'Saree Blouse',
    nameTa: 'புடவை ரவிக்கை',
    dailyCapacity: 5,
    defaultLeadDays: 4,
    fields: [
      { id: 'chest', labelEn: 'Chest / Bust', labelTa: 'மார்பு', icon: 'chest', aliases: ['bust', 'maarbu', 'மார்பு சுற்றளவு'] },
      { id: 'waist', labelEn: 'Waist', labelTa: 'இடுப்பு', icon: 'waist', aliases: ['iduppu', 'இடுப்பு சுற்றளவு'] },
      { id: 'length', labelEn: 'Blouse Length', labelTa: 'நீளம்', icon: 'length', aliases: ['neelam', 'height', 'உயரம்'] },
      { id: 'shoulder', labelEn: 'Shoulder', labelTa: 'தோள்பட்டை', icon: 'shoulder', aliases: ['thol', 'tholpattai'] },
      { id: 'sleeveLength', labelEn: 'Sleeve Length', labelTa: 'கை நீளம்', icon: 'sleeve', aliases: ['kai neelam', 'கை'] },
      { id: 'sleeveRound', labelEn: 'Sleeve Round', labelTa: 'கை சுற்றளவு', icon: 'armhole', aliases: ['kai sutralavu', 'arm round'] },
      { id: 'frontNeck', labelEn: 'Front Neck', labelTa: 'முன் கழுத்து', icon: 'neck', aliases: ['mun kazhuthu'] },
      { id: 'backNeck', labelEn: 'Back Neck', labelTa: 'பின் கழுத்து', icon: 'neck', aliases: ['pin kazhuthu'] },
      { id: 'armhole', labelEn: 'Armhole', labelTa: 'அக்குள் சுற்றளவு', icon: 'armhole', aliases: ['akkul', 'arm'] },
    ],
    necklineOptions: [
      { en: 'Round Neck', ta: 'வட்ட கழுத்து' },
      { en: 'Boat Neck', ta: 'போட் நெக்' },
      { en: 'Princess Cut', ta: 'பிரின்சஸ் கட்' },
      { en: 'Deep U Back', ta: 'ஆழமான U கழுத்து' },
      { en: 'Square Neck', ta: 'சதுர கழுத்து' },
      { en: 'High Collar', ta: 'ஹை காலர்' },
    ],
    sleeveOptions: [
      { en: 'Elbow Sleeve', ta: 'முழங்கை கை' },
      { en: 'Short Sleeve', ta: 'குட்டை கை' },
      { en: 'Full Sleeve', ta: 'முழு கை' },
      { en: 'Puff Sleeve', ta: 'பப் கை' },
      { en: 'Sleeveless', ta: 'கை இல்லாதது' },
    ],
    stageIds: ['received', 'cutting', 'stitching', 'embroidery', 'trial', 'finishing', 'ready', 'delivered'],
    active: true,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'tpl_salwar',
    code: 'SL',
    nameEn: 'Salwar / Churidar',
    nameTa: 'சுடிதார்',
    dailyCapacity: 4,
    defaultLeadDays: 5,
    fields: [
      { id: 'chest', labelEn: 'Chest', labelTa: 'மார்பு', icon: 'chest', aliases: ['bust', 'maarbu'] },
      { id: 'waist', labelEn: 'Waist', labelTa: 'இடுப்பு', icon: 'waist', aliases: ['iduppu'] },
      { id: 'hip', labelEn: 'Hip', labelTa: 'இடுப்பு கீழ்', icon: 'hip', aliases: ['seat'] },
      { id: 'topLength', labelEn: 'Top Length', labelTa: 'டாப் நீளம்', icon: 'length', aliases: ['kurti length', 'length'] },
      { id: 'shoulder', labelEn: 'Shoulder', labelTa: 'தோள்பட்டை', icon: 'shoulder', aliases: ['thol'] },
      { id: 'sleeveLength', labelEn: 'Sleeve Length', labelTa: 'கை நீளம்', icon: 'sleeve', aliases: ['kai'] },
      { id: 'bottomLength', labelEn: 'Pant Length', labelTa: 'பேண்ட் நீளம்', icon: 'length', aliases: ['bottom', 'pant'] },
      { id: 'ankle', labelEn: 'Ankle Round', labelTa: 'கணுக்கால்', icon: 'ankle', aliases: ['bottom round'] },
    ],
    necklineOptions: [
      { en: 'Round Neck', ta: 'வட்ட கழுத்து' },
      { en: 'V-Neck', ta: 'V கழுத்து' },
      { en: 'Mandarin Collar', ta: 'காலர் நெக்' },
      { en: 'Sweetheart', ta: 'ஸ்வீட்ஹார்ட்' },
    ],
    sleeveOptions: [
      { en: '3/4 Sleeve', ta: 'முக்கால் கை' },
      { en: 'Elbow Sleeve', ta: 'முழங்கை கை' },
      { en: 'Full Sleeve', ta: 'முழு கை' },
      { en: 'Bell Sleeve', ta: 'பெல் கை' },
    ],
    stageIds: ['received', 'cutting', 'stitching', 'trial', 'finishing', 'ready', 'delivered'],
    active: true,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'tpl_paavadai',
    code: 'PV',
    nameEn: 'Pattu Paavadai',
    nameTa: 'பட்டு பாவாடை',
    dailyCapacity: 3,
    defaultLeadDays: 6,
    fields: [
      { id: 'chest', labelEn: 'Chest', labelTa: 'மார்பு', icon: 'chest', aliases: ['maarbu'] },
      { id: 'waist', labelEn: 'Waist', labelTa: 'இடுப்பு', icon: 'waist', aliases: ['iduppu'] },
      { id: 'blouseLength', labelEn: 'Choli Length', labelTa: 'சட்டை நீளம்', icon: 'length', aliases: ['top'] },
      { id: 'skirtLength', labelEn: 'Skirt Length', labelTa: 'பாவாடை நீளம்', icon: 'length', aliases: ['paavadai length', 'length'] },
      { id: 'shoulder', labelEn: 'Shoulder', labelTa: 'தோள்பட்டை', icon: 'shoulder', aliases: ['thol'] },
    ],
    necklineOptions: [
      { en: 'Round Neck', ta: 'வட்ட கழுத்து' },
      { en: 'Square Neck', ta: 'சதுர கழுத்து' },
      { en: 'Temple Border Neck', ta: 'கோவில் பார்டர்' },
    ],
    sleeveOptions: [
      { en: 'Puff Sleeve', ta: 'பப் கை' },
      { en: 'Short Sleeve', ta: 'குட்டை கை' },
      { en: 'Mega Sleeve', ta: 'மெகா கை' },
    ],
    stageIds: ['received', 'cutting', 'stitching', 'embroidery', 'finishing', 'ready', 'delivered'],
    active: true,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'tpl_shirt',
    code: 'SH',
    nameEn: 'Men Shirt / Kurta',
    nameTa: 'சட்டை / குர்தா',
    dailyCapacity: 4,
    defaultLeadDays: 4,
    fields: [
      { id: 'chest', labelEn: 'Chest', labelTa: 'மார்பு', icon: 'chest', aliases: ['maarbu'] },
      { id: 'waist', labelEn: 'Waist', labelTa: 'இடுப்பு', icon: 'waist', aliases: ['stomach', 'iduppu'] },
      { id: 'length', labelEn: 'Shirt Length', labelTa: 'நீளம்', icon: 'length', aliases: ['neelam'] },
      { id: 'shoulder', labelEn: 'Shoulder', labelTa: 'தோள்பட்டை', icon: 'shoulder', aliases: ['thol'] },
      { id: 'sleeveLength', labelEn: 'Sleeve Length', labelTa: 'கை நீளம்', icon: 'sleeve', aliases: ['kai'] },
      { id: 'neck', labelEn: 'Collar', labelTa: 'காலர்', icon: 'neck', aliases: ['kazhuthu'] },
    ],
    necklineOptions: [
      { en: 'Regular Collar', ta: 'சாதாரண காலர்' },
      { en: 'Chinese Collar', ta: 'சைனீஸ் காலர்' },
    ],
    sleeveOptions: [
      { en: 'Full Sleeve', ta: 'முழு கை' },
      { en: 'Half Sleeve', ta: 'அரை கை' },
    ],
    stageIds: ['received', 'cutting', 'stitching', 'finishing', 'ready', 'delivered'],
    active: true,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'tpl_uniform',
    code: 'UN',
    nameEn: 'School Uniform',
    nameTa: 'பள்ளி சீருடை',
    dailyCapacity: 8,
    defaultLeadDays: 3,
    fields: [
      { id: 'chest', labelEn: 'Chest', labelTa: 'மார்பு', icon: 'chest', aliases: ['maarbu'] },
      { id: 'waist', labelEn: 'Waist', labelTa: 'இடுப்பு', icon: 'waist', aliases: ['iduppu'] },
      { id: 'length', labelEn: 'Length', labelTa: 'நீளம்', icon: 'length', aliases: ['neelam'] },
      { id: 'shoulder', labelEn: 'Shoulder', labelTa: 'தோள்பட்டை', icon: 'shoulder', aliases: ['thol'] },
    ],
    necklineOptions: [{ en: 'School Collar', ta: 'பள்ளி காலர்' }],
    sleeveOptions: [
      { en: 'Half Sleeve', ta: 'அரை கை' },
      { en: 'Full Sleeve', ta: 'முழு கை' },
    ],
    stageIds: ['received', 'cutting', 'stitching', 'finishing', 'ready', 'delivered'],
    active: true,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

export const DEFAULT_MESSAGE_TEMPLATES: MessageTemplate[] = [
  {
    id: 'msg_confirm',
    key: 'order_confirmation',
    nameEn: 'Order Confirmation',
    nameTa: 'ஆர்டர் உறுதி',
    bodyEn: 'Vanakkam {customerName}! Thank you for your order {orderNumber} (Tag {tagNumber}) at {shopName}. Delivery date: {deliveryDate}. Balance: {balance}.',
    bodyTa: 'வணக்கம் {customerName}! {shopName} இல் உங்கள் ஆர்டர் {orderNumber} (டேக் {tagNumber}) பதிவு செய்யப்பட்டது. டெலிவரி தேதி: {deliveryDate}. நிலுவை: {balance}.',
  },
  {
    id: 'msg_trial',
    key: 'trial_reminder',
    nameEn: 'Trial Reminder',
    nameTa: 'டிரையல் நினைவூட்டல்',
    bodyEn: 'Vanakkam {customerName}, gentle reminder for your trial of order {orderNumber} at {shopName} on {trialDate}. Please let us know if you need another time.',
    bodyTa: 'வணக்கம் {customerName}, {shopName} இல் உங்கள் ஆர்டர் {orderNumber} டிரையல் {trialDate} அன்று உள்ளது. நேரம் மாற்ற வேண்டுமென்றால் தெரிவிக்கவும்.',
  },
  {
    id: 'msg_ready',
    key: 'ready_pickup',
    nameEn: 'Ready for Pickup',
    nameTa: 'பெறத் தயார்',
    bodyEn: 'Vanakkam {customerName}! Your order {orderNumber} (Tag {tagNumber}) is ready at {shopName}. Remaining balance: {balance}. Please collect at your convenience. {statusUrl}',
    bodyTa: 'வணக்கம் {customerName}! உங்கள் ஆர்டர் {orderNumber} (டேக் {tagNumber}) {shopName} இல் தயாராக உள்ளது. நிலுவைத் தொகை: {balance}. வசதிக்கேற்ப பெற்றுக் கொள்ளவும். {statusUrl}',
  },
  {
    id: 'msg_balance',
    key: 'balance_due',
    nameEn: 'Polite Balance Note',
    nameTa: 'நிலுவை தகவல்',
    bodyEn: 'Vanakkam {customerName}, a polite note regarding order {orderNumber} from {shopName}: remaining balance is {balance}. Thank you for your continued support.',
    bodyTa: 'வணக்கம் {customerName}, {shopName} ஆர்டர் {orderNumber} குறித்த தகவல்: நிலுவைத் தொகை {balance}. தங்கள் ஆதரவுக்கு நன்றி.',
  },
  {
    id: 'msg_delay',
    key: 'delay_notice',
    nameEn: 'Delay Notice',
    nameTa: 'தேதி மாற்றம் தகவல்',
    bodyEn: 'Vanakkam {customerName}, sorry for the change on order {orderNumber} at {shopName}. Updated delivery date: {newDate} ({reason}). Thank you for your patience.',
    bodyTa: 'வணக்கம் {customerName}, {shopName} ஆர்டர் {orderNumber} டெலிவரி தேதியில் சிறிய மாற்றம். புதிய தேதி: {newDate} ({reason}). பொறுமைக்கு நன்றி.',
  },
  {
    id: 'msg_festival',
    key: 'festival_cutoff',
    nameEn: 'Festival Cut-off',
    nameTa: 'பண்டிகை ஆர்டர் இறுதி தேதி',
    bodyEn: 'Vanakkam {customerName}! {festivalName} orders at {shopName} close on {cutoffDate} so we can stitch carefully on time. Drop by anytime before then.',
    bodyTa: 'வணக்கம் {customerName}! {shopName} இல் {festivalName} ஆர்டர்கள் {cutoffDate} அன்று முடிவடையும். நேரத்தில் தைத்துத் தர அதற்கு முன் அணுகவும்.',
  },
  {
    id: 'msg_cloth',
    key: 'waiting_cloth',
    nameEn: 'Waiting for Cloth',
    nameTa: 'துணி நினைவூட்டல்',
    bodyEn: 'Vanakkam {customerName}, whenever convenient, please drop off the cloth/lining for order {orderNumber} at {shopName} so we can begin cutting.',
    bodyTa: 'வணக்கம் {customerName}, வசதிக்கேற்ப {shopName} இல் ஆர்டர் {orderNumber}-க்கான துணி/லைனிங் கொடுத்தால் வெட்டுதலைத் தொடங்கலாம்.',
  },
  {
    id: 'msg_thanks',
    key: 'thank_you',
    nameEn: 'Thank You',
    nameTa: 'நன்றி செய்தி',
    bodyEn: 'Vanakkam {customerName}! Thank you for visiting {shopName}. We hope you love the fit. Do visit us again!',
    bodyTa: 'வணக்கம் {customerName}! {shopName} வருகைக்கு மிக்க நன்றி. தையல் பொருத்தம் பிடித்திருக்கும் என நம்புகிறோம்!',
  },
];

const FIRST_NAMES: Array<[string, string]> = [
  ['Meenakshi', 'மீனாட்சி'], ['Kavitha', 'கவிதா'], ['Priya', 'பிரியா'], ['Lakshmi', 'லட்சுமி'],
  ['Anitha', 'அனிதா'], ['Revathi', 'ரேவதி'], ['Selvi', 'செல்வி'], ['Malathi', 'மாலதி'],
  ['Gayathri', 'காயத்ரி'], ['Deepa', 'தீபா'], ['Vasanthi', 'வசந்தி'], ['Shanthi', 'சாந்தி'],
  ['Nandhini', 'நந்தினி'], ['Sangeetha', 'சங்கீதா'], ['Janaki', 'ஜானகி'], ['Bhuvana', 'புவனா'],
  ['Kalpana', 'கல்பனா'], ['Rani', 'ராணி'], ['Geetha', 'கீதா'], ['Usha', 'உஷா'],
  ['Divya', 'திவ்யா'], ['Harini', 'ஹரிணி'], ['Swathi', 'ஸ்வாதி'], ['Archana', 'அர்ச்சனா'],
  ['Sudha', 'சுதா'], ['Padma', 'பத்மா'], ['Vanitha', 'வனிதா'], ['Radha', 'ராதா'],
  ['Karthik', 'கார்த்திக்'], ['Suresh', 'சுரேஷ்'],
];

const LAST_INITIALS: Array<[string, string]> = [
  ['S', 'எஸ்'], ['K', 'கே'], ['R', 'ஆர்'], ['M', 'எம்'], ['V', 'வி'], ['N', 'என்'],
];

const AREAS = [
  'T. Nagar', 'Mylapore', 'Velachery', 'Adyar', 'Anna Nagar',
  'Madurai West', 'SS Colony', 'RS Puram', 'Gandhipuram', 'Chromepet',
];

export function createDemoState(baseDateYmd = todayYmd()): AppState {
  const rand = makeSeededRand(202612);
  const nowIso = `${baseDateYmd}T09:00:00.000Z`;

  const workers: Worker[] = [
    {
      id: 'w_master',
      name: 'Murugan (Master)',
      nameTa: 'முருகன் (மாஸ்டர்)',
      role: 'cutter',
      phone: '9000011001',
      dailyCapacity: 10,
      specialties: ['tpl_blouse', 'tpl_salwar', 'tpl_shirt'],
      pieceRatePerGarmentPaise: { tpl_blouse: 12000, tpl_salwar: 15000, tpl_shirt: 13000, tpl_paavadai: 18000, tpl_uniform: 8000 },
      active: true,
      createdAt: addDaysYmd(baseDateYmd, -60) + 'T09:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'w_tailor1',
      name: 'Kalaivani',
      nameTa: 'கலைவாணி',
      role: 'tailor',
      phone: '9000011002',
      dailyCapacity: 6,
      specialties: ['tpl_blouse', 'tpl_paavadai'],
      pieceRatePerGarmentPaise: { tpl_blouse: 14000, tpl_salwar: 14000, tpl_paavadai: 19000, tpl_uniform: 7500 },
      active: true,
      createdAt: addDaysYmd(baseDateYmd, -60) + 'T09:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'w_helper1',
      name: 'Senthil',
      nameTa: 'செந்தில்',
      role: 'helper',
      phone: '9000011003',
      dailyCapacity: 8,
      specialties: ['tpl_uniform', 'tpl_shirt'],
      pieceRatePerGarmentPaise: { tpl_uniform: 6000, tpl_shirt: 10000, tpl_blouse: 6000 },
      active: true,
      createdAt: addDaysYmd(baseDateYmd, -45) + 'T09:00:00.000Z',
      updatedAt: nowIso,
    },
  ];

  // Fictional example price list (explicitly flagged as fictional)
  const priceLists: PriceList[] = [
    {
      id: 'pl_example_v1',
      name: 'Example Shop Rates (Fictional v1)',
      effectiveFrom: addDaysYmd(baseDateYmd, -90),
      isFictionalExample: true,
      createdBy: 'Owner',
      createdAt: addDaysYmd(baseDateYmd, -90) + 'T09:00:00.000Z',
      items: [
        { garmentTemplateId: 'tpl_blouse', basePricePaise: 45000, liningChargePaise: 20000, embroideryChargePaise: 85000, expressChargePaise: 25000, notes: 'Fictional demo rate' },
        { garmentTemplateId: 'tpl_salwar', basePricePaise: 65000, liningChargePaise: 25000, embroideryChargePaise: 60000, expressChargePaise: 30000, notes: 'Fictional demo rate' },
        { garmentTemplateId: 'tpl_paavadai', basePricePaise: 90000, liningChargePaise: 30000, embroideryChargePaise: 95000, expressChargePaise: 35000, notes: 'Fictional demo rate' },
        { garmentTemplateId: 'tpl_shirt', basePricePaise: 55000, liningChargePaise: 0, embroideryChargePaise: 30000, expressChargePaise: 20000, notes: 'Fictional demo rate' },
        { garmentTemplateId: 'tpl_uniform', basePricePaise: 40000, liningChargePaise: 0, embroideryChargePaise: 0, expressChargePaise: 15000, notes: 'Fictional demo rate' },
      ],
    },
    {
      id: 'pl_example_v2',
      name: 'Example Shop Rates (Fictional Current)',
      effectiveFrom: addDaysYmd(baseDateYmd, -20),
      isFictionalExample: true,
      createdBy: 'Owner',
      createdAt: addDaysYmd(baseDateYmd, -20) + 'T09:00:00.000Z',
      items: [
        { garmentTemplateId: 'tpl_blouse', basePricePaise: 50000, liningChargePaise: 22000, embroideryChargePaise: 90000, expressChargePaise: 25000, notes: 'Fictional demo rate' },
        { garmentTemplateId: 'tpl_salwar', basePricePaise: 70000, liningChargePaise: 26000, embroideryChargePaise: 65000, expressChargePaise: 30000, notes: 'Fictional demo rate' },
        { garmentTemplateId: 'tpl_paavadai', basePricePaise: 95000, liningChargePaise: 32000, embroideryChargePaise: 100000, expressChargePaise: 40000, notes: 'Fictional demo rate' },
        { garmentTemplateId: 'tpl_shirt', basePricePaise: 60000, liningChargePaise: 0, embroideryChargePaise: 35000, expressChargePaise: 20000, notes: 'Fictional demo rate' },
        { garmentTemplateId: 'tpl_uniform', basePricePaise: 42000, liningChargePaise: 0, embroideryChargePaise: 0, expressChargePaise: 15000, notes: 'Fictional demo rate' },
      ],
    },
  ];

  // 60 fictional customers
  const customers: Customer[] = [];
  for (let i = 0; i < 60; i++) {
    const [fnEn, fnTa] = FIRST_NAMES[i % FIRST_NAMES.length];
    const [lnEn, lnTa] = LAST_INITIALS[Math.floor(i / FIRST_NAMES.length) % LAST_INITIALS.length];
    const suffix = i >= 30 ? ' II' : '';
    const isChildLink = i === 1 || i === 5 || i === 11;
    const groups: Customer['groups'] =
      i % 7 === 0 ? ['wedding'] : i % 5 === 0 ? ['school'] : ['regular'];
    customers.push({
      id: `cust_${String(i + 1).padStart(3, '0')}`,
      nameEn: `${fnEn} ${lnEn}.${suffix}`.trim(),
      nameTa: `${fnTa} ${lnTa}.`,
      phone: `98000${String(10000 + i).slice(-5)}`,
      area: AREAS[i % AREAS.length],
      preferredLanguage: i % 2 === 0 ? 'ta' : 'en',
      groups,
      familyGroupId: isChildLink || i === 0 || i === 4 || i === 10 ? `fam_${Math.floor(i / 2)}` : undefined,
      familyRelation: isChildLink ? 'Daughter' : i === 0 || i === 4 || i === 10 ? 'Mother' : undefined,
      sharedContactWithId: isChildLink ? `cust_${String(i).padStart(3, '0')}` : undefined,
      photoConsentForGallery: i % 4 === 0,
      optedOutMessages: i === 58,
      notes: i === 0 ? 'Prefers elbow sleeve & soft cotton lining' : undefined,
      createdAt: addDaysYmd(baseDateYmd, -60 + (i % 40)) + 'T10:00:00.000Z',
      updatedAt: addDaysYmd(baseDateYmd, -(i % 15)) + 'T12:00:00.000Z',
    });
  }

  // Versioned measurement profiles (multiple versions for first 20 customers)
  const measurements: MeasurementProfile[] = [];
  for (let i = 0; i < 60; i++) {
    const c = customers[i];
    const chest = 32 + Math.floor(rand() * 10);
    const waist = chest - 6;
    const v1Id = `meas_${c.id}_bl_v1`;
    measurements.push({
      id: v1Id,
      customerId: c.id,
      garmentTemplateId: 'tpl_blouse',
      version: 1,
      unit: 'in',
      takenBy: 'Murugan (Master)',
      takenAt: addDaysYmd(baseDateYmd, -45 + (i % 15)) + 'T11:00:00.000Z',
      values: {
        chest: { value: chest },
        waist: { value: waist },
        length: { value: 13.5 + (i % 3) * 0.5 },
        shoulder: { value: 13.5 + (i % 2) * 0.5 },
        sleeveLength: { value: 9.5 + (i % 3) },
        sleeveRound: { value: 11.5 },
        frontNeck: { value: 6.5 },
        backNeck: { value: 9.5 },
        armhole: { value: 15.5 },
      },
      createdAt: addDaysYmd(baseDateYmd, -45 + (i % 15)) + 'T11:00:00.000Z',
    });
    if (i < 20) {
      measurements.push({
        id: `meas_${c.id}_bl_v2`,
        customerId: c.id,
        garmentTemplateId: 'tpl_blouse',
        version: 2,
        unit: 'in',
        parentProfileId: v1Id,
        takenBy: 'Kalaivani',
        takenAt: addDaysYmd(baseDateYmd, -8) + 'T15:30:00.000Z',
        note: 'Updated after trial fit — slightly eased armhole',
        values: {
          chest: { value: chest + 0.5 },
          waist: { value: waist },
          length: { value: 14 + (i % 3) * 0.5 },
          shoulder: { value: 13.5 + (i % 2) * 0.5 },
          sleeveLength: { value: 10 + (i % 3) },
          sleeveRound: { value: 11.5 },
          frontNeck: { value: 6.5 },
          backNeck: { value: 9 },
          armhole: { value: 16 },
        },
        createdAt: addDaysYmd(baseDateYmd, -8) + 'T15:30:00.000Z',
      });
    }
  }

  // Active Festival Peak (Pongal / Festival rush around today+3 to today+9)
  const festivals: FestivalPeriod[] = [
    {
      id: 'fest_pongal_demo',
      nameEn: 'Pongal Peak Season (Demo)',
      nameTa: 'பொங்கல் பண்டிகை நெரிசல்',
      startDate: addDaysYmd(baseDateYmd, 2),
      endDate: addDaysYmd(baseDateYmd, 8),
      cutoffDate: addDaysYmd(baseDateYmd, 1),
      dailyCapacityOverride: 10,
      notes: 'Reduced buffer for festival deliveries; new urgent orders need owner approval.',
      active: true,
    },
  ];

  // 120 orders across all stages, with intentional overload during festival window
  const orders: Order[] = [];
  const ledger: LedgerEntry[] = [];
  const trials: TrialAppointment[] = [];
  const pieceRates: PieceRateEntry[] = [];
  const stageDistribution = [
    'delivered', 'delivered', 'delivered', 'delivered',
    'ready', 'ready',
    'finishing', 'trial', 'embroidery',
    'stitching', 'stitching', 'cutting', 'received', 'alteration',
  ];
  const priceMap = new Map(priceLists[1].items.map((it) => [it.garmentTemplateId, it]));

  for (let i = 0; i < 120; i++) {
    const orderNum = `TK-${String(1001 + i)}`;
    const tagNum = `T-${String(101 + i)}`;
    const cust = customers[i % customers.length];
    const tpl = DEFAULT_GARMENT_TEMPLATES[i % DEFAULT_GARMENT_TEMPLATES.length];
    const worker = workers[i % workers.length];
    const stageId = stageDistribution[i % stageDistribution.length];

    // Place a cluster of active orders inside the festival window to trigger real overload warnings
    let deliveryDate: string;
    if (i < 35) {
      // Recent delivered / older orders
      deliveryDate = addDaysYmd(baseDateYmd, -30 + (i % 28));
    } else if (i < 55) {
      // Today & overdue cluster
      deliveryDate = addDaysYmd(baseDateYmd, (i % 5) - 2);
    } else if (i < 95) {
      // Festival peak overload cluster (days +2 to +7)
      deliveryDate = addDaysYmd(baseDateYmd, 2 + (i % 5));
    } else {
      deliveryDate = addDaysYmd(baseDateYmd, 9 + (i % 14));
    }

    const createdDate = addDaysYmd(deliveryDate, -6);
    const createdAt = `${createdDate}T10:${String((i * 7) % 60).padStart(2, '0')}:00.000Z`;
    const priceRow = priceMap.get(tpl.id)!;
    const lining = tpl.id !== 'tpl_shirt' && tpl.id !== 'tpl_uniform' && i % 2 === 0;
    const hasEmbroidery = (tpl.id === 'tpl_blouse' || tpl.id === 'tpl_paavadai') && i % 4 === 0;
    const extraPaise = (lining ? priceRow.liningChargePaise : 0) + (hasEmbroidery ? priceRow.embroideryChargePaise : 0);
    const qty = tpl.id === 'tpl_uniform' ? 2 : 1;
    const isAlteration = stageId === 'alteration' && i > 0;
    const alterationWaived = isAlteration && i % 2 === 0;
    const unitPricePaise = isAlteration ? 20000 : priceRow.basePricePaise;
    const discountPaise = !isAlteration && i % 15 === 0 ? 5000 : 0;

    const measProfile = measurements.find((m) => m.customerId === cust.id);
    const orderId = `ord_${String(i + 1).padStart(3, '0')}`;

    const stageHistory = [
      { id: `sh_${orderId}_1`, stageId: 'received', changedBy: 'Owner', changedAt: createdAt },
    ];
    if (stageId !== 'received') {
      stageHistory.push({
        id: `sh_${orderId}_2`,
        stageId,
        changedBy: worker.name,
        changedAt: `${addDaysYmd(createdDate, 2)}T14:00:00.000Z`,
      });
    }

    const order: Order = {
      id: orderId,
      orderNumber: orderNum,
      tagNumber: tagNum,
      customerId: cust.id,
      garments: [
        {
          id: `gi_${orderId}_1`,
          garmentTemplateId: tpl.id,
          quantity: qty,
          designDescription:
            tpl.id === 'tpl_blouse'
              ? hasEmbroidery
                ? 'Aari mango motif border with piping'
                : 'Piping finish with back dori tassel'
              : tpl.id === 'tpl_salwar'
                ? 'Side slit straight cut with potli buttons'
                : 'Standard shop finish',
          neckline: tpl.necklineOptions[i % tpl.necklineOptions.length]?.en,
          sleeve: tpl.sleeveOptions[i % tpl.sleeveOptions.length]?.en,
          lining,
          embroideryWork: hasEmbroidery ? 'Aari / stone work' : undefined,
          referencePhotoIds: [],
          measurementProfileId: measProfile?.id,
          unitPricePaise,
          priceListId: i < 20 ? 'pl_example_v1' : 'pl_example_v2',
          extraChargesPaise: isAlteration ? 0 : extraPaise,
          extraChargeNote: extraPaise > 0 && !isAlteration ? [lining ? 'Lining' : '', hasEmbroidery ? 'Embroidery' : ''].filter(Boolean).join(' + ') : undefined,
          assignedWorkerId: worker.id,
        },
      ],
      custodyItems: [
        {
          id: `cus_${orderId}_1`,
          tagNumber: `${tagNum}-A`,
          itemType: isAlteration ? 'alteration_garment' : 'cloth',
          description: isAlteration ? 'Existing stitched blouse for loosening' : `${tpl.nameEn} fabric piece`,
          quantity: 1,
          unitLabel: isAlteration ? 'pcs' : 'set',
          color: ['Maroon', 'Peacock Blue', 'Mustard Gold', 'Bottle Green', 'Ivory'][i % 5],
          receivedAt: createdAt,
          receivedBy: 'Owner',
          returnedAt: stageId === 'delivered' ? `${deliveryDate}T18:00:00.000Z` : undefined,
          returnedBy: stageId === 'delivered' ? 'Owner' : undefined,
        },
        ...(lining
          ? [
              {
                id: `cus_${orderId}_2`,
                tagNumber: `${tagNum}-B`,
                itemType: 'lining' as const,
                description: 'Cotton lining piece',
                quantity: 1,
                unitLabel: 'meter',
                receivedAt: createdAt,
                receivedBy: 'Owner',
                returnedAt: stageId === 'delivered' ? `${deliveryDate}T18:00:00.000Z` : undefined,
              },
            ]
          : []),
      ],
      stageId,
      stageHistory,
      urgency: i % 11 === 0 ? 'express' : i % 6 === 0 ? 'urgent' : 'normal',
      trialDate: stageId === 'trial' || i % 9 === 0 ? baseDateYmd : addDaysYmd(deliveryDate, -2),
      deliveryDate,
      discountPaise,
      discountReason: discountPaise > 0 ? 'Regular family order goodwill' : undefined,
      assignedWorkerId: worker.id,
      parentOrderId: isAlteration ? `ord_${String(Math.max(1, i - 1)).padStart(3, '0')}` : undefined,
      isAlteration,
      alterationWaived,
      alterationFitNotes: isAlteration ? 'Ease side seam by 0.5 in after first wear' : undefined,
      waitingForCloth: stageId === 'received' && i % 3 === 0,
      delivery:
        stageId === 'delivered'
          ? {
              deliveredAt: `${deliveryDate}T18:00:00.000Z`,
              handedOverBy: 'Owner',
              itemsReturnedIds: [`cus_${orderId}_1`],
              balanceCollectedPaise: 0,
              acknowledgementType: 'tap',
              acknowledgedByName: cust.nameEn,
            }
          : undefined,
      createdBy: 'Owner',
      createdAt,
      updatedAt: stageHistory[stageHistory.length - 1].changedAt,
    };

    orders.push(order);

    // Append-only ledger entries matching the order
    const gross = alterationWaived ? 0 : unitPricePaise * qty + (isAlteration ? 0 : extraPaise);
    if (gross > 0) {
      ledger.push({
        id: `led_${orderId}_chg`,
        orderId,
        customerId: cust.id,
        type: 'charge',
        amountPaise: gross,
        note: isAlteration ? `Alteration charge for ${orderNum}` : `Order ${orderNum} (${tpl.nameEn})`,
        createdBy: 'Owner',
        createdAt,
      });
    }
    if (discountPaise > 0) {
      ledger.push({
        id: `led_${orderId}_disc`,
        orderId,
        customerId: cust.id,
        type: 'discount',
        amountPaise: discountPaise,
        note: 'Goodwill discount',
        createdBy: 'Owner',
        createdAt,
      });
    }
    const net = Math.max(0, gross - discountPaise);
    const modes: Array<'cash' | 'upi' | 'bank' | 'card'> = ['upi', 'cash', 'upi', 'cash', 'card'];
    if (stageId === 'delivered' && net > 0) {
      const adv = Math.round(net * 0.4);
      ledger.push({
        id: `led_${orderId}_adv`,
        orderId,
        customerId: cust.id,
        type: 'advance',
        amountPaise: adv,
        paymentMode: modes[i % modes.length],
        reference: `REF${1000 + i}`,
        note: 'Advance at order counter',
        createdBy: 'Owner',
        createdAt,
      });
      ledger.push({
        id: `led_${orderId}_bal`,
        orderId,
        customerId: cust.id,
        type: 'balance',
        amountPaise: net - adv,
        paymentMode: modes[(i + 1) % modes.length],
        reference: `DEL${1000 + i}`,
        note: 'Final balance on delivery',
        createdBy: 'Owner',
        createdAt: `${deliveryDate}T18:00:00.000Z`,
      });
    } else if (net > 0 && i % 3 !== 0) {
      const adv = Math.round((net * 0.4) / 100) * 100; // Clean rupee rounding
      if (adv > 0 && adv < net) {
        ledger.push({
          id: `led_${orderId}_adv`,
          orderId,
          customerId: cust.id,
          type: 'advance',
          amountPaise: adv,
          paymentMode: modes[i % modes.length],
          reference: `ADV${2000 + i}`,
          note: 'Advance paid',
          createdBy: 'Owner',
          createdAt: i % 5 === 0 ? `${baseDateYmd}T11:15:00.000Z` : createdAt,
        });
      }
    }

    if (stageId === 'trial' || (i >= 35 && i < 42)) {
      trials.push({
        id: `tr_${orderId}`,
        orderId,
        customerId: cust.id,
        date: baseDateYmd,
        slot: ['10:30', '11:30', '14:00', '15:30', '17:00', '18:00'][trials.length % 6],
        durationMinutes: 30,
        notes: 'Check neckline depth & sleeve ease',
        status: 'scheduled',
        createdAt,
      });
    }

    if (stageId === 'delivered' || stageId === 'ready') {
      const rate = worker.pieceRatePerGarmentPaise[tpl.id] ?? 10000;
      pieceRates.push({
        id: `pr_${orderId}`,
        workerId: worker.id,
        orderId,
        garmentTemplateId: tpl.id,
        quantity: qty,
        ratePaise: rate,
        totalPaise: rate * qty,
        workDate: deliveryDate,
        createdAt,
      });
    }
  }

  const outsourcedJobs: OutsourcedJob[] = [
    {
      id: 'out_001',
      orderId: orders[5].id,
      vendorName: 'Lakshmi Aari Works (Demo)',
      vendorPhone: '9000099001',
      workType: 'aari',
      itemDescription: 'Bridal blouse back neck & sleeve zardosi border',
      sentDate: addDaysYmd(baseDateYmd, -4),
      expectedReturnDate: addDaysYmd(baseDateYmd, -1), // Overdue alert
      costPaise: 140000,
      paidPaise: 50000,
      notes: 'Urgent — call vendor before noon',
      createdAt: addDaysYmd(baseDateYmd, -4) + 'T10:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'out_002',
      orderId: orders[12].id,
      vendorName: 'Sri Murugan Fall & Pico (Demo)',
      vendorPhone: '9000099002',
      workType: 'fall_pico',
      itemDescription: '2 silk sarees fall stitch & tassel',
      sentDate: addDaysYmd(baseDateYmd, -1),
      expectedReturnDate: addDaysYmd(baseDateYmd, 1),
      costPaise: 30000,
      paidPaise: 0,
      createdAt: addDaysYmd(baseDateYmd, -1) + 'T12:00:00.000Z',
      updatedAt: nowIso,
    },
  ];

  return {
    schemaVersion: 1,
    deviceId: 'dev_demo_primary',
    lamport: 1,
    currentRole: 'owner',
    currentActor: 'Owner',
    locale: 'en',
    settings: {
      shopNameEn: 'Annai Silk Boutique (Demo)',
      shopNameTa: 'அன்னை சில்க் பூட்டிக் (மாதிரி)',
      ownerName: 'Lakshmi (Demo)',
      phone: '9000000000',
      addressEn: '12 South Street, Mylapore, Chennai (Fictional)',
      addressTa: '12 தெற்குத் தெரு, மயிலாப்பூர், சென்னை (கற்பனை)',
      upiVpa: 'demo.shop@okaxis',
      upiPayeeName: 'Annai Silk Boutique Demo',
      gstNumber: '',
      gstEnabled: false,
      gstRatePercent: 5,
      gstNoteShown: true,
      defaultUnit: 'in',
      defaultDailyCapacity: 12,
      quietHoursStart: '21:00',
      quietHoursEnd: '08:30',
      dailyMessageCap: 2,
      pinEnabled: false,
      backupCloudOptIn: false,
      syncEndpoint: 'http://localhost:8787',
      syncEnabled: false,
      voiceProvider: 'offline',
      aiEnabled: false,
      aiProvider: 'off',
      aiEndpoint: 'http://localhost:11434/api/generate',
      aiModel: 'llama3.2',
      messagingApiEnabled: false,
      messagingProvider: 'none',
      messagingConsentConfirmed: false,
    },
    workers,
    garmentTemplates: DEFAULT_GARMENT_TEMPLATES,
    stages: DEFAULT_STAGES,
    customers,
    measurements,
    orders,
    photos: [],
    ledger,
    priceLists,
    quotes: [],
    trials,
    outsourcedJobs,
    pieceRates,
    festivals,
    messageTemplates: DEFAULT_MESSAGE_TEMPLATES,
    messageLogs: [],
    statusLinks: [],
    auditLogs: [
      {
        id: 'aud_init',
        action: 'export',
        entityType: 'system',
        entityId: 'demo',
        actor: 'System',
        actorRole: 'owner',
        summary: 'Initialized demo workspace with fictional data only',
        timestamp: nowIso,
      },
    ],
    syncEvents: [],
    pilotMetrics: [],
    isDemoData: true,
  };
}
