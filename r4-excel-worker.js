// Isolated, short-lived worker: workbooks never leave the browser.
importScripts('./vendor/exceljs/exceljs-4.4.0.min.js');
self.onmessage = async ({data}) => {
  try {
    const excel = await import('./r4-excel.mjs?v=categories-20261206');
    if (data.operation === 'export') {
      const bytes = new Uint8Array(await excel.exportAssignments(self.ExcelJS, data.items, data.revision));
      const buffer = bytes.slice().buffer;
      self.postMessage({buffer}, [buffer]);
    } else if (data.operation === 'import') {
      self.postMessage(await excel.importAssignments(self.ExcelJS, data.buffer));
    } else throw Error('Unknown Excel operation.');
  } catch (error) {self.postMessage({error: error.message || 'Excel could not be processed.'});}
};
