-- Demo home screen content: banners, collections, home sections, coupons.

insert into public.banners (title, image_url, link_type, link_value, sort_order) values
  ('Fresh fruits & vegetables', 'seed/banners/fresh-daily.webp', 'category', 'fruits-vegetables', 1),
  ('Pooja & festive essentials', 'seed/banners/pooja-essentials.webp', 'category', 'pooja-festive', 2),
  ('₹50 off your first order', 'seed/banners/welcome50.webp', 'none', null, 3);

-- Collections
insert into public.collections (name, slug, description, sort_order) values
  ('Daily essentials', 'daily-essentials', 'Milk, bread, dal, oil and other everyday needs', 1),
  ('Pooja essentials', 'pooja-essentials', 'Everything for your daily pooja', 2),
  ('Festive specials', 'festive-specials', 'Sweets, faral and gift packs', 3);

insert into public.collection_products (collection_id, product_id, sort_order)
select c.id, p.id, x.ord
from public.collections c
join (values
  ('daily-essentials', 'toned-milk', 1), ('daily-essentials', 'sandwich-bread', 2),
  ('daily-essentials', 'tur-dal', 3), ('daily-essentials', 'sunflower-oil', 4),
  ('daily-essentials', 'whole-wheat-atta', 5), ('daily-essentials', 'sugar', 6),
  ('daily-essentials', 'farm-eggs', 7), ('daily-essentials', 'onion', 8),
  ('daily-essentials', 'potato', 9), ('daily-essentials', 'premium-tea-powder', 10),
  ('daily-essentials', 'fresh-curd', 11), ('daily-essentials', 'thick-poha', 12),
  ('pooja-essentials', 'agarbatti-sandal', 1), ('pooja-essentials', 'pure-camphor-kapur', 2),
  ('pooja-essentials', 'clay-diyas', 3), ('pooja-essentials', 'kumkum-and-haldi-set', 4),
  ('pooja-essentials', 'cotton-wicks-vati', 5), ('pooja-essentials', 'ashtagandha', 6),
  ('pooja-essentials', 'pure-cow-ghee', 7), ('pooja-essentials', 'pedha-kandi', 8),
  ('pooja-essentials', 'pandharpur-prasad-pack', 9), ('pooja-essentials', 'agarbatti-mogra', 10),
  ('festive-specials', 'kaju-katli', 1), ('festive-specials', 'faral-combo-chakli-chivda-ladoo', 2),
  ('festive-specials', 'dry-fruit-gift-box', 3), ('festive-specials', 'diwali-pooja-combo', 4),
  ('festive-specials', 'chocolate-gift-box', 5), ('festive-specials', 'sweets-and-namkeen-hamper', 6)
) as x(collection_slug, product_slug, ord) on x.collection_slug = c.slug
join public.products p on p.slug = x.product_slug;

-- Home layout (order = sort_order). Admin can reorder, toggle, schedule.
insert into public.home_sections (type, title, subtitle, config, platform, sort_order) values
  ('banner_carousel', '', '', '{"banner_ids": []}', 'both', 1),
  ('category_grid', 'Shop by category', '', '{"category_ids": [], "columns": 4}', 'both', 2),
  ('product_rail', 'Buy again', 'Your regular picks', '{"source": "buy_again", "limit": 12}', 'both', 3),
  ('product_rail', 'Daily essentials', 'Everything you need, every day',
     jsonb_build_object('source', 'collection', 'limit', 12,
       'collection_id', (select id from public.collections where slug = 'daily-essentials')), 'both', 4),
  ('offer_strip', '', '',
     '{"image_url": "seed/banners/mall10-strip.webp", "link_type": "none", "link_value": null}', 'both', 5),
  ('product_rail', 'On offer', 'Biggest savings today', '{"source": "on_offer", "limit": 12}', 'both', 6),
  ('product_rail', 'Pooja essentials', 'For your daily pooja',
     jsonb_build_object('source', 'collection', 'limit', 12,
       'collection_id', (select id from public.collections where slug = 'pooja-essentials')), 'both', 7),
  ('text_notice', '', '',
     '{"text": "🚚 Free delivery above ₹499 · Cash on delivery available", "bg_color": "#ECFDF3", "text_color": "#14532D"}', 'both', 8),
  ('product_rail', 'Festive specials', 'Sweets, faral and gift packs',
     jsonb_build_object('source', 'collection', 'limit', 12,
       'collection_id', (select id from public.collections where slug = 'festive-specials')), 'both', 9);

-- Coupons
insert into public.coupons (code, description, type, value, min_order_paise, max_discount_paise,
                            first_order_only, per_user_limit, is_visible) values
  ('WELCOME50', '₹50 off your first order above ₹299', 'flat', 5000, 29900, null, true, 1, true),
  ('MALL10', '10% off up to ₹100 on orders above ₹499', 'percent', 10, 49900, 10000, false, null, true);
