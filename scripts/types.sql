USE OSIPIWebApps;
GO

IF TYPE_ID(N'dbo.GradeChangeFromPlantType') IS NULL
CREATE TYPE dbo.GradeChangeFromPlantType AS TABLE (
    PlantCode       NVARCHAR(10), ResourceCode    NVARCHAR(50),
    PostingDate     DATETIME,     StartTime       NVARCHAR(20),
    StopTime        NVARCHAR(20), SerialNumberActual INT,
    Material        NVARCHAR(50), Duration        NVARCHAR(20),
    Line            NVARCHAR(20), CreatedBy       NVARCHAR(100),
    CreatedOn       DATETIME
);
GO

IF TYPE_ID(N'dbo.StoppageFromPlantType') IS NULL
CREATE TYPE dbo.StoppageFromPlantType AS TABLE (
    WERKS   NVARCHAR(10), ARBPL   NVARCHAR(50),
    StartTime DATETIME,   StopTime DATETIME,
    Duration NVARCHAR(20), Line   NVARCHAR(20),
    Material NVARCHAR(50), IsAvailableGradeMaterial BIT,
    SerialNumber INT,      SerialNumberActual INT,
    CreatedBy NVARCHAR(100), CreatedOn DATETIME
);
GO

IF TYPE_ID(N'dbo.EquipmentStandByType') IS NULL
CREATE TYPE dbo.EquipmentStandByType AS TABLE (
    WERKS   NVARCHAR(10), ARBPL   NVARCHAR(50),
    EQUNR   NVARCHAR(50), Line    NVARCHAR(20),
    StartTime DATETIME,   StopTime DATETIME,
    Duration NVARCHAR(20), SerialNumber INT,
    SerialNumberActual INT, CreatedBy NVARCHAR(100),
    CreatedOn DATETIME
);
GO

IF TYPE_ID(N'dbo.MeterReadingFromPlantType') IS NULL
CREATE TYPE dbo.MeterReadingFromPlantType AS TABLE (
    WERKS   NVARCHAR(10), MeterId NVARCHAR(50),
    WorkCenterLocation NVARCHAR(100), PostingDate DATETIME,
    PostingTime NVARCHAR(20), Descr  NVARCHAR(200),
    MeterReading FLOAT,       MeterNo NVARCHAR(50),
    IsManual BIT,             Line    NVARCHAR(20),
    IsCalFail BIT,            CreatedBy NVARCHAR(100)
);
GO

IF TYPE_ID(N'dbo.POConfirmFromPlantType') IS NULL
CREATE TYPE dbo.POConfirmFromPlantType AS TABLE (
    WERKS   NVARCHAR(10),   Resource    NVARCHAR(50),
    Material NVARCHAR(50),  Line        NVARCHAR(20),
    Goods   NVARCHAR(50),   StorageLocation NVARCHAR(50),
    Batch   NVARCHAR(50),   MovementType INT,
    Quantity FLOAT,         Reason      NVARCHAR(200),
    UOM     NVARCHAR(20),   ISOUOM      NVARCHAR(20),
    IsManual BIT,           WeighFeeder NVARCHAR(50),
    WeighFeederValue FLOAT, CMoisture   FLOAT,
    OperatorString NVARCHAR(200), IsPercentInput BIT,
    IsQuantityInput BIT,    PostingDate DATETIME,
    CreatedBy NVARCHAR(100), CreatedOn  DATETIME
);
GO

IF TYPE_ID(N'dbo.ProcessParameterFromPlantType') IS NULL
CREATE TYPE dbo.ProcessParameterFromPlantType AS TABLE (
    WERKS       NVARCHAR(10), PlantName   NVARCHAR(100),
    Resource    NVARCHAR(50), MKMNR       NVARCHAR(50),
    UOM         NVARCHAR(20), PARANAME    NVARCHAR(100),
    Value       FLOAT,        PostingDate DATETIME,
    IsManual    BIT,          PostingTime NVARCHAR(20),
    Line        NVARCHAR(20), CreatedBy   NVARCHAR(100),
    CreatedOn   DATETIME
);
GO

IF TYPE_ID(N'dbo.IIOTRawDataType') IS NULL
CREATE TYPE dbo.IIOTRawDataType AS TABLE (
    ModuleName  NVARCHAR(50),  PlantCode   NVARCHAR(20),
    TagUIDName  NVARCHAR(100), TagTimeStamp DATETIME,
    TagValue    NVARCHAR(100), ProcessStatus NVARCHAR(1),
    StatusText  NVARCHAR(200), CreatedBy   NVARCHAR(50),
    CreatedOn   DATETIME
);
GO

PRINT 'Types created successfully';
GO
