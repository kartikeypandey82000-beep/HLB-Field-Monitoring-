import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Lock, ShieldCheck, Unlock, UserCheck } from 'lucide-react';
import {
  DEFAULT_SUPERVISOR_ID,
  DEFAULT_SUPERVISOR_NAME,
  SUPERVISOR_UNLOCK_PIN,
  formatDateDdMmYyyy,
  getTodayIsoDate,
} from '../data/defaultEntries';
import { SupervisorInfo } from '../types/census';

interface SupervisorHeaderCardProps {
  supervisor: SupervisorInfo;
  onChange: (updated: SupervisorInfo) => void;
  onOpenCertificate: () => void;
}

export const SupervisorHeaderCard: React.FC<SupervisorHeaderCardProps> = ({
  supervisor,
  onChange,
  onOpenCertificate,
}) => {
  const isComplete = Boolean(supervisor.name.trim() && supervisor.id.trim());
  const [expanded, setExpanded] = useState(!isComplete);

  // Lock state for Supervisor Name
  const [isNameUnlocked, setIsNameUnlocked] = useState(false);
  const [showNamePin, setShowNamePin] = useState(false);
  const [namePinInput, setNamePinInput] = useState('');
  const [namePinError, setNamePinError] = useState('');

  // Lock state for Supervisor ID
  const [isIdUnlocked, setIsIdUnlocked] = useState(false);
  const [showIdPin, setShowIdPin] = useState(false);
  const [idPinInput, setIdPinInput] = useState('');
  const [idPinError, setIdPinError] = useState('');

  const handleField = (field: keyof SupervisorInfo, value: string) => {
    onChange({
      ...supervisor,
      [field]: value,
    });
  };

  const handleUnlockName = (e: React.FormEvent) => {
    e.preventDefault();
    if (namePinInput.trim() === SUPERVISOR_UNLOCK_PIN) {
      setIsNameUnlocked(true);
      setShowNamePin(false);
      setNamePinInput('');
      setNamePinError('');
    } else {
      setNamePinError('Incorrect password. Please enter valid PIN.');
    }
  };

  const handleUnlockId = (e: React.FormEvent) => {
    e.preventDefault();
    if (idPinInput.trim() === SUPERVISOR_UNLOCK_PIN) {
      setIsIdUnlocked(true);
      setShowIdPin(false);
      setIdPinInput('');
      setIdPinError('');
    } else {
      setIdPinError('Incorrect password. Please enter valid PIN.');
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 border-b border-slate-100">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-3 text-left min-h-[44px] flex-1 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
          aria-expanded={expanded}
        >
          <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <UserCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Supervisor Details
              </h2>
              {isComplete && (
                <span className="text-xs text-emerald-700 font-medium whitespace-nowrap">
                  · Saved
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate mt-0.5 font-mono-tabular">
              {supervisor.name.trim() || DEFAULT_SUPERVISOR_NAME}
              <span className="mx-1.5" aria-hidden="true">·</span>
              ID: {supervisor.id.trim() || DEFAULT_SUPERVISOR_ID}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {formatDateDdMmYyyy(supervisor.date)}
            </p>
          </div>
          <span className="w-9 h-9 flex items-center justify-center text-slate-500 shrink-0">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCertificate}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          Digital Signature ID
        </button>
      </div>

      {expanded && (
        <div className="p-4 sm:p-5 bg-white">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {/* Password-Protected Supervisor Name */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="sup-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  Supervisor Name (Locked)
                </label>
                {isNameUnlocked ? (
                  <button
                    type="button"
                    onClick={() => setIsNameUnlocked(false)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap"
                  >
                    <Lock className="w-3 h-3" />
                    Lock
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowNamePin((prev) => !prev);
                      setNamePinError('');
                      setNamePinInput('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                  >
                    <Unlock className="w-3 h-3" />
                    Change
                  </button>
                )}
              </div>

              <div className="relative">
                <input
                  id="sup-name"
                  type="text"
                  value={supervisor.name}
                  readOnly={!isNameUnlocked}
                  onChange={(e) => {
                    if (isNameUnlocked) handleField('name', e.target.value);
                  }}
                  className={`w-full min-h-[44px] pl-3 pr-9 py-2 text-sm rounded-xl border transition-colors ${
                    isNameUnlocked
                      ? 'text-slate-900 bg-white border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-600'
                      : 'text-slate-800 font-semibold bg-slate-100 border-slate-200 cursor-not-allowed'
                  }`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                  {isNameUnlocked ? (
                    <Unlock className="w-4 h-4 text-blue-600" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                </span>
              </div>

              {showNamePin && !isNameUnlocked && (
                <form
                  onSubmit={handleUnlockName}
                  className="mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
                >
                  <label
                    htmlFor="sup-name-pin"
                    className="block text-[11px] font-medium text-slate-700"
                  >
                    Enter Password to Change Supervisor Name
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="sup-name-pin"
                      type="password"
                      inputMode="numeric"
                      value={namePinInput}
                      onChange={(e) => {
                        setNamePinInput(e.target.value);
                        setNamePinError('');
                      }}
                      placeholder="Password"
                      className="flex-1 min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="submit"
                      className="px-3 min-h-[38px] text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Unlock
                    </button>
                  </div>
                  {namePinError && (
                    <p className="text-[11px] font-medium text-rose-700">{namePinError}</p>
                  )}
                </form>
              )}
            </div>

            {/* Password-Protected Supervisor ID */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="sup-id"
                  className="block text-xs font-medium text-slate-700"
                >
                  Supervisor ID (Locked)
                </label>
                {isIdUnlocked ? (
                  <button
                    type="button"
                    onClick={() => setIsIdUnlocked(false)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap"
                  >
                    <Lock className="w-3 h-3" />
                    Lock
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowIdPin((prev) => !prev);
                      setIdPinError('');
                      setIdPinInput('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                  >
                    <Unlock className="w-3 h-3" />
                    Change
                  </button>
                )}
              </div>

              <div className="relative">
                <input
                  id="sup-id"
                  type="text"
                  value={supervisor.id}
                  readOnly={!isIdUnlocked}
                  onChange={(e) => {
                    if (isIdUnlocked) handleField('id', e.target.value);
                  }}
                  className={`w-full min-h-[44px] pl-3 pr-9 py-2 text-sm font-mono-tabular rounded-xl border transition-colors ${
                    isIdUnlocked
                      ? 'text-slate-900 bg-white border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-600'
                      : 'text-slate-800 font-semibold bg-slate-100 border-slate-200 cursor-not-allowed'
                  }`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                  {isIdUnlocked ? (
                    <Unlock className="w-4 h-4 text-blue-600" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                </span>
              </div>

              {showIdPin && !isIdUnlocked && (
                <form
                  onSubmit={handleUnlockId}
                  className="mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
                >
                  <label
                    htmlFor="sup-id-pin"
                    className="block text-[11px] font-medium text-slate-700"
                  >
                    Enter Password to Change Supervisor ID
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="sup-id-pin"
                      type="password"
                      inputMode="numeric"
                      value={idPinInput}
                      onChange={(e) => {
                        setIdPinInput(e.target.value);
                        setIdPinError('');
                      }}
                      placeholder="Password"
                      className="flex-1 min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="submit"
                      className="px-3 min-h-[38px] text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Unlock
                    </button>
                  </div>
                  {idPinError && (
                    <p className="text-[11px] font-medium text-rose-700">{idPinError}</p>
                  )}
                </form>
              )}
            </div>

            {/* Report Date */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="sup-date"
                  className="block text-xs font-medium text-slate-700"
                >
                  Report Date
                </label>
                <button
                  type="button"
                  onClick={() => handleField('date', getTodayIsoDate())}
                  className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                >
                  Set Today
                </button>
              </div>
              <input
                id="sup-date"
                type="date"
                value={supervisor.date}
                onChange={(e) => handleField('date', e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-colors"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              Supervisor Name and ID ({DEFAULT_SUPERVISOR_ID}) are locked (password required to edit).
            </p>
            <button
              type="button"
              onClick={onOpenCertificate}
              className="sm:hidden inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              Digital Signature ID
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
