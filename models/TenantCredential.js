const mongoose = require("mongoose");

const tenantCredentialSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Form", required: true, unique: true, index: true },
  loginId: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  passwordVersion: { type: Number, default: 1 },
}, { timestamps: true });

module.exports = mongoose.models.TenantCredential || mongoose.model("TenantCredential", tenantCredentialSchema);
