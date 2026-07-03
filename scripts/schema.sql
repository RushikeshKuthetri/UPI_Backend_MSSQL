USE OSIPIWebApps;
GO

-- ─── CORE TABLES ──────────────────────────────────────────────────────────────

IF OBJECT_ID('Plants') IS NULL
CREATE TABLE Plants (
    PlantCode       NVARCHAR(10)  PRIMARY KEY,
    PlantName       NVARCHAR(100) NOT NULL,
    BUCode          NVARCHAR(20),
    IsActive        BIT           DEFAULT 1,
    servername      NVARCHAR(50)  DEFAULT 'PI'  -- 'PI' or 'IIOT'
);
GO

IF OBJECT_ID('UnitMaster') IS NULL
CREATE TABLE UnitMaster (
    Id          INT           IDENTITY PRIMARY KEY,
    UnitCode    NVARCHAR(20)  NOT NULL,
    UnitName    NVARCHAR(100) NOT NULL,
    PlantCode   NVARCHAR(10)  NOT NULL,
    IsActive    BIT           DEFAULT 1
);
GO

IF OBJECT_ID('ResourceMaster') IS NULL
CREATE TABLE ResourceMaster (
    Id              INT           IDENTITY PRIMARY KEY,
    ResourceCode    NVARCHAR(50)  NOT NULL,
    Description     NVARCHAR(200),
    ResourceType    NVARCHAR(20),  -- CMML, CLML, KILN, RAML, TPP etc.
    Line            NVARCHAR(20),
    PlantCode       NVARCHAR(10)  NOT NULL,
    IsActive        BIT           DEFAULT 1
);
GO

IF OBJECT_ID('ResourceMaterialMapping') IS NULL
CREATE TABLE ResourceMaterialMapping (
    Id          INT           IDENTITY PRIMARY KEY,
    PlantCode   NVARCHAR(10),
    WorkCenter  NVARCHAR(50),
    Material    NVARCHAR(50),
    Line        NVARCHAR(20),
    IsActive    BIT           DEFAULT 1
);
GO

IF OBJECT_ID('ReasonMaster') IS NULL
CREATE TABLE ReasonMaster (
    Id          INT           IDENTITY PRIMARY KEY,
    GRUND       NVARCHAR(10)  NOT NULL,
    GRDTX       NVARCHAR(200),
    PlantCode   NVARCHAR(10),
    IsActive    BIT           DEFAULT 1
);
GO

IF OBJECT_ID('StoppageType') IS NULL
CREATE TABLE StoppageType (
    Id              INT           IDENTITY PRIMARY KEY,
    StoppageType1   NVARCHAR(20)  NOT NULL,
    Descr           NVARCHAR(200),
    IsActive        BIT           DEFAULT 1
);
GO

IF OBJECT_ID('EquipmentMaster') IS NULL
CREATE TABLE EquipmentMaster (
    Id              INT           IDENTITY PRIMARY KEY,
    EQUNR           NVARCHAR(50)  NOT NULL,
    Descr           NVARCHAR(200),
    TechIdentNo     NVARCHAR(100),
    PlantCode       NVARCHAR(10),
    Section         NVARCHAR(50),
    PlannerGroup    NVARCHAR(50),
    IsActive        BIT           DEFAULT 1
);
GO

IF OBJECT_ID('PlantSection') IS NULL
CREATE TABLE PlantSection (
    Id              INT           IDENTITY PRIMARY KEY,
    SectionCode     NVARCHAR(20),
    SectionName     NVARCHAR(100),
    PlantCode       NVARCHAR(10),
    IsActive        BIT           DEFAULT 1
);
GO

IF OBJECT_ID('PlantClusterMapping') IS NULL
CREATE TABLE PlantClusterMapping (
    Id          INT           IDENTITY PRIMARY KEY,
    PlantCode   NVARCHAR(10),
    ClusterCode NVARCHAR(20)
);
GO

IF OBJECT_ID('MaterialStocks') IS NULL
CREATE TABLE MaterialStocks (
    Id      INT           IDENTITY PRIMARY KEY,
    CHARG   NVARCHAR(50),
    LGORT   NVARCHAR(20),
    MATNR   NVARCHAR(50),
    WERKS   NVARCHAR(10),
    MENGE   FLOAT
);
GO

-- ─── USER MANAGEMENT ──────────────────────────────────────────────────────────

IF OBJECT_ID('Users') IS NULL
CREATE TABLE Users (
    UserId      INT           IDENTITY PRIMARY KEY,
    UserName    NVARCHAR(100) NOT NULL UNIQUE,
    Password    NVARCHAR(200) NOT NULL,
    EmployeeId  NVARCHAR(50),
    EmailId     NVARCHAR(200),
    IsActive    BIT           DEFAULT 1,
    CreatedOn   DATETIME      DEFAULT GETDATE()
);
GO

IF OBJECT_ID('Roles') IS NULL
CREATE TABLE Roles (
    RoleId      INT           IDENTITY PRIMARY KEY,
    RoleName    NVARCHAR(100) NOT NULL,
    Description NVARCHAR(200),
    IsActive    BIT           DEFAULT 1
);
GO

IF OBJECT_ID('UserRoleMapping') IS NULL
CREATE TABLE UserRoleMapping (
    Id      INT IDENTITY PRIMARY KEY,
    UserId  INT,
    RoleId  INT,
    FOREIGN KEY (UserId) REFERENCES Users(UserId),
    FOREIGN KEY (RoleId) REFERENCES Roles(RoleId)
);
GO

IF OBJECT_ID('UserPlantMapping') IS NULL
CREATE TABLE UserPlantMapping (
    Id          INT IDENTITY PRIMARY KEY,
    UserId      INT,
    PlantCode   NVARCHAR(10),
    FOREIGN KEY (UserId) REFERENCES Users(UserId)
);
GO

IF OBJECT_ID('MenuMaster') IS NULL
CREATE TABLE MenuMaster (
    MenuId      INT           IDENTITY PRIMARY KEY,
    MenuName    NVARCHAR(100) NOT NULL,
    Controller  NVARCHAR(100),
    Action      NVARCHAR(100),
    ParentId    INT           DEFAULT 0,
    Icon        NVARCHAR(50),
    SortOrder   INT           DEFAULT 0
);
GO

IF OBJECT_ID('RoleMenuMapping') IS NULL
CREATE TABLE RoleMenuMapping (
    Id      INT IDENTITY PRIMARY KEY,
    RoleId  INT,
    MenuId  INT
);
GO

IF OBJECT_ID('UserPositionMapping') IS NULL
CREATE TABLE UserPositionMapping (
    Id          INT IDENTITY PRIMARY KEY,
    Userid      NVARCHAR(100),
    UserName    NVARCHAR(100),
    Position    NVARCHAR(100),
    EmailId     NVARCHAR(200),
    PlantCode   NVARCHAR(10)
);
GO

-- ─── MES CORE DATA TABLES ─────────────────────────────────────────────────────

IF OBJECT_ID('GradeChangeData') IS NULL
CREATE TABLE GradeChangeData (
    Id              INT           IDENTITY PRIMARY KEY,
    PlantCode       NVARCHAR(10),
    ResourceCode    NVARCHAR(50),
    Material        NVARCHAR(50),
    PostingDate     DATETIME,
    StartTime       NVARCHAR(20),
    StopTime        NVARCHAR(20),
    Duration        NVARCHAR(20),
    SerialNumberActual INT        DEFAULT 0,
    Line            NVARCHAR(20),
    GRUND           NVARCHAR(20),
    Remarks         NVARCHAR(500),
    IsActive        BIT           DEFAULT 1,
    IsTransferred   BIT           DEFAULT 0,
    IsManual        BIT           DEFAULT 0,
    CreatedOn       DATETIME      DEFAULT GETDATE(),
    CreatedBy       NVARCHAR(100),
    ModifiedOn      DATETIME,
    ModifiedBy      NVARCHAR(100)
);
GO

IF OBJECT_ID('StoppageData') IS NULL
CREATE TABLE StoppageData (
    Id                          INT           IDENTITY PRIMARY KEY,
    PlantCode                   NVARCHAR(10),
    ResourceCode                NVARCHAR(50),
    PostingDate                 DATETIME,
    StartTime                   DATETIME,
    StopTime                    DATETIME,
    Duration                    NVARCHAR(20),
    Material                    NVARCHAR(50),
    Line                        NVARCHAR(20),
    IsAvailableGradeMaterial    BIT           DEFAULT 0,
    SerialNumber                INT           DEFAULT 0,
    SerialNumberActual          INT           DEFAULT 0,
    IsActive                    BIT           DEFAULT 1,
    IsTransferred               BIT           DEFAULT 0,
    IsManual                    BIT           DEFAULT 0,
    CreatedOn                   DATETIME      DEFAULT GETDATE(),
    CreatedBy                   NVARCHAR(100),
    ModifiedOn                  DATETIME,
    ModifiedBy                  NVARCHAR(100)
);
GO

IF OBJECT_ID('EquipmentStandByData') IS NULL
CREATE TABLE EquipmentStandByData (
    Id              INT           IDENTITY PRIMARY KEY,
    WERKS           NVARCHAR(10),
    ARBPL           NVARCHAR(50),
    EQUNR           NVARCHAR(50),
    Line            NVARCHAR(20),
    PostingDate     DATETIME,
    StartTime       DATETIME,
    StopTime        DATETIME,
    Duration        NVARCHAR(20),
    SerialNumber    INT           DEFAULT 0,
    SerialNumberActual INT        DEFAULT 0,
    IsActive        BIT           DEFAULT 1,
    IsTransferred   BIT           DEFAULT 0,
    IsManual        BIT           DEFAULT 0,
    CreatedOn       DATETIME      DEFAULT GETDATE(),
    CreatedBy       NVARCHAR(100),
    ModifiedOn      DATETIME,
    ModifiedBy      NVARCHAR(100)
);
GO

IF OBJECT_ID('MeterReadingData') IS NULL
CREATE TABLE MeterReadingData (
    Id                  INT           IDENTITY PRIMARY KEY,
    Plant               NVARCHAR(10),
    WERKS               NVARCHAR(10),
    MeterId             NVARCHAR(50),
    MeterValue          FLOAT         DEFAULT 0,
    MeterNo             NVARCHAR(50),
    Unit                NVARCHAR(20),
    MeterDescription    NVARCHAR(200),
    MeterNumber         NVARCHAR(50),
    Descr               NVARCHAR(200),
    MeterReading        FLOAT         DEFAULT 0,
    WorkCenterLocation  NVARCHAR(100),
    PostingDate         DATETIME,
    PostingTime         NVARCHAR(20),
    Line                NVARCHAR(20),
    IsManual            BIT           DEFAULT 0,
    IsCalFail           BIT           DEFAULT 0,
    IsActive            BIT           DEFAULT 1,
    IsTransferred       BIT           DEFAULT 0,
    CreatedOn           DATETIME      DEFAULT GETDATE(),
    CreatedBy           NVARCHAR(100)
);
GO

IF OBJECT_ID('ProcessOrderConfirmData') IS NULL
CREATE TABLE ProcessOrderConfirmData (
    Id              INT           IDENTITY PRIMARY KEY,
    WERKS           NVARCHAR(10),
    Resource        NVARCHAR(50),
    Material        NVARCHAR(50),
    PostingDate     DATETIME,
    Goods           NVARCHAR(50),
    Batch           NVARCHAR(50),
    Line            NVARCHAR(20),
    StorageLocation NVARCHAR(50),
    MovementType    INT,
    Quantity        FLOAT         DEFAULT 0,
    Reason          NVARCHAR(200),
    UOM             NVARCHAR(20),
    ISOUOM          NVARCHAR(20),
    Unit1UOM        NVARCHAR(20),
    Unit1ISO        NVARCHAR(20),
    IsReversal      BIT           DEFAULT 0,
    IsManual        BIT           DEFAULT 0,
    IsActive        BIT           DEFAULT 1,
    IsTransferred   BIT           DEFAULT 0,
    SAPStatus       NVARCHAR(10),
    SAPMessage      NVARCHAR(500),
    QCPercent       FLOAT         DEFAULT 0,
    Moisture        FLOAT         DEFAULT 0,
    CMoisture       FLOAT         DEFAULT 0,
    WeighFeeder     NVARCHAR(50),
    WeighFeederValue FLOAT        DEFAULT 0,
    Verified        BIT           DEFAULT 0,
    OperatorString  NVARCHAR(200),
    IsPercentInput  BIT           DEFAULT 1,
    IsQuantityInput BIT           DEFAULT 1,
    Correction      FLOAT         DEFAULT 0,
    UserCorrection  NVARCHAR(50),
    ReturnMaterial  FLOAT         DEFAULT 0,
    ConfirmationText NVARCHAR(500),
    CreatedOn       DATETIME      DEFAULT GETDATE(),
    CreatedBy       NVARCHAR(100),
    ModifiedOn      DATETIME,
    ModifiedBy      NVARCHAR(100)
);
GO

IF OBJECT_ID('ProcessParameterData') IS NULL
CREATE TABLE ProcessParameterData (
    Id          INT           IDENTITY PRIMARY KEY,
    WERKS       NVARCHAR(10),
    PlantName   NVARCHAR(100),
    Resource    NVARCHAR(50),
    MKMNR       NVARCHAR(50),
    UOM         NVARCHAR(20),
    PARANAME    NVARCHAR(100),
    Value       FLOAT         DEFAULT 0,
    PostingDate DATETIME,
    PostingTime NVARCHAR(20),
    Line        NVARCHAR(20),
    IsManual    BIT           DEFAULT 0,
    IsActive    BIT           DEFAULT 1,
    IsTransferred BIT         DEFAULT 0,
    CreatedOn   DATETIME      DEFAULT GETDATE(),
    CreatedBy   NVARCHAR(100),
    ModifiedOn  DATETIME,
    ModifiedBy  NVARCHAR(100)
);
GO

-- ─── BOM / PROCESS ORDER SUPPORT ─────────────────────────────────────────────

IF OBJECT_ID('POBOMMaster') IS NULL
CREATE TABLE POBOMMaster (
    Id                  INT           IDENTITY PRIMARY KEY,
    WERKS               NVARCHAR(10),
    Resource            NVARCHAR(50),
    Material            NVARCHAR(50),
    Line                NVARCHAR(20),
    Goods               NVARCHAR(50),
    WeighFeeder         NVARCHAR(50),
    Constant            FLOAT         DEFAULT 0,
    RoundingOfMaterial  INT           DEFAULT 2,
    isBaseMaterial      BIT           DEFAULT 0,
    isVisible           BIT           DEFAULT 1,
    CreatedOn           DATETIME      DEFAULT GETDATE(),
    CreatedBy           NVARCHAR(100),
    ModifiedOn          DATETIME,
    ModifiedBy          NVARCHAR(100)
);
GO

IF OBJECT_ID('DPRPOTagMapping') IS NULL
CREATE TABLE DPRPOTagMapping (
    Id                  INT           IDENTITY PRIMARY KEY,
    WERKS               NVARCHAR(10),
    ARBPL_Resource      NVARCHAR(50),
    Line                NVARCHAR(20),
    MATNR_Material      NVARCHAR(50),
    Parent_Material     NVARCHAR(50),
    LGORT_StorageLoc    NVARCHAR(50),
    CHARG_Batch         NVARCHAR(50),
    BWART_MovType       INT,
    MEINS_UOM1          NVARCHAR(20),
    MEINS_UOM2          NVARCHAR(20),
    IsManualEntry       BIT           DEFAULT 0,
    IsPercentInput      BIT           DEFAULT 1,
    IsQuantityInput     BIT           DEFAULT 1,
    WeighFeeder         NVARCHAR(50),
    WeighFeederValue    FLOAT         DEFAULT 0,
    TagName             NVARCHAR(200),
    OperatorString      NVARCHAR(20),
    IsConversionFactor  BIT           DEFAULT 0,
    ConversionFactor    FLOAT         DEFAULT 0,
    ConversionOperator  NVARCHAR(5),
    IsActive            BIT           DEFAULT 1,
    CreatedOn           DATETIME      DEFAULT GETDATE(),
    CreatedBy           NVARCHAR(100)
);
GO

IF OBJECT_ID('DPRTagMappings') IS NULL
CREATE TABLE DPRTagMappings (
    Id              INT           IDENTITY PRIMARY KEY,
    PlantCode       NVARCHAR(10),
    Module          NVARCHAR(50),
    ResourceCode    NVARCHAR(50),
    Line            NVARCHAR(20),
    Material        NVARCHAR(50),
    TagName         NVARCHAR(200),
    UIDTAG          NVARCHAR(200),
    IsActive        BIT           DEFAULT 1
);
GO

IF OBJECT_ID('DPRMeterTagmapping') IS NULL
CREATE TABLE DPRMeterTagmapping (
    Id              INT           IDENTITY PRIMARY KEY,
    WERKS           NVARCHAR(10),
    MeterId         NVARCHAR(50),
    MeterDescr      NVARCHAR(200),
    Meterno         NVARCHAR(50),
    Line            NVARCHAR(20),
    Location        NVARCHAR(100),
    UidTag          NVARCHAR(200),
    isManualEntry   NVARCHAR(10)  DEFAULT 'FALSE',
    IsActive        BIT           DEFAULT 1
);
GO

IF OBJECT_ID('IIOT_RawData') IS NULL
CREATE TABLE IIOT_RawData (
    Id              INT           IDENTITY PRIMARY KEY,
    ModuleName      NVARCHAR(50),
    PlantCode       NVARCHAR(20),
    TagUIDName      NVARCHAR(100),  -- taguidname in queries
    TagTimeStamp    DATETIME,       -- TagTimeStamp
    TagValue        NVARCHAR(100),  -- tagvalue
    ProcessStatus   NVARCHAR(1)     DEFAULT 'N',
    StatusText      NVARCHAR(200),
    CreatedBy       NVARCHAR(50),
    CreatedOn       DATETIME        DEFAULT GETDATE()
);
GO

-- ─── MANUAL UPLOAD ────────────────────────────────────────────────────────────

IF OBJECT_ID('ManualTable') IS NULL
CREATE TABLE ManualTable (
    Id          INT           IDENTITY PRIMARY KEY,
    ModuleName  NVARCHAR(50),
    PlantCode   NVARCHAR(10),
    FromDate    DATETIME,
    ToDate      DATETIME,
    IsFrmSH     BIT           DEFAULT 1,
    IsApproved  BIT,
    IsActive    BIT,
    EnbUpload   BIT           DEFAULT 0,
    Reason      NVARCHAR(500),
    Createdby   NVARCHAR(100),
    Createdon   DATETIME      DEFAULT GETDATE(),
    ModifiedBy  NVARCHAR(100),
    ModifiedOn  DATETIME
);
GO

-- ─── STOPPAGE ALERT ───────────────────────────────────────────────────────────

IF OBJECT_ID('StoppageAlertData') IS NULL
CREATE TABLE StoppageAlertData (
    ID                  INT           IDENTITY PRIMARY KEY,
    WERKS               NVARCHAR(10),
    Line                NVARCHAR(20),
    ARBPL               NVARCHAR(50),
    StopDate            DATETIME,
    StopTime            NVARCHAR(20),
    ExpectedDowntime    NVARCHAR(20),
    ExpectedDowntimeDays NVARCHAR(10) DEFAULT '0',
    BreakdownFIR        NVARCHAR(MAX),
    StartDate           DATETIME,
    StartTime           NVARCHAR(20),
    ActualDowntime      NVARCHAR(20),
    ActualDowntimeDays  NVARCHAR(10),
    RootCauseForStoppage NVARCHAR(MAX),
    ReasonForStoppage   NVARCHAR(50),
    StockPosition       NVARCHAR(50),
    StockPositionQty    NVARCHAR(20),
    StoppageType        NVARCHAR(20),
    ImpactOnDispatched  NVARCHAR(10),
    GRUND               NVARCHAR(50),
    EQUNR               NVARCHAR(50),
    Remarks             NVARCHAR(MAX),
    CreatedBy           NVARCHAR(100),
    CreatedOn           DATETIME      DEFAULT GETDATE(),
    ModifiedBy          NVARCHAR(100),
    ModifiedOn          DATETIME
);
GO

IF OBJECT_ID('StoppageAlertEmailConfig') IS NULL
CREATE TABLE StoppageAlertEmailConfig (
    Id          INT           IDENTITY PRIMARY KEY,
    WERKS       NVARCHAR(10),
    EmailType   NVARCHAR(20),
    Condition   NVARCHAR(100),
    EmailIDList NVARCHAR(MAX)
);
GO

-- ─── ANALYTICS ────────────────────────────────────────────────────────────────

IF OBJECT_ID('AnalyticsData') IS NULL
CREATE TABLE AnalyticsData (
    Id                  INT           IDENTITY PRIMARY KEY,
    LogTime             DATETIME      DEFAULT GETDATE(),
    MachineName         NVARCHAR(100),
    UserLogin           NVARCHAR(100),
    ServerUrl           NVARCHAR(500),
    SiteUrl             NVARCHAR(500),
    WebUrl              NVARCHAR(500),
    DocumentPath        NVARCHAR(500),
    HttpStatus          SMALLINT,
    Browser             NVARCHAR(200),
    UserAgent           NVARCHAR(500),
    Duration            INT,
    RowId               UNIQUEIDENTIFIER DEFAULT NEWID(),
    SessionId           NVARCHAR(100),
    QueryString         NVARCHAR(MAX),
    UserAddress         NVARCHAR(100),
    ReferrerUrl         NVARCHAR(500),
    ReferrerQueryString NVARCHAR(MAX)
);
GO

-- ─── STORED PROCEDURES ────────────────────────────────────────────────────────

-- GetHits (used by dashboard)
IF OBJECT_ID('dbo.GetHits') IS NOT NULL DROP PROCEDURE dbo.GetHits;
GO
CREATE PROCEDURE dbo.GetHits AS
BEGIN
    SELECT
        COUNT(1)                                            AS Hits,
        COUNT(DISTINCT UserLogin)                           AS UniqueTotal,
        SUM(CASE WHEN MONTH(LogTime)=MONTH(GETDATE())
                  AND YEAR(LogTime)=YEAR(GETDATE()) THEN 1 ELSE 0 END) AS MTDHits,
        COUNT(DISTINCT CASE WHEN MONTH(LogTime)=MONTH(GETDATE())
                  AND YEAR(LogTime)=YEAR(GETDATE()) THEN UserLogin END) AS UniqueMTD
    FROM AnalyticsData;
END
GO

-- spInsertAnalytics
IF OBJECT_ID('dbo.spInsertAnalytics') IS NOT NULL DROP PROCEDURE dbo.spInsertAnalytics;
GO
CREATE PROCEDURE dbo.spInsertAnalytics
    @MachineName NVARCHAR(100), @UserLogin NVARCHAR(100), @ServerUrl NVARCHAR(500),
    @SiteUrl NVARCHAR(500), @WebUrl NVARCHAR(500), @DocumentPath NVARCHAR(500),
    @HttpStatus SMALLINT, @Browser NVARCHAR(200), @UserAgent NVARCHAR(500),
    @Duration INT, @RowId UNIQUEIDENTIFIER, @SessionId NVARCHAR(100),
    @QueryString NVARCHAR(MAX), @UserAddress NVARCHAR(100),
    @ReferrerUrl NVARCHAR(500), @ReferrerQueryString NVARCHAR(MAX)
AS
BEGIN
    INSERT INTO AnalyticsData(MachineName,UserLogin,ServerUrl,SiteUrl,WebUrl,DocumentPath,
        HttpStatus,Browser,UserAgent,Duration,RowId,SessionId,QueryString,
        UserAddress,ReferrerUrl,ReferrerQueryString)
    VALUES(@MachineName,@UserLogin,@ServerUrl,@SiteUrl,@WebUrl,@DocumentPath,
        @HttpStatus,@Browser,@UserAgent,@Duration,@RowId,@SessionId,@QueryString,
        @UserAddress,@ReferrerUrl,@ReferrerQueryString);
END
GO

-- SP_upd_POBOMView
IF OBJECT_ID('dbo.SP_upd_POBOMView') IS NOT NULL DROP PROCEDURE dbo.SP_upd_POBOMView;
GO
CREATE PROCEDURE dbo.SP_upd_POBOMView
    @Plantcode NVARCHAR(10), @Resource NVARCHAR(50), @Material NVARCHAR(50),
    @Goods NVARCHAR(50), @isVisible BIT
AS
BEGIN
    UPDATE POBOMMaster SET isVisible=@isVisible, ModifiedOn=GETDATE()
    WHERE WERKS=@Plantcode AND Resource=@Resource AND Material=@Material AND Goods=@Goods;
END
GO

-- BulkUploadGradeChangeFromPlant_WS  (TVP-style — using plain INSERT for local dev)
IF OBJECT_ID('dbo.BulkUploadGradeChangeFromPlant_WS') IS NOT NULL DROP PROCEDURE dbo.BulkUploadGradeChangeFromPlant_WS;
GO
CREATE PROCEDURE dbo.BulkUploadGradeChangeFromPlant_WS @Data dbo.GradeChangeFromPlantType READONLY AS
BEGIN
    INSERT INTO GradeChangeData(PlantCode,ResourceCode,PostingDate,StartTime,StopTime,SerialNumberActual,Material,Duration,Line,CreatedBy,CreatedOn)
    SELECT PlantCode,ResourceCode,PostingDate,StartTime,StopTime,SerialNumberActual,Material,Duration,Line,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadGradeChangeFromPlant') IS NOT NULL DROP PROCEDURE dbo.BulkUploadGradeChangeFromPlant;
GO
CREATE PROCEDURE dbo.BulkUploadGradeChangeFromPlant @Data dbo.GradeChangeFromPlantType READONLY AS
BEGIN
    INSERT INTO GradeChangeData(PlantCode,ResourceCode,PostingDate,StartTime,StopTime,SerialNumberActual,Material,Duration,Line,CreatedBy,CreatedOn)
    SELECT PlantCode,ResourceCode,PostingDate,StartTime,StopTime,SerialNumberActual,Material,Duration,Line,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadGradeChangeExcelFromPlant') IS NOT NULL DROP PROCEDURE dbo.BulkUploadGradeChangeExcelFromPlant;
GO
CREATE PROCEDURE dbo.BulkUploadGradeChangeExcelFromPlant @Data dbo.GradeChangeFromPlantType READONLY AS
BEGIN
    INSERT INTO GradeChangeData(PlantCode,ResourceCode,PostingDate,StartTime,StopTime,SerialNumberActual,Material,Duration,Line,CreatedBy,CreatedOn)
    SELECT PlantCode,ResourceCode,PostingDate,StartTime,StopTime,SerialNumberActual,Material,Duration,Line,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadStoppagesFromPlant') IS NOT NULL DROP PROCEDURE dbo.BulkUploadStoppagesFromPlant;
GO
CREATE PROCEDURE dbo.BulkUploadStoppagesFromPlant @Data dbo.StoppageFromPlantType READONLY AS
BEGIN
    INSERT INTO StoppageData(PlantCode,ResourceCode,PostingDate,StartTime,StopTime,Duration,Material,Line,IsAvailableGradeMaterial,SerialNumber,SerialNumberActual,CreatedBy,CreatedOn)
    SELECT WERKS,ARBPL,CAST(StartTime AS DATE),StartTime,StopTime,Duration,Material,Line,IsAvailableGradeMaterial,SerialNumber,SerialNumberActual,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadStoppagesFromPlant_WS') IS NOT NULL DROP PROCEDURE dbo.BulkUploadStoppagesFromPlant_WS;
GO
CREATE PROCEDURE dbo.BulkUploadStoppagesFromPlant_WS @Data dbo.StoppageFromPlantType READONLY AS
BEGIN
    INSERT INTO StoppageData(PlantCode,ResourceCode,PostingDate,StartTime,StopTime,Duration,Material,Line,IsAvailableGradeMaterial,SerialNumber,SerialNumberActual,CreatedBy,CreatedOn)
    SELECT WERKS,ARBPL,CAST(StartTime AS DATE),StartTime,StopTime,Duration,Material,Line,IsAvailableGradeMaterial,SerialNumber,SerialNumberActual,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadStoppagesExcelFromPlant') IS NOT NULL DROP PROCEDURE dbo.BulkUploadStoppagesExcelFromPlant;
GO
CREATE PROCEDURE dbo.BulkUploadStoppagesExcelFromPlant @Data dbo.StoppageFromPlantType READONLY AS
BEGIN
    INSERT INTO StoppageData(PlantCode,ResourceCode,PostingDate,StartTime,StopTime,Duration,Material,Line,IsAvailableGradeMaterial,SerialNumber,SerialNumberActual,CreatedBy,CreatedOn)
    SELECT WERKS,ARBPL,CAST(StartTime AS DATE),StartTime,StopTime,Duration,Material,Line,IsAvailableGradeMaterial,SerialNumber,SerialNumberActual,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadEquipmentStandByFromPlant') IS NOT NULL DROP PROCEDURE dbo.BulkUploadEquipmentStandByFromPlant;
GO
CREATE PROCEDURE dbo.BulkUploadEquipmentStandByFromPlant @Data dbo.EquipmentStandByType READONLY AS
BEGIN
    INSERT INTO EquipmentStandByData(WERKS,ARBPL,EQUNR,Line,PostingDate,StartTime,StopTime,Duration,SerialNumber,SerialNumberActual,CreatedBy,CreatedOn)
    SELECT WERKS,ARBPL,EQUNR,Line,CAST(StartTime AS DATE),StartTime,StopTime,Duration,SerialNumber,SerialNumberActual,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadEquipmentStandByFromPlant_WS') IS NOT NULL DROP PROCEDURE dbo.BulkUploadEquipmentStandByFromPlant_WS;
GO
CREATE PROCEDURE dbo.BulkUploadEquipmentStandByFromPlant_WS @Data dbo.EquipmentStandByType READONLY AS
BEGIN
    INSERT INTO EquipmentStandByData(WERKS,ARBPL,EQUNR,Line,PostingDate,StartTime,StopTime,Duration,SerialNumber,SerialNumberActual,CreatedBy,CreatedOn)
    SELECT WERKS,ARBPL,EQUNR,Line,CAST(StartTime AS DATE),StartTime,StopTime,Duration,SerialNumber,SerialNumberActual,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadMeterReadingFromPlant') IS NOT NULL DROP PROCEDURE dbo.BulkUploadMeterReadingFromPlant;
GO
CREATE PROCEDURE dbo.BulkUploadMeterReadingFromPlant @Data dbo.MeterReadingFromPlantType READONLY AS
BEGIN
    INSERT INTO MeterReadingData(WERKS,MeterId,WorkCenterLocation,PostingDate,PostingTime,Descr,MeterReading,MeterNo,IsManual,Line,IsCalFail,CreatedBy)
    SELECT WERKS,MeterId,WorkCenterLocation,PostingDate,PostingTime,Descr,MeterReading,MeterNo,IsManual,Line,IsCalFail,CreatedBy FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadMeterReadingExcelFromPlant') IS NOT NULL DROP PROCEDURE dbo.BulkUploadMeterReadingExcelFromPlant;
GO
CREATE PROCEDURE dbo.BulkUploadMeterReadingExcelFromPlant @Data dbo.MeterReadingFromPlantType READONLY AS
BEGIN
    INSERT INTO MeterReadingData(WERKS,MeterId,WorkCenterLocation,PostingDate,PostingTime,Descr,MeterReading,MeterNo,IsManual,Line,IsCalFail,CreatedBy)
    SELECT WERKS,MeterId,WorkCenterLocation,PostingDate,PostingTime,Descr,MeterReading,MeterNo,IsManual,Line,IsCalFail,CreatedBy FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadPOConfirmFromPlant') IS NOT NULL DROP PROCEDURE dbo.BulkUploadPOConfirmFromPlant;
GO
CREATE PROCEDURE dbo.BulkUploadPOConfirmFromPlant @Data dbo.POConfirmFromPlantType READONLY AS
BEGIN
    INSERT INTO ProcessOrderConfirmData(WERKS,Resource,Material,Line,Goods,StorageLocation,Batch,MovementType,Quantity,Reason,UOM,ISOUOM,IsManual,WeighFeeder,WeighFeederValue,CMoisture,OperatorString,IsPercentInput,IsQuantityInput,PostingDate,CreatedBy,CreatedOn)
    SELECT WERKS,Resource,Material,Line,Goods,StorageLocation,Batch,MovementType,Quantity,Reason,UOM,ISOUOM,IsManual,WeighFeeder,WeighFeederValue,CMoisture,OperatorString,IsPercentInput,IsQuantityInput,PostingDate,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadPOConfirmFromFileUpload') IS NOT NULL DROP PROCEDURE dbo.BulkUploadPOConfirmFromFileUpload;
GO
CREATE PROCEDURE dbo.BulkUploadPOConfirmFromFileUpload @Data dbo.POConfirmFromPlantType READONLY AS
BEGIN
    INSERT INTO ProcessOrderConfirmData(WERKS,Resource,Material,Line,Goods,StorageLocation,Batch,MovementType,Quantity,Reason,UOM,ISOUOM,IsManual,WeighFeeder,WeighFeederValue,CMoisture,OperatorString,IsPercentInput,IsQuantityInput,PostingDate,CreatedBy,CreatedOn)
    SELECT WERKS,Resource,Material,Line,Goods,StorageLocation,Batch,MovementType,Quantity,Reason,UOM,ISOUOM,IsManual,WeighFeeder,WeighFeederValue,CMoisture,OperatorString,IsPercentInput,IsQuantityInput,PostingDate,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadProcessParameterFromPlant') IS NOT NULL DROP PROCEDURE dbo.BulkUploadProcessParameterFromPlant;
GO
CREATE PROCEDURE dbo.BulkUploadProcessParameterFromPlant @Data dbo.ProcessParameterFromPlantType READONLY AS
BEGIN
    INSERT INTO ProcessParameterData(WERKS,PlantName,Resource,MKMNR,UOM,PARANAME,Value,PostingDate,IsManual,PostingTime,Line,CreatedBy,CreatedOn)
    SELECT WERKS,PlantName,Resource,MKMNR,UOM,PARANAME,Value,PostingDate,IsManual,PostingTime,Line,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadProcessParameterExcelFromPlant') IS NOT NULL DROP PROCEDURE dbo.BulkUploadProcessParameterExcelFromPlant;
GO
CREATE PROCEDURE dbo.BulkUploadProcessParameterExcelFromPlant @Data dbo.ProcessParameterFromPlantType READONLY AS
BEGIN
    INSERT INTO ProcessParameterData(WERKS,PlantName,Resource,MKMNR,UOM,PARANAME,Value,PostingDate,IsManual,PostingTime,Line,CreatedBy,CreatedOn)
    SELECT WERKS,PlantName,Resource,MKMNR,UOM,PARANAME,Value,PostingDate,IsManual,PostingTime,Line,CreatedBy,CreatedOn FROM @Data;
END
GO

IF OBJECT_ID('dbo.BulkUploadIIOTTableFromFileUpload') IS NOT NULL DROP PROCEDURE dbo.BulkUploadIIOTTableFromFileUpload;
GO
CREATE PROCEDURE dbo.BulkUploadIIOTTableFromFileUpload @Data dbo.IIOTRawDataType READONLY AS
BEGIN
    INSERT INTO IIOT_RawData(ModuleName,PlantCode,TagUIDName,TagTimeStamp,TagValue,ProcessStatus,StatusText,CreatedBy,CreatedOn)
    SELECT d.ModuleName,d.PlantCode,d.TagUIDName,d.TagTimeStamp,d.TagValue,d.ProcessStatus,d.StatusText,d.CreatedBy,d.CreatedOn
    FROM @Data d
    WHERE NOT EXISTS (
        SELECT 1 FROM IIOT_RawData r
        WHERE r.PlantCode=d.PlantCode AND r.TagUIDName=d.TagUIDName AND r.TagTimeStamp=d.TagTimeStamp
    );
END
GO

-- spGetUserControllers (authorization check)
IF OBJECT_ID('dbo.spGetUserControllers') IS NOT NULL DROP PROCEDURE dbo.spGetUserControllers;
GO
CREATE PROCEDURE dbo.spGetUserControllers @UserId NVARCHAR(100), @ControllerName NVARCHAR(100) AS
BEGIN
    SELECT 1 AS HasAccess
    FROM UserRoleMapping urm
    INNER JOIN RoleMenuMapping rmm ON urm.RoleId = rmm.RoleId
    INNER JOIN MenuMaster m ON rmm.MenuId = m.MenuId
    WHERE urm.UserId = @UserId AND m.Controller = @ControllerName;
END
GO

-- spGetUserdDetails
IF OBJECT_ID('dbo.spGetUserdDetails') IS NOT NULL DROP PROCEDURE dbo.spGetUserdDetails;
GO
CREATE PROCEDURE dbo.spGetUserdDetails @UserName NVARCHAR(100), @Action NVARCHAR(50)='', @PhNumber NVARCHAR(20)='' AS
BEGIN
    IF @Action = 'Update'
        UPDATE UserPositionMapping SET EmailId=@PhNumber WHERE Userid=@UserName;
    ELSE
        SELECT TOP 1 EmailId FROM UserPositionMapping WHERE Userid=@UserName;
END
GO

-- ─── SAMPLE DATA ──────────────────────────────────────────────────────────────

-- Admin user (password: Admin@123)
IF NOT EXISTS (SELECT 1 FROM Users WHERE UserName='admin')
INSERT INTO Users(UserName,Password,EmployeeId,EmailId,IsActive)
VALUES('admin','$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi','EMP001','admin@utcl.com',1);

-- Admin role
IF NOT EXISTS (SELECT 1 FROM Roles WHERE RoleName='Admin')
INSERT INTO Roles(RoleName,Description) VALUES('Admin','Full access'),('Operator','Data entry'),('Viewer','Read only');

-- Map admin user to Admin role
INSERT INTO UserRoleMapping(UserId,RoleId)
SELECT u.UserId, r.RoleId FROM Users u, Roles r
WHERE u.UserName='admin' AND r.RoleName='Admin'
AND NOT EXISTS (SELECT 1 FROM UserRoleMapping x WHERE x.UserId=u.UserId AND x.RoleId=r.RoleId);

-- Sample plant
IF NOT EXISTS (SELECT 1 FROM Plants WHERE PlantCode='BA01')
INSERT INTO Plants(PlantCode,PlantName,BUCode,IsActive,servername)
VALUES('BA01','Bhatapara Plant','BU01',1,'PI'),
      ('GW01','Ginigera Plant','BU02',1,'PI');

-- Map admin to both plants
INSERT INTO UserPlantMapping(UserId,PlantCode)
SELECT u.UserId,'BA01' FROM Users u WHERE u.UserName='admin'
AND NOT EXISTS (SELECT 1 FROM UserPlantMapping x WHERE x.UserId=u.UserId AND x.PlantCode='BA01');
INSERT INTO UserPlantMapping(UserId,PlantCode)
SELECT u.UserId,'GW01' FROM Users u WHERE u.UserName='admin'
AND NOT EXISTS (SELECT 1 FROM UserPlantMapping x WHERE x.UserId=u.UserId AND x.PlantCode='GW01');

-- Sample lines
IF NOT EXISTS (SELECT 1 FROM UnitMaster WHERE PlantCode='BA01')
INSERT INTO UnitMaster(UnitCode,UnitName,PlantCode)
VALUES('U1','Line 1','BA01'),('U2','Line 2','BA01'),('U1','Line 1','GW01');

-- Sample resources
IF NOT EXISTS (SELECT 1 FROM ResourceMaster WHERE PlantCode='BA01')
INSERT INTO ResourceMaster(ResourceCode,Description,ResourceType,Line,PlantCode)
VALUES('BA01CMML1','Cement Mill 1','CMML','U1','BA01'),
      ('BA01KILN','Kiln','KILN','U1','BA01'),
      ('GW01CMML1','Cement Mill 1','CMML','U1','GW01');

-- Sample stoppage types
IF NOT EXISTS (SELECT 1 FROM StoppageType WHERE StoppageType1='PM')
INSERT INTO StoppageType(StoppageType1,Descr) VALUES
('PM','Planned Maintenance'),('UM','Unplanned Maintenance'),('PD','Process Downtime'),('OT','Other');

-- Sample reasons
IF NOT EXISTS (SELECT 1 FROM ReasonMaster WHERE GRUND='0001')
INSERT INTO ReasonMaster(GRUND,GRDTX,PlantCode) VALUES
('0001','Mechanical Failure','BA01'),('0002','Electrical Failure','BA01'),
('0003','Process Issue','BA01'),('0001','Mechanical Failure','GW01');

PRINT 'Schema and seed data created successfully';
GO
