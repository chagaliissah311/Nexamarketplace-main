-- Insert Institution data with all fields
INSERT INTO "Institution" ("id", "name", "slug", "description", "address", "contact", "website", "image", "location", "established", "type", "highlights", "createdAt", "updatedAt") 
VALUES 
('2b5de2e1-3060-4e74-ace9-9d7c12d4e7e9', 'Eldopoly College', 'eldopoly-college', 'A modern private college offering diploma programs in business and digital media.', NULL, NULL, NULL, NULL, 'Eldoret, Kenya', '2015', 'Private College', NULL, '2026-07-22 14:39:07.602062', '2026-07-22 14:39:07.602062')
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "slug" = EXCLUDED."slug",
  "description" = EXCLUDED."description",
  "address" = EXCLUDED."address",
  "contact" = EXCLUDED."contact",
  "website" = EXCLUDED."website",
  "image" = EXCLUDED."image",
  "location" = EXCLUDED."location",
  "established" = EXCLUDED."established",
  "type" = EXCLUDED."type",
  "highlights" = EXCLUDED."highlights",
  "updatedAt" = EXCLUDED."updatedAt";

INSERT INTO "Institution" ("id", "name", "slug", "description", "address", "contact", "website", "image", "location", "established", "type", "highlights", "createdAt", "updatedAt") 
VALUES 
('51bd3366-8c9c-4f2a-a5c0-5a23e6178649', 'RVTTI College', 'rvtti-college', 'A vocational training center focused on practical skills and career-ready certificates.', NULL, NULL, NULL, NULL, 'Eldoret, Kenya', '2010', 'Technical and Vocational College', NULL, '2026-07-22 14:39:07.602062', '2026-07-22 14:39:07.602062')
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "slug" = EXCLUDED."slug",
  "description" = EXCLUDED."description",
  "address" = EXCLUDED."address",
  "contact" = EXCLUDED."contact",
  "website" = EXCLUDED."website",
  "image" = EXCLUDED."image",
  "location" = EXCLUDED."location",
  "established" = EXCLUDED."established",
  "type" = EXCLUDED."type",
  "highlights" = EXCLUDED."highlights",
  "updatedAt" = EXCLUDED."updatedAt";

INSERT INTO "Institution" ("id", "name", "slug", "description", "address", "contact", "website", "image", "location", "established", "type", "highlights", "createdAt", "updatedAt") 
VALUES 
('cd431555-fe0a-4413-bfc8-62e21ea52053', 'Moi University', 'moi-university', 'A comprehensive university offering arts, sciences, medicine, law, and education.', NULL, NULL, NULL, NULL, 'Eldoret, Kenya', '1984', 'Public University', NULL, '2026-07-22 14:39:07.602062', '2026-07-22 14:39:07.602062')
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "slug" = EXCLUDED."slug",
  "description" = EXCLUDED."description",
  "address" = EXCLUDED."address",
  "contact" = EXCLUDED."contact",
  "website" = EXCLUDED."website",
  "image" = EXCLUDED."image",
  "location" = EXCLUDED."location",
  "established" = EXCLUDED."established",
  "type" = EXCLUDED."type",
  "highlights" = EXCLUDED."highlights",
  "updatedAt" = EXCLUDED."updatedAt";

INSERT INTO "Institution" ("id", "name", "slug", "description", "address", "contact", "website", "image", "location", "established", "type", "highlights", "createdAt", "updatedAt") 
VALUES 
('e2cdc575-b2e6-4097-8568-5639bfc0948f', 'University of Eldoret', 'university-of-eldoret', 'A leading public university with strong programs in agriculture, education, business, and engineering.', NULL, NULL, NULL, NULL, 'Eldoret, Kenya', '1990', 'Public University', NULL, '2026-07-22 14:39:07.602062', '2026-07-22 14:39:07.602062')
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "slug" = EXCLUDED."slug",
  "description" = EXCLUDED."description",
  "address" = EXCLUDED."address",
  "contact" = EXCLUDED."contact",
  "website" = EXCLUDED."website",
  "image" = EXCLUDED."image",
  "location" = EXCLUDED."location",
  "established" = EXCLUDED."established",
  "type" = EXCLUDED."type",
  "highlights" = EXCLUDED."highlights",
  "updatedAt" = EXCLUDED."updatedAt";