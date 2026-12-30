const { z } = require('zod');

const MAX_PARTICIPANTS = 500;

const name = z.string().trim().min(1).max(80)
  .regex(/^[\p{L}\p{M}\p{N} .'’-]+$/u, 'Use letters, numbers, spaces, dots, hyphens or apostrophes');
const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Invalid email address'));
const password = z.string().min(10).refine((p) => Buffer.byteLength(p) <= 72, 'Password is too long');
const participant = z.strictObject({ name, email, gender: z.enum(['Male', 'Female', 'Other']) });
const list = z.array(participant).min(1).max(MAX_PARTICIPANTS);

module.exports = {
  MAX_PARTICIPANTS,
  register: z.strictObject({ name, email, password }),
  login: z.strictObject({ email, password: z.string().min(1).max(200) }),
  game: z.strictObject({ name: z.string().trim().min(1).max(100) }),
  participant,
  participantList: list,
  participantPatch: participant.partial().refine((o) => Object.keys(o).length > 0, 'Nothing to update'),
};
