/**
 * Single configuration constant for the application name and identity.
 * Change these values in one place to rename the app everywhere.
 */
export const APP_CONFIG = {
  name: 'Thaiyal Kanakku',
  nameTamil: 'தையல் கணக்கு',
  shortName: 'Thaiyal',
  taglineEn: 'Tailor & Boutique Order Tracker',
  taglineTa: 'தையல்கடை & பூட்டிக் ஆர்டர் பதிவேடு',
  version: '1.0.0',
  storagePrefix: 'thaiyal_kanakku',
  dbName: 'thaiyal_kanakku_encrypted_db',
  dbVersion: 1,
  defaultQuietHours: { start: '21:00', end: '08:30' },
  defaultDailyMessageCapPerCustomer: 2,
  maxPhotoDimensionPx: 1024,
  photoJpegQuality: 0.78,
} as const;

export const APP_NAME = APP_CONFIG.name;
export const APP_NAME_TA = APP_CONFIG.nameTamil;
