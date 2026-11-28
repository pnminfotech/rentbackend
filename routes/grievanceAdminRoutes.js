const express = require('express');
const Grievance = require('../models/Grievance');
const { requireSystemAuth, requireRole } = require('../middleware/saasAuth');

const router = express.Router();
router.use(requireSystemAuth, requireRole('superadmin'));

router.get('/', async (req, res) => {
  try {
    const filter = {};
    const status = String(req.query.status || '').trim();
    if (['open', 'in_progress', 'resolved', 'closed'].includes(status)) filter.status = status;
    const rows = await Grievance.find(filter)
      .populate('organizationId', 'name ownerName')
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
    const status = String(req.body?.status || '').trim();
    const adminReply = String(req.body?.adminReply || '').trim();
    if (!['open', 'in_progress', 'resolved', 'closed'].includes(status)) {
      return res.status(400).json({ message: 'Select a valid grievance status.' });
    }
    if (adminReply.length > 3000) return res.status(400).json({ message: 'Reply must be 3000 characters or fewer.' });
    const grievance = await Grievance.findByIdAndUpdate(req.params.id, {
      $set: { status, adminReply, reviewedBy: req.systemUser._id, reviewedAt: new Date() },
    }, { new: true, runValidators: true }).populate('organizationId', 'name ownerName');
    if (!grievance) return res.status(404).json({ message: 'Grievance not found.' });
    res.json(grievance);
  } catch (error) {
    if (error.name === 'CastError') return res.status(404).json({ message: 'Grievance not found.' });
    res.status(500).json({ message: 'Unable to update grievance.' });
  }
});

module.exports = router;
