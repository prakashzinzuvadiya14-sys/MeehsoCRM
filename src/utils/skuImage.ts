import type {
  ImageDimensionBox,
  ImageFitMode,
  ScreenSizeBreakpoint,
  SkuImageConfig,
} from '../types/crm';

export const SKU_IMAGE_MAX_DATA_URL_LENGTH = 160_000;

export const SCREEN_DIMENSION_LIMITS: Record<
  ScreenSizeBreakpoint,
  { min: number; maxWidth: number; maxHeight: number; label: string; viewportHint: string }
> = {
  desktop: {
    min: 32,
    maxWidth: 360,
    maxHeight: 360,
    label: 'Desktop',
    viewportHint: '≥ 1024px',
  },
  tablet: {
    min: 32,
    maxWidth: 320,
    maxHeight: 320,
    label: 'Tablet',
    viewportHint: '768px – 1023px',
  },
  mobile: {
    min: 32,
    maxWidth: 280,
    maxHeight: 280,
    label: 'Mobile',
    viewportHint: '< 768px',
  },
};

export const DEFAULT_SKU_IMAGE_DIMENSIONS: Record<ScreenSizeBreakpoint, ImageDimensionBox> = {
  desktop: { width: 72, height: 72 },
  tablet: { width: 64, height: 64 },
  mobile: { width: 84, height: 84 },
};

export const SKU_IMAGE_PRESETS: {
  id: string;
  label: string;
  width: number;
  height: number;
}[] = [
  { id: 'compact', label: '56 × 56', width: 56, height: 56 },
  { id: 'standard', label: '80 × 80', width: 80, height: 80 },
  { id: 'portrait', label: '110 × 140', width: 110, height: 140 },
  { id: 'wide', label: '140 × 100', width: 140, height: 100 },
];

const DATA_IMAGE_REGEX = /^data:image\/(webp|jpeg|png|gif);base64,[A-Za-z0-9+/=]+$/;

export function validateImageDataUrl(dataUrl: string): boolean {
  if (typeof dataUrl !== 'string') return false;
  const trimmed = dataUrl.trim();
  if (trimmed.length === 0 || trimmed.length > SKU_IMAGE_MAX_DATA_URL_LENGTH) {
    return false;
  }
  return DATA_IMAGE_REGEX.test(trimmed);
}

export function clampImageDimension(
  value: number,
  axis: 'width' | 'height',
  breakpoint: ScreenSizeBreakpoint
): number {
  const limits = SCREEN_DIMENSION_LIMITS[breakpoint];
  const max = axis === 'width' ? limits.maxWidth : limits.maxHeight;
  if (!Number.isFinite(value)) {
    return DEFAULT_SKU_IMAGE_DIMENSIONS[breakpoint][axis];
  }
  return Math.min(max, Math.max(limits.min, Math.round(value)));
}

export function clampDimensionBox(
  box: Partial<ImageDimensionBox> | undefined,
  breakpoint: ScreenSizeBreakpoint
): ImageDimensionBox {
  const fallback = DEFAULT_SKU_IMAGE_DIMENSIONS[breakpoint];
  return {
    width: clampImageDimension(box?.width ?? fallback.width, 'width', breakpoint),
    height: clampImageDimension(box?.height ?? fallback.height, 'height', breakpoint),
  };
}

export function normalizeSkuImageConfig(
  sku: string,
  partial?: Partial<SkuImageConfig> | null
): SkuImageConfig {
  const fit: ImageFitMode = partial?.objectFit === 'contain' ? 'contain' : 'cover';
  const rawUrl = typeof partial?.imageDataUrl === 'string' ? partial.imageDataUrl.trim() : '';
  return {
    sku: String(sku ?? '').trim() || 'SKU',
    imageDataUrl: validateImageDataUrl(rawUrl) ? rawUrl : '',
    objectFit: fit,
    desktop: clampDimensionBox(partial?.desktop, 'desktop'),
    tablet: clampDimensionBox(partial?.tablet, 'tablet'),
    mobile: clampDimensionBox(partial?.mobile, 'mobile'),
    updatedAt: partial?.updatedAt,
  };
}

export function scaleHeightForWidth(
  nextWidth: number,
  aspectRatio: number,
  breakpoint: ScreenSizeBreakpoint
): ImageDimensionBox {
  const clampedW = clampImageDimension(nextWidth, 'width', breakpoint);
  const safeRatio = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1;
  const rawHeight = clampedW / safeRatio;
  return {
    width: clampedW,
    height: clampImageDimension(rawHeight, 'height', breakpoint),
  };
}

export function scaleWidthForHeight(
  nextHeight: number,
  aspectRatio: number,
  breakpoint: ScreenSizeBreakpoint
): ImageDimensionBox {
  const clampedH = clampImageDimension(nextHeight, 'height', breakpoint);
  const safeRatio = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1;
  const rawWidth = clampedH * safeRatio;
  return {
    width: clampImageDimension(rawWidth, 'width', breakpoint),
    height: clampedH,
  };
}

export function buildResponsiveImageVars(config: SkuImageConfig): Record<string, string> {
  return {
    '--sku-w-sm': `${config.mobile.width}px`,
    '--sku-h-sm': `${config.mobile.height}px`,
    '--sku-w-md': `${config.tablet.width}px`,
    '--sku-h-md': `${config.tablet.height}px`,
    '--sku-w-lg': `${config.desktop.width}px`,
    '--sku-h-lg': `${config.desktop.height}px`,
  };
}

export function estimateDataUrlKilobytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return 0;
  const base64Len = dataUrl.length - commaIdx - 1;
  const bytes = Math.floor((base64Len * 3) / 4);
  return Math.max(1, Math.round(bytes / 1024));
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image file.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the uploaded file.'));
    reader.readAsDataURL(file);
  });
}

export async function compressProductImageFile(
  file: File
): Promise<{ dataUrl: string; naturalWidth: number; naturalHeight: number }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload a valid PNG, JPG, or WebP product image.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image file is larger than 15 MB. Please choose a smaller image.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);
  const naturalWidth = img.naturalWidth || 400;
  const naturalHeight = img.naturalHeight || 400;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }

  const maxSideAttempts = [480, 380, 300];
  const qualityAttempts = [0.84, 0.72, 0.58];
  const formats: ('image/webp' | 'image/jpeg')[] = ['image/webp', 'image/jpeg'];

  for (const maxSide of maxSideAttempts) {
    const scale = Math.min(1, maxSide / Math.max(naturalWidth, naturalHeight));
    const targetW = Math.max(1, Math.round(naturalWidth * scale));
    const targetH = Math.max(1, Math.round(naturalHeight * scale));
    canvas.width = targetW;
    canvas.height = targetH;

    // White backdrop ensures PNG transparency converts cleanly for JPEG fallback
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const mime of formats) {
      for (const quality of qualityAttempts) {
        const candidate = canvas.toDataURL(mime, quality);
        if (validateImageDataUrl(candidate) && candidate.length <= SKU_IMAGE_MAX_DATA_URL_LENGTH - 5000) {
          return { dataUrl: candidate, naturalWidth, naturalHeight };
        }
      }
    }
  }

  throw new Error('Could not optimize this image under the storage limit. Try a simpler JPG or PNG.');
}
