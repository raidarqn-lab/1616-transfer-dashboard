// Read-only Contacts rank. The server validates imported membership context;
// trusted allianceRank remains the input for editors and account permissions.
export function directoryRank(record={}) {
 const value=Object.hasOwn(record,'directoryAllianceRank')?record.directoryAllianceRank:record.allianceRank??record.details?.allianceRank;
 return /^R[1-5]$/.test(value||'')?value:null;
}
