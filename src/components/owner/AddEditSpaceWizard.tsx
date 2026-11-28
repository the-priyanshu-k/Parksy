import React, { useState } from 'react';
import { AdvancedMarker, Map as GoogleMap, Pin } from '@vis.gl/react-google-maps';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  FileText,
  Image as ImageIcon,
  MapPin,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PlacesSearchInput } from '../maps/PlacesSearchInput';
import type { FacilityKey, ParkingType } from '../../lib/parkingLogic';
import { formatCurrency } from '../../lib/formatters';
import type {
  CreateListingPayload,
  OwnerDocumentRecord,
  OwnerParkingListing,
  OwnerVehicleCategory,
} from '../../types/owner';

interface AddEditSpaceWizardProps {
  initialListing?: OwnerParkingListing | null;
  currency: string;
  onCancel: () => void;
  onSubmit: (payload: CreateListingPayload, editingId?: string) => Promise<void>;
}

const STEPS = [
  { id: 1, label: 'Basic Info' },
  { id: 2, label: 'Location' },
  { id: 3, label: 'Photos' },
  { id: 4, label: 'Dimensions' },
  { id: 5, label: 'Vehicles' },
  { id: 6, label: 'Facilities' },
  { id: 7, label: 'Pricing' },
  { id: 8, label: 'Rules' },
  { id: 9, label: 'Documents' },
  { id: 10, label: 'Review' },
] as const;

const PARKING_TYPE_OPTIONS: { label: string; value: ParkingType }[] = [
  { label: 'Private Garage', value: 'Garage' },
  { label: 'Driveway', value: 'Private driveway' },
  { label: 'Apartment Parking', value: 'Apartment parking' },
  { label: 'Basement Parking', value: 'Basement parking' },
  { label: 'Gated Parking', value: 'Gated residential parking' },
  { label: 'Open Parking', value: 'Open parking' },
  { label: 'Commercial Parking', value: 'Commercial parking' },
];

const VEHICLE_CATEGORIES: OwnerVehicleCategory[] = [
  'Motorcycle',
  'Scooter',
  'Hatchback',
  'Sedan',
  'SUV',
  'MUV',
  'Van',
  'Other',
];

const CORE_FACILITIES: FacilityKey[] = [
  'CCTV',
  'Security guard',
  'Gated entrance',
  'Covered',
  'Lighting',
  'EV charging',
  '24/7 access',
  'Accessibility',
  'Secure access control',
];

const PRESET_PHOTOS = [
  {
    label: 'Covered Residential Driveway',
    url: '/src/assets/images/parking_covered_driveway_1795874124991.jpg',
  },
  {
    label: 'EV Basement Bay',
    url: '/src/assets/images/parking_basement_ev_1795874124870.jpg',
  },
  {
    label: 'Gated Courtyard Bay',
    url: '/src/assets/images/parking_gated_courtyard_1795874126492.jpg',
  },
  {
    label: 'Commercial Covered Deck',
    url: '/src/assets/images/parking_commercial_covered_1795874126597.jpg',
  },
  {
    label: 'Enclosed Private Garage',
    url: '/src/assets/images/sedan_garage_parked_1795867266750.jpg',
  },
];

export const AddEditSpaceWizard: React.FC<AddEditSpaceWizardProps> = ({
  initialListing,
  currency,
  onCancel,
  onSubmit,
}) => {
  const isEditing = Boolean(initialListing);
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState<CreateListingPayload>(() => ({
    title: initialListing?.title || '',
    description: initialListing?.description || '',
    parkingType: initialListing?.parkingType || 'Private driveway',
    country: initialListing?.country || 'India',
    state: initialListing?.state || 'Karnataka',
    city: initialListing?.city || 'Bengaluru',
    locality: initialListing?.locality || 'Indiranagar',
    address: initialListing?.address || '',
    postalCode: initialListing?.postalCode || '',
    lat: initialListing?.lat ?? 12.9765,
    lng: initialListing?.lng ?? 77.6395,
    photos: initialListing?.photos?.length
      ? [...initialListing.photos]
      : ['/src/assets/images/parking_covered_driveway_1795874124991.jpg'],
    maxLengthMeters: initialListing?.maxLengthMeters ?? 5.0,
    maxWidthMeters: initialListing?.maxWidthMeters ?? 2.3,
    maxHeightMeters: initialListing?.maxHeightMeters ?? 2.4,
    maxVehicleSize: initialListing?.maxVehicleSize || 'Standard',
    ownerVehicleCategories: initialListing?.ownerVehicleCategories?.length
      ? [...initialListing.ownerVehicleCategories]
      : ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: initialListing?.facilities?.length
      ? [...initialListing.facilities]
      : ['CCTV', 'Gated entrance', 'Lighting'],
    extraFacilities: initialListing?.extraFacilities ? [...initialListing.extraFacilities] : [],
    hourlyRate: initialListing?.hourlyRate ?? 80,
    dailyRate: initialListing?.dailyRate ?? 480,
    overnightRate: initialListing?.overnightRate ?? 300,
    minDurationHours: initialListing?.minDurationHours ?? 1,
    maxDurationHours: initialListing?.maxDurationHours ?? 72,
    additionalFee: initialListing?.additionalFee ?? 0,
    accessInstructions:
      initialListing?.accessInstructions ||
      'Scan your Parksy booking QR code with the host or gate reader on arrival.',
    exitInstructions:
      initialListing?.exitInstructions || 'Complete QR check-out before departing the bay.',
    vehicleRestrictions:
      initialListing?.vehicleRestrictions || 'Please park strictly inside bay markings.',
    operatingHours: initialListing?.operatingHours || '24/7 Open Access',
    accessRestrictions: initialListing?.accessRestrictions || 'Confirmed Parksy bookings only',
    specialInstructions: initialListing?.specialInstructions || '',
    cancellationPolicy:
      initialListing?.cancellationPolicy ||
      'Free cancellation up to 2 hours before arrival. 50% refund within 2 hours.',
    freeCancellationHoursBefore: initialListing?.freeCancellationHoursBefore ?? 2,
    verificationDocs:
      initialListing?.verificationDocs?.map((d) => ({
        category: d.category,
        title: d.title,
        fileName: d.fileName,
        mimeType: d.mimeType,
        sizeLabel: d.sizeLabel,
      })) || [],
  }));

  const [extraFacilityInput, setExtraFacilityInput] = useState('');
  const [docCategory, setDocCategory] =
    useState<OwnerDocumentRecord['category']>('property_ownership');
  const [docTitle, setDocTitle] = useState('');

  const mapsAvailable = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

  const validateCurrentStep = (): boolean => {
    setError(null);
    if (step === 1) {
      if (form.title.trim().length < 3) {
        setError('Please enter a clear parking space name (at least 3 characters).');
        return false;
      }
      if (form.description.trim().length < 10) {
        setError('Please provide a short description (at least 10 characters) for drivers.');
        return false;
      }
    }
    if (step === 2) {
      if (form.address.trim().length < 5 || form.city.trim().length < 2) {
        setError('Please enter the city and full street address of your parking space.');
        return false;
      }
    }
    if (step === 3 && form.photos.length === 0) {
      setError('Please upload or select at least one photograph of your parking space.');
      return false;
    }
    if (step === 5 && form.ownerVehicleCategories.length === 0) {
      setError('Select at least one compatible vehicle type.');
      return false;
    }
    if (step === 7) {
      if (form.hourlyRate < 10 || form.dailyRate < form.hourlyRate) {
        setError('Enter valid hourly and daily prices (daily rate must be >= hourly rate).');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStep((s) => Math.min(10, s + 1));
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      if (file.size > 2 * 1024 * 1024) {
        setError('Each photo must be under 2 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setForm((prev) => ({
            ...prev,
            photos: [...prev.photos, reader.result as string].slice(0, 8),
          }));
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const title = docTitle.trim() || file.name.replace(/\.[^.]+$/, '');
    setForm((prev) => ({
      ...prev,
      verificationDocs: [
        ...prev.verificationDocs,
        {
          category: docCategory,
          title,
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          sizeLabel: sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`,
        },
      ],
    }));
    setDocTitle('');
    e.target.value = '';
  };

  const movePhoto = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= form.photos.length) return;
    setForm((prev) => {
      const copy = [...prev.photos];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return { ...prev, photos: copy };
    });
  };

  const setAsCoverPhoto = (idx: number) => {
    if (idx === 0) return;
    setForm((prev) => {
      const copy = [...prev.photos];
      const [item] = copy.splice(idx, 1);
      return { ...prev, photos: [item, ...copy] };
    });
  };

  const toggleVehicle = (v: OwnerVehicleCategory) => {
    setForm((prev) => ({
      ...prev,
      ownerVehicleCategories: prev.ownerVehicleCategories.includes(v)
        ? prev.ownerVehicleCategories.filter((x) => x !== v)
        : [...prev.ownerVehicleCategories, v],
    }));
  };

  const toggleFacility = (f: FacilityKey) => {
    setForm((prev) => ({
      ...prev,
      facilities: prev.facilities.includes(f)
        ? prev.facilities.filter((x) => x !== f)
        : [...prev.facilities, f],
    }));
  };

  const handleFinalSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(form, initialListing?.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save parking listing.');
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-[#e4e9e4] rounded-xl overflow-hidden">
      {/* Wizard Top Header */}
      <div className="px-5 py-4 border-b border-[#edf1ed] flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[#10291a]">
            {isEditing ? `Edit Parking Space — ${initialListing?.title}` : 'List a New Parking Space'}
          </h1>
          <p className="text-xs text-[#5d6f64] mt-0.5 tabular-nums">
            Step {step} of 10 · {STEPS[step - 1].label}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dce3dc] text-xs font-medium text-[#4a5d51] hover:bg-[#f4f7f4]"
        >
          <X className="w-3.5 h-3.5" />
          Cancel
        </button>
      </div>

      {/* 10-Step Progress Bar */}
      <div className="px-5 py-3 bg-[#fafcfa] border-b border-[#edf1ed] overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-[740px]">
          {STEPS.map((s) => {
            const active = s.id === step;
            const done = s.id < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id <= step || isEditing) setStep(s.id);
                }}
                className={`flex-1 py-1.5 px-2 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#10291a] text-white'
                    : done
                      ? 'bg-[#edf7e6] text-[#2c5d0b]'
                      : 'bg-white border border-[#e4e9e4] text-[#6d7f74]'
                }`}
              >
                {done ? <Check className="w-3 h-3 shrink-0" /> : <span className="tabular-nums">{s.id}.</span>}
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Content */}
      <div className="p-6 space-y-5">
        {error && (
          <div role="alert" className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        {/* STEP 1 — Basic Information */}
        {step === 1 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-base font-semibold text-[#10291a]">Step 1 — Basic Information</h2>
            <div>
              <label htmlFor="space-title" className="block text-xs font-medium text-[#3b4e42] mb-1">
                Parking Space Name *
              </label>
              <input
                id="space-title"
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Shaded Private Driveway near Indiranagar Metro"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#d6dfd6] focus:outline-none focus:border-[#4f8a12]"
              />
            </div>

            <div>
              <label htmlFor="space-type" className="block text-xs font-medium text-[#3b4e42] mb-1">
                Parking Type *
              </label>
              <select
                id="space-type"
                value={form.parkingType}
                onChange={(e) => setForm({ ...form, parkingType: e.target.value as ParkingType })}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#d6dfd6] bg-white focus:outline-none focus:border-[#4f8a12]"
              >
                {PARKING_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="space-desc" className="block text-xs font-medium text-[#3b4e42] mb-1">
                Detailed Description *
              </label>
              <textarea
                id="space-desc"
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe access lane width, lighting, security, nearby landmarks, and any helpful details for arriving drivers."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#d6dfd6] focus:outline-none focus:border-[#4f8a12]"
              />
            </div>
          </div>
        )}

        {/* STEP 2 — Location & Map Pin */}
        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[#10291a]">Step 2 — Location &amp; Map Coordinates</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#3b4e42] mb-1">
                    Search Address / Landmark (Autocomplete)
                  </label>
                  <PlacesSearchInput
                    value={form.address}
                    onChangeValue={(val) => setForm((prev) => ({ ...prev, address: val }))}
                    onSelectLocation={(place) => {
                      const parts = place.address.split(',').map((p: string) => p.trim());
                      setForm((prev) => ({
                        ...prev,
                        address: place.address,
                        locality: place.label || parts[0] || prev.locality,
                        city: parts.length >= 3 ? parts[parts.length - 3] : prev.city,
                        lat: place.lat,
                        lng: place.lng,
                      }));
                    }}
                    placeholder="Search street, building, or neighbourhood..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="loc-country" className="block text-xs font-medium text-[#3b4e42] mb-1">
                      Country
                    </label>
                    <input
                      id="loc-country"
                      type="text"
                      value={form.country}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                    />
                  </div>
                  <div>
                    <label htmlFor="loc-state" className="block text-xs font-medium text-[#3b4e42] mb-1">
                      State
                    </label>
                    <input
                      id="loc-state"
                      type="text"
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                    />
                  </div>
                  <div>
                    <label htmlFor="loc-city" className="block text-xs font-medium text-[#3b4e42] mb-1">
                      City *
                    </label>
                    <input
                      id="loc-city"
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                    />
                  </div>
                  <div>
                    <label htmlFor="loc-locality" className="block text-xs font-medium text-[#3b4e42] mb-1">
                      Locality / Neighbourhood
                    </label>
                    <input
                      id="loc-locality"
                      type="text"
                      value={form.locality}
                      onChange={(e) => setForm({ ...form, locality: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="loc-address" className="block text-xs font-medium text-[#3b4e42] mb-1">
                    Full Street Address *
                  </label>
                  <input
                    id="loc-address"
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="House / Building number, street name, landmark"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="loc-postal" className="block text-xs font-medium text-[#3b4e42] mb-1">
                      Postal Code
                    </label>
                    <input
                      id="loc-postal"
                      type="text"
                      value={form.postalCode}
                      onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                      placeholder="560038"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6] tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="loc-lat" className="block text-xs font-medium text-[#3b4e42] mb-1">
                      Latitude
                    </label>
                    <input
                      id="loc-lat"
                      type="number"
                      step="0.0001"
                      value={form.lat}
                      onChange={(e) => setForm({ ...form, lat: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6] tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="loc-lng" className="block text-xs font-medium text-[#3b4e42] mb-1">
                      Longitude
                    </label>
                    <input
                      id="loc-lng"
                      type="number"
                      step="0.0001"
                      value={form.lng}
                      onChange={(e) => setForm({ ...form, lng: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6] tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-[#3b4e42] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#4f8a12]" />
                  Click anywhere on the map to pinpoint the exact entrance
                </div>
                <div className="h-[310px] rounded-xl overflow-hidden border border-[#dce3dc] bg-[#edf2ed]">
                  {mapsAvailable ? (
                    <GoogleMap
                      mapId="DEMO_MAP_ID"
                      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                      defaultCenter={{ lat: form.lat, lng: form.lng }}
                      center={{ lat: form.lat, lng: form.lng }}
                      defaultZoom={15}
                      gestureHandling="greedy"
                      onClick={(ev) => {
                        const ll = ev.detail.latLng;
                        if (ll) {
                          setForm((prev) => ({
                            ...prev,
                            lat: Number(ll.lat.toFixed(5)),
                            lng: Number(ll.lng.toFixed(5)),
                          }));
                        }
                      }}
                    >
                      <AdvancedMarker position={{ lat: form.lat, lng: form.lng }}>
                        <Pin background="#4f8a12" borderColor="#10291a" glyphColor="#ffffff" />
                      </AdvancedMarker>
                    </GoogleMap>
                  ) : (
                    <div className="h-full flex items-center justify-center p-4 text-xs text-[#5d6f64] text-center">
                      Map preview requires VITE_GOOGLE_MAPS_API_KEY. Coordinates ({form.lat.toFixed(4)}, {form.lng.toFixed(4)}) are saved directly.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3 — Photos */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#10291a]">Step 3 — Parking Space Photographs</h2>
                <p className="text-xs text-[#5d6f64]">
                  Upload multiple photos, reorder them, and set the first image as your Cover Photo.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#10291a] text-white text-xs font-semibold cursor-pointer hover:bg-[#1a3e28] self-start">
                <Upload className="w-3.5 h-3.5 text-[#c6f35c]" />
                Upload Photos
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {form.photos.map((photo, idx) => (
                <div
                  key={`${photo.slice(0, 32)}-${idx}`}
                  className="border border-[#dce3dc] rounded-xl overflow-hidden bg-white"
                >
                  <div className="h-36 bg-[#edf1ed] relative">
                    <img
                      src={photo}
                      alt={`Parking bay preview ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {idx === 0 && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#10291a] text-[#c6f35c] text-[10px] font-semibold">
                        Cover Photo
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 flex items-center justify-between gap-1 text-xs">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePhoto(idx, -1)}
                        aria-label="Move photo earlier"
                        className="p-1 rounded border border-[#e4e9e4] disabled:opacity-30 hover:bg-[#f4f7f4]"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === form.photos.length - 1}
                        onClick={() => movePhoto(idx, 1)}
                        aria-label="Move photo later"
                        className="p-1 rounded border border-[#e4e9e4] disabled:opacity-30 hover:bg-[#f4f7f4]"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => setAsCoverPhoto(idx)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#dce3dc] text-[11px] font-medium hover:bg-[#f4f7f4]"
                        >
                          <Star className="w-3 h-3 text-[#4f8a12]" />
                          Set Cover
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          photos: prev.photos.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label={`Remove photo ${idx + 1}`}
                      className="p-1 rounded text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#eff3ef]">
              <div className="text-xs font-medium text-[#4a5d51] mb-2 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#4f8a12]" />
                Or add verified Parksy reference photos (for quick testing):
              </div>
              <div className="flex flex-wrap gap-2">
                {PRESET_PHOTOS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => {
                      if (!form.photos.includes(preset.url)) {
                        setForm((prev) => ({ ...prev, photos: [...prev.photos, preset.url].slice(0, 8) }));
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[#dce3dc] text-xs text-[#3b4e42] hover:bg-[#f4f7f4]"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4 — Dimensions */}
        {step === 4 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-base font-semibold text-[#10291a]">Step 4 — Parking Bay Dimensions</h2>
            <p className="text-xs text-[#5d6f64]">
              Parksy automatically validates customer vehicle dimensions against these measurements to prevent oversized vehicle bookings.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="dim-len" className="block text-xs font-medium text-[#3b4e42] mb-1">
                  Bay Length (meters)
                </label>
                <input
                  id="dim-len"
                  type="number"
                  step="0.1"
                  min={2}
                  max={15}
                  value={form.maxLengthMeters}
                  onChange={(e) => setForm({ ...form, maxLengthMeters: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#d6dfd6] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="dim-wid" className="block text-xs font-medium text-[#3b4e42] mb-1">
                  Bay Width (meters)
                </label>
                <input
                  id="dim-wid"
                  type="number"
                  step="0.1"
                  min={1}
                  max={6}
                  value={form.maxWidthMeters}
                  onChange={(e) => setForm({ ...form, maxWidthMeters: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#d6dfd6] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="dim-hei" className="block text-xs font-medium text-[#3b4e42] mb-1">
                  Height Clearance (meters)
                </label>
                <input
                  id="dim-hei"
                  type="number"
                  step="0.1"
                  min={1.5}
                  max={6}
                  value={form.maxHeightMeters}
                  onChange={(e) => setForm({ ...form, maxHeightMeters: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#d6dfd6] tabular-nums"
                />
              </div>
            </div>
            <div>
              <label htmlFor="dim-max-size" className="block text-xs font-medium text-[#3b4e42] mb-1">
                Maximum Vehicle Size Category
              </label>
              <select
                id="dim-max-size"
                value={form.maxVehicleSize}
                onChange={(e) =>
                  setForm({
                    ...form,
                    maxVehicleSize: e.target.value as CreateListingPayload['maxVehicleSize'],
                  })
                }
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#d6dfd6] bg-white"
              >
                <option value="Compact">Compact (Hatchbacks &amp; Two-Wheelers)</option>
                <option value="Standard">Standard (Sedans &amp; Compact SUVs)</option>
                <option value="Large SUV">Large SUV / MUV</option>
                <option value="Van / Oversized">Van / Oversized Vehicles</option>
              </select>
            </div>
          </div>
        )}

        {/* STEP 5 — Vehicle Compatibility */}
        {step === 5 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-base font-semibold text-[#10291a]">Step 5 — Compatible Vehicle Categories</h2>
            <p className="text-xs text-[#5d6f64]">
              Select all vehicle types permitted in this space.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {VEHICLE_CATEGORIES.map((cat) => {
                const selected = form.ownerVehicleCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleVehicle(cat)}
                    className={`px-3 py-3 rounded-lg border text-xs font-semibold transition-colors flex items-center justify-between ${
                      selected
                        ? 'bg-[#edf7e6] border-[#4f8a12] text-[#10291a]'
                        : 'bg-white border-[#dce3dc] text-[#55675c] hover:bg-[#f7faf7]'
                    }`}
                  >
                    <span>{cat}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-[#4f8a12]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 6 — Facilities */}
        {step === 6 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-base font-semibold text-[#10291a]">Step 6 — Facilities &amp; Security Features</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {CORE_FACILITIES.map((fac) => {
                const selected = form.facilities.includes(fac);
                return (
                  <button
                    key={fac}
                    type="button"
                    onClick={() => toggleFacility(fac)}
                    className={`px-3 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors ${
                      selected
                        ? 'bg-[#edf7e6] border-[#4f8a12] text-[#10291a]'
                        : 'bg-white border-[#dce3dc] text-[#55675c] hover:bg-[#f7faf7]'
                    }`}
                  >
                    <span>{fac === 'Accessibility' ? 'Wheelchair accessibility' : fac}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-[#4f8a12]" />}
                  </button>
                );
              })}
            </div>
            <div className="pt-2">
              <label className="block text-xs font-medium text-[#3b4e42] mb-1">
                Other Custom Facilities (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={extraFacilityInput}
                  onChange={(e) => setExtraFacilityInput(e.target.value)}
                  placeholder="e.g., Tire air pump, Valet desk, Rain cover"
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = extraFacilityInput.trim();
                    if (val && !form.extraFacilities.includes(val)) {
                      setForm((prev) => ({ ...prev, extraFacilities: [...prev.extraFacilities, val] }));
                      setExtraFacilityInput('');
                    }
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#10291a] text-white text-xs font-semibold"
                >
                  Add
                </button>
              </div>
              {form.extraFacilities.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {form.extraFacilities.map((ef) => (
                    <button
                      key={ef}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          extraFacilities: prev.extraFacilities.filter((x) => x !== ef),
                        }))
                      }
                      className="text-xs text-[#3b4e42] border border-[#dce3dc] rounded px-2 py-1 hover:bg-red-50 hover:text-red-700"
                    >
                      {ef} ×
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 7 — Pricing */}
        {step === 7 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-base font-semibold text-[#10291a]">Step 7 — Pricing &amp; Duration Rules</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="price-hr" className="block text-xs font-medium text-[#3b4e42] mb-1">
                  Hourly Price ({currency}) *
                </label>
                <input
                  id="price-hr"
                  type="number"
                  min={10}
                  value={form.hourlyRate}
                  onChange={(e) => setForm({ ...form, hourlyRate: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#d6dfd6] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="price-day" className="block text-xs font-medium text-[#3b4e42] mb-1">
                  Daily Price ({currency}) *
                </label>
                <input
                  id="price-day"
                  type="number"
                  min={10}
                  value={form.dailyRate}
                  onChange={(e) => setForm({ ...form, dailyRate: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#d6dfd6] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="price-night" className="block text-xs font-medium text-[#3b4e42] mb-1">
                  Overnight Price ({currency})
                </label>
                <input
                  id="price-night"
                  type="number"
                  min={10}
                  value={form.overnightRate}
                  onChange={(e) => setForm({ ...form, overnightRate: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#d6dfd6] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="dur-min" className="block text-xs font-medium text-[#3b4e42] mb-1">
                  Min Booking Duration (hrs)
                </label>
                <input
                  id="dur-min"
                  type="number"
                  min={1}
                  max={24}
                  value={form.minDurationHours}
                  onChange={(e) => setForm({ ...form, minDurationHours: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#d6dfd6] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="dur-max" className="block text-xs font-medium text-[#3b4e42] mb-1">
                  Max Booking Duration (hrs)
                </label>
                <input
                  id="dur-max"
                  type="number"
                  min={1}
                  max={720}
                  value={form.maxDurationHours}
                  onChange={(e) => setForm({ ...form, maxDurationHours: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#d6dfd6] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="extra-fee" className="block text-xs font-medium text-[#3b4e42] mb-1">
                  Additional Fee (e.g. EV / Cleaning)
                </label>
                <input
                  id="extra-fee"
                  type="number"
                  min={0}
                  value={form.additionalFee}
                  onChange={(e) => setForm({ ...form, additionalFee: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#d6dfd6] tabular-nums"
                />
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#f6f9f5] border border-[#dce7d6] text-xs text-[#364d3f] tabular-nums">
              Estimated net earnings per 3-hour booking at {formatCurrency(form.hourlyRate, currency)}/hr:
              <strong className="text-[#10291a] ml-1">
                {formatCurrency(Math.round(form.hourlyRate * 3 * 0.88), currency)}
              </strong>{' '}
              (after 12% Parksy platform commission).
            </div>
          </div>
        )}

        {/* STEP 8 — Parking Rules */}
        {step === 8 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-base font-semibold text-[#10291a]">Step 8 — Access Instructions &amp; Parking Rules</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#3b4e42] mb-1">Entry Instructions</label>
                <textarea
                  rows={3}
                  value={form.accessInstructions}
                  onChange={(e) => setForm({ ...form, accessInstructions: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3b4e42] mb-1">Exit Instructions</label>
                <textarea
                  rows={3}
                  value={form.exitInstructions}
                  onChange={(e) => setForm({ ...form, exitInstructions: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3b4e42] mb-1">Operating Hours</label>
                <input
                  type="text"
                  value={form.operatingHours}
                  onChange={(e) => setForm({ ...form, operatingHours: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3b4e42] mb-1">
                  Free Cancellation Window (hours before arrival)
                </label>
                <select
                  value={form.freeCancellationHoursBefore}
                  onChange={(e) => {
                    const hrs = Number(e.target.value);
                    setForm({
                      ...form,
                      freeCancellationHoursBefore: hrs,
                      cancellationPolicy: `Free cancellation up to ${hrs} hour${hrs === 1 ? '' : 's'} before arrival. 50% refund within ${hrs} hour${hrs === 1 ? '' : 's'}.`,
                    });
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6] bg-white"
                >
                  <option value={1}>Flexible — 1 hour before arrival</option>
                  <option value={2}>Standard — 2 hours before arrival</option>
                  <option value={3}>Moderate — 3 hours before arrival</option>
                  <option value={12}>Strict — 12 hours before arrival</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3b4e42] mb-1">Vehicle Restrictions</label>
                <input
                  type="text"
                  value={form.vehicleRestrictions}
                  onChange={(e) => setForm({ ...form, vehicleRestrictions: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3b4e42] mb-1">Access Restrictions</label>
                <input
                  type="text"
                  value={form.accessRestrictions}
                  onChange={(e) => setForm({ ...form, accessRestrictions: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3b4e42] mb-1">
                Special Instructions (Optional)
              </label>
              <textarea
                rows={2}
                value={form.specialInstructions}
                onChange={(e) => setForm({ ...form, specialInstructions: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
              />
            </div>
          </div>
        )}

        {/* STEP 9 — Verification Documents */}
        {step === 9 && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-base font-semibold text-[#10291a]">Step 9 — Ownership &amp; Authorization Documents</h2>
            <p className="text-xs text-[#5d6f64]">
              Submit proof of property ownership, society/RWA allotment letter, or owner authorization to rent this space. Submitted listings enter Pending Review until verified.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#3b4e42] mb-1">Document Category</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as OwnerDocumentRecord['category'])}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6] bg-white"
                >
                  <option value="property_ownership">Property Ownership / Tax Deed</option>
                  <option value="authorization">Owner Authorization / RWA NOC</option>
                  <option value="listing_proof">Utility Bill / Address Proof</option>
                  <option value="identity">Owner Identity Verification</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3b4e42] mb-1">Document Label</label>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g., Property Tax Receipt 2026"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#d6dfd6]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#10291a] text-white text-xs font-semibold cursor-pointer hover:bg-[#1a3e28]">
                <Upload className="w-3.5 h-3.5 text-[#c6f35c]" />
                Attach PDF / Image Document
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  onChange={handleDocumentUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    verificationDocs: [
                      ...prev.verificationDocs,
                      {
                        category: docCategory,
                        title: docTitle.trim() || 'Property Allotment & NOC Proof',
                        fileName: 'property_allotment_proof.pdf',
                        mimeType: 'application/pdf',
                        sizeLabel: '340 KB',
                      },
                    ],
                  }))
                }
                className="px-3.5 py-2 rounded-lg border border-[#dce3dc] text-xs font-medium text-[#3b4e42] hover:bg-[#f4f7f4]"
              >
                Attach Reference Sample PDF
              </button>
            </div>

            {form.verificationDocs.length > 0 && (
              <div className="divide-y divide-[#eff3ef] border border-[#e4e9e4] rounded-lg">
                {form.verificationDocs.map((d, idx) => (
                  <div key={`${d.fileName}-${idx}`} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-[#4f8a12] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium text-[#10291a] truncate">{d.title}</div>
                        <div className="text-[11px] text-[#64756b]">
                          {d.fileName} · {d.sizeLabel}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          verificationDocs: prev.verificationDocs.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-red-600 hover:underline text-xs"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 10 — Complete Review & Submit */}
        {step === 10 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#10291a]">Step 10 — Review &amp; Submit Listing</h2>
              <p className="text-xs text-[#5d6f64] mt-0.5">
                Verify every detail below. You can click Edit on any section before submitting.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="border border-[#e4e9e4] rounded-lg p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#10291a]">Basic Info &amp; Location</span>
                  <button type="button" onClick={() => setStep(1)} className="text-[#3c730a] hover:underline">
                    Edit
                  </button>
                </div>
                <div className="font-medium text-[#10291a]">{form.title}</div>
                <div className="text-[#5d6f64]">{form.parkingType}</div>
                <div className="text-[#4a5d51]">{form.address}</div>
                <div className="text-[#68796f] tabular-nums">
                  {form.locality}, {form.city}, {form.state} {form.postalCode} ({form.lat.toFixed(4)}, {form.lng.toFixed(4)})
                </div>
              </div>

              <div className="border border-[#e4e9e4] rounded-lg p-4 space-y-1.5 tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#10291a]">Pricing &amp; Dimensions</span>
                  <button type="button" onClick={() => setStep(7)} className="text-[#3c730a] hover:underline">
                    Edit
                  </button>
                </div>
                <div>
                  Hourly: <strong>{formatCurrency(form.hourlyRate, currency)}</strong> · Daily:{' '}
                  <strong>{formatCurrency(form.dailyRate, currency)}</strong> · Overnight:{' '}
                  <strong>{formatCurrency(form.overnightRate, currency)}</strong>
                </div>
                <div className="text-[#5d6f64]">
                  Min {form.minDurationHours}h / Max {form.maxDurationHours}h · Bay: {form.maxLengthMeters}m × {form.maxWidthMeters}m × {form.maxHeightMeters}m
                </div>
                <div className="text-[#5d6f64]">Vehicles: {form.ownerVehicleCategories.join(', ')}</div>
              </div>

              <div className="border border-[#e4e9e4] rounded-lg p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#10291a]">Facilities &amp; Rules</span>
                  <button type="button" onClick={() => setStep(8)} className="text-[#3c730a] hover:underline">
                    Edit
                  </button>
                </div>
                <div className="text-[#4a5d51]">
                  {[...form.facilities, ...form.extraFacilities].join(' · ')}
                </div>
                <div className="text-[#5d6f64]">Entry: {form.accessInstructions}</div>
                <div className="text-[#5d6f64]">Cancellation: {form.cancellationPolicy}</div>
              </div>

              <div className="border border-[#e4e9e4] rounded-lg p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#10291a]">Photos &amp; Verification Docs</span>
                  <button type="button" onClick={() => setStep(3)} className="text-[#3c730a] hover:underline">
                    Edit
                  </button>
                </div>
                <div className="flex gap-2">
                  {form.photos.slice(0, 4).map((p, i) => (
                    <img
                      key={`${p.slice(0, 20)}-${i}`}
                      src={p}
                      alt={`Preview ${i + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-14 h-12 rounded object-cover border border-[#e4e9e4]"
                    />
                  ))}
                </div>
                <div className="text-[#5d6f64]">
                  {form.verificationDocs.length} verification document(s) attached
                </div>
              </div>
            </div>

            {!isEditing && (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                After submission, your listing will be saved with status <strong>Pending Review</strong> and will become publicly bookable in Customer Search once Parksy approves your documents.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Navigation Buttons */}
      <div className="px-6 py-4 border-t border-[#edf1ed] bg-[#fafcfa] flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={step === 1}
          onClick={() => {
            setError(null);
            setStep((s) => Math.max(1, s - 1));
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#dce3dc] bg-white text-xs font-medium text-[#10291a] disabled:opacity-40 hover:bg-[#f4f7f4]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Previous
        </button>

        {step < 10 ? (
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28]"
          >
            Next: {STEPS[step].label}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleFinalSubmit()}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d] disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            {submitting
              ? 'Saving...'
              : isEditing
                ? 'Save Listing Changes'
                : 'Submit Listing for Review'}
          </button>
        )}
      </div>
    </div>
  );
};
