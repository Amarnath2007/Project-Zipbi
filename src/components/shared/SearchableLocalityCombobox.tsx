import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapPin, Search, Plus, Check, ChevronDown, X } from 'lucide-react';
import { zipbiApi } from '@/lib/supabase/client';

export const PREDEFINED_COIMBATORE_LOCALITIES = [
  'RS Puram',
  'Gandhipuram',
  'Peelamedu',
  'Saibaba Colony',
  'Race Course',
  'Town Hall',
  'Avinashi Road',
  'Singanallur',
  'Saravanampatti',
  'Vadavalli',
  'Ganapathy',
  'Ramanathapuram',
  'Ukkadam',
  'Kuniyamuthur',
  'Kalapatti',
  'Thudiyalur',
];

interface Props {
  value: string;
  onChange: (locality: string) => void;
  error?: string;
  label?: string;
  required?: boolean;
}

export const SearchableLocalityCombobox: React.FC<Props> = ({
  value,
  onChange,
  error,
  label = 'Locality',
  required = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [storedLocalities, setStoredLocalities] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Fetch unique localities already stored in businesses to enrich suggestions
  useEffect(() => {
    let isMounted = true;
    zipbiApi.getBusinesses()
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res) ? res : res?.data || [];
        const unique = Array.from(
          new Set(
            list
              .map((b: any) => b.locality?.trim())
              .filter((loc: any): loc is string => Boolean(loc && loc.length > 0))
          )
        );
        setStoredLocalities(unique as string[]);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  // Close on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Merge predefined + dynamically stored localities, deduplicating case-insensitively
  const allLocalities = useMemo(() => {
    const map = new Map<string, string>();
    // 1. Add predefined first
    PREDEFINED_COIMBATORE_LOCALITIES.forEach((loc) => {
      map.set(loc.toLowerCase(), loc);
    });
    // 2. Add previously stored
    storedLocalities.forEach((loc) => {
      if (!map.has(loc.toLowerCase())) {
        map.set(loc.toLowerCase(), loc);
      }
    });
    // 3. If current value exists, include it
    if (value && value.trim() && !map.has(value.trim().toLowerCase())) {
      map.set(value.trim().toLowerCase(), value.trim());
    }

    return Array.from(map.values());
  }, [storedLocalities, value]);

  // Filtered list based on search query
  const filteredLocalities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allLocalities;
    return allLocalities.filter((loc) => loc.toLowerCase().includes(q));
  }, [allLocalities, searchQuery]);

  // Check if current search query already exists exactly in options
  const hasExactMatch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return allLocalities.some((loc) => loc.toLowerCase() === q);
  }, [allLocalities, searchQuery]);

  const handleSelect = (locality: string) => {
    onChange(locality);
    setSearchQuery('');
    setIsOpen(false);
  };

  const handleAddCustom = () => {
    const custom = searchQuery.trim();
    if (!custom) return;
    handleSelect(custom);
  };

  return (
    <div className="relative" ref={containerRef}>
      <div className="flex items-center justify-between mb-1">
        <label className="block text-xs font-bold text-slate-700">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
        {value && !isOpen && (
          <span className="text-[11px] text-teal-600 font-semibold flex items-center gap-1">
            <Check className="w-3 h-3" /> Selected
          </span>
        )}
      </div>

      {/* Main trigger box */}
      <div
        onClick={() => {
          setIsOpen((prev) => !prev);
          setTimeout(() => inputRef.current?.focus(), 50);
        }}
        className={`w-full text-xs sm:text-sm bg-white border rounded-xl px-3.5 py-2.5 text-slate-800 cursor-pointer flex items-center justify-between transition-all shadow-2xs ${
          isOpen
            ? 'border-teal-500 ring-2 ring-teal-500/10'
            : error
            ? 'border-rose-300'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-center gap-2 truncate">
          <MapPin className={`w-4 h-4 shrink-0 ${value ? 'text-teal-600' : 'text-slate-400'}`} />
          {value ? (
            <span className="font-semibold text-slate-900 truncate">{value}</span>
          ) : (
            <span className="text-slate-400 font-normal">Search or select a Coimbatore locality...</span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-teal-600' : ''
          }`}
        />
      </div>

      {error && <p className="text-[11px] text-rose-500 mt-1">{error}</p>}

      {/* Dropdown panel */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden animate-in fade-in-50 zoom-in-95 duration-100">
          {/* Search Input Bar */}
          <div className="p-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (filteredLocalities.length === 1) {
                    handleSelect(filteredLocalities[0]);
                  } else if (!hasExactMatch && searchQuery.trim()) {
                    handleAddCustom();
                  }
                } else if (e.key === 'Escape') {
                  setIsOpen(false);
                }
              }}
              placeholder="Type to search or add custom..."
              className="w-full text-xs bg-transparent text-slate-800 placeholder-slate-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-50 p-1">
            {/* Custom Locality creation item when not matching existing exactly */}
            {!hasExactMatch && searchQuery.trim().length > 1 && (
              <button
                type="button"
                onClick={handleAddCustom}
                className="w-full text-left px-3 py-2.5 text-xs rounded-xl bg-teal-50/80 hover:bg-teal-100/80 text-teal-800 font-bold flex items-center justify-between transition-colors mb-1 border border-teal-200/60"
              >
                <div className="flex items-center gap-2 truncate">
                  <div className="w-5 h-5 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
                    <Plus className="w-3.5 h-3.5" />
                  </div>
                  <span>Add "{searchQuery.trim()}" as locality</span>
                </div>
                <span className="text-[10px] uppercase tracking-wider text-teal-600 font-black px-1.5 py-0.5 rounded-sm bg-teal-200/50">
                  Custom
                </span>
              </button>
            )}

            {filteredLocalities.length === 0 && hasExactMatch ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No matching localities found.
              </div>
            ) : (
              filteredLocalities.map((loc) => {
                const isSelected = value.toLowerCase() === loc.toLowerCase();
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => handleSelect(loc)}
                    className={`w-full text-left px-3 py-2 text-xs rounded-xl flex items-center justify-between transition-colors ${
                      isSelected
                        ? 'bg-teal-50 text-teal-900 font-bold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{loc}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0 ml-2" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
