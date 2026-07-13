const { executeQuery, sql } = require('../services/db.service');
// import nodemailer from 'nodemailer'; // Uncomment when SMTP is available

// Helper to simulate sending an email to Admin
async function sendEmailToAdmin(moduleName, plantCode, fromDate, toDate, createdBy) {
  try {
    // let transporter = nodemailer.createTransport({ ... });
    // await transporter.sendMail({ ... });
    console.log(`\n========================================`);
    console.log(`📧 EMAIL SENT TO ADMIN`);
    console.log(`========================================`);
    console.log(`Subject: Manual Upload Request Pending Approval`);
    console.log(`Message: A new manual upload request has been submitted by ${createdBy} for Plant ${plantCode}.`);
    console.log(`Module: ${moduleName}`);
    console.log(`Period: ${fromDate} to ${toDate}`);
    console.log(`Please login to the portal to review and approve.`);
    console.log(`========================================\n`);
  } catch (err) {
    console.error("Failed to send email to Admin", err);
  }
}


async function getRequests(req, res, next) {
  try {
    const data = await executeQuery(
      `SELECT ModuleName, PlantCode, FromDate, ToDate, IsApproved, IsActive, EnbUpload, Reason, CreatedBy, Createdon
       FROM ManualTable WHERE ToDate >= @today ORDER BY Createdon DESC`,
      [{ name: 'today', type: sql.Date, value: new Date() }]
    );
    res.json(data);
  } catch (err) { next(err); }
}

async function getPendingRequests(req, res, next) {
  try {
    const data = await executeQuery(
      `SELECT ModuleName, PlantCode, FromDate, ToDate, IsApproved, Reason
       FROM ManualTable WHERE IsApproved IS NULL AND ToDate >= @today`,
      [{ name: 'today', type: sql.Date, value: new Date() }]
    );
    res.json(data);
  } catch (err) { next(err); }
}

async function sendRequest(req, res, next) {
  try {
    const { ModuleName, PlantCode, FromDate, ToDate, Reason } = req.body;
    const createdBy = req.user?.username || 'User';
    const today = new Date().toISOString().split('T')[0];

    const existing = await executeQuery(
      `SELECT COUNT(*) AS cnt FROM ManualTable
       WHERE ModuleName=@mod AND PlantCode LIKE @plant AND @toDate BETWEEN FromDate AND ToDate`,
      [
        { name: 'mod', type: sql.NVarChar, value: ModuleName },
        { name: 'plant', type: sql.NVarChar, value: `${PlantCode}%` },
        { name: 'toDate', type: sql.Date, value: new Date(ToDate) },
      ]
    );
    if (existing[0]?.cnt > 0) {
      return res.status(400).json({ message: 'A request already exists for this period' });
    }

    await executeQuery(
      `INSERT INTO ManualTable(ModuleName, PlantCode, FromDate, ToDate, IsFrmSH, Createdby, Createdon, Reason)
       VALUES(@mod, @plant, @from, @to, 1, @createdBy, @today, @reason)`,
      [
        { name: 'mod', type: sql.NVarChar, value: ModuleName },
        { name: 'plant', type: sql.NVarChar, value: PlantCode },
        { name: 'from', type: sql.Date, value: new Date(FromDate) },
        { name: 'to', type: sql.Date, value: new Date(ToDate) },
        { name: 'createdBy', type: sql.NVarChar, value: createdBy },
        { name: 'today', type: sql.Date, value: new Date(today) },
        { name: 'reason', type: sql.NVarChar, value: Reason || '' },
      ]
    );

    // Send Email to Admin
    await sendEmailToAdmin(ModuleName, PlantCode, FromDate, ToDate, createdBy);

    res.json({ message: 'Manual upload request submitted' });
  } catch (err) { next(err); }
}

async function approveRequest(req, res, next) {
  try {
    const { PlantCode, ModuleName } = req.body;
    const today = new Date().toISOString().split('T')[0];
    const approvedBy = req.user?.username || 'Admin';
    await executeQuery(
      `UPDATE ManualTable SET IsActive=1, IsApproved=1, IsFrmSH=0, EnbUpload=1,
       ModifiedOn=@today, ModifiedBy=@user
       WHERE ModuleName=@mod AND PlantCode LIKE @plant AND @today BETWEEN FromDate AND ToDate`,
      [
        { name: 'today', type: sql.Date, value: new Date(today) },
        { name: 'user', type: sql.NVarChar, value: approvedBy },
        { name: 'mod', type: sql.NVarChar, value: ModuleName },
        { name: 'plant', type: sql.NVarChar, value: `${PlantCode}%` },
      ]
    );
    res.json({ message: 'Request approved' });
  } catch (err) { next(err); }
}

async function checkUploadEnabled(req, res, next) {
  try {
    const { moduleName, plantCode, date } = req.query;
    if (!moduleName || !plantCode) return res.json({ enabled: false });

    const targetDate = date ? new Date(date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0];

    const result = await executeQuery(
      `SELECT EnbUpload FROM ManualTable
       WHERE ModuleName=@mod AND PlantCode LIKE @plant AND LTRIM(RTRIM(IsApproved))='1' AND @targetDate BETWEEN CAST(FromDate AS DATE) AND CAST(ToDate AS DATE)`,
      [
        { name: 'mod', type: sql.NVarChar, value: moduleName },
        { name: 'plant', type: sql.NVarChar, value: `${plantCode}%` },
        { name: 'targetDate', type: sql.Date, value: new Date(targetDate) },
      ]
    );
    res.json({ enabled: result.length > 0 && String(result[0].EnbUpload).trim() === '1' });
  } catch (err) { next(err); }
}

async function rejectRequest(req, res, next) {
  try {
    const { PlantCode, ModuleName } = req.body;
    const today = new Date().toISOString().split('T')[0];
    const rejectedBy = req.user?.username || 'Admin';
    await executeQuery(
      `UPDATE ManualTable SET IsActive=0, IsApproved=0, IsFrmSH=0, EnbUpload=0,
       ModifiedOn=@today, ModifiedBy=@user
       WHERE ModuleName=@mod AND PlantCode LIKE @plant AND @today BETWEEN FromDate AND ToDate`,
      [
        { name: 'today', type: sql.Date, value: new Date(today) },
        { name: 'user', type: sql.NVarChar, value: rejectedBy },
        { name: 'mod', type: sql.NVarChar, value: ModuleName },
        { name: 'plant', type: sql.NVarChar, value: `${PlantCode}%` },
      ]
    );
    res.json({ message: 'Request rejected' });
  } catch (err) { next(err); }
}

module.exports = { getRequests, getPendingRequests, sendRequest, approveRequest, checkUploadEnabled, rejectRequest };
