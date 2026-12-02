const mongoose = require("mongoose");

const noticeSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  category: { type: String, enum: ["general", "maintenance", "payment", "event", "urgent"], default: "general" },
  priority: { type: String, enum: ["normal", "important", "urgent"], default: "normal" },
  publishedAt: { type: Date, default: Date.now, index: true },
  expiresAt: { type: Date, default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "SystemUser", default: null },
  createdByName: { type: String, default: "Property administrator" },
  isPublished: { type: Boolean, default: true, index: true },
}, { timestamps: true });

noticeSchema.index({ organizationId: 1, isPublished: 1, publishedAt: -1 });

module.exports = mongoose.models.Notice || mongoose.model("Notice", noticeSchema);
