const mongoose = require("mongoose");

const systemAdminPhoneChangeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "SystemUser", required: true, index: true },
    sessionVersion: { type: Number, required: true },
    currentPhone: { type: String, required: true },
    newPhone: { type: String, required: true },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

systemAdminPhoneChangeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports =
  mongoose.models.SystemAdminPhoneChange ||
  mongoose.model("SystemAdminPhoneChange", systemAdminPhoneChangeSchema);
