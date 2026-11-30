const express = require('express');
const Grievance = require('../models/Grievance');
const authAdmin = require('../middleware/adminAuth');
const { attachSystemAuthIfPresent } = require('../middleware/saasAuth');
const { createNotification } = require('../services/notificationService');

const router = express.Router();
router.use(attachSystemAuthIfPresent, authAdmin);

function organizationScope(req) {
  if (!req.organizationId) return null;
  return { organizationId: req.organizationId };
}

router.get('/', async (req, res) => {
  try {
    const scope = organizationScope(req);
    if (!scope) return res.status(403).json({ message: 'Organization access is required.' });

    const status = String(req.query.status || '').trim();
    const filter = { ...scope };
    if (['open', 'in_progress', 'resolved', 'closed'].includes(status)) filter.status = status;

    const rows = await Grievance.find(filter)
      .populate('tenantId', 'name phoneNo roomNo bedNo category')
      .populate('reviewedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(500)
      .lean();
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: 'Unable to load grievances.' });
  }
});

router.patch('/:id', async (req, res) => {
  try {
    const scope = organizationScope(req);
    if (!scope) return res.status(403).json({ message: 'Organization access is required.' });

    const status = String(req.body?.status || '').trim();
    const adminReply = String(req.body?.adminReply || '').trim();
    if (!['open', 'in_progress', 'resolved', 'closed'].includes(status)) {
      return res.status(400).json({ message: 'Select a valid grievance status.' });
    }
    if (adminReply.length > 3000) {
      return res.status(400).json({ message: 'Reply must be 3000 characters or fewer.' });
    }

    const previous = await Grievance.findOne({ _id: req.params.id, ...scope });
    if (!previous) return res.status(404).json({ message: 'Grievance not found.' });

    const changed = previous.status !== status || String(previous.adminReply || '') !== adminReply;
    const grievance = await Grievance.findOneAndUpdate(
      { _id: req.params.id, ...scope },
      { $set: { status, adminReply, reviewedBy: req.systemUser?._id || null, reviewedAt: new Date() } },
      { new: true, runValidators: true }
    ).populate('tenantId', 'name phoneNo roomNo bedNo category').populate('reviewedBy', 'name email');

    if (!grievance) return res.status(404).json({ message: 'Grievance not found.' });

    if (changed) {
      try {
        const tenant = grievance.tenantId;
        await createNotification({
          type: 'system',
          audience: 'tenant',
          organizationId: grievance.organizationId,
          tenantId: tenant?._id || grievance.tenantId,
          tenantName: tenant?.name || grievance.tenantName,
          roomNo: tenant?.roomNo || '',
          bedNo: tenant?.bedNo || '',
          entityType: 'tenant',
          entityId: grievance._id,
          actionType: `grievance_update_${Date.now()}`,
          title: 'Your grievance was updated',
          message: `“${grievance.subject}” is now ${String(status).replace(/_/g, ' ')}${adminReply ? '. The admin has also replied.' : '.'}`,
          payload: {
            kind: 'grievance_update',
            grievanceId: String(grievance._id),
            subject: grievance.subject,
            status,
            adminReply,
          },
          priority: 'normal',
        }, { email: false });
      } catch (notificationError) {
        console.error('Tenant grievance update notification failed:', notificationError?.message || notificationError);
      }
    }

    res.json(grievance);
  } catch (error) {
    if (error.name === 'CastError') return res.status(404).json({ message: 'Grievance not found.' });
    res.status(500).json({ message: 'Unable to update grievance.' });
  }
});

module.exports = router;
