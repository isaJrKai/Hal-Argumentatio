import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_VARIANT_BYTES,
  processHomeServiceMedia,
  type HomeServiceImageClassifier,
  type HomeServiceImageTransformer,
} from '../../src/siteBuilder/mediaPipeline';
import { MediaPipelineError } from '../../src/siteBuilder/mediaPipeline';

const png = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x00,
]);

function adapters(options: {
  trade?: string;
  confidence?: number;
  qualityBytes?: (width: number, quality: number) => number;
  returnedWidth?: number;
} = {}): { transformer: HomeServiceImageTransformer; classifier: HomeServiceImageClassifier } {
  return {
    transformer: {
      probe: async () => ({ width: 1600, height: 900, mimeType: 'image/png' }),
      transform: async ({ width, quality }) => {
        const size = options.qualityBytes?.(width, quality) ?? 80_000;
        return {
          bytes: (() => { const bytes = new Uint8Array(size); bytes.set([0x52,0x49,0x46,0x46,0x00,0x00,0x00,0x00,0x57,0x45,0x42,0x50]); return bytes; })(),
          width: options.returnedWidth ?? width,
          height: Math.round(900 * ((options.returnedWidth ?? width) / 1600)),
          mimeType: 'image/webp',
        };
      },
    },
    classifier: {
      classify: async () => ({
        trade: options.trade ?? 'plumbing',
        confidence: options.confidence ?? 0.95,
        caption: 'A technician clearing a residential drain.',
      }),
    },
  };
}

const input = {
  workspaceId: 'workspace-media',
  profileId: 'profile-media',
  expectedTrade: 'plumbing',
  allowedServices: ['Drain clearing'],
  sourceBytes: png,
  declaredMimeType: 'image/png',
  altText: 'A plumber clearing a blocked residential drain.',
  now: new Date('2026-12-10T00:00:00.000Z'),
};

describe('home-service media pipeline', () => {
  it('produces correctly sized WebP variants below the 180 KB budget', async () => {
    const result = await processHomeServiceMedia(input, adapters());
    expect(result.status).toBe('ready');
    expect(result.sourceWidth).toBe(1600);
    expect(result.sourceHeight).toBe(900);
    expect(result.variants.map((item) => item.width)).toEqual([320, 640, 960, 1280]);
    expect(result.variants.every((item) => item.mimeType === 'image/webp')).toBe(true);
    expect(result.variants.every((item) => item.byteSize <= MAX_IMAGE_VARIANT_BYTES)).toBe(true);
    expect(result.variants.every((item) => item.height === Math.round(900 * item.width / 1600))).toBe(true);
    expect(result.tradeTag).toBe('plumbing');
    expect(result.altText).toBe(input.altText);
  });

  it('rejects uploads whose magic bytes do not match their MIME declaration', async () => {
    await expect(processHomeServiceMedia({
      ...input,
      sourceBytes: new Uint8Array([1, 2, 3, 4]),
    }, adapters())).rejects.toMatchObject({ code: 'MIME_MISMATCH' });
  });

  it('rejects wrong-trade or low-confidence imagery', async () => {
    await expect(processHomeServiceMedia(input, adapters({ trade: 'roofing' })))
      .rejects.toMatchObject({ code: 'WRONG_TRADE_IMAGE' });
    await expect(processHomeServiceMedia(input, adapters({ confidence: 0.6 })))
      .rejects.toMatchObject({ code: 'WRONG_TRADE_IMAGE' });
  });

  it('rejects generic or missing alt text', async () => {
    await expect(processHomeServiceMedia({ ...input, altText: 'Image' }, adapters()))
      .rejects.toMatchObject({ code: 'ALT_TEXT_LENGTH' });
    await expect(processHomeServiceMedia({ ...input, altText: 'Stock photo' }, adapters()))
      .rejects.toMatchObject({ code: 'GENERIC_ALT_TEXT' });
  });

  it('reduces quality until each variant meets the size budget', async () => {
    const qualities: number[] = [];
    const result = await processHomeServiceMedia(input, adapters({
      qualityBytes: (_width, quality) => {
        qualities.push(quality);
        return quality > 62 ? 230_000 : 160_000;
      },
    }));
    expect(result.variants.every((item) => item.quality === 62)).toBe(true);
    expect(qualities).toContain(62);
  });

  it('rejects any variant that cannot meet the image budget', async () => {
    await expect(processHomeServiceMedia(input, adapters({
      qualityBytes: () => 210_000,
    }))).rejects.toMatchObject({ code: 'IMAGE_BUDGET_EXCEEDED' });
  });

  it('rejects a transformer that reports incorrect output dimensions', async () => {
    await expect(processHomeServiceMedia(input, adapters({ returnedWidth: 600 })))
      .rejects.toBeInstanceOf(MediaPipelineError);
  });

  it('creates stable IDs per tenant and source file', async () => {
    const first = await processHomeServiceMedia(input, adapters());
    const second = await processHomeServiceMedia(input, adapters());
    const otherTenant = await processHomeServiceMedia({
      ...input,
      workspaceId: 'workspace-other',
    }, adapters());
    expect(first.id).toBe(second.id);
    expect(first.id).not.toBe(otherTenant.id);
  });
});
