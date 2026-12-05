// // controllers/forms/createWithOptionalInvite.js
// const mongoose = require("mongoose");
// const Invite = require("../../models/Invite");
// const Form = require("../../models/formModels");

// // Re-use central SrNo helper from formController
// const {
//   assignNextSrNoAndUpdateCounter,
// } = require("../formController");

// // Always assign SrNo on server using shared helper
// async function createFormWithSrNo(rest, session) {
//   const payload = { ...rest };
//   delete payload.srNo;

//   const nextSr = await assignNextSrNoAndUpdateCounter();
//   payload.srNo = Number(nextSr);

//   if (session) {
//     const [doc] = await Form.create([payload], { session });
//     return doc;
//   }
//   return await Form.create(payload);
// }

// // Fallback flow when transactions are not supported
// const plainSingleUseFlow = async (inviteToken, rest) => {
//   const now = new Date();

//   const invite = await Invite.findOneAndUpdate(
//     { token: inviteToken, usedAt: null, expiresAt: { $gt: now } },
//     { $set: { usedAt: now } },
//     { new: true }
//   );

//   if (!invite) {
//     const e = new Error("Invalid, expired, or already used link");
//     e.http = 409;
//     throw e;
//   }

//   const doc = await createFormWithSrNo(rest, null);

//   await Invite.updateOne(
//     { _id: invite._id },
//     { $set: { usedByFormId: doc._id } }
//   );

//   return doc;
// };

// async function createWithOptionalInvite(req, res) {
//   const session = await mongoose.startSession();
//   const { inviteToken, ...rest } = req.body;

//   // No token → normal create (still uses central SrNo helper)
//   if (!inviteToken) {
//     try {
//       const saved = await createFormWithSrNo(rest, null);
//       return res.status(201).json(saved);
//     } catch (err) {
//       console.error("create form (no invite) error:", err);
//       const isDupSr =
//         err?.code === 11000 &&
//         (err?.keyPattern?.srNo || /srNo/i.test(String(err?.errmsg || "")));
//       const code = err.http || (isDupSr ? 409 : 500);
//       return res.status(code).json({
//         message: isDupSr
//           ? "Sr No already exists, please retry."
//           : err.message || "Failed to create form",
//       });
//     }
//   }

//   try {
//     let created = null;

//     try {
//       await session.withTransaction(async () => {
//         const now = new Date();

//         const invite = await Invite.findOneAndUpdate(
//           { token: inviteToken, usedAt: null, expiresAt: { $gt: now } },
//           { $set: { usedAt: now } },
//           { new: true, session }
//         );

//         if (!invite) {
//           const e = new Error("Invalid, expired, or already used link");
//           e.http = 409;
//           throw e;
//         }

//         const doc = await createFormWithSrNo(rest, session);

//         await Invite.updateOne(
//           { _id: invite._id },
//           { $set: { usedByFormId: doc._id } },
//           { session }
//         );

//         created = doc;
//       });
//     } catch (txErr) {
//       const msg = String(txErr?.message || "");
//       const noTx =
//         txErr?.code === 20 ||
//         /Transaction numbers are only allowed/i.test(msg) ||
//         /replica set/i.test(msg);

//       if (noTx) {
//         console.warn("[invites] Falling back to non-transaction flow:", msg);
//         created = await plainSingleUseFlow(inviteToken, rest);
//       } else {
//         throw txErr;
//       }
//     }

//     return res.status(201).json(created);
//   } catch (err) {
//     console.error("create (with invite) error:", err);
//     const isDupSr =
//       err?.code === 11000 &&
//       (err?.keyPattern?.srNo || /srNo/i.test(String(err?.errmsg || "")));
//     const code = err.http || (isDupSr ? 409 : 500);
//     res.status(code).json({
//       message: isDupSr
//         ? "Sr No already exists, please retry."
//         : err.message || "Failed to create form",
//     });
//   } finally {
//     session.endSession();
//   }
// }

// module.exports = { createWithOptionalInvite };



// controllers/forms/createWithOptionalInvite.js
const mongoose = require("mongoose");
const Invite = require("../../models/Invite");
const Form = require("../../models/formModels");
const Organization = require("../../models/Organization");
const { getCurrentMonthlyRent } = require("../../routes/_helpers/rentHistory");
const { scopedQuery, scopedCreate } = require("../../utils/organizationScope");
const { sendAdmissionSms } = require("../../services/smsService");

// Re-use central SrNo helper from formController
const {
  assignNextSrNoAndUpdateCounter,
} = require("../formController");

const normalizePropertyType = (value) => {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "room" || normalized === "shop" ? normalized : "bed";
};

const tenantPropertyType = (tenant = {}) => {
  const explicit = normalizePropertyType(tenant.propertyType);
  if (explicit !== "bed") return explicit;
  const legacyBedNo = String(tenant.bedNo || "").trim().toUpperCase();
  return legacyBedNo === "ROOM-1" ? "room" : legacyBedNo === "SHOP-1" ? "shop" : "bed";
};

const normalizeSlotToken = (value) => String(value || "").trim().replace(/\s+/g, " ").toUpperCase();
const escapeRegex = (value) => String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Always assign SrNo on server using shared helper
async function createFormWithSrNo(req, rest, session) {
  const payload = { ...rest };
  delete payload.srNo;

  const nextSr = await assignNextSrNoAndUpdateCounter(req.organizationId);
  payload.srNo = Number(nextSr);

  const scopedPayload = scopedCreate(req, payload);

  if (session) {
    const [doc] = await Form.create([scopedPayload], { session });
    return doc;
  }
  return await Form.create(scopedPayload);
}

function parseLeaveDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  const raw = String(value).trim();
  if (!raw) return null;

  const ymd = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));

  const dmy = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isActiveTenant(tenant) {
  if (tenant?.intakeStatus === "pending_tenant") return false;
  const leaveDate = parseLeaveDate(tenant?.leaveDate);
  if (!leaveDate) return true;

  leaveDate.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return leaveDate > today;
}

async function assertBedIsVacant(req, rest, excludeTenantId) {
  const roomId = String(rest?.roomId || "").trim();
  const roomNo = String(rest?.roomNo || "").trim();
  const propertyType = tenantPropertyType(rest);
  const bedNo = propertyType === "room" ? "ROOM-1" : propertyType === "shop" ? "SHOP-1" : String(rest?.bedNo || "").trim();
  if ((!roomId && !roomNo) || (propertyType === "bed" && !bedNo)) return;

  const category = normalizeSlotToken(rest?.category);
  const wingName = normalizeSlotToken(rest?.wingName);
  const floorNo = normalizeSlotToken(rest?.floorNo);
  const roomToken = normalizeSlotToken(roomNo);
  const query = {
    intakeStatus: { $ne: "pending_tenant" },
    ...(excludeTenantId ? { _id: { $ne: excludeTenantId } } : {}),
    $or: [
      ...(roomId ? [{ roomId }] : []),
      ...(roomToken ? [{ roomNo: { $regex: `^${escapeRegex(roomNo.trim())}$`, $options: "i" } }] : []),
    ],
  };
  const candidates = await Form.find(scopedQuery(req, {
    ...query,
  }))
    .select("_id name propertyType roomId roomNo bedNo category wingName floorNo leaveDate intakeStatus")
    .lean();
  const occupied = candidates.find((tenant) => {
    if (!isActiveTenant(tenant)) return false;
    const sameRoomId = roomId && String(tenant.roomId || "") === roomId;
    if (sameRoomId) {
      if (tenantPropertyType(tenant) !== propertyType) return true;
      return propertyType !== "bed" || normalizeSlotToken(tenant.bedNo) === normalizeSlotToken(bedNo);
    }
    if (tenantPropertyType(tenant) !== propertyType) return false;
    const sameLocation = roomToken && normalizeSlotToken(tenant.roomNo) === roomToken &&
      (!category || !tenant.category || normalizeSlotToken(tenant.category) === category) &&
      (!wingName || !tenant.wingName || normalizeSlotToken(tenant.wingName) === wingName) &&
      (!floorNo || !tenant.floorNo || normalizeSlotToken(tenant.floorNo) === floorNo);
    if (!sameLocation) return false;
    return propertyType !== "bed" || normalizeSlotToken(tenant.bedNo) === normalizeSlotToken(bedNo);
  });

  if (occupied) {
    const unitLabel = propertyType === "bed" ? `bed ${bedNo} in room ${roomNo}` : propertyType === "shop" ? `shop ${roomNo}` : `room ${roomNo}`;
    const e = new Error(
      `This ${unitLabel} is already occupied by "${occupied.name || "tenant"}".`
    );
    e.http = 409;
    throw e;
  }
}

async function updateDraftFromInvite(req, invite, rest, session) {
  if (!invite?.usedByFormId) {
    const e = new Error("Draft form missing");
    e.http = 400;
    throw e;
  }

  const update = { ...rest, intakeStatus: "submitted" };
  delete update.srNo;
  // Invite creation may already have recorded advance rent on the draft.
  // Submitting the intake form should complete the draft, not reset payment rows.
  delete update.rents;

  const query = scopedQuery(req, { _id: invite.usedByFormId });
  const options = { new: true };
  if (session) options.session = session;

  const doc = await Form.findOneAndUpdate(query, { $set: update }, options);
  if (!doc) {
    const e = new Error("Tenant draft not found");
    e.http = 404;
    throw e;
  }
  return doc;
}

// Fallback flow when transactions are not supported
const plainSingleUseFlow = async (req, inviteToken, rest) => {
  const now = new Date();

  const invite = await Invite.findOneAndUpdate(
    {
      token: inviteToken,
      usedAt: null,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    },
    { $set: { usedAt: now } },
    { new: true }
  );

  if (!invite) {
    const e = new Error("Invalid, expired, or already used link");
    e.http = 409;
    throw e;
  }

  await assertBedIsVacant(req, rest, invite.usedByFormId);
  const doc = await updateDraftFromInvite(req, invite, rest, null);

  return doc;
};

async function createWithOptionalInvite(req, res) {
  const session = await mongoose.startSession();
  const { inviteToken, ...rest } = req.body;
  const propertyType = normalizePropertyType(rest.propertyType);
  rest.propertyType = propertyType;
  rest.hasCanteen = propertyType === "bed" && req.organization?.features?.canteenEnabled && (rest.hasCanteen === true || String(rest.hasCanteen || "").toLowerCase() === "true");
  if (!rest.hasCanteen) {
    rest.canteenPlanType = "";
    rest.canteenMonthlyAmount = 0;
    rest.canteenIncludedMeals = [];
    delete rest.canteenStartDate;
  }

  /* ---------------------------------------------------------
     ✅ FIX 1: STORE monthly rent into baseRent (BEFORE deleting)
     --------------------------------------------------------- */
  const monthlyRent = Number(rest.baseRent ?? rest.rentAmount ?? 0);
  if (Number.isFinite(monthlyRent) && monthlyRent > 0) {
    rest.baseRent = monthlyRent; // ✅ monthly expected rent stored on tenant
  }

  /* ---------------------------------------------------------
     ✅ FIX 2: rents[] means "payments", so always start empty
     --------------------------------------------------------- */
  delete rest.rents;
  delete rest.rentAmount;
  delete rest.month;
  delete rest.date;
  delete rest.paymentMode;
  rest.rents = []; // 🟢 Force rents to always start empty
  if (!Array.isArray(rest.rentHistory) || !rest.rentHistory.length) {
    const initialRent = getCurrentMonthlyRent(rest);
    if (initialRent > 0) {
      rest.rentHistory = [
        {
          effectiveFrom: rest.joiningDate ? new Date(rest.joiningDate) : new Date(),
          roomNo: rest.roomNo != null ? String(rest.roomNo) : "",
          bedNo: rest.bedNo != null ? String(rest.bedNo) : "",
          baseRent: initialRent,
          rentAmount: initialRent,
          source: "initial",
        },
      ];
    }
  }

  // No invite token → normal create
  if (!inviteToken) {
    try {
      await assertBedIsVacant(req, rest);
      const saved = await createFormWithSrNo(req, rest, null);
      const organization = saved.organizationId
        ? await Organization.findById(saved.organizationId).lean()
        : null;
      sendAdmissionSms(saved, organization || {}).catch((err) =>
        console.error("Admission SMS failed:", err.message)
      );
      return res.status(201).json(saved);
    } catch (err) {
      console.error("create form (no invite) error:", err);
      const isDupSr =
        err?.code === 11000 &&
        (err?.keyPattern?.srNo || /srNo/i.test(String(err?.errmsg || "")));
      const code = err.http || (isDupSr ? 409 : 500);
      return res.status(code).json({
        message: isDupSr
          ? "Sr No already exists, please retry."
          : err.message || "Failed to create form",
      });
    }
  }

  // Invite token exists → special flow
  try {
    let created = null;

    try {
      await session.withTransaction(async () => {
        const now = new Date();

        const invite = await Invite.findOneAndUpdate(
          {
            token: inviteToken,
            usedAt: null,
            $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
          },
          { $set: { usedAt: now } },
          { new: true, session }
        );

        if (!invite) {
          const e = new Error("Invalid, expired, or already used link");
          e.http = 409;
          throw e;
        }

        // 🟢 rents already sanitized above
        await assertBedIsVacant(req, rest, invite.usedByFormId);
        const doc = await updateDraftFromInvite(req, invite, rest, session);

        created = doc;
      });
    } catch (txErr) {
      const msg = String(txErr?.message || "");
      const noTx =
        txErr?.code === 20 ||
        /Transaction numbers are only allowed/i.test(msg) ||
        /replica set/i.test(msg);

      if (noTx) {
        console.warn("[invites] Falling back to non-transaction flow:", msg);
        created = await plainSingleUseFlow(req, inviteToken, rest);
      } else {
        throw txErr;
      }
    }

    return res.status(201).json(created);
  } catch (err) {
    console.error("create (with invite) error:", err);
    const isDupSr =
      err?.code === 11000 &&
      (err?.keyPattern?.srNo || /srNo/i.test(String(err?.errmsg || "")));
    const code = err.http || (isDupSr ? 409 : 500);
    res.status(code).json({
      message: isDupSr
        ? "Sr No already exists, please retry."
        : err.message || "Failed to create form",
    });
  } finally {
    session.endSession();
  }
}

module.exports = { createWithOptionalInvite };
