/**
 * Adds the "Logbook" menu to the spreadsheet.
 *
 * onOpen is a simple trigger: Google Sheets runs it automatically every time
 * the spreadsheet is opened or reloaded.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Logbook')
    .addItem('Set up / upgrade sheet', 'setupSheet')
    .addSubMenu(SpreadsheetApp.getUi().createMenu('Printing')
      .addItem('Print logbook', 'printLogbook')
      .addItem('Print records pages', 'printRecords')
      .addItem('Flip test', 'printFlipTest'))
    .addSubMenu(SpreadsheetApp.getUi().createMenu('Backup')
      .addItem('Export backup now', 'exportBackup')
      .addItem('Restore from backup...', 'restoreBackup')
      .addItem('Automatic backups...', 'automaticBackups'))
    .addSeparator()
    .addSubMenu(SpreadsheetApp.getUi().createMenu('Developer')
      .addItem('Run self-test', 'selfTest')
      .addItem('Purge all entries...', 'purgeEntries'))
    .addToUi();
}
