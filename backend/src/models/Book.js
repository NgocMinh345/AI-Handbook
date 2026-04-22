// Book model: stores Editor.js JSON in `content` field
const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true },
  content: { type: Object, required: true }, // Editor.js JSON
  coverImage: { type: String }, // URL hoặc base64 của ảnh bìa
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Book', bookSchema);
