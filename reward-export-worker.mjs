// Only the workbook export loads the Hub's pinned, same-origin Excel library.
import './vendor/exceljs/exceljs-4.4.0.min.js';
import {rewardWorkbook} from './reward-export-sheet.mjs?v=3';

self.onmessage=async({data})=>{
 try{
  const buffer=new Uint8Array(await rewardWorkbook(self.ExcelJS,data)).slice().buffer;
  self.postMessage(buffer,[buffer]);
 }catch{self.postMessage(null);}
};
