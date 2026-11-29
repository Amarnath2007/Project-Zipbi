import { FoodType } from '@/types';

export interface ParsedMenuItem {
  id: string;
  name: string;
  price: number;
  food_type: FoodType;
  description?: string;
  is_available: boolean;
  hasError?: boolean;
  errorMessage?: string;
}

export interface ParsedCategory {
  id: string;
  name: string;
  items: ParsedMenuItem[];
  hasError?: boolean;
}

export interface ParseResult {
  categories: ParsedCategory[];
  totalItems: number;
  errors: string[];
  warnings: string[];
  duplicates: string[];
}

export function parseMenuText(rawText: string): ParseResult {
  const lines = rawText.split('\n');
  const categories: ParsedCategory[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const itemNamesSeen = new Map<string, number>();
  const duplicates: string[] = [];

  let currentCategory: ParsedCategory | null = null;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const rawLine = lines[lineIndex].trim();
    if (!rawLine) continue;

    // Check for CATEGORY: Header
    const categoryMatch = rawLine.match(/^CATEGORY\s*:\s*(.+)$/i);
    if (categoryMatch) {
      const categoryName = categoryMatch[1].trim();
      if (!categoryName) {
        errors.push(`Line ${lineIndex + 1}: Category name cannot be empty.`);
        continue;
      }

      currentCategory = {
        id: `cat-${Date.now()}-${categories.length}`,
        name: categoryName,
        items: [],
      };
      categories.push(currentCategory);
      continue;
    }

    // If no category has been started yet, create default category
    if (!currentCategory) {
      currentCategory = {
        id: `cat-${Date.now()}-default`,
        name: 'General',
        items: [],
      };
      categories.push(currentCategory);
      warnings.push(`Line ${lineIndex + 1}: Item found before any category header. Grouped under "General".`);
    }

    // Try to parse item line:
    // Regex extracts price from the LAST valid " - PRICE" or " : PRICE" separator.
    // Preserves hyphens inside item names (e.g. Non-Veg, Peri-Peri, 7-Up) and supports brackets/special chars.
    // Formats supported:
    // "Creamy White Sauce Pasta (Non-Veg) - 169"
    // "Peri-Peri Chicken - 159"
    // "Chicken Schezwan Momos - 129"
    // "Americano - 120"
    // "Cappuccino - 150 (Veg)"
    // "Cold Coffee - ₹180 | Description here"
    // "Egg Roll: 90 [Egg]"
    // "Espresso - 100/-"
    const itemRegex = /^(.*)\s*[-:]\s*(?:₹|Rs\.?|INR\s*)?\s*(\d+(?:\.\d{1,2})?)\s*(?:\/-\s*)?(?:\s*(?:\((.*?)\)|\[(.*?)\]|\|\s*(.*?)))?\s*$/i;
    const match = rawLine.match(itemRegex);

    if (!match) {
      // Line doesn't match standard item format
      errors.push(`Line ${lineIndex + 1}: Could not parse "${rawLine}". Format should be "Item Name - Price" (e.g. Americano - 120).`);
      currentCategory.items.push({
        id: `item-${Date.now()}-${lineIndex}`,
        name: rawLine,
        price: 0,
        food_type: 'veg',
        is_available: true,
        hasError: true,
        errorMessage: 'Invalid format. Missing price separator.',
      });
      continue;
    }

    const itemName = match[1].trim();
    const rawPrice = match[2];
    const price = parseFloat(rawPrice);
    const extraTag = (match[3] || match[4] || match[5] || '').trim();

    if (!itemName) {
      errors.push(`Line ${lineIndex + 1}: Item name cannot be empty.`);
      currentCategory.items.push({
        id: `item-${Date.now()}-${lineIndex}`,
        name: rawLine,
        price: 0,
        food_type: 'veg',
        is_available: true,
        hasError: true,
        errorMessage: 'Item name cannot be empty.',
      });
      continue;
    }

    if (isNaN(price) || price <= 0) {
      errors.push(`Line ${lineIndex + 1}: Invalid price for "${itemName}". Price must be greater than ₹0.`);
      currentCategory.items.push({
        id: `item-${Date.now()}-${lineIndex}`,
        name: itemName,
        price: isNaN(price) ? 0 : price,
        food_type: 'veg',
        is_available: true,
        hasError: true,
        errorMessage: 'Price must be greater than ₹0.',
      });
      continue;
    }

    // Determine food type from tag or item name
    let foodType: FoodType = 'veg';
    const combinedText = `${itemName} ${extraTag}`.toLowerCase();
    if (
      combinedText.includes('non-veg') ||
      combinedText.includes('nonveg') ||
      combinedText.includes('chicken') ||
      combinedText.includes('mutton') ||
      combinedText.includes('fish') ||
      combinedText.includes('prawn') ||
      combinedText.includes('beef') ||
      combinedText.includes('pork') ||
      combinedText.includes('lamb') ||
      combinedText.includes('meat')
    ) {
      foodType = 'non-veg';
    } else if ((combinedText.includes('egg') && !combinedText.includes('eggless')) || combinedText.includes('omelette')) {
      foodType = 'egg';
    } else if (combinedText.includes('vegan')) {
      foodType = 'vegan';
    } else {
      foodType = 'veg';
    }

    // Track duplicates
    const normalizedName = itemName.toLowerCase();
    const seenCount = itemNamesSeen.get(normalizedName) || 0;
    if (seenCount > 0) {
      duplicates.push(itemName);
      warnings.push(`Line ${lineIndex + 1}: Duplicate item name "${itemName}" detected.`);
    }
    itemNamesSeen.set(normalizedName, seenCount + 1);

    currentCategory.items.push({
      id: `item-${Date.now()}-${lineIndex}`,
      name: itemName,
      price,
      food_type: foodType,
      description: match[5] ? match[5].trim() : undefined,
      is_available: true,
      hasError: false,
    });
  }

  const totalItems = categories.reduce((sum, c) => sum + c.items.length, 0);

  return {
    categories,
    totalItems,
    errors,
    warnings,
    duplicates,
  };
}
