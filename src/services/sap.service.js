const soap = require('node-soap');
require('dotenv').config();

let sapClient = null;

async function getSapClient() {
  if (!sapClient) {
    const wsdlUrl = process.env.SAP_WSDL_URL;
    if (!wsdlUrl || wsdlUrl.includes('sap-server')) {
      return null; // SAP not configured — caller should handle gracefully
    }
    sapClient = await soap.createClientAsync(wsdlUrl);
  }
  return sapClient;
}

async function callSapMethod(methodName, args) {
  const client = await getSapClient();
  if (!client) {
    throw new Error('SAP WSDL client not configured. Set SAP_WSDL_URL in .env');
  }
  const result = await client[`${methodName}Async`](args);
  return result[0];
}

module.exports = { callSapMethod };
