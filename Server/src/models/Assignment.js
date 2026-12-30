const { Schema, model } = require('mongoose');

// One document per giver. There is deliberately no recipient field: the
// recipient's name and the delivery address exist only inside `sealed`.
const assignmentSchema = new Schema({
  game: { type: Schema.Types.ObjectId, ref: 'Game', required: true },
  giver: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
  sealed: { type: String, required: true, select: false, immutable: true },
  deliveryStatus: { type: String, enum: ['pending', 'sending', 'sent', 'failed'], default: 'pending' },
  attempts: { type: Number, default: 0 },
  claimedAt: Date,
  sentAt: Date,
  errorCode: { type: String, default: null }, // fixed codes only, never raw SMTP text
}, { timestamps: true });

assignmentSchema.index({ game: 1, giver: 1 }, { unique: true });

// Safety net: even an accidental res.json(doc) reveals nothing.
assignmentSchema.set('toJSON', { transform: (_doc, ret) => { delete ret.sealed; return ret; } });

module.exports = model('Assignment', assignmentSchema);
