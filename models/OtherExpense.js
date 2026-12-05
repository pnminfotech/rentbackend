const mongoose = require('mongoose');

const otherExpenseSchema = new mongoose.Schema({
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
    default: null,
    index: true,
  },
  roomNo: { type: String, default: "" },
  propertyType: {
    type: String,
    enum: ["bed", "room", "shop"],
    default: "bed",
  },
  buildingName: { type: String, default: "" },
  scopeType: {
    type: String,
    enum: ["hostel", "room", "shop"],
    default: "hostel",
  },
  scopeName: { type: String, default: "" },
    mainAmount: {
    type: Number,
    required: true,
  },
  paidAmount: { type: Number, min: 0 },
  paymentHistory: [{
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true },
    note: { type: String, default: "" },
  }],
  paymentDetails: {
    payeeName: { type: String, default: "", trim: true },
    contactNumber: { type: String, default: "", trim: true },
    upiId: { type: String, default: "", trim: true },
    bankName: { type: String, default: "", trim: true },
    accountName: { type: String, default: "", trim: true },
    accountNumber: { type: String, default: "", trim: true },
    ifscCode: { type: String, default: "", trim: true },
    qrCodeData: { type: String, default: "" },
  },
  expenses: {
    type: [String],
    required: true,
  },
  date: {
    type: Date,
    required: true,
  },
   status: {
    type: String,
    enum: ['paid', 'partial', 'pending'],
    default: 'pending'
  },
  createdByName: { type: String, default: "" },
  updatedByName: { type: String, default: "" },
}, {
  timestamps: true
});

otherExpenseSchema.index({ organizationId: 1, date: -1 });

module.exports = mongoose.model('OtherExpense', otherExpenseSchema);
