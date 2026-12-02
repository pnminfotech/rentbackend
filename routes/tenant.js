// // routes/tenantRoutes.js
// const express = require('express');
// const router = express.Router();
// const jwt = require('jsonwebtoken');
// const QRCode = require('qrcode');

// const Form = require('../models/formModels');
// const OtpSession = require('../models/OtpSession');
// const authTenant = require('../middleware/tenantAuth');
// const { docsUpload, avatarUpload, ekycUpload } = require('../lib/upload');
// const Payment = require('../models/Payment');

// // Debug ping (optional)
// router.get('/auth/ping', (req, res) => res.json({ ok: true, at: '/api/tenant/auth/ping' }));

// // ---------- AUTH (OTP) ----------
// router.post('/auth/request-otp', async (req, res) => {
//   const { phone } = req.body;
//   if (!phone) return res.status(400).json({ message: "phone required" });

//   const code = process.env.NODE_ENV === 'production'
//     ? String(Math.floor(100000 + Math.random() * 900000))
//     : '123456';

//   await OtpSession.deleteMany({ phone });
//   await OtpSession.create({ phone, code, expiresAt: new Date(Date.now() + 5 * 60 * 1000) });

//   res.json({ ok: true, devCode: process.env.NODE_ENV === 'production' ? undefined : code });
// });

// router.post('/auth/verify', async (req, res) => {
//   const { phone, code } = req.body;
//   if (!phone || !code) return res.status(400).json({ message: "phone & code required" });

//   const sess = await OtpSession.findOne({ phone, code });
//   if (!sess || new Date(sess.expiresAt) < new Date()) {
//     return res.status(400).json({ message: "Invalid/expired code" });
//   }

//   const me = await Form.findOne({ phoneNo: Number(phone) });
//   if (!me) return res.status(404).json({ message: "Tenant not found" });

//   await OtpSession.deleteMany({ phone });

//   // inside POST /auth/verify
// const token = jwt.sign(
//   { id: me._id.toString() },   // role not required since middleware doesn’t check it
//   'dev_secret',                // <— MUST MATCH middleware
//   { expiresIn: '30d' }
// );
// //
//   res.json({ token });
// });

// // ---------- ME ----------
// router.get('/me', authTenant, async (req, res) => res.json(req.tenant));

// // ---------- PROFILE ----------
// router.put('/profile', authTenant, async (req, res) => {
//   const up = {};
//   ['name','email','address','companyAddress','emergencyContact','dob'].forEach(k => {
//     if (req.body[k] != null) up[k] = req.body[k];
//   });
//   Object.assign(req.tenant, up);
//   await req.tenant.save();
//   res.json(req.tenant);
// });

// router.post('/profile/avatar', authTenant, avatarUpload.single('avatar'), async (req, res) => {
//   if (!req.file) return res.status(400).json({ message: "no file" });
//   const url = `/uploads/avatars/${req.file.filename}`;
//   req.tenant.avatarUrl = url;
//   await req.tenant.save();
//   res.json({ avatarUrl: url });
// });

// // ---------- DOCS ----------
// router.post('/docs', authTenant, docsUpload.array('documents'), async (req, res) => {
//   const files = req.files || [];
//   const mapped = files.map((f) => ({
//     fileName: f.originalname,
//     url: `/uploads/docs/${f.filename}`,
//     contentType: f.mimetype,
//     size: f.size,
//     relation: "Self",
//   }));
//   req.tenant.documents = [...(req.tenant.documents || []), ...mapped];
//   await req.tenant.save();
//   res.json({ ok: true, added: mapped.length });
// });

// // ---------- RENTS ----------
// router.get('/rents', authTenant, async (req, res) => {
//   const t = req.tenant;
//   const now = new Date();
//   const y = now.getFullYear();
//   const paidSet = new Set(
//     (t.rents || [])
//       .filter(r => r?.date && Number(r.rentAmount) > 0)
//       .map(r => { const d = new Date(r.date); return `${d.getFullYear()}-${d.getMonth()}`; })
//   );

//  // start counting from the later of: Jan 1st this year OR month after joining
//  const base = Number(t.baseRent || 0);
//  let totalDue = 0;
//  const join = t.joiningDate ? new Date(t.joiningDate) : null;
//  const startOfYear = new Date(y, 0, 1);
//  // month after joining
//  const startAfterJoin = join ? new Date(join.getFullYear(), join.getMonth() + 1, 1) : startOfYear;
//  const start = startAfterJoin > startOfYear ? startAfterJoin : startOfYear;

//  const cursor = new Date(start);
//  while (cursor.getFullYear() === y && cursor <= now) {
//    const key = `${cursor.getFullYear()}-${cursor.getMonth()}`;
//    if (!paidSet.has(key)) totalDue += base;
//    cursor.setMonth(cursor.getMonth() + 1);
//  }
//   res.json({ currentYear: y, totalDue, rents: t.rents || [] });
// });

// // ---------- LEAVE ----------
// router.post('/leave', authTenant, async (req, res) => {
//   const { leaveDate } = req.body;
//   if (!leaveDate) return res.status(400).json({ message: "leaveDate required" });
//   req.tenant.leaveRequestDate = new Date(leaveDate);
//   await req.tenant.save();
//   res.json({ ok: true, leaveRequestDate: req.tenant.leaveRequestDate });
// });

// // ---------- ANNOUNCEMENTS ----------
// router.get('/announcements', authTenant, async (_req, res) => {
//   res.json([]); // replace with real announcements
// });

// // ---------- eKYC ----------
// router.get('/ekyc', authTenant, async (req, res) => res.json(req.tenant.ekyc || { status: "not_started" }));

// router.post('/ekyc', authTenant, ekycUpload.fields([
//   { name: 'docs', maxCount: 10 },
//   { name: 'selfie', maxCount: 1 },
// ]), async (req, res) => {
//   const { aadhaarLast4, panLast4 } = req.body;
//   const docs = (req.files?.docs || []).map(f => ({
//     fileName: f.originalname,
//     url: `/uploads/ekyc/${f.filename}`,
//     contentType: f.mimetype,
//     size: f.size,
//     relation: "Self",
//   }));
//   const selfie = (req.files?.selfie || [])[0];
//   const selfieUrl = selfie ? `/uploads/ekyc/${selfie.filename}` : undefined;

//   req.tenant.ekyc = {
//     ...(req.tenant.ekyc || {}),
//     status: "pending",
//     aadhaarLast4,
//     panLast4,
//     selfieUrl: selfieUrl || req.tenant.ekyc?.selfieUrl,
//     docs: [ ...(req.tenant.ekyc?.docs || []), ...docs ],
//   };
//   await req.tenant.save();
//   res.json({ ok: true, ekyc: req.tenant.ekyc });
// });

// // ---------- UPI ----------
// router.get('/upi-qr', async (req, res) => {
//   const amount = Number(req.query.amount || 0);
//   const note = String(req.query.note || 'Rent');
//   const payeeVPA  = process.env.UPI_VPA  || 'demo@upi';
//   const payeeName = process.env.UPI_NAME || 'Hostel Owner';
//   const url = `upi://pay?pa=${encodeURIComponent(payeeVPA)}&pn=${encodeURIComponent(payeeName)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
//   try {
//     const svg = await QRCode.toString(url, { type: 'svg', margin: 1, width: 256 });
//     res.setHeader('Content-Type','image/svg+xml'); res.send(svg);
//   } catch { res.status(500).send('QR error'); }
// });

// router.get('/upi-intent', (req, res) => {
//   const amount = Number(req.query.amount || 0);
//   const note = String(req.query.note || 'Rent');
//   const payeeVPA  = process.env.UPI_VPA  || 'demo@upi';
//   const payeeName = process.env.UPI_NAME || 'Hostel Owner';
//   const url = `upi://pay?pa=${encodeURIComponent(payeeVPA)}&pn=${encodeURIComponent(payeeName)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
//   res.redirect(url);
// });

// // ---------- PAYMENTS ----------
// router.get('/payments/my', authTenant, async (req, res) => {
//   const list = await Payment.find({ tenant: req.tenant._id }).sort({ createdAt: -1 });
//   res.json(list);
// });

// // router.post('/payments/report', authTenant, async (req, res) => {
// //   const { amount, utr, note, month, year } = req.body;
// //   if (!amount) return res.status(400).json({ message: 'amount required' });

// //  const p = await Payment.create({
// //     tenant: req.tenant._id,
// //     amount: Number(amount),
// //     utr: (utr || '').trim(),
// //     note: (note || '').trim(),
// //     month: (month ?? null),
// //     year:  (year ?? null),
// //     status: 'reported',
// //   });
// //  // 🔔 ALSO create a PaymentNotification so the admin can see/act
// //   try {
// //     const PaymentNotification = require('../models/PaymentNotification');
// //     await PaymentNotification.create({
// //       tenantId: req.tenant._id,
// //       paymentId: p._id,
// //       amount: p.amount,
// //       month: p.month,
// //       year: p.year,
// //       utr: p.utr,
// //       note: p.note,
// //       status: 'pending',
// //       read: false,
// //     });
// //   } catch (e) {
// //     console.error('Failed to create PaymentNotification:', e);
// //     // not fatal for the tenant flow
// //   }
// //   res.json({ ok: true, payment: p });
// // });
// // routes/tenantRoutes.js
// router.post('/payments/report', authTenant, async (req, res) => {
//   const { amount, utr, note, month, year } = req.body;
//   if (!amount) return res.status(400).json({ message: 'amount required' });

//   const p = await Payment.create({
//     tenant: req.tenant._id,
//     amount: Number(amount),
//     utr: (utr || '').trim(),
//     note: (note || '').trim(),
//     month: (month ?? null),
//     year:  (year ?? null),
//     status: 'reported',
//   });

//  // 🔔 Create an admin-facing notification
//  try {
//    const PaymentNotification = require('../models/PaymentNotification');
//    const payload = {
//      tenantId: req.tenant._id,
//      paymentId: p._id,
//      amount: p.amount,
//      month: p.month,
//      year: p.year,
//      utr: p.utr,
//      note: p.note,
//      status: 'pending',
//      read: false,
//    };
//    console.log('[notif] creating PaymentNotification =>', payload);
//    const created = await PaymentNotification.create(payload);
//    console.log('[notif] created id:', created._id);
//  } catch (e) {
//    console.error('[notif] FAILED to create PaymentNotification:', e);
//  }
//   res.json({ ok: true, payment: p });
// });


// module.exports = router;




// routes/tenantRoutes.js
const express = require('express');
const router = express.Router();
const path = require('path');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const QRCode = require('qrcode');

const Form = require('../models/formModels');
const TenantCredential = require('../models/TenantCredential');
const Notice = require('../models/Notice');
const Room = require('../models/Room');
const Organization = require('../models/Organization');
const OtpSession = require('../models/OtpSession');
const authTenant = require('../middleware/tenantAuth');
const Grievance = require('../models/Grievance');
const Notification = require('../models/Notification');
const { notifyOrganization } = require('../services/notificationService');
const Payment = require('../models/Payment');
const multer = require('multer');
const sharp = require('sharp');
const ImageKit = require('imagekit');
const { getTenantJwtSecret } = require('../config/tenantJwt');
const { sendTenantLoginOtp } = require('../services/smsService');
const { getUnpaidRentBeforeDate, getCurrentMonthlyRent } = require('./_helpers/rentHistory');
const {
  createAuthRateLimit,
  requestIp,
  challengeIdentifier,
} = require('../middleware/authRateLimit');
const { findSystemAdminPhoneMatches, phoneIdentityNumberVariants } = require('../utils/phoneIdentity');

/* ------------------------------------------------------------------ */
/* Helpers kept in this file (no new files created)                    */
/* ------------------------------------------------------------------ */
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png']);
const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const MAX_IMAGE_UPLOAD_SIZE = 2 * 1024 * 1024;
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_UPLOAD_SIZE, files: 10 },
  fileFilter: (_req, file, callback) => {
    if (!isAllowedImageFile(file)) {
      const error = new Error('Only JPG, JPEG, and PNG files are allowed.');
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  },
});

const GRIEVANCE_ATTACHMENT_TYPES = new Map([
  ['image/jpeg', new Set(['.jpg', '.jpeg'])],
  ['image/png', new Set(['.png'])],
  ['image/webp', new Set(['.webp'])],
  ['application/pdf', new Set(['.pdf'])],
]);
const grievanceAttachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024, files: 5 },
  fileFilter: (_req, file, callback) => {
    const mime = String(file.mimetype || '').toLowerCase();
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    if (!GRIEVANCE_ATTACHMENT_TYPES.get(mime)?.has(ext)) {
      const error = new Error('Attachments must be JPG, PNG, WEBP, or PDF files.');
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  },
});

function parseGrievanceAttachments(req, res, next) {
  grievanceAttachmentUpload.array('attachments', 5)(req, res, (error) => {
    if (!error) return next();
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Each attachment must be 10 KB or smaller.'
      : error.code === 'LIMIT_FILE_COUNT'
      ? 'You can upload up to 5 attachments.'
      : error.message || 'Attachment upload failed.';
    res.status(error.status || 400).json({ message });
  });
}

async function uploadGrievanceAttachments(files = []) {
  if (!files.length) return [];
  const imagekit = getImageKit();
  if (!imagekit) {
    const error = new Error('File attachments are temporarily unavailable.');
    error.status = 503;
    throw error;
  }
  return Promise.all(files.map(async (file) => {
    const safeName = String(file.originalname || 'attachment').replace(/[^\w.\-]/g, '_');
    const uploaded = await imagekit.upload({
      file: file.buffer,
      fileName: `${Date.now()}_${safeName}`,
      folder: '/rent-management-mobile-app/grievances',
      useUniqueFileName: true,
    });
    return {
      filename: file.originalname || safeName,
      url: uploaded.url,
      fileId: uploaded.fileId,
      filePath: uploaded.filePath,
      mimetype: file.mimetype || '',
      size: file.size || file.buffer.length,
    };
  }));
}

function getImageKit() {
  if (!process.env.IMAGEKIT_PUBLIC_KEY || !process.env.IMAGEKIT_PRIVATE_KEY || !process.env.IMAGEKIT_URL_ENDPOINT) {
    return null;
  }
  return new ImageKit({
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT,
  });
}

async function uploadTenantImages(files, folder) {
  const imagekit = getImageKit();
  if (!imagekit) {
    const error = new Error('ImageKit is not configured.');
    error.status = 503;
    throw error;
  }
  return Promise.all(files.map(async (file) => {
    const safeName = String(file.originalname || 'image').replace(/[^\\w.\\-]/g, '_');
    const buffer = await sharp(file.buffer).rotate().webp({ quality: 82 }).toBuffer();
    const uploaded = await imagekit.upload({
      file: buffer,
      fileName: `${Date.now()}_${safeName}.webp`,
      folder,
      useUniqueFileName: true,
    });
    return {
      fileName: file.originalname,
      url: uploaded.url,
      fileId: uploaded.fileId,
      filePath: uploaded.filePath,
      contentType: 'image/webp',
      size: buffer.length,
    };
  }));
}

function isAllowedImageFile(file) {
  if (!file) return false;

  const mime = String(file.mimetype || '').toLowerCase();
  const ext = path.extname(String(file.originalname || '')).toLowerCase();

  return ALLOWED_IMAGE_MIME_TYPES.has(mime) && ALLOWED_IMAGE_EXTENSIONS.has(ext);
}

function normalizePhone(raw) {
  // Keep only digits, take last 10 (adapt to your country if needed)
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.slice(-10);
}

const tenantOtpRequestIpLimit = createAuthRateLimit({
  name: 'tenant-otp-request-ip',
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyFromRequest: requestIp,
  countSuccessfulRequests: true,
});
const tenantOtpRequestPhoneLimit = createAuthRateLimit({
  name: 'tenant-otp-request-phone',
  windowMs: 15 * 60 * 1000,
  max: 3,
  keyFromRequest: (req) => normalizePhone(req.body?.phone),
  countSuccessfulRequests: true,
});
const tenantOtpVerifyIpLimit = createAuthRateLimit({
  name: 'tenant-otp-verify-ip',
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyFromRequest: requestIp,
});
const tenantOtpVerifyChallengeLimit = createAuthRateLimit({
  name: 'tenant-otp-verify-challenge',
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyFromRequest: (req) => String(req.body?.otpId || challengeIdentifier(req)).trim(),
});
const tenantPasswordLoginIpLimit = createAuthRateLimit({
  name: 'tenant-password-login-ip',
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyFromRequest: requestIp,
});
const tenantNoticePreviewIpLimit = createAuthRateLimit({
  name: 'tenant-notice-preview-ip',
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyFromRequest: requestIp,
});

const TENANT_OTP_CODE_TTL_MS = 5 * 60 * 1000;
const TENANT_OTP_CHALLENGE_TTL_MS = 24 * 60 * 60 * 1000;
const TENANT_OTP_MAX_ATTEMPTS = 3;
const TENANT_OTP_MAX_RESENDS = 2;

function publicTenantOtpState(challenge) {
  return {
    otpId: String(challenge._id),
    purpose: challenge.purpose || 'tenant_login',
    codeExpiresAt: challenge.codeExpiresAt || challenge.expiresAt,
    resendAvailableAt: challenge.resendAvailableAt || challenge.codeExpiresAt || challenge.expiresAt,
    attempts: Number(challenge.attempts || 0),
    attemptsRemaining: Math.max(0, TENANT_OTP_MAX_ATTEMPTS - Number(challenge.attempts || 0)),
    resendCount: Number(challenge.resendCount || 0),
  };
}

function hashTenantOtp(otpId, phone, code) {
  return crypto
    .createHmac('sha256', getTenantJwtSecret())
    .update(`${otpId}:${phone}:${code}`)
    .digest('hex');
}

function validTenantPhone(phone) {
  return /^[6-9]\d{9}$/.test(phone);
}

// Debug ping (optional)
router.get('/auth/ping', (req, res) => res.json({ ok: true, at: '/api/tenant/auth/ping' }));

router.post('/auth/request-otp', tenantOtpRequestIpLimit, tenantOtpRequestPhoneLimit, async (req, res) => {
  try {
    const phoneNorm = normalizePhone(req.body?.phone);
    const purpose = String(req.body?.purpose || 'credential_setup');
    if (!['credential_setup', 'password_reset'].includes(purpose)) {
      return res.status(400).json({ message: 'Choose a valid OTP action.' });
    }
    if (!validTenantPhone(phoneNorm)) {
      return res.status(400).json({ message: 'Enter a valid 10-digit mobile number.' });
    }

    const [tenants, systemAdmins] = await Promise.all([
      Form.find({
        phoneNo: { $in: phoneIdentityNumberVariants(phoneNorm) },
      }).limit(2),
      findSystemAdminPhoneMatches(phoneNorm),
    ]);
    if (systemAdmins.length) {
      return res.status(409).json({ message: 'This mobile number belongs to a system admin and cannot be used for tenant login.' });
    }
    if (tenants.length > 1) {
      return res.status(409).json({ message: 'This mobile number is linked to multiple tenant records. Contact the property administrator to resolve the duplicate.' });
    }
    const tenant = tenants[0] || null;
    const genericResponse = {
      ok: true,
      message: 'If this number is registered, a verification code has been sent.',
      expiresIn: 300,
    };
    if (!tenant) return res.json(genericResponse);

    const credentialExists = Boolean(await TenantCredential.exists({ tenantId: tenant._id }));
    if (purpose === 'credential_setup' && credentialExists) {
      return res.status(409).json({ message: 'Tenant sign-in is already set up. Sign in with your username and password.' });
    }
    if (purpose === 'password_reset' && !credentialExists) {
      return res.status(409).json({ message: 'Set up tenant sign-in with mobile OTP before resetting a password.' });
    }

    const now = new Date();
    const activeChallenge = await OtpSession.findOne({
      phone: phoneNorm,
      purpose,
      usedAt: null,
      expiresAt: { $gt: now },
    }).sort({ createdAt: -1 });
    if (activeChallenge) {
      const resendAvailableAt = activeChallenge.resendAvailableAt || activeChallenge.codeExpiresAt || activeChallenge.expiresAt;
      if (resendAvailableAt > now) {
        return res.status(429).json({
          message: 'Wait for the 5-minute timer before requesting another OTP.',
          ...publicTenantOtpState(activeChallenge),
        });
      }
      activeChallenge.usedAt = now;
      await activeChallenge.save();
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const otpId = new mongoose.Types.ObjectId();
    const challenge = await OtpSession.create({
      _id: otpId,
      phone: phoneNorm,
      codeHash: hashTenantOtp(otpId, phoneNorm, code),
      purpose,
      codeExpiresAt: new Date(now.getTime() + TENANT_OTP_CODE_TTL_MS),
      resendAvailableAt: new Date(now.getTime() + TENANT_OTP_CODE_TTL_MS),
      expiresAt: new Date(now.getTime() + TENANT_OTP_CHALLENGE_TTL_MS),
    });

    let delivery;
    if (process.env.NODE_ENV === 'production') {
      try {
        delivery = await sendTenantLoginOtp({ tenant, code });
      } catch (error) {
        await OtpSession.deleteOne({ _id: challenge._id });
        console.error('tenant OTP delivery failed:', error?.message || error);
        return res.status(503).json({ message: 'Unable to send a verification code right now. Please try again later.' });
      }
      if (!delivery?.sent) {
        await OtpSession.deleteOne({ _id: challenge._id });
        return res.status(503).json({ message: 'Tenant SMS verification is not configured. Please contact support.' });
      }
    }

    return res.json({
      ...genericResponse,
      ...publicTenantOtpState(challenge),
      ...(process.env.NODE_ENV === 'production' ? {} : { devCode: code }),
    });
  } catch (error) {
    console.error('tenant OTP request failed:', error?.message || error);
    return res.status(500).json({ message: 'Unable to request a verification code.' });
  }
});

router.post('/auth/challenge/status', async (req, res) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    const otpId = String(req.body?.otpId || '').trim();
    if (!validTenantPhone(phone) || !mongoose.Types.ObjectId.isValid(otpId)) {
      return res.status(400).json({ message: 'Sign-in request expired. Request a new OTP.' });
    }
    const challenge = await OtpSession.findOne({
      _id: otpId,
      phone,
      purpose: { $in: ['credential_setup', 'password_reset'] },
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });
    if (!challenge) return res.status(404).json({ message: 'Sign-in request expired. Request a new OTP.' });
    return res.json(publicTenantOtpState(challenge));
  } catch (error) {
    console.error('tenant OTP status failed:', error?.message || error);
    return res.status(500).json({ message: 'Unable to restore the sign-in request.' });
  }
});

router.post('/auth/resend-otp', tenantOtpRequestIpLimit, tenantOtpRequestPhoneLimit, async (req, res) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    const otpId = String(req.body?.otpId || '').trim();
    if (!validTenantPhone(phone) || !mongoose.Types.ObjectId.isValid(otpId)) {
      return res.status(400).json({ message: 'Sign-in request expired. Request a new OTP.' });
    }

    const now = new Date();
    const challenge = await OtpSession.findOne({
      _id: otpId,
      phone,
      purpose: { $in: ['credential_setup', 'password_reset'] },
      usedAt: null,
      expiresAt: { $gt: now },
    });
    if (!challenge) return res.status(400).json({ message: 'Sign-in request expired. Request a new OTP.' });

    const resendAvailableAt = challenge.resendAvailableAt || challenge.codeExpiresAt || challenge.expiresAt;
    if (resendAvailableAt > now) {
      return res.status(429).json({
        message: 'Wait for the 5-minute timer before requesting another OTP.',
        ...publicTenantOtpState(challenge),
      });
    }
    if (Number(challenge.resendCount || 0) >= TENANT_OTP_MAX_RESENDS) {
      return res.status(429).json({
        message: 'You have used both OTP resends. Request a fresh OTP to continue.',
        restartRequired: true,
        ...publicTenantOtpState(challenge),
      });
    }

    const [tenants, systemAdmins] = await Promise.all([
      Form.find({ phoneNo: { $in: phoneIdentityNumberVariants(phone) } }).limit(2),
      findSystemAdminPhoneMatches(phone),
    ]);
    if (systemAdmins.length) {
      challenge.usedAt = now;
      await challenge.save();
      return res.status(409).json({ message: 'This mobile number belongs to a system admin and cannot be used for tenant login.' });
    }
    if (tenants.length !== 1) {
      challenge.usedAt = now;
      await challenge.save();
      return res.status(409).json({ message: 'This mobile number must belong to exactly one tenant record to sign in.' });
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    challenge.codeHash = hashTenantOtp(challenge._id, phone, code);
    challenge.codeExpiresAt = new Date(now.getTime() + TENANT_OTP_CODE_TTL_MS);
    challenge.resendAvailableAt = new Date(now.getTime() + TENANT_OTP_CODE_TTL_MS);
    challenge.expiresAt = new Date(now.getTime() + TENANT_OTP_CHALLENGE_TTL_MS);
    challenge.attempts = 0;
    challenge.resendCount = Number(challenge.resendCount || 0) + 1;
    await challenge.save();

    let delivery;
    if (process.env.NODE_ENV === 'production') {
      try {
        delivery = await sendTenantLoginOtp({ tenant: tenants[0], code });
      } catch (error) {
        challenge.usedAt = new Date();
        await challenge.save();
        console.error('tenant OTP resend delivery failed:', error?.message || error);
        return res.status(503).json({ message: 'Unable to resend the OTP right now. Please try again later.' });
      }
      if (!delivery?.sent) {
        challenge.usedAt = new Date();
        await challenge.save();
        return res.status(503).json({ message: 'Tenant SMS verification is not configured. Please contact support.' });
      }
    }
    return res.json({
      ...publicTenantOtpState(challenge),
      ...(process.env.NODE_ENV === 'production' ? {} : { devCode: code }),
    });
  } catch (error) {
    console.error('tenant OTP resend failed:', error?.message || error);
    return res.status(500).json({ message: 'Unable to resend the OTP. Please try again.' });
  }
});

router.post('/auth/verify', tenantOtpVerifyIpLimit, tenantOtpVerifyChallengeLimit, async (req, res) => {
  try {
    const phoneNorm = normalizePhone(req.body?.phone);
    const code = String(req.body?.code || req.body?.otp || '').trim();
    const otpId = String(req.body?.otpId || '').trim();
    if (!validTenantPhone(phoneNorm) || !mongoose.Types.ObjectId.isValid(otpId) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ message: 'The verification code is invalid or expired. Request a new code.' });
    }

    const now = new Date();
    const challenge = await OtpSession.findOne({
      _id: otpId,
      phone: phoneNorm,
      purpose: { $in: ['credential_setup', 'password_reset'] },
      expiresAt: { $gt: now },
      usedAt: null,
      attempts: { $lt: TENANT_OTP_MAX_ATTEMPTS },
      $or: [
        { codeExpiresAt: { $gt: now } },
        { codeExpiresAt: null, expiresAt: { $gt: now } },
      ],
    });
    if (!challenge) {
      const lockedChallenge = await OtpSession.findOne({
        _id: otpId,
        phone: phoneNorm,
        purpose: { $in: ['credential_setup', 'password_reset'] },
        usedAt: null,
        expiresAt: { $gt: now },
        attempts: { $gte: TENANT_OTP_MAX_ATTEMPTS },
      });
      if (lockedChallenge) {
        return res.status(429).json({
          message: 'Too many incorrect OTP attempts. Request a new code when the 5-minute timer ends.',
          locked: true,
          ...publicTenantOtpState(lockedChallenge),
        });
      }
      return res.status(400).json({ message: 'The verification code is invalid or expired. Request a new code.' });
    }

    const expectedHash = hashTenantOtp(challenge._id, phoneNorm, code);
    const matches = crypto.timingSafeEqual(
      Buffer.from(challenge.codeHash, 'hex'),
      Buffer.from(expectedHash, 'hex')
    );
    if (!matches) {
      const updatedChallenge = await OtpSession.findOneAndUpdate(
        {
          _id: challenge._id,
          codeHash: challenge.codeHash,
          attempts: { $lt: TENANT_OTP_MAX_ATTEMPTS },
          expiresAt: { $gt: now },
          usedAt: null,
          $or: [
            { codeExpiresAt: { $gt: now } },
            { codeExpiresAt: null, expiresAt: { $gt: now } },
          ],
        },
        { $inc: { attempts: 1 } },
        { new: true }
      );
      if (!updatedChallenge) return res.status(400).json({ message: 'The verification code is invalid or expired. Request a new code.' });
      const locked = updatedChallenge.attempts >= TENANT_OTP_MAX_ATTEMPTS;
      return res.status(locked ? 429 : 400).json({
        message: locked
          ? 'Too many incorrect OTP attempts. Request a new code when the 5-minute timer ends.'
          : 'The verification code is incorrect.',
        locked,
        ...publicTenantOtpState(updatedChallenge),
      });
    }

    const [tenants, systemAdmins] = await Promise.all([
      Form.find({
        phoneNo: { $in: phoneIdentityNumberVariants(phoneNorm) },
      }).limit(2),
      findSystemAdminPhoneMatches(phoneNorm),
    ]);
    if (systemAdmins.length) {
      await OtpSession.deleteOne({ _id: challenge._id });
      return res.status(409).json({ message: 'This mobile number belongs to a system admin and cannot be used for tenant login.' });
    }
    if (tenants.length > 1) {
      await OtpSession.deleteOne({ _id: challenge._id });
      return res.status(409).json({ message: 'This mobile number is linked to multiple tenant records. Contact the property administrator to resolve the duplicate.' });
    }
    const tenant = tenants[0] || null;
    if (!tenant) {
      await OtpSession.deleteOne({ _id: challenge._id });
      return res.status(400).json({ message: 'The verification code is invalid or expired. Request a new code.' });
    }

    const consumed = await OtpSession.findOneAndDelete({
      _id: challenge._id,
      phone: phoneNorm,
      codeHash: expectedHash,
      purpose: challenge.purpose,
      expiresAt: { $gt: now },
      usedAt: null,
      attempts: { $lt: TENANT_OTP_MAX_ATTEMPTS },
      $or: [
        { codeExpiresAt: { $gt: now } },
        { codeExpiresAt: null, expiresAt: { $gt: now } },
      ],
    });
    if (!consumed) {
      return res.status(400).json({ message: 'The verification code is invalid or expired. Request a new code.' });
    }

    if (challenge.purpose === 'credential_setup') {
      if (await TenantCredential.exists({ tenantId: tenant._id })) {
        return res.status(409).json({ message: 'Tenant sign-in is already set up. Sign in with your username and password.' });
      }
      const setupToken = jwt.sign({ sub: String(tenant._id), scope: 'tenant_credential_setup' }, getTenantJwtSecret(), { expiresIn: '10m' });
      return res.json({ requiresCredentialSetup: true, setupToken });
    }
    if (challenge.purpose === 'password_reset') {
      const credential = await TenantCredential.findOne({ tenantId: tenant._id }).select('passwordVersion');
      if (!credential) return res.status(409).json({ message: 'Set up tenant sign-in with mobile OTP before resetting a password.' });
      const resetToken = jwt.sign({ sub: String(tenant._id), scope: 'tenant_password_reset', passwordVersion: credential.passwordVersion }, getTenantJwtSecret(), { expiresIn: '10m' });
      return res.json({ requiresPasswordReset: true, resetToken });
    }
    return res.status(400).json({ message: 'Use username and password to sign in. Request an OTP only to set up or reset your password.' });
  } catch (error) {
    console.error('tenant OTP verification failed:', error?.message || error);
    return res.status(500).json({ message: 'Unable to verify the code.' });
  }
});

router.post('/auth/login', tenantPasswordLoginIpLimit, async (req, res) => {
  try {
    const loginId = String(req.body?.loginId || req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!loginId || !password) return res.status(400).json({ message: 'Enter your username and password.' });
    const credential = await TenantCredential.findOne({ loginId }).select('+password');
    if (!credential || !(await bcrypt.compare(password, credential.password))) {
      return res.status(401).json({ message: 'The username or password is incorrect.' });
    }
    const tenant = await Form.findById(credential.tenantId).select('_id');
    if (!tenant) return res.status(401).json({ message: 'Tenant account was not found. Contact your property administrator.' });
    const token = jwt.sign({ id: String(tenant._id) }, getTenantJwtSecret(), { expiresIn: '30d' });
    return res.json({ token });
  } catch (error) {
    console.error('tenant password login failed:', error?.message || error);
    return res.status(500).json({ message: 'Unable to sign in right now.' });
  }
});

router.post('/auth/setup-credentials', async (req, res) => {
  try {
    const proof = jwt.verify(String(req.body?.setupToken || ''), getTenantJwtSecret());
    const loginId = String(req.body?.loginId || req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (proof.scope !== 'tenant_credential_setup') return res.status(401).json({ message: 'The verified setup session is invalid. Request a new OTP.' });
    if (!/^[a-z0-9][a-z0-9._@+-]{2,79}$/.test(loginId)) return res.status(400).json({ message: 'Use 3 to 80 characters for your username or email.' });
    if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters.' });
    if (await TenantCredential.exists({ tenantId: proof.sub })) return res.status(409).json({ message: 'Tenant sign-in is already set up. Sign in with your username and password.' });
    await TenantCredential.create({ tenantId: proof.sub, loginId, password: await bcrypt.hash(password, 12) });
    return res.json({ ok: true, message: 'Tenant sign-in is set up. Sign in with your username and password.' });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'That username is already in use.' });
    if (error?.name === 'TokenExpiredError' || error?.name === 'JsonWebTokenError') return res.status(401).json({ message: 'The verified setup session expired. Request a new OTP.' });
    console.error('tenant credential setup failed:', error?.message || error);
    return res.status(500).json({ message: 'Unable to set up tenant sign-in.' });
  }
});

router.post('/auth/reset-password', async (req, res) => {
  try {
    const proof = jwt.verify(String(req.body?.resetToken || ''), getTenantJwtSecret());
    const password = String(req.body?.password || '');
    if (proof.scope !== 'tenant_password_reset') return res.status(401).json({ message: 'The verified reset session is invalid. Request a new OTP.' });
    if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters.' });
    const credential = await TenantCredential.findOne({ tenantId: proof.sub }).select('+password');
    if (!credential || credential.passwordVersion !== Number(proof.passwordVersion)) return res.status(401).json({ message: 'The reset session has already been used or expired. Request a new OTP.' });
    credential.password = await bcrypt.hash(password, 12);
    credential.passwordVersion += 1;
    await credential.save();
    return res.json({ ok: true, message: 'Password reset successfully. Sign in with your new password.' });
  } catch (error) {
    if (error?.name === 'TokenExpiredError' || error?.name === 'JsonWebTokenError') return res.status(401).json({ message: 'The verified reset session expired. Request a new OTP.' });
    console.error('tenant password reset failed:', error?.message || error);
    return res.status(500).json({ message: 'Unable to reset the tenant password.' });
  }
});
/* ME                                                                  */
/* ------------------------------------------------------------------ */
router.get('/me', authTenant, async (req, res) => res.json(req.tenant));

router.get('/grievances', authTenant, async (req, res) => {
  try {
    const rows = await Grievance.find({ tenantId: req.tenant._id }).sort({ createdAt: -1 }).lean();
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: 'Unable to load grievances.' });
  }
});

router.get('/notifications', authTenant, async (req, res) => {
  try {
    const rows = await Notification.find({
      tenantId: req.tenant._id,
      audience: 'tenant',
      type: 'system',
      'payload.kind': 'grievance_update',
      read: { $ne: true },
    }).sort({ createdAt: -1 }).limit(50).lean();
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: 'Unable to load notifications.' });
  }
});

router.patch('/notifications/:id/read', authTenant, async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate({
      _id: req.params.id,
      tenantId: req.tenant._id,
      audience: 'tenant',
      type: 'system',
      'payload.kind': 'grievance_update',
    }, { $set: { read: true, status: 'read' } }, { new: true });
    if (!notification) return res.status(404).json({ message: 'Notification not found.' });
    res.json(notification);
  } catch (error) {
    if (error.name === 'CastError') return res.status(404).json({ message: 'Notification not found.' });
    res.status(500).json({ message: 'Unable to update notification.' });
  }
});

router.patch('/notifications/read-all', authTenant, async (req, res) => {
  try {
    const result = await Notification.updateMany({
      tenantId: req.tenant._id,
      audience: 'tenant',
      type: 'system',
      'payload.kind': 'grievance_update',
      read: { $ne: true },
    }, { $set: { read: true, status: 'read' } });
    res.json({ modifiedCount: result.modifiedCount || 0 });
  } catch (error) {
    res.status(500).json({ message: 'Unable to update notifications.' });
  }
});

router.post('/grievances', authTenant, parseGrievanceAttachments, async (req, res) => {
  try {
    const category = String(req.body?.category || '').trim().toLowerCase();
    const subject = String(req.body?.subject || '').trim();
    const description = String(req.body?.description || '').trim();
    const incidentDateText = String(req.body?.incidentDate || '').trim();
    const incidentDate = incidentDateText ? new Date(incidentDateText) : null;
    if (!['maintenance', 'billing', 'safety', 'facility', 'other'].includes(category)) {
      return res.status(400).json({ message: 'Select a valid grievance category.' });
    }
    if (subject.length < 3 || subject.length > 120) return res.status(400).json({ message: 'Subject must be between 3 and 120 characters.' });
    if (description.length < 10 || description.length > 3000) return res.status(400).json({ message: 'Description must be between 10 and 3000 characters.' });
    if (incidentDateText && Number.isNaN(incidentDate.getTime())) return res.status(400).json({ message: 'Enter a valid date for when this happened.' });
    if (!req.tenant.organizationId) return res.status(400).json({ message: 'Your tenant account is not linked to an organization.' });

    const attachments = await uploadGrievanceAttachments(req.files || []);

    const grievance = await Grievance.create({
      organizationId: req.tenant.organizationId,
      tenantId: req.tenant._id,
      tenantName: req.tenant.name || 'Tenant',
      tenantPhone: String(req.tenant.phoneNo || ''),
      propertyType: req.tenant.propertyType || 'bed',
      category,
      subject,
      description,
      incidentDate,
      attachments,
    });

    try {
      await notifyOrganization(String(req.tenant.organizationId), {
        type: 'system',
        entityType: 'tenant',
        entityId: grievance._id,
        actionType: 'tenant_grievance',
        tenantId: req.tenant._id,
        tenantName: req.tenant.name || 'Tenant',
        roomNo: req.tenant.roomNo || '',
        bedNo: req.tenant.bedNo || '',
        title: 'New tenant grievance',
        message: `${req.tenant.name || 'A tenant'} submitted “${subject}” (${category}).`,
        actionUrl: '/grievances',
        priority: 'high',
        payload: {
          kind: 'tenant_grievance',
          grievanceId: String(grievance._id),
          category,
          subject,
        },
      });
    } catch (notificationError) {
      console.error('Tenant grievance notification failed:', notificationError?.message || notificationError);
    }

    res.status(201).json(grievance);
  } catch (error) {
    console.error('Tenant grievance submission failed:', error?.message || error);
    res.status(error.status || 500).json({ message: error.message || 'Unable to submit grievance.' });
  }
});

/* ------------------------------------------------------------------ */
/* PROFILE                                                             */
/* ------------------------------------------------------------------ */
router.put('/profile', authTenant, async (req, res) => {
  const up = {};
  ['name','email','address','companyAddress','emergencyContact','dob'].forEach(k => {
    if (req.body[k] != null) up[k] = req.body[k];
  });
  Object.assign(req.tenant, up);
  await req.tenant.save();
  res.json(req.tenant);
});

router.post('/profile/avatar', authTenant, imageUpload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'A JPG, JPEG, or PNG image is required.' });
    const [uploaded] = await uploadTenantImages([req.file], '/rent-management-mobile-app/avatars');
    req.tenant.avatarUrl = uploaded.url;
    await req.tenant.save();
    res.json({ avatarUrl: uploaded.url });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Avatar upload failed.' });
  }
});

/* ------------------------------------------------------------------ */
/* DOCS                                                                */
/* ------------------------------------------------------------------ */
router.post('/docs', authTenant, imageUpload.array('documents', 10), async (req, res) => {
  try {
    const files = req.files || [];
    if (!files.length) return res.status(400).json({ message: 'At least one JPG, JPEG, or PNG document is required.' });
    const uploaded = await uploadTenantImages(files, '/rent-management-mobile-app/tenant_docs');
    const mapped = uploaded.map((file) => ({ ...file, relation: 'Self' }));
    req.tenant.documents = [...(req.tenant.documents || []), ...mapped];
    await req.tenant.save();
    res.json({ ok: true, added: mapped.length, documents: mapped });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Document upload failed.' });
  }
});

/* ------------------------------------------------------------------ */
/* RENTS                                                               */
/* ------------------------------------------------------------------ */
router.get('/rents', authTenant, async (req, res) => {
  const t = req.tenant;
  const now = new Date();
  const roomsQuery = t.organizationId ? { organizationId: t.organizationId } : {};
  const rooms = await Room.find(roomsQuery).lean();
  const dueMonths = getUnpaidRentBeforeDate(t, now, rooms);
  const totalDue = dueMonths.reduce((sum, month) => sum + Number(month.outstanding || 0), 0);
  const baseRent = getCurrentMonthlyRent(t, rooms);
  let paymentQrUrl = '';
  if (t.organizationId) {
    const organization = await Organization.findById(t.organizationId).select('+ownerDocuments').lean();
    const paymentQr = organization?.ownerDocuments?.qr;
    const imagekit = getImageKit();
    if (paymentQr?.filePath && imagekit) {
      paymentQrUrl = imagekit.url({ path: paymentQr.filePath, signed: true, expireSeconds: 3600 });
    }
  }
  res.json({
    currentYear: now.getFullYear(),
    baseRent,
    totalDue,
    dueMonths,
    paymentQrUrl,
    rents: t.rents || [],
  });
});

/* ------------------------------------------------------------------ */
/* LEAVE                                                               */
/* ------------------------------------------------------------------ */
router.post('/leave', authTenant, async (req, res) => {
  const { leaveDate } = req.body;
  if (!leaveDate) return res.status(400).json({ message: "leaveDate required" });
  req.tenant.leaveRequestDate = new Date(leaveDate);
  await req.tenant.save();
  res.json({ ok: true, leaveRequestDate: req.tenant.leaveRequestDate });
});

/* ------------------------------------------------------------------ */
/* ANNOUNCEMENTS                                                       */
/* ------------------------------------------------------------------ */
router.get('/public/announcements', tenantNoticePreviewIpLimit, async (req, res) => {
  try {
    const loginId = String(req.query?.loginId || '').trim().toLowerCase();
    if (loginId.length < 3 || loginId.length > 80) return res.json([]);

    const credential = await TenantCredential.findOne({ loginId }).select('tenantId').lean();
    if (!credential) return res.json([]);
    const tenant = await Form.findById(credential.tenantId).select('organizationId').lean();
    if (!tenant?.organizationId) return res.json([]);

    const now = new Date();
    const notices = await Notice.find({
      organizationId: tenant.organizationId,
      isPublished: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .select('title message category priority publishedAt expiresAt createdAt')
      .sort({ publishedAt: -1, createdAt: -1 })
      .limit(20)
      .lean();
    return res.json(notices);
  } catch (error) {
    console.error('public tenant notice preview failed:', error?.message || error);
    return res.status(500).json({ message: 'Unable to load property notices.' });
  }
});

router.get('/announcements', authTenant, async (req, res) => {
  try {
    if (!req.tenant.organizationId) return res.json([]);
    const now = new Date();
    const notices = await Notice.find({
      organizationId: req.tenant.organizationId,
      isPublished: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    }).sort({ publishedAt: -1, createdAt: -1 }).lean();
    return res.json(notices);
  } catch (error) {
    console.error('tenant notices load failed:', error?.message || error);
    return res.status(500).json({ message: 'Unable to load property notices.' });
  }
});

/* ------------------------------------------------------------------ */
/* eKYC                                                                */
/* ------------------------------------------------------------------ */
router.get('/ekyc', authTenant, async (req, res) => res.json(req.tenant.ekyc || { status: "not_started" }));

router.post('/ekyc', authTenant, imageUpload.fields([
  { name: 'docs', maxCount: 10 },
  { name: 'selfie', maxCount: 1 },
]), async (req, res) => {
  try {
    const files = [...(req.files?.docs || []), ...(req.files?.selfie || [])];
    if (!files.length) return res.status(400).json({ message: 'At least one JPG, JPEG, or PNG image is required.' });
    const uploaded = await uploadTenantImages(files, '/rent-management-mobile-app/ekyc');
    const docCount = (req.files?.docs || []).length;
    const docs = uploaded.slice(0, docCount).map((file) => ({ ...file, relation: 'Self' }));
    const selfieUrl = uploaded[docCount]?.url;
    const { aadhaarLast4, panLast4 } = req.body;

    req.tenant.ekyc = {
      ...(req.tenant.ekyc || {}),
      status: 'pending',
      aadhaarLast4,
      panLast4,
      selfieUrl: selfieUrl || req.tenant.ekyc?.selfieUrl,
      docs: [...(req.tenant.ekyc?.docs || []), ...docs],
    };
    await req.tenant.save();
    res.json({ ok: true, ekyc: req.tenant.ekyc });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'eKYC upload failed.' });
  }
});

/* ------------------------------------------------------------------ */
/* UPI                                                                 */
/* ------------------------------------------------------------------ */
router.get('/upi-qr', async (req, res) => {
  const amount = Number(req.query.amount || 0);
  const note = String(req.query.note || 'Rent');
  const payeeVPA  = process.env.UPI_VPA  || 'demo@upi';
  const payeeName = process.env.UPI_NAME || 'Hostel Owner';
  const url = `upi://pay?pa=${encodeURIComponent(payeeVPA)}&pn=${encodeURIComponent(payeeName)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
  try {
    const svg = await QRCode.toString(url, { type: 'svg', margin: 1, width: 256 });
    res.setHeader('Content-Type','image/svg+xml'); res.send(svg);
  } catch { res.status(500).send('QR error'); }
});

router.get('/upi-intent', (req, res) => {
  const amount = Number(req.query.amount || 0);
  const note = String(req.query.note || 'Rent');
  const payeeVPA  = process.env.UPI_VPA  || 'demo@upi';
  const payeeName = process.env.UPI_NAME || 'Hostel Owner';
  const url = `upi://pay?pa=${encodeURIComponent(payeeVPA)}&pn=${encodeURIComponent(payeeName)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
  res.redirect(url);
});

/* ------------------------------------------------------------------ */
/* PAYMENTS                                                            */
/* ------------------------------------------------------------------ */
router.get('/payments/my', authTenant, async (req, res) => {
  const query = { tenant: req.tenant._id };
  if (req.tenant.organizationId) query.organizationId = req.tenant.organizationId;
  const list = await Payment.find(query).sort({ createdAt: -1 });
  res.json(list);
});

router.patch('/payments/:id/read', authTenant, async (req, res) => {
  const query = { _id: req.params.id, tenant: req.tenant._id };
  if (req.tenant.organizationId) query.organizationId = req.tenant.organizationId;
  const payment = await Payment.findOne(query);
  if (!payment) return res.status(404).json({ message: 'Payment notification not found' });
  if (!['confirmed', 'rejected'].includes(payment.status)) {
    return res.status(400).json({ message: 'Payment report has no final review yet' });
  }

  payment.tenantReadAt = new Date();
  await payment.save();
  res.json({ ok: true, paymentId: payment._id, tenantReadAt: payment.tenantReadAt });
});

router.patch('/payments/read-all', authTenant, async (req, res) => {
  const query = {
    tenant: req.tenant._id,
    status: { $in: ['confirmed', 'rejected'] },
    $or: [{ tenantReadAt: null }, { tenantReadAt: { $exists: false } }],
  };
  if (req.tenant.organizationId) query.organizationId = req.tenant.organizationId;

  const result = await Payment.updateMany(query, { $set: { tenantReadAt: new Date() } });
  res.json({ ok: true, modifiedCount: result.modifiedCount ?? result.nModified ?? 0 });
});

router.post('/payments/report', authTenant, async (req, res) => {
  const { amount, utr, note, month, year } = req.body;
  if (!amount) return res.status(400).json({ message: 'amount required' });

  const p = await Payment.create({
    organizationId: req.tenant.organizationId || null,
    tenant: req.tenant._id,
    amount: Number(amount),
    utr: (utr || '').trim(),
    note: (note || '').trim(),
    month: (month ?? null),
    year:  (year ?? null),
    status: 'reported',
  });

  // Admin-facing notification
  try {
    const PaymentNotification = require('../models/PaymentNotification');
    const payload = {
      organizationId: req.tenant.organizationId || null,
      tenantId: req.tenant._id,
      paymentId: p._id,
      amount: p.amount,
      month: p.month,
      year: p.year,
      utr: p.utr,
      note: p.note,
      status: 'pending',
      read: false,
    };
    console.log('[notif] creating PaymentNotification =>', payload);
    const created = await PaymentNotification.create(payload);
    console.log('[notif] created id:', created._id);
  } catch (e) {
    console.error('[notif] FAILED to create PaymentNotification:', e);
    // not fatal for tenant flow
  }
  res.json({ ok: true, payment: p });
});

module.exports = router;
