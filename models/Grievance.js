const mongoose = require("mongoose");

const grievanceSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Form", required: true, index: true },
  tenantName: { type: String, required: true, trim: true },
  tenantPhone: { type: String, default: "", trim: true },
  propertyType: { type: String, enum: ["bed", "room", "shop"], default: "bed" },
  category: { type: String, required: true, enum: ["maintenance", "billing", "safety", "facility", "other"] },
  subject: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 3000 },
  status: { type: String, enum: ["open", "in_progress", "resolved", "closed"], default: "open", index: true },
  adminReply: { type: String, default: "", trim: true, maxlength: 3000 },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "SystemUser", default: null },
  reviewedAt: { type: Date, default: null },
}, { timestamps: true });

grievanceSchema.index({ createdAt: -1 });

module.exports = mongoose.models.Grievance || mongoose.model("Grievance", grievanceSchema);
