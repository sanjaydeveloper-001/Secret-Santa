const { Schema, model } = require('mongoose');

const participantSchema = new Schema({
  game: { type: Schema.Types.ObjectId, ref: 'Game', required: true },
  name: { type: String, required: true, trim: true },
  nameKey: { type: String, required: true },
  gender: { type: String, enum: ['Male', 'Female', 'Other'], required: true },
  email: { type: String, required: true, lowercase: true, trim: true },
}, { timestamps: true });

participantSchema.index({ game: 1, email: 1 }, { unique: true });
// Two people called "John" would make a Secret Santa email ambiguous.
participantSchema.index({ game: 1, nameKey: 1 }, { unique: true });

module.exports = model('Participant', participantSchema);
