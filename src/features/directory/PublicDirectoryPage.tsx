import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Store, MapPin, Search, ArrowLeft, ShieldCheck, ExternalLink, FileText, Clock } from 'lucide-react';
import { zipbiApi } from '@/lib/supabase/client';
import { Business } from '@/types';
import { Card } from '@/components/shared/Card';
import { Badge } from '@/components/shared/Badge';
import { formatPriceLevel, getDisplayTimings } from '@/lib/utils/formatters';
import { getBusinessCoverUrl, getBusinessCoverSrcSet, getBusinessMenuPdfUrl } from '@/lib/utils/mediaUrl';

export const PublicDirectoryPage: React.FC = () => {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedLocality, setSelectedLocality] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadPublic() {
      setIsLoading(true);
      try {
        const list = await zipbiApi.getPublicDirectory(selectedLocality || undefined);
        setBusinesses(list);
      } catch (e) {
        console.error(e);
      } finally {
        setIsLoading(false);
      }
    }
    loadPublic();
  }, [selectedLocality]);

  const filtered = businesses.filter(b => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return b.name.toLowerCase().includes(q) || b.locality.toLowerCase().includes(q) || b.category.toLowerCase().includes(q);
  });

  const baseLocalities = [
    'All Localities',
    'RS Puram',
    'Gandhipuram',
    'Peelamedu',
    'Race Course',
    'Saibaba Colony',
    'Ramanathapuram',
    'Saravanampatti',
  ];

  const localities = useMemo(() => {
    const customLocalities = Array.from(new Set(businesses.map(b => b.locality).filter(Boolean)));
    const all = new Set([...baseLocalities, ...customLocalities]);
    return Array.from(all);
  }, [businesses]);

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Header Bar */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center">
              <div className="w-4 h-4 rounded-full bg-teal-600 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-white" />
              </div>
            </div>
            <div>
              <span className="text-lg font-bold text-slate-900 tracking-tight">ZipBi</span>
              <span className="text-[11px] text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full font-semibold ml-2 border border-teal-200">
                Coimbatore Directory
              </span>
            </div>
          </div>

          <Link
            to="/super-admin/overview"
            className="text-xs font-semibold text-slate-600 hover:text-teal-700 flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200/80 px-3 py-1.5 rounded-xl transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Admin Console</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        {/* RLS Policy Notice Banner */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-xs text-emerald-900">
            <strong>Row Level Security (RLS) Verification View:</strong> This directory only displays listings where <code>status = 'published'</code> and <code>is_archived = false</code>. Drafts and unapproved submissions from the admin team are strictly isolated and never rendered here.
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search published cafes, roasteries, bakeries..."
              className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-9 pr-3.5 py-2.5 text-slate-800 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="w-full sm:w-56 shrink-0">
            <select
              value={selectedLocality}
              onChange={(e) => setSelectedLocality(e.target.value === 'All Localities' ? '' : e.target.value)}
              className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:outline-none focus:border-teal-500 font-medium"
            >
              {localities.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Directory Grid */}
        <div>
          <div className="text-xs font-bold text-slate-500 mb-4 uppercase tracking-wider">
            Live Coimbatore Directory ({filtered.length} listings)
          </div>

          {isLoading ? (
            <div className="p-12 text-center text-xs text-slate-400">Loading directory...</div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
              No published businesses found matching your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filtered.map((biz) => (
                <Card key={biz.id} hoverable className="p-0 overflow-hidden flex flex-col justify-between">
                  <div>
                    <img
                      src={getBusinessCoverUrl(biz, 'card')}
                      srcSet={getBusinessCoverSrcSet(biz)}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      alt={biz.name}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-44 object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=500';
                      }}
                    />
                    <div className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-bold text-sm text-slate-900">{biz.name}</h4>
                        {biz.price_level && (
                          <span className="text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200/80 px-2 py-0.5 rounded-md shrink-0">
                            {formatPriceLevel(biz.price_level)}
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-500 flex items-center justify-between">
                        <div className="flex items-center gap-1.5 truncate">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{biz.locality}, Coimbatore</span>
                        </div>
                        {biz.google_maps_url && (
                          <a
                            href={biz.google_maps_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-teal-600 hover:text-teal-700 text-[11px] font-semibold flex items-center gap-1 shrink-0 ml-2"
                            title="Directions on Google Maps"
                          >
                            <span>Map</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-slate-600 pt-0.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{getDisplayTimings(biz)}</span>
                      </div>

                      {biz.description && (
                        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                          {biz.description}
                        </p>
                      )}

                      {getBusinessMenuPdfUrl(biz) && (
                        <div className="pt-2">
                          <a
                            href={getBusinessMenuPdfUrl(biz)!}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 bg-teal-50 hover:bg-teal-100/70 border border-teal-200 px-2.5 py-1.5 rounded-lg transition-colors w-full justify-center"
                          >
                            <FileText className="w-3.5 h-3.5 text-teal-600" />
                            <span>View Menu Card (PDF)</span>
                            <ExternalLink className="w-3 h-3 text-teal-500 ml-auto" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-4 pt-0 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 mt-2">
                    <span className="font-medium text-slate-600">{biz.category}</span>
                    <span className="text-emerald-600 font-semibold flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Verified Live</span>
                    </span>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
