/**
 * Email service — mirrors C# SmtpClient in StoppageAlertController.SaveStoppageAlert().
 */
const nodemailer = require('nodemailer');
require('dotenv').config();

let transporter = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT) || 25,
      secure: false,
      auth:
        process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
          : undefined,
    });
  }
  return transporter;
}

async function sendStoppageAlert({ to, subject, htmlBody }) {
  if (process.env.MAIL_SEND !== 'Y') return;
  const t = getTransporter();
  await t.sendMail({
    from: process.env.MAIL_FROM,
    to: Array.isArray(to) ? to.join(',') : to,
    subject,
    html: htmlBody,
  });
}

/**
 * Build the stoppage alert HTML body.
 * Mirrors StoppageAlertController.GetMailBody().
 */
function buildStoppageAlertBody(data) {
  const {
    cluster, plant, line, resource, stopDate, stopTime,
    expectedDowntime, breakdownFIR, startDate, startTime,
    actualDowntime, rootCause, stoppageType, reason,
    stockPosition, impactOnDispatched, isStart,
  } = data;

  return `
  <p style="font-family:Calibri;font-size:15px">Hello Team,</p>
  <p style="font-family:Calibri;font-size:15px">Stoppage/Start alert details are as given below:</p>
  <table border="1" cellspacing="0" cellpadding="5" width="100%" style="font-size:13px;font-family:Calibri">
    <tr><td width="20%"><strong>Cluster</strong></td><td>${cluster}</td></tr>
    <tr><td><strong>Plant</strong></td><td>${plant}</td></tr>
    <tr><td><strong>Line</strong></td><td>${line}</td></tr>
    <tr><td><strong>Resource</strong></td><td>${resource}</td></tr>
    <tr><td><strong>Stop Date</strong></td><td>${stopDate}</td></tr>
    <tr><td><strong>Stop Time</strong></td><td>${stopTime}</td></tr>
    <tr><td><strong>Expected Downtime</strong></td><td>${expectedDowntime}</td></tr>
    <tr><td><strong>Stoppage Type</strong></td><td>${stoppageType}</td></tr>
    <tr><td><strong>Reason</strong></td><td>${reason}</td></tr>
    <tr><td><strong>Breakdown FIR</strong></td><td>${breakdownFIR || ''}</td></tr>
    ${isStart !== '0' ? `
    <tr><td><strong>Start Date</strong></td><td>${startDate}</td></tr>
    <tr><td><strong>Start Time</strong></td><td>${startTime}</td></tr>
    <tr><td><strong>Actual Downtime</strong></td><td>${actualDowntime}</td></tr>
    <tr><td><strong>Root Cause</strong></td><td>${rootCause}</td></tr>
    ` : ''}
  </table>`;
}

module.exports = { sendStoppageAlert, buildStoppageAlertBody };
