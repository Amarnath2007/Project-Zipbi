-- ============================================================================
-- Migration 020: Safe Menu Items Price & Name Repair Migration
-- Automatically identifies any menu items where price = 0 and the item name
-- contains an embedded price at the end (e.g. "Creamy White Sauce Pasta (Non-Veg) - 169")
-- and safely extracts the numeric price and updates the item name.
-- Idempotent, safe, and does not touch valid menu items.
-- ============================================================================

DO $$
DECLARE
  item_rec RECORD;
  extracted_price NUMERIC;
  cleaned_name TEXT;
  repaired_count INT := 0;
BEGIN
  FOR item_rec IN
    SELECT id, name, price
    FROM public.menu_items
    WHERE (price = 0 OR price IS NULL)
      AND name ~ '[-:]\s*(?:₹|Rs\.?|INR\s*)?\s*([0-9]+(?:\.[0-9]{1,2})?)\s*(?:\/-\s*)?$'
  LOOP
    -- Extract numeric price from the trailing price separator
    extracted_price := (regexp_match(item_rec.name, '[-:]\s*(?:₹|Rs\.?|INR\s*)?\s*([0-9]+(?:\.[0-9]{1,2})?)\s*(?:\/-\s*)?$'))[1]::NUMERIC;
    
    -- Extract clean item name without the price suffix
    cleaned_name := trim(regexp_replace(item_rec.name, '\s*[-:]\s*(?:₹|Rs\.?|INR\s*)?\s*[0-9]+(?:\.[0-9]{1,2})?\s*(?:\/-\s*)?$', ''));

    IF extracted_price IS NOT NULL AND extracted_price > 0 AND length(cleaned_name) > 0 THEN
      UPDATE public.menu_items
      SET name = cleaned_name,
          price = extracted_price
      WHERE id = item_rec.id;

      repaired_count := repaired_count + 1;
      RAISE NOTICE 'Repaired menu item %: "%" -> "%" with price ₹%', item_rec.id, item_rec.name, cleaned_name, extracted_price;
    END IF;
  END LOOP;

  RAISE NOTICE 'Menu items price repair completed. Total repaired: %', repaired_count;
END $$;
