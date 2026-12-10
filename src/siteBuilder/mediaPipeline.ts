import { createHash } from 'node:crypto';

export const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_VARIANT_BYTES = 180 * 1024;
export const IMAGE_VARIANT_WIDTHS = [320, 640, 960, 1280] as const;
export const WEBP_QUALITIES = [82, 72, 62, 52, 42] as const;

export class MediaPipelineError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'MediaPipelineError';
    this.code = code;
  }
}

export interface ImageProbe {
  width: number;
  height: number;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface ImageTransformResult {
  bytes: Uint8Array;
  width: number;
  height: number;
  mimeType: 'image/webp';
}

export interface HomeServiceImageTransformer {
  probe(source: Uint8Array): Promise<ImageProbe>;
  transform(input: {
    source: Uint8Array;
    width: number;
    quality: number;
    format: 'webp';
  }): Promise<ImageTransformResult>;
}

export interface TradeImageClassification {
  trade: string;
  confidence: number;
  caption: string;
}

export interface HomeServiceImageClassifier {
  classify(input: {
    source: Uint8Array;
    expectedTrade: string;
    allowedServices: readonly string[];
  }): Promise<TradeImageClassification>;
}

export interface MediaPipelineInput {
  workspaceId: string;
  profileId: string;
  expectedTrade: string;
  allowedServices: readonly string[];
  sourceBytes: Uint8Array;
  declaredMimeType: string;
  altText: string;
  now?: Date;
}

export interface MediaVariant {
  width: number;
  height: number;
  mimeType: 'image/webp';
  byteSize: number;
  sha256: string;
  quality: number;
  bytes: Uint8Array;
}

export interface ProcessedHomeServiceMedia {
  id: string;
  workspaceId: string;
  profileId: string;
  sourceMimeType: ImageProbe['mimeType'];
  sourceByteSize: number;
  sourceWidth: number;
  sourceHeight: number;
  sourceSha256: string;
  altText: string;
  tradeTag: string;
  tradeConfidence: number;
  tradeCaption: string;
  variants: MediaVariant[];
  status: 'ready';
  createdAt: string;
}

const genericAltPatterns = [
  /^image(?: of)?$/i,
  /^photo(?: of)?$/i,
  /^picture(?: of)?$/i,
  /^stock photo$/i,
  /^placeholder$/i,
  /^upload(?:ed)? image$/i,
];

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function identifyMime(bytes: Uint8Array): ImageProbe['mimeType'] | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  ) return 'image/jpeg';

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e &&
    bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a &&
    bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'image/png';

  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) return 'image/webp';

  return null;
}

function normalizeTrade(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function validateAltText(value: string): string {
  const altText = value.trim().replace(/\s+/g, ' ');
  if (altText.length < 10 || altText.length > 125) {
    throw new MediaPipelineError(
      'ALT_TEXT_LENGTH',
      'Meaningful image alt text must be between 10 and 125 characters.'
    );
  }
  if (genericAltPatterns.some((pattern) => pattern.test(altText))) {
    throw new MediaPipelineError(
      'GENERIC_ALT_TEXT',
      'Generic placeholder alt text is not publishable.'
    );
  }
  if (/^(?:lorem ipsum|image\s*\d+|photo\s*\d+)$/i.test(altText)) {
    throw new MediaPipelineError(
      'GENERIC_ALT_TEXT',
      'Placeholder alt text is not publishable.'
    );
  }
  return altText;
}

function variantWidths(sourceWidth: number): number[] {
  const widths = [...IMAGE_VARIANT_WIDTHS.filter((width) => width < sourceWidth)] as number[];
  widths.push(Math.min(sourceWidth, IMAGE_VARIANT_WIDTHS[IMAGE_VARIANT_WIDTHS.length - 1]));
  return [...new Set(widths)].sort((a, b) => a - b);
}

function expectedHeight(sourceWidth: number, sourceHeight: number, width: number): number {
  return Math.max(1, Math.round(sourceHeight * (width / sourceWidth)));
}

function deterministicId(workspaceId: string, sourceHash: string): string {
  return `media_${createHash('sha256').update(`${workspaceId}:${sourceHash}`).digest('hex').slice(0, 28)}`;
}

async function createCompressedVariant(
  transformer: HomeServiceImageTransformer,
  source: Uint8Array,
  sourceWidth: number,
  sourceHeight: number,
  width: number
): Promise<MediaVariant> {
  const height = expectedHeight(sourceWidth, sourceHeight, width);
  let lastSize = 0;

  for (const quality of WEBP_QUALITIES) {
    const result = await transformer.transform({
      source,
      width,
      quality,
      format: 'webp',
    });

    if (
      result.width !== width ||
      result.height !== height ||
      result.mimeType !== 'image/webp' ||
      identifyMime(result.bytes) !== 'image/webp' ||
      result.bytes.length === 0
    ) {
      throw new MediaPipelineError(
        'INVALID_TRANSFORM_OUTPUT',
        'The image transformer returned an invalid format or incorrect dimensions.'
      );
    }

    lastSize = result.bytes.byteLength;
    if (lastSize <= MAX_IMAGE_VARIANT_BYTES) {
      return {
        width: result.width,
        height: result.height,
        mimeType: result.mimeType,
        byteSize: result.bytes.byteLength,
        sha256: sha256(result.bytes),
        quality,
        bytes: result.bytes,
      };
    }
  }

  throw new MediaPipelineError(
    'IMAGE_BUDGET_EXCEEDED',
    `Image variant at ${width}px remains ${lastSize} bytes after compression; limit is ${MAX_IMAGE_VARIANT_BYTES} bytes.`
  );
}

/**
 * Validates an upload, checks its actual trade through an injected classifier,
 * then asks an injected transformer for width-correct WebP variants. No storage
 * or provider side effect occurs here; callers persist the returned manifest.
 * Missing adapters, incorrect tags, or variants over the budget fail closed.
 */
export async function processHomeServiceMedia(
  input: MediaPipelineInput,
  dependencies: {
    transformer: HomeServiceImageTransformer;
    classifier: HomeServiceImageClassifier;
  }
): Promise<ProcessedHomeServiceMedia> {
  if (!input.workspaceId.trim() || !input.profileId.trim()) {
    throw new MediaPipelineError('TENANT_CONTEXT_REQUIRED', 'Workspace and profile IDs are required.');
  }
  if (!(input.sourceBytes instanceof Uint8Array) || input.sourceBytes.byteLength === 0) {
    throw new MediaPipelineError('EMPTY_IMAGE', 'A non-empty image upload is required.');
  }
  if (input.sourceBytes.byteLength > MAX_SOURCE_BYTES) {
    throw new MediaPipelineError('SOURCE_TOO_LARGE', 'The source image exceeds the 10 MB upload limit.');
  }
  if (!input.expectedTrade.trim()) {
    throw new MediaPipelineError('TRADE_REQUIRED', 'A verified business trade is required for image matching.');
  }
  const altText = validateAltText(input.altText);
  const actualMime = identifyMime(input.sourceBytes);
  if (!actualMime || actualMime !== input.declaredMimeType) {
    throw new MediaPipelineError(
      'MIME_MISMATCH',
      'The uploaded file signature does not match its declared JPEG, PNG or WebP image type.'
    );
  }

  const probe = await dependencies.transformer.probe(input.sourceBytes);
  if (
    probe.mimeType !== actualMime ||
    !Number.isInteger(probe.width) ||
    !Number.isInteger(probe.height) ||
    probe.width < 1 || probe.height < 1 ||
    probe.width > 12000 || probe.height > 12000
  ) {
    throw new MediaPipelineError('INVALID_IMAGE_METADATA', 'Image dimensions or actual format are invalid.');
  }

  const classification = await dependencies.classifier.classify({
    source: input.sourceBytes,
    expectedTrade: input.expectedTrade,
    allowedServices: input.allowedServices,
  });
  if (
    normalizeTrade(classification.trade) !== normalizeTrade(input.expectedTrade) ||
    !Number.isFinite(classification.confidence) ||
    classification.confidence < 0.85 ||
    classification.confidence > 1 ||
    classification.caption.trim().length < 10
  ) {
    throw new MediaPipelineError(
      'WRONG_TRADE_IMAGE',
      'Image could not be confidently matched to the contractor trade. Keep it out of the site.'
    );
  }

  const variants: MediaVariant[] = [];
  for (const width of variantWidths(probe.width)) {
    variants.push(await createCompressedVariant(
      dependencies.transformer,
      input.sourceBytes,
      probe.width,
      probe.height,
      width
    ));
  }
  if (variants.length === 0) {
    throw new MediaPipelineError('NO_IMAGE_VARIANTS', 'No valid image variant was produced.');
  }

  const sourceHash = sha256(input.sourceBytes);
  return {
    id: deterministicId(input.workspaceId, sourceHash),
    workspaceId: input.workspaceId,
    profileId: input.profileId,
    sourceMimeType: actualMime,
    sourceByteSize: input.sourceBytes.byteLength,
    sourceWidth: probe.width,
    sourceHeight: probe.height,
    sourceSha256: sourceHash,
    altText,
    tradeTag: normalizeTrade(classification.trade),
    tradeConfidence: classification.confidence,
    tradeCaption: classification.caption.trim(),
    variants,
    status: 'ready',
    createdAt: (input.now || new Date()).toISOString(),
  };
}
