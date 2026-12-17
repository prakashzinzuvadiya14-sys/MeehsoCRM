import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ImagePlus,
  Lock,
  Monitor,
  RotateCcw,
  Smartphone,
  Tablet,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type { ImageFitMode, ScreenSizeBreakpoint, SkuImageConfig } from '../types/crm';
import {
  clampImageDimension,
  compressProductImageFile,
  DEFAULT_SKU_IMAGE_DIMENSIONS,
  estimateDataUrlKilobytes,
  normalizeSkuImageConfig,
  scaleHeightForWidth,
  scaleWidthForHeight,
  SCREEN_DIMENSION_LIMITS,
  SKU_IMAGE_PRESETS,
} from '../utils/skuImage';

interface SkuImageModalProps {
  sku: string;
  productName: string;
  initialConfig?: SkuImageConfig;
  onClose: () => void;
  onSave: (config: SkuImageConfig) => Promise<void> | void;
  onRemove: (sku: string) => Promise<void> | void;
}

const SCREEN_TABS: {
  id: ScreenSizeBreakpoint;
  label: string;
  viewportHint: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'desktop',
    label: 'Desktop',
    viewportHint: '≥ 1024px',
    icon: <Monitor className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  {
    id: 'tablet',
    label: 'Tablet',
    viewportHint: '768–1023px',
    icon: <Tablet className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  {
    id: 'mobile',
    label: 'Mobile',
    viewportHint: '< 768px',
    icon: <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />,
  },
];

export const SkuImageModal: React.FC<SkuImageModalProps> = ({
  sku,
  productName,
  initialConfig,
  onClose,
  onSave,
  onRemove,
}) => {
  const titleId = useId();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [draft, setDraft] = useState<SkuImageConfig>(() =>
    normalizeSkuImageConfig(sku, initialConfig)
  );
  const [activeScreen, setActiveScreen] = useState<ScreenSizeBreakpoint>('desktop');
  const [lockAspect, setLockAspect] = useState<boolean>(false);
  const [naturalAspect, setNaturalAspect] = useState<number>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSaving, onClose]);

  const activeBox = draft[activeScreen];
  const limits = SCREEN_DIMENSION_LIMITS[activeScreen];

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setIsProcessingImage(true);
    try {
      const { dataUrl, naturalWidth, naturalHeight } = await compressProductImageFile(file);
      const ratio = naturalHeight > 0 ? naturalWidth / naturalHeight : 1;
      setNaturalAspect(ratio);
      setDraft((prev) => ({
        ...prev,
        imageDataUrl: dataUrl,
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process selected image.');
    } finally {
      setIsProcessingImage(false);
    }
  };

  const updateDimension = (axis: 'width' | 'height', rawValue: number) => {
    setDraft((prev) => {
      const current = prev[activeScreen];
      const currentRatio =
        naturalAspect > 0
          ? naturalAspect
          : current.height > 0
            ? current.width / current.height
            : 1;

      if (lockAspect) {
        const nextBox =
          axis === 'width'
            ? scaleHeightForWidth(rawValue, currentRatio, activeScreen)
            : scaleWidthForHeight(rawValue, currentRatio, activeScreen);
        return { ...prev, [activeScreen]: nextBox };
      }

      const clamped = clampImageDimension(rawValue, axis, activeScreen);
      return {
        ...prev,
        [activeScreen]: {
          ...current,
          [axis]: clamped,
        },
      };
    });
  };

  const applyPreset = (width: number, height: number) => {
    setDraft((prev) => ({
      ...prev,
      [activeScreen]: {
        width: clampImageDimension(width, 'width', activeScreen),
        height: clampImageDimension(height, 'height', activeScreen),
      },
    }));
  };

  const copyActiveToAllScreens = () => {
    const source = draft[activeScreen];
    setDraft((prev) => ({
      ...prev,
      desktop: {
        width: clampImageDimension(source.width, 'width', 'desktop'),
        height: clampImageDimension(source.height, 'height', 'desktop'),
      },
      tablet: {
        width: clampImageDimension(source.width, 'width', 'tablet'),
        height: clampImageDimension(source.height, 'height', 'tablet'),
      },
      mobile: {
        width: clampImageDimension(source.width, 'width', 'mobile'),
        height: clampImageDimension(source.height, 'height', 'mobile'),
      },
    }));
  };

  const resetDefaultDimensions = () => {
    setDraft((prev) => ({
      ...prev,
      objectFit: 'cover',
      desktop: { ...DEFAULT_SKU_IMAGE_DIMENSIONS.desktop },
      tablet: { ...DEFAULT_SKU_IMAGE_DIMENSIONS.tablet },
      mobile: { ...DEFAULT_SKU_IMAGE_DIMENSIONS.mobile },
    }));
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.imageDataUrl) {
      setErrorMsg('Please upload a product image before saving.');
      return;
    }
    setErrorMsg(null);
    setIsSaving(true);
    try {
      await onSave(normalizeSkuImageConfig(sku, draft));
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save SKU image.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveImage = async () => {
    setErrorMsg(null);
    setIsSaving(true);
    try {
      if (initialConfig?.imageDataUrl) {
        await onRemove(sku);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove SKU image.');
    } finally {
      setIsSaving(false);
    }
  };

  const setFitMode = (fit: ImageFitMode) => {
    setDraft((prev) => ({ ...prev, objectFit: fit }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 sticky top-0 bg-white z-10">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-slate-900 truncate">
              Product Image &amp; Screen Size — <span className="font-mono">{sku}</span>
            </h2>
            <p className="text-xs text-slate-500 truncate mt-0.5">{productName}</p>
          </div>
          <button
            type="button"
            aria-label="Close product image editor"
            disabled={isSaving}
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveSubmit} className="p-5 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Image Upload + Live Screen Preview */}
            <div className="lg:col-span-6 space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFile(e.dataTransfer.files?.[0]);
                }}
                className={`border border-dashed rounded-xl p-4 text-center transition-colors ${
                  isDragging
                    ? 'border-[#8B1E5C] bg-[#8B1E5C]/5'
                    : 'border-slate-300 bg-[#F8F9FA]'
                }`}
              >
                <input
                  id={fileInputId}
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  aria-label={`Upload product photo for ${sku}`}
                  onChange={(e) => {
                    void handleFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />

                <div className="flex flex-col items-center gap-2">
                  <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-[#8B1E5C] flex items-center justify-center">
                    <Upload className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="text-xs text-slate-700 font-medium">
                    {isProcessingImage
                      ? 'Optimizing product photo...'
                      : draft.imageDataUrl
                        ? 'Replace uploaded product image'
                        : 'Upload product photo (JPG, PNG, WebP)'}
                  </div>
                  <button
                    type="button"
                    disabled={isProcessingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#8B1E5C] hover:bg-[#73174B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{draft.imageDataUrl ? 'Choose Different Image' : 'Select Image'}</span>
                  </button>
                  {draft.imageDataUrl && (
                    <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Synced size: {estimateDataUrlKilobytes(draft.imageDataUrl)} KB
                    </span>
                  )}
                </div>
              </div>

              {/* Live Size Preview Frame */}
              <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700">
                    {SCREEN_DIMENSION_LIMITS[activeScreen].label} Preview ({limits.viewportHint})
                  </span>
                  <span className="font-mono tabular-nums text-slate-600">
                    {activeBox.width} × {activeBox.height} px
                  </span>
                </div>

                <div className="min-h-[210px] max-h-[390px] overflow-auto bg-white border border-slate-200 rounded-lg p-4 flex items-center justify-center">
                  {draft.imageDataUrl ? (
                    <div
                      style={{
                        width: `${activeBox.width}px`,
                        height: `${activeBox.height}px`,
                      }}
                      className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 shrink-0 transition-[width,height] duration-150"
                    >
                      <img
                        src={draft.imageDataUrl}
                        alt={`${sku} preview`}
                        referrerPolicy="no-referrer"
                        onLoad={(e) => {
                          const el = e.currentTarget;
                          if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                            setNaturalAspect(el.naturalWidth / el.naturalHeight);
                          }
                        }}
                        className={`w-full h-full ${
                          draft.objectFit === 'contain' ? 'object-contain' : 'object-cover'
                        }`}
                      />
                    </div>
                  ) : (
                    <div
                      style={{
                        width: `${activeBox.width}px`,
                        height: `${activeBox.height}px`,
                      }}
                      className="border border-dashed border-slate-300 rounded-lg bg-slate-50 flex flex-col items-center justify-center text-slate-400 text-[11px] font-mono tabular-nums shrink-0"
                    >
                      <span>{activeBox.width}×{activeBox.height}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Screen-Size Breakpoint Width/Height Adjuster */}
            <div className="lg:col-span-6 space-y-4">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-800">
                  1. Select Screen Size
                </span>
                <div
                  role="tablist"
                  aria-label="Screen size selector"
                  className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
                >
                  {SCREEN_TABS.map((tab) => {
                    const isActive = activeScreen === tab.id;
                    const dims = draft[tab.id];
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveScreen(tab.id)}
                        className={`px-2.5 py-2 rounded-md text-left transition-colors ${
                          isActive
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          {tab.icon}
                          <span>{tab.label}</span>
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {dims.width}×{dims.height}px
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Width & Height Controls */}
              <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    2. Adjust {SCREEN_DIMENSION_LIMITS[activeScreen].label} Width &amp; Height
                  </span>
                  <button
                    type="button"
                    aria-pressed={lockAspect}
                    onClick={() => setLockAspect((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                      lockAspect
                        ? 'bg-[#8B1E5C]/10 border-[#8B1E5C]/30 text-[#8B1E5C]'
                        : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lockAspect ? (
                      <Lock className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Unlock className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span>{lockAspect ? 'Ratio Locked' : 'Free Ratio'}</span>
                  </button>
                </div>

                {/* Width Slider + Numeric Input */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="sku-img-width"
                      className="text-xs font-medium text-slate-700"
                    >
                      Width ({limits.label})
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        id="sku-img-width"
                        type="number"
                        min={limits.min}
                        max={limits.maxWidth}
                        value={activeBox.width}
                        onChange={(e) => updateDimension('width', Number(e.target.value))}
                        className="w-16 px-2 py-1 text-right font-mono tabular-nums text-xs bg-white border border-slate-300 rounded-md text-slate-900"
                      />
                      <span className="text-[11px] text-slate-500">px</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label={`${limits.label} image width slider`}
                    min={limits.min}
                    max={limits.maxWidth}
                    value={activeBox.width}
                    onChange={(e) => updateDimension('width', Number(e.target.value))}
                    className="w-full accent-[#8B1E5C]"
                  />
                </div>

                {/* Height Slider + Numeric Input */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="sku-img-height"
                      className="text-xs font-medium text-slate-700"
                    >
                      Height ({limits.label})
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        id="sku-img-height"
                        type="number"
                        min={limits.min}
                        max={limits.maxHeight}
                        value={activeBox.height}
                        onChange={(e) => updateDimension('height', Number(e.target.value))}
                        className="w-16 px-2 py-1 text-right font-mono tabular-nums text-xs bg-white border border-slate-300 rounded-md text-slate-900"
                      />
                      <span className="text-[11px] text-slate-500">px</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label={`${limits.label} image height slider`}
                    min={limits.min}
                    max={limits.maxHeight}
                    value={activeBox.height}
                    onChange={(e) => updateDimension('height', Number(e.target.value))}
                    className="w-full accent-[#8B1E5C]"
                  />
                </div>

                {/* Quick Size Presets */}
                <div className="space-y-1.5 pt-1">
                  <span className="block text-[11px] font-medium text-slate-500">
                    Quick Size Presets
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {SKU_IMAGE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset.width, preset.height)}
                        className="px-2.5 py-1 text-[11px] font-mono tabular-nums text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Fit Mode & Sync Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700">Image Fit</span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                    {(['cover', 'contain'] as ImageFitMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setFitMode(mode)}
                        className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                          draft.objectFit === mode
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {mode === 'cover' ? 'Cover' : 'Contain'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700">Quick Actions</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={copyActiveToAllScreens}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>All Screens</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetDefaultDimensions}
                      aria-label="Reset image sizes to defaults"
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
            <div>
              {initialConfig?.imageDataUrl && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleRemoveImage()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Remove Image</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving || isProcessingImage || !draft.imageDataUrl}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8B1E5C] hover:bg-[#73174B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSaving ? 'Saving...' : 'Save Image & Sizes'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
