const { Schema, model } = require('mongoose');

const STATUS = Object.freeze({ DRAFT: 'Draft', READY: 'Ready', STARTED: 'Started', COMPLETED: 'Completed' });

const gameSchema = new Schema({
  organizer: { type: Schema.Types.ObjectId, ref: 'Organizer', required: true, index: true },
  name: { type: String, required: true, trim: true },
  status: { type: String, enum: Object.values(STATUS), default: STATUS.DRAFT },
  startedAt: Date,
  // Short lease that serialises participant changes and game start.
  lockToken: { type: String, default: null },
  lockedUntil: { type: Date, default: null },
}, { timestamps: true });

module.exports = model('Game', gameSchema);
module.exports.STATUS = STATUS;
