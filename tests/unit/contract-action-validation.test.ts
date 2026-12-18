import { describe, it, expect } from 'vitest';
import { contractActionSchema } from '@/lib/validation';

describe('contractActionSchema', () => {
  it('accepts DEPOSIT when milestoneId is omitted or null', () => {
    expect(contractActionSchema.parse({ action: 'DEPOSIT' })).toEqual({
      action: 'DEPOSIT',
    });

    expect(
      contractActionSchema.parse({ action: 'DEPOSIT', milestoneId: null, contractId: null })
    ).toEqual({
      action: 'DEPOSIT',
      milestoneId: undefined,
      contractId: undefined,
    });
  });

  it('rejects malformed non-null milestoneId values', () => {
    expect(() =>
      contractActionSchema.parse({ action: 'START_WORK', milestoneId: 'bad' })
    ).toThrow();
  });

  it('accepts SUBMIT_DELIVERABLE with URL-encoded filenames and 64-char SHA-256 hash', () => {
    const parsed = contractActionSchema.parse({
      action: 'SUBMIT_DELIVERABLE',
      milestoneId: 'm1000000-0000-4000-8000-000000000001',
      fileName: 'final report v2.zip',
      fileUrl: `https://storage.escrow.local/deliverables/m1000000-0000-4000-8000-000000000001/${encodeURIComponent('final report v2.zip')}`,
      sha256Checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    });
    expect(parsed.fileName).toBe('final report v2.zip');
  });
});
