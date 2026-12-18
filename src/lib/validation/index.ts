import { z } from 'zod';

/** Accepts RFC-4122 UUIDs as well as seeded/synthetic alphanumeric-hyphen entity IDs. */
export const entityIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{8,64}$/, 'Invalid identifier format');

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(2).max(100),
  role: z.enum(['CLIENT', 'FREELANCER']),
});

export const createProjectSchema = z.object({
  title: z.string().min(5).max(200),
  description: z.string().min(20),
  budget: z.number().positive(),
  skillTags: z.array(z.string().min(1)).min(1),
});

export const submitProposalSchema = z.object({
  projectId: entityIdSchema,
  bidAmount: z.number().positive(),
  coverLetter: z.string().min(20),
});

export const contractActionSchema = z.object({
  action: z.enum([
    'DEPOSIT',
    'START_WORK',
    'SUBMIT_DELIVERABLE',
    'APPROVE_MILESTONE',
    'RELEASE_ESCROW',
    'RAISE_DISPUTE',
  ]),
  contractId: entityIdSchema.nullish().transform((v) => v ?? undefined),
  milestoneId: entityIdSchema.nullish().transform((v) => v ?? undefined),
  amount: z.number().positive().optional(),
  fileName: z.string().min(1).optional(),
  fileUrl: z
    .string()
    .refine(
      (v) => v.startsWith('/api/deliverables/') || z.string().url().safeParse(v).success,
      'Must be a valid URL or deliverable download path'
    )
    .optional(),
  contentType: z.string().max(200).nullish().transform((v) => v ?? undefined),
  fileSize: z.number().nonnegative().max(5_497_558_138_880).nullish().transform((v) => v ?? undefined),
  uploadId: entityIdSchema.nullish().transform((v) => v ?? undefined),
  blobUrl: z
    .string()
    .url()
    .refine((v) => v.startsWith('https://'), 'Blob URL must use HTTPS')
    .nullish()
    .transform((v) => v ?? undefined),
  fileData: z.string().max(4_500_000).nullish().transform((v) => v ?? undefined),
  sha256Checksum: z
    .string()
    .regex(/^[a-f0-9]{64}$/i, 'Must be valid 64-character SHA-256 hexadecimal checksum')
    .optional(),
  submissionNotes: z.string().optional(),
  notes: z.string().optional(),
  reason: z.string().optional(),
});

export const fileDisputeSchema = z.object({
  milestoneId: entityIdSchema,
  reason: z.string().min(15),
});

export const disputeRulingSchema = z.object({
  ruling: z.enum(['RELEASE_TO_FREELANCER', 'REFUND_TO_CLIENT']),
  rulingNotes: z.string().min(20),
});

export const createGigSchema = z.object({
  title: z.string().min(5).max(200),
  description: z.string().min(20),
  category: z.string().min(2),
  tiers: z
    .array(
      z.object({
        name: z.string(),
        price: z.number().positive(),
        deliveryDays: z.number().int().positive(),
        description: z.string(),
      })
    )
    .min(1),
});

export const placeOrderSchema = z.object({
  gigId: entityIdSchema,
  tierName: z.string().min(1),
  amount: z.number().positive(),
});

export const addEvidenceSchema = z.object({
  fileUrl: z.string().url(),
  sha256Checksum: z
    .string()
    .regex(/^[a-f0-9]{64}$/i, 'Must be valid 64-character SHA-256 hexadecimal checksum'),
  description: z.string().min(5),
});
