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
    // Formats supported:
    // "Americano - 120"
    // "Cappuccino - 150 (Veg)"
    // "Cold Coffee - ₹180 | Description here"
    // "Chicken Burger - 220 (Non-Veg)"
    // "Egg Roll: 90 [Egg]"
    const itemRegex = /^([^:-]+?)\s*[-:]\s*(?:₹|Rs\.?)?\s*(\d+(?:\.\d{1,2})?)(?:\s*(?:\((.*?)\)|\[(.*?)\]|\|\s*(.*?)))?$/i;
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
    const price = parseFloat(match[2]);
    const extraTag = (match[3] || match[4] || match[5] || '').trim().toLowerCase();

    // Determine food type from tag or item name
    let foodType: FoodType = 'veg';
    if (extraTag.includes('non-veg') || extraTag.includes('nonveg') || extraTag.includes('chicken') || extraTag.includes('mutton') || extraTag.includes('fish')) {
      foodType = 'non-veg';
    } else if (extraTag.includes('egg')) {
      foodType = 'egg';
    } else if (extraTag.includes('vegan')) {
      foodType = 'vegan';
    } else if (extraTag.includes('veg')) {
      foodType = 'veg';
    } else {
      // Auto-detect from item name
      const lowerName = itemName.toLowerCase();
      if (lowerName.includes('chicken') || lowerName.includes('mutton') || lowerName.includes('fish') || lowerName.includes('prawn') || lowerName.includes('beef')) {
        foodType = 'non-veg';
      } else if (lowerName.includes('egg') || lowerName.includes('omelette')) {
        foodType = 'egg';
      } else if (lowerName.includes('vegan')) {
        foodType = 'vegan';
      }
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
      hasError: isNaN(price) || price < 0,
      errorMessage: isNaN(price) ? 'Invalid price' : undefined,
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
