/**
 * Stoppage Alert controller — mirrors StoppageAlertController.cs.
 * Handles: list, update, save alert with email notification.
 */
const { executeQuery, sql } = require('../services/db.service');
const { sendStoppageAlert, buildStoppageAlertBody } = require('../services/email.service');
const { writeLog, logError } = require('../services/logger.service');

async function list(req, res, next) {
  try {
    const { plantCode, postingDate, fromDate, toDate, line, clusterCode } = req.query;
    // Support single postingDate (new UI) or legacy fromDate/toDate
    const effectiveFrom = postingDate || fromDate;
    const effectiveTo = postingDate || toDate;
    const params = [];
    let query = ` SELECT
          s.*,
          p.PlantName AS WERKSText,
          u.UnitName AS LineText,
          r.Description AS ResourceText,
          st.Descr AS StoppageTypeText,
          rs.GRDTX AS StoppageReasonText,
          s.RouteCauseForStoppage
      FROM StoppageAlert s

      LEFT JOIN Plants p
          ON s.WERKS = p.PlantCode

      LEFT JOIN Unit u
          ON s.Line = u.UnitCode
         AND s.WERKS = u.PlantCode

      LEFT JOIN ResourceMst r
          ON s.ARBPL = r.ResourceCode
         AND s.WERKS = r.PlantCode
         AND s.Line = r.Line

      LEFT JOIN StoppageType st
          ON s.StoppageType = st.StoppageType

      LEFT JOIN ReasonMaster rs
          ON s.GRUND = rs.GRUND
         AND s.WERKS = rs.WERKS

      WHERE 1 = 1`;

    if (plantCode) {
      query += ' AND s.WERKS=@plant';
      params.push({ name: 'plant', type: sql.NVarChar, value: plantCode });
    }
    if (effectiveFrom) {
      query += ' AND s.StopDate >= @from';
      params.push({ name: 'from', type: sql.DateTime, value: new Date(effectiveFrom) });
    }
    if (effectiveTo) {
      query += ' AND s.StopDate <= @to';
      params.push({ name: 'to', type: sql.DateTime, value: new Date(effectiveTo) });
    }
    if (line) {
      query += ' AND s.Line=@line';
      params.push({ name: 'line', type: sql.NVarChar, value: line });
    }
    if (clusterCode && clusterCode.toLowerCase() !== 'all') {
      query += ` AND s.WERKS IN (SELECT PlantCode FROM PlantClusterMapping WHERE ClusterCode=@cluster)`;
      params.push({ name: 'cluster', type: sql.NVarChar, value: clusterCode });
    }
    query += ' ORDER BY s.StopDate DESC, s.StopTime DESC';

    const data = await executeQuery(query, params);
    res.json(data);
  } catch (err) {
    console.log(err)
    next(err);
  }
}

async function updateStoppageData(req, res, next) {
  try {
    const { WERKS, Resource, PostingDate, StartTime, StopTime, Duration, Material, Type, Reason, Department, Equipment, Remarks, Line } = req.body;
    const updatedBy = req.user?.username || 'User';
    await executeQuery(
      `UPDATE StoppageAlert SET
         ARBPL=@resource, StoppageType=@type, GRUND=@reason,
         EQUNR=@equip, Remarks=@remarks, ModifiedBy=@user, ModifiedOn=GETDATE()
       WHERE WERKS=@plant AND ARBPL=@resource AND Line=@line`,
      [
        { name: 'plant', type: sql.NVarChar, value: WERKS },
        { name: 'resource', type: sql.NVarChar, value: Resource },
        { name: 'type', type: sql.NVarChar, value: Type || '' },
        { name: 'reason', type: sql.NVarChar, value: Reason || '' },
        { name: 'equip', type: sql.NVarChar, value: Equipment || '' },
        { name: 'remarks', type: sql.NVarChar, value: Remarks || '' },
        { name: 'user', type: sql.NVarChar, value: updatedBy },
        { name: 'line', type: sql.NVarChar, value: Line },
      ]
    );
    res.json({ success: true });
  } catch (err) { next(err); }
}

// Mirrors StoppageAlertDataUtil.SaveStoppageAlert()
async function saveStoppageAlert(req, res, next) {
  try {
    const {
      WERKS, Line, Resource, StopDate, StopTime, ExpectedDowntime, ExpectedDowntimeDays,
      BreakdownFIR, StartDate, StartTime, ActualDowntime, ActualDowntimeDays,
      RootCauseForStoppage, ReasonForStoppage, StockPosition, StockPositionQty,
      StoppageType, ImpactOnDispatched, ID,
    } = req.body;
    const user = req.user?.username || 'User';

    // Upsert into StoppageAlert
    const isNew = !ID || ID === '0';
    if (isNew) {
      // Check for duplicates before insert (matching C# behavior)
      const duplicateCheck = await executeQuery(
        `SELECT TOP 1 ID FROM StoppageAlert WHERE WERKS=@plant AND ARBPL=@res AND CAST(StopDate as DATE)=CAST(@stopDate as DATE) AND StopTime=@stopTime`,
        [
          { name: 'plant', type: sql.NVarChar, value: WERKS },
          { name: 'res', type: sql.NVarChar, value: Resource },
          { name: 'stopDate', type: sql.DateTime, value: new Date(StopDate) },
          { name: 'stopTime', type: sql.NVarChar, value: StopTime },
        ]
      );
      if (duplicateCheck.length > 0) {
        return res.status(400).json({ success: false, message: 'Duplicate record found' });
      }

      const clusterResult = await executeQuery(
        `SELECT TOP 1 ClusterCode FROM PlantClusterMapping WHERE PlantCode = @plant`,
        [{ name: 'plant', type: sql.NVarChar, value: WERKS }]
      );
      const clusterCode = clusterResult[0]?.ClusterCode || '';

      await executeQuery(
        `INSERT INTO StoppageAlert(ClusterCode,WERKS,Line,ARBPL,StopDate,StopTime,ExpectedDowntime,
           ExpectedDowntimeDays,BreakdownFIR,StoppageReason,StockPosition,StockPositionQty,
           StoppageType,ImpactOnDispatched,CreatedBy,CreatedOn)
         VALUES(@cluster,@plant,@line,@res,@stopDate,@stopTime,@expDT,@expDTDays,@fir,@reason,
                @stock,@stockQty,@type,@impact,@user,GETDATE())`,
        [
          { name: 'cluster', type: sql.NVarChar, value: clusterCode },
          { name: 'plant', type: sql.NVarChar, value: WERKS },
          { name: 'line', type: sql.NVarChar, value: Line },
          { name: 'res', type: sql.NVarChar, value: Resource },
          { name: 'stopDate', type: sql.DateTime, value: new Date(StopDate) },
          { name: 'stopTime', type: sql.NVarChar, value: StopTime },
          { name: 'expDT', type: sql.NVarChar, value: ExpectedDowntime },
          { name: 'expDTDays', type: sql.NVarChar, value: ExpectedDowntimeDays || '0' },
          { name: 'fir', type: sql.NVarChar, value: BreakdownFIR || '' },
          { name: 'reason', type: sql.NVarChar, value: ReasonForStoppage || '' },
          { name: 'stock', type: sql.NVarChar, value: StockPosition || '' },
          { name: 'stockQty', type: sql.NVarChar, value: StockPositionQty || '0' },
          { name: 'type', type: sql.NVarChar, value: StoppageType || '' },
          { name: 'impact', type: sql.NVarChar, value: ImpactOnDispatched || '' },
          { name: 'user', type: sql.NVarChar, value: user },
        ]
      );
    } else {
      await executeQuery(
        `UPDATE StoppageAlert SET
           StoppageReason=@reason, BreakdownFIR=@fir, StartDate=@startDate,
           StartTime=@startTime, ActualDowntime=@actDT, ActualDowntimeDays=@actDTDays,
           RouteCauseForStoppage=@rootCause, StockPosition=@stock,
           StoppageType=@type, ImpactOnDispatched=@impact,
           ModifiedBy=@user, ModifiedOn=GETDATE()
         WHERE ID=@id`,
        [
          { name: 'id', type: sql.Int, value: parseInt(ID) },
          { name: 'reason', type: sql.NVarChar, value: ReasonForStoppage || '' },
          { name: 'fir', type: sql.NVarChar, value: BreakdownFIR || '' },
          { name: 'startDate', type: sql.DateTime, value: new Date(StartDate) },
          { name: 'startTime', type: sql.NVarChar, value: StartTime || '' },
          { name: 'actDT', type: sql.NVarChar, value: ActualDowntime || '' },
          { name: 'actDTDays', type: sql.NVarChar, value: ActualDowntimeDays || '0' },
          { name: 'rootCause', type: sql.NVarChar, value: RootCauseForStoppage || '' },
          { name: 'stock', type: sql.NVarChar, value: StockPosition || '' },
          { name: 'type', type: sql.NVarChar, value: StoppageType || '' },
          { name: 'impact', type: sql.NVarChar, value: ImpactOnDispatched || '' },
          { name: 'user', type: sql.NVarChar, value: user },
        ]
      );
    }

    // Determine email condition based on resource type + expected downtime
    await triggerEmail(req.body, user);

    res.json({ success: true, message: 'Stoppage alert saved' });
  } catch (err) { 
    console.log(err);
    next(err); }
}

async function triggerEmail(data, user) {
  try {
    const { WERKS, Line, Resource, StopDate, StopTime, ExpectedDowntime, ExpectedDowntimeDays, ID } = data;

    // Get resource type
    const resources = await executeQuery(
      `SELECT ResourceType, Description FROM ResourceMaster WHERE ResourceCode=@res AND PlantCode=@plant AND Line=@line`,
      [
        { name: 'res', type: sql.NVarChar, value: Resource },
        { name: 'plant', type: sql.NVarChar, value: WERKS },
        { name: 'line', type: sql.NVarChar, value: Line },
      ]
    );
    if (!resources.length) return;
    const resourceType = resources[0].ResourceType;

    // Parse expected downtime hours
    const [h, m] = (ExpectedDowntime || '00:00').split(':').map(Number);
    const extraHours = parseInt(ExpectedDowntimeDays || '0') * 24;
    const totalHours = h + m / 60 + extraHours;

    // Determine condition band (mirrors C# switch)
    const bands = {
      CMML: [{ max: 4, label: 'Expected Stoppage 0-4 hrs' }, { max: 8, label: 'Expected Stoppage 4-8 hrs' }, { label: 'Expected Stoppage > 8 hrs' }],
      CLML: [{ max: 8, label: 'Expected Stoppage 0-8 hrs' }, { max: 16, label: 'Expected Stoppage 8-16 hrs' }, { label: 'Expected Stoppage > 16 hrs' }],
      RAML: [{ max: 5, label: 'Expected Stoppage 0-5 hrs' }, { max: 10, label: 'Expected Stoppage 5-10 hrs' }, { label: 'Expected Stoppage > 10 hrs' }],
      KILN: [{ max: 3, label: 'Expected Stoppage 0-3 hrs' }, { max: 5, label: 'Expected Stoppage 3-5 hrs' }, { label: 'Expected Stoppage > 5 hrs' }],
      TPP: [{ max: 3, label: 'Expected Stoppage 0-3 hrs' }, { max: 8, label: 'Expected Stoppage 3-8 hrs' }, { label: 'Expected Stoppage > 8 hrs' }],
    };
    const typeBands = bands[resourceType];
    if (!typeBands) return;

    let varCondition = typeBands[typeBands.length - 1].label;
    for (const band of typeBands) {
      if (band.max !== undefined && totalHours <= band.max) { varCondition = band.label; break; }
    }

    // Get email config
    const emailConfig = await executeQuery(
      `SELECT EmailIDList FROM StoppageAlertEmailConfig WHERE WERKS=@plant AND EmailType=@type AND Condition=@cond`,
      [
        { name: 'plant', type: sql.NVarChar, value: WERKS },
        { name: 'type', type: sql.NVarChar, value: resourceType },
        { name: 'cond', type: sql.NVarChar, value: varCondition },
      ]
    );
    if (!emailConfig.length) return;

    const toList = emailConfig[0].EmailIDList.split(';').filter(Boolean);
    const plantInfo = await executeQuery(
      `SELECT PlantName FROM Plants WHERE PlantCode=@plant`,
      [{ name: 'plant', type: sql.NVarChar, value: WERKS }]
    );
    const plantName = plantInfo[0]?.PlantName || WERKS;

    const isStart = ID && ID !== '0';
    const subject = isStart
      ? `Start Alert - Plant:${plantName} | Resource:${Resource} | Start Date:${data.StartDate} | Start Time:${data.StartTime}`
      : `Stoppage Alert - Plant:${plantName} | Resource:${Resource} | Stoppage Date:${StopDate} | Stoppage Time:${StopTime}`;

    const htmlBody = buildStoppageAlertBody({ ...data, plant: `${WERKS} - ${plantName}`, isStart: ID });
    await sendStoppageAlert({ to: toList, subject, htmlBody });
    writeLog(`Stoppage alert email sent to: ${toList.join(', ')}`, 'StoppageAlert');
  } catch (err) {
    logError(err, 'StoppageAlert_Email');
  }
}

// Cluster/plant helpers for frontend dropdowns
async function getClusters(req, res, next) {
  try {
    const data = await executeQuery(`SELECT DISTINCT ClusterCode FROM PlantClusterMapping ORDER BY ClusterCode`);
    res.json(data.map((r) => r.ClusterCode));
  } catch (err) { next(err); }
}

async function getPlantsByCluster(req, res, next) {
  try {
    const { clusterCode } = req.query;
    let query = `SELECT p.PlantCode, p.PlantName FROM Plants p
                 INNER JOIN PlantClusterMapping pcm ON p.PlantCode=pcm.PlantCode
                 WHERE p.IsActive=1`;
    const params = [];
    if (clusterCode && clusterCode.toLowerCase() !== 'all') {
      query += ' AND pcm.ClusterCode=@cluster';
      params.push({ name: 'cluster', type: sql.NVarChar, value: clusterCode });
    }
    const data = await executeQuery(query, params);
    res.json(data);
  } catch (err) { next(err); }
}

async function getLines(req, res, next) {
  try {
    const { plantCode } = req.query;
    if (!plantCode) return res.json([]);
    const data = await executeQuery(
      `SELECT UnitCode, UnitName FROM Unit WHERE PlantCode = @plant AND IsActive = 1 ORDER BY UnitCode`,
      [{ name: 'plant', type: sql.NVarChar, value: plantCode }]
    );
    res.json(data);
  } catch (err) { 
    console.log(err);
    next(err); }
}

async function getClusterByPlant(req, res, next) {
  try {
    const { plantCode } = req.query;
    if (!plantCode) return res.json({ ClusterCode: '' });
    const data = await executeQuery(
      `SELECT TOP 1 ClusterCode FROM PlantClusterMapping WHERE PlantCode = @plant`,
      [{ name: 'plant', type: sql.NVarChar, value: plantCode }]
    );
    res.json({ ClusterCode: data[0]?.ClusterCode || '' });
  } catch (err) { next(err); }
}

module.exports = { list, updateStoppageData, saveStoppageAlert, getClusters, getPlantsByCluster, getLines, getClusterByPlant };
