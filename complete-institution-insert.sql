-- Complete institution data insert with all fields needed by the frontend
INSERT INTO "Institution" ("id", "name", "slug", "description", "address", "contact", "website", "image", "location", "established", "type", "highlights", "createdAt", "updatedAt") 
VALUES 
-- Eldopoly College
('2b5de2e1-3060-4e74-ace9-9d7c12d4e7e9', 'Eldopoly College', 'eldopoly-college', 'A modern private college offering diploma programs in business and digital media.', NULL, NULL, NULL, '/images/eldopoly-college.jpg', 'Eldoret, Kenya', '2015', 'Private College', '["Small class sizes and personalised tutoring","Industry-linked entrepreneurship labs","Flexible evening and weekend classes"]', '2026-07-22 14:39:07.602062', '2026-07-22 14:39:07.602062'),
-- RVTTI College
('51bd3366-8c9c-4f2a-a5c0-5a23e6178649', 'RVTTI College', 'rvtti-college', 'A vocational training center focused on practical skills and career-ready certificates.', NULL, NULL, NULL, '/images/rvtti-college.jpg', 'Eldoret, Kenya', '2010', 'Technical and Vocational College', '["Hands-on workshops and industry placements","Career support for technical diploma graduates","Affordable short courses for working learners"]', '2026-07-22 14:39:07.602062', '2026-07-22 14:39:07.602062'),
-- Moi University
('cd431555-fe0a-4413-bfc8-62e21ea52053', 'Moi University', 'moi-university', 'A comprehensive university offering arts, sciences, medicine, law, and education.', NULL, NULL, NULL, '/images/moi-university.jpg', 'Eldoret, Kenya', '1984', 'Public University', '["Well-established faculty of medicine and health sciences","Extensive library and research facilities","Strong professional training and internships"]', '2026-07-22 14:39:07.602062', '2026-07-22 14:39:07.602062'),
-- University of Eldoret
('e2cdc575-b2e6-4097-8568-5639bfc0948f', 'University of Eldoret', 'university-of-eldoret', 'A leading public university with strong programs in agriculture, education, business, and engineering.', NULL, NULL, NULL, '/images/university-of-eldoret.jpg', 'Eldoret, Kenya', '1990', 'Public University', '["Top agricultural sciences faculty in the Rift Valley","Modern research labs and teaching farms","Student support services for campus life and accommodation"]', '2026-07-22 14:39:07.602062', '2026-07-22 14:39:07.602062')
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