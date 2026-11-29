import React, { useState } from 'react';
import { Plus, Trash2, Edit2, FileText, Check, AlertCircle } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';
import { MenuParserModal } from './MenuParserModal';
import { FoodType } from '@/types';

export interface LocalCategory {
  id: string;
  name: string;
  items: LocalMenuItem[];
}

export interface LocalMenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  food_type: FoodType;
  is_available: boolean;
}

interface Step5Props {
  categories: LocalCategory[];
  setCategories: React.Dispatch<React.SetStateAction<LocalCategory[]>>;
}

export const Step5Menu: React.FC<Step5Props> = ({
  categories,
  setCategories,
}) => {
  const [isParserOpen, setIsParserOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [activeCatId, setActiveCatId] = useState<string>(categories[0]?.id || '');

  // Add Item Modal/Form State
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [itemForm, setItemForm] = useState({
    name: '',
    description: '',
    price: 150,
    food_type: 'veg' as FoodType,
    is_available: true,
  });

  const handleAddCategory = () => {
    if (!newCatName.trim()) return;
    const newCat: LocalCategory = {
      id: `cat-${Date.now()}`,
      name: newCatName.trim(),
      items: [],
    };
    setCategories([...categories, newCat]);
    setNewCatName('');
    setActiveCatId(newCat.id);
  };

  const handleDeleteCategory = (catId: string) => {
    const updated = categories.filter(c => c.id !== catId);
    setCategories(updated);
    if (activeCatId === catId && updated.length > 0) {
      setActiveCatId(updated[0].id);
    }
  };

  const handleAddItem = () => {
    if (!itemForm.name.trim() || !activeCatId) return;
    const updated = categories.map(c => {
      if (c.id === activeCatId) {
        return {
          ...c,
          items: [
            ...c.items,
            {
              id: `item-${Date.now()}`,
              name: itemForm.name.trim(),
              description: itemForm.description.trim(),
              price: itemForm.price,
              food_type: itemForm.food_type,
              is_available: itemForm.is_available,
            },
          ],
        };
      }
      return c;
    });

    setCategories(updated);
    setItemForm({
      name: '',
      description: '',
      price: 150,
      food_type: 'veg',
      is_available: true,
    });
    setIsAddingItem(false);
  };

  const handleDeleteItem = (catId: string, itemId: string) => {
    const updated = categories.map(c => {
      if (c.id === catId) {
        return {
          ...c,
          items: c.items.filter(i => i.id !== itemId),
        };
      }
      return c;
    });
    setCategories(updated);
  };

  const handleImportParsed = (parsed: { name: string; items: any[] }[]) => {
    const imported: LocalCategory[] = parsed.map(p => ({
      id: `cat-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name: p.name,
      items: p.items.map(item => ({
        id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        name: item.name,
        description: item.description || '',
        price: item.price,
        food_type: item.food_type || 'veg',
        is_available: true,
      })),
    }));

    setCategories([...categories, ...imported]);
    if (imported.length > 0) {
      setActiveCatId(imported[0].id);
    }
  };

  const currentCategory = categories.find(c => c.id === activeCatId) || categories[0];

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">Step 5: Menu Catalog</h3>
          <p className="text-xs text-slate-500 mt-1">
            Build menu categories and items manually, or use the quick Paste Menu parser.
          </p>
        </div>

        {/* Option B Paste Menu Trigger */}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setIsParserOpen(true)}
          icon={<FileText className="w-4 h-4 text-teal-600" />}
          className="border-teal-200 text-teal-700 bg-teal-50/50 hover:bg-teal-50"
        >
          Paste Menu (Option B)
        </Button>
      </div>

      {/* Main 2-column manual builder layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left Column: Category Tabs (4 cols) */}
        <div className="md:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
              Categories ({categories.length})
            </span>
          </div>

          {/* Add Category input */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category..."
              className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-teal-500"
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddCategory())}
            />
            <Button
              type="button"
              size="sm"
              onClick={handleAddCategory}
              icon={<Plus className="w-3.5 h-3.5" />}
              className="shrink-0"
            >
              Add
            </Button>
          </div>

          {/* Category list buttons */}
          <div className="space-y-1.5 max-h-80 overflow-y-auto">
            {categories.map((cat) => {
              const isActive = cat.id === activeCatId;
              return (
                <div
                  key={cat.id}
                  onClick={() => setActiveCatId(cat.id)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                    isActive
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'bg-white hover:bg-slate-100/70 text-slate-700 border border-slate-200/80'
                  }`}
                >
                  <span className="truncate">{cat.name}</span>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}>
                      {cat.items.length}
                    </span>
                    {categories.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCategory(cat.id);
                        }}
                        className={`p-1 rounded-md transition-colors ${
                          isActive ? 'hover:bg-white/20 text-white' : 'text-slate-400 hover:text-rose-500'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Category's Items (8 cols) */}
        <div className="md:col-span-8 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          {currentCategory ? (
            <>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {currentCategory.name}
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {currentCategory.items.length} item{currentCategory.items.length === 1 ? '' : 's'} in this section
                  </p>
                </div>

                {!isAddingItem && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsAddingItem(true)}
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    Add Item
                  </Button>
                )}
              </div>

              {/* Add item form inline */}
              {isAddingItem && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 animate-fade-in">
                  <div className="font-semibold text-xs text-slate-800">
                    Add New Menu Item
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Item Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={itemForm.name}
                        onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                        placeholder="e.g. Hazelnut Cold Brew"
                        className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Price (₹) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        value={itemForm.price}
                        onChange={(e) => setItemForm({ ...itemForm, price: parseFloat(e.target.value) || 0 })}
                        className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-teal-500 font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Food Type
                      </label>
                      <select
                        value={itemForm.food_type}
                        onChange={(e) => setItemForm({ ...itemForm, food_type: e.target.value as FoodType })}
                        className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-teal-500 font-medium"
                      >
                        <option value="veg">Veg</option>
                        <option value="non-veg">Non-Veg</option>
                        <option value="egg">Egg</option>
                        <option value="vegan">Vegan</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Description
                      </label>
                      <input
                        type="text"
                        value={itemForm.description}
                        onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                        placeholder="Short item description"
                        className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsAddingItem(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleAddItem}
                      disabled={!itemForm.name.trim()}
                    >
                      Save Item
                    </Button>
                  </div>
                </div>
              )}

              {/* Items List */}
              {currentCategory.items.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No items in this category yet. Click "+ Add Item" above or use "Paste Menu".
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {currentCategory.items.map((item) => (
                    <div key={item.id} className="py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/50 px-2 rounded-lg transition-colors">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-800">{item.name}</span>
                          <Badge variant={item.food_type} size="sm" />
                        </div>
                        {item.description && (
                          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                            {item.description}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <span className="font-bold text-slate-900 text-xs">₹{item.price}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(currentCategory.id, item.id)}
                          className="text-slate-400 hover:text-rose-500 transition-colors p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              Please create a category on the left to begin adding menu items.
            </div>
          )}
        </div>
      </div>

      {/* Paste Menu Modal (Option B) */}
      <MenuParserModal
        isOpen={isParserOpen}
        onClose={() => setIsParserOpen(false)}
        onImport={handleImportParsed}
      />
    </div>
  );
};
