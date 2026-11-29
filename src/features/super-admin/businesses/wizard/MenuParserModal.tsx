import React, { useState } from 'react';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/shared/Button';
import { parseMenuText, ParseResult } from '@/lib/utils/menuParser';
import { AlertCircle, Trash2 } from 'lucide-react';
import { FoodType } from '@/types';

interface MenuParserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (categories: { name: string; items: any[] }[]) => void;
}

const DEFAULT_SAMPLE_TEXT = `CATEGORY: Coffee
Americano - 120
Cappuccino - 150
Cold Coffee - 180 (veg)
Spanish Latte - 190

CATEGORY: Snacks & Bites
Veg Sandwich - 100
French Fries - 120
Chicken Wings - 220 (non-veg)
Peri Peri Wedges - 140`;

export const MenuParserModal: React.FC<MenuParserModalProps> = ({
  isOpen,
  onClose,
  onImport,
}) => {
  const [rawText, setRawText] = useState(DEFAULT_SAMPLE_TEXT);
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [isParsed, setIsParsed] = useState(false);

  const handleParse = () => {
    const res = parseMenuText(rawText);
    setParseResult(res);
    setIsParsed(true);
  };

  const errorItemsCount = parseResult?.categories.reduce(
    (acc, c) => acc + c.items.filter(i => i.hasError || i.price <= 0 || !i.name.trim()).length,
    0
  ) || 0;

  const handleApplyImport = () => {
    if (!parseResult || errorItemsCount > 0) return;
    const finalCats = parseResult.categories.map(c => ({
      name: c.name,
      items: c.items.map(i => ({
        name: i.name,
        price: i.price,
        food_type: i.food_type,
        description: i.description || '',
        is_available: true,
      })),
    }));
    onImport(finalCats);
    onClose();
  };

  const updateParsedItemPrice = (catIndex: number, itemIndex: number, newPrice: number) => {
    if (!parseResult) return;
    const updated = { ...parseResult };
    const item = updated.categories[catIndex].items[itemIndex];
    item.price = newPrice;
    if (newPrice > 0 && item.name.trim().length > 0) {
      item.hasError = false;
      item.errorMessage = undefined;
    } else if (newPrice <= 0) {
      item.hasError = true;
      item.errorMessage = 'Price must be greater than ₹0.';
    }
    setParseResult(updated);
  };

  const updateParsedItemName = (catIndex: number, itemIndex: number, newName: string) => {
    if (!parseResult) return;
    const updated = { ...parseResult };
    const item = updated.categories[catIndex].items[itemIndex];
    item.name = newName;
    if (newName.trim().length > 0 && item.price > 0) {
      item.hasError = false;
      item.errorMessage = undefined;
    } else if (!newName.trim()) {
      item.hasError = true;
      item.errorMessage = 'Item name cannot be empty.';
    }
    setParseResult(updated);
  };

  const updateParsedItemType = (catIndex: number, itemIndex: number, newType: FoodType) => {
    if (!parseResult) return;
    const updated = { ...parseResult };
    updated.categories[catIndex].items[itemIndex].food_type = newType;
    setParseResult(updated);
  };

  const removeParsedItem = (catIndex: number, itemIndex: number) => {
    if (!parseResult) return;
    const updated = { ...parseResult };
    updated.categories[catIndex].items.splice(itemIndex, 1);
    setParseResult(updated);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Paste Menu Parser"
      subtitle="Paste formatted menu text to automatically detect categories, items, and pricing."
      maxWidth="2xl"
      footer={
        <div className="flex items-center justify-between w-full">
          {isParsed ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsParsed(false)}
            >
              Back to Text
            </Button>
          ) : <div />}

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
            >
              Cancel
            </Button>
            {isParsed ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleApplyImport}
                disabled={!parseResult || parseResult.totalItems === 0 || errorItemsCount > 0}
              >
                {errorItemsCount > 0 ? `Fix ${errorItemsCount} Issue(s) to Import` : `Import ${parseResult?.totalItems || 0} Items`}
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleParse}
                disabled={!rawText.trim()}
              >
                Parse Menu
              </Button>
            )}
          </div>
        </div>
      }
    >
      {!isParsed ? (
        <div className="space-y-4">
          <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <strong>Expected format:</strong>
            <pre className="mt-1 font-mono text-[11px] text-slate-700 bg-white p-2 rounded border border-slate-200">
              {`CATEGORY: Hot Beverages\nAmericano - 120\nCappuccino - 150 (Veg)\n\nCATEGORY: Quick Bites\nCrispy Fries - 100\nChicken Burger - 190 (Non-Veg)`}
            </pre>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Paste Menu Text
            </label>
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={12}
              className="w-full font-mono text-xs bg-white border border-slate-200 rounded-xl p-3 text-slate-800 focus:outline-none focus:border-teal-500"
              placeholder="CATEGORY: Beverages&#10;Americano - 120..."
            />
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Warnings / Errors banner */}
          {errorItemsCount > 0 && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>
                <strong>{errorItemsCount} item(s) have invalid formatting or ₹0 prices.</strong> Please enter a valid price or delete them before importing.
              </span>
            </div>
          )}

          {parseResult?.errors && parseResult.errors.length > 0 && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                <span>Found {parseResult.errors.length} formatting issue(s):</span>
              </div>
              <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                {parseResult.errors.map((e, idx) => (
                  <li key={idx}>{e}</li>
                ))}
              </ul>
            </div>
          )}

          {parseResult?.duplicates && parseResult.duplicates.length > 0 && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
              ⚠️ Duplicate items detected: {parseResult.duplicates.join(', ')}
            </div>
          )}

          {/* Editable Preview of parsed categories and items */}
          <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
            {parseResult?.categories.map((cat, catIdx) => (
              <div key={cat.id} className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-xs">
                <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                    {cat.name} ({cat.items.length} items)
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {cat.items.map((item, itemIdx) => {
                    const hasItemError = item.hasError || item.price <= 0 || !item.name.trim();
                    return (
                      <div
                        key={item.id}
                        className={`p-2.5 px-4 flex items-center justify-between gap-3 text-xs transition-colors ${
                          hasItemError ? 'bg-rose-50/50 border-l-4 border-l-rose-500' : ''
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => updateParsedItemName(catIdx, itemIdx, e.target.value)}
                            className="w-full text-xs font-medium text-slate-800 bg-transparent border-0 border-b border-transparent hover:border-slate-300 focus:border-teal-500 focus:outline-none py-0.5 px-1 rounded"
                            placeholder="Item Name"
                          />
                          {hasItemError && (
                            <p className="text-[10px] text-rose-600 font-medium pl-1 mt-0.5">
                              ⚠️ {item.errorMessage || (item.price <= 0 ? 'Price must be greater than ₹0.' : 'Invalid item.')}
                            </p>
                          )}
                        </div>

                        {/* Food Type Selector */}
                        <select
                          value={item.food_type}
                          onChange={(e) => updateParsedItemType(catIdx, itemIdx, e.target.value as FoodType)}
                          className="text-[11px] border border-slate-200 rounded-lg px-2 py-1 bg-white font-medium"
                        >
                          <option value="veg">Veg</option>
                          <option value="non-veg">Non-Veg</option>
                          <option value="egg">Egg</option>
                          <option value="vegan">Vegan</option>
                        </select>

                        {/* Price editor */}
                        <div className="flex items-center gap-1 w-24">
                          <span className="text-slate-400">₹</span>
                          <input
                            type="number"
                            value={item.price}
                            onChange={(e) => updateParsedItemPrice(catIdx, itemIdx, parseFloat(e.target.value) || 0)}
                            className={`w-full border rounded-lg px-2 py-1 font-bold text-xs text-right ${
                              item.price <= 0
                                ? 'border-rose-400 bg-rose-50 text-rose-700 focus:border-rose-500'
                                : 'border-slate-200 text-slate-800 focus:border-teal-500'
                            }`}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => removeParsedItem(catIdx, itemIdx)}
                          className="text-slate-400 hover:text-rose-500 p-1 transition-colors"
                          title="Delete Item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
};
