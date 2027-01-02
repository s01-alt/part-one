-- No VAT at launch (D-070): new settings rows start at 0%. Existing rows keep their value.
ALTER TABLE "platform_settings" ALTER COLUMN "vat_rate_bps" SET DEFAULT 0;
