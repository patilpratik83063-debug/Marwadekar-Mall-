-- Demo store settings, delivery zones and slot templates.
-- Everything here is editable from /admin → Settings.

insert into public.app_settings (
  id, store_name, tagline, logo_url, theme,
  contact_phone, whatsapp_number, email, address, map_url, store_lat, store_lng, timezone,
  hours, holidays, store_closed_manual, store_closed_message,
  maintenance_mode, maintenance_message, announcement,
  delivery_promise, slot_mode, asap_enabled,
  min_order_paise, delivery_fee_paise, free_delivery_threshold_paise,
  small_cart_fee_paise, small_cart_threshold_paise, packaging_fee_paise,
  online_payment_enabled, cod_enabled, cod_max_order_paise, prices_include_gst,
  min_app_version, force_update_message, policies, popular_searches
) values (
  true,
  'Marawadekar Mall',
  'Pandharpur''s favourite supermarket, now at your door',
  'seed/brand/logo.webp',
  '{
     "primary": "#D00103",
     "primary_dark": "#960002",
     "on_primary": "#FFFFFF",
     "secondary": "#1F2937",
     "accent": "#F59E0B",
     "success": "#15803D",
     "background": "#FFFFFF",
     "surface": "#FFF6F6",
     "text": "#111827",
     "muted": "#6B7280",
     "border": "#F1E3E3"
   }'::jsonb,
  '+91 91507 17272',
  '919150717272',
  'hello@marawadekarmall.example',
  '3959/11, Station Road, near Tanpure Maharaj Math, Pandharpur, Maharashtra 413304',
  'https://maps.google.com/?q=17.6747,75.3274',
  17.6747, 75.3274, 'Asia/Kolkata',
  '{
     "mon": {"open": "09:00", "close": "21:00", "closed": false},
     "tue": {"open": "09:00", "close": "21:00", "closed": false},
     "wed": {"open": "09:00", "close": "21:00", "closed": false},
     "thu": {"open": "09:00", "close": "21:00", "closed": false},
     "fri": {"open": "09:00", "close": "21:00", "closed": false},
     "sat": {"open": "09:00", "close": "21:00", "closed": false},
     "sun": {"open": "09:00", "close": "21:00", "closed": false}
   }'::jsonb,
  '{}', false, 'We are closed right now. Order now and we will deliver when we open.',
  false, 'We are making the app better. Please check back in a few minutes.',
  '{"enabled": true, "text": "Free delivery on orders above ₹499 in Pandharpur", "bg_color": "#FFF1C2", "text_color": "#7A4B00", "link": null}'::jsonb,
  'Delivery in 45–60 min', true, true,
  19900, 2000, 49900,
  0, 0, 0,
  true, true, 300000, true,
  '1.0.0', 'A new version of the app is available. Please update to continue.',
  jsonb_build_object(
    'about', 'Marawadekar Mall is a supermarket on Station Road, Pandharpur, serving families with groceries, pooja items and home essentials. Now you can order online and we deliver to your door.',
    'terms', 'By placing an order you agree to pay the amount shown at checkout. Prices and availability can change without notice. We may cancel an order if an item is unavailable; any amount paid will be refunded.',
    'privacy', 'We collect your name, phone number and delivery address only to deliver your orders and contact you about them. We do not sell your data.',
    'refund', 'If an item is damaged, expired or wrong, tell us within 24 hours of delivery and we will replace it or refund you. Online payment refunds reach your account in 5–7 working days.',
    'delivery', 'We deliver within Pandharpur city and nearby areas. Delivery is free on orders above ₹499; otherwise a small delivery fee applies. Minimum order ₹199.'
  ),
  array['dal', 'oil', 'milk', 'atta', 'sugar', 'agarbatti', 'ghee', 'rice']
);

insert into public.delivery_zones (name, pincodes, radius_km, fee_paise, min_order_paise, sort_order) values
  ('Pandharpur City', array['413304'], 5, null, null, 1),
  ('Outer Pandharpur (Gopalpur, Isbavi, Takali)', array['413305', '413306'], 8, 3000, 29900, 2);

insert into public.slot_templates (label, start_time, end_time, capacity, cutoff_minutes, sort_order) values
  ('9 – 11 AM', '09:00', '11:00', 15, 60, 1),
  ('11 AM – 1 PM', '11:00', '13:00', 15, 60, 2),
  ('4 – 6 PM', '16:00', '18:00', 15, 60, 3),
  ('6 – 8 PM', '18:00', '20:00', 15, 60, 4);

select public.generate_delivery_slots(3);
