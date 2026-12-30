const { Schema, model } = require('mongoose');

module.exports = model('Organizer', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
}, { timestamps: true }));
