import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Eye,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrency } from '../../lib/formatters';
import { validateListingDeletion } from '../../lib/ownerLogic';
import type {
  ListingOperationalStatus,
  OwnerBookingRecord,
  OwnerParkingListing,
} from '../../types/owner';

interface OwnerSpacesViewProps {
  listings: OwnerParkingListing[];
  bookings: OwnerBookingRecord[];
  currency: string;
  onAddSpace: () => void;
  onEditSpace: (listing: OwnerParkingListing) => void;
  onManageAvailability: (listingId: string) => void;
  onViewSpaceBookings: (listingId: string) => void;
  onTogglePause: (listing: OwnerParkingListing) => Promise<void>;
  onDeleteSpace: (listingId: string) => Promise<void>;
  onContactSupport: (listingId: string) => void;
}

export const OwnerSpacesView: React.FC<OwnerSpacesViewProps> = ({
  listings,
  bookings,
  currency,
  onAddSpace,
  onEditSpace,
  onManageAvailability,
  onViewSpaceBookings,
  onTogglePause,
  onDeleteSpace,
  onContactSupport,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ListingOperationalStatus>('all');
  const [verificationFilter, setVerificationFilter] = useState<'all' | 'verified' | 'pending_review'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'highest_rate' | 'most_booked' | 'highest_rating'>('newest');

  const [detailListing, setDetailListing] = useState<OwnerParkingListing | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OwnerParkingListing | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const bookingCountByListing = useMemo(() => {
    const map: Record<string, number> = {};
    for (const b of bookings) {
      if (b.bookingStatus === 'cancelled') continue;
      map[b.listingId] = (map[b.listingId] || 0) + 1;
    }
    return map;
  }, [bookings]);

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = listings.filter((l) => {
      if (statusFilter !== 'all' && l.operationalStatus !== statusFilter) return false;
      if (verificationFilter !== 'all' && l.verificationStatus !== verificationFilter) return false;
      if (q) {
        const hay = `${l.title} ${l.address} ${l.city} ${l.locality} ${l.parkingType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'highest_rate') return b.hourlyRate - a.hourlyRate;
      if (sortBy === 'most_booked') return (bookingCountByListing[b.id] || 0) - (bookingCountByListing[a.id] || 0);
      if (sortBy === 'highest_rating') return b.rating - a.rating;
      return Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso);
    });
    return list;
  }, [listings, searchQuery, statusFilter, verificationFilter, sortBy, bookingCountByListing]);

  const handleTogglePause = async (listing: OwnerParkingListing) => {
    setBusyId(listing.id);
    setActionMessage(null);
    try {
      await onTogglePause(listing);
      setActionMessage({
        type: 'success',
        text:
          listing.operationalStatus === 'paused'
            ? `"${listing.title}" reactivated and set to Available.`
            : `"${listing.title}" paused from public search. Existing confirmed bookings remain honoured.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update listing status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setActionMessage(null);
    try {
      await onDeleteSpace(deleteTarget.id);
      setActionMessage({ type: 'success', text: `Deleted "${deleteTarget.title}".` });
      setDeleteTarget(null);
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete listing.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const deleteGuard = deleteTarget ? validateListingDeletion(deleteTarget.id, bookings) : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#10291a]">My Parking Spaces</h1>
          <p className="text-xs text-[#5d6f64] mt-0.5">
            {listings.length} total listing{listings.length === 1 ? '' : 's'} · Manage pricing, photos, verification, and availability.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddSpace}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d] transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Parking Space
        </button>
      </div>

      {actionMessage && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-3 border ${
            actionMessage.type === 'success'
              ? 'bg-[#f2f9ec] border-[#cde4ba] text-[#235208]'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{actionMessage.text}</span>
          <button type="button" onClick={() => setActionMessage(null)} aria-label="Dismiss message">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search, Filter & Sort Toolbar */}
      <div className="bg-white border border-[#e4e9e4] rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6d7e73] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by space name, locality, city, or parking type..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#dce3dc] bg-[#fafcfa] text-[#10291a] focus:outline-none focus:border-[#4f8a12]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ListingOperationalStatus)}
            className="px-3 py-2 text-xs rounded-lg border border-[#dce3dc] bg-white text-[#10291a]"
          >
            <option value="all">All Statuses</option>
            <option value="available">Available</option>
            <option value="unavailable">Unavailable</option>
            <option value="paused">Paused / Hidden</option>
          </select>

          <select
            aria-label="Filter by verification"
            value={verificationFilter}
            onChange={(e) =>
              setVerificationFilter(e.target.value as 'all' | 'verified' | 'pending_review')
            }
            className="px-3 py-2 text-xs rounded-lg border border-[#dce3dc] bg-white text-[#10291a]"
          >
            <option value="all">All Verification</option>
            <option value="verified">Verified</option>
            <option value="pending_review">Pending Review</option>
          </select>

          <select
            aria-label="Sort parking spaces"
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as 'newest' | 'highest_rate' | 'most_booked' | 'highest_rating'
              )
            }
            className="px-3 py-2 text-xs rounded-lg border border-[#dce3dc] bg-white text-[#10291a]"
          >
            <option value="newest">Sort: Newest</option>
            <option value="most_booked">Sort: Most Booked</option>
            <option value="highest_rate">Sort: Highest Rate</option>
            <option value="highest_rating">Sort: Highest Rating</option>
          </select>
        </div>
      </div>

      {/* Listings Grid */}
      {filteredListings.length === 0 ? (
        <div className="bg-white border border-[#e4e9e4] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[#10291a]">No parking spaces match your filters.</p>
          <p className="text-xs text-[#64756b]">
            Clear your search filters or list a new private parking space on Parksy.
          </p>
          <button
            type="button"
            onClick={onAddSpace}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d]"
          >
            <Plus className="w-4 h-4" />
            Add First Parking Space
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredListings.map((space) => {
            const totalBookings = bookingCountByListing[space.id] || 0;
            const isPaused = space.operationalStatus === 'paused';
            return (
              <article
                key={space.id}
                className="bg-white border border-[#e4e9e4] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="grid grid-cols-1 sm:grid-cols-5 flex-1">
                  <div className="sm:col-span-2 bg-[#edf1ed] min-h-[170px] relative">
                    <img
                      src={space.photos[0]}
                      alt={space.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="sm:col-span-3 p-4 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5d6f64]">
                        <span className="font-medium text-[#10291a]">{space.parkingType}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            space.operationalStatus === 'available'
                              ? 'text-[#397109]'
                              : isPaused
                                ? 'text-[#6c7c72]'
                                : 'text-amber-700'
                          }`}
                        >
                          {space.operationalStatus === 'available'
                            ? 'Available'
                            : isPaused
                              ? 'Paused'
                              : 'Unavailable'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            space.verificationStatus === 'verified'
                              ? 'text-[#397109] font-medium'
                              : 'text-amber-700 font-medium'
                          }
                        >
                          {space.verificationStatus === 'verified' ? 'Verified' : 'Pending Review'}
                        </span>
                      </div>

                      <h2 className="text-sm font-semibold text-[#10291a] mt-1.5">{space.title}</h2>
                      <p className="text-xs text-[#617368] mt-0.5 line-clamp-2">{space.address}</p>

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                        <span className="font-bold text-[#10291a]">
                          {formatCurrency(space.hourlyRate, currency)}/hr
                        </span>
                        <span className="text-[#4a5d51]">
                          {formatCurrency(space.dailyRate, currency)}/day
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#4a5d51]">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                          {space.rating > 0 ? space.rating.toFixed(1) : 'New'}
                        </span>
                        <span className="text-[#5d6f64]">{totalBookings} bookings</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#eff3ef] flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailListing(space)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditSpace(space)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onManageAvailability(space.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4]"
                      >
                        <CalendarClock className="w-3.5 h-3.5 text-[#4f8a12]" />
                        Availability
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewSpaceBookings(space.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4]"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        Bookings
                      </button>
                      <button
                        type="button"
                        disabled={busyId === space.id}
                        onClick={() => void handleTogglePause(space)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#dce3dc] text-xs font-medium text-[#3b4e42] hover:bg-[#f4f7f4] disabled:opacity-50"
                      >
                        {isPaused ? (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 text-[#4f8a12]" />
                            Resume
                          </>
                        ) : (
                          <>
                            <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                            Pause
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(space)}
                        aria-label={`Delete ${space.title}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Listing Details Modal */}
      {detailListing && (
        <div className="fixed inset-0 z-[140] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#dce3dc] shadow-2xl">
            <div className="px-5 py-4 border-b border-[#edf1ed] flex items-center justify-between sticky top-0 bg-white">
              <div>
                <h2 className="text-base font-semibold text-[#10291a]">{detailListing.title}</h2>
                <p className="text-xs text-[#617368]">{detailListing.address}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailListing(null)}
                aria-label="Close listing details"
                className="w-8 h-8 rounded-lg border border-[#e4e9e4] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {detailListing.photos.map((photo, i) => (
                  <img
                    key={`${photo}-${i}`}
                    src={photo}
                    alt={`${detailListing.title} photo ${i + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-28 w-full object-cover rounded-lg border border-[#e4e9e4]"
                  />
                ))}
              </div>
              <p className="text-sm text-[#34463b] leading-relaxed">{detailListing.description}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-[#eff3ef] tabular-nums">
                <div>
                  <div className="text-[#68796f]">Hourly</div>
                  <div className="font-semibold text-[#10291a] mt-0.5">
                    {formatCurrency(detailListing.hourlyRate, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[#68796f]">Daily</div>
                  <div className="font-semibold text-[#10291a] mt-0.5">
                    {formatCurrency(detailListing.dailyRate, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[#68796f]">Overnight</div>
                  <div className="font-semibold text-[#10291a] mt-0.5">
                    {formatCurrency(detailListing.overnightRate, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[#68796f]">Bay Dimensions</div>
                  <div className="font-semibold text-[#10291a] mt-0.5">
                    {detailListing.maxLengthMeters}m × {detailListing.maxWidthMeters}m × {detailListing.maxHeightMeters}m
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="font-semibold text-[#10291a] mb-1">Compatible Vehicles</div>
                  <div className="text-[#4a5d51]">
                    {detailListing.ownerVehicleCategories.join(' · ')}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-[#10291a] mb-1">Facilities</div>
                  <div className="text-[#4a5d51]">
                    {[...detailListing.facilities, ...detailListing.extraFacilities].join(' · ')}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-[#10291a] mb-1">Entry Instructions</div>
                  <div className="text-[#4a5d51]">{detailListing.accessInstructions}</div>
                </div>
                <div>
                  <div className="font-semibold text-[#10291a] mb-1">Cancellation Policy</div>
                  <div className="text-[#4a5d51]">{detailListing.cancellationPolicy}</div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[#eff3ef]">
                <div className="inline-flex items-center gap-1.5 text-[#3b4e42]">
                  <CheckCircle2 className="w-4 h-4 text-[#4f8a12]" />
                  Verification: <strong className="capitalize">{detailListing.verificationStatus.replace('_', ' ')}</strong>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailListing;
                      setDetailListing(null);
                      onEditSpace(target);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#10291a] text-white font-semibold hover:bg-[#1a3d27]"
                  >
                    Edit Listing
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal with Active-Booking Guard */}
      {deleteTarget && deleteGuard && (
        <div className="fixed inset-0 z-[150] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full border border-[#dce3dc] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#10291a]">
                  Delete &ldquo;{deleteTarget.title}&rdquo;?
                </h3>
                {!deleteGuard.allowed ? (
                  <p className="text-xs text-red-700 mt-1.5 leading-relaxed">
                    {deleteGuard.reason}
                  </p>
                ) : (
                  <p className="text-xs text-[#596b60] mt-1.5 leading-relaxed">
                    This permanently removes the listing from your portfolio. Past booking history and financial records remain intact for auditing.
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#f0f3f0]">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-[#dce3dc] text-xs font-medium text-[#3b4e42] hover:bg-[#f4f7f4]"
              >
                Cancel
              </button>
              {!deleteGuard.allowed ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = deleteTarget;
                      setDeleteTarget(null);
                      void handleTogglePause(target);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28]"
                  >
                    Pause Listing Instead
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = deleteTarget.id;
                      setDeleteTarget(null);
                      onContactSupport(id);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-[#4f8a12] text-[#3a7109] text-xs font-semibold hover:bg-[#f2f9ec]"
                  >
                    Contact Support
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busyId === deleteTarget.id}
                  onClick={() => void handleConfirmDelete()}
                  className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
                >
                  {busyId === deleteTarget.id ? 'Deleting...' : 'Confirm Delete'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
