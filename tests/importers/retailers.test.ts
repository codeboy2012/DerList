import { describe, expect, it } from 'vitest';
import { EtsyImporter } from '@/lib/importers/etsy';
import { IkeaImporter } from '@/lib/importers/ikea';
import { MicroCenterImporter } from '@/lib/importers/micro-center';
import { TargetImporter } from '@/lib/importers/target';
import type { Importer } from '@/lib/importers/types';
import { WalmartImporter } from '@/lib/importers/walmart';

interface RetailerCase {
  importer: Importer;
  good: string[];
  bad: string[];
}

const cases: RetailerCase[] = [
  {
    importer: WalmartImporter,
    good: ['https://www.walmart.com/ip/123456789', 'https://walmart.ca/en/ip/example/1'],
    bad: ['https://walmart.com.evil.test/ip/123456789', 'https://www.target.com/p/example/-/A-1'],
  },
  {
    importer: TargetImporter,
    good: ['https://www.target.com/p/example/-/A-12345'],
    bad: ['https://target.com.evil.test/p/example/-/A-12345', 'https://www.walmart.com/ip/1'],
  },
  {
    importer: EtsyImporter,
    good: ['https://www.etsy.com/listing/123456789/example'],
    bad: ['https://etsy.com.evil.test/listing/123456789/example', 'https://www.ikea.com/us/en/p/1'],
  },
  {
    importer: IkeaImporter,
    good: ['https://www.ikea.com/us/en/p/example-12345678/', 'https://ikea.com/de/de/p/1'],
    bad: ['https://ikea.com.evil.test/us/en/p/example-12345678/', 'https://www.etsy.com/listing/1'],
  },
  {
    importer: MicroCenterImporter,
    good: ['https://www.microcenter.com/product/123456/example'],
    bad: ['https://microcenter.com.evil.test/product/123456/example', 'https://www.target.com/p/1'],
  },
];

describe.each(cases)('$importer.name detection', ({ importer, good, bad }) => {
  it.each(good)('matches %s', (url) => {
    expect(importer.detect(url)).toEqual({ match: true, confidence: 90 });
  });

  it.each(bad)('rejects %s', (url) => {
    expect(importer.detect(url)).toEqual({ match: false, confidence: 0 });
  });
});
