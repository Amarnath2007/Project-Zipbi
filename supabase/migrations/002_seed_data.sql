-- ==============================================================================
-- ZIPBI DATABASE SEED DATA (COIMBATORE, TAMIL NADU)
-- Run this in Supabase SQL Editor if you want to populate realistic data:
-- 48 Listings | 36 Published | 5 Pending Reviews | 4 Drafts | 3 Archived
-- ==============================================================================

-- 1. Create a Super Admin profile in public.admins
-- Note: Replace with your actual auth.users ID if you have already signed up in Supabase Auth,
-- or use this placeholder to test public directory & queries.
DO $$ 
DECLARE
  super_admin_id UUID := gen_random_uuid();
  admin_a_id UUID := gen_random_uuid();
  admin_b_id UUID := gen_random_uuid();
  admin_c_id UUID := gen_random_uuid();
  cafe_aroma_id UUID := gen_random_uuid();
  brew_house_id UUID := gen_random_uuid();
  coffee_spot_id UUID := gen_random_uuid();
  rolling_dough_id UUID := gen_random_uuid();
  chai_point_id UUID := gen_random_uuid();
  cat_id UUID;
BEGIN
  -- Insert Admins if not already present
  INSERT INTO public.admins (id, email, full_name, role, status)
  VALUES 
    (super_admin_id, 'amarnath@zipbi.in', 'Amarnath', 'SUPER_ADMIN', 'active'),
    (admin_a_id, 'admin.a@zipbi.in', 'Admin A', 'ADMIN', 'active'),
    (admin_b_id, 'admin.b@zipbi.in', 'Admin B', 'ADMIN', 'active'),
    (admin_c_id, 'admin.c@zipbi.in', 'Admin C', 'ADMIN', 'active')
  ON CONFLICT (email) DO NOTHING;

  -- Get actual admin IDs if they already existed
  SELECT id INTO super_admin_id FROM public.admins WHERE email = 'amarnath@zipbi.in' LIMIT 1;
  SELECT id INTO admin_a_id FROM public.admins WHERE email = 'admin.a@zipbi.in' LIMIT 1;
  SELECT id INTO admin_b_id FROM public.admins WHERE email = 'admin.b@zipbi.in' LIMIT 1;
  SELECT id INTO admin_c_id FROM public.admins WHERE email = 'admin.c@zipbi.in' LIMIT 1;

  -- 2. Pending Submissions (Matching UI Mockup)
  -- Submission 1: Cafe Aroma
  INSERT INTO public.businesses (
    id, name, category, description, phone, price_level, address, locality, 
    latitude, longitude, status, created_by, submitted_at, cover_photo_url, is_archived
  ) VALUES (
    cafe_aroma_id, 'Cafe Aroma', 'Cafe', 
    'Specialty artisanal coffee brews, freshly baked croissants, and peaceful outdoor seating in the heart of RS Puram.',
    '+91 98421 23456', '₹₹', '42, East Sambandam Road, RS Puram, Coimbatore - 641002', 'RS Puram',
    11.0094, 76.9485, 'submitted', admin_a_id, now() - interval '2 hours',
    'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800', false
  ) ON CONFLICT DO NOTHING;

  -- Categories & Items for Cafe Aroma
  INSERT INTO public.menu_categories (id, business_id, name, display_order)
  VALUES (gen_random_uuid(), cafe_aroma_id, 'Artisanal Coffee', 1)
  RETURNING id INTO cat_id;

  INSERT INTO public.menu_items (business_id, category_id, name, description, price, food_type, is_available)
  VALUES 
    (cafe_aroma_id, cat_id, 'Americano', 'Rich double shot espresso topped with hot mineral water', 120, 'veg', true),
    (cafe_aroma_id, cat_id, 'Cappuccino', 'Velvety microfoam over Arabica espresso', 150, 'veg', true),
    (cafe_aroma_id, cat_id, 'Cold Coffee', 'Classic blended iced coffee with creamy milk', 180, 'veg', true);

  -- Submission 2: Brew House
  INSERT INTO public.businesses (
    id, name, category, description, phone, price_level, address, locality, 
    latitude, longitude, status, created_by, submitted_at, cover_photo_url, is_archived
  ) VALUES (
    brew_house_id, 'Brew House', 'Cafe', 
    'Modern rustic coffee roastery and bistro offering single origin pour-overs and hand-stretched pizzas.',
    '+91 97890 34567', '₹₹₹', '15, Cross Cut Road, Gandhipuram, Coimbatore - 641012', 'Gandhipuram',
    11.0183, 76.9688, 'submitted', admin_b_id, now() - interval '3 hours',
    'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=800', false
  ) ON CONFLICT DO NOTHING;

  -- Submission 3: The Coffee Spot
  INSERT INTO public.businesses (
    id, name, category, description, phone, price_level, address, locality, 
    latitude, longitude, status, created_by, submitted_at, cover_photo_url, is_archived
  ) VALUES (
    coffee_spot_id, 'The Coffee Spot', 'Cafe', 
    'Youth-favourite hangout spot serving signature cold coffees and burgers next to colleges.',
    '+91 99432 89012', '₹₹', '88, Avinashi Road, Peelamedu, Coimbatore - 641004', 'Peelamedu',
    11.0289, 77.0028, 'submitted', admin_c_id, now() - interval '1 day',
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800', false
  ) ON CONFLICT DO NOTHING;

  -- Submission 4: Rolling Dough
  INSERT INTO public.businesses (
    id, name, category, description, phone, price_level, address, locality, 
    latitude, longitude, status, created_by, submitted_at, cover_photo_url, is_archived
  ) VALUES (
    rolling_dough_id, 'Rolling Dough Artisanal Bakes', 'Bakery', 
    'French viennoiserie, sourdough baguettes, rich hot chocolates, and light savoury brunch options.',
    '+91 94431 45678', '₹₹₹', '22, Race Course Road, Coimbatore - 641018', 'Race Course',
    11.0025, 76.9740, 'submitted', admin_a_id, now() - interval '2 days',
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800', false
  ) ON CONFLICT DO NOTHING;

  -- Submission 5: Chai Talkies
  INSERT INTO public.businesses (
    id, name, category, description, phone, price_level, address, locality, 
    latitude, longitude, status, created_by, submitted_at, cover_photo_url, is_archived
  ) VALUES (
    chai_point_id, 'Chai Talkies & Bites', 'Cafe', 
    'Authentic kulhad masala chai, bun butter jam, and crispy samosas with a retro cinema theme.',
    '+91 96555 12345', '₹', '104, NSR Road, Saibaba Colony, Coimbatore - 641011', 'Saibaba Colony',
    11.0315, 76.9490, 'submitted', admin_b_id, now() - interval '3 days',
    'https://images.unsplash.com/photo-1571934811356-5cc506b3a323?w=800', false
  ) ON CONFLICT DO NOTHING;

  -- 3. Draft Listings (4 Drafts)
  INSERT INTO public.businesses (name, category, description, phone, price_level, address, locality, status, created_by, cover_photo_url, is_archived)
  VALUES 
    ('Food Street Bistro', 'Bistro', 'Asian fusion bowls and dimsums.', '+91 98940 11223', '₹₹', '12, DB Road, RS Puram, Coimbatore', 'RS Puram', 'draft', admin_b_id, 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800', false),
    ('The Daily Grind', 'Coffee Roastery', 'Artisanal espresso bar.', '+91 94422 33445', '₹₹', '67, Bharathi Colony, Peelamedu, Coimbatore', 'Peelamedu', 'draft', admin_a_id, 'https://images.unsplash.com/photo-1442512595331-e89e73853f31?w=800', false),
    ('Bean & Palette', 'Cafe', 'Board games, books, cold brews.', '+91 97888 66778', '₹₹', '34, Alagesan Road, Saibaba Colony', 'Saibaba Colony', 'draft', admin_c_id, 'https://images.unsplash.com/photo-1497636577773-f1231844b336?w=800', false),
    ('Oven Fresh Patisserie', 'Bakery', 'Custom cakes and savouries.', '+91 96290 88990', '₹₹', '5, Red Fields, Puliakulam, Coimbatore', 'Race Course', 'draft', admin_a_id, 'https://images.unsplash.com/photo-1517433670267-08bbd4be890f?w=800', false);

  -- 4. Archived Listings (3 Archived)
  INSERT INTO public.businesses (name, category, description, phone, price_level, address, locality, status, created_by, is_archived, cover_photo_url)
  VALUES 
    ('Old Street Cafe', 'Cafe', 'Permanently closed.', '+91 98420 00111', '₹', '10, Town Hall, Coimbatore', 'Town Hall', 'archived', admin_a_id, true, 'https://images.unsplash.com/photo-1481833761820-0509d3217039?w=800'),
    ('Retro Tea House', 'Cafe', 'Archived for renovation.', '+91 98420 00222', '₹', '4, Big Bazaar Street, Coimbatore', 'Town Hall', 'archived', admin_b_id, true, 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=800'),
    ('Pastry Corner Kiosk', 'Bakery', 'Kiosk shut down.', '+91 98420 00333', '₹', 'Brookefields Mall, Coimbatore', 'RS Puram', 'archived', admin_c_id, true, 'https://images.unsplash.com/photo-1535141192574-5d4897c13136?w=800');

  -- 5. Published Listings (36 Published Listings)
  INSERT INTO public.businesses (name, category, description, phone, price_level, address, locality, status, created_by, approved_by, approved_at, is_archived, cover_photo_url)
  SELECT 
    'Coimbatore Cafe ' || i,
    (ARRAY['Cafe', 'Bakery', 'Coffee Roastery', 'Bistro', 'Dessert Parlour'])[(i % 5) + 1],
    'Popular food and beverage destination in Coimbatore featuring specialty drinks, fresh bakes, and dine-in seating.',
    '+91 98421 ' || lpad(i::text, 5, '0'),
    (ARRAY['₹', '₹₹', '₹₹₹'])[(i % 3) + 1],
    i || ', Main Road, ' || (ARRAY['RS Puram', 'Gandhipuram', 'Peelamedu', 'Race Course', 'Saibaba Colony', 'Ramanathapuram', 'Saravanampatti'])[(i % 7) + 1] || ', Coimbatore',
    (ARRAY['RS Puram', 'Gandhipuram', 'Peelamedu', 'Race Course', 'Saibaba Colony', 'Ramanathapuram', 'Saravanampatti'])[(i % 7) + 1],
    'published',
    admin_a_id,
    super_admin_id,
    now() - (i || ' days')::interval,
    false,
    'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800'
  FROM generate_series(1, 36) AS i;

END $$;
