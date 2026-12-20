// Match the assignments export: load the Hub's pinned workbook library only
// when Excel is requested, in an isolated, short-lived worker on this origin.
importScripts('./vendor/exceljs/exceljs-4.4.0.min.js');
self.onmessage=async({data})=>{
  try{
    const {rampageWorkbook}=await import('./rampage-export-sheet.mjs?v=1');
    const bytes=new Uint8Array(await rampageWorkbook(self.ExcelJS,data));
    const buffer=bytes.slice().buffer;
    self.postMessage({buffer},[buffer]);
  }catch{
    self.postMessage({error:'The Excel workbook could not be created.'});
  }
};
