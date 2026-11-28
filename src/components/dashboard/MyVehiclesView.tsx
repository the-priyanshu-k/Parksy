import React, { useState } from 'react';
import { Car, CheckCircle2, Edit3, Plus, Ruler, Star, Trash2, X } from 'lucide-react';
import type { VehicleSpec, VehicleType } from '../../lib/parkingLogic';

interface MyVehiclesViewProps {
  vehicles: VehicleSpec[];
  onSaveVehicle: (vehicle: Omit<VehicleSpec, 'id'> & { id?: string }) => Promise<void>;
  onDeleteVehicle: (vehicleId: string) => Promise<void>;
}

const VEHICLE_PRESETS: Record<
  VehicleType,
  { lengthMeters: number; widthMeters: number; heightMeters: number }
> = {
  Hatchback: { lengthMeters: 3.9, widthMeters: 1.72, heightMeters: 1.52 },
  Sedan: { lengthMeters: 4.55, widthMeters: 1.78, heightMeters: 1.49 },
  SUV: { lengthMeters: 4.75, widthMeters: 1.9, heightMeters: 1.78 },
  Motorcycle: { lengthMeters: 2.1, widthMeters: 0.85, heightMeters: 1.15 },
  Van: { lengthMeters: 5.3, widthMeters: 2.05, heightMeters: 2.25 },
  Other: { lengthMeters: 4.5, widthMeters: 1.85, heightMeters: 1.7 },
};

const EMPTY_FORM: Omit<VehicleSpec, 'id'> & { id?: string } = {
  nickname: '',
  vehicleType: 'Sedan',
  brand: '',
  model: '',
  plateNumber: '',
  color: 'Silver',
  lengthMeters: 4.55,
  widthMeters: 1.78,
  heightMeters: 1.49,
  isDefault: false,
  photoUrl: '',
};

export const MyVehiclesView: React.FC<MyVehiclesViewProps> = ({
  vehicles,
  onSaveVehicle,
  onDeleteVehicle,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<Omit<VehicleSpec, 'id'> & { id?: string }>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, isDefault: vehicles.length === 0 });
    setFormOpen(true);
    setMessage(null);
  };

  const openEdit = (v: VehicleSpec) => {
    setForm({ ...v });
    setFormOpen(true);
    setMessage(null);
  };

  const handleTypeChange = (vehicleType: VehicleType) => {
    const preset = VEHICLE_PRESETS[vehicleType];
    setForm((prev) => ({
      ...prev,
      vehicleType,
      lengthMeters: preset.lengthMeters,
      widthMeters: preset.widthMeters,
      heightMeters: preset.heightMeters,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.brand.trim() || !form.model.trim() || !form.plateNumber.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      await onSaveVehicle({
        ...form,
        nickname: form.nickname.trim() || `${form.brand.trim()} ${form.model.trim()}`,
        plateNumber: form.plateNumber.trim().toUpperCase(),
      });
      setFormOpen(false);
      setMessage(form.id ? 'Vehicle updated.' : 'New vehicle added to your garage.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to save vehicle.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (v: VehicleSpec) => {
    setSaving(true);
    try {
      await onSaveVehicle({ ...v, isDefault: true });
      setMessage(`${v.nickname} set as default vehicle for parking compatibility checks.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#10291a]">My Vehicles</h1>
          <p className="text-xs text-[#596a60]">
            Dimensions and vehicle class are automatically verified against every bay before checkout.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4 text-[#c6f35c]" />
          Add Vehicle
        </button>
      </div>

      {message && (
        <div className="px-4 py-2.5 rounded-xl bg-[#edf7e6] border border-[#cde6ba] text-xs text-[#1f4a07] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Add / Edit Form */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white rounded-2xl border border-[#10291a]/30 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#10291a]">
              {form.id ? 'Edit Vehicle Details' : 'Register a New Vehicle'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="w-7 h-7 rounded-lg border border-[#e4e9e4] flex items-center justify-center text-[#596a60]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Vehicle Class</label>
              <select
                value={form.vehicleType}
                onChange={(e) => handleTypeChange(e.target.value as VehicleType)}
                className="w-full h-9 px-2.5 rounded-lg border border-[#dce3dc] bg-white text-[#10291a]"
              >
                {(Object.keys(VEHICLE_PRESETS) as VehicleType[]).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Nickname</label>
              <input
                type="text"
                value={form.nickname}
                onChange={(e) => setForm((p) => ({ ...p, nickname: e.target.value }))}
                placeholder="e.g. City Commuter"
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] text-[#10291a]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Registration Plate *</label>
              <input
                type="text"
                required
                value={form.plateNumber}
                onChange={(e) => setForm((p) => ({ ...p, plateNumber: e.target.value }))}
                placeholder="KA 03 MN 7890"
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] font-mono uppercase text-[#10291a]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Brand *</label>
              <input
                type="text"
                required
                value={form.brand}
                onChange={(e) => setForm((p) => ({ ...p, brand: e.target.value }))}
                placeholder="Tata / Honda / Toyota"
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] text-[#10291a]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Model *</label>
              <input
                type="text"
                required
                value={form.model}
                onChange={(e) => setForm((p) => ({ ...p, model: e.target.value }))}
                placeholder="Nexon EV / City / Fortuner"
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] text-[#10291a]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Color</label>
              <input
                type="text"
                value={form.color}
                onChange={(e) => setForm((p) => ({ ...p, color: e.target.value }))}
                placeholder="Pearl White"
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] text-[#10291a]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Length (meters)</label>
              <input
                type="number"
                step="0.05"
                min="1.5"
                max="8"
                value={form.lengthMeters}
                onChange={(e) => setForm((p) => ({ ...p, lengthMeters: Number(e.target.value) }))}
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] font-mono text-[#10291a]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Width (meters)</label>
              <input
                type="number"
                step="0.05"
                min="0.6"
                max="3.2"
                value={form.widthMeters}
                onChange={(e) => setForm((p) => ({ ...p, widthMeters: Number(e.target.value) }))}
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] font-mono text-[#10291a]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Height (meters)</label>
              <input
                type="number"
                step="0.05"
                min="0.8"
                max="4.2"
                value={form.heightMeters}
                onChange={(e) => setForm((p) => ({ ...p, heightMeters: Number(e.target.value) }))}
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] font-mono text-[#10291a]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#f0f3f0]">
            <label className="flex items-center gap-2 text-xs text-[#2d3f34] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm((p) => ({ ...p, isDefault: e.target.checked }))}
                className="accent-[#10291a]"
              />
              Set as default booking vehicle
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#4c5d53]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving ? 'Saving...' : form.id ? 'Update Vehicle' : 'Save Vehicle'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Vehicle Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {vehicles.map((v) => (
          <article
            key={v.id}
            className={`bg-white rounded-2xl border p-5 flex flex-col justify-between space-y-4 ${
              v.isDefault ? 'border-[#10291a]' : 'border-[#e4e9e4]'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#f3f7f2] border border-[#dce7d8] flex items-center justify-center">
                    <Car className="w-4 h-4 text-[#4f8a12]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#10291a]">{v.nickname}</h3>
                    <div className="text-xs text-[#596a60]">
                      {v.brand} {v.model} · {v.vehicleType}
                    </div>
                  </div>
                </div>
                {v.isDefault && (
                  <span className="text-[11px] font-semibold text-[#3b7209] inline-flex items-center gap-1">
                    <Star className="w-3 h-3 fill-[#4f8a12] text-[#4f8a12]" />
                    Default
                  </span>
                )}
              </div>

              <div className="mt-4 space-y-1.5 text-xs text-[#46574c]">
                <div className="flex justify-between">
                  <span className="text-[#697a70]">Plate Number</span>
                  <span className="font-mono font-semibold text-[#10291a]">{v.plateNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#697a70]">Color</span>
                  <span>{v.color}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#697a70] inline-flex items-center gap-1">
                    <Ruler className="w-3 h-3 text-[#4f8a12]" />
                    L × W × H
                  </span>
                  <span className="font-mono text-[#10291a]">
                    {v.lengthMeters.toFixed(2)} × {v.widthMeters.toFixed(2)} ×{' '}
                    {v.heightMeters.toFixed(2)} m
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#f0f3f0] flex flex-wrap items-center justify-between gap-2">
              {!v.isDefault ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSetDefault(v)}
                  className="text-xs font-medium text-[#4f8a12] hover:underline"
                >
                  Set as Default
                </button>
              ) : (
                <span className="text-[11px] text-[#6a7a70]">Active for search filters</span>
              )}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(v)}
                  aria-label={`Edit ${v.nickname}`}
                  className="px-2.5 py-1.5 rounded-lg border border-[#dce3dc] text-xs text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3 h-3" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteVehicle(v.id)}
                  aria-label={`Delete ${v.nickname}`}
                  className="px-2.5 py-1.5 rounded-lg border border-red-200 text-xs text-red-700 hover:bg-red-50 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
